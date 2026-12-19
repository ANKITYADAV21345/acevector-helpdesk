import { useCallback, useEffect, useState } from 'react';
import { Download, Zap, Database, Sparkles, Cpu, ShieldAlert } from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend, PieChart, Pie, Cell } from 'recharts';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useI18n } from '../i18n/index.jsx';

function NxTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white/95 dark:bg-obsidian-900/95 backdrop-blur-md px-3.5 py-2.5 shadow-xl text-xs space-y-1">
      {label && <div className="font-bold text-slate-900 dark:text-white mb-1">{label}</div>}
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color || entry.fill }} />
            {entry.name}
          </span>
          <span className="font-bold font-mono nx-tabular text-slate-900 dark:text-white">{entry.value}</span>
        </div>
      ))}
    </div>
  );
}

export function AnalyticsPage() {
  const { user, refreshMe } = useAuth();
  const { subscribe } = useRealtime();
  const { t } = useI18n();
  const toast = useToast();
  const isAdmin = user?.role === 'ADMIN';
  const [range, setRange] = useState('all');
  const [data, setData] = useState(null);
  const [sweeping, setSweeping] = useState(false);

  const load = useCallback(async () => {
    try { setData(await apiRequest(`/analytics?range=${range}`)); } catch (err) { toast.push(err.message, 'error'); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => subscribe((evt) => {
    if (['ticket_created', 'ticket_updated', 'tickets_bulk_updated'].includes(evt.type)) load();
  }), [subscribe, load]);

  const runSweep = async () => {
    setSweeping(true);
    try {
      const r = await apiRequest('/admin/escalation-sweep', { method: 'POST' });
      toast.push(r.summary, r.newly_escalated > 0 ? 'info' : 'success');
      await load();
      await refreshMe();
    } catch (err) { toast.push(err.message, 'error'); } finally { setSweeping(false); }
  };

  const exportCsv = async () => {
    const blob = await apiRequest('/analytics/export-csv', { raw: true });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'acevector-analytics.csv'; a.click(); URL.revokeObjectURL(url);
  };

  if (!data) return <div className="nx-card p-10 text-center text-sm text-slate-500">{t('common.loading')}</div>;
  const { kpis } = data;
  const engineData = [{ name: t('common.gemini'), value: kpis.ai_gemini_count }, { name: t('common.fallback'), value: kpis.ai_fallback_count }];

  return (
    <div className="space-y-6 animate-fade">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 dark:text-teal-300 mb-1.5"><Database className="w-3 h-3" />{t('common.liveDb')}</span>
          <h1 className="font-display text-2xl font-extrabold">{t('analytics.title')}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{t('analytics.sub')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-obsidian-900 p-1">
            {[['7d', t('analytics.r7')], ['14d', t('analytics.r14')], ['30d', t('analytics.r30')], ['all', t('analytics.rAll')]].map(([id, lbl]) => (
              <button key={id} type="button" onClick={() => setRange(id)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${range === id ? 'bg-obsidian-900 dark:bg-teal-600 text-white' : 'text-slate-500'}`}>{lbl}</button>
            ))}
          </div>
          {isAdmin && (
            <button type="button" disabled={sweeping} onClick={runSweep} className="nx-btn-ai py-2 text-xs">
              <Zap className="w-3.5 h-3.5" />{sweeping ? t('common.loading') : t('analytics.sweepBtn')}
            </button>
          )}
          <button type="button" onClick={exportCsv} className="nx-btn-ghost py-2 text-xs"><Download className="w-3.5 h-3.5" />{t('common.exportCsv')}</button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { l: t('analytics.total'), v: kpis.total_tickets, s: `${kpis.resolved_tickets} resolved`, c: '' },
          { l: t('analytics.open'), v: kpis.open_tickets, s: `${kpis.sla_breached_open} breached`, c: kpis.sla_breached_open > 0 ? 'text-rose-600 dark:text-rose-400' : '' },
          { l: t('analytics.slaComp'), v: `${kpis.sla_compliance_pct}%`, s: `${kpis.escalated_total} escalated`, c: 'text-teal-600 dark:text-teal-400' },
          { l: t('analytics.safety'), v: kpis.safety_critical_total, s: 'Hard-rule Critical', c: 'text-rose-600 dark:text-rose-400', icon: ShieldAlert },
          { l: t('analytics.avgRes'), v: kpis.avg_resolution_hours == null ? '—' : `${kpis.avg_resolution_hours}h`, s: 'Live average', c: '' },
          { l: t('analytics.csat'), v: kpis.avg_csat == null ? '—' : `${kpis.avg_csat}/5`, s: `${kpis.csat_count} ratings`, c: 'text-amber-600 dark:text-amber-400' },
          { l: t('analytics.deflection'), v: `${kpis.ai_deflection_pct}%`, s: `${kpis.ai_total_interactions} AI logs`, c: 'text-violet-600 dark:text-violet-400', icon: Sparkles },
          { l: 'Gemini / Fallback', v: `${kpis.ai_gemini_count} / ${kpis.ai_fallback_count}`, s: 'Provenance split', c: 'text-teal-600 dark:text-teal-400', icon: Cpu },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.l} className="nx-card-interactive p-5 space-y-2">
              <div className="flex items-center justify-between"><span className="nx-section-label">{k.l}</span>{Icon && <Icon className="w-4 h-4 text-slate-400" />}</div>
              <div className={`font-display text-3xl font-extrabold nx-tabular tracking-tight ${k.c}`}>{k.v}</div>
              <div className="text-[11px] text-slate-500">{k.s}</div>
            </div>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 nx-card p-5 space-y-3">
          <h2 className="text-sm font-bold">{t('analytics.trend')}</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.daily_trend} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" strokeOpacity={0.2} />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip content={<NxTooltip />} />
                <Legend />
                <Area type="monotone" dataKey="created" stroke="#7C3AED" fill="#7C3AED" fillOpacity={0.14} strokeWidth={2} />
                <Area type="monotone" dataKey="resolved" stroke="#0D9488" fill="#0D9488" fillOpacity={0.18} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="lg:col-span-4 nx-card p-5 space-y-3">
          <h2 className="text-sm font-bold">{t('analytics.engChart')}</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={engineData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={3}>
                  <Cell fill="#7C3AED" /><Cell fill="#0D9488" />
                </Pie>
                <Tooltip content={<NxTooltip />} /><Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 nx-card p-5 space-y-3">
          <h2 className="text-sm font-bold">{t('analytics.catChart')}</h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.by_category} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" strokeOpacity={0.2} />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip content={<NxTooltip />} />
                <Bar dataKey="count" fill="#0D9488" radius={[6, 6, 0, 0]} />
                <Bar dataKey="open_count" fill="#7C3AED" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="lg:col-span-6 nx-card p-5 space-y-3">
          <h2 className="text-sm font-bold">{t('analytics.sweepsTitle')}</h2>
          {data.recent_sweeps?.length === 0 ? <p className="text-xs text-slate-500 py-8 text-center">No escalation sweeps run yet. Click “{t('analytics.sweepBtn')}” above to scan open tickets.</p> : (
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {data.recent_sweeps.map((sw) => (
                <div key={sw.id} className="nx-subtle p-3 text-xs space-y-0.5">
                  <div className="flex justify-between font-bold"><span>{sw.newly_escalated} newly escalated</span><span className="text-[10px] text-slate-400">{new Date(sw.created_at).toLocaleString()}</span></div>
                  <p className="text-slate-600 dark:text-slate-400">{sw.summary}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="nx-card overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-sm font-bold">{t('analytics.agents')}</div>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-obsidian-800/60 text-xs font-semibold text-slate-500">
            <tr><th className="px-5 py-2.5 text-left">Agent</th><th className="px-5 py-2.5 text-left">Team</th><th className="px-5 py-2.5 text-right">Open</th><th className="px-5 py-2.5 text-right">Resolved</th><th className="px-5 py-2.5 text-right">Avg (h)</th><th className="px-5 py-2.5 text-right">CSAT</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.agent_performance.map((ag) => {
              const ini = ag.name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
              return (
                <tr key={ag.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.025] transition">
                  <td className="px-5 py-3 font-semibold flex items-center gap-2.5">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-slate-800 to-indigo-900 text-[10px] font-bold text-teal-300">{ini}</span>
                    {ag.name}
                  </td>
                  <td className="px-5 py-3 text-slate-500">{ag.team_name}</td>
                  <td className="px-5 py-3 text-right font-mono nx-tabular">{ag.open_count}</td>
                  <td className="px-5 py-3 text-right font-mono nx-tabular font-bold text-teal-600 dark:text-teal-400">{ag.resolved_count}</td>
                  <td className="px-5 py-3 text-right font-mono nx-tabular">{ag.avg_hours ?? '—'}</td>
                  <td className="px-5 py-3 text-right font-mono nx-tabular font-semibold">{ag.avg_csat ?? '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
