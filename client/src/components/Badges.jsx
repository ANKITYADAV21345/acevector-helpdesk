import { useEffect, useState } from 'react';
import { ShieldAlert, Sparkles, Cpu, Clock, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';

const STATUS_META = {
  Open: {
    dot: 'bg-sky-500',
    pill: 'bg-sky-50/90 text-sky-800 border-sky-200/80 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/25',
    card: 'border-l-[4px] border-l-sky-500 bg-gradient-to-r from-sky-50/90 via-white/95 to-white/95 dark:from-sky-950/40 dark:via-[#0b1019]/85 dark:to-[#0b1019]/85',
  },
  'In Progress': {
    dot: 'bg-indigo-500',
    pill: 'bg-indigo-50/90 text-indigo-800 border-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/25',
    card: 'border-l-[4px] border-l-indigo-500 bg-gradient-to-r from-indigo-50/90 via-white/95 to-white/95 dark:from-indigo-950/40 dark:via-[#0b1019]/85 dark:to-[#0b1019]/85',
  },
  'Waiting on Employee': {
    dot: 'bg-amber-500',
    pill: 'bg-amber-50/90 text-amber-800 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/25',
    card: 'border-l-[4px] border-l-amber-500 bg-gradient-to-r from-amber-50/90 via-white/95 to-white/95 dark:from-amber-950/40 dark:via-[#0b1019]/85 dark:to-[#0b1019]/85',
  },
  Resolved: {
    dot: 'bg-emerald-500',
    pill: 'bg-emerald-50/90 text-emerald-800 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/25',
    card: 'border-l-[4px] border-l-emerald-500 bg-gradient-to-r from-emerald-50/90 via-white/95 to-white/95 dark:from-emerald-950/35 dark:via-[#0b1019]/85 dark:to-[#0b1019]/85',
  },
  Closed: {
    dot: 'bg-slate-400',
    pill: 'bg-slate-100/90 text-slate-700 border-slate-200/80 dark:bg-white/[0.06] dark:text-slate-300 dark:border-white/10',
    card: 'border-l-[4px] border-l-slate-400 bg-gradient-to-r from-slate-100/85 via-white/95 to-white/95 dark:from-slate-800/40 dark:via-[#0b1019]/85 dark:to-[#0b1019]/85',
  },
};

const PRIO_META = {
  Critical: { cls: 'text-red-700 dark:text-red-400', bar: 'bg-red-600' },
  High: { cls: 'text-amber-700 dark:text-amber-400', bar: 'bg-amber-500' },
  Medium: { cls: 'text-slate-600 dark:text-slate-300', bar: 'bg-slate-400' },
  Low: { cls: 'text-slate-500 dark:text-slate-400', bar: 'bg-slate-300 dark:bg-slate-600' },
};

export function getTicketCardTone(tk) {
  if (!tk) return '';
  return (STATUS_META[tk.status] || STATUS_META.Open).card;
}

export function StatusBadge({ status }) {
  const { t } = useI18n();
  const meta = STATUS_META[status] || STATUS_META.Open;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${meta.pill}`}>
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${meta.dot}`} />
      {t(`status.${status}`, status)}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  const { t } = useI18n();
  const meta = PRIO_META[priority] || PRIO_META.Medium;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${meta.cls}`}>
      {priority === 'Critical' ? (
        <AlertTriangle className="w-3 h-3 shrink-0" />
      ) : (
        <span className={`h-2 w-0.5 rounded-full shrink-0 ${meta.bar}`} />
      )}
      {t(`priority.${priority}`, priority)}
    </span>
  );
}

export function CategoryBadge({ category }) {
  const { t } = useI18n();
  return (
    <span className="inline-flex items-center rounded bg-slate-100 dark:bg-white/[0.06] px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
      {t(`categories.${category}`, category)}
    </span>
  );
}

export function SafetyBadge({ severity }) {
  if (!severity || severity === 'none') return null;
  const crit = severity === 'critical';
  return (
    <span
      title={crit ? 'Marked urgent for safety — team notified immediately' : 'Extra care recommended'}
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold tracking-tight whitespace-nowrap ${
        crit
          ? 'bg-red-50 text-red-700 border-red-200/90 dark:bg-red-500/10 dark:text-red-300 dark:border-red-500/25'
          : 'bg-amber-50 text-amber-800 border-amber-200/90 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/25'
      }`}
    >
      <ShieldAlert className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
      {crit ? 'Urgent Safety' : 'Heads Up'}
    </span>
  );
}

export function EngineBadge({ engine, latencyMs }) {
  const { t } = useI18n();
  if (engine === 'gemini') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap nx-tabular">
        <Sparkles className="w-3 h-3 text-slate-500" />
        {t('common.gemini')}{latencyMs ? ` · ${latencyMs}ms` : ''}
      </span>
    );
  }
  if (engine === 'manual') {
    return <span className="inline-flex items-center rounded-md border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">{t('common.manual')}</span>;
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
      <Cpu className="w-3 h-3 text-slate-400" />
      {t('common.fallback')}
    </span>
  );
}

function fmtDiff(ms) {
  const totalSec = Math.floor(Math.abs(ms) / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

export function SlaPill({ sla, live = false }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!live || !sla?.due_at || ['met', 'missed'].includes(sla.state)) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [live, sla?.due_at, sla?.state]);

  if (!sla) return null;
  if (sla.state === 'met') {
    return (
      <span title="Resolved on time" className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />On time
      </span>
    );
  }
  if (sla.state === 'missed') {
    return (
      <span title="Finished past target time" className="inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-400 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />Late
      </span>
    );
  }

  const diffMs = sla.due_at ? new Date(sla.due_at).getTime() - now : sla.remaining_minutes * 60000;
  const label = fmtDiff(diffMs);
  if (diffMs < 0) {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-red-700 dark:text-red-400 whitespace-nowrap nx-tabular" title="Past target response time">
        <AlertTriangle className="w-3 h-3" aria-hidden="true" />{label} overdue
      </span>
    );
  }
  if (sla.state === 'at_risk') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap nx-tabular" title="Due soon">
        <Clock className="w-3 h-3" aria-hidden="true" />Due in {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-mono text-xs font-normal text-slate-500 dark:text-slate-400 whitespace-nowrap nx-tabular" title="Target time remaining">
      <Clock className="w-3 h-3 text-slate-400" aria-hidden="true" />{label} left
    </span>
  );
}
