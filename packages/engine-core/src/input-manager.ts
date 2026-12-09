import type { InputState } from '@guanglv/shared-protocol';

export type TouchActionKey = 'brake' | 'handbrake' | 'boost' | 'horn' | 'cameraReset' | 'interact';

export interface AutopilotOverride {
  throttle: number;
  allowPlayerSteerFactor?: number;
  allowPlayerHorn?: boolean;
  boost?: boolean;
}

/**
 * Unified PC (Keyboard + Mouse Orbit) & Mobile (Virtual Joystick + Touch Buttons) Input Manager.
 * Supports both on-foot character exploration (WASD + Shift sprint + Space jump + F/E enter vehicle)
 * and GTA-style vehicle driving (WASD + Shift boost + Space brake + H horn + F/E exit vehicle).
 */
export class InputManager {
  private readonly keys = new Set<string>();
  private touchX = 0;
  private touchY = 0;
  private readonly touchActions: Record<TouchActionKey, boolean> = {
    brake: false,
    handbrake: false,
    boost: false,
    horn: false,
    cameraReset: false,
    interact: false,
  };

  private autopilot: AutopilotOverride | null = null;
  private pendingInteract = false;
  private pendingJump = false;
  private pendingCameraReset = false;
  private cameraYawOffset = 0;
  private cameraPitchOffset = 0;
  private isPointerDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private targetElement: HTMLElement | null = null;

  public readonly isTouchCapable: boolean;

  constructor() {
    this.isTouchCapable =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  }

  public attach(element: HTMLElement): void {
    this.detach();
    this.targetElement = element;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    element.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
  }

  public detach(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    if (this.targetElement) {
      this.targetElement.removeEventListener('pointerdown', this.handlePointerDown);
      this.targetElement = null;
    }
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.keys.clear();
  }

  public setTouchStick(x: number, y: number): void {
    this.touchX = Math.max(-1, Math.min(1, x));
    this.touchY = Math.max(-1, Math.min(1, y));
  }

  public setTouchAction(action: TouchActionKey, pressed: boolean): void {
    this.touchActions[action] = pressed;
  }

  public setAutopilotOverride(override: AutopilotOverride | null): void {
    this.autopilot = override;
  }

  public getCameraOrbitOffset(): { yaw: number; pitch: number; isDragging: boolean } {
    return {
      yaw: this.cameraYawOffset,
      pitch: this.cameraPitchOffset,
      isDragging: this.isPointerDragging,
    };
  }

  public decayCameraOrbit(dt: number, activeMotion: boolean): void {
    if (this.isPointerDragging) return;
    const rate = activeMotion ? 2.4 : 0.4;
    const factor = Math.exp(-rate * dt);
    this.cameraYawOffset *= factor;
    this.cameraPitchOffset *= factor;
  }

  public resetCameraOrbit(): void {
    this.cameraYawOffset = 0;
    this.cameraPitchOffset = 0;
  }

  public sample(): InputState {
    const kbForward =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const kbSteer =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);

    const hasTouchStick = Math.abs(this.touchX) > 0.04 || Math.abs(this.touchY) > 0.04;
    const rawThrottle = hasTouchStick ? this.touchY : kbForward;
    const rawSteer = hasTouchStick ? this.touchX : kbSteer;

    const horn = this.keys.has('KeyH') || this.touchActions.horn;
    const boost = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchActions.boost;
    const spaceDown = this.keys.has('Space') || this.touchActions.handbrake || this.pendingJump;
    const cameraReset = this.keys.has('KeyR') || this.touchActions.cameraReset || this.pendingCameraReset;
    const interact =
      this.keys.has('KeyF') ||
      this.keys.has('KeyE') ||
      this.touchActions.interact ||
      this.pendingInteract;

    // Consume one-shot edge latches so even 1ms taps never drop between rAF frames
    this.pendingInteract = false;
    this.pendingJump = false;
    this.pendingCameraReset = false;

    if (this.autopilot) {
      const steerFactor = this.autopilot.allowPlayerSteerFactor ?? 0.3;
      return {
        throttle: this.autopilot.throttle,
        steer: rawSteer * steerFactor,
        brake: false,
        handbrake: false,
        jump: false,
        boost: this.autopilot.boost ?? false,
        horn: (this.autopilot.allowPlayerHorn ?? true) ? horn : false,
        cameraReset: false,
        interact: false,
        source: 'autopilot',
      };
    }

    return {
      throttle: rawThrottle,
      steer: rawSteer,
      brake: this.touchActions.brake,
      handbrake: spaceDown,
      jump: spaceDown,
      boost,
      horn,
      cameraReset,
      interact,
      source: hasTouchStick ? 'touch' : 'keyboard',
    };
  }

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement
    ) {
      return;
    }
    if (!this.keys.has(e.code)) {
      if (e.code === 'KeyF' || e.code === 'KeyE') this.pendingInteract = true;
      if (e.code === 'Space') this.pendingJump = true;
      if (e.code === 'KeyR') this.pendingCameraReset = true;
    }
    this.keys.add(e.code);
    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private readonly handleBlur = (): void => {
    this.keys.clear();
    this.touchX = 0;
    this.touchY = 0;
    this.isPointerDragging = false;
  };

  private readonly handlePointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    if (e.button !== 0 && e.button !== 2) return;
    this.isPointerDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (!this.isPointerDragging) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.cameraYawOffset = Math.max(
      -Math.PI,
      Math.min(Math.PI, this.cameraYawOffset - dx * 0.0065)
    );
    this.cameraPitchOffset = Math.max(
      -0.25,
      Math.min(0.55, this.cameraPitchOffset + dy * 0.0045)
    );
  };

  private readonly handlePointerUp = (): void => {
    this.isPointerDragging = false;
  };
}
