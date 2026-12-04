import { motion } from 'motion/react';

interface SplashScreenProps {
  subtitle?: string;
}

export function SplashScreen({ subtitle = 'Загружаем чаты, ленту и рилсы...' }: SplashScreenProps) {
  return (
    <div className="fixed inset-0 z-[100] bg-[#F6F6F8] dark:bg-[#070B14] flex flex-col items-center justify-center px-6 overflow-hidden select-none">
      {/* Фоновое мягкое сияние */}
      <motion.div
        animate={{
          scale: [1, 1.15, 1],
          opacity: [0.35, 0.65, 0.35],
        }}
        transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute w-80 h-80 rounded-full bg-gradient-to-tr from-[#FF5238]/20 via-amber-400/15 to-rose-500/20 dark:from-blue-600/25 dark:via-cyan-400/15 dark:to-indigo-500/25 blur-3xl pointer-events-none"
      />

      <div className="relative flex flex-col items-center">
        {/* Вращающееся орбитальное кольцо в стиле Telegram / Instagram */}
        <div className="relative w-24 h-24 flex items-center justify-center">
          <motion.span
            animate={{ rotate: 360 }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'linear' }}
            className="absolute inset-0 rounded-[30px] p-[2.5px] bg-gradient-to-tr from-[#FF5238] via-amber-400 to-rose-500 dark:from-blue-500 dark:via-cyan-400 dark:to-indigo-500"
            style={{
              WebkitMask:
                'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
              WebkitMaskComposite: 'xor',
              maskComposite: 'exclude',
            }}
          />

          <motion.div
            initial={{ scale: 0.72, opacity: 0, rotate: -10 }}
            animate={{ scale: [1, 1.04, 1], opacity: 1, rotate: 0 }}
            transition={{
              scale: { duration: 2, repeat: Infinity, ease: 'easeInOut' },
              opacity: { duration: 0.45, ease: [0.16, 1, 0.3, 1] },
              rotate: { type: 'spring', stiffness: 260, damping: 20 },
            }}
            className="w-18 h-18 rounded-[24px] bg-gradient-to-br from-[#FF5238] to-[#FF7A2F] dark:from-blue-600 dark:to-cyan-500 shadow-2xl shadow-[#FF5238]/30 dark:shadow-blue-600/35 flex items-center justify-center"
          >
            <svg
              viewBox="0 0 36 36"
              fill="none"
              className="w-10 h-10 text-white"
              aria-hidden="true"
            >
              <motion.path
                d="M9 11.5C9 9.567 10.567 8 12.5 8h11C25.433 8 27 9.567 27 11.5v9c0 1.933-1.567 3.5-3.5 3.5H16l-5.2 4.1a.8.8 0 0 1-1.3-.62V24h-.05A2.45 2.45 0 0 1 7 21.55v-8.05"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.9, ease: 'easeOut' }}
              />
              <motion.circle
                cx="14.5"
                cy="16"
                r="1.6"
                fill="currentColor"
                animate={{ y: [0, -2.5, 0] }}
                transition={{ duration: 0.9, repeat: Infinity, delay: 0 }}
              />
              <motion.circle
                cx="18.5"
                cy="16"
                r="1.6"
                fill="currentColor"
                animate={{ y: [0, -2.5, 0] }}
                transition={{ duration: 0.9, repeat: Infinity, delay: 0.16 }}
              />
              <motion.circle
                cx="22.5"
                cy="16"
                r="1.6"
                fill="currentColor"
                animate={{ y: [0, -2.5, 0] }}
                transition={{ duration: 0.9, repeat: Infinity, delay: 0.32 }}
              />
            </svg>
          </motion.div>
        </div>

        {/* Название бренда */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12, duration: 0.45 }}
          className="mt-5 text-center space-y-1.5"
        >
          <h1 className="text-2xl font-extrabold tracking-tight text-[#141416] dark:text-white">
            Message<span className="text-[#FF5238] dark:text-blue-400">Me</span>
          </h1>
          <p className="text-xs font-medium text-neutral-500 dark:text-slate-400">
            {subtitle}
          </p>
        </motion.div>

        {/* Бегущая полоса прогресса в стиле YouTube / Telegram */}
        <div className="mt-6 w-44 h-1 rounded-full bg-neutral-200 dark:bg-slate-800 overflow-hidden">
          <motion.div
            animate={{ x: ['-100%', '220%'] }}
            transition={{ duration: 1.35, repeat: Infinity, ease: 'easeInOut' }}
            className="w-1/2 h-full rounded-full bg-gradient-to-r from-[#FF5238] via-amber-400 to-[#FF7A2F] dark:from-blue-500 dark:via-cyan-400 dark:to-indigo-500"
          />
        </div>
      </div>
    </div>
  );
}
