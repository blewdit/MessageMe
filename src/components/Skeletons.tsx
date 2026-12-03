export function PostSkeleton() {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-5 animate-pulse">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-full bg-neutral-200 dark:bg-slate-800 shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="h-3.5 w-36 bg-neutral-200 dark:bg-slate-800 rounded" />
          <div className="h-3 w-24 bg-neutral-100 dark:bg-slate-800/60 rounded" />
        </div>
      </div>
      <div className="mt-4 space-y-2">
        <div className="h-3.5 w-full bg-neutral-200 dark:bg-slate-800 rounded" />
        <div className="h-3.5 w-4/5 bg-neutral-200 dark:bg-slate-800 rounded" />
      </div>
      <div className="mt-4 h-48 w-full bg-neutral-100 dark:bg-slate-800/60 rounded-xl" />
      <div className="mt-4 flex items-center gap-6">
        <div className="h-4 w-12 bg-neutral-200 dark:bg-slate-800 rounded" />
        <div className="h-4 w-12 bg-neutral-200 dark:bg-slate-800 rounded" />
        <div className="h-4 w-12 bg-neutral-200 dark:bg-slate-800 rounded" />
      </div>
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 overflow-hidden animate-pulse">
      <div className="h-44 bg-neutral-200 dark:bg-slate-800" />
      <div className="px-6 pb-6">
        <div className="-mt-12 w-24 h-24 rounded-full bg-neutral-300 dark:bg-slate-700 border-4 border-white dark:border-slate-900" />
        <div className="mt-4 space-y-2.5">
          <div className="h-5 w-44 bg-neutral-200 dark:bg-slate-800 rounded" />
          <div className="h-3.5 w-28 bg-neutral-100 dark:bg-slate-800/60 rounded" />
          <div className="h-3.5 w-3/4 bg-neutral-100 dark:bg-slate-800/60 rounded" />
        </div>
      </div>
    </div>
  );
}

export function ConversationListSkeleton() {
  return (
    <div className="space-y-1 p-2">
      {[1, 2, 3, 4].map((n) => (
        <div key={n} className="flex items-center gap-3 p-3 rounded-xl animate-pulse">
          <div className="w-11 h-11 rounded-full bg-neutral-200 dark:bg-slate-800 shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-28 bg-neutral-200 dark:bg-slate-800 rounded" />
            <div className="h-3 w-44 bg-neutral-100 dark:bg-slate-800/60 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}
