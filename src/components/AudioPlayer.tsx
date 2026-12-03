import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Music, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { resolveMediaUrl } from '../lib/supabase';
import { isSafeHttpUrl } from '../utils/validators';
import { getMediaVolume, setMediaVolume, subscribeVolumeChange } from '../utils/sound';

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

export function AudioPlayer({ src, title, inverted = false }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(() => getMediaVolume());
  const [muted, setMuted] = useState(false);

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
    audio.volume = muted ? 0 : volume;
  }, [volume, muted]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    audio.volume = muted ? 0 : getMediaVolume();
    (audio as HTMLAudioElement & { disableRemotePlayback?: boolean }).disableRemotePlayback = true;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onLoadedMetadata = () => setDuration(audio.duration || 0);
    const onEnded = () => {
      setPlaying(false);
      setCurrentTime(0);
    };
    const onPause = () => setPlaying(false);
    const onPlay = () => setPlaying(true);

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('play', onPlay);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('play', onPlay);
    };
  }, [validSrc, muted]);

  if (!validSrc) return null;

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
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

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = Number(e.target.value);
    setMuted(next === 0);
    setVolume(next);
    setMediaVolume(next);
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      className={`rounded-2xl px-3 py-2.5 flex items-center gap-2.5 border transition-colors ${
        inverted
          ? 'bg-white/15 border-white/20 text-white'
          : 'bg-[#F6F6F8] dark:bg-slate-800/80 border-neutral-200/80 dark:border-slate-700/80 text-[#141416] dark:text-slate-100'
      }`}
    >
      <audio ref={audioRef} src={validSrc} preload="metadata" />

      <motion.button
        type="button"
        whileTap={{ scale: 0.9 }}
        onClick={togglePlay}
        aria-label={playing ? 'Пауза' : 'Воспроизвести MP3'}
        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
          inverted
            ? 'bg-white text-[#FF5238] dark:text-blue-600'
            : 'bg-[#FF5238] dark:bg-blue-600 text-white hover:bg-[#EB3B22] dark:hover:bg-blue-500'
        }`}
      >
        {playing ? (
          <Pause className="w-4 h-4 fill-current" />
        ) : (
          <Play className="w-4 h-4 fill-current ml-0.5" />
        )}
      </motion.button>

      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Music
              className={`w-3.5 h-3.5 shrink-0 ${
                inverted ? 'text-white/80' : 'text-[#FF5238] dark:text-blue-400'
              }`}
            />
            <span className="text-xs font-semibold truncate">
              {title || 'Аудиозапись MP3'}
            </span>
          </div>
          <span
            className={`text-[11px] font-mono tabular-nums shrink-0 ${
              inverted ? 'text-white/80' : 'text-neutral-500 dark:text-slate-400'
            }`}
          >
            {formatDuration(currentTime)} / {formatDuration(duration)}
          </span>
        </div>

        <div className="mt-1.5 flex items-center gap-2">
          <div className="relative flex-1 flex items-center">
            <div
              className={`w-full h-1.5 rounded-full overflow-hidden ${
                inverted ? 'bg-white/25' : 'bg-neutral-200 dark:bg-slate-700'
              }`}
            >
              <div
                style={{ width: `${progressPct}%` }}
                className={`h-full rounded-full transition-all duration-100 ${
                  inverted ? 'bg-white' : 'bg-[#FF5238] dark:bg-blue-500'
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

          <div className="hidden sm:flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Включить звук' : 'Выключить звук'}
              className={`p-1 rounded-lg transition-colors cursor-pointer ${
                inverted
                  ? 'text-white/80 hover:text-white'
                  : 'text-neutral-500 dark:text-slate-400 hover:text-[#141416] dark:hover:text-slate-200'
              }`}
            >
              {muted || volume === 0 ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={handleVolumeChange}
              aria-label="Громкость аудио"
              className={`w-14 h-1 rounded-lg cursor-pointer ${
                inverted
                  ? 'accent-white'
                  : 'accent-[#FF5238] dark:accent-blue-500'
              }`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
