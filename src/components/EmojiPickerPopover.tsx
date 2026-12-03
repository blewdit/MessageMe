import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';

export const QUICK_REACTION_EMOJIS = ['👍', '❤️', '🔥', '😂', '😮', '😢', '👏'];

const EMOJI_CATEGORIES: Array<{ label: string; emojis: string[] }> = [
  {
    label: 'Эмоции',
    emojis: [
      '😀', '😂', '🤣', '😊', '😍', '🥰', '😘', '😎',
      '🤩', '🥳', '🤔', '🤨', '😮', '😢', '😭', '😡',
      '🤯', '😴', '🫠', '😇', '🥺', '😈', '🤡', '🫡',
    ],
  },
  {
    label: 'Жесты',
    emojis: [
      '👍', '👎', '👏', '🙌', '🤝', '🙏', '✌️', '👌',
      '💪', '🫶', '❤️', '🧡', '💙', '💜', '🖤', '💔',
      '🔥', '⚡', '✨', '🎉', '🏆', '💯', '🚀', '👀',
    ],
  },
  {
    label: 'Разное',
    emojis: [
      '🎵', '🎧', '🎮', '☕', '🍕', '🌙', '⭐', '💎',
      '📸', '💬', '✅', '❌', '❗', '❓', '🌹', '🦋',
    ],
  },
];

interface EmojiPickerPopoverProps {
  open: boolean;
  onClose: () => void;
  onSelect: (emoji: string) => void;
  align?: 'left' | 'right';
  placement?: 'top' | 'bottom';
  layoutGroupId?: string;
}

export function EmojiPickerPopover({
  open,
  onClose,
  onSelect,
  align = 'left',
  placement = 'top',
  layoutGroupId = 'emoji-cat-tab',
}: EmojiPickerPopoverProps) {
  const [tab, setTab] = useState(0);

  return (
    <AnimatePresence>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: placement === 'top' ? 10 : -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: placement === 'top' ? 8 : -8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.85 }}
            className={`absolute z-40 w-72 sm:w-80 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-neutral-200/90 dark:border-slate-700/80 shadow-2xl overflow-hidden ${
              placement === 'top' ? 'bottom-13' : 'top-11'
            } ${
              align === 'right'
                ? placement === 'top'
                  ? 'right-0 origin-bottom-right'
                  : 'right-0 origin-top-right'
                : placement === 'top'
                  ? 'left-0 origin-bottom-left'
                  : 'left-0 origin-top-left'
            }`}
          >
            <div className="px-2.5 pt-2.5 pb-2 border-b border-neutral-100 dark:border-slate-800 flex items-center gap-1">
              {EMOJI_CATEGORIES.map((cat, idx) => {
                const active = tab === idx;
                return (
                  <button
                    key={cat.label}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setTab(idx)}
                    className={`relative px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'text-[#FF5238] dark:text-blue-300'
                        : 'text-neutral-500 dark:text-slate-400 hover:text-[#141416] dark:hover:text-slate-200'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId={layoutGroupId}
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className="absolute inset-0 rounded-lg bg-[#FFF2EF] dark:bg-blue-950/70"
                      />
                    )}
                    <span className="relative z-10">{cat.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="p-2.5 grid grid-cols-8 gap-1 max-h-52 overflow-y-auto thin-scrollbar">
              {EMOJI_CATEGORIES[tab].emojis.map((emoji) => (
                <motion.button
                  key={emoji}
                  type="button"
                  whileHover={{ scale: 1.26, y: -1 }}
                  whileTap={{ scale: 0.85 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onSelect(emoji)}
                  className="h-9 w-9 rounded-xl hover:bg-neutral-100 dark:hover:bg-slate-800 flex items-center justify-center text-xl leading-none cursor-pointer"
                >
                  {emoji}
                </motion.button>
              ))}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
