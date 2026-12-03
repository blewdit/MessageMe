const SOUND_STORAGE_KEY = 'messageme_sound_enabled';
const SOUND_VOLUME_KEY = 'messageme_sound_volume';
const MEDIA_VOLUME_KEY = 'messageme_media_volume';

let audioCtx: AudioContext | null = null;
const volumeListeners = new Set<() => void>();

function notifyVolumeListeners() {
  volumeListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore
    }
  });
}

export function subscribeVolumeChange(cb: () => void): () => void {
  volumeListeners.add(cb);
  return () => {
    volumeListeners.delete(cb);
  };
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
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
  } catch {
    return null;
  }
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
  notifyVolumeListeners();
}

export function getSoundVolume(): number {
  try {
    const raw = localStorage.getItem(SOUND_VOLUME_KEY);
    if (raw === null) return 0.75;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return 0.75;
    return Math.min(1, Math.max(0, parsed));
  } catch {
    return 0.75;
  }
}

export function setSoundVolume(vol: number): void {
  const clamped = Math.min(1, Math.max(0, vol));
  try {
    localStorage.setItem(SOUND_VOLUME_KEY, String(clamped));
  } catch {
    // ignore
  }
  notifyVolumeListeners();
}

export function getMediaVolume(): number {
  try {
    const raw = localStorage.getItem(MEDIA_VOLUME_KEY);
    if (raw === null) return 0.85;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return 0.85;
    return Math.min(1, Math.max(0, parsed));
  } catch {
    return 0.85;
  }
}

export function setMediaVolume(vol: number): void {
  const clamped = Math.min(1, Math.max(0, vol));
  try {
    localStorage.setItem(MEDIA_VOLUME_KEY, String(clamped));
  } catch {
    // ignore
  }
  notifyVolumeListeners();
}

// Инициализируем AudioContext на первом действии пользователя для Edge/Yandex/Chrome/Safari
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
  basePeakGain = 0.09,
  type: OscillatorType = 'sine',
  overrideVolume?: number
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const vol = overrideVolume !== undefined ? overrideVolume : getSoundVolume();
  if (vol <= 0.001) return;

  const scaledPeak = Math.max(0.0005, basePeakGain * vol);
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(scaledPeak, now + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playNotificationSound(force = false, overrideVolume?: number): void {
  if (!force && !isSoundEnabled()) return;
  try {
    playTone(659.25, 0, 0.14, 0.085, 'sine', overrideVolume);
    playTone(880.0, 0.09, 0.22, 0.075, 'sine', overrideVolume);
  } catch {
    // ignore audio errors
  }
}

export function playMessageSound(force = false, overrideVolume?: number): void {
  if (!force && !isSoundEnabled()) return;
  try {
    playTone(523.25, 0, 0.09, 0.075, 'triangle', overrideVolume);
    playTone(659.25, 0.06, 0.11, 0.075, 'triangle', overrideVolume);
    playTone(783.99, 0.12, 0.16, 0.065, 'sine', overrideVolume);
  } catch {
    // ignore audio errors
  }
}

export function playReactionSound(): void {
  if (!isSoundEnabled()) return;
  try {
    playTone(740, 0, 0.06, 0.045, 'sine');
    playTone(987.77, 0.04, 0.09, 0.04, 'sine');
  } catch {
    // ignore
  }
}
