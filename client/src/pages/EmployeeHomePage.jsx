import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, ChevronRight, Send, BookOpen, Ticket, CheckCircle2, Calendar,
  MessageSquare, Search, Wifi, Sparkles, Clock,
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { useI18n } from '../i18n/index.jsx';
import { AnimatedNumber } from '../components/AnimatedNumber.jsx';
import { PriorityBadge, SafetyBadge, SlaPill, StatusBadge } from '../components/Badges.jsx';

const PLACEHOLDERS_EN = [
  'My VPN keeps disconnecting every 5 minutes…',
  'How many earned leaves do I have remaining?',
  'My laptop battery looks swollen and hot…',
  'Unexpected TDS deduction on this month’s payslip…',
];

const PLACEHOLDERS_HI = [
  'मेरा VPN हर 5 मिनट में बंद हो जाता है…',
  'मेरी कितनी छुट्टी बची है?',
  'ऑफ़िस की चौथी मंजिल पर खुला तार है…',
  'इस महीने पेस्लिप में ज़्यादा TDS कटा है…',
];

export function EmployeeHomePage({ onNavigate, onOpenTicket, onLaunchPrompt }) {
  const { user, leaveBalance } = useAuth();
  const { subscribe, connected } = useRealtime();
  const { locale, t } = useI18n();

  const [prompt, setPrompt] = useState('');
  const [phIdx, setPhIdx] = useState(0);
  const [recent, setRecent] = useState([]);
  const [summary, setSummary] = useState({ open_total: 0, resolved_total: 0, all_total: 0 });
  const [ticketFilter, setTicketFilter] = useState('all'); // all | active | done
  const [guides, setGuides] = useState([]);
  const [guideQuery, setGuideQuery] = useState('');
  const [lastSynced, setLastSynced] = useState(Date.now());
  const [loadingList, setLoadingList] = useState(true);

  const placeholders = locale === 'hi' ? PLACEHOLDERS_HI : PLACEHOLDERS_EN;

  useEffect(() => {
    const id = setInterval(() => setPhIdx((i) => (i + 1) % placeholders.length), 3600);
    return () => clearInterval(id);
  }, [placeholders.length]);

  const loadTickets = (filter = ticketFilter, silent = false) => {
    if (!silent) setLoadingList(true);
    const qs = new URLSearchParams({ page_size: '6' });
    if (filter !== 'all') qs.set('status', filter);
    apiRequest(`/tickets?${qs}`)
      .then((d) => {
        setRecent(d.tickets || []);
        if (d.summary) setSummary(d.summary);
        setLastSynced(Date.now());
      })
      .catch(() => {})
      .finally(() => { if (!silent) setLoadingList(false); });
  };

  const loadGuides = () => {
    apiRequest('/kb').then((d) => setGuides(d.articles || [])).catch(() => {});
  };

  useEffect(() => { loadTickets(ticketFilter); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [ticketFilter]);
  useEffect(() => { loadGuides(); }, []);

  useEffect(() => subscribe((evt) => {
    if (['ticket_created', 'ticket_updated', 'message_created', 'tickets_bulk_updated'].includes(evt.type)) {
      loadTickets(ticketFilter, true);
    }
    if (evt.type === 'kb_updated') loadGuides();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [subscribe, ticketFilter]);

  const filteredGuides = useMemo(() => {
    const q = guideQuery.trim().toLowerCase();
    const list = q
      ? guides.filter((g) =>
          (g.title || '').toLowerCase().includes(q) ||
          (g.title_hi || '').toLowerCase().includes(q) ||
          (g.category || '').toLowerCase().includes(q) ||
          (g.tags || '').toLowerCase().includes(q)
        )
      : guides;
    return list.slice(0, 5);
  }, [guides, guideQuery]);

  const totalLeave = leaveBalance
    ? Number(leaveBalance.earned_remaining) + Number(leaveBalance.casual_remaining) + Number(leaveBalance.sick_remaining)
    : null;
  const maxLeave = leaveBalance
    ? Number(leaveBalance.earned_total) + Number(leaveBalance.casual_total) + Number(leaveBalance.sick_total)
    : 36;
  const leavePct = totalLeave !== null && maxLeave > 0 ? Math.min(100, Math.round((totalLeave / maxLeave) * 100)) : 0;

  return (
    <div className="space-y-6 animate-fade">
      {/* Calm Enterprise Hero with Dynamic Intake Bar */}
      <section className="rounded-xl bg-[#0b1019]/[0.84] backdrop-blur-md text-white border border-white/[0.10] overflow-hidden">
        <div className="grid lg:grid-cols-12 items-center">
          <div className="lg:col-span-7 p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">
                {t('brand.name')} · {t('portal.employee')}
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                <span className={`inline-block h-1.5 w-1.5 rounded-full ${connected ? 'bg-emerald-400 text-emerald-400 nx-live-ring' : 'bg-amber-400'}`} />
                {connected ? 'Live sync' : 'Connecting…'}
              </span>
            </div>

            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                {t('home.greeting')}, {(user?.name || '').split(' ')[0]}
              </h1>
              <p className="text-sm text-slate-400 leading-relaxed max-w-xl">{t('home.sub')}</p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (prompt.trim()) onLaunchPrompt(prompt.trim());
              }}
              className="flex flex-col sm:flex-row gap-2 max-w-xl"
            >
              <div className="relative flex-1">
                <input
                  id="home-prompt"
                  aria-label={t('home.placeholder')}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={placeholders[phIdx]}
                  className="w-full rounded-lg border border-white/15 bg-white/[0.06] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-white/40 focus:bg-white/[0.1] focus:outline-none transition-all duration-200"
                />
              </div>
              <button
                type="submit"
                className="nx-press group inline-flex items-center justify-center gap-1.5 rounded-lg bg-white px-4 py-2.5 text-sm font-medium text-slate-900 hover:bg-slate-100 shrink-0"
              >
                <Send className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                {t('home.launch')}
              </button>
            </form>

            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'VPN disconnects', prompt: 'My VPN keeps disconnecting' },
                { label: 'Swollen battery', prompt: 'My laptop battery looks swollen and hot' },
                { label: 'मेरी छुट्टी बची?', prompt: 'मेरी कितनी छुट्टी बची है?' },
                { label: 'TDS deduction', prompt: 'Unexpected TDS deduction on payslip' },
              ].map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => onLaunchPrompt(c.prompt)}
                  className="nx-press inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-slate-300 hover:bg-white/[0.1] hover:border-white/20 hover:text-white"
                >
                  <Sparkles className="w-3 h-3 opacity-60" />
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 hidden lg:block p-5 pl-0">
            <div className="group relative overflow-hidden rounded-lg border border-white/10 aspect-[16/10] bg-slate-900">
              <img
                src="/images/helpdesk-hero.jpg"
                alt="AceVector employee support specialists ready to assist"
                className="h-full w-full object-cover object-right-top opacity-90 transition-transform duration-700 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0F131A]/80 via-transparent to-transparent pointer-events-none" />
              <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 rounded-md border border-white/10 bg-[#0F131A]/80 backdrop-blur-sm px-3 py-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-100">
                  <Wifi className="w-3 h-3 text-emerald-400" />
                  Support Desk Online
                </span>
                <span className="text-slate-400 truncate">IT · HR · Payroll · Facilities</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Flat KPI Strip with Animated Count-Up */}
      <div className="nx-card grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 dark:divide-white/[0.07] overflow-hidden">
        <button
          type="button"
          onClick={() => onNavigate('tickets')}
          className="group px-5 py-4 flex flex-col gap-1.5 text-left hover:bg-slate-50/90 dark:hover:bg-white/[0.03] transition-colors"
        >
          <div className="flex items-center justify-between w-full">
            <span className="nx-section-label">{t('home.open')}</span>
            <Ticket className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-semibold nx-tabular text-slate-900 dark:text-white tracking-tight">
              <AnimatedNumber value={summary.open_total} />
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTicketFilter('done')}
          className="group px-5 py-4 flex flex-col gap-1.5 text-left border-l lg:border-l-0 border-slate-200/80 dark:border-white/[0.07] hover:bg-slate-50/90 dark:hover:bg-white/[0.03] transition-colors"
        >
          <div className="flex items-center justify-between w-full">
            <span className="nx-section-label">{t('home.resolved')}</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600 transition-colors" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-semibold nx-tabular text-slate-900 dark:text-white tracking-tight">
              <AnimatedNumber value={summary.resolved_total} />
            </span>
            <span className="text-[11px] text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity">Filter</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('assistant')}
          className="group px-5 py-4 flex flex-col gap-1.5 text-left hover:bg-slate-50/90 dark:hover:bg-white/[0.03] transition-colors"
        >
          <div className="flex items-center justify-between w-full">
            <span className="nx-section-label">{t('home.leave')}</span>
            <Calendar className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors" />
          </div>
          <div className="space-y-1.5">
            <div className="text-2xl font-semibold nx-tabular text-slate-900 dark:text-white tracking-tight">
              {totalLeave !== null ? (
                <>
                  <AnimatedNumber value={totalLeave} decimals={1} />{' '}
                  <span className="text-xs font-normal text-slate-500">{t('home.days')}</span>
                </>
              ) : '—'}
            </div>
            {leaveBalance && (
              <div className="h-1 w-full rounded-full bg-slate-100 dark:bg-white/[0.08] overflow-hidden" title={`Earned ${leaveBalance.earned_remaining} · Casual ${leaveBalance.casual_remaining} · Sick ${leaveBalance.sick_remaining}`}>
                <div className="h-full rounded-full bg-slate-900 dark:bg-white transition-all duration-700 ease-out" style={{ width: `${leavePct}%` }} />
              </div>
            )}
          </div>
        </button>

        <div className="px-5 py-4 flex flex-col gap-1.5 border-l lg:border-l-0 border-slate-200/80 dark:border-white/[0.07]">
          <div className="flex items-center justify-between w-full">
            <span className="nx-section-label">{t('home.holiday')}</span>
            <Clock className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="text-base font-semibold text-slate-900 dark:text-white truncate pt-0.5">
            {leaveBalance ? (locale === 'hi' ? leaveBalance.next_holiday_name_hi : leaveBalance.next_holiday_name) : '—'}
          </div>
          {leaveBalance?.next_holiday_date && (
            <div className="text-[11px] font-mono text-slate-400">
              {new Date(leaveBalance.next_holiday_date).toLocaleDateString(locale === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
            </div>
          )}
        </div>
      </div>

      {/* Main Content Grid — Dynamic Interactive Hairline Lists */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-8 space-y-3">
          <div className="nx-card flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t('home.recent')}</h2>
              <div className="inline-flex rounded-md bg-slate-100 dark:bg-white/[0.06] p-0.5 text-[11px]">
                {[
                  ['all', t('common.all')],
                  ['active', t('tickets.active')],
                  ['done', t('tickets.done')],
                ].map(([id, lbl]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTicketFilter(id)}
                    className={`rounded px-2 py-0.5 font-medium transition-all ${
                      ticketFilter === id
                        ? 'bg-white dark:bg-obsidian-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden sm:inline text-[11px] text-slate-400 nx-tabular">
                Synced {new Date(lastSynced).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('tickets')}
                className="group inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition"
              >
                {t('home.viewAll')}
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
          </div>

          {loadingList ? (
            <div className="grid sm:grid-cols-2 gap-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="nx-card p-4 space-y-3 animate-pulse">
                  <div className="flex justify-between">
                    <div className="h-3 w-16 rounded bg-slate-200/70 dark:bg-white/[0.08]" />
                    <div className="h-3 w-14 rounded bg-slate-200/70 dark:bg-white/[0.08]" />
                  </div>
                  <div className="h-4 w-4/5 rounded bg-slate-200/70 dark:bg-white/[0.08]" />
                  <div className="h-3 w-1/2 rounded bg-slate-200/60 dark:bg-white/[0.05]" />
                </div>
              ))}
            </div>
          ) : recent.length === 0 ? (
            <div className="nx-card px-5 py-10 text-center text-xs text-slate-500">
              No tickets match this filter.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {recent.map((tk, i) => (
                <button
                  key={tk.id}
                  type="button"
                  onClick={() => onOpenTicket(tk.id)}
                  style={{ animationDelay: `${i * 40}ms` }}
                  className="animate-row nx-card-interactive nx-press group flex flex-col justify-between gap-3 p-4 text-left"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-medium text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white transition-colors nx-tabular">
                        {tk.ticket_code}
                      </span>
                      <SlaPill sla={tk.sla} live />
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2">
                        {tk.subject}
                      </h3>
                      {tk.safety_severity && tk.safety_severity !== 'none' && (
                        <div><SafetyBadge severity={tk.safety_severity} /></div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07]">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 min-w-0">
                      <span className="font-medium text-slate-600 dark:text-slate-300">{t(`categories.${tk.category}`, tk.category)}</span>
                      <span className="text-slate-300 dark:text-slate-700">·</span>
                      <PriorityBadge priority={tk.priority} />
                      <span className="text-slate-300 dark:text-slate-700">·</span>
                      <StatusBadge status={tk.status} />
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {tk.message_count > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                          <MessageSquare className="w-3 h-3" />{tk.message_count}
                        </span>
                      )}
                      <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-700 dark:group-hover:text-slate-300" />
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-4 nx-card overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200/80 dark:border-white/[0.07] space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                {t('home.guides')}
              </h2>
              <button type="button" onClick={() => onNavigate('kb')} className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white transition">
                Browse all
              </button>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={guideQuery}
                onChange={(e) => setGuideQuery(e.target.value)}
                placeholder="Filter guides…"
                className="w-full rounded-md border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] pl-8 pr-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-white/[0.06] focus:border-slate-400 focus:outline-none transition"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
            {filteredGuides.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-400">No guides match “{guideQuery}”.</div>
            ) : filteredGuides.map((g, i) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onNavigate(`kb/${g.id}`)}
                style={{ animationDelay: `${i * 35}ms` }}
                className="animate-row group flex w-full items-start justify-between gap-3 px-5 py-3.5 text-left hover:bg-slate-50/90 dark:hover:bg-white/[0.03] transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-[13px] font-medium text-slate-800 dark:text-slate-200 group-hover:text-slate-950 dark:group-hover:text-white leading-snug transition-colors">
                    {locale === 'hi' ? g.title_hi : g.title}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                    <span className="font-mono">{g.article_code}</span>
                    <span>·</span>
                    <span>{t(`categories.${g.category}`, g.category)}</span>
                    {g.helpful_count > 0 && (
                      <>
                        <span>·</span>
                        <span>{g.helpful_count} helpful</span>
                      </>
                    )}
                  </div>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-600 shrink-0 mt-1" />
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
