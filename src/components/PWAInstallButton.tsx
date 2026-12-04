import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, Download, MonitorSmartphone, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'mobile-menu' | 'settings';
  onActionTaken?: () => void;
}

export function PWAInstallButton({
  variant = 'settings',
  onActionTaken,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  // Скрываем кнопку установки, если приложение уже запущено в standalone-режиме
  if (isInstalled) {
    return null;
  }

  // В сайдбаре и мобильном меню показываем только при прямом сценарии установки (Chromium prompt или iOS)
  if (variant !== 'settings' && !isInstallable && !isIOS) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      onActionTaken?.();
      return;
    }
    setGuideOpen(true);
  };

  const renderTrigger = () => {
    if (variant === 'sidebar') {
      return (
        <motion.button
          whileTap={{ scale: 0.98 }}
          type="button"
          onClick={handleClick}
          title={isIOS ? 'Установить на iPhone / iPad' : 'Установить приложение MessageMe'}
          className="w-full h-10 rounded-xl border border-[#FF5238]/30 dark:border-blue-500/35 bg-[#FFF2EF]/70 dark:bg-blue-950/40 text-[#D93822] dark:text-blue-300 hover:bg-[#FFE6E0] dark:hover:bg-blue-950/70 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden xl:inline">Установить PWA</span>
        </motion.button>
      );
    }

    if (variant === 'mobile-menu') {
      return (
        <button
          type="button"
          onClick={handleClick}
          className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#FFF2EF] dark:bg-blue-950/60 hover:bg-[#FFE6E0] dark:hover:bg-blue-950/85 flex items-center justify-between gap-3 cursor-pointer transition-colors"
        >
          <span className="flex items-center gap-3 text-sm font-semibold text-[#D93822] dark:text-blue-300">
            <Download className="w-4 h-4 shrink-0" />
            {isIOS ? 'Установить на iPhone' : 'Установить приложение'}
          </span>
          <ChevronRight className="w-4 h-4 text-[#FF5238] dark:text-blue-400" />
        </button>
      );
    }

    return (
      <section className="mm-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center shrink-0">
            <MonitorSmartphone className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Приложение MessageMe (PWA)
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              {isInstallable
                ? 'Установите MessageMe на рабочий стол Windows, Android или Mac для запуска в отдельном окне.'
                : isIOS
                  ? 'Добавьте MessageMe на экран «Домой» в Safari — приложение откроется как нативное.'
                  : 'Откройте MessageMe как самостоятельное приложение на компьютере, планшете или телефоне.'}
            </p>
          </div>
        </div>

        <motion.button
          whileTap={{ scale: 0.97 }}
          type="button"
          onClick={handleClick}
          className="h-11 px-4 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>
            {isInstallable
              ? 'Установить приложение'
              : isIOS
                ? 'Установить на iPhone'
                : 'Как установить'}
          </span>
        </motion.button>
      </section>
    );
  };

  return (
    <>
      {renderTrigger()}

      <AnimatePresence>
        {guideOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setGuideOpen(false)}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      {isIOS ? 'Установка на iPhone / iPad' : 'Установка MessageMe'}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Быстрый запуск с рабочего стола без браузерной панели
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  aria-label="Закрыть инструкцию"
                  className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isIOS ? (
                <ol className="space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
                  <li className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-[#FF5238] dark:bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span className="leading-relaxed">
                      Откройте MessageMe в <strong>Safari</strong> и нажмите кнопку{' '}
                      <strong className="inline-flex items-center gap-1">
                        <Share className="w-3.5 h-3.5 text-[#FF5238] dark:text-blue-400" />
                        Поделиться
                      </strong>{' '}
                      в нижней панели.
                    </span>
                  </li>
                  <li className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-[#FF5238] dark:bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <span className="leading-relaxed">
                      Прокрутите меню вниз и выберите{' '}
                      <strong>На экран «Домой»</strong>, затем нажмите <strong>Добавить</strong>.
                    </span>
                  </li>
                </ol>
              ) : (
                <ol className="space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
                  <li className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-[#FF5238] dark:bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span className="leading-relaxed">
                      Откройте сайт в отдельной вкладке <strong>Chrome</strong>,{' '}
                      <strong>Edge</strong> или <strong>Яндекс Браузера</strong>.
                    </span>
                  </li>
                  <li className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-[#FF5238] dark:bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <span className="leading-relaxed">
                      Нажмите значок установки в адресной строке или откройте меню браузера и
                      выберите <strong>Установить приложение MessageMe</strong>.
                    </span>
                  </li>
                </ol>
              )}

              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="w-full h-11 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-100 transition-colors cursor-pointer"
              >
                Понятно
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
