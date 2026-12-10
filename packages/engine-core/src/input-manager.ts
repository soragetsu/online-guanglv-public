import type { InputState } from '@guanglv/shared-protocol';

export type TouchActionKey = 'brake' | 'handbrake' | 'boost' | 'horn' | 'cameraReset' | 'interact';

export interface AutopilotOverride {
  throttle: number;
  allowPlayerSteerFactor?: number;
  allowPlayerHorn?: boolean;
  boost?: boolean;
}

export interface CameraOrbitState {
  /** Unbounded world-space horizontal camera yaw in radians (0 looks toward -Z north). */
  yaw: number;
  /** Clamped vertical pitch in radians (-15° to +58°). Positive tilts camera higher looking down. */
  pitch: number;
  /** Smooth zoom multiplier (0.58 .. 1.65, default 1.0). */
  zoom: number;
  /** True while actively pointer-locked or dragging to look around. */
  isActiveLook: boolean;
  /** True when PC Pointer Lock is currently engaged. */
  isPointerLocked: boolean;
}

export interface PhotoTouchInput {
  forward: number;
  strafe: number;
  vertical: number;
}

interface ActiveCanvasTouch {
  x: number;
  y: number;
  startX: number;
  startY: number;
  engaged: boolean;
}

const MIN_PITCH_RAD = (-15 * Math.PI) / 180;
const MAX_PITCH_RAD = (58 * Math.PI) / 180;
const DEFAULT_PITCH_RAD = (14 * Math.PI) / 180;
const MIN_ZOOM = 0.58;
const MAX_ZOOM = 1.65;
const TOUCH_LOOK_DEADZONE_PX = 2.5;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function shortestAngleDiff(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/**
 * Commercial-grade PC & Mobile AAA Input Manager:
 * - PC Primary: Click 3D canvas -> Pointer Lock 360° free-look (unbounded yaw, -15°..+58° pitch),
 *   mouse wheel smooth zoom, ESC or hold Alt immediately frees cursor for HUD interaction.
 * - Mobile AAA Touch:
 *   * Multi-touch isolated canvas look (any non-UI canvas touch rotates camera smoothly)
 *   * Non-linear speed curve + 2.5px anti-jitter deadzone + silky release inertia coasting
 *   * True two-finger Pinch-to-Zoom (works in On-Foot, Driving & Photo Mode FOV!)
 *   * Separate Driving Pedal Channel (independent left steer + right throttle/reverse/brake/handbrake)
 *   * Smart Mobile Chase Camera recentering during turns so thumbs stay on driving controls
 */
export class InputManager {
  private readonly keys = new Set<string>();

  // On-foot / classic joystick touch channel
  private touchX = 0;
  private touchY = 0;

  // Dedicated mobile driving pedal channel (keeps steer & throttle/brake 100% independent!)
  private pedalActive = false;
  private pedalSteer = 0;
  private pedalThrottle = 0;
  private pedalBrake = false;

  // Dedicated mobile photo-mode free-fly channel
  private photoTouchStrafe = 0;
  private photoTouchForward = 0;
  private photoTouchVertical = 0;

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

  // World-space free-look camera state
  private cameraYaw = 0;
  private cameraPitch = DEFAULT_PITCH_RAD;
  private cameraZoom = 1.0;
  private targetCameraZoom = 1.0;
  private touchSensitivity = 1.0;

  // Smooth post-release touch camera inertia (rad/s)
  private touchInertiaYawVel = 0;
  private touchInertiaPitchVel = 0;

  private isPointerLocked = false;
  private pointerLockSupported = false;
  private pointerLockFailedOnce = false;
  private pointerLockEnabled = true;

  // Desktop mouse drag & multi-touch canvas look/pinch state
  private isMouseDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private readonly activeCanvasTouches = new Map<number, ActiveCanvasTouch>();
  private lastPinchDist: number | null = null;

  // Track recent input source so smart mobile chase camera activates seamlessly
  private lastTouchActivityAt = 0;

  // Time since last manual camera input
  private idleCameraSec = 0;
  private targetElement: HTMLElement | null = null;
  private onPointerLockChangeCb: ((locked: boolean) => void) | null = null;
  private onFirstUserGestureCb: (() => void) | null = null;
  private onPhotoLookDeltaCb: ((dx: number, dy: number) => void) | null = null;
  private onPhotoWheelDeltaCb: ((dy: number) => void) | null = null;
  private photoModeActive = false;
  private firstGestureFired = false;

  public readonly isTouchCapable: boolean;

  constructor() {
    if (typeof window === 'undefined') {
      this.isTouchCapable = false;
    } else if (typeof window.matchMedia === 'function') {
      this.isTouchCapable = window.matchMedia('(pointer: coarse)').matches;
    } else {
      this.isTouchCapable = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    }
  }

  public setOnPointerLockChange(cb: ((locked: boolean) => void) | null): void {
    this.onPointerLockChangeCb = cb;
  }

  public setOnFirstUserGesture(cb: (() => void) | null): void {
    this.onFirstUserGestureCb = cb;
  }

  public setPhotoHandlers(
    onLook: ((dx: number, dy: number) => void) | null,
    onWheel: ((dy: number) => void) | null
  ): void {
    this.onPhotoLookDeltaCb = onLook;
    this.onPhotoWheelDeltaCb = onWheel;
  }

  public setPhotoModeActive(active: boolean): void {
    this.photoModeActive = active;
    if (active) {
      this.exitPointerLock();
      this.isMouseDragging = false;
      this.pendingJump = false;
      this.pendingInteract = false;
      this.pendingCameraReset = false;
      this.clearTouchInputs();
    } else {
      this.photoTouchForward = 0;
      this.photoTouchStrafe = 0;
      this.photoTouchVertical = 0;
    }
  }

  public setTouchSensitivity(scale: number): void {
    this.touchSensitivity = clamp(scale, 0.45, 2.2);
  }

  public clearTouchInputs(): void {
    this.touchX = 0;
    this.touchY = 0;
    this.pedalActive = false;
    this.pedalSteer = 0;
    this.pedalThrottle = 0;
    this.pedalBrake = false;
    this.photoTouchForward = 0;
    this.photoTouchStrafe = 0;
    this.photoTouchVertical = 0;
    for (const k of Object.keys(this.touchActions) as TouchActionKey[]) {
      this.touchActions[k] = false;
    }
    this.activeCanvasTouches.clear();
    this.lastPinchDist = null;
    this.touchInertiaYawVel = 0;
    this.touchInertiaPitchVel = 0;
  }

  public getPressedKeys(): ReadonlySet<string> {
    return this.keys;
  }

  public getPhotoTouchInput(): PhotoTouchInput {
    return {
      forward: this.photoTouchForward,
      strafe: this.photoTouchStrafe,
      vertical: this.photoTouchVertical,
    };
  }

  public setPointerLockEnabled(enabled: boolean): void {
    this.pointerLockEnabled = enabled;
    if (!enabled && this.isPointerLocked) {
      this.exitPointerLock();
    }
  }

  public isLocked(): boolean {
    return this.isPointerLocked;
  }

  public exitPointerLock(): void {
    if (typeof document === 'undefined') return;
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    } catch {
      // Ignore in restricted WebViews
    }
  }

  public requestPointerLock(): void {
    if (!this.targetElement || !this.pointerLockEnabled || this.isTouchCapable) return;
    if (typeof document === 'undefined' || !this.pointerLockSupported) return;
    if (document.pointerLockElement === this.targetElement) return;
    try {
      const res = this.targetElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (res && typeof res.catch === 'function') {
        res.catch(() => {
          this.pointerLockFailedOnce = true;
        });
      }
    } catch {
      this.pointerLockFailedOnce = true;
    }
  }

  public attach(element: HTMLElement): void {
    this.detach();
    this.targetElement = element;
    this.pointerLockSupported =
      typeof element.requestPointerLock === 'function' &&
      typeof document !== 'undefined' &&
      'pointerLockElement' in document;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    document.addEventListener('pointerlockerror', this.handlePointerLockError);

    element.addEventListener('pointerdown', this.handlePointerDown);
    element.addEventListener('contextmenu', this.handleContextMenu);
    element.addEventListener('wheel', this.handleWheel, { passive: false });
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('mousemove', this.handleLockedMouseMove);
  }

  public detach(): void {
    this.exitPointerLock();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    if (typeof document !== 'undefined') {
      document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
      document.removeEventListener('pointerlockerror', this.handlePointerLockError);
    }
    if (this.targetElement) {
      this.targetElement.removeEventListener('pointerdown', this.handlePointerDown);
      this.targetElement.removeEventListener('contextmenu', this.handleContextMenu);
      this.targetElement.removeEventListener('wheel', this.handleWheel);
      this.targetElement = null;
    }
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('mousemove', this.handleLockedMouseMove);
    this.keys.clear();
    this.isPointerLocked = false;
    this.isMouseDragging = false;
    this.clearTouchInputs();
  }

  public setTouchStick(x: number, y: number): void {
    this.notifyFirstGesture();
    this.markTouchActivity();
    this.touchX = clamp(x, -1, 1);
    this.touchY = clamp(y, -1, 1);
  }

  public setTouchDrivePedals(steer: number, throttle: number, brake: boolean): void {
    this.notifyFirstGesture();
    this.markTouchActivity();
    this.pedalSteer = clamp(steer, -1, 1);
    this.pedalThrottle = clamp(throttle, -1, 1);
    this.pedalBrake = brake;
    this.pedalActive =
      Math.abs(this.pedalSteer) > 0.01 ||
      Math.abs(this.pedalThrottle) > 0.01 ||
      this.pedalBrake;
  }

  public setTouchPhotoInput(strafe: number, forward: number, vertical: number): void {
    this.notifyFirstGesture();
    this.markTouchActivity();
    this.photoTouchStrafe = clamp(strafe, -1, 1);
    this.photoTouchForward = clamp(forward, -1, 1);
    this.photoTouchVertical = clamp(vertical, -1, 1);
  }

  public setTouchAction(action: TouchActionKey, pressed: boolean): void {
    this.notifyFirstGesture();
    this.markTouchActivity();
    this.touchActions[action] = pressed;
  }

  public setAutopilotOverride(override: AutopilotOverride | null): void {
    this.autopilot = override;
  }

  public getCameraState(): CameraOrbitState {
    return {
      yaw: this.cameraYaw,
      pitch: this.cameraPitch,
      zoom: this.cameraZoom,
      isActiveLook:
        this.isPointerLocked || this.isMouseDragging || this.activeCanvasTouches.size > 0,
      isPointerLocked: this.isPointerLocked,
    };
  }

  /** Legacy compatibility helper returning yaw/pitch */
  public getCameraOrbitOffset(): { yaw: number; pitch: number; isDragging: boolean } {
    return {
      yaw: this.cameraYaw,
      pitch: this.cameraPitch,
      isDragging:
        this.isPointerLocked || this.isMouseDragging || this.activeCanvasTouches.size > 0,
    };
  }

  /**
   * Align camera to a specific world yaw/pitch (used on spawn, reset, or entering a vehicle).
   */
  public alignCameraTo(yaw: number, pitch = DEFAULT_PITCH_RAD): void {
    this.cameraYaw = yaw;
    this.cameraPitch = clamp(pitch, MIN_PITCH_RAD, MAX_PITCH_RAD);
    this.touchInertiaYawVel = 0;
    this.touchInertiaPitchVel = 0;
    this.idleCameraSec = 0;
  }

  /** Reset pitch & zoom cleanly (or align yaw if given). */
  public resetCameraOrbit(yaw?: number): void {
    if (yaw !== undefined) {
      this.cameraYaw = yaw;
    }
    this.cameraPitch = DEFAULT_PITCH_RAD;
    this.targetCameraZoom = 1.0;
    this.touchInertiaYawVel = 0;
    this.touchInertiaPitchVel = 0;
    this.idleCameraSec = 0;
  }

  /**
   * Step camera zoom smoothing, silky post-swipe touch inertia, and smart driving chase follow.
   * Walking NEVER pulls the camera back!
   */
  public updateCamera(
    dt: number,
    options: {
      isDriving: boolean;
      vehicleYaw?: number;
      drivingForwardStraight?: boolean;
      vehicleSpeedMs?: number;
    }
  ): void {
    const clampedDt = Math.min(dt, 0.05);
    const zoomSmooth = 1 - Math.exp(-12 * clampedDt);
    this.cameraZoom += (this.targetCameraZoom - this.cameraZoom) * zoomSmooth;

    const hasActiveTouchLook = this.activeCanvasTouches.size > 0;

    // Apply silky post-release touch inertia when no finger is dragging the canvas
    if (!hasActiveTouchLook && !this.isMouseDragging && !this.isPointerLocked && !this.photoModeActive) {
      if (Math.abs(this.touchInertiaYawVel) > 0.015 || Math.abs(this.touchInertiaPitchVel) > 0.015) {
        this.cameraYaw += this.touchInertiaYawVel * clampedDt;
        this.cameraPitch = clamp(
          this.cameraPitch + this.touchInertiaPitchVel * clampedDt,
          MIN_PITCH_RAD,
          MAX_PITCH_RAD
        );
        const decay = Math.exp(-11.5 * clampedDt);
        this.touchInertiaYawVel *= decay;
        this.touchInertiaPitchVel *= decay;
      } else {
        this.touchInertiaYawVel = 0;
        this.touchInertiaPitchVel = 0;
      }
    }

    this.idleCameraSec += clampedDt;

    if (!options.isDriving || options.vehicleYaw === undefined) return;
    if (this.isMouseDragging || hasActiveTouchLook) return;

    const recentTouchUser =
      this.isTouchCapable ||
      (typeof performance !== 'undefined' && performance.now() - this.lastTouchActivityAt < 12000);

    // Mobile AAA Smart Chase Cam: gently follows vehicle heading during turns & driving so both thumbs stay on controls!
    if (recentTouchUser) {
      const speedAbs = Math.abs(options.vehicleSpeedMs ?? 0);
      const isMoving = speedAbs > 1.1 || Boolean(options.drivingForwardStraight);
      if (isMoving && this.idleCameraSec > 0.72) {
        const diff = shortestAngleDiff(this.cameraYaw, options.vehicleYaw);
        const followStrength = options.drivingForwardStraight ? 3.5 : 2.55;
        const recenterRate = 1 - Math.exp(-followStrength * clampedDt);
        this.cameraYaw += diff * recenterRate;

        const targetDrivePitch = (12.5 * Math.PI) / 180;
        this.cameraPitch +=
          (targetDrivePitch - this.cameraPitch) * (1 - Math.exp(-1.9 * clampedDt));
      }
      return;
    }

    // Desktop PC: gentle auto-recenter only after >2.2s of straight acceleration with zero mouse input
    if (options.drivingForwardStraight && this.idleCameraSec > 2.2) {
      const diff = shortestAngleDiff(this.cameraYaw, options.vehicleYaw);
      const recenterRate = 1 - Math.exp(-2.1 * clampedDt);
      this.cameraYaw += diff * recenterRate;

      const targetDrivePitch = (12 * Math.PI) / 180;
      this.cameraPitch += (targetDrivePitch - this.cameraPitch) * (1 - Math.exp(-1.5 * clampedDt));
    }
  }

  /** Legacy no-op so old callers compile safely (walking never auto-decays camera). */
  public decayCameraOrbit(_dt: number, _activeMotion: boolean): void {
    // Intentionally empty: walking never fights player camera control.
  }

  public sample(): InputState {
    const kbForward =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const kbSteer =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);

    const hasTouchStick = Math.abs(this.touchX) > 0.04 || Math.abs(this.touchY) > 0.04;
    const hasTouchPedals = this.pedalActive;
    const hasKeyboardDrive =
      kbForward !== 0 ||
      kbSteer !== 0 ||
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.keys.has('Space');
    const hasTouchActions =
      this.touchActions.boost ||
      this.touchActions.handbrake ||
      this.touchActions.brake ||
      this.touchActions.horn;

    let rawThrottle = kbForward;
    let rawSteer = kbSteer;
    let usingTouchInput = false;

    if (hasTouchPedals) {
      rawThrottle = this.pedalThrottle;
      rawSteer = this.pedalSteer;
      usingTouchInput = true;
    } else if (hasTouchStick) {
      rawThrottle = this.touchY;
      rawSteer = this.touchX;
      usingTouchInput = true;
    } else if (hasTouchActions && !hasKeyboardDrive) {
      usingTouchInput = true;
    }

    const horn = this.keys.has('KeyH') || this.touchActions.horn;
    const boost =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchActions.boost;
    const spaceDown = this.keys.has('Space') || this.touchActions.handbrake || this.pendingJump;
    const cameraReset =
      this.keys.has('KeyR') || this.touchActions.cameraReset || this.pendingCameraReset;
    const interact =
      this.keys.has('KeyF') ||
      this.keys.has('KeyE') ||
      this.touchActions.interact ||
      this.pendingInteract;

    this.pendingInteract = false;
    this.pendingJump = false;
    this.pendingCameraReset = false;

    if (this.photoModeActive) {
      return {
        throttle: 0,
        steer: 0,
        brake: false,
        handbrake: false,
        jump: false,
        boost: false,
        horn: false,
        cameraReset: false,
        interact: false,
        source: usingTouchInput ? 'touch' : 'keyboard',
      };
    }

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
      brake: this.touchActions.brake || this.pedalBrake,
      handbrake: spaceDown,
      jump: spaceDown,
      boost,
      horn,
      cameraReset,
      interact,
      source: usingTouchInput ? 'touch' : 'keyboard',
    };
  }

  private markTouchActivity(): void {
    if (typeof performance !== 'undefined') {
      this.lastTouchActivityAt = performance.now();
    }
  }

  private notifyFirstGesture(): void {
    if (this.firstGestureFired) return;
    this.firstGestureFired = true;
    this.onFirstUserGestureCb?.();
  }

  private applyLookDelta(dx: number, dy: number, yawSens: number, pitchSens: number): void {
    if (this.photoModeActive) {
      this.onPhotoLookDeltaCb?.(dx, dy);
      return;
    }
    // Filter rare browser pointer-lock jump spikes
    const clampedDx = clamp(dx, -220, 220);
    const clampedDy = clamp(dy, -220, 220);
    if (Math.abs(clampedDx) < 0.01 && Math.abs(clampedDy) < 0.01) return;

    this.cameraYaw -= clampedDx * yawSens;
    this.cameraPitch = clamp(this.cameraPitch + clampedDy * pitchSens, MIN_PITCH_RAD, MAX_PITCH_RAD);
    this.idleCameraSec = 0;
  }

  private computePinchDistance(): number | null {
    if (this.activeCanvasTouches.size < 2) return null;
    const iter = this.activeCanvasTouches.values();
    const a = iter.next().value as ActiveCanvasTouch | undefined;
    const b = iter.next().value as ActiveCanvasTouch | undefined;
    if (!a || !b) return null;
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private readonly handlePointerLockChange = (): void => {
    const locked =
      typeof document !== 'undefined' &&
      this.targetElement !== null &&
      document.pointerLockElement === this.targetElement;
    if (locked !== this.isPointerLocked) {
      this.isPointerLocked = locked;
      this.onPointerLockChangeCb?.(locked);
    }
  };

  private readonly handlePointerLockError = (): void => {
    this.pointerLockFailedOnce = true;
    this.isPointerLocked = false;
    this.onPointerLockChangeCb?.(false);
  };

  private readonly handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private readonly handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
    if (this.photoModeActive) {
      this.onPhotoWheelDeltaCb?.(e.deltaY);
      return;
    }
    const delta = clamp(e.deltaY, -180, 180);
    this.targetCameraZoom = clamp(this.targetCameraZoom + delta * 0.0009, MIN_ZOOM, MAX_ZOOM);
  };

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    this.notifyFirstGesture();
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement
    ) {
      return;
    }

    // Hold Alt to immediately release cursor for HUD interaction (Genshin / WoW standard)
    if (e.code === 'AltLeft' || e.code === 'AltRight') {
      if (this.isPointerLocked) {
        this.exitPointerLock();
      }
      e.preventDefault();
      this.keys.add(e.code);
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
    this.isMouseDragging = false;
    this.clearTouchInputs();
  };

  private readonly handlePointerDown = (e: PointerEvent): void => {
    this.notifyFirstGesture();

    // Mobile / Touch: any non-UI touch hitting the 3D canvas drives 360° free-look or 2-finger pinch zoom
    if (e.pointerType === 'touch') {
      this.markTouchActivity();
      this.touchInertiaYawVel = 0;
      this.touchInertiaPitchVel = 0;
      this.activeCanvasTouches.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
        engaged: false,
      });
      if (this.activeCanvasTouches.size >= 2) {
        this.lastPinchDist = this.computePinchDistance();
      }
      return;
    }

    // Desktop Mouse
    if (e.button === 2) {
      // Right mouse drag always works as free-look even without Pointer Lock
      this.isMouseDragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      return;
    }

    if (e.button === 0) {
      if (this.photoModeActive) {
        this.isMouseDragging = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        return;
      }
      const altHeld = this.keys.has('AltLeft') || this.keys.has('AltRight') || e.altKey;
      if (
        !altHeld &&
        this.pointerLockEnabled &&
        this.pointerLockSupported &&
        !this.pointerLockFailedOnce &&
        !this.isTouchCapable
      ) {
        this.requestPointerLock();
      } else {
        // Fallback for restricted WebViews or when Pointer Lock failed
        this.isMouseDragging = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
    }
  };

  private readonly handleLockedMouseMove = (e: MouseEvent): void => {
    if (!this.isPointerLocked) return;
    this.applyLookDelta(e.movementX, e.movementY, 0.0024, 0.0021);
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') {
      const tracked = this.activeCanvasTouches.get(e.pointerId);
      if (!tracked) return;
      this.markTouchActivity();

      const dx = e.clientX - tracked.x;
      const dy = e.clientY - tracked.y;
      tracked.x = e.clientX;
      tracked.y = e.clientY;

      // Two-finger Pinch-to-Zoom (smoothly adjusts zoom or photo FOV)
      if (this.activeCanvasTouches.size >= 2) {
        const nextDist = this.computePinchDistance();
        if (nextDist !== null && this.lastPinchDist !== null) {
          const pinchDelta = nextDist - this.lastPinchDist;
          if (Math.abs(pinchDelta) > 0.3) {
            if (this.photoModeActive) {
              this.onPhotoWheelDeltaCb?.(-pinchDelta * 2.1);
            } else {
              this.targetCameraZoom = clamp(
                this.targetCameraZoom - pinchDelta * 0.0038,
                MIN_ZOOM,
                MAX_ZOOM
              );
              this.idleCameraSec = 0;
            }
          }
        }
        this.lastPinchDist = nextDist;
        this.touchInertiaYawVel = 0;
        this.touchInertiaPitchVel = 0;
        return;
      }

      // Single-finger 360° Free-Look with 2.5px anti-jitter deadzone & non-linear acceleration curve
      if (!tracked.engaged) {
        const totalMove = Math.hypot(e.clientX - tracked.startX, e.clientY - tracked.startY);
        if (totalMove < TOUCH_LOOK_DEADZONE_PX) return;
        tracked.engaged = true;
      }

      const stepMag = Math.hypot(dx, dy);
      const accelCurve = 1 + Math.min(1.15, stepMag / 26);
      const yawSens = 0.0048 * this.touchSensitivity * accelCurve;
      const pitchSens = 0.0038 * this.touchSensitivity * accelCurve;

      this.applyLookDelta(dx, dy, yawSens, pitchSens);

      // Exponential moving average for smooth post-swipe inertial glide
      if (!this.photoModeActive) {
        const instYawVel = clamp(-dx * yawSens * 52, -7.5, 7.5);
        const instPitchVel = clamp(dy * pitchSens * 42, -3.5, 3.5);
        this.touchInertiaYawVel = this.touchInertiaYawVel * 0.55 + instYawVel * 0.45;
        this.touchInertiaPitchVel = this.touchInertiaPitchVel * 0.55 + instPitchVel * 0.45;
      }
      return;
    }

    if (this.isPointerLocked) return;
    if (!this.isMouseDragging) return;
    const dx = e.clientX - this.lastMouseX;
    const dy = e.clientY - this.lastMouseY;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
    this.applyLookDelta(dx, dy, 0.0048, 0.0038);
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') {
      if (this.activeCanvasTouches.has(e.pointerId)) {
        this.activeCanvasTouches.delete(e.pointerId);
        if (this.activeCanvasTouches.size < 2) {
          this.lastPinchDist = null;
        }
      }
      return;
    }
    this.isMouseDragging = false;
  };
}
