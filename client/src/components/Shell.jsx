import { useEffect, useState } from 'react';
import {
  Home, Sparkles, MessageSquareText, Ticket, BookOpen, BarChart3, Radar, Shield,
  Bell, Settings, LogOut, Menu, X, Search, Globe, Sun, Moon, FlaskConical, Users, ChevronDown, HelpCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useI18n } from '../i18n/index.jsx';
import { BrandMark } from './BrandMark.jsx';
import { CommandPalette } from './CommandPalette.jsx';
import { OnboardingTour } from './OnboardingTour.jsx';

export function Shell({ route, onNavigate, children }) {
  const { user, demoAccounts, badges, switchDemo, logout } = useAuth();
  const { connected } = useRealtime();
  const { theme, toggleTheme } = useTheme();
  const { locale, setLocale, t } = useI18n();
  const toast = useToast();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);

  // Auto-show role-tailored welcome walkthrough on first login for each user/role
  useEffect(() => {
    if (!user?.id || !user?.role) return;
    const key = `acevector_tour_seen_${user.id}_${user.role}`;
    if (!localStorage.getItem(key)) {
      setTourOpen(true);
    }
  }, [user?.id, user?.role]);

  const closeTour = () => {
    if (user?.id && user?.role) {
      localStorage.setItem(`acevector_tour_seen_${user.id}_${user.role}`, '1');
    }
    setTourOpen(false);
  };

  const isStaff = user?.role === 'AGENT' || user?.role === 'ADMIN';
  const isAdmin = user?.role === 'ADMIN';

  const portalLabel = isAdmin ? t('portal.admin') : isStaff ? t('portal.agent') : t('portal.employee');

  const navItems = isStaff
    ? [
        ...(isAdmin ? [{ id: 'admin', label: t('nav.admin'), short: t('nav.shortAdmin'), icon: Shield, group: 'WORKSPACE' }] : []),
        { id: 'tickets', label: t('nav.queue'), short: t('nav.shortQueue'), icon: Ticket, badge: badges.open_tickets, alertDot: badges.critical_safety > 0, group: 'WORKSPACE' },
        { id: 'analytics', label: t('nav.analytics'), short: t('nav.shortOps'), icon: BarChart3, group: 'WORKSPACE' },
        { id: 'radar', label: t('nav.radar'), short: t('nav.shortRadar'), icon: Radar, group: 'WORKSPACE' },
        { id: 'kb', label: t('nav.kb'), short: t('nav.shortKb'), icon: BookOpen, group: 'RESOURCES' },
        { id: 'intake', label: t('nav.intake'), short: t('nav.shortIntake'), icon: Sparkles, group: 'TOOLS' },
        ...(isAdmin ? [{ id: 'simulator', label: t('nav.simulator'), short: 'Sim', icon: FlaskConical, group: 'TOOLS' }] : []),
        { id: 'notifications', label: t('nav.notifications'), short: t('nav.notifications'), icon: Bell, badge: badges.unread_notifications, group: 'SYSTEM' },
        { id: 'settings', label: t('nav.settings'), short: t('nav.settings'), icon: Settings, group: 'SYSTEM' },
      ]
    : [
        { id: 'home', label: t('nav.home'), short: t('nav.shortHome'), icon: Home, group: 'WORKSPACE' },
        { id: 'intake', label: t('nav.intake'), short: t('nav.shortIntake'), icon: Sparkles, group: 'WORKSPACE' },
        { id: 'assistant', label: t('nav.assistant'), short: 'AI', icon: MessageSquareText, group: 'WORKSPACE' },
        { id: 'tickets', label: t('nav.tickets'), short: t('nav.shortTickets'), icon: Ticket, badge: badges.open_tickets, alertDot: badges.awaiting_confirmation > 0, group: 'WORKSPACE' },
        { id: 'kb', label: t('nav.kb'), short: t('nav.shortKb'), icon: BookOpen, group: 'RESOURCES' },
        { id: 'notifications', label: t('nav.notifications'), short: t('nav.notifications'), icon: Bell, badge: badges.unread_notifications, group: 'SYSTEM' },
        { id: 'settings', label: t('nav.settings'), short: t('nav.settings'), icon: Settings, group: 'SYSTEM' },
      ];

  const mobileTabs = isStaff ? [navItems[0], navItems[1], navItems[2], navItems[3]] : [navItems[0], navItems[1], navItems[3], navItems[4]];

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaletteOpen((v) => !v); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const currentRoot = route.split('/')[0];
  const currentLabel = navItems.find((n) => n.id === currentRoot)?.label || 'AceVector';
  const go = (id) => { onNavigate(id); setDrawerOpen(false); setSwitcherOpen(false); };

  const handleSwitch = async (acc) => {
    try {
      const next = await switchDemo(acc.email);
      setSwitcherOpen(false);
      toast.push(`Switched to ${next.name} (${next.role})`, 'success');
      onNavigate(next.role === 'ADMIN' ? 'admin' : next.role === 'AGENT' ? 'tickets' : 'home');
    } catch (err) { toast.push(err.message, 'error'); }
  };

  const initials = (user?.name || 'NX').split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  const grouped = navItems.reduce((acc, item) => { (acc[item.group] = acc[item.group] || []).push(item); return acc; }, {});

  return (
    <div className="min-h-screen flex relative bg-transparent">
      {/* Global AceVector Wallpaper Background for Every Page & Department */}
      <div className="av-page-bg" aria-hidden="true" />

      {/* Architectural Obsidian Sidebar */}
      <aside className="hidden lg:flex lg:w-[252px] lg:flex-col lg:fixed lg:inset-y-0 bg-[#080D18] dark:bg-[#090F1C] text-slate-300 border-r border-white/[0.06] z-30">
        <div className="flex h-16 items-center justify-between px-5 border-b border-white/[0.06]">
          <BrandMark light />
          <span className={`inline-block h-1.5 w-1.5 rounded-full ${connected ? 'bg-emerald-400 text-emerald-400 nx-live-ring' : 'bg-amber-400'}`} title={connected ? 'Live sync active' : 'Reconnecting…'} />
        </div>
        <div className="px-5 pt-4 pb-0.5">
          <div className="text-[11px] font-medium text-slate-500 truncate">
            {portalLabel}
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-5">
          {Object.entries(grouped).map(([grp, list]) => (
            <div key={grp} className="space-y-1">
              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">{grp}</div>
              {list.map((item) => {
                const Icon = item.icon;
                const active = currentRoot === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => go(item.id)}
                    className={`group relative flex w-full items-center justify-between rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${
                      active
                        ? 'bg-white/[0.1] text-white'
                        : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-500 group-hover:text-slate-300'}`} />
                      <span className="truncate">{item.label}</span>
                      {item.alertDot && <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse shrink-0" />}
                    </span>
                    {item.badge > 0 && (
                      <span className={`ml-2 rounded-md px-1.5 py-0.5 text-[10px] font-bold nx-tabular ${item.id === 'notifications' ? 'bg-rose-500/90 text-white' : 'bg-white/[0.08] text-slate-200'}`}>
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="border-t border-white/[0.06] p-3 space-y-2">
          <div className="flex items-center gap-2.5 rounded-xl bg-white/[0.04] border border-white/[0.06] px-3 py-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-teal-500 to-indigo-600 text-[11px] font-bold text-white shadow-inner">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-white">{user?.name}</div>
              <div className="truncate text-[10px] text-slate-400">{t(`roles.${user?.role}`)} · {user?.department}</div>
            </div>
            <button type="button" onClick={logout} title={t('common.signOut')} aria-label={t('common.signOut')} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition">
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="px-2 text-[10px] text-slate-500 truncate">{t('brand.proto')}</p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => setDrawerOpen(false)} />
          <div className="relative flex w-72 max-w-[82vw] flex-col bg-[#080D18] text-slate-200 shadow-2xl">
            <div className="flex h-16 items-center justify-between px-4 border-b border-white/[0.07]">
              <BrandMark light />
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label={t('common.close')} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button key={item.id} type="button" onClick={() => go(item.id)} className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium ${currentRoot === item.id ? 'bg-white/10 text-white' : 'text-slate-300 hover:bg-white/5'}`}>
                    <span className="flex items-center gap-3"><Icon className="w-4 h-4 text-teal-400" />{item.label}</span>
                    {item.badge > 0 && <span className="rounded-md bg-teal-500/20 px-1.5 py-0.5 text-[11px] font-bold text-teal-300">{item.badge}</span>}
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-white/[0.07] p-4">
              <button type="button" onClick={logout} className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 py-2.5 text-sm text-slate-200"><LogOut className="w-4 h-4" />{t('common.signOut')}</button>
            </div>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0 lg:pl-[252px]">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200/75 dark:border-white/[0.08] bg-white/80 dark:bg-[#070b13]/75 backdrop-blur-md px-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button type="button" onClick={() => setDrawerOpen(true)} aria-label="Open menu" className="lg:hidden rounded-xl p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"><Menu className="w-5 h-5" /></button>
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-400">
              <span className="font-semibold text-slate-500 dark:text-slate-400">AceVector</span>
              <span>/</span>
              <span className="font-semibold text-slate-900 dark:text-white truncate">{currentLabel}</span>
            </div>
            <button type="button" onClick={() => setPaletteOpen(true)} className="flex items-center gap-2 rounded-xl border border-slate-200/90 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.04] px-3 py-1.5 text-xs text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-white/20 transition min-w-[130px] sm:min-w-[240px]">
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="flex-1 text-left truncate">{t('nav.searchPlaceholder')}</span>
              <kbd className="hidden sm:inline rounded-md bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-white/10 px-1.5 py-0.5 text-[10px] font-semibold">⌘K</kbd>
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {demoAccounts.length > 0 && (
              <div className="relative hidden sm:block">
                <button type="button" onClick={() => setSwitcherOpen((v) => !v)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.08] transition">
                  <Users className="w-3.5 h-3.5" />
                  <span>{t('common.switchRole')}</span>
                  <ChevronDown className="w-3 h-3" />
                </button>
                {switcherOpen && (
                  <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-obsidian-900 shadow-2xl p-2 z-50 animate-fade">
                    <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">1-Click Evaluator Switch</div>
                    {demoAccounts.map((acc) => (
                      <button key={acc.id} type="button" onClick={() => handleSwitch(acc)} className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition ${acc.email === user?.email ? 'bg-teal-50 dark:bg-teal-500/15 text-teal-800 dark:text-teal-300 font-bold' : 'hover:bg-slate-100 dark:hover:bg-white/[0.05] text-slate-700 dark:text-slate-200'}`}>
                        <span className="truncate">{acc.name}</span>
                        <span className="text-[10px] font-semibold opacity-65 ml-2 shrink-0">{acc.team_name ? acc.team_name.split(' ')[0] : acc.role}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setTourOpen(true)}
              aria-label={locale === 'hi' ? 'गाइड खोलें' : 'How to use guide'}
              title={locale === 'hi' ? 'गाइड खोलें' : 'Portal guide'}
              className="rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.04] p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.08] transition"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <button type="button" onClick={toggleTheme} aria-label="Toggle theme" className="rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.04] p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.08] transition">
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            <button type="button" onClick={() => setLocale(locale === 'en' ? 'hi' : 'en')} aria-label="Toggle language" className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.04] px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.08] transition">
              <Globe className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>{locale === 'en' ? 'हिंदी' : 'EN'}</span>
            </button>

            <button type="button" onClick={() => go('notifications')} aria-label={t('nav.notifications')} className="relative rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.04] p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.08] transition">
              <Bell className="w-4 h-4" />
              {badges.unread_notifications > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white ring-2 ring-white dark:ring-obsidian-950">{badges.unread_notifications > 9 ? '9+' : badges.unread_notifications}</span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-7 pb-24 lg:pb-12">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 border-t border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-obsidian-950/95 backdrop-blur-md px-1">
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          const active = currentRoot === item.id;
          return (
            <button key={item.id} type="button" onClick={() => go(item.id)} className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold ${active ? 'text-teal-600 dark:text-teal-400' : 'text-slate-500'}`}>
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full px-1">{item.short}</span>
            </button>
          );
        })}
        <button type="button" onClick={() => setDrawerOpen(true)} className="flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold text-slate-500">
          <Menu className="w-4 h-4" />
          <span>{t('nav.shortMore')}</span>
        </button>
      </nav>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} navItems={navItems} onNavigate={go} />
      <OnboardingTour open={tourOpen} onClose={closeTour} user={user} locale={locale} onNavigate={go} />
    </div>
  );
}
