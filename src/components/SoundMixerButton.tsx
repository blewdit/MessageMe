import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, Music, Volume2, VolumeX } from 'lucide-react';
import {
  getMediaVolume,
  getSoundVolume,
  isSoundEnabled,
  playNotificationSound,
  setMediaVolume,
  setSoundEnabled,
  setSoundVolume,
  subscribeVolumeChange,
} from '../utils/sound';
import { VolumeSlider } from './VolumeSlider';

interface SoundMixerPopoverProps {
  placement?: 'sidebar' | 'topbar';
}

export function SoundMixerButton({ placement = 'sidebar' }: SoundMixerPopoverProps) {
  const [open, setOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [notifVol, setNotifVol] = useState(() => getSoundVolume());
  const [mediaVol, setMediaVol] = useState(() => getMediaVolume());

  useEffect(() => {
    return subscribeVolumeChange(() => {
      setSoundOn(isSoundEnabled());
      setNotifVol(getSoundVolume());
      setMediaVol(getMediaVolume());
    });
  }, []);

  const isMuted = !soundOn || (notifVol === 0 && mediaVol === 0);

  return (
    <div className="relative">
      <motion.button
        whileTap={{ scale: 0.92 }}
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Микшер громкости"
        aria-label="Регулятор громкости"
        className={
          placement === 'sidebar'
            ? `w-full h-10 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                open
                  ? 'border-[#FF5238]/50 dark:border-blue-500/60 bg-[#FFF2EF] dark:bg-blue-950/60 text-[#FF5238] dark:text-blue-300'
                  : 'border-neutral-200 dark:border-slate-800 text-neutral-600 dark:text-slate-300 hover:bg-neutral-50 dark:hover:bg-slate-800/70'
              }`
            : `w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                open
                  ? 'bg-[#FFF2EF] dark:bg-blue-950/70 text-[#FF5238] dark:text-blue-400'
                  : 'text-neutral-600 dark:text-slate-300 hover:bg-neutral-100 dark:hover:bg-slate-800'
              }`
        }
      >
        {isMuted ? (
          <VolumeX className="w-4 h-4 shrink-0 text-neutral-400" />
        ) : (
          <Volume2 className="w-4 h-4 shrink-0 text-[#FF5238] dark:text-blue-400" />
        )}
        {placement === 'sidebar' && (
          <span className="hidden xl:inline">
            Громкость {isMuted ? '(выкл)' : `${Math.round(notifVol * 100)}%`}
          </span>
        )}
      </motion.button>

      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: placement === 'sidebar' ? 8 : -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: placement === 'sidebar' ? 8 : -8 }}
              transition={{ type: 'spring', stiffness: 460, damping: 32 }}
              className={`z-50 w-72 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-neutral-200/90 dark:border-slate-700/80 shadow-2xl p-4 space-y-4 ${
                placement === 'sidebar'
                  ? 'fixed left-4 md:left-22 xl:left-[268px] bottom-20 origin-bottom-left'
                  : 'absolute right-0 top-12 origin-top-right'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-slate-400">
                  Звук и громкость
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = !soundOn;
                    setSoundEnabled(next);
                    if (next) playNotificationSound(true, notifVol || 0.75);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    soundOn
                      ? 'bg-[#FFF2EF] dark:bg-blue-950/70 text-[#FF5238] dark:text-blue-300'
                      : 'bg-neutral-100 dark:bg-slate-800 text-neutral-500 dark:text-slate-400'
                  }`}
                >
                  {soundOn ? 'Звуки вкл' : 'Без звука'}
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#141416] dark:text-slate-100">
                  <span className="inline-flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-[#FF5238] dark:text-blue-400" />
                    Уведомления
                  </span>
                  <button
                    type="button"
                    onClick={() => playNotificationSound(true, notifVol)}
                    className="text-[11px] font-semibold text-[#FF5238] dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Проверить
                  </button>
                </div>
                <VolumeSlider
                  value={soundOn ? notifVol : 0}
                  onChange={(v) => {
                    setNotifVol(v);
                    setSoundVolume(v);
                    if (v === 0) setSoundEnabled(false);
                  }}
                  onCommit={(v) => {
                    if (v > 0) playNotificationSound(true, v);
                  }}
                  label="Громкость уведомлений"
                />
              </div>

              <div className="space-y-1.5 pt-2 border-t border-neutral-100 dark:border-slate-800">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#141416] dark:text-slate-100">
                  <Music className="w-3.5 h-3.5 text-[#FF5238] dark:text-blue-400" />
                  <span>MP3-плеер</span>
                </div>
                <VolumeSlider
                  value={mediaVol}
                  onChange={(v) => {
                    setMediaVol(v);
                    setMediaVolume(v);
                  }}
                  label="Громкость MP3-плеера"
                />
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
