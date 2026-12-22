import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Preferences } from '@capacitor/preferences';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { TextToSpeech, QueueStrategy } from '@capacitor-community/text-to-speech';

export const NATIVE_APP_VERSION = '1.0.0';
export const GITHUB_RELEASE_URL =
  'https://github.com/XSTFsgss/maimemo-korean/releases/latest';

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getNativePlatformName(): string {
  try {
    const p = Capacitor.getPlatform();
    if (p === 'android') return 'Android 原生客户端';
    if (p === 'ios') return 'iOS 原生客户端';
    return '网页版';
  } catch {
    return '网页版';
  }
}

/**
 * Sync Android/iOS system status bar with Dark / Light mode seamlessly.
 */
export async function syncNativeStatusBar(isDark: boolean): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
    await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
    await StatusBar.setBackgroundColor({
      color: isDark ? '#111418' : '#FFFFFF',
    }).catch(() => {});
  } catch {
    // ignore on platforms/Android versions that restrict status bar tinting
  }
}

/**
 * Smoothly dismiss native splash screen once React has mounted.
 */
export async function hideNativeSplash(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await SplashScreen.hide({ fadeOutDuration: 220 });
  } catch {
    // ignore
  }
}

/**
 * Read persistent state from Android native SharedPreferences (survives WebView cache clears!).
 */
export async function readNativeState(key: string): Promise<string | null> {
  if (!isNativeApp()) return null;
  try {
    const { value } = await Preferences.get({ key });
    return value ?? null;
  } catch {
    return null;
  }
}

/**
 * Persist state into Android native SharedPreferences.
 */
export async function writeNativeState(key: string, value: string): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await Preferences.set({ key, value });
  } catch {
    // ignore
  }
}

/**
 * Register Android hardware Back button handler.
 * If `onBack()` returns `true`, navigation was handled inside the app.
 * If `onBack()` returns `false`, exit the app cleanly.
 */
export function registerAndroidBackHandler(onBack: () => boolean): () => void {
  if (!isNativeApp()) return () => {};
  let removed = false;
  let handleRef: { remove: () => Promise<void> } | null = null;

  CapApp.addListener('backButton', () => {
    const handled = onBack();
    if (!handled) {
      CapApp.exitApp().catch(() => {});
    }
  })
    .then((h) => {
      if (removed) {
        h.remove().catch(() => {});
      } else {
        handleRef = h;
      }
    })
    .catch(() => {});

  return () => {
    removed = true;
    handleRef?.remove().catch(() => {});
  };
}

/**
 * Speak Korean using Android's native TextToSpeech engine (reliable on ZUI/Y700 & Android WebView).
 * Returns `true` if spoken natively, `false` to allow Web Speech API fallback.
 */
export async function speakKoreanNative(
  text: string,
  rate = 0.85
): Promise<boolean> {
  if (!isNativeApp()) return false;
  try {
    await TextToSpeech.stop().catch(() => {});
    await TextToSpeech.speak({
      text,
      lang: 'ko-KR',
      rate: Math.max(0.4, Math.min(2.0, rate)),
      pitch: 1.0,
      volume: 1.0,
      queueStrategy: QueueStrategy.Flush,
    });
    return true;
  } catch {
    return false;
  }
}
