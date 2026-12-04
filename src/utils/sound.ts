const SOUND_STORAGE_KEY = 'messageme_sound_enabled';
const SOUND_VOLUME_KEY = 'messageme_sound_volume';
const MEDIA_VOLUME_KEY = 'messageme_media_volume';

export const AUDIO_PLAY_EVENT = 'messageme:audio-play';
export const VOLUME_CHANGE_EVENT = 'messageme:volume-change';

let audioCtx: AudioContext | null = null;
const volumeListeners = new Set<() => void>();
const wavCache = new Map<string, string>();

function notifyVolumeListeners() {
  volumeListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore
    }
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(VOLUME_CHANGE_EVENT));
  }
}

export function subscribeVolumeChange(cb: () => void): () => void {
  volumeListeners.add(cb);
  return () => {
    volumeListeners.delete(cb);
  };
}

async function ensureAudioContext(): Promise<AudioContext | null> {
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
      await audioCtx.resume().catch(() => {});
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
    if (clamped > 0 && !isSoundEnabled()) {
      localStorage.setItem(SOUND_STORAGE_KEY, 'true');
    }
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

// Перцептивная кривая громкости: ухо слышит громкость логарифмически
export function toPerceptualGain(linearVol: number, maxGain = 0.36): number {
  const clamped = Math.min(1, Math.max(0, linearVol));
  if (clamped <= 0.001) return 0;
  return Math.pow(clamped, 1.65) * maxGain;
}

export function toMediaElementVolume(linearVol: number): number {
  const clamped = Math.min(1, Math.max(0, linearVol));
  if (clamped <= 0.001) return 0;
  return Math.min(1, Math.pow(clamped, 1.35));
}

// Инициализируем AudioContext на первом действии пользователя для Edge/Yandex/Chrome/Safari
if (typeof window !== 'undefined') {
  const unlock = () => {
    void ensureAudioContext();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

// Резервная генерация WAV в памяти на случай, если Web Audio API ограничен политикой браузера
function buildChimeWavDataUri(notes: Array<{ freq: number; start: number; dur: number }>): string {
  const key = notes.map((n) => `${n.freq}:${n.start}:${n.dur}`).join('|');
  const cached = wavCache.get(key);
  if (cached) return cached;

  const sampleRate = 22050;
  const totalSec = Math.max(...notes.map((n) => n.start + n.dur)) + 0.05;
  const numSamples = Math.floor(sampleRate * totalSec);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let sample = 0;
    for (const n of notes) {
      if (t >= n.start && t <= n.start + n.dur) {
        const localT = t - n.start;
        const attack = Math.min(1, localT / 0.012);
        const decay = Math.exp((-localT / n.dur) * 3.8);
        sample += Math.sin(2 * Math.PI * n.freq * localT) * attack * decay * 0.45;
      }
    }
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, clamped * 32767, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const uri = `data:audio/wav;base64,${btoa(binary)}`;
  wavCache.set(key, uri);
  return uri;
}

function playWavFallback(
  notes: Array<{ freq: number; start: number; dur: number }>,
  linearVol: number
): void {
  try {
    const uri = buildChimeWavDataUri(notes);
    const audio = new Audio(uri);
    audio.volume = toMediaElementVolume(linearVol);
    audio.play().catch(() => {});
  } catch {
    // ignore
  }
}

async function playSequence(
  notes: Array<{
    freq: number;
    start: number;
    dur: number;
    basePeak?: number;
    type?: OscillatorType;
  }>,
  force: boolean,
  overrideVolume?: number
): Promise<void> {
  if (!force && !isSoundEnabled()) return;
  const vol = overrideVolume !== undefined ? overrideVolume : getSoundVolume();
  if (vol <= 0.001) return;

  try {
    const ctx = await ensureAudioContext();
    if (!ctx || ctx.state !== 'running') {
      playWavFallback(notes, vol);
      return;
    }

    const master = ctx.createGain();
    master.gain.setValueAtTime(1, ctx.currentTime);
    master.connect(ctx.destination);

    const baseTime = ctx.currentTime + 0.005;
    for (const n of notes) {
      const peak = toPerceptualGain(vol, n.basePeak ?? 0.34);
      if (peak <= 0.0002) continue;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = n.type ?? 'sine';
      osc.frequency.setValueAtTime(n.freq, baseTime + n.start);

      const startAt = baseTime + n.start;
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(peak, startAt + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + n.dur);

      osc.connect(gain);
      gain.connect(master);
      osc.start(startAt);
      osc.stop(startAt + n.dur + 0.025);
    }
  } catch {
    playWavFallback(notes, vol);
  }
}

export function playNotificationSound(force = false, overrideVolume?: number): void {
  void playSequence(
    [
      { freq: 659.25, start: 0, dur: 0.14, basePeak: 0.34, type: 'sine' },
      { freq: 880.0, start: 0.085, dur: 0.24, basePeak: 0.3, type: 'sine' },
    ],
    force,
    overrideVolume
  );
}

export function playMessageSound(force = false, overrideVolume?: number): void {
  void playSequence(
    [
      { freq: 523.25, start: 0, dur: 0.09, basePeak: 0.3, type: 'triangle' },
      { freq: 659.25, start: 0.055, dur: 0.11, basePeak: 0.3, type: 'triangle' },
      { freq: 783.99, start: 0.115, dur: 0.18, basePeak: 0.26, type: 'sine' },
    ],
    force,
    overrideVolume
  );
}

export function playReactionSound(overrideVolume?: number): void {
  void playSequence(
    [
      { freq: 740, start: 0, dur: 0.065, basePeak: 0.2, type: 'sine' },
      { freq: 987.77, start: 0.04, dur: 0.1, basePeak: 0.18, type: 'sine' },
    ],
    false,
    overrideVolume
  );
}

export function playCallConnectedSound(): void {
  void playSequence(
    [
      { freq: 523.25, start: 0, dur: 0.08, basePeak: 0.25, type: 'sine' },
      { freq: 783.99, start: 0.07, dur: 0.14, basePeak: 0.25, type: 'sine' },
    ],
    false
  );
}

export function playCallEndedSound(): void {
  void playSequence(
    [
      { freq: 523.25, start: 0, dur: 0.09, basePeak: 0.22, type: 'sine' },
      { freq: 392.0, start: 0.08, dur: 0.18, basePeak: 0.2, type: 'sine' },
    ],
    false
  );
}

let activeCallToneTimer: number | null = null;

export function stopCallTones(): void {
  if (activeCallToneTimer !== null) {
    window.clearInterval(activeCallToneTimer);
    activeCallToneTimer = null;
  }
}

export function startCallRingtone(): void {
  stopCallTones();
  const playPulse = () => {
    void playSequence(
      [
        { freq: 659.25, start: 0, dur: 0.14, basePeak: 0.34, type: 'sine' },
        { freq: 880.0, start: 0.15, dur: 0.14, basePeak: 0.34, type: 'sine' },
        { freq: 987.77, start: 0.3, dur: 0.24, basePeak: 0.32, type: 'sine' },
      ],
      false
    );
  };
  playPulse();
  activeCallToneTimer = window.setInterval(playPulse, 2100);
}

export function startDialTone(): void {
  stopCallTones();
  const playBeep = () => {
    void playSequence(
      [{ freq: 425, start: 0, dur: 0.65, basePeak: 0.18, type: 'sine' }],
      false
    );
  };
  playBeep();
  activeCallToneTimer = window.setInterval(playBeep, 2400);
}

