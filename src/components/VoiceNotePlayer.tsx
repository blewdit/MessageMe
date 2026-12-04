import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Mic, Pause, Play } from 'lucide-react';
import {
  AUDIO_PLAY_EVENT,
  VOLUME_CHANGE_EVENT,
  getMediaVolume,
  toMediaElementVolume,
} from '../utils/sound';
import { isSafeHttpUrl } from '../utils/validators';
import { resolveMediaUrl } from '../lib/supabase';

interface VoiceNotePlayerProps {
  src: string;
  durationSec?: number | null;
  inverted?: boolean;
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function VoiceNotePlayer({
  src,
  durationSec,
  inverted = false,
}: VoiceNotePlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playerId = useId();
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(durationSec || 0);

  const resolvedSrc = resolveMediaUrl(src);
  const safeSrc = isSafeHttpUrl(resolvedSrc) ? resolvedSrc : null;

  // Детерминированные высоты столбцов волны на основе URL
  const bars = useMemo(() => {
    const arr: number[] = [];
    let seed = 7;
    for (let i = 0; i < src.length; i++) {
      seed = (seed * 31 + src.charCodeAt(i)) % 997;
    }
    for (let i = 0; i < 24; i++) {
      seed = (seed * 17 + 13) % 100;
      arr.push(28 + (seed % 70));
    }
    return arr;
  }, [src]);

  useEffect(() => {
    const syncVolume = () => {
      if (audioRef.current) {
        audioRef.current.volume = toMediaElementVolume(getMediaVolume());
      }
    };
    syncVolume();
    window.addEventListener(VOLUME_CHANGE_EVENT, syncVolume);
    return () => window.removeEventListener(VOLUME_CHANGE_EVENT, syncVolume);
  }, []);

  useEffect(() => {
    const onOtherPlay = (e: Event) => {
      const ce = e as CustomEvent<{ sourceId: string }>;
      if (ce.detail?.sourceId !== playerId && audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
    };
    window.addEventListener(AUDIO_PLAY_EVENT, onOtherPlay);
    return () => window.removeEventListener(AUDIO_PLAY_EVENT, onOtherPlay);
  }, [playerId]);

  if (!safeSrc) return null;

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      el.volume = toMediaElementVolume(getMediaVolume());
      window.dispatchEvent(new CustomEvent(AUDIO_PLAY_EVENT, { detail: { sourceId: playerId } }));
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <div className="flex items-center gap-2.5 min-w-[210px] sm:min-w-[250px] py-0.5 select-none">
      <audio
        ref={audioRef}
        src={safeSrc}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
      />

      <motion.button
        whileTap={{ scale: 0.9 }}
        type="button"
        onClick={togglePlay}
        aria-label={playing ? 'Пауза' : 'Воспроизвести голосовое'}
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
          inverted
            ? 'bg-white text-[#FF5238] dark:text-blue-600'
            : 'bg-[#FF5238] dark:bg-blue-600 text-white'
        }`}
      >
        {playing ? (
          <Pause className="w-4 h-4 fill-current" />
        ) : (
          <Play className="w-4 h-4 fill-current ml-0.5" />
        )}
      </motion.button>

      <div className="flex-1 min-w-0 space-y-1">
        <div
          className="h-6 flex items-center gap-[2.5px] cursor-pointer"
          onClick={(e) => {
            const el = audioRef.current;
            if (!el || duration <= 0) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            el.currentTime = ratio * duration;
            setCurrentTime(el.currentTime);
          }}
        >
          {bars.map((heightPct, i) => {
            const filled = i / bars.length <= progressRatio;
            return (
              <span
                key={i}
                style={{ height: `${heightPct}%` }}
                className={`flex-1 rounded-full transition-colors ${
                  filled
                    ? inverted
                      ? 'bg-white'
                      : 'bg-[#FF5238] dark:bg-blue-400'
                    : inverted
                      ? 'bg-white/35'
                      : 'bg-neutral-300 dark:bg-slate-600'
                }`}
              />
            );
          })}
        </div>

        <div
          className={`flex items-center justify-between text-[10px] font-mono tabular-nums ${
            inverted ? 'text-white/80' : 'text-neutral-500 dark:text-slate-400'
          }`}
        >
          <span className="inline-flex items-center gap-1">
            <Mic className="w-2.5 h-2.5" />
            {playing ? formatSec(currentTime) : formatSec(duration || 0)}
          </span>
          <span>Голосовое</span>
        </div>
      </div>
    </div>
  );
}
