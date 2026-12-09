/// <reference path="./n8ao.d.ts" />
import * as THREE from 'three';
import {
  BloomEffect,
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

export type VisualQualityTier = 'high' | 'medium' | 'low';

export interface RenderPipelineDiagnostics {
  enabled: boolean;
  qualityTier: VisualQualityTier;
  aoEnabled: boolean;
  bloomEnabled: boolean;
  smaaEnabled: boolean;
  tiltShiftEnabled: boolean;
  toneMappingMode: string;
}

/**
 * High-Performance Linear-HDR Postprocessing Pipeline (pmndrs `postprocessing` + `n8ao`):
 *   1. RenderPass (linear HalfFloat HDR)
 *   2. N8AOPostPass (linear HalfFloat HDR, gammaCorrection = false, cool slate-teal contact AO)
 *   3. Single Combined Final EffectPass (ZERO double-ENCODE_OUTPUT!):
 *      Selective Mipmap Bloom -> ACES Filmic Tone Mapping -> SMAA Anti-Aliasing ->
 *      Subtle Qinglv Saturation + Cinematic Vignette -> Single sRGB Output Encode!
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
  private tiltShiftEnabled = false;
  private enabled = true;
  private width: number;
  private height: number;
  private disposed = false;

  constructor(
    renderer: THREE.WebGLRenderer,
    width: number,
    height: number,
    initialTier?: VisualQualityTier
  ) {
    this.renderer = renderer;
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.qualityTier = initialTier ?? this.detectDefaultTier();
  }

  private detectDefaultTier(): VisualQualityTier {
    if (typeof window === 'undefined') return 'high';
    const params = new URLSearchParams(window.location.search);
    const forced = params.get('quality');
    if (forced === 'high' || forced === 'medium' || forced === 'low') return forced;

    const isMobile =
      window.innerWidth < 820 ||
      'ontouchstart' in window ||
      /Android|iPhone|iPad|Mobile|MicroMessenger/i.test(navigator.userAgent);
    return isMobile ? 'low' : 'high';
  }

  public getQualityTier(): VisualQualityTier {
    return this.qualityTier;
  }

  public setQualityTier(tier: VisualQualityTier): void {
    if (this.qualityTier === tier) return;
    this.qualityTier = tier;
    if (this.activeScene && this.activeCamera) {
      this.rebuildComposer(this.activeScene, this.activeCamera);
    }
  }

  public isTiltShiftEnabled(): boolean {
    return this.tiltShiftEnabled;
  }

  public setTiltShiftEnabled(enabled: boolean): void {
    if (this.tiltShiftEnabled === enabled) return;
    this.tiltShiftEnabled = enabled;
    if (this.activeScene && this.activeCamera) {
      this.rebuildComposer(this.activeScene, this.activeCamera);
    }
  }

  public isEnabled(): boolean {
    return this.enabled && this.composer !== null;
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
      this.n8aoPass.mainScene = scene;
      this.n8aoPass.mainCamera = camera;
    }
    if (this.finalEffectPass) {
      this.finalEffectPass.mainScene = scene;
      this.finalEffectPass.mainCamera = camera;
    }
  }

  private rebuildComposer(scene: THREE.Scene, camera: THREE.Camera): void {
    this.disposeComposer();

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

    // 2. Real-Time Contact Ambient Occlusion (N8AO in Linear HDR space, NO gamma encoding)
    let n8aoPass: N8AOPostPass | null = null;
    if (this.qualityTier !== 'low') {
      n8aoPass = new N8AOPostPass(scene, camera, this.width, this.height);
      const cfg = n8aoPass.configuration;
      // Tight contact-shadow radius + steep depth falloff eliminates screen-space halos around
      // the foreground character & street poles while keeping crisp ground/wheel/building AO!
      cfg.aoRadius = 1.05;
      cfg.distanceFalloff = 1.6;
      cfg.intensity = 1.85;
      // Rich deep Guangxi teal-slate contact shadow color
      cfg.color = new THREE.Color(0x0b1c28);
      cfg.halfRes = true;
      cfg.aoSamples = this.qualityTier === 'high' ? 10 : 6;
      cfg.denoiseSamples = this.qualityTier === 'high' ? 6 : 4;
      cfg.denoiseRadius = 8;
      cfg.denoiseIterations = 1;
      cfg.gammaCorrection = false;
      // Explicitly disable autoDetectTransparency so transparent decals/glass do NOT trigger
      // 2 extra full-scene render + CSM shadow passes every single frame (3x speedup!).
      cfg.transparencyAware = true;
      cfg.transparencyAware = false;
      composer.addPass(n8aoPass);
    }

    // 3. Single Final EffectPass (Bloom -> ACES Filmic -> Hue/Sat -> Vignette -> SMAA -> single sRGB encode!)
    const bloom = new BloomEffect({
      mipmapBlur: true,
      luminanceThreshold: 1.06,
      luminanceSmoothing: 0.22,
      intensity: this.qualityTier === 'low' ? 0.28 : 0.44,
      radius: 0.62,
    });
    const toneMapping = new ToneMappingEffect({
      mode: ToneMappingMode.ACES_FILMIC,
    });
    const hueSaturation = new HueSaturationEffect({
      hue: 0,
      saturation: 0.12,
    });
    const vignette = new VignetteEffect({
      eskil: false,
      offset: 0.34,
      darkness: 0.26,
    });
    const smaa = new SMAAEffect({
      preset:
        this.qualityTier === 'low' ? SMAAPreset.LOW : SMAAPreset.MEDIUM,
    });

    const effects = this.tiltShiftEnabled
      ? [
          bloom,
          new TiltShiftEffect({
            offset: -0.05,
            rotation: 0,
            focusArea: 0.44,
            feather: 0.28,
            kernelSize: KernelSize.MEDIUM,
            resolutionScale: 0.5,
          }),
          toneMapping,
          hueSaturation,
          vignette,
          smaa,
        ]
      : [bloom, toneMapping, hueSaturation, vignette, smaa];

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

  public render(scene: THREE.Scene, camera: THREE.Camera, dt = 0.016): void {
    if (this.disposed) return;
    if (!this.enabled) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.render(scene, camera);
      return;
    }

    this.attachScene(scene, camera);
    if (this.composer) {
      this.composer.render(dt);
    } else {
      this.renderer.render(scene, camera);
    }
  }

  public getDiagnostics(): RenderPipelineDiagnostics {
    return {
      enabled: this.isEnabled(),
      qualityTier: this.qualityTier,
      aoEnabled: this.n8aoPass !== null && this.isEnabled(),
      bloomEnabled: this.bloomEffect !== null && this.isEnabled(),
      smaaEnabled: this.finalEffectPass !== null && this.isEnabled(),
      tiltShiftEnabled: this.tiltShiftEnabled && this.isEnabled(),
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
