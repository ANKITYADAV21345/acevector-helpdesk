import { useEffect, useState } from 'react';
import { Radar, TrendingUp, Minus, TrendingDown, ShieldAlert, Eye, Lightbulb, BookPlus } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useI18n } from '../i18n/index.jsx';
import { CategoryBadge, PriorityBadge, StatusBadge } from '../components/Badges.jsx';

export function RootCauseRadarPage({ onOpenTicket, onNavigate }) {
  const { user } = useAuth();
  const { locale, t } = useI18n();
  const isAdmin = user?.role === 'ADMIN';
  const [data, setData] = useState(null);

  useEffect(() => {
    apiRequest(`/analytics/root-cause-radar?locale=${locale}`).then(setData).catch(() => {});
  }, [locale]);

  if (!data) return <div className="nx-card p-10 text-center text-sm text-slate-500">{t('common.loading')}</div>;

  return (
    <div className="space-y-6 animate-fade">
      <div className="rounded-xl bg-[#0b1019]/[0.84] backdrop-blur-md p-6 sm:p-7 text-white border border-white/[0.10]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="max-w-2xl space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400"><Radar className="w-3.5 h-3.5" />Root Cause Intelligence</div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">{t('radar.title')}</h1>
            <p className="text-sm text-slate-400">{t('radar.sub')}</p>
          </div>
          <span className="rounded-md border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-slate-300">{t('common.liveDb')}</span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5 pt-5 border-t border-white/[0.08]">
          {[
            { l: t('radar.analyzed'), v: data.total_tickets_analyzed, c: 'text-white' },
            { l: t('radar.clusters'), v: data.recurring_clusters_count, c: 'text-slate-100' },
            { l: t('radar.safety'), v: data.safety_clusters_count, c: 'text-red-300' },
            { l: t('radar.rising'), v: data.rising_clusters_count, c: 'text-amber-300' },
          ].map((k) => (
            <div key={k.l}>
              <div className="text-[11px] font-medium text-slate-400">{k.l}</div>
              <div className={`mt-1 text-2xl font-semibold nx-tabular ${k.c}`}>{k.v}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="nx-card p-5 space-y-2">
        <div className="flex flex-wrap justify-between gap-2"><h2 className="text-sm font-bold">{t('radar.deptChart')}</h2><span className="text-xs text-slate-500">{data.methodology_note}</span></div>
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.department_totals} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" strokeOpacity={0.2} />
              <XAxis dataKey="department" tick={{ fontSize: 12, fill: '#64748B' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} />
              <Tooltip
                contentStyle={{ backgroundColor: 'rgba(11,18,32,0.95)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', color: '#f8fafc', fontSize: '12px' }}
                cursor={{ fill: 'rgba(13,148,136,0.08)' }}
              /><Bar dataKey="count" fill="#0D9488" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="space-y-4">
        {data.clusters.map((c) => {
          const TIcon = c.trend === 'rising' ? TrendingUp : c.trend === 'easing' ? TrendingDown : Minus;
          return (
            <div key={c.topic} className="nx-card p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-extrabold">{c.label}</h3>
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${c.risk_level === 'high' ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300' : 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'}`}>{c.risk_level.toUpperCase()}</span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-slate-700 px-2.5 py-0.5 text-[11px] font-semibold"><TIcon className="w-3 h-3" />{c.trend}</span>
                    {c.observed.safety_flagged_count > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white"><ShieldAlert className="w-3 h-3" />{c.observed.safety_flagged_count} Safety</span>}
                  </div>
                  <div className="flex flex-wrap gap-1.5">{c.observed.categories.map((cat) => <CategoryBadge key={cat} category={cat} />)}</div>
                </div>
                <div className="text-right"><div className="font-display text-2xl font-extrabold">{c.observed.ticket_count}</div><div className="text-[11px] text-slate-500">{c.observed.open_count} open · {c.observed.resolved_count} resolved</div></div>
              </div>

              <div className="grid lg:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-teal-200/80 dark:border-teal-500/25 border-t-[3px] border-t-teal-500 bg-teal-50/35 dark:bg-teal-500/[0.05] p-4 space-y-2.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-teal-800 dark:text-teal-300"><Eye className="w-4 h-4" />{t('radar.observed')}</div>
                  <div className="flex flex-wrap gap-1.5 text-xs">{c.observed.department_impact.map((d) => <span key={d.department} className="rounded-lg bg-white dark:bg-obsidian-900 border border-teal-200 dark:border-teal-800 px-2.5 py-1">{d.department}: <strong>{d.count}</strong></span>)}</div>
                  <div className="space-y-1.5">
                    {c.observed.supporting_tickets.map((st) => (
                      <button key={st.id} type="button" onClick={() => onOpenTicket(st.id)} className="flex w-full items-center justify-between gap-2 rounded-xl bg-white dark:bg-obsidian-900 border border-teal-200/80 dark:border-teal-900 px-3 py-2 text-left text-xs hover:border-teal-500">
                        <span className="truncate"><span className="font-mono font-bold text-teal-600 mr-2">{st.ticket_code}</span>{st.subject}</span>
                        <span className="flex gap-1 shrink-0"><PriorityBadge priority={st.priority} /><StatusBadge status={st.status} /></span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-violet-200/80 dark:border-violet-500/25 border-t-[3px] border-t-violet-500 bg-violet-50/35 dark:bg-violet-500/[0.05] p-4 space-y-3">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-violet-800 dark:text-violet-300"><Lightbulb className="w-4 h-4" />{t('radar.inferred')}</div>
                  <div className="rounded-xl bg-white dark:bg-obsidian-900 border border-violet-200/70 dark:border-violet-900 p-3 text-xs"><div className="font-bold mb-0.5">{t('radar.cause')}</div><p className="text-slate-600 dark:text-slate-300">{c.inferred.potential_root_cause}</p></div>
                  <div className="rounded-xl bg-white dark:bg-obsidian-900 border border-violet-200/70 dark:border-violet-900 p-3 text-xs"><div className="font-bold mb-0.5">{t('radar.action')}</div><p className="text-slate-600 dark:text-slate-300">{c.inferred.recommended_action}</p></div>
                  {isAdmin && (
                    <button type="button" onClick={() => onNavigate('admin/kb')} className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700"><BookPlus className="w-3.5 h-3.5" />Publish KB fix</button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
