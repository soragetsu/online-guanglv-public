/// <reference path="./n8ao.d.ts" />
import * as THREE from 'three';
import {
  BloomEffect,
  DepthOfFieldEffect,
  EffectComposer,
  EffectPass,
  HueSaturationEffect,
  KernelSize,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  TiltShiftEffect,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import {
  getQualityProfileSpec,
  normalizeVisualQualityTier,
  type QualityProfileSpec,
  type RenderPathMode,
  type VisualQualityTier,
  type VisualQualityTierInput,
} from '@guanglv/shared-protocol';
import { detectDefaultQualityTier } from './quality-profile';

export type { VisualQualityTier, VisualQualityTierInput };

export interface RenderPipelineDiagnostics {
  enabled: boolean;
  qualityTier: VisualQualityTier;
  renderPath: RenderPathMode;
  msaaDirect: boolean;
  aoEnabled: boolean;
  bloomEnabled: boolean;
  smaaEnabled: boolean;
  tiltShiftEnabled: boolean;
  toneMappingMode: string;
}

/**
 * Unified Dual-Path Render Pipeline:
 *   1. `composer` path (`ultra` / `balanced`):
 *      Linear HalfFloat HDR RenderPass -> optional N8AOPostPass ->
 *      Single Combined Final EffectPass (Bloom -> ACES Filmic -> Hue/Sat -> Vignette -> SMAA -> sRGB)
 *   2. `direct-msaa` path (`mobile-60` / `battery`):
 *      Bypasses ALL offscreen HalfFloat RenderTargets (saves 16+ full-screen passes & TBDR tile flushes!)
 *      and renders directly to the default WebGL2 MSAA framebuffer with native ACES Filmic tone mapping.
 *      Lets iPhone 12 run crisp 1.85~2.0x DPR + 4x on-chip MSAA at 60 FPS!
 */
export class RenderPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private n8aoPass: N8AOPostPass | null = null;
  private finalEffectPass: EffectPass | null = null;
  private bloomEffect: BloomEffect | null = null;
  private activeScene: THREE.Scene | null = null;
  private activeCamera: THREE.Camera | null = null;
  private qualityTier: VisualQualityTier;
  private profile: QualityProfileSpec;
  private tiltShiftEnabled = false;
  private enabled = true;
  private width: number;
  private height: number;
  private disposed = false;

  constructor(
    renderer: THREE.WebGLRenderer,
    width: number,
    height: number,
    initialTier?: VisualQualityTierInput
  ) {
    this.renderer = renderer;
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.qualityTier =
      (initialTier ? normalizeVisualQualityTier(initialTier) : null) ?? detectDefaultQualityTier();
    this.profile = getQualityProfileSpec(this.qualityTier);
  }

  public getQualityTier(): VisualQualityTier {
    return this.qualityTier;
  }

  public getProfile(): QualityProfileSpec {
    return this.profile;
  }

  public setQualityTier(tier: VisualQualityTierInput): void {
    const normalized = normalizeVisualQualityTier(tier);
    if (!normalized || this.qualityTier === normalized) return;
    this.qualityTier = normalized;
    this.profile = getQualityProfileSpec(normalized);

    if (this.profile.renderPath === 'direct-msaa') {
      this.disposeComposer();
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      return;
    }

    if (this.activeScene && this.activeCamera) {
      this.rebuildComposer(this.activeScene, this.activeCamera);
    }
  }

  public isTiltShiftEnabled(): boolean {
    return this.tiltShiftEnabled;
  }

  private lens: { aperture: number; focus: number; subject: THREE.Vector3 | null } | null = null;
  private depthEffect: DepthOfFieldEffect | null = null;

  // 景深只在摄影时创建，拖动光圈不重复分配渲染目标。
  public setPhotoDepth(lens: typeof this.lens): void {
    if (this.disposed) return;
    const rebuild = !!this.lens !== !!lens;
    this.lens = lens;
    if (rebuild && this.activeScene && this.activeCamera && !this.isDirectMsaaPath()) {
      this.rebuildComposer(this.activeScene, this.activeCamera);
    }
    this.syncPhotoDepth();
  }

  private syncPhotoDepth(): void {
    const d = this.depthEffect;
    if (!d || !this.lens) return;
    const { aperture, focus, subject } = this.lens;
    d.target = subject;
    d.circleOfConfusionMaterial.focusDistance = focus;
    d.circleOfConfusionMaterial.focusRange = aperture * 1.6;
    d.bokehScale = 5 / aperture;
  }

  public setTiltShiftEnabled(enabled: boolean): void {
    if (this.tiltShiftEnabled === enabled) return;
    this.tiltShiftEnabled = enabled;
    if (
      this.profile.renderPath === 'composer' &&
      this.activeScene &&
      this.activeCamera
    ) {
      this.rebuildComposer(this.activeScene, this.activeCamera);
    }
  }

  public isDirectMsaaPath(): boolean {
    return this.profile.renderPath === 'direct-msaa' || !this.enabled;
  }

  public isEnabled(): boolean {
    return this.enabled && (this.profile.renderPath === 'direct-msaa' || this.composer !== null);
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public setExposureBias(exposure: number): void {
    this.renderer.toneMappingExposure = exposure;
  }

  public setBloomStrength(intensity: number): void {
    if (this.bloomEffect) {
      this.bloomEffect.intensity = intensity;
    }
  }

  public attachScene(scene: THREE.Scene, camera: THREE.Camera): void {
    if (this.disposed) return;

    if (this.profile.renderPath === 'direct-msaa') {
      this.activeScene = scene;
      this.activeCamera = camera;
      if (this.composer) {
        this.disposeComposer();
      }
      return;
    }

    if (this.activeScene === scene && this.activeCamera === camera && this.composer) {
      return;
    }
    this.activeScene = scene;
    this.activeCamera = camera;

    if (!this.composer) {
      this.rebuildComposer(scene, camera);
      return;
    }

    if (this.renderPass) {
      this.renderPass.mainScene = scene;
      this.renderPass.mainCamera = camera;
    }
    if (this.n8aoPass) {
      // N8AO 直接读取实例字段，继承的 mainScene 与 mainCamera 设置器为空。
      this.n8aoPass.scene = scene;
      this.n8aoPass.camera = camera;
    }
    if (this.finalEffectPass) {
      this.finalEffectPass.mainScene = scene;
      this.finalEffectPass.mainCamera = camera;
    }
  }

  private rebuildComposer(scene: THREE.Scene, camera: THREE.Camera): void {
    this.disposeComposer();

    if (this.profile.renderPath === 'direct-msaa') {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      return;
    }

    // Keep renderer toneMapping = NoToneMapping during offscreen HalfFloat render;
    // ToneMappingEffect applies ACES Filmic once before final sRGB output encoding.
    this.renderer.toneMapping = THREE.NoToneMapping;

    const composer = new EffectComposer(this.renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: 0,
    });
    composer.setSize(this.width, this.height, false);

    // 1. Linear HDR Scene Render
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    // 2. Real-Time Contact Ambient Occlusion (N8AO in Linear HDR space, ultra tier only)
    let n8aoPass: N8AOPostPass | null = null;
    if (this.profile.aoEnabled) {
      n8aoPass = new N8AOPostPass(scene, camera, this.width, this.height);
      const cfg = n8aoPass.configuration;
      cfg.aoRadius = 1.05;
      cfg.distanceFalloff = 1.6;
      cfg.intensity = 1.85;
      cfg.color = new THREE.Color(0x0b1c28);
      cfg.halfRes = true;
      cfg.aoSamples = 10;
      cfg.denoiseSamples = 6;
      cfg.denoiseRadius = 8;
      cfg.denoiseIterations = 1;
      cfg.gammaCorrection = false;
      cfg.transparencyAware = true;
      cfg.transparencyAware = false;
      composer.addPass(n8aoPass);
    }

    if (this.lens) {
      this.depthEffect = new DepthOfFieldEffect(camera, { resolutionScale: 0.5 });
      this.syncPhotoDepth();
      composer.addPass(new EffectPass(camera, this.depthEffect));
    }

    // 3. Single Combined Final EffectPass
    const effects: Array<
      | BloomEffect
      | TiltShiftEffect
      | ToneMappingEffect
      | HueSaturationEffect
      | VignetteEffect
      | SMAAEffect
    > = [];

    let bloom: BloomEffect | null = null;
    if (this.profile.bloomEnabled) {
      bloom = new BloomEffect({
        mipmapBlur: true,
        luminanceThreshold: 1.06,
        luminanceSmoothing: 0.22,
        intensity: this.qualityTier === 'balanced' ? 0.32 : 0.44,
        radius: 0.62,
      });
      effects.push(bloom);
    }

    if (this.tiltShiftEnabled) {
      effects.push(
        new TiltShiftEffect({
          offset: -0.05,
          rotation: 0,
          focusArea: 0.44,
          feather: 0.28,
          kernelSize: KernelSize.MEDIUM,
          resolutionScale: 0.5,
        })
      );
    }

    effects.push(
      new ToneMappingEffect({
        mode: ToneMappingMode.ACES_FILMIC,
      }),
      new HueSaturationEffect({
        hue: 0,
        saturation: 0.12,
      }),
      new VignetteEffect({
        eskil: false,
        offset: 0.34,
        darkness: 0.26,
      })
    );

    if (this.profile.smaaPreset !== 'off') {
      effects.push(
        new SMAAEffect({
          preset:
            this.profile.smaaPreset === 'medium'
              ? SMAAPreset.MEDIUM
              : SMAAPreset.LOW,
        })
      );
    }

    const finalEffectPass = new EffectPass(camera, ...effects);
    composer.addPass(finalEffectPass);

    this.composer = composer;
    this.renderPass = renderPass;
    this.n8aoPass = n8aoPass;
    this.finalEffectPass = finalEffectPass;
    this.bloomEffect = bloom;
  }

  public setSize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    if (this.composer) {
      this.composer.setSize(this.width, this.height, false);
    }
    if (this.n8aoPass) {
      this.n8aoPass.setSize(this.width, this.height);
    }
  }

  /** 预编译和首次绘制使用同一色彩空间，避免为屏幕和线性 HDR 各编译一套着色器。 */
  public compileWorld(scene: THREE.Scene, camera: THREE.Camera): void {
    this.attachScene(scene, camera);
    const previous = this.renderer.getRenderTarget();
    try {
      if (this.composer && !this.isDirectMsaaPath()) {
        this.renderer.setRenderTarget(this.composer.inputBuffer);
      }
      this.renderer.compile(scene, camera);
    } finally {
      this.renderer.setRenderTarget(previous);
    }
  }

  public render(scene: THREE.Scene, camera: THREE.Camera, dt = 0.016): void {
    if (this.disposed) return;

    if (!this.enabled || this.profile.renderPath === 'direct-msaa') {
      if (this.renderer.toneMapping !== THREE.ACESFilmicToneMapping) {
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      }
      this.renderer.render(scene, camera);
      return;
    }

    this.attachScene(scene, camera);
    if (this.composer) {
      this.composer.render(dt);
    } else {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.render(scene, camera);
    }
  }

  public getDiagnostics(): RenderPipelineDiagnostics {
    const direct = this.isDirectMsaaPath();
    return {
      enabled: this.isEnabled(),
      qualityTier: this.qualityTier,
      renderPath: direct ? 'direct-msaa' : 'composer',
      msaaDirect: direct,
      aoEnabled: !direct && this.n8aoPass !== null,
      bloomEnabled: !direct && this.bloomEffect !== null,
      smaaEnabled: !direct && this.profile.smaaPreset !== 'off' && this.finalEffectPass !== null,
      tiltShiftEnabled: !direct && this.tiltShiftEnabled && this.finalEffectPass !== null,
      toneMappingMode: 'ACES_FILMIC',
    };
  }

  private disposeComposer(): void {
    if (this.n8aoPass) {
      this.n8aoPass.dispose();
      this.n8aoPass = null;
    }
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    this.depthEffect = null;
    this.renderPass = null;
    this.finalEffectPass = null;
    this.bloomEffect = null;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.disposeComposer();
    this.activeScene = null;
    this.activeCamera = null;
  }
}
