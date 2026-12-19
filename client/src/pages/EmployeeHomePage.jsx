import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, ChevronRight, Send, BookOpen, Ticket, CheckCircle2, Calendar,
  MessageSquare, Search, Wifi, PlusCircle, MessageCircleQuestion, Bell,
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { useI18n } from '../i18n/index.jsx';
import { AnimatedNumber } from '../components/AnimatedNumber.jsx';
import { PriorityBadge, SafetyBadge, SlaPill, StatusBadge, getTicketCardTone } from '../components/Badges.jsx';
import { TicketProgress } from '../components/TicketProgress.jsx';

const PLACEHOLDERS_EN = [
  'My laptop or VPN is not working…',
  'How many leaves do I have left?',
  'Question about my salary or payslip…',
  'Office AC, badge, or safety issue…',
];

const PLACEHOLDERS_HI = [
  'मेरा लैपटॉप या VPN काम नहीं कर रहा…',
  'मेरी कितनी छुट्टी बची है?',
  'वेतन या पेस्लिप से जुड़ा सवाल…',
  'ऑफ़िस AC, कार्ड या सुरक्षा समस्या…',
];

export function EmployeeHomePage({ onNavigate, onOpenTicket, onLaunchPrompt }) {
  const { user, leaveBalance, badges } = useAuth();
  const { subscribe, connected } = useRealtime();
  const { locale, t } = useI18n();

  const [prompt, setPrompt] = useState('');
  const [phIdx, setPhIdx] = useState(0);
  const [recent, setRecent] = useState([]);
  const [summary, setSummary] = useState({ open_total: 0, resolved_total: 0, all_total: 0 });
  const [ticketFilter, setTicketFilter] = useState('all');
  const [guides, setGuides] = useState([]);
  const [guideQuery, setGuideQuery] = useState('');
  const [loadingList, setLoadingList] = useState(true);

  const placeholders = locale === 'hi' ? PLACEHOLDERS_HI : PLACEHOLDERS_EN;

  useEffect(() => {
    const id = setInterval(() => setPhIdx((i) => (i + 1) % placeholders.length), 3800);
    return () => clearInterval(id);
  }, [placeholders.length]);

  const loadTickets = (filter = ticketFilter, silent = false) => {
    if (!silent) setLoadingList(true);
    const qs = new URLSearchParams({ page_size: '4' });
    if (filter !== 'all') qs.set('status', filter);
    apiRequest(`/tickets?${qs}`)
      .then((d) => {
        setRecent(d.tickets || []);
        if (d.summary) setSummary(d.summary);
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

  const primaryActions = [
    {
      id: 'intake',
      icon: PlusCircle,
      title: t('home.actionReportTitle'),
      desc: t('home.actionReportDesc'),
      badge: null,
      tone: 'bg-slate-900 text-white dark:bg-white dark:text-slate-900',
    },
    {
      id: 'tickets',
      icon: Ticket,
      title: t('home.actionTrackTitle'),
      desc: t('home.actionTrackDesc'),
      badge: summary.open_total > 0 ? `${summary.open_total} active` : null,
      tone: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    },
    {
      id: 'assistant',
      icon: MessageCircleQuestion,
      title: t('home.actionAskTitle'),
      desc: t('home.actionAskDesc'),
      badge: totalLeave !== null ? `${totalLeave} ${t('home.days')} leave` : null,
      tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    },
    {
      id: 'notifications',
      icon: Bell,
      title: t('home.actionNotifTitle'),
      desc: t('home.actionNotifDesc'),
      badge: badges?.unread_notifications > 0 ? `${badges.unread_notifications} new` : null,
      tone: badges?.unread_notifications > 0
        ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
        : 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    },
  ];

  return (
    <div className="space-y-6 animate-fade">
      {/* Friendly Welcome & Simple Search Hero */}
      <section className="rounded-xl bg-[#0b1019]/[0.84] backdrop-blur-md text-white border border-white/[0.10] overflow-hidden">
        <div className="grid lg:grid-cols-12 items-center">
          <div className="lg:col-span-7 p-6 sm:p-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-medium text-slate-300">
                {t('brand.name')} · {t('portal.employee')}
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
                <Wifi className={`w-3 h-3 ${connected ? 'text-emerald-400' : 'text-amber-400'}`} />
                {connected ? 'Live updates on' : 'Connecting…'}
              </span>
            </div>

            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                {t('home.greeting')}, {(user?.name || '').split(' ')[0]}
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed max-w-xl">{t('home.sub')}</p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (prompt.trim()) onLaunchPrompt(prompt.trim());
              }}
              className="flex flex-col sm:flex-row gap-2 max-w-xl"
            >
              <input
                id="home-prompt"
                aria-label={t('home.placeholder')}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={placeholders[phIdx]}
                className="flex-1 rounded-lg border border-white/20 bg-white/[0.08] px-4 py-3 text-sm text-white placeholder:text-slate-300 focus:border-white/50 focus:bg-white/[0.12] focus:outline-none transition"
              />
              <button
                type="submit"
                className="nx-press inline-flex items-center justify-center gap-1.5 rounded-lg bg-white px-5 py-3 text-sm font-semibold text-slate-900 hover:bg-slate-100 shrink-0"
              >
                <Send className="w-4 h-4" />
                {t('home.launch')}
              </button>
            </form>
          </div>

          <div className="lg:col-span-5 hidden lg:block p-5 pl-0">
            <div className="relative overflow-hidden rounded-lg border border-white/10 aspect-[16/10] bg-slate-900">
              <img
                src="/images/helpdesk-hero.jpg"
                alt="AceVector support team ready to help employees"
                className="h-full w-full object-cover object-right-top opacity-90"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0b1019]/80 via-transparent to-transparent pointer-events-none" />
              <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 rounded-md border border-white/10 bg-[#0b1019]/80 backdrop-blur-sm px-3 py-1.5 text-[11px]">
                <span className="font-medium text-slate-100">IT · HR · Salary · Office Support</span>
                <span className="text-emerald-300 font-medium">Ready to help</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Large Primary Action Cards — Zero Confusion for Non-Technical Employees */}
      <section aria-label="Quick actions" className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {primaryActions.map((act) => {
          const Icon = act.icon;
          return (
            <button
              key={act.id}
              type="button"
              onClick={() => onNavigate(act.id)}
              className="nx-card-interactive nx-press group p-5 text-left flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className={`flex h-11 w-11 items-center justify-center rounded-xl shrink-0 ${act.tone}`}>
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                {act.badge && (
                  <span className="rounded-full bg-slate-100 dark:bg-white/[0.08] px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                    {act.badge}
                  </span>
                )}
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">{act.title}</h2>
                  <ArrowRight className="w-4 h-4 text-slate-300 dark:text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-700 dark:group-hover:text-white shrink-0" />
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{act.desc}</p>
              </div>
            </button>
          );
        })}
      </section>

      {/* Simple Summary Bar */}
      <div className="nx-card grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 dark:divide-white/[0.07] overflow-hidden">
        <button type="button" onClick={() => onNavigate('tickets')} className="px-5 py-3.5 text-left hover:bg-slate-50/70 dark:hover:bg-white/[0.03] transition">
          <div className="nx-section-label">{t('home.open')}</div>
          <div className="mt-1 text-2xl font-semibold nx-tabular text-slate-900 dark:text-white"><AnimatedNumber value={summary.open_total} /></div>
        </button>
        <button type="button" onClick={() => setTicketFilter('done')} className="px-5 py-3.5 text-left border-l lg:border-l-0 border-slate-200/80 dark:border-white/[0.07] hover:bg-slate-50/70 dark:hover:bg-white/[0.03] transition">
          <div className="nx-section-label">{t('home.resolved')}</div>
          <div className="mt-1 text-2xl font-semibold nx-tabular text-emerald-700 dark:text-emerald-400"><AnimatedNumber value={summary.resolved_total} /></div>
        </button>
        <button type="button" onClick={() => onNavigate('assistant')} className="px-5 py-3.5 text-left hover:bg-slate-50/70 dark:hover:bg-white/[0.03] transition space-y-1.5">
          <div className="nx-section-label">{t('home.leave')}</div>
          <div className="text-2xl font-semibold nx-tabular text-slate-900 dark:text-white">
            {totalLeave !== null ? <><AnimatedNumber value={totalLeave} decimals={1} /> <span className="text-xs font-normal text-slate-500">{t('home.days')}</span></> : '—'}
          </div>
          {leaveBalance && (
            <div className="h-1 w-full rounded-full bg-slate-100 dark:bg-white/[0.08] overflow-hidden" title={`Earned ${leaveBalance.earned_remaining} · Casual ${leaveBalance.casual_remaining} · Sick ${leaveBalance.sick_remaining}`}>
              <div className="h-full rounded-full bg-slate-900 dark:bg-white transition-all duration-500" style={{ width: `${leavePct}%` }} />
            </div>
          )}
        </button>
        <div className="px-5 py-3.5 border-l lg:border-l-0 border-slate-200/80 dark:border-white/[0.07]">
          <div className="nx-section-label flex items-center gap-1"><Calendar className="w-3 h-3" />{t('home.holiday')}</div>
          <div className="mt-1 text-base font-semibold text-slate-900 dark:text-white truncate">
            {leaveBalance ? (locale === 'hi' ? leaveBalance.next_holiday_name_hi : leaveBalance.next_holiday_name) : '—'}
          </div>
          {leaveBalance?.next_holiday_date && (
            <div className="text-[11px] text-slate-400">
              {new Date(leaveBalance.next_holiday_date).toLocaleDateString(locale === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
            </div>
          )}
        </div>
      </div>

      {/* Main Grid: Recent Request Cards + Helpful Guides */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-8 space-y-3">
          <div className="nx-card flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t('home.recent')}</h2>
              <div className="inline-flex rounded-md bg-slate-100 dark:bg-white/[0.06] p-0.5 text-[11px]">
                {[['all', t('common.all')], ['active', t('tickets.active')], ['done', t('tickets.done')]].map(([id, lbl]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTicketFilter(id)}
                    className={`rounded px-2.5 py-0.5 font-medium transition ${ticketFilter === id ? 'bg-white dark:bg-obsidian-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <button type="button" onClick={() => onNavigate('tickets')} className="group inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition">
              {t('home.viewAll')}
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>

          {loadingList ? (
            <div className="grid sm:grid-cols-2 gap-3">
              {[0, 1].map((i) => (
                <div key={i} className="nx-card p-4 space-y-3 animate-pulse">
                  <div className="h-3 w-20 rounded bg-slate-200/70 dark:bg-white/[0.08]" />
                  <div className="h-4 w-4/5 rounded bg-slate-200/70 dark:bg-white/[0.08]" />
                  <div className="h-2 w-full rounded bg-slate-200/60 dark:bg-white/[0.05]" />
                </div>
              ))}
            </div>
          ) : recent.length === 0 ? (
            <div className="nx-card p-8 text-center space-y-3">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
              <div className="text-sm font-semibold">No requests in this view</div>
              <p className="text-xs text-slate-500">Need help with something? Start a new request anytime.</p>
              <button type="button" onClick={() => onNavigate('intake')} className="nx-btn-primary text-xs">{t('home.actionReportTitle')}</button>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {recent.map((tk, i) => (
                <button
                  key={tk.id}
                  type="button"
                  onClick={() => onOpenTicket(tk.id)}
                  style={{ animationDelay: `${i * 40}ms` }}
                  className={`animate-row nx-card-interactive nx-press group flex flex-col justify-between gap-3 p-4 text-left ${getTicketCardTone(tk)}`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-[#0e4d6b]/10 dark:bg-sky-500/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#0e4d6b] dark:text-sky-300">{tk.ticket_code}</span>
                      <SlaPill sla={tk.sla} live />
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2">
                      {tk.subject}
                    </h3>
                    {tk.safety_severity && tk.safety_severity !== 'none' && <SafetyBadge severity={tk.safety_severity} />}
                    <TicketProgress ticket={tk} compact />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.07]">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <StatusBadge status={tk.status} />
                      <span className="text-slate-300 dark:text-slate-700">·</span>
                      <PriorityBadge priority={tk.priority} />
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 shrink-0">
                      {tk.message_count > 0 && <span className="inline-flex items-center gap-0.5"><MessageSquare className="w-3 h-3" />{tk.message_count}</span>}
                      <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-4 nx-card overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200/80 dark:border-white/[0.07] space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-slate-400" />
                {t('home.guides')}
              </h2>
              <button type="button" onClick={() => onNavigate('kb')} className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white transition">
                See all
              </button>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                aria-label="Search helpful guides"
                value={guideQuery}
                onChange={(e) => setGuideQuery(e.target.value)}
                placeholder="Search guides…"
                className="w-full rounded-md border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] pl-8 pr-3 py-1.5 text-xs focus:bg-white dark:focus:bg-white/[0.06] focus:border-slate-400 focus:outline-none transition"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
            {filteredGuides.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-400">No guides match “{guideQuery}”.</div>
            ) : filteredGuides.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onNavigate(`kb/${g.id}`)}
                className="group flex w-full items-start justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50/90 dark:hover:bg-white/[0.03] transition"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[13px] font-medium text-slate-800 dark:text-slate-200 leading-snug">
                    {locale === 'hi' ? g.title_hi : g.title}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {t(`categories.${g.category}`, g.category)}
                    {g.helpful_count > 0 ? ` · ${g.helpful_count} found helpful` : ''}
                  </div>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 transition-transform group-hover:translate-x-0.5 shrink-0 mt-1" />
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
