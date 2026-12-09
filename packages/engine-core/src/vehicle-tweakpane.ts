import { Pane } from 'tweakpane';
import type { VehicleKind } from '@guanglv/shared-protocol';
import {
  cloneHandlingProfile,
  type VehicleHandlingProfile,
} from './handling-profiles';

export interface VehicleTweakpaneHost {
  getActiveVehicleKind: () => VehicleKind | null;
  getHandlingProfile: (kind: VehicleKind) => VehicleHandlingProfile | null;
  resetHandlingProfile: (kind: VehicleKind) => VehicleHandlingProfile | null;
}

const VEHICLE_LABELS: Record<VehicleKind, string> = {
  escooter: '小电驴 (escooter)',
  convertible: '敞篷跑车 (convertible)',
  suv: '越野 SUV (suv)',
  taxi: '出租车 (taxi)',
  bus: '文旅接驳车 (bus)',
};

interface TweakpaneBindingLike {
  on(event: 'change', handler: (ev: { value: unknown }) => void): void;
}

interface TweakpaneButtonLike {
  on(event: 'click', handler: () => void): void;
}

interface TweakpaneContainerLike {
  addBinding(
    obj: object,
    key: string,
    params?: Record<string, unknown>
  ): TweakpaneBindingLike;
  addFolder(params: { title: string; expanded?: boolean }): TweakpaneContainerLike;
  addButton(params: { title: string }): TweakpaneButtonLike;
}

interface TweakpanePaneLike extends TweakpaneContainerLike {
  dispose(): void;
}

/**
 * Dev-mode Tweakpane v4 live vehicle physics tuning panel (MIT license).
 * Toggle anytime with F6 or automatically open via URL `?tweakpane=1`.
 */
export class VehicleTweakpaneController {
  private pane: TweakpanePaneLike | null = null;
  private container: HTMLDivElement | null = null;
  private visible = false;
  private selectedKind: VehicleKind = 'convertible';

  constructor(private readonly host: VehicleTweakpaneHost) {}

  public isVisible(): boolean {
    return this.visible;
  }

  public setVisible(visible: boolean): void {
    if (this.visible === visible) return;
    this.visible = visible;
    if (visible) {
      const active = this.host.getActiveVehicleKind();
      if (active) this.selectedKind = active;
      this.mountPane();
    } else {
      this.unmountPane();
    }
  }

  public toggle(): boolean {
    this.setVisible(!this.visible);
    return this.visible;
  }

  public syncActiveVehicle(kind: VehicleKind | null): void {
    if (!kind || kind === this.selectedKind) return;
    this.selectedKind = kind;
    if (this.visible) {
      this.mountPane();
    }
  }

