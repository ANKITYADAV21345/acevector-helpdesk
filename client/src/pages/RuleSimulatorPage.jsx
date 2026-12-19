import { useState } from 'react';
import { FlaskConical, Play, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useI18n } from '../i18n/index.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { CategoryBadge, PriorityBadge, SafetyBadge } from '../components/Badges.jsx';
import { PipelineVisualizer } from '../components/PipelineVisualizer.jsx';

export function RuleSimulatorPage() {
  const { locale, t } = useI18n();
  const toast = useToast();
  const [text, setText] = useState('My laptop battery is swollen and feels hot while charging');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const run = async (sampleText = text) => {
    if (!sampleText.trim()) return;
    setLoading(true);
    try {
      setResult(await apiRequest('/admin/simulate-triage', { method: 'POST', body: { text: sampleText, locale } }));
    } catch (err) { toast.push(err.message, 'error'); } finally { setLoading(false); }
  };

  const samples = [
    'My laptop battery is swollen and feels hot while charging',
    'I clicked a phishing link and entered my password',
    'ऑफ़िस की चौथी मंजिल पर खुला तार और पानी का रिसाव है',
    'My payslip shows higher TDS tax deduction this month',
    'VPN disconnects every 5 minutes blocking staging',
    'No rush — how many earned leaves carry forward?',
  ];

  return (
    <div className="space-y-5 animate-fade">
      <div>
        <h1 className="font-display text-2xl font-extrabold flex items-center gap-2"><FlaskConical className="w-6 h-6 text-violet-600" />{t('simulator.title')}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{t('simulator.sub')}</p>
      </div>

      <div className="nx-card p-5 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {samples.map((s) => (
            <button key={s} type="button" onClick={() => { setText(s); run(s); }} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-obsidian-800 px-2.5 py-1 text-xs hover:border-violet-400 transition">{s}</button>
          ))}
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input id="sim-input" aria-label={t('simulator.inputPh')} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('simulator.inputPh')} className="nx-input flex-1" />
          <button type="button" disabled={loading} onClick={() => run()} className="nx-btn-ai shrink-0"><Play className="w-4 h-4" />{t('simulator.runBtn')}</button>
        </div>
      </div>

      {result && (
        <div className="space-y-4 animate-fade">
          <div className="nx-card p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-slate-500">Synthesized Subject</div>
              <div className="text-lg font-extrabold">{result.triage.subject}</div>
            </div>
            <div className="flex flex-wrap gap-2">
              <CategoryBadge category={result.triage.category} />
              <PriorityBadge priority={result.triage.priority} />
              <SafetyBadge severity={result.triage.safety?.severity} />
            </div>
          </div>

          {result.triage.safety?.flagged && (
            <div className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 p-4 text-xs text-rose-950 dark:text-rose-100 space-y-1">
              <div className="flex items-center gap-1.5 font-bold"><ShieldAlert className="w-4 h-4" />{result.triage.safety.flag}</div>
              <p>{result.triage.safety.summary}</p>
            </div>
          )}

          <PipelineVisualizer pipeline={result.pipeline} engine="fallback" />

          <details className="nx-card overflow-hidden">
            <summary className="cursor-pointer select-none px-5 py-3 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50/70 dark:hover:bg-white/[0.03] transition">
              {t('simulator.jsonTitle')} (click to expand)
            </summary>
            <div className="p-4 pt-0">
              <pre className="rounded-xl bg-obsidian-950 text-teal-200 p-4 text-[11px] overflow-x-auto max-h-80">{JSON.stringify(result, null, 2)}</pre>
            </div>
          </details>
        </div>
      )}
    </div>
  );
}
