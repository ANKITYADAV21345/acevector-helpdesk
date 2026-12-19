import { Check } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';

/**
 * Maps real backend ticket status + owner assignment to the 4 human-friendly progress steps:
 *   0: Submitted        (Open, not yet assigned)
 *   1: Under Review     (Open, assigned to a team/specialist)
 *   2: In Progress      (In Progress or Waiting on Employee)
 *   3: Resolved         (Resolved or Closed)
 */
export function getProgressStep(ticket) {
  const status = ticket?.status || 'Open';
  if (status === 'Resolved' || status === 'Closed') return 3;
  if (status === 'In Progress' || status === 'Waiting on Employee') return 2;
  if (ticket?.assigned_owner_id || ticket?.owner_name) return 1;
  return 0;
}

export function TicketProgress({ ticket, compact = false }) {
  const { t } = useI18n();
  const current = getProgressStep(ticket);
  const isWaiting = ticket?.status === 'Waiting on Employee';
  const isClosed = ticket?.status === 'Closed';

  const steps = [
    { key: 'submitted', label: t('progress.submitted'), desc: t('progress.submittedDesc') },
    { key: 'review', label: t('progress.review'), desc: t('progress.reviewDesc') },
    { key: 'inProgress', label: t('progress.inProgress'), desc: isWaiting ? t('progress.waitingDesc') : t('progress.inProgressDesc') },
    { key: 'resolved', label: t('progress.resolved'), desc: isClosed ? t('progress.closedDesc') : t('progress.resolvedDesc') },
  ];

  if (compact) {
    return (
      <div
        className="flex items-center gap-1"
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={4}
        aria-valuenow={current + 1}
        aria-label={`Progress: ${steps[current].label}`}
        title={`Step ${current + 1} of 4: ${steps[current].label}`}
      >
        {steps.map((step, i) => (
          <div
            key={step.key}
            className={`h-1 flex-1 rounded-full transition-colors ${
              i <= current
                ? (i === 3 ? 'bg-emerald-500' : isWaiting && i === 2 ? 'bg-amber-500' : 'bg-slate-900 dark:bg-sky-400')
                : 'bg-slate-200 dark:bg-white/[0.10]'
            }`}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="nx-card p-5" role="region" aria-label="Request progress">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
          Request Progress
        </span>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Step <strong className="text-slate-900 dark:text-white">{current + 1}</strong> of 4 · {steps[current].label}
          {isWaiting ? ` (${t('status.Waiting on Employee')})` : ''}
        </span>
      </div>

      <ol className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-2">
        {steps.map((step, i) => {
          const done = i < current || (i === 3 && current === 3);
          const active = i === current && current < 3;
          const barActive = i < current;
          return (
            <li key={step.key} className="relative flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                    done
                      ? 'bg-emerald-600 text-white'
                      : active
                        ? (isWaiting ? 'bg-amber-500 text-white ring-4 ring-amber-500/15' : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 ring-4 ring-slate-900/10 dark:ring-white/15')
                        : 'bg-slate-100 dark:bg-white/[0.08] text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {done ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : i + 1}
                </div>
                {i < steps.length - 1 && (
                  <div
                    className={`hidden sm:block h-0.5 flex-1 rounded-full ${
                      barActive ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-white/[0.10]'
                    }`}
                  />
                )}
              </div>
              <div className="pr-2">
                <div className={`text-xs font-semibold ${i <= current ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'}`}>
                  {step.label}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                  {step.desc}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
