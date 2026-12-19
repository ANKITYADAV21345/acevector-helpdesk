export function BrandMark({ light = false, compact = false }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div className={`flex h-8 w-8 items-center justify-center rounded-lg shrink-0 ${
        light ? 'bg-white text-slate-900' : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
      }`}>
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
          <path d="M5 19L12 5l7 14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M8.5 14.5h7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-none">
          <div className={`text-[15px] font-semibold tracking-tight ${light ? 'text-white' : 'text-slate-900 dark:text-white'}`}>AceVector</div>
          <div className={`text-[10px] font-medium tracking-[0.04em] mt-0.5 ${light ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'}`}>Helpdesk</div>
        </div>
      )}
    </div>
  );
}
