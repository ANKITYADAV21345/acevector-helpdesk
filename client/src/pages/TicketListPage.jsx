import { useCallback, useEffect, useState } from 'react';
import { Search, ArrowUpDown, Download, ChevronLeft, ChevronRight, Paperclip, MessageSquare, ShieldAlert, Radio, LayoutGrid, List } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useI18n } from '../i18n/index.jsx';
import { CategoryBadge, PriorityBadge, SafetyBadge, SlaPill, StatusBadge, getTicketCardTone } from '../components/Badges.jsx';
import { AnimatedNumber } from '../components/AnimatedNumber.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { TicketProgress } from '../components/TicketProgress.jsx';

const CATEGORIES = ['IT', 'HR', 'Payroll', 'Facilities', 'Finance', 'General'];
const PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];
const STATUSES = ['Open', 'In Progress', 'Waiting on Employee', 'Resolved', 'Closed'];

export function TicketListPage({ onOpenTicket, onNavigate }) {
  const { user, refreshMe } = useAuth();
  const { subscribe, connected } = useRealtime();
  const { t } = useI18n();
  const toast = useToast();
  const isStaff = user?.role === 'AGENT' || user?.role === 'ADMIN';
  const [categories, setCategories] = useState(CATEGORIES);

  const [tickets, setTickets] = useState([]);
  const [summary, setSummary] = useState({ open_total: 0, high_priority: 0, sla_breached: 0, safety_critical: 0, resolved_total: 0, all_total: 0, mine_count: 0, team_count: 0, unassigned_count: 0 });
  const [pagination, setPagination] = useState({ total: 0, page: 1, page_size: 10, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState(user?.role === 'AGENT' ? 'team' : 'all');
  const [status, setStatus] = useState('active');
  const [category, setCategory] = useState('');
  const [priority, setPriority] = useState('');
  const [safety, setSafety] = useState('');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState('cards'); // cards | table
  const [selected, setSelected] = useState([]);
  const [bulkStatus, setBulkStatus] = useState('');
  const [bulkPriority, setBulkPriority] = useState('');
  const [bulkOwner, setBulkOwner] = useState('');
  const [agents, setAgents] = useState([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), page_size: '10', sort_by: sortBy, sort_dir: sortDir });
      if (search.trim()) qs.set('search', search.trim());
      if (isStaff && scope !== 'all') qs.set('scope', scope);
      if (status !== 'all') qs.set('status', status);
      if (category) qs.set('category', category);
      if (priority) qs.set('priority', priority);
      if (safety) qs.set('safety', safety);
      const d = await apiRequest(`/tickets?${qs}`);
      setTickets(d.tickets || []);
      setPagination(d.pagination);
      setSummary(d.summary);
      setSelected([]);
    } catch (err) { toast.push(err.message, 'error'); } finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, sortBy, sortDir, search, scope, status, category, priority, safety, isStaff]);

  useEffect(() => { const id = setTimeout(load, 150); return () => clearTimeout(id); }, [load]);
  useEffect(() => {
    apiRequest('/teams/categories').then((d) => {
      if (d.categories?.length) setCategories(d.categories.map((c) => c.code));
    }).catch(() => {});
    if (isStaff) apiRequest('/teams/agents').then((d) => setAgents(d.agents || [])).catch(() => {});
  }, [isStaff]);
  useEffect(() => {
    return subscribe((evt) => {
      if (['ticket_created', 'ticket_updated', 'message_created', 'tickets_bulk_updated'].includes(evt.type)) {
        load();
      }
    });
  }, [subscribe, load]);

  const isFiltered = Boolean(search.trim() || category || priority || safety || status !== 'all');
  const clear = () => { setSearch(''); setCategory(''); setPriority(''); setSafety(''); setStatus('all'); setPage(1); };
  const toggleSort = (col) => { if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc')); else { setSortBy(col); setSortDir('asc'); } setPage(1); };

  const applyBulk = async () => {
    const body = { ticket_ids: selected };
    if (bulkStatus) body.status = bulkStatus;
    if (bulkPriority) body.priority = bulkPriority;
    if (bulkOwner) body.assigned_owner_id = Number(bulkOwner);
    if (!body.status && !body.priority && !body.assigned_owner_id) { toast.push('Select an update field.', 'error'); return; }
    try {
      const r = await apiRequest('/tickets/bulk', { method: 'PATCH', body });
      toast.push(`Updated ${r.updated_count} ticket(s).`, 'success');
      setBulkStatus(''); setBulkPriority(''); setBulkOwner('');
      await load(); await refreshMe();
    } catch (err) { toast.push(err.message, 'error'); }
  };

  const exportCsv = async () => {
    const blob = await apiRequest('/analytics/export-csv', { raw: true });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'acevector-tickets.csv'; a.click(); URL.revokeObjectURL(url);
    toast.push('CSV exported.', 'success');
  };

  return (
    <div className="space-y-5 animate-fade">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-extrabold">{isStaff ? t('tickets.queueTitle') : t('tickets.myTitle')}</h1>
            <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${connected ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-slate-200 dark:border-slate-700 text-slate-400'}`}>
              <span className={`inline-block h-1.5 w-1.5 rounded-full ${connected ? 'bg-emerald-500 text-emerald-500 nx-live-ring' : 'bg-amber-400'}`} />{connected ? 'Live' : 'Sync'}
            </span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">{isStaff ? t('tickets.queueSub') : t('tickets.mySub')}</p>
        </div>
        <div className="flex gap-2">
          {isStaff && <button type="button" onClick={exportCsv} className="nx-btn-ghost py-2 text-xs"><Download className="w-3.5 h-3.5" />{t('common.exportCsv')}</button>}
          <button type="button" onClick={() => onNavigate('intake')} className="nx-btn-primary py-2 text-xs">+ {t('nav.intake')}</button>
        </div>
      </div>

      {isStaff && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { l: t('analytics.open'), v: summary.open_total, c: 'text-[#0e4d6b] dark:text-sky-300', card: 'border-t-2 border-t-[#0e4d6b] dark:border-t-sky-400 bg-gradient-to-br from-sky-50/70 via-white/90 to-white/90 dark:from-sky-950/30 dark:via-[#0b1019]/85 dark:to-[#0b1019]/85' },
            { l: 'Urgent / High', v: summary.high_priority, c: 'text-amber-700 dark:text-amber-300', card: 'border-t-2 border-t-amber-500 bg-gradient-to-br from-amber-50/70 via-white/90 to-white/90 dark:from-amber-950/30 dark:via-[#0b1019]/85 dark:to-[#0b1019]/85' },
            { l: t('analytics.breached'), v: summary.sla_breached, c: 'text-rose-700 dark:text-rose-300', card: 'border-t-2 border-t-rose-500 bg-gradient-to-br from-rose-50/75 via-white/90 to-white/90 dark:from-rose-950/30 dark:via-[#0b1019]/85 dark:to-[#0b1019]/85' },
            { l: t('analytics.safety'), v: summary.safety_critical, c: 'text-red-700 dark:text-red-300', icon: ShieldAlert, card: 'border-t-2 border-t-red-600 bg-gradient-to-br from-red-50/75 via-white/90 to-white/90 dark:from-red-950/35 dark:via-[#0b1019]/85 dark:to-[#0b1019]/85' },
          ].map((k) => {
            const Icon = k.icon;
            return (
              <div key={k.l} className={`nx-card-interactive px-4 py-3.5 ${k.card}`}>
                <div className="flex items-center justify-between nx-section-label"><span>{k.l}</span>{Icon && <Icon className="w-3.5 h-3.5 text-red-500" />}</div>
                <div className={`mt-1 text-2xl font-semibold nx-tabular ${k.c}`}><AnimatedNumber value={k.v} /></div>
              </div>
            );
          })}
        </div>
      )}

      <div className="nx-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {isStaff && [
              ['mine', `${t('tickets.mine')} (${summary.mine_count ?? 0})`],
              ['team', `${t('tickets.team')} (${summary.team_count ?? 0})`],
              ['unassigned', `Unassigned (${summary.unassigned_count ?? 0})`],
              ['all', `${t('tickets.all')} (${summary.open_total ?? 0})`],
            ].map(([s, lbl]) => (
              <button key={s} type="button" onClick={() => { setScope(s); setPage(1); }} className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${scope === s ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'}`}>{lbl}</button>
            ))}
            <span className="hidden sm:inline-block h-4 w-px bg-slate-200 dark:bg-white/10 self-center mx-1" />
            {[['active', `${t('tickets.active')} (${summary.open_total})`], ['done', `${t('tickets.done')} (${summary.resolved_total})`], ['all', `${t('common.all')} (${summary.all_total})`]].map(([id, lbl]) => (
              <button key={id} type="button" onClick={() => { setStatus(id); setPage(1); }} className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${status === id ? 'bg-slate-200/80 dark:bg-white/[0.12] text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.05]'}`}>{lbl}</button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            {isFiltered && <button type="button" onClick={clear} className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline">{t('common.clearFilters')}</button>}
            <div className="inline-flex rounded-md bg-slate-100 dark:bg-white/[0.06] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                aria-label="Card view"
                title="Card view"
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition ${viewMode === 'cards' ? 'bg-white dark:bg-obsidian-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-label="Table view"
                title="Table view"
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition ${viewMode === 'table' ? 'bg-white dark:bg-obsidian-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}
              >
                <List className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Table</span>
              </button>
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input id="tq-search" aria-label={t('tickets.searchPh')} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder={t('tickets.searchPh')} className="nx-input pl-9 py-2" />
          </div>
          <select aria-label="Category filter" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} className="nx-input py-2"><option value="">All Categories</option>{categories.map((c) => <option key={c} value={c}>{c}</option>)}</select>
          <select aria-label="Priority filter" value={priority} onChange={(e) => { setPriority(e.target.value); setPage(1); }} className="nx-input py-2"><option value="">All Priorities</option>{PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}</select>
          <select aria-label="Safety filter" value={safety} onChange={(e) => { setSafety(e.target.value); setPage(1); }} className="nx-input py-2"><option value="">All Safety</option><option value="flagged">Safety flagged</option><option value="critical">Critical only</option></select>
        </div>

        {isStaff && selected.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-violet-300 dark:border-violet-800 bg-violet-50 dark:bg-violet-950/40 px-3 py-2 text-xs">
            <span className="font-bold text-violet-900 dark:text-violet-200">{selected.length} {t('tickets.selected')}</span>
            <select value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)} className="rounded-lg border border-violet-200 dark:border-violet-700 bg-white dark:bg-obsidian-900 px-2 py-1"><option value="">Status…</option>{STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select>
            <select value={bulkPriority} onChange={(e) => setBulkPriority(e.target.value)} className="rounded-lg border border-violet-200 dark:border-violet-700 bg-white dark:bg-obsidian-900 px-2 py-1"><option value="">Priority…</option>{PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}</select>
            <select value={bulkOwner} onChange={(e) => setBulkOwner(e.target.value)} className="rounded-lg border border-violet-200 dark:border-violet-700 bg-white dark:bg-obsidian-900 px-2 py-1"><option value="">Owner…</option>{agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
            <button type="button" onClick={applyBulk} className="rounded-lg bg-violet-600 px-3 py-1 font-semibold text-white">{t('tickets.applyBulk')}</button>
          </div>
        )}
      </div>

      {loading ? <div className="nx-card p-10 text-center text-sm text-slate-500">{t('common.loading')}</div> : tickets.length === 0 ? (
        <EmptyState
          isFiltered={isFiltered}
          onClear={clear}
          action={!isFiltered && <button type="button" onClick={() => onNavigate('intake')} className="nx-btn-primary text-xs">{t('home.actionReportTitle')}</button>}
        />
      ) : (
        <>
          {/* Card Grid View (Default for All Portals) */}
          {viewMode === 'cards' ? (
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {tickets.map((tk, i) => {
                const isSel = selected.includes(tk.id);
                return (
                  <div
                    key={tk.id}
                    style={{ animationDelay: `${i * 30}ms` }}
                    className={`animate-row nx-card-interactive nx-press group flex flex-col justify-between gap-3 p-4 ${getTicketCardTone(tk)} ${isSel ? 'ring-2 ring-[#0e4d6b] dark:ring-sky-400' : ''}`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {isStaff && (
                            <input
                              type="checkbox"
                              aria-label={`Select ${tk.ticket_code}`}
                              checked={isSel}
                              onChange={() => setSelected((p) => (p.includes(tk.id) ? p.filter((x) => x !== tk.id) : [...p, tk.id]))}
                              className="rounded border-slate-300 text-slate-900 shrink-0"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenTicket(tk.id)}
                            className="rounded bg-[#0e4d6b]/10 dark:bg-sky-500/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#0e4d6b] dark:text-sky-300 transition"
                          >
                            {tk.ticket_code}
                          </button>
                        </div>
                        <SlaPill sla={tk.sla} live />
                      </div>

                      <button type="button" onClick={() => onOpenTicket(tk.id)} className="block w-full text-left space-y-1.5">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2 group-hover:text-slate-950 dark:group-hover:text-white">
                          {tk.subject}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {tk.requester_name} · {tk.requester_team}
                        </p>
                        {tk.safety_severity && tk.safety_severity !== 'none' && (
                          <div className="pt-0.5"><SafetyBadge severity={tk.safety_severity} /></div>
                        )}
                        <div className="pt-1.5"><TicketProgress ticket={tk} compact /></div>
                      </button>
                    </div>

                    <button type="button" onClick={() => onOpenTicket(tk.id)} className="w-full text-left pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] space-y-2">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-slate-600 dark:text-slate-300">{t(`categories.${tk.category}`, tk.category)}</span>
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <PriorityBadge priority={tk.priority} />
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <StatusBadge status={tk.status} />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="truncate">
                          {tk.owner_name ? `Assigned: ${tk.owner_name}` : t('detail.unassigned')}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          {tk.message_count > 0 && <span className="inline-flex items-center gap-0.5"><MessageSquare className="w-3 h-3" />{tk.message_count}</span>}
                          {tk.attachment_count > 0 && <span className="inline-flex items-center gap-0.5"><Paperclip className="w-3 h-3" />{tk.attachment_count}</span>}
                          <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-700 dark:group-hover:text-slate-300" />
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
          <div className="hidden md:block nx-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-obsidian-800/60 text-xs font-semibold text-slate-500">
                <tr>
                  {isStaff && <th className="w-10 px-4 py-3"><input type="checkbox" aria-label="Select all" checked={tickets.length > 0 && selected.length === tickets.length} onChange={() => setSelected(selected.length === tickets.length ? [] : tickets.map((x) => x.id))} /></th>}
                  {[['ticket_code', t('tickets.code')], ['subject', t('tickets.subject')], [null, t('intake.category')], ['priority', t('intake.priority')], ['status', 'Status'], [null, t('tickets.owner')], ['sla_due_at', t('tickets.sla')]].map(([col, lbl]) => (
                    <th key={lbl} className="px-4 py-3 text-left whitespace-nowrap">
                      {col ? <button type="button" onClick={() => toggleSort(col)} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white">{lbl}<ArrowUpDown className={`w-3 h-3 ${sortBy === col ? 'text-teal-600' : 'text-slate-400'}`} /></button> : lbl}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {tickets.map((tk) => (
                  <tr key={tk.id} className="group hover:bg-slate-50/90 dark:hover:bg-white/[0.03] transition">
                    {isStaff && <td className="px-4 py-3.5"><input type="checkbox" aria-label={`Select ${tk.ticket_code}`} checked={selected.includes(tk.id)} onChange={() => setSelected((p) => (p.includes(tk.id) ? p.filter((x) => x !== tk.id) : [...p, tk.id]))} className="rounded border-slate-300 text-teal-600" /></td>}
                    <td className="px-4 py-3 whitespace-nowrap"><button type="button" onClick={() => onOpenTicket(tk.id)} className="font-mono text-xs font-medium text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white transition">{tk.ticket_code}</button></td>
                    <td className="px-4 py-3 max-w-sm">
                      <button type="button" onClick={() => onOpenTicket(tk.id)} className="text-left block w-full group">
                        <div className="font-semibold group-hover:text-teal-600 dark:group-hover:text-teal-400 truncate">{tk.subject}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span>{tk.requester_name} · {tk.requester_team}</span>
                          <SafetyBadge severity={tk.safety_severity} />
                          {tk.message_count > 0 && <span className="inline-flex items-center gap-0.5"><MessageSquare className="w-3 h-3" />{tk.message_count}</span>}
                          {tk.attachment_count > 0 && <span className="inline-flex items-center gap-0.5"><Paperclip className="w-3 h-3" />{tk.attachment_count}</span>}
                        </div>
                      </button>
                    </td>
                    <td className="px-4 py-3"><CategoryBadge category={tk.category} /></td>
                    <td className="px-4 py-3"><PriorityBadge priority={tk.priority} /></td>
                    <td className="px-4 py-3"><StatusBadge status={tk.status} /></td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">{tk.owner_name || t('detail.unassigned')}</td>
                    <td className="px-4 py-3"><SlaPill sla={tk.sla} live /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}

          {viewMode === 'table' && (
          <div className="md:hidden space-y-2.5">
            {tickets.map((tk) => (
              <button key={tk.id} type="button" onClick={() => onOpenTicket(tk.id)} className="nx-card w-full p-4 text-left space-y-2">
                <div className="flex items-center justify-between"><span className="font-mono text-xs font-bold text-teal-600">{tk.ticket_code}</span><SlaPill sla={tk.sla} live /></div>
                <div className="text-sm font-semibold">{tk.subject}</div>
                <div className="flex flex-wrap gap-1.5"><CategoryBadge category={tk.category} /><PriorityBadge priority={tk.priority} /><StatusBadge status={tk.status} /><SafetyBadge severity={tk.safety_severity} /></div>
              </button>
            ))}
          </div>
          )}

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{t('tickets.page')} <strong>{pagination.page}</strong> / {pagination.total_pages} · <strong>{pagination.total}</strong> {t('tickets.records')}</span>
            <div className="flex gap-1.5">
              <button type="button" disabled={pagination.page <= 1} onClick={() => setPage((p) => p - 1)} className="nx-btn-ghost py-1.5 px-2.5"><ChevronLeft className="w-4 h-4" /></button>
              <button type="button" disabled={pagination.page >= pagination.total_pages} onClick={() => setPage((p) => p + 1)} className="nx-btn-ghost py-1.5 px-2.5"><ChevronRight className="w-4 h-4" /></button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
