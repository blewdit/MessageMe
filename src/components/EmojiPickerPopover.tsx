import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';

export const QUICK_REACTION_EMOJIS = ['👍', '❤️', '🔥', '😂', '😮', '😢', '👏'];

const EMOJI_CATEGORIES: Array<{ label: string; emojis: string[] }> = [
  {
    label: 'Эмоции',
    emojis: [
      '😀', '😂', '🤣', '😊', '😍', '🥰', '😘', '😎',
      '🤩', '🥳', '🤔', '🤨', '😮', '😢', '😭', '😡',
      '🤯', '😴', '🤢', '😇', '🥺', '😈', '🤡', '🫡',
    ],
  },
  {
    label: 'Жесты и реакции',
    emojis: [
      '👍', '👎', '👏', '🙌', '🤝', '🙏', '✌️', '👌',
      '💪', '🫶', '❤️', '🧡', '💙', '💜', '🖤', '💔',
      '🔥', '⚡', '✨', '🎉', '🏆', '💯', '🚀', '👀',
    ],
  },
];

interface EmojiPickerPopoverProps {
  open: boolean;
  onClose: () => void;
  onSelect: (emoji: string) => void;
  align?: 'left' | 'right';
}

export function EmojiPickerPopover({
  open,
  onClose,
  onSelect,
  align = 'left',
}: EmojiPickerPopoverProps) {
  const [tab, setTab] = useState(0);

  return (
    <AnimatePresence>
      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 8 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32 }}
            className={`absolute bottom-13 z-30 w-72 sm:w-80 rounded-2xl bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-700 shadow-2xl overflow-hidden ${
              align === 'right' ? 'right-0 origin-bottom-right' : 'left-0 origin-bottom-left'
            }`}
          >
            <div className="px-2.5 pt-2.5 pb-1.5 border-b border-neutral-100 dark:border-slate-800 flex items-center gap-1">
              {EMOJI_CATEGORIES.map((cat, idx) => (
                <button
                  key={cat.label}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setTab(idx)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    tab === idx
                      ? 'bg-[#FFF2EF] dark:bg-blue-950/70 text-[#FF5238] dark:text-blue-400'
                      : 'text-neutral-500 dark:text-slate-400 hover:bg-neutral-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="p-2.5 grid grid-cols-8 gap-1 max-h-52 overflow-y-auto thin-scrollbar">
              {EMOJI_CATEGORIES[tab].emojis.map((emoji) => (
                <motion.button
                  key={emoji}
                  type="button"
                  whileHover={{ scale: 1.24 }}
                  whileTap={{ scale: 0.88 }}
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
