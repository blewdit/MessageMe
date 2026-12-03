export function BrandLogo({
  size = 'md',
  showWordmark = true,
}: {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
}) {
  const iconBox =
    size === 'sm' ? 'w-8 h-8 rounded-lg' : size === 'lg' ? 'w-11 h-11 rounded-2xl' : 'w-9 h-9 rounded-xl';
  const textClass =
    size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <div className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <div
        className={`${iconBox} bg-gradient-to-br from-[#FF7A2F] via-[#FF5238] to-[#E03521] dark:from-blue-400 dark:via-blue-600 dark:to-indigo-600 flex items-center justify-center shadow-sm shadow-[#FF5238]/25 dark:shadow-blue-500/25`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="w-5 h-5 text-white"
          aria-hidden="true"
        >
          <path
            d="M4.5 6.75C4.5 5.50736 5.50736 4.5 6.75 4.5H17.25C18.4926 4.5 19.5 5.50736 19.5 6.75V14.25C19.5 15.4926 18.4926 16.5 17.25 16.5H10.5L6 20V16.5H6.75C5.50736 16.5 4.5 15.4926 4.5 14.25V6.75Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M8.5 10.5H15.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </div>
      {showWordmark && (
        <span
          className={`font-display font-extrabold tracking-tight text-[#141416] dark:text-slate-100 ${textClass}`}
        >
          Message<span className="text-[#FF5238] dark:text-blue-400">Me</span>
        </span>
      )}
    </div>
  );
}
