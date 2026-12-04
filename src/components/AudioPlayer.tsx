import React, { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Music, Pause, Play } from 'lucide-react';
import { resolveMediaUrl } from '../lib/supabase';
import { isSafeHttpUrl } from '../utils/validators';
import {
  AUDIO_PLAY_EVENT,
  getMediaVolume,
  setMediaVolume,
  subscribeVolumeChange,
  toMediaElementVolume,
} from '../utils/sound';
import { VolumeSlider } from './VolumeSlider';

interface AudioPlayerProps {
  src: string;
  title?: string | null;
  inverted?: boolean;
}

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

const activeAudioElements = new Set<HTMLAudioElement>();

function pauseOtherAudioPlayers(current: HTMLAudioElement) {
  activeAudioElements.forEach((el) => {
    if (el !== current && !el.paused) {
      try {
        el.pause();
      } catch {
        // ignore
      }
    }
  });
}

export function AudioPlayer({ src, title, inverted = false }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playerId = useId();
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(() => getMediaVolume());

  const resolved = resolveMediaUrl(src);
  const validSrc = isSafeHttpUrl(resolved) ? resolved : null;

  useEffect(() => {
    return subscribeVolumeChange(() => {
      setVolume(getMediaVolume());
    });
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = toMediaElementVolume(volume);
  }, [volume]);

  useEffect(() => {
    const onOtherPlay = (e: Event) => {
      const ce = e as CustomEvent<{ sourceId?: string }>;
      if (ce.detail?.sourceId !== playerId && audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
    };
    window.addEventListener(AUDIO_PLAY_EVENT, onOtherPlay);
    return () => window.removeEventListener(AUDIO_PLAY_EVENT, onOtherPlay);
  }, [playerId]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    activeAudioElements.add(audio);
    audio.volume = toMediaElementVolume(getMediaVolume());
    (audio as HTMLAudioElement & { disableRemotePlayback?: boolean }).disableRemotePlayback = true;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onLoadedMetadata = () => setDuration(audio.duration || 0);
    const onEnded = () => {
      setPlaying(false);
      setCurrentTime(0);
    };
    const onPause = () => setPlaying(false);
    const onPlay = () => {
      pauseOtherAudioPlayers(audio);
      window.dispatchEvent(new CustomEvent(AUDIO_PLAY_EVENT, { detail: { sourceId: playerId } }));
      setPlaying(true);
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('play', onPlay);

    return () => {
      activeAudioElements.delete(audio);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('play', onPlay);
    };
  }, [validSrc, playerId]);

  if (!validSrc) return null;

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      pauseOtherAudioPlayers(audio);
      audio.volume = toMediaElementVolume(volume);
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    if (!audio) return;
    const next = Number(e.target.value);
    audio.currentTime = next;
    setCurrentTime(next);
  };

  const handleVolumeChange = (next: number) => {
    setVolume(next);
    setMediaVolume(next);
    if (audioRef.current) {
      audioRef.current.volume = toMediaElementVolume(next);
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      className={`rounded-2xl px-3.5 py-3 space-y-2.5 border transition-colors ${
        inverted
          ? 'bg-white/15 border-white/20 text-white backdrop-blur-sm'
          : 'bg-[#F6F6F8]/95 dark:bg-slate-800/80 border-neutral-200/80 dark:border-slate-700/80 text-[#141416] dark:text-slate-100'
      }`}
    >
      <audio ref={audioRef} src={validSrc} preload="metadata" />

      <div className="flex items-center gap-3">
        <motion.button
          type="button"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.9 }}
          onClick={togglePlay}
          aria-label={playing ? 'Пауза' : 'Воспроизвести MP3'}
          className={`relative w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer shadow-xs ${
            inverted
              ? 'bg-white text-[#FF5238] dark:text-blue-600'
              : 'bg-gradient-to-br from-[#FF5238] to-[#FF7A2F] dark:from-blue-600 dark:to-blue-500 text-white'
          }`}
        >
          <AnimatePresence mode="wait" initial={false}>
            {playing ? (
              <motion.span
                key="pause"
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.6, opacity: 0 }}
                transition={{ duration: 0.14 }}
                className="inline-flex"
              >
                <Pause className="w-4 h-4 fill-current" />
              </motion.span>
            ) : (
              <motion.span
                key="play"
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.6, opacity: 0 }}
                transition={{ duration: 0.14 }}
                className="inline-flex"
              >
                <Play className="w-4 h-4 fill-current ml-0.5" />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              {playing ? (
                <div className="flex items-end gap-[2px] h-3.5 shrink-0 px-0.5" aria-hidden="true">
                  {[0, 1, 2].map((bar) => (
                    <motion.span
                      key={bar}
                      animate={{ height: ['35%', '100%', '45%', '85%', '35%'] }}
                      transition={{
                        duration: 0.85,
                        repeat: Infinity,
                        delay: bar * 0.16,
                        ease: 'easeInOut',
                      }}
                      className={`w-[2.5px] rounded-full ${
                        inverted ? 'bg-white' : 'bg-[#FF5238] dark:bg-blue-400'
                      }`}
                    />
                  ))}
                </div>
              ) : (
                <Music
                  className={`w-3.5 h-3.5 shrink-0 ${
                    inverted ? 'text-white/80' : 'text-[#FF5238] dark:text-blue-400'
                  }`}
                />
              )}
              <span className="text-xs font-semibold truncate">
                {title || 'Аудиозапись MP3'}
              </span>
            </div>
            <span
              className={`text-[11px] font-mono tabular-nums shrink-0 ${
                inverted ? 'text-white/85' : 'text-neutral-500 dark:text-slate-400'
              }`}
            >
              {formatDuration(currentTime)} / {formatDuration(duration)}
            </span>
          </div>

          {/* Полоса перемотки */}
          <div className="mt-2 relative flex items-center h-4">
            <div
              className={`w-full h-1.5 rounded-full overflow-hidden ${
                inverted ? 'bg-white/25' : 'bg-neutral-200 dark:bg-slate-700'
              }`}
            >
              <div
                style={{ width: `${progressPct}%` }}
                className={`h-full rounded-full transition-all duration-100 ${
                  inverted
                    ? 'bg-white'
                    : 'bg-gradient-to-r from-[#FF5238] to-[#FF7A2F] dark:from-blue-500 dark:to-cyan-400'
                }`}
              />
            </div>
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.1}
              value={currentTime}
              onChange={handleSeek}
              aria-label="Перемотка аудио"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Регулятор громкости — доступен на ПК и телефоне */}
      <div
        className={`pt-1.5 border-t ${
          inverted ? 'border-white/15' : 'border-neutral-200/70 dark:border-slate-700/70'
        }`}
      >
        <VolumeSlider
          value={volume}
          onChange={handleVolumeChange}
          label="Громкость MP3"
          compact
          inverted={inverted}
          showPercent
          showMuteButton
        />
      </div>
    </div>
  );
}
