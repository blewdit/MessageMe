const SOUND_STORAGE_KEY = 'messageme_sound_enabled';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundEnabled(): boolean {
  try {
    const val = localStorage.getItem(SOUND_STORAGE_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, String(enabled));
  } catch {
    // ignore storage errors
  }
}

// Инициализируем AudioContext на первом клике пользователя для корректного автовоспроизведения
if (typeof window !== 'undefined') {
  const unlock = () => {
    getAudioContext();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

function playTone(
  frequency: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain = 0.08,
  type: OscillatorType = 'sine'
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playNotificationSound(force = false): void {
  if (!force && !isSoundEnabled()) return;
  try {
    // Мягкий двойной кристальный сигнал (E5 -> A5)
    playTone(659.25, 0, 0.14, 0.07, 'sine');
    playTone(880.0, 0.09, 0.22, 0.06, 'sine');
  } catch {
    // ignore audio errors
  }
}

export function playMessageSound(force = false): void {
  if (!force && !isSoundEnabled()) return;
  try {
    // Тёплый короткий поп-сигнал мессенджера (C5 -> E5 -> G5)
    playTone(523.25, 0, 0.09, 0.06, 'triangle');
    playTone(659.25, 0.06, 0.11, 0.06, 'triangle');
    playTone(783.99, 0.12, 0.16, 0.05, 'sine');
  } catch {
    // ignore audio errors
  }
}
