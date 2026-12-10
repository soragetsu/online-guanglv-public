export interface MobileViewportSnapshot {
  isTouchDevice: boolean;
  isCompactViewport: boolean;
  isPortrait: boolean;
  isFullscreen: boolean;
  isStandalonePwa: boolean;
  fullscreenSupported: boolean;
  isIosSafariPromptable: boolean;
  viewportWidth: number;
  viewportHeight: number;
}

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  webkitFullscreenEnabled?: boolean;
}

interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: (options?: FullscreenOptions) => Promise<void> | void;
}

interface LockableScreenOrientation {
  lock?: (orientation: 'landscape' | 'landscape-primary' | 'any') => Promise<void>;
  unlock?: () => void;
}

export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  const el = document.documentElement as FullscreenElement;
  const apiExists =
    typeof el.requestFullscreen === 'function' ||
    typeof el.webkitRequestFullscreen === 'function';
  const enabled =
    doc.fullscreenEnabled !== false && doc.webkitFullscreenEnabled !== false;
  return apiExists && enabled;
}

export function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const byDisplayMode =
    typeof window.matchMedia === 'function' &&
    (window.matchMedia('(display-mode: fullscreen)').matches ||
      window.matchMedia('(display-mode: standalone)').matches);
  return Boolean(nav.standalone || byDisplayMode);
}

export function isTouchCapableDevice(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    // Primary pointer is coarse (phones & tablets), preventing false positives on touch-capable Windows laptops
    if (window.matchMedia('(pointer: coarse)').matches) return true;
    if (window.matchMedia('(pointer: fine)').matches) return false;
  }
  const shortSide = Math.min(window.innerWidth, window.innerHeight);
  return ('ontouchstart' in window || navigator.maxTouchPoints > 0) && shortSide <= 920;
}

export function isIosSafariNonStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if (isStandalonePwa()) return false;
  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isIos) return false;
  // Exclude WeChat / QQ / Chrome / Firefox / Edge in-app browsers where Safari A2HS steps differ
  const isThirdParty = /MicroMessenger|QQ\/|CriOS|FxiOS|EdgiOS|Weibo|DingTalk/i.test(ua);
  const isSafari = /Safari/i.test(ua) && !isThirdParty;
  return isSafari;
}

export function readViewportSnapshot(): MobileViewportSnapshot {
  if (typeof window === 'undefined') {
    return {
      isTouchDevice: false,
      isCompactViewport: false,
      isPortrait: false,
      isFullscreen: false,
      isStandalonePwa: false,
      fullscreenSupported: false,
      isIosSafariPromptable: false,
      viewportWidth: 1280,
      viewportHeight: 720,
    };
  }
  const vv = window.visualViewport;
  const viewportWidth = Math.round(vv?.width ?? window.innerWidth);
  const viewportHeight = Math.round(vv?.height ?? window.innerHeight);
  const isTouchDevice = isTouchCapableDevice();
  const shortSide = Math.min(viewportWidth, viewportHeight);
  // Treat narrow screens or touch phones/tablets in landscape (shortSide <= 540) as compact mobile HUD mode
  const isCompactViewport = viewportWidth < 900 || (isTouchDevice && shortSide <= 560);
  const isPortrait = viewportHeight > viewportWidth;
  const standalone = isStandalonePwa();

  return {
    isTouchDevice,
    isCompactViewport,
    isPortrait,
    isFullscreen: isFullscreenActive() || standalone,
    isStandalonePwa: standalone,
    fullscreenSupported: isFullscreenSupported(),
    isIosSafariPromptable: isIosSafariNonStandalone(),
    viewportWidth,
    viewportHeight,
  };
}

export async function enterMobileFullscreen(lockLandscape = true): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  if (isStandalonePwa()) return true;

  let entered = isFullscreenActive();
  if (!entered) {
    const el = document.documentElement as FullscreenElement;
    try {
      if (typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
        entered = true;
      } else if (typeof el.webkitRequestFullscreen === 'function') {
        await el.webkitRequestFullscreen();
        entered = true;
      }
    } catch {
      entered = isFullscreenActive();
    }
  }

  if (entered && lockLandscape && typeof screen !== 'undefined' && screen.orientation) {
    const ori = screen.orientation as LockableScreenOrientation;
    if (typeof ori.lock === 'function') {
      try {
        await ori.lock('landscape');
      } catch {
        // Orientation lock may be rejected on desktop or certain Android WebViews; safe to ignore.
      }
    }
  }

  return entered;
}

export async function exitMobileFullscreen(): Promise<void> {
  if (typeof document === 'undefined') return;
  const doc = document as FullscreenDocument;
  try {
    if (typeof screen !== 'undefined' && screen.orientation) {
      const ori = screen.orientation as LockableScreenOrientation;
      ori.unlock?.();
    }
  } catch {
    // Ignore
  }
  try {
    if (doc.fullscreenElement && typeof doc.exitFullscreen === 'function') {
      await doc.exitFullscreen();
    } else if (doc.webkitFullscreenElement && typeof doc.webkitExitFullscreen === 'function') {
      await doc.webkitExitFullscreen();
    }
  } catch {
    // Ignore
  }
}

export async function toggleMobileFullscreen(lockLandscape = true): Promise<boolean> {
  if (isFullscreenActive()) {
    await exitMobileFullscreen();
    return false;
  }
  return enterMobileFullscreen(lockLandscape);
}

/**
 * Keeps `--app-height` CSS variable and engine/store state synchronized across
 * mobile browser URL bar collapse, orientation flip, and fullscreen transitions.
 */
export function bindMobileViewportSync(
  onUpdate: (snapshot: MobileViewportSnapshot) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const timers: number[] = [];

  const applyNow = () => {
    const vv = window.visualViewport;
    const h = Math.max(200, Math.round(vv?.height ?? window.innerHeight));
    document.documentElement.style.setProperty('--app-height', `${h}px`);
    onUpdate(readViewportSnapshot());
  };

  const scheduleSync = () => {
    applyNow();
    // Follow-up ticks catch delayed iOS/Android URL bar & rotation settle frames
    timers.push(window.setTimeout(applyNow, 120));
    timers.push(window.setTimeout(applyNow, 340));
  };

  applyNow();

  window.addEventListener('resize', scheduleSync, { passive: true });
  window.addEventListener('orientationchange', scheduleSync, { passive: true });
  document.addEventListener('fullscreenchange', scheduleSync);
  document.addEventListener('webkitfullscreenchange', scheduleSync as EventListener);
  window.visualViewport?.addEventListener('resize', scheduleSync, { passive: true });

  return () => {
    for (const id of timers) window.clearTimeout(id);
    window.removeEventListener('resize', scheduleSync);
    window.removeEventListener('orientationchange', scheduleSync);
    document.removeEventListener('fullscreenchange', scheduleSync);
    document.removeEventListener('webkitfullscreenchange', scheduleSync as EventListener);
    window.visualViewport?.removeEventListener('resize', scheduleSync);
  };
}
