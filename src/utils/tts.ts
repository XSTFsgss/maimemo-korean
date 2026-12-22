import { PRONUNCIATION_MAP } from '../data/vocab';
import { isNativeApp, speakKoreanNative } from './nativeBridge';

export function cleanKorean(k: string): string {
  return k
    .replace(/\[.*?\]/g, '')
    .replace(/\(.*?\)/g, '')
    .replace(/[?]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeKorean(s: string): string {
  return s.normalize('NFC').replace(/[\s?？.。,，]/g, '');
}

export function checkSpellingAnswer(expectedKorean: string, userInput: string): boolean {
  const inputNorm = normalizeKorean(userInput);
  if (!inputNorm) return false;
  return cleanKorean(expectedKorean)
    .split('/')
    .map(normalizeKorean)
    .includes(inputNorm);
}

let cachedVoices: SpeechSynthesisVoice[] = [];

function refreshVoices(): SpeechSynthesisVoice[] {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      cachedVoices = window.speechSynthesis.getVoices();
    }
  } catch {
    cachedVoices = [];
  }
  return cachedVoices;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  refreshVoices();
  try {
    window.speechSynthesis.addEventListener('voiceschanged', refreshVoices);
  } catch {
    // ignore
  }
}

export interface SpeakOptions {
  rate?: number;
  quiet?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
  onToast?: (msg: string) => void;
}

export function speakKorean(korean: string, opts: SpeakOptions = {}): void {
  const { rate = 0.85, quiet = false, onStart, onEnd, onToast } = opts;
  const text =
    PRONUNCIATION_MAP[korean] ||
    cleanKorean(korean).replace(/^-/, '').replace(/^ㄹ/, '갈').split('/')[0];

  // Prefer native Android/iOS TextToSpeech engine inside installed APK
  if (isNativeApp()) {
    onStart?.();
    speakKoreanNative(text, rate)
      .then((spoken) => {
        if (spoken) {
          onEnd?.();
          return;
        }
        // Fallback to Web Speech if native Korean voice pack is missing
        speakViaWebSpeech(text, rate, quiet, onStart, onEnd, onToast);
      })
      .catch(() => {
        speakViaWebSpeech(text, rate, quiet, onStart, onEnd, onToast);
      });
    return;
  }

  speakViaWebSpeech(text, rate, quiet, onStart, onEnd, onToast);
}

function speakViaWebSpeech(
  text: string,
  rate: number,
  quiet: boolean,
  onStart?: () => void,
  onEnd?: () => void,
  onToast?: (msg: string) => void
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    if (!quiet && onToast) {
      onToast(
        isNativeApp()
          ? '设备未安装韩语语音引擎，请在系统「设置 → 辅助功能 → 文字转语音」中安装韩语语音包。'
          : '当前浏览器不支持语音合成，建议使用手机或桌面现代浏览器打开。'
      );
    }
    return;
  }

  try {
    const voices = refreshVoices();

    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ko-KR';
    u.rate = rate;

    const koVoice = voices.find((v) =>
      /^ko/i.test((v.lang || '').replace('_', '-'))
    );
    if (koVoice) {
      u.voice = koVoice;
    } else if (voices.length > 0 && !quiet && onToast) {
      onToast('设备未检测到韩语语音包，可在系统「语音/辅助功能」中下载韩语发音。');
    }

    u.onstart = () => onStart?.();
    u.onend = () => onEnd?.();
    u.onerror = (e) => {
      onEnd?.();
      if (e.error !== 'canceled' && e.error !== 'interrupted' && !quiet && onToast) {
        onToast(`发音失败（${e.error || '未知原因'}），可尝试切换系统浏览器。`);
      }
    };

    window.speechSynthesis.cancel();
    window.speechSynthesis.resume();
    window.speechSynthesis.speak(u);
  } catch {
    onEnd?.();
    if (!quiet && onToast) {
      onToast('发音失败，请检查浏览器音频权限。');
    }
  }
}
