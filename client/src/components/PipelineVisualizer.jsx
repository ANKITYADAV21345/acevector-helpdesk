import { useState } from 'react';
import { ShieldAlert, Layers, Gauge, Copy, CheckCircle2, AlertTriangle, ChevronDown, ArrowRight } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { EngineBadge } from './Badges.jsx';

const ICONS = {
  safety_sentinel: ShieldAlert,
  category_classifier: Layers,
  priority_sla: Gauge,
  duplicate_kb: Copy,
};

function stageTone(status) {
  if (status === 'triggered') return 'border-rose-300/90 dark:border-rose-500/40 bg-rose-50/80 dark:bg-rose-500/10 text-rose-900 dark:text-rose-200';
  if (status === 'advisory') return 'border-amber-300/90 dark:border-amber-500/40 bg-amber-50/80 dark:bg-amber-500/10 text-amber-900 dark:text-amber-200';
  if (status === 'matched') return 'border-teal-300/90 dark:border-teal-500/35 bg-teal-50/70 dark:bg-teal-500/10 text-teal-900 dark:text-teal-200';
  if (status === 'clear') return 'border-emerald-200 dark:border-emerald-500/25 bg-emerald-50/50 dark:bg-emerald-500/5 text-emerald-900 dark:text-emerald-200';
  return 'border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] text-slate-700 dark:text-slate-300';
}

export function PipelineVisualizer({ pipeline = [], engine, latencyMs, compact = false }) {
  const { t } = useI18n();
  const [selected, setSelected] = useState(null);
  if (!pipeline?.length) return null;

  const activeStage = pipeline.find((p) => p.stage === selected);

  return (
    <div className="nx-card p-5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-violet-500 shadow-[0_0_8px_rgba(139,92,246,0.6)]" />
          <span className="nx-section-label">{t('intake.pipelineTitle')}</span>
        </div>
        {engine && <EngineBadge engine={engine} latencyMs={latencyMs} />}
      </div>

      <div className={`grid gap-2 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-4'}`}>
        {pipeline.map((step, i) => {
          const Icon = ICONS[step.stage] || CheckCircle2;
          const isOpen = selected === step.stage;
          return (
            <div key={step.stage} className="relative flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelected(isOpen ? null : step.stage)}
                className={`w-full rounded-xl border p-3.5 text-left transition-all hover:shadow-sm ${stageTone(step.status)} ${isOpen ? 'ring-2 ring-violet-500/35' : ''}`}
              >
                <div className="flex items-center justify-between gap-1 mb-1.5">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider opacity-85">
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    Stage {i + 1}
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 opacity-60 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </div>
                <div className="text-xs font-bold leading-tight">{step.label}</div>
                <div className="text-[11px] font-medium opacity-80 truncate mt-0.5">{step.summary}</div>
              </button>
              {!compact && i < pipeline.length - 1 && (
                <ArrowRight className="hidden lg:block w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0 -mx-0.5" />
              )}
            </div>
          );
        })}
      </div>

      {activeStage && (
        <div className="rounded-xl border border-violet-200/80 dark:border-violet-500/30 bg-violet-50/40 dark:bg-violet-500/[0.07] p-3.5 text-xs space-y-2 animate-fade">
          <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
            {activeStage.status === 'triggered' ? <AlertTriangle className="w-3.5 h-3.5 text-rose-500" /> : <CheckCircle2 className="w-3.5 h-3.5 text-teal-500" />}
            {activeStage.label} — Inspection Detail
          </div>
          <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{activeStage.detail}</p>
          {activeStage.signals?.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {activeStage.signals.map((sig) => (
                <span key={sig} className="rounded-md bg-white dark:bg-obsidian-800 border border-slate-200 dark:border-white/10 px-2 py-0.5 font-mono text-[10px] font-medium">
                  {sig}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="text-[11px] text-slate-400 dark:text-slate-500">{t('intake.noFakePct')}</div>
    </div>
  );
}