  private mountPane(): void {
    if (typeof document === 'undefined') return;
    this.unmountPane();

    const profile =
      this.host.getHandlingProfile(this.selectedKind) ??
      cloneHandlingProfile(this.selectedKind);

    const container = document.createElement('div');
    container.id = 'guanglv-vehicle-tweakpane';
    container.style.position = 'fixed';
    container.style.top = '108px';
    container.style.left = '14px';
    container.style.zIndex = '60';
    container.style.width = '290px';
    container.style.maxHeight = 'calc(100vh - 140px)';
    container.style.overflowY = 'auto';
    container.style.borderRadius = '12px';
    container.style.boxShadow = '0 14px 36px rgba(15, 23, 42, 0.35)';
    document.body.appendChild(container);
    this.container = container;

    const pane = new Pane({
      container,
      title: '🚗 M3 驾驶动力学实时调参 (F6)',
      expanded: true,
    }) as unknown as TweakpanePaneLike;
    this.pane = pane;

    const selectorState = { kind: this.selectedKind };
    pane
      .addBinding(selectorState, 'kind', {
        label: '当前车型',
        options: {
          [VEHICLE_LABELS.escooter]: 'escooter',
          [VEHICLE_LABELS.convertible]: 'convertible',
          [VEHICLE_LABELS.suv]: 'suv',
          [VEHICLE_LABELS.taxi]: 'taxi',
          [VEHICLE_LABELS.bus]: 'bus',
        },
      })
      .on('change', (ev) => {
        this.selectedKind = ev.value as VehicleKind;
        this.mountPane();
      });

    const fPower = pane.addFolder({ title: '动力与制动 (Powertrain)', expanded: true });
    fPower.addBinding(profile, 'maxForwardSpeed', { label: '极速 m/s', min: 10, max: 48, step: 0.2 });
    fPower.addBinding(profile, 'boostSpeed', { label: 'Boost m/s', min: 14, max: 56, step: 0.5 });
    fPower.addBinding(profile, 'driveAccel', { label: '基础加速', min: 3, max: 24, step: 0.2 });
    fPower.addBinding(profile, 'brakeDecel', { label: '制动减速', min: 4, max: 36, step: 0.4 });
    fPower.addBinding(profile, 'coastDrag', { label: '滑行阻力', min: 0.15, max: 2.5, step: 0.05 });

    const fSteer = pane.addFolder({ title: '转向与漂移 (Steering & Drift)', expanded: true });
    fSteer.addBinding(profile, 'wheelbaseM', { label: '轴距 m', min: 1.0, max: 5.0, step: 0.05 });
    fSteer.addBinding(profile, 'maxSteerDeg', { label: '最大转角°', min: 14, max: 45, step: 0.5 });
    fSteer.addBinding(profile, 'steerAttackRate', { label: '入弯平滑', min: 1.5, max: 14, step: 0.2 });
    fSteer.addBinding(profile, 'lateralGrip', { label: '正常抓地', min: 4, max: 16, step: 0.2 });
    fSteer.addBinding(profile, 'driftLateralGrip', { label: '漂移抓地', min: 1.2, max: 8, step: 0.1 });
    fSteer.addBinding(profile, 'driftYawBoost', { label: '甩尾增益', min: 1.0, max: 2.0, step: 0.02 });

    const fSusp = pane.addFolder({ title: '二阶弹簧悬挂 (Suspension)', expanded: false });
    fSusp.addBinding(profile, 'maxRollDeg', { label: '最大侧倾°', min: 1, max: 28, step: 0.2 });
    fSusp.addBinding(profile, 'rollStiffness', { label: '侧倾刚度', min: 16, max: 160, step: 2 });
    fSusp.addBinding(profile, 'rollDamping', { label: '侧倾阻尼', min: 3, max: 24, step: 0.4 });
    fSusp.addBinding(profile, 'maxPitchDeg', { label: '最大俯仰°', min: 1, max: 12, step: 0.2 });
    fSusp.addBinding(profile, 'heaveMaxTravelM', { label: '垂向行程 m', min: 0.04, max: 0.35, step: 0.01 });
    fSusp.addBinding(profile, 'bumpCompliance', { label: '颠簸柔顺度', min: 0.3, max: 2.0, step: 0.05 });

    const fSurface = pane.addFolder({ title: '草地与镜头 (Surface & Juice)', expanded: false });
    fSurface.addBinding(profile.surfaces.grass, 'topSpeedMult', {
      label: '草地极速比',
      min: 0.5,
      max: 1.05,
      step: 0.01,
    });
    fSurface.addBinding(profile.surfaces.grass, 'gripMult', {
      label: '草地抓地比',
      min: 0.4,
      max: 1.0,
      step: 0.01,
    });
    fSurface.addBinding(profile, 'cameraPosLag', { label: '镜头跟随率', min: 5, max: 20, step: 0.2 });
    fSurface.addBinding(profile, 'cameraBoostFovBonus', { label: 'Boost FOV+', min: 2, max: 16, step: 0.5 });
    fSurface.addBinding(profile, 'cameraShiftShake', { label: '换挡微震', min: 0, max: 0.3, step: 0.01 });

    pane.addButton({ title: '↺ 恢复本车型默认预设' }).on('click', () => {
      this.host.resetHandlingProfile(this.selectedKind);
      this.mountPane();
    });

    pane.addButton({ title: '📋 复制当前调参 JSON' }).on('click', () => {
      try {
        void navigator.clipboard?.writeText(JSON.stringify(profile, null, 2));
      } catch {
        // Clipboard may be blocked in non-HTTPS contexts
      }
    });
  }

  private unmountPane(): void {
    if (this.pane) {
      this.pane.dispose();
      this.pane = null;
    }
    if (this.container) {
      this.container.remove();
      this.container = null;
    }
  }

  public dispose(): void {
    this.visible = false;
    this.unmountPane();
  }
}
