import { useEffect, useId, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Play, Video, Volume2, VolumeX } from 'lucide-react';
import {
  AUDIO_PLAY_EVENT,
  VOLUME_CHANGE_EVENT,
  getMediaVolume,
  toMediaElementVolume,
} from '../utils/sound';
import { isSafeHttpUrl } from '../utils/validators';
import { resolveMediaUrl } from '../lib/supabase';

interface VideoNotePlayerProps {
  src: string;
  durationSec?: number | null;
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function VideoNotePlayer({ src, durationSec }: VideoNotePlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerId = useId();
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(durationSec || 0);

  const resolvedSrc = resolveMediaUrl(src);
  const safeSrc = isSafeHttpUrl(resolvedSrc) ? resolvedSrc : null;

  useEffect(() => {
    const syncVolume = () => {
      if (videoRef.current) {
        videoRef.current.volume = toMediaElementVolume(getMediaVolume());
      }
    };
    syncVolume();
    window.addEventListener(VOLUME_CHANGE_EVENT, syncVolume);
    return () => window.removeEventListener(VOLUME_CHANGE_EVENT, syncVolume);
  }, []);

  useEffect(() => {
    const onOtherPlay = (e: Event) => {
      const ce = e as CustomEvent<{ sourceId: string }>;
      if (ce.detail?.sourceId !== playerId && videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
      }
    };
    window.addEventListener(AUDIO_PLAY_EVENT, onOtherPlay);
    return () => window.removeEventListener(AUDIO_PLAY_EVENT, onOtherPlay);
  }, [playerId]);

  if (!safeSrc) return null;

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.volume = toMediaElementVolume(getMediaVolume());
      window.dispatchEvent(new CustomEvent(AUDIO_PLAY_EVENT, { detail: { sourceId: playerId } }));
      void v.play().catch(() => {});
    } else {
      v.pause();
    }
  };

  return (
    <motion.div
      animate={{ scale: playing ? 1.03 : 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      className="relative w-44 h-44 sm:w-48 sm:h-48 p-1 squircle-video-note bg-gradient-to-tr from-[#FF5238] via-amber-400 to-rose-500 dark:from-blue-500 dark:via-cyan-400 dark:to-indigo-500 shadow-lg select-none"
    >
      <div
        onClick={togglePlay}
        className="relative w-full h-full squircle-video-note overflow-hidden bg-slate-950 cursor-pointer"
      >
        <video
          ref={videoRef}
          src={safeSrc}
          playsInline
          muted={muted}
          preload="metadata"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            setProgress(0);
          }}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
          }}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            if (v.duration > 0) {
              setProgress((v.currentTime / v.duration) * 100);
            }
          }}
          className="w-full h-full object-cover"
        />

        {/* Индикатор паузы по центру */}
        {!playing && (
          <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
            <div className="w-11 h-11 rounded-2xl bg-black/55 backdrop-blur-md text-white flex items-center justify-center shadow-md">
              <Play className="w-5 h-5 fill-current ml-0.5" />
            </div>
          </div>
        )}

        {/* Верхний бейдж длительности и типа */}
        <div className="absolute top-2.5 left-3 px-2 py-0.5 rounded-lg bg-black/55 backdrop-blur-md text-white text-[10px] font-mono font-bold inline-flex items-center gap-1">
          <Video className="w-2.5 h-2.5" />
          <span>{formatSec(duration)}</span>
        </div>

        {/* Кнопка звука */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setMuted((m) => !m);
          }}
          aria-label={muted ? 'Включить звук' : 'Выключить звук'}
          className="absolute bottom-2.5 right-3 w-7 h-7 rounded-xl bg-black/55 backdrop-blur-md text-white flex items-center justify-center cursor-pointer hover:bg-black/75"
        >
          {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>

        {/* Полоса прогресса внизу */}
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
          <div
            style={{ width: `${progress}%` }}
            className="h-full bg-white transition-[width] duration-150"
          />
        </div>
      </div>
    </motion.div>
  );
}
