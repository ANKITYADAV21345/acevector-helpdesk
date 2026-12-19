import { useCallback, useEffect, useState } from 'react';
import {
  Shield, Users, Building2, Tags, KeyRound, Clock, BookOpen, History,
  Plus, Edit3, Trash2, Zap, CheckCircle2, Ban, Search, X, Lock, RefreshCw, Database, Radio,
  BarChart3, Radar, RotateCcw,
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useI18n } from '../i18n/index.jsx';
import { CategoryBadge } from '../components/Badges.jsx';

const TABS = [
  { id: 'overview', label: 'Overview', icon: Shield },
  { id: 'users', label: 'Employees & Roles', icon: Users },
  { id: 'teams', label: 'Teams & SLAs', icon: Building2 },
  { id: 'categories', label: 'Categories', icon: Tags },
  { id: 'permissions', label: 'Permissions', icon: KeyRound },
  { id: 'kb', label: 'Knowledge Base', icon: BookOpen },
  { id: 'audit', label: 'Audit History', icon: History },
];

export function AdminPortalPage({ initialTab = 'overview', onNavigate, onOpenTicket }) {
  const { user, refreshMe } = useAuth();
  const { t } = useI18n();
  const toast = useToast();

  const [tab, setTab] = useState(initialTab);
  const [system, setSystem] = useState(null);
  const [users, setUsers] = useState([]);
  const [teams, setTeams] = useState([]);
  const [categories, setCategories] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [articles, setArticles] = useState([]);
  const [sweeps, setSweeps] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditSource, setAuditSource] = useState('all');
  const [auditSearch, setAuditSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [sweeping, setSweeping] = useState(false);

  // Modals
  const [userModal, setUserModal] = useState(null); // null | 'create' | userObj
  const [userForm, setUserForm] = useState({ name: '', email: '', password: '', role: 'EMPLOYEE', department: 'Engineering', job_title: 'Team Member', team_id: '' });
  const [teamModal, setTeamModal] = useState(null);
  const [teamForm, setTeamForm] = useState({ code: '', name: '', name_hi: '', category_key: '', description: '', contact_alias: '', sla_critical_hrs: 2, sla_high_hrs: 8, sla_medium_hrs: 24, sla_low_hrs: 72 });
  const [catModal, setCatModal] = useState(null);
  const [catForm, setCatForm] = useState({ code: '', name: '', name_hi: '', description: '', default_team_id: '', routing_keywords: '', is_active: true });
  const [kbModal, setKbModal] = useState(null);
  const [kbForm, setKbForm] = useState({ title: '', title_hi: '', category: 'HR', tags: '', summary: '', summary_hi: '', content_md: '', content_md_hi: '' });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sys, usr, tms, cats, perms, kb, sw] = await Promise.all([
        apiRequest('/admin/system'),
        apiRequest('/admin/users'),
        apiRequest('/admin/teams'),
        apiRequest('/admin/categories'),
        apiRequest('/admin/permissions'),
        apiRequest('/kb'),
        apiRequest('/admin/escalation-sweeps'),
      ]);
      setSystem(sys);
      setUsers(usr.users || []);
      setTeams(tms.teams || []);
      setCategories(cats.categories || []);
      setPermissions(perms.permissions || []);
      setArticles(kb.articles || []);
      setSweeps(sw.sweeps || []);
    } catch (err) {
      toast.push(err.message, 'error');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadAudit = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ source: auditSource, limit: '120' });
      if (auditSearch.trim()) qs.set('search', auditSearch.trim());
      const d = await apiRequest(`/admin/audit?${qs}`);
      setAuditLogs(d.logs || []);
    } catch (err) {
      toast.push(err.message, 'error');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auditSource, auditSearch]);

  useEffect(() => { loadAll(); }, [loadAll]);
  useEffect(() => {
    if (tab === 'audit') {
      const id = setTimeout(loadAudit, 150);
      return () => clearTimeout(id);
    }
  }, [tab, loadAudit]);

  const runSweep = async () => {
    setSweeping(true);
    try {
      const r = await apiRequest('/admin/escalation-sweep', { method: 'POST' });
      toast.push(r.summary, r.newly_escalated > 0 ? 'info' : 'success');
      await loadAll();
      if (tab === 'audit') await loadAudit();
      await refreshMe();
    } catch (err) {
      toast.push(err.message, 'error');
    } finally {
      setSweeping(false);
    }
  };

  // --- User Actions ---
  const openCreateUser = () => {
    setUserForm({ name: '', email: '', password: '', role: 'EMPLOYEE', department: 'Engineering', job_title: 'Software Engineer', team_id: teams[0]?.id || '' });
    setUserModal('create');
  };
  const openEditUser = (u) => {
    setUserForm({ name: u.name, email: u.email, password: '', role: u.role, department: u.department, job_title: u.job_title, team_id: u.team_id || teams[0]?.id || '' });
    setUserModal(u);
  };
  const saveUser = async (e) => {
    e.preventDefault();
    try {
      if (userModal === 'create') {
        await apiRequest('/admin/users', {
          method: 'POST',
          body: { ...userForm, team_id: userForm.role === 'AGENT' ? (userForm.team_id ? Number(userForm.team_id) : null) : null },
        });
        toast.push('User account created.', 'success');
      } else {
        await apiRequest(`/admin/users/${userModal.id}`, {
          method: 'PATCH',
          body: {
            name: userForm.name, department: userForm.department, job_title: userForm.job_title,
            role: userForm.role, team_id: userForm.role === 'AGENT' ? (userForm.team_id ? Number(userForm.team_id) : null) : null,
          },
        });
        toast.push('User updated.', 'success');
      }
      setUserModal(null);
      await loadAll();
    } catch (err) { toast.push(err.message, 'error'); }
  };
  const toggleUserActive = async (u) => {
    try {
      await apiRequest(`/admin/users/${u.id}`, { method: 'PATCH', body: { is_active: !u.is_active } });
      toast.push(`${u.name} ${u.is_active ? 'deactivated' : 'activated'}.`, 'success');
      await loadAll();
    } catch (err) { toast.push(err.message, 'error'); }
  };

  // --- Team / SLA Actions ---
  const saveSla = async (tm) => {
    try {
      await apiRequest(`/admin/teams/${tm.id}/sla`, {
        method: 'PUT',
        body: {
          sla_critical_hrs: Number(tm.sla_critical_hrs),
          sla_high_hrs: Number(tm.sla_high_hrs),
          sla_medium_hrs: Number(tm.sla_medium_hrs),
          sla_low_hrs: Number(tm.sla_low_hrs),
        },
      });
      toast.push(`SLA saved for ${tm.name}.`, 'success');
      await loadAll();
    } catch (err) { toast.push(err.message, 'error'); }
  };
  const saveTeam = async (e) => {
    e.preventDefault();
    try {
      if (teamModal === 'create') {
        await apiRequest('/admin/teams', { method: 'POST', body: teamForm });
        toast.push('Team created.', 'success');
      } else {
        await apiRequest(`/admin/teams/${teamModal.id}`, { method: 'PUT', body: teamForm });
        toast.push('Team updated.', 'success');
      }
      setTeamModal(null);
      await loadAll();
    } catch (err) { toast.push(err.message, 'error'); }
  };

  // --- Category Actions ---
  const saveCategory = async (e) => {
    e.preventDefault();
    try {
      const payload = { ...catForm, default_team_id: catForm.default_team_id ? Number(catForm.default_team_id) : null };
      if (catModal === 'create') {
        await apiRequest('/admin/categories', { method: 'POST', body: payload });
        toast.push('Category created.', 'success');
      } else {
        await apiRequest(`/admin/categories/${catModal.id}`, { method: 'PUT', body: payload });
        toast.push('Category updated.', 'success');
      }
      setCatModal(null);
      await loadAll();
    } catch (err) { toast.push(err.message, 'error'); }
  };
  const deleteCategory = async (c) => {
    if (!window.confirm(`Delete category "${c.name}"?`)) return;
    try {
      await apiRequest(`/admin/categories/${c.id}`, { method: 'DELETE' });
      toast.push('Category deleted.', 'success');
      await loadAll();
    } catch (err) { toast.push(err.message, 'error'); }
  };

  // --- Permissions Toggle ---
  const togglePermission = async (role, permission_key, currentEnabled, is_locked) => {
    if (is_locked) return;
    try {
      const r = await apiRequest('/admin/permissions', {
        method: 'PUT',
        body: { updates: [{ role, permission_key, enabled: !currentEnabled }] },
      });
      setPermissions(r.permissions || []);
      await refreshMe();
      toast.push(`Updated ${role} permission.`, 'success');
    } catch (err) { toast.push(err.message, 'error'); }
  };

  // --- KB Actions ---
  const saveKb = async (e) => {
    e.preventDefault();
    try {
      if (kbModal === 'create') {
        await apiRequest('/kb', { method: 'POST', body: kbForm });
        toast.push('KB article published.', 'success');
      } else {
        await apiRequest(`/kb/${kbModal.id}`, { method: 'PUT', body: kbForm });
        toast.push('KB article updated.', 'success');
      }
      setKbModal(null);
      await loadAll();
    } catch (err) { toast.push(err.message, 'error'); }
  };
  const deleteKb = async (a) => {
    if (!window.confirm(`Delete ${a.article_code}: "${a.title}"?`)) return;
    try {
      await apiRequest(`/kb/${a.id}`, { method: 'DELETE' });
      toast.push('KB article deleted.', 'success');
      await loadAll();
    } catch (err) { toast.push(err.message, 'error'); }
  };

  const filteredUsers = users.filter((u) => {
    if (userRoleFilter !== 'all' && u.role !== userRoleFilter) return false;
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.department.toLowerCase().includes(q);
  });

  // Group permission keys for matrix table
  const permKeys = Array.from(new Map(permissions.map((p) => [p.permission_key, p])).values());
  const permLookup = (role, key) => permissions.find((p) => p.role === role && p.permission_key === key);

  return (
    <div className="space-y-6 animate-fade">
      {/* Header Banner */}
      <div className="rounded-xl bg-[#0b1019]/[0.84] backdrop-blur-md p-6 sm:p-7 text-white border border-white/[0.10]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">
              AceVector · Admin Control Center
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">People, Teams &amp; Helpdesk Settings</h1>
            <p className="text-xs sm:text-sm text-slate-400 max-w-2xl">
              Manage staff accounts, support teams, response goals, request topics, help guides, and full activity history in one place.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={loadAll} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-2 text-xs font-medium hover:bg-white/[0.1] transition">
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
            <button type="button" disabled={sweeping} onClick={runSweep} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-medium text-slate-900 hover:bg-slate-100 transition">
              <Zap className="w-3.5 h-3.5" /> {sweeping ? 'Scanning…' : 'Run SLA Sweep'}
            </button>
          </div>
        </div>
      </div>

      {/* Tab Strip */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-white/[0.08] overflow-x-auto">
        {TABS.map((tb) => {
          const Icon = tb.icon;
          const active = tab === tb.id;
          return (
            <button
              key={tb.id}
              type="button"
              onClick={() => setTab(tb.id)}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-medium whitespace-nowrap transition ${
                active
                  ? 'border-slate-900 dark:border-white text-slate-900 dark:text-white'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {tb.label}
            </button>
          );
        })}
      </div>

      {loading && !system ? (
        <div className="nx-card p-10 text-center text-sm text-slate-500">{t('common.loading')}</div>
      ) : (
        <>
          {/* OVERVIEW */}
          {tab === 'overview' && system && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Users', val: `${system.counts.active_users}/${system.counts.users}`, sub: `${system.counts.employees} emp · ${system.counts.agents} agents`, icon: Users, c: '' },
                  { label: 'Live Tickets', val: system.counts.tickets, sub: `${system.counts.open_tickets} open · ${system.counts.sla_breached} SLA breached`, icon: Database, c: system.counts.sla_breached > 0 ? 'text-rose-600 dark:text-rose-400' : '' },
                  { label: 'Teams / Categories', val: `${system.counts.teams} / ${system.counts.categories}`, sub: `${system.counts.kb_articles} KB guides`, icon: Building2, c: 'text-teal-600 dark:text-teal-400' },
                  { label: 'Live Connections', val: system.live_connections, sub: `${system.counts.ticket_audit_logs + system.counts.system_audit_logs} audit events`, icon: Radio, c: 'text-violet-600 dark:text-violet-400' },
                ].map((k) => {
                  const Icon = k.icon;
                  return (
                    <div key={k.label} className="nx-card-interactive p-5 space-y-2">
                      <div className="flex items-center justify-between"><span className="nx-section-label">{k.label}</span><Icon className="w-4 h-4 text-slate-400" /></div>
                      <div className={`font-display text-3xl font-extrabold nx-tabular ${k.c}`}>{k.val}</div>
                      <div className="text-[11px] text-slate-500">{k.sub}</div>
                    </div>
                  );
                })}
              </div>

              <div className="grid md:grid-cols-3 gap-4">
                <button type="button" onClick={() => onNavigate('analytics')} className="nx-card-interactive p-5 text-left space-y-2">
                  <BarChart3 className="w-5 h-5 text-teal-600" />
                  <div className="text-sm font-bold">Live Operations Analytics</div>
                  <p className="text-xs text-slate-500">Trends, SLA compliance, CSAT, AI engine provenance & CSV exports.</p>
                </button>
                <button type="button" onClick={() => onNavigate('radar')} className="nx-card-interactive p-5 text-left space-y-2">
                  <Radar className="w-5 h-5 text-violet-600" />
                  <div className="text-sm font-bold">Recurring Issue Detection</div>
                  <p className="text-xs text-slate-500">HR Root Cause Radar separating observed MySQL clusters from inferred causes.</p>
                </button>
                <button type="button" onClick={() => setTab('audit')} className="nx-card-interactive p-5 text-left space-y-2">
                  <History className="w-5 h-5 text-rose-600" />
                  <div className="text-sm font-bold">Immutable Audit History</div>
                  <p className="text-xs text-slate-500">Search every ticket transition, role change, permission edit & SLA policy update.</p>
                </button>
              </div>

              <details className="nx-card overflow-hidden">
                <summary className="cursor-pointer select-none px-5 py-3 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50/70 dark:hover:bg-white/[0.03] transition">
                  Technical Details &amp; Demo Reset (Admin only)
                </summary>
                <div className="px-5 pb-5 pt-2 flex flex-wrap items-center justify-between gap-3 text-xs border-t border-slate-100 dark:border-white/[0.06]">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">System Health &amp; Helper Engine</div>
                    <div className="text-slate-500">{system.fallback_chain.join(' → ')} · Database: {system.database_engine} · Notifications: In-app only (no external emails)</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!window.confirm('Reset all demo data to fresh seeded state?')) return;
                      await apiRequest('/admin/reset-demo', { method: 'POST' });
                      await loadAll();
                      await refreshMe();
                      toast.push('Sample data reset successfully.', 'success');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 font-medium text-rose-700 dark:text-rose-200"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset Sample Data
                  </button>
                </div>
              </details>
            </div>
          )}

          {/* EMPLOYEES & ROLES (ResumeArchitect-inspired live metrics table!) */}
          {tab === 'users' && (
            <div className="space-y-4">
              <div className="nx-card p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                  <div className="relative flex-1 min-w-[200px] max-w-sm">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="Search name, email, department…" className="nx-input pl-9 py-2 text-xs" />
                  </div>
                  <select value={userRoleFilter} onChange={(e) => setUserRoleFilter(e.target.value)} className="nx-input py-2 text-xs w-auto">
                    <option value="all">All Roles</option>
                    <option value="EMPLOYEE">EMPLOYEE</option>
                    <option value="AGENT">AGENT</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
                <button type="button" onClick={openCreateUser} className="nx-btn-primary py-2 text-xs"><Plus className="w-4 h-4" /> Add User</button>
              </div>

              <div className="nx-card overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-obsidian-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                    <tr>
                      <th className="px-4 py-3 text-left">User</th>
                      <th className="px-4 py-3 text-left">Role & Team</th>
                      <th className="px-4 py-3 text-right">Raised</th>
                      <th className="px-4 py-3 text-right">Active Assigned</th>
                      <th className="px-4 py-3 text-right">Resolved</th>
                      <th className="px-4 py-3 text-right">CSAT</th>
                      <th className="px-4 py-3 text-left">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredUsers.map((u) => (
                      <tr key={u.id} className={!u.is_active ? 'opacity-55' : 'hover:bg-slate-50/70 dark:hover:bg-white/[0.025]'}>
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900 dark:text-white">{u.name}</div>
                          <div className="font-mono text-[11px] text-slate-500">{u.email}</div>
                          <div className="text-[10px] text-slate-400">{u.job_title} · {u.department}</div>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            u.role === 'ADMIN' ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                              : u.role === 'AGENT' ? 'bg-violet-100 dark:bg-violet-950 text-violet-700 dark:text-violet-300'
                              : 'bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300'
                          }`}>{u.role}</span>
                          {u.team_name && <div className="text-[11px] text-slate-500 mt-0.5">{u.team_name}</div>}
                        </td>
                        <td className="px-4 py-3 text-right font-mono nx-tabular">{u.tickets_raised}</td>
                        <td className="px-4 py-3 text-right font-mono nx-tabular">{u.active_assigned}</td>
                        <td className="px-4 py-3 text-right font-mono nx-tabular font-bold text-teal-600 dark:text-teal-400">{u.resolved_assigned}</td>
                        <td className="px-4 py-3 text-right font-mono nx-tabular">{u.avg_csat ? `${u.avg_csat}/5` : '—'}</td>
                        <td className="px-4 py-3">
                          {u.is_active
                            ? <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold"><CheckCircle2 className="w-3.5 h-3.5" /> Active</span>
                            : <span className="inline-flex items-center gap-1 text-rose-600 font-semibold"><Ban className="w-3.5 h-3.5" /> Disabled</span>}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                          <button type="button" onClick={() => openEditUser(u)} className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-semibold hover:bg-slate-100 dark:hover:bg-obsidian-800">Edit</button>
                          {Number(u.id) !== Number(user?.id) && (
                            <button type="button" onClick={() => toggleUserActive(u)} className={`rounded-lg px-2.5 py-1 font-semibold ${u.is_active ? 'text-rose-600 border border-rose-200 dark:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/40' : 'text-emerald-600 border border-emerald-200 dark:border-emerald-800'}`}>
                              {u.is_active ? 'Disable' : 'Enable'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TEAMS & SLAs */}
          {tab === 'teams' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold">Support Teams & SLA Response Windows (Hours)</h2>
                  <p className="text-xs text-slate-500">Changes persist in MySQL and immediately apply to newly created/re-prioritized tickets.</p>
                </div>
                <button type="button" onClick={() => { setTeamForm({ code: '', name: '', name_hi: '', category_key: '', description: '', contact_alias: '', sla_critical_hrs: 2, sla_high_hrs: 8, sla_medium_hrs: 24, sla_low_hrs: 72 }); setTeamModal('create'); }} className="nx-btn-primary py-2 text-xs"><Plus className="w-4 h-4" /> New Team</button>
              </div>

              <div className="nx-card overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-obsidian-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                    <tr>
                      <th className="px-4 py-3 text-left">Team</th>
                      <th className="px-4 py-3 text-right">Agents / Open</th>
                      <th className="px-4 py-3 text-left">Critical (h)</th>
                      <th className="px-4 py-3 text-left">High (h)</th>
                      <th className="px-4 py-3 text-left">Medium (h)</th>
                      <th className="px-4 py-3 text-left">Low (h)</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {teams.map((tm, i) => (
                      <tr key={tm.id}>
                        <td className="px-4 py-3">
                          <div className="font-bold">{tm.name} <span className="font-mono text-[10px] text-teal-600">({tm.code})</span></div>
                          <div className="text-[11px] text-slate-500">{tm.contact_alias} · Key: {tm.category_key}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono nx-tabular">{tm.member_count} / <strong className="text-amber-600">{tm.open_tickets}</strong></td>
                        {['sla_critical_hrs', 'sla_high_hrs', 'sla_medium_hrs', 'sla_low_hrs'].map((f) => (
                          <td key={f} className="px-4 py-3">
                            <input
                              type="number" min={1}
                              value={tm[f]}
                              onChange={(e) => setTeams((p) => p.map((x, idx) => (idx === i ? { ...x, [f]: Number(e.target.value) } : x)))}
                              className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-obsidian-800 px-2 py-1 font-mono"
                            />
                          </td>
                        ))}
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                          <button type="button" onClick={() => saveSla(tm)} className="rounded-lg bg-teal-600 px-2.5 py-1.5 font-semibold text-white">Save SLA</button>
                          <button type="button" onClick={() => { setTeamForm({ ...tm }); setTeamModal(tm); }} className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 font-semibold">Edit</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="nx-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold flex items-center gap-1.5"><Clock className="w-4 h-4 text-teal-600" /> SLA Escalation Sweep History</h3>
                  <button type="button" disabled={sweeping} onClick={runSweep} className="nx-btn-ai py-1.5 text-xs"><Zap className="w-3.5 h-3.5" /> {sweeping ? 'Running…' : 'Run Sweep Now'}</button>
                </div>
                {sweeps.length === 0 ? <p className="text-xs text-slate-500 py-4">No sweeps recorded yet.</p> : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {sweeps.map((sw) => (
                      <div key={sw.id} className="nx-subtle p-3 text-xs flex flex-wrap justify-between gap-2">
                        <div>
                          <span className="font-bold">{sw.newly_escalated} newly escalated</span> · scanned {sw.tickets_scanned} · {sw.alerts_created} alerts
                          <div className="text-slate-500">{sw.summary}</div>
                        </div>
                        <div className="text-[10px] text-slate-400 text-right">
                          <div>{sw.actor_name || 'System'}</div>
                          <div>{new Date(sw.created_at).toLocaleString()}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* CATEGORIES */}
          {tab === 'categories' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold">Ticket & Routing Categories</h2>
                  <p className="text-xs text-slate-500">System categories power core AceVector triage rules. Add custom categories mapped to any support team.</p>
                </div>
                <button type="button" onClick={() => { setCatForm({ code: '', name: '', name_hi: '', description: '', default_team_id: teams[0]?.id || '', routing_keywords: '', is_active: true }); setCatModal('create'); }} className="nx-btn-primary py-2 text-xs"><Plus className="w-4 h-4" /> Add Category</button>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {categories.map((c) => (
                  <div key={c.id} className={`nx-card p-5 space-y-2.5 flex flex-col justify-between ${!c.is_active ? 'opacity-60' : ''}`}>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <CategoryBadge category={c.code} />
                        {c.is_system ? <span className="inline-flex items-center gap-1 rounded bg-slate-100 dark:bg-obsidian-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-500"><Lock className="w-2.5 h-2.5" /> Core</span> : <span className="text-[10px] font-semibold text-violet-600">Custom</span>}
                      </div>
                      <h3 className="text-sm font-bold">{c.name}</h3>
                      <p className="text-xs text-slate-500">{c.description}</p>
                      <div className="text-[11px] text-slate-400">Team: <strong className="text-slate-600 dark:text-slate-200">{c.team_name || 'Unmapped'}</strong> · {c.ticket_count} tickets · {c.kb_count} KB</div>
                      {c.routing_keywords && <div className="text-[10px] font-mono text-slate-400 line-clamp-2">kw: {c.routing_keywords}</div>}
                    </div>
                    <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button type="button" onClick={() => { setCatForm({ code: c.code, name: c.name, name_hi: c.name_hi, description: c.description, default_team_id: c.default_team_id || '', routing_keywords: c.routing_keywords || '', is_active: c.is_active }); setCatModal(c); }} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-semibold"><Edit3 className="w-3 h-3" /> Edit</button>
                      {!c.is_system && (
                        <button type="button" onClick={() => deleteCategory(c)} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800 px-2.5 py-1 text-xs font-semibold text-rose-600"><Trash2 className="w-3 h-3" /></button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PERMISSIONS MATRIX */}
          {tab === 'permissions' && (
            <div className="nx-card overflow-x-auto">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-base font-bold">Role-Based Access Control (RBAC) Matrix</h2>
                <p className="text-xs text-slate-500 mt-0.5">Permissions are persisted in MySQL and enforced live by backend Express middleware (`requirePermission`). Core Admin governance rights are locked to prevent self-lockout.</p>
              </div>
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-obsidian-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                  <tr>
                    <th className="px-5 py-3 text-left">Permission</th>
                    <th className="px-5 py-3 text-center">EMPLOYEE</th>
                    <th className="px-5 py-3 text-center">AGENT</th>
                    <th className="px-5 py-3 text-center">ADMIN</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {permKeys.map((def) => (
                    <tr key={def.permission_key} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02]">
                      <td className="px-5 py-3">
                        <div className="font-bold text-slate-900 dark:text-white">{def.label}</div>
                        <div className="text-[11px] text-slate-500">{def.description} <span className="font-mono text-[10px] opacity-70">({def.permission_key})</span></div>
                      </td>
                      {['EMPLOYEE', 'AGENT', 'ADMIN'].map((role) => {
                        const cell = permLookup(role, def.permission_key);
                        if (!cell) return <td key={role} className="px-5 py-3 text-center">—</td>;
                        return (
                          <td key={role} className="px-5 py-3 text-center">
                            <button
                              type="button"
                              disabled={cell.is_locked}
                              onClick={() => togglePermission(role, def.permission_key, cell.enabled, cell.is_locked)}
                              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[10px] font-bold transition ${
                                cell.enabled
                                  ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                                  : 'bg-slate-100 dark:bg-obsidian-800 text-slate-400 border border-slate-200 dark:border-slate-700'
                              } ${cell.is_locked ? 'cursor-not-allowed opacity-80' : 'hover:scale-105'}`}
                            >
                              {cell.is_locked && <Lock className="w-2.5 h-2.5" />}
                              {cell.enabled ? 'ALLOW' : 'DENY'}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* KNOWLEDGE BASE MANAGER */}
          {tab === 'kb' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold">Knowledge Base Management ({articles.length} guides)</h2>
                  <p className="text-xs text-slate-500">Directly powers Employee AI Assistant citations and Smart Intake deflection.</p>
                </div>
                <button type="button" onClick={() => { setKbForm({ title: '', title_hi: '', category: categories[0]?.code || 'HR', tags: '', summary: '', summary_hi: '', content_md: '', content_md_hi: '' }); setKbModal('create'); }} className="nx-btn-primary py-2 text-xs"><Plus className="w-4 h-4" /> New Article</button>
              </div>
              <div className="nx-card overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-obsidian-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                    <tr>
                      <th className="px-4 py-3 text-left">Code</th>
                      <th className="px-4 py-3 text-left">Title</th>
                      <th className="px-4 py-3 text-left">Category</th>
                      <th className="px-4 py-3 text-right">Views</th>
                      <th className="px-4 py-3 text-right">Helpful</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {articles.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                        <td className="px-4 py-3 font-mono font-bold text-teal-600">{a.article_code}</td>
                        <td className="px-4 py-3">
                          <button type="button" onClick={() => onNavigate(`kb/${a.id}`)} className="font-bold text-left hover:text-teal-600">{a.title}</button>
                          <div className="text-[11px] text-slate-500 truncate max-w-md">{a.summary}</div>
                        </td>
                        <td className="px-4 py-3"><CategoryBadge category={a.category} /></td>
                        <td className="px-4 py-3 text-right font-mono nx-tabular">{a.view_count}</td>
                        <td className="px-4 py-3 text-right font-mono nx-tabular text-emerald-600 font-bold">{a.helpful_count}</td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                          <button type="button" onClick={async () => {
                            const d = await apiRequest(`/kb/${a.id}`);
                            const full = d.article;
                            setKbForm({ title: full.title, title_hi: full.title_hi || '', category: full.category, tags: full.tags || '', summary: full.summary, summary_hi: full.summary_hi || '', content_md: full.content_md, content_md_hi: full.content_md_hi || '' });
                            setKbModal(full);
                          }} className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-semibold">Edit</button>
                          <button type="button" onClick={() => deleteKb(a)} className="rounded-lg border border-rose-200 dark:border-rose-800 px-2.5 py-1 font-semibold text-rose-600">Delete</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* GLOBAL AUDIT HISTORY */}
          {tab === 'audit' && (
            <div className="space-y-4">
              <div className="nx-card p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {[['all', 'All Events'], ['tickets', 'Ticket Events'], ['system', 'Admin & Security']].map(([id, lbl]) => (
                    <button key={id} type="button" onClick={() => setAuditSource(id)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${auditSource === id ? 'bg-teal-600 text-white' : 'bg-slate-100 dark:bg-obsidian-800 text-slate-600 dark:text-slate-300'}`}>{lbl}</button>
                  ))}
                </div>
                <div className="relative min-w-[220px] flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input value={auditSearch} onChange={(e) => setAuditSearch(e.target.value)} placeholder="Search code, actor, action…" className="nx-input pl-9 py-2 text-xs" />
                </div>
              </div>

              <div className="nx-card overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-obsidian-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                    <tr>
                      <th className="px-4 py-3 text-left">Time</th>
                      <th className="px-4 py-3 text-left">Source</th>
                      <th className="px-4 py-3 text-left">Ref</th>
                      <th className="px-4 py-3 text-left">Action</th>
                      <th className="px-4 py-3 text-left">Actor</th>
                      <th className="px-4 py-3 text-left">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {auditLogs.map((al) => (
                      <tr key={`${al.source}-${al.id}`} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                        <td className="px-4 py-2.5 text-[11px] text-slate-400 whitespace-nowrap">{new Date(al.created_at).toLocaleString()}</td>
                        <td className="px-4 py-2.5">
                          <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${al.source === 'system' ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300' : 'bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300'}`}>{al.source}</span>
                        </td>
                        <td className="px-4 py-2.5 font-mono font-bold whitespace-nowrap">
                          {al.ticket_id
                            ? <button type="button" onClick={() => onOpenTicket(al.ticket_id)} className="text-teal-600 hover:underline">{al.ref_code}</button>
                            : <span className="text-slate-600 dark:text-slate-300">{al.ref_code}</span>}
                        </td>
                        <td className="px-4 py-2.5 font-semibold">{al.action.replace(/_/g, ' ')}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap">{al.actor_name} <span className="text-[10px] text-slate-400">({al.actor_role})</span></td>
                        <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300 max-w-sm">
                          {al.old_value || al.new_value ? (
                            <span>{al.old_value && <span className="line-through mr-1.5 opacity-60">{al.old_value}</span>}<strong className="text-teal-700 dark:text-teal-400">{al.new_value}</strong></span>
                          ) : al.summary}
                          {al.summary && (al.old_value || al.new_value) && <div className="text-[11px] text-slate-400 truncate">{al.summary}</div>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* User Modal */}
      {userModal && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-4" onClick={() => setUserModal(null)}>
          <form onSubmit={saveUser} onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-700 p-6 space-y-3 shadow-2xl">
            <div className="flex justify-between"><h2 className="text-base font-bold">{userModal === 'create' ? 'Create Account' : `Edit ${userModal.name}`}</h2><button type="button" onClick={() => setUserModal(null)}><X className="w-5 h-5 text-slate-400" /></button></div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <input placeholder="Full name" className="nx-input" value={userForm.name} onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} required />
              <input placeholder="Work email" type="email" disabled={userModal !== 'create'} className="nx-input disabled:opacity-60" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} required />
              {userModal === 'create' && <input placeholder="Temp password (8+ chars)" type="password" minLength={8} className="nx-input sm:col-span-2" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} required />}
              <input placeholder="Department" className="nx-input" value={userForm.department} onChange={(e) => setUserForm({ ...userForm, department: e.target.value })} required />
              <input placeholder="Job title" className="nx-input" value={userForm.job_title} onChange={(e) => setUserForm({ ...userForm, job_title: e.target.value })} required />
              <select className="nx-input" value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}>
                <option value="EMPLOYEE">EMPLOYEE</option><option value="AGENT">AGENT</option><option value="ADMIN">ADMIN</option>
              </select>
              {userForm.role === 'AGENT' && (
                <select className="nx-input" value={userForm.team_id} onChange={(e) => setUserForm({ ...userForm, team_id: e.target.value })}>
                  {teams.map((tm) => <option key={tm.id} value={tm.id}>{tm.name}</option>)}
                </select>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setUserModal(null)} className="nx-btn-ghost">Cancel</button><button type="submit" className="nx-btn-primary">Save</button></div>
          </form>
        </div>
      )}

      {/* Team Modal */}
      {teamModal && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-4" onClick={() => setTeamModal(null)}>
          <form onSubmit={saveTeam} onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-700 p-6 space-y-3 shadow-2xl">
            <div className="flex justify-between"><h2 className="text-base font-bold">{teamModal === 'create' ? 'New Support Team' : `Edit ${teamModal.name}`}</h2><button type="button" onClick={() => setTeamModal(null)}><X className="w-5 h-5 text-slate-400" /></button></div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <input placeholder="Code (e.g. SEC)" disabled={teamModal !== 'create'} className="nx-input disabled:opacity-60" value={teamForm.code} onChange={(e) => setTeamForm({ ...teamForm, code: e.target.value })} required />
              <input placeholder="Category key (e.g. Security)" disabled={teamModal !== 'create'} className="nx-input disabled:opacity-60" value={teamForm.category_key} onChange={(e) => setTeamForm({ ...teamForm, category_key: e.target.value })} required />
              <input placeholder="Team name (EN)" className="nx-input" value={teamForm.name} onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })} required />
              <input placeholder="Contact email alias" type="email" className="nx-input" value={teamForm.contact_alias} onChange={(e) => setTeamForm({ ...teamForm, contact_alias: e.target.value })} required />
              <input placeholder="Description" className="nx-input sm:col-span-2" value={teamForm.description} onChange={(e) => setTeamForm({ ...teamForm, description: e.target.value })} required />
            </div>
            <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setTeamModal(null)} className="nx-btn-ghost">Cancel</button><button type="submit" className="nx-btn-primary">Save</button></div>
          </form>
        </div>
      )}

      {/* Category Modal */}
      {catModal && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-4" onClick={() => setCatModal(null)}>
          <form onSubmit={saveCategory} onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-700 p-6 space-y-3 shadow-2xl">
            <div className="flex justify-between"><h2 className="text-base font-bold">{catModal === 'create' ? 'New Category' : `Edit ${catModal.name}`}</h2><button type="button" onClick={() => setCatModal(null)}><X className="w-5 h-5 text-slate-400" /></button></div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <input placeholder="Code (e.g. Security)" disabled={catModal !== 'create'} className="nx-input disabled:opacity-60" value={catForm.code} onChange={(e) => setCatForm({ ...catForm, code: e.target.value })} required />
              <input placeholder="Display Name" className="nx-input" value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} required />
              <select className="nx-input sm:col-span-2" value={catForm.default_team_id} onChange={(e) => setCatForm({ ...catForm, default_team_id: e.target.value })}>
                <option value="">Default routing team…</option>
                {teams.map((tm) => <option key={tm.id} value={tm.id}>{tm.name}</option>)}
              </select>
              <input placeholder="Description" className="nx-input sm:col-span-2" value={catForm.description} onChange={(e) => setCatForm({ ...catForm, description: e.target.value })} />
              <input placeholder="Routing keywords (comma-separated)" className="nx-input sm:col-span-2" value={catForm.routing_keywords} onChange={(e) => setCatForm({ ...catForm, routing_keywords: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setCatModal(null)} className="nx-btn-ghost">Cancel</button><button type="submit" className="nx-btn-primary">Save</button></div>
          </form>
        </div>
      )}

      {/* KB Modal */}
      {kbModal && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-4" onClick={() => setKbModal(null)}>
          <form onSubmit={saveKb} onClick={(e) => e.stopPropagation()} className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-700 p-6 space-y-3 shadow-2xl">
            <div className="flex justify-between"><h2 className="text-base font-bold">{kbModal === 'create' ? 'Publish KB Article' : `Edit ${kbModal.article_code}`}</h2><button type="button" onClick={() => setKbModal(null)}><X className="w-5 h-5 text-slate-400" /></button></div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <input placeholder="Title (EN)" className="nx-input" value={kbForm.title} onChange={(e) => setKbForm({ ...kbForm, title: e.target.value })} required />
              <input placeholder="Title (HI)" className="nx-input" value={kbForm.title_hi} onChange={(e) => setKbForm({ ...kbForm, title_hi: e.target.value })} />
              <select className="nx-input" value={kbForm.category} onChange={(e) => setKbForm({ ...kbForm, category: e.target.value })}>
                {categories.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
              <input placeholder="Tags (comma-separated)" className="nx-input" value={kbForm.tags} onChange={(e) => setKbForm({ ...kbForm, tags: e.target.value })} />
            </div>
            <textarea rows={2} placeholder="Summary (EN)" className="nx-input" value={kbForm.summary} onChange={(e) => setKbForm({ ...kbForm, summary: e.target.value })} required />
            <textarea rows={2} placeholder="Summary (HI)" className="nx-input" value={kbForm.summary_hi} onChange={(e) => setKbForm({ ...kbForm, summary_hi: e.target.value })} />
            <textarea rows={4} placeholder="Content Markdown (EN)" className="nx-input font-mono text-xs" value={kbForm.content_md} onChange={(e) => setKbForm({ ...kbForm, content_md: e.target.value })} required />
            <textarea rows={4} placeholder="Content Markdown (HI)" className="nx-input font-mono text-xs" value={kbForm.content_md_hi} onChange={(e) => setKbForm({ ...kbForm, content_md_hi: e.target.value })} />
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setKbModal(null)} className="nx-btn-ghost">Cancel</button><button type="submit" className="nx-btn-primary">Save</button></div>
          </form>
        </div>
      )}
    </div>
  );
}
