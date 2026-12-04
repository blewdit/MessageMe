import { motion } from 'motion/react';
import { getStickerById } from '../data/stickers';

interface StickerViewProps {
  stickerId: string;
  size?: 'sm' | 'lg';
}

export function StickerView({ stickerId, size = 'lg' }: StickerViewProps) {
  const sticker = getStickerById(stickerId);
  if (!sticker) {
    return (
      <div className="px-3 py-2 rounded-2xl bg-neutral-100 dark:bg-slate-800 text-xs text-neutral-500">
        Стикер
      </div>
    );
  }

  if (size === 'sm') {
    return (
      <div
        className={`relative w-16 h-16 rounded-2xl bg-gradient-to-br ${sticker.gradient} flex flex-col items-center justify-center shadow-sm overflow-hidden select-none`}
      >
        <span className="text-2xl leading-none drop-shadow-sm">{sticker.emoji}</span>
        <span className="mt-1 px-1.5 py-0.5 rounded-md bg-black/25 text-[8px] font-extrabold tracking-wider text-white uppercase">
          {sticker.caption}
        </span>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ scale: 0.72, rotate: -6, opacity: 0 }}
      animate={{ scale: 1, rotate: 0, opacity: 1 }}
      whileHover={{ scale: 1.06, rotate: 2 }}
      whileTap={{ scale: 0.94 }}
      transition={{ type: 'spring', stiffness: 420, damping: 20 }}
      className={`relative w-32 h-32 rounded-[28px] bg-gradient-to-br ${sticker.gradient} flex flex-col items-center justify-center shadow-lg border-2 border-white/40 dark:border-white/20 overflow-hidden select-none`}
    >
      <div className="absolute -top-6 -right-6 w-16 h-16 rounded-full bg-white/20 blur-md pointer-events-none" />
      <motion.span
        animate={{ y: [0, -4, 0] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        className="text-5xl leading-none drop-shadow-md"
      >
        {sticker.emoji}
      </motion.span>
      <span className="mt-2 px-2.5 py-0.5 rounded-full bg-black/28 backdrop-blur-xs text-[10px] font-extrabold tracking-wider text-white uppercase">
        {sticker.caption}
      </span>
    </motion.div>
  );
}
