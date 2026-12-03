import React, { useRef, useState } from 'react';
import { Volume1, Volume2, VolumeX } from 'lucide-react';

interface VolumeSliderProps {
  value: number;
  onChange: (next: number) => void;
  onCommit?: (finalValue: number) => void;
  label?: string;
  compact?: boolean;
  inverted?: boolean;
  showPercent?: boolean;
  showMuteButton?: boolean;
}

export function VolumeSlider({
  value,
  onChange,
  onCommit,
  label = 'Громкость',
  compact = false,
  inverted = false,
  showPercent = true,
  showMuteButton = true,
}: VolumeSliderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const lastNonZeroRef = useRef<number>(value > 0 ? value : 0.75);
  const [dragging, setDragging] = useState(false);

  if (value > 0.02) {
    lastNonZeroRef.current = value;
  }

  const computeFromClientX = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return value;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return value;
    const ratio = (clientX - rect.left) / rect.width;
    const clamped = Math.min(1, Math.max(0, ratio));
    return Math.round(clamped * 20) / 20;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    const next = computeFromClientX(e.clientX);
    onChange(next);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const next = computeFromClientX(e.clientX);
    onChange(next);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setDragging(false);
    const next = computeFromClientX(e.clientX);
    onChange(next);
    onCommit?.(next);
  };

  const handleToggleMute = () => {
    if (value > 0.001) {
      lastNonZeroRef.current = value;
      onChange(0);
      onCommit?.(0);
    } else {
      const restored = lastNonZeroRef.current || 0.75;
      onChange(restored);
      onCommit?.(restored);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      next = Math.min(1, Math.round((value + 0.05) * 20) / 20);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      next = Math.max(0, Math.round((value - 0.05) * 20) / 20);
    }
    if (next !== null) {
      e.preventDefault();
      onChange(next);
      onCommit?.(next);
    }
  };

  const pct = Math.round(value * 100);
  const Icon = pct === 0 ? VolumeX : pct < 50 ? Volume1 : Volume2;

  return (
    <div className={`flex items-center ${compact ? 'gap-2' : 'gap-3'}`}>
      {showMuteButton && (
        <button
          type="button"
          onClick={handleToggleMute}
          aria-label={pct === 0 ? `Включить: ${label}` : `Выключить: ${label}`}
          className={`shrink-0 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
            compact ? 'w-7 h-7' : 'w-8 h-8'
          } ${
            inverted
              ? 'text-white/85 hover:text-white hover:bg-white/15'
              : 'text-neutral-500 dark:text-slate-400 hover:text-[#FF5238] dark:hover:text-blue-400 hover:bg-neutral-100 dark:hover:bg-slate-800'
          }`}
        >
          <Icon className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        </button>
      )}

      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => setDragging(false)}
        onKeyDown={handleKeyDown}
        className={`relative flex-1 flex items-center select-none touch-none cursor-pointer focus:outline-none ${
          compact ? 'h-6 min-w-[68px]' : 'h-7'
        }`}
      >
        <div
          className={`w-full rounded-full overflow-hidden ${
            compact ? 'h-1.5' : 'h-2'
          } ${
            inverted
              ? 'bg-white/25'
              : 'bg-neutral-200/90 dark:bg-slate-800'
          }`}
        >
          <div
            style={{ width: `${pct}%` }}
            className={`h-full rounded-full transition-[width] ${
              dragging ? 'duration-0' : 'duration-100'
            } ${
              inverted
                ? 'bg-white'
                : 'bg-gradient-to-r from-[#FF5238] to-[#FF7A2F] dark:from-blue-600 dark:to-cyan-400'
            }`}
          />
        </div>

        <div
          style={{ left: `calc(${pct}% - ${compact ? 6 : 8}px)` }}
          className={`absolute rounded-full shadow-md transition-transform ${
            compact ? 'w-3 h-3' : 'w-4 h-4'
          } ${dragging ? 'scale-125' : 'scale-100 hover:scale-110'} ${
            inverted
              ? 'bg-white ring-2 ring-white/40'
              : 'bg-white dark:bg-slate-100 border-2 border-[#FF5238] dark:border-blue-500'
          }`}
        />
      </div>

      {showPercent && (
        <span
          className={`text-[11px] font-mono font-semibold tabular-nums shrink-0 w-9 text-right ${
            inverted ? 'text-white/90' : 'text-neutral-500 dark:text-slate-400'
          }`}
        >
          {pct}%
        </span>
      )}
    </div>
  );
}
