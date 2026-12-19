import { useEffect, useState } from 'react';
import { Shield, RotateCcw, Globe, Cpu, Sparkles, Database } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useI18n } from '../i18n/index.jsx';

export function SettingsPage() {
  const { user, refreshMe } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { locale, setLocale, t } = useI18n();
  const toast = useToast();
  const isAdmin = user?.role === 'ADMIN';
  const [system, setSystem] = useState(null);
  const [teams, setTeams] = useState([]);
  const [users, setUsers] = useState([]);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    apiRequest('/admin/system').then(setSystem).catch(() => {});
    apiRequest('/teams').then((d) => setTeams(d.teams || [])).catch(() => {});
    apiRequest('/admin/users').then((d) => setUsers(d.users || [])).catch(() => {});
  }, [isAdmin]);

  const changeLocale = async (next) => {
    setLocale(next);
    await apiRequest('/auth/preferences', { method: 'PATCH', body: { preferred_locale: next } }).catch(() => {});
    toast.push(t('settings.saved'), 'success');
  };

  const resetDemo = async () => {
    if (!window.confirm(t('settings.resetDesc'))) return;
    setResetting(true);
    try {
      await apiRequest('/admin/reset-demo', { method: 'POST' });
      setSystem(await apiRequest('/admin/system'));
      await refreshMe();
      toast.push('Demo dataset reset cleanly.', 'success');
    } catch (err) { toast.push(err.message, 'error'); } finally { setResetting(false); }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fade">
      <div><h1 className="font-display text-2xl font-extrabold">{t('settings.title')}</h1><p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{isAdmin ? t('settings.adminSub') : t('settings.empSub')}</p></div>

      <section className="nx-card p-6 space-y-4">
        <h2 className="text-base font-bold flex items-center gap-2"><Globe className="w-4 h-4 text-teal-600" />{t('settings.profile')}</h2>
        <div className="grid sm:grid-cols-2 gap-3 text-sm">
          <div className="nx-subtle p-3.5"><div className="text-xs text-slate-500">{t('auth.name')}</div><div className="font-semibold">{user?.name}</div></div>
          <div className="nx-subtle p-3.5"><div className="text-xs text-slate-500">{t('auth.email')}</div><div className="font-semibold font-mono text-xs">{user?.email}</div></div>
          <div className="nx-subtle p-3.5 flex items-center justify-between"><span className="text-xs text-slate-500">Language</span><div className="flex gap-1"><button type="button" onClick={() => changeLocale('en')} className={`rounded-lg px-2.5 py-1 text-xs font-bold ${locale === 'en' ? 'bg-teal-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>EN</button><button type="button" onClick={() => changeLocale('hi')} className={`rounded-lg px-2.5 py-1 text-xs font-bold ${locale === 'hi' ? 'bg-teal-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>हिंदी</button></div></div>
          <div className="nx-subtle p-3.5 flex items-center justify-between"><span className="text-xs text-slate-500">Theme</span><button type="button" onClick={toggleTheme} className="nx-btn-ghost py-1 text-xs">{theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}</button></div>
        </div>
      </section>

      {isAdmin && (
        <div className="space-y-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400"><Shield className="w-4 h-4" />{t('settings.adminOnly')}</div>

          {system && (
            <details className="nx-card overflow-hidden">
              <summary className="cursor-pointer select-none px-5 py-3 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50/70 dark:hover:bg-white/[0.03] transition">
                System Diagnostics (Admin only)
              </summary>
              <section className="p-5 pt-2 grid sm:grid-cols-3 gap-3 text-xs border-t border-slate-100 dark:border-white/[0.06]">
                <div className="nx-subtle p-3.5"><div className="flex items-center gap-1.5 text-slate-500">{system.ai_mode === 'gemini' ? <Sparkles className="w-3.5 h-3.5 text-slate-500" /> : <Cpu className="w-3.5 h-3.5 text-slate-500" />}Helper Engine</div><div className="font-semibold mt-1">{system.fallback_chain.join(' → ')}</div></div>
                <div className="nx-subtle p-3.5"><div className="flex items-center gap-1.5 text-slate-500"><Database className="w-3.5 h-3.5 text-slate-500" />Database</div><div className="font-semibold mt-1">{system.database_engine} · {system.counts.tickets} requests · {system.counts.sweeps} checks</div></div>
                <div className="nx-subtle p-3.5"><div className="text-slate-500">Email Guardrail</div><div className="font-semibold mt-1">In-app notifications only</div></div>
              </section>
            </details>
          )}

          <section className="nx-card overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-sm font-bold">{t('settings.slaTitle')}</div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-obsidian-800/60 text-slate-500"><tr><th className="px-4 py-2 text-left">Team</th><th className="px-4 py-2 text-left">Critical</th><th className="px-4 py-2 text-left">High</th><th className="px-4 py-2 text-left">Medium</th><th className="px-4 py-2 text-left">Low</th><th className="px-4 py-2 text-right" /></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {teams.map((tm, i) => (
                  <tr key={tm.id}>
                    <td className="px-4 py-2 font-semibold">{tm.name}</td>
                    {['sla_critical_hrs', 'sla_high_hrs', 'sla_medium_hrs', 'sla_low_hrs'].map((f) => (
                      <td key={f} className="px-4 py-2"><input type="number" min={1} value={tm[f]} onChange={(e) => setTeams((p) => p.map((x, idx) => (idx === i ? { ...x, [f]: Number(e.target.value) } : x)))} className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-obsidian-800 px-2 py-1" /></td>
                    ))}
                    <td className="px-4 py-2 text-right"><button type="button" onClick={async () => { await apiRequest(`/admin/teams/${tm.id}/sla`, { method: 'PUT', body: tm }); toast.push(t('settings.saved'), 'success'); }} className="rounded-lg bg-teal-600 px-3 py-1 font-semibold text-white">{t('common.save')}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="nx-card overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-sm font-bold">{t('settings.usersTitle')}</div>
            <table className="w-full text-xs">
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-2.5 font-semibold">{u.name}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-500">{u.email}</td>
                    <td className="px-4 py-2.5 text-right">
                      <select aria-label={`Role ${u.name}`} value={u.role} onChange={async (e) => { await apiRequest(`/admin/users/${u.id}/role`, { method: 'PATCH', body: { role: e.target.value, team_id: u.team_id || teams[0]?.id } }); setUsers((await apiRequest('/admin/users')).users || []); toast.push(t('settings.saved'), 'success'); }} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-obsidian-800 px-2 py-1 font-semibold">
                        <option value="EMPLOYEE">EMPLOYEE</option><option value="AGENT">AGENT</option><option value="ADMIN">ADMIN</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="nx-card p-5 border-rose-200 dark:border-rose-900 bg-rose-50/40 dark:bg-rose-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div><h2 className="text-sm font-bold text-rose-900 dark:text-rose-200">{t('settings.resetTitle')}</h2><p className="text-xs text-rose-700 dark:text-rose-300">{t('settings.resetDesc')}</p></div>
            <button type="button" disabled={resetting} onClick={resetDemo} className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shrink-0"><RotateCcw className="w-3.5 h-3.5" />{t('settings.resetBtn')}</button>
          </section>
        </div>
      )}
    </div>
  );
}
