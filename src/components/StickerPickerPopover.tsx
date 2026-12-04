import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Lock, Sparkles, X } from 'lucide-react';
import { STICKER_PACKS } from '../data/stickers';
import type { StickerPackId } from '../types';
import { StickerView } from './StickerView';

interface StickerPickerPopoverProps {
  open: boolean;
  unlockedPacks: Set<string>;
  isAdmin: boolean;
  onClose: () => void;
  onSelectSticker: (stickerId: string) => void;
  onOpenStore?: () => void;
}

export function StickerPickerPopover({
  open,
  unlockedPacks,
  isAdmin,
  onClose,
  onSelectSticker,
  onOpenStore,
}: StickerPickerPopoverProps) {
  const [activePackId, setActivePackId] = useState<StickerPackId>(STICKER_PACKS[0].id);

  const activePack =
    STICKER_PACKS.find((p) => p.id === activePackId) || STICKER_PACKS[0];
  const isUnlocked = isAdmin || unlockedPacks.has(activePack.id);

  return (
    <AnimatePresence>
      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className="absolute bottom-13 left-0 z-30 w-[300px] sm:w-[330px] rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-neutral-200 dark:border-slate-700 shadow-2xl overflow-hidden"
          >
            {/* Вкладки стикерпаков */}
            <div className="flex items-center justify-between gap-1 px-2.5 py-2 border-b border-neutral-100 dark:border-slate-800">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {STICKER_PACKS.map((pack) => {
                  const active = pack.id === activePack.id;
                  const packUnlocked = isAdmin || unlockedPacks.has(pack.id);
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => setActivePackId(pack.id)}
                      className={`px-2.5 py-1 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0 ${
                        active
                          ? 'bg-[#FFF2EF] dark:bg-blue-950 text-[#FF5238] dark:text-blue-300'
                          : 'text-neutral-500 dark:text-slate-400 hover:bg-neutral-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{pack.badge}</span>
                      <span className="truncate max-w-[90px]">{pack.title.split(' ')[0]}</span>
                      {!packUnlocked && <Lock className="w-3 h-3 opacity-65" />}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-7 h-7 rounded-lg text-neutral-400 hover:bg-neutral-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-3">
              <p className="text-[11px] font-bold text-neutral-500 dark:text-slate-400 mb-2">
                {activePack.title}
              </p>

              {isUnlocked ? (
                <div className="grid grid-cols-4 gap-2 max-h-56 overflow-y-auto thin-scrollbar">
                  {activePack.stickers.map((sticker) => (
                    <motion.button
                      key={sticker.id}
                      whileHover={{ scale: 1.07 }}
                      whileTap={{ scale: 0.9 }}
                      type="button"
                      onClick={() => {
                        onSelectSticker(sticker.id);
                        onClose();
                      }}
                      title={sticker.title}
                      className="flex items-center justify-center cursor-pointer rounded-2xl"
                    >
                      <StickerView stickerId={sticker.id} size="sm" />
                    </motion.button>
                  ))}
                </div>
              ) : (
                <div className="py-5 px-3 text-center space-y-3 bg-neutral-50 dark:bg-slate-800/60 rounded-2xl">
                  <div className="flex justify-center gap-2 opacity-80">
                    {activePack.stickers.slice(0, 3).map((s) => (
                      <div key={s.id} className="scale-90">
                        <StickerView stickerId={s.id} size="sm" />
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-neutral-600 dark:text-slate-300">
                    Этот стикерпак можно открыть в магазине доната по СБП.
                  </p>
                  {onOpenStore && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenStore();
                      }}
                      className="h-9 px-3.5 rounded-xl bg-[#FF5238] dark:bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Открыть в магазине</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
