export function PostSkeleton() {
  return (
    <div className="mm-card rounded-2xl p-5 animate-pulse">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-full bg-slate-200/80 dark:bg-slate-800 shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="h-3.5 w-36 bg-slate-200/80 dark:bg-slate-800 rounded-md" />
          <div className="h-3 w-24 bg-slate-100 dark:bg-slate-800/60 rounded-md" />
        </div>
      </div>
      <div className="mt-4 space-y-2">
        <div className="h-3.5 w-full bg-slate-200/80 dark:bg-slate-800 rounded-md" />
        <div className="h-3.5 w-4/5 bg-slate-200/80 dark:bg-slate-800 rounded-md" />
      </div>
      <div className="mt-4 h-48 w-full bg-slate-100 dark:bg-slate-800/60 rounded-xl" />
      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-6">
        <div className="h-4 w-12 bg-slate-200/80 dark:bg-slate-800 rounded-md" />
        <div className="h-4 w-12 bg-slate-200/80 dark:bg-slate-800 rounded-md" />
        <div className="h-4 w-12 bg-slate-200/80 dark:bg-slate-800 rounded-md" />
      </div>
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="mm-card rounded-2xl overflow-hidden animate-pulse">
      <div className="h-44 sm:h-52 bg-slate-200/80 dark:bg-slate-800" />
      <div className="px-6 pb-6">
        <div className="-mt-12 w-24 h-24 rounded-full bg-slate-300/80 dark:bg-slate-700 border-4 border-white dark:border-slate-900" />
        <div className="mt-4 space-y-2.5">
          <div className="h-5 w-44 bg-slate-200/80 dark:bg-slate-800 rounded-md" />
          <div className="h-3.5 w-28 bg-slate-100 dark:bg-slate-800/60 rounded-md" />
          <div className="h-3.5 w-3/4 bg-slate-100 dark:bg-slate-800/60 rounded-md" />
        </div>
      </div>
    </div>
  );
}

export function ConversationListSkeleton() {
  return (
    <div className="space-y-1.5 p-2.5">
      {[1, 2, 3, 4].map((n) => (
        <div key={n} className="flex items-center gap-3 p-3 rounded-xl animate-pulse">
          <div className="w-11 h-11 rounded-full bg-slate-200/80 dark:bg-slate-800 shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-28 bg-slate-200/80 dark:bg-slate-800 rounded-md" />
            <div className="h-3 w-44 bg-slate-100 dark:bg-slate-800/60 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}
