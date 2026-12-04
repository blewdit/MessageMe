import { motion } from 'motion/react';
import { BadgeCheck } from 'lucide-react';

interface VerifiedBadgeProps {
  size?: 'xs' | 'sm' | 'md';
  className?: string;
  label?: string;
}

export function VerifiedBadge({
  size = 'sm',
  className = '',
  label = 'Подтверждённый аккаунт',
}: VerifiedBadgeProps) {
  const dims =
    size === 'xs'
      ? 'w-3.5 h-3.5'
      : size === 'md'
        ? 'w-5 h-5'
        : 'w-4 h-4';

  return (
    <motion.span
      initial={{ scale: 0.75, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 520, damping: 28 }}
      title={label}
      aria-label={label}
      className={`inline-flex items-center justify-center shrink-0 text-sky-500 dark:text-blue-400 ${className}`}
    >
      <BadgeCheck className={dims} />
    </motion.span>
  );
}
