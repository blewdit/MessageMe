import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import type { Post } from '../types';
import { PostComposer } from './PostComposer';

interface ComposerModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (post: Post) => void;
}

export function ComposerModal({ open, onClose, onCreated }: ComposerModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-3xl border border-neutral-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-neutral-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#141416]">Новая публикация</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Закрыть"
                className="w-9 h-9 rounded-xl text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-2">
              <PostComposer
                autoFocus
                onCreated={(post) => {
                  onCreated(post);
                  onClose();
                }}
              />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
