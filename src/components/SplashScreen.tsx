import { motion } from 'motion/react';

interface SplashScreenProps {
  subtitle?: string;
}

export function SplashScreen({ subtitle = 'Загружаем чаты, ленту и каналы...' }: SplashScreenProps) {
  return (
    <div className="fixed inset-0 z-[100] bg-[#F7F8FA] dark:bg-[#070B14] flex flex-col items-center justify-center px-6 overflow-hidden select-none">
      <div className="relative flex flex-col items-center">
        <div className="relative w-22 h-22 flex items-center justify-center">
          <motion.span
            animate={{ rotate: 360 }}
            transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
            className="absolute inset-0 rounded-[28px] border-2 border-[#FF5238]/20 border-t-[#FF5238] dark:border-blue-500/25 dark:border-t-blue-400"
          />

          <motion.div
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="w-16 h-16 rounded-[20px] bg-[#FF5238] dark:bg-blue-600 shadow-[0_14px_32px_rgba(255,82,56,0.24)] dark:shadow-[0_14px_32px_rgba(37,99,235,0.28)] flex items-center justify-center"
          >
            <svg
              viewBox="0 0 36 36"
              fill="none"
              className="w-9 h-9 text-white"
              aria-hidden="true"
            >
              <motion.path
                d="M9 11.5C9 9.567 10.567 8 12.5 8h11C25.433 8 27 9.567 27 11.5v9c0 1.933-1.567 3.5-3.5 3.5H16l-5.2 4.1a.8.8 0 0 1-1.3-.62V24h-.05A2.45 2.45 0 0 1 7 21.55v-8.05"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.75, ease: 'easeOut' }}
              />
              <motion.circle
                cx="14.5"
                cy="16"
                r="1.5"
                fill="currentColor"
                animate={{ y: [0, -2, 0] }}
                transition={{ duration: 0.9, repeat: Infinity, delay: 0 }}
              />
              <motion.circle
                cx="18.5"
                cy="16"
                r="1.5"
                fill="currentColor"
                animate={{ y: [0, -2, 0] }}
                transition={{ duration: 0.9, repeat: Infinity, delay: 0.16 }}
              />
              <motion.circle
                cx="22.5"
                cy="16"
                r="1.5"
                fill="currentColor"
                animate={{ y: [0, -2, 0] }}
                transition={{ duration: 0.9, repeat: Infinity, delay: 0.32 }}
              />
            </svg>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.3 }}
          className="mt-5 text-center space-y-1"
        >
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Message<span className="text-[#FF5238] dark:text-blue-400">Me</span>
          </h1>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {subtitle}
          </p>
        </motion.div>

        <div className="mt-5 w-40 h-1 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
          <motion.div
            animate={{ x: ['-100%', '220%'] }}
            transition={{ duration: 1.25, repeat: Infinity, ease: 'easeInOut' }}
            className="w-1/2 h-full rounded-full bg-[#FF5238] dark:bg-blue-500"
          />
        </div>
      </div>
    </div>
  );
}
