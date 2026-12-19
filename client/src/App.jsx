import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { RealtimeProvider } from './context/RealtimeContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { I18nProvider, useI18n } from './i18n/index.jsx';
import { Shell } from './components/Shell.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { EmployeeHomePage } from './pages/EmployeeHomePage.jsx';
import { SmartIntakePage } from './pages/SmartIntakePage.jsx';
import { AssistantPage } from './pages/AssistantPage.jsx';
import { TicketListPage } from './pages/TicketListPage.jsx';
import { TicketDetailPage } from './pages/TicketDetailPage.jsx';
import { KnowledgeBasePage } from './pages/KnowledgeBasePage.jsx';
import { AnalyticsPage } from './pages/AnalyticsPage.jsx';
import { RootCauseRadarPage } from './pages/RootCauseRadarPage.jsx';
import { RuleSimulatorPage } from './pages/RuleSimulatorPage.jsx';
import { AdminPortalPage } from './pages/AdminPortalPage.jsx';
import { NotificationsPage } from './pages/NotificationsPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';

const readHash = () => window.location.hash.replace(/^#\/?/, '') || '';
const defaultRoute = (u) => (!u ? 'login' : u.role === 'ADMIN' ? 'admin' : u.role === 'AGENT' ? 'tickets' : 'home');

function AceVectorApp() {
  const { user, bootstrapping } = useAuth();
  const { t } = useI18n();
  const [route, setRoute] = useState(readHash());
  const [launchPrompt, setLaunchPrompt] = useState('');

  useEffect(() => {
    const onHash = () => setRoute(readHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = (next) => {
    window.location.hash = `#/${next}`;
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  useEffect(() => {
    if (user && !route) navigate(defaultRoute(user));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  if (bootstrapping) {
    return (
      <div className="min-h-screen relative flex items-center justify-center text-white">
        <div className="av-auth-bg" aria-hidden="true" />
        <div className="relative z-10 text-center space-y-2">
          <div className="font-display text-2xl font-extrabold text-white">AceVector</div>
          <div className="text-xs text-slate-300">{t('common.loading')}</div>
        </div>
      </div>
    );
  }
  if (!user) return <LoginPage />;

  const isStaff = user.role === 'AGENT' || user.role === 'ADMIN';
  const isAdmin = user.role === 'ADMIN';
  const eff = route || defaultRoute(user);
  const [section, param] = eff.split('/');
  const openTicket = (id) => navigate(`tickets/${id}`);
  const launch = (txt) => { setLaunchPrompt(txt); navigate('intake'); };

  let page;
  if (section === 'home' && !isStaff) page = <EmployeeHomePage onNavigate={navigate} onOpenTicket={openTicket} onLaunchPrompt={launch} />;
  else if (section === 'intake') page = <SmartIntakePage initialPrompt={launchPrompt} onClearInitialPrompt={() => setLaunchPrompt('')} onTicketCreated={openTicket} onNavigate={navigate} />;
  else if (section === 'assistant') page = <AssistantPage onNavigate={navigate} onLaunchPrompt={launch} />;
  else if (section === 'tickets' && param) page = <TicketDetailPage ticketId={param} onBack={() => navigate('tickets')} onOpenTicket={openTicket} onNavigate={navigate} />;
  else if (section === 'tickets') page = <TicketListPage onOpenTicket={openTicket} onNavigate={navigate} />;
  else if (section === 'kb') page = <KnowledgeBasePage articleId={param || null} onNavigate={navigate} />;
  else if (section === 'analytics' && isStaff) page = <AnalyticsPage />;
  else if (section === 'radar' && isStaff) page = <RootCauseRadarPage onOpenTicket={openTicket} onNavigate={navigate} />;
  else if (section === 'simulator' && isAdmin) page = <RuleSimulatorPage />;
  else if (section === 'admin' && isAdmin) page = <AdminPortalPage initialTab={param || 'overview'} onNavigate={navigate} onOpenTicket={openTicket} />;
  else if (section === 'notifications') page = <NotificationsPage onOpenTicket={openTicket} />;
  else if (section === 'settings') page = <SettingsPage />;
  else page = isAdmin ? <AdminPortalPage onNavigate={navigate} onOpenTicket={openTicket} /> : (isStaff ? <TicketListPage onOpenTicket={openTicket} onNavigate={navigate} /> : <EmployeeHomePage onNavigate={navigate} onOpenTicket={openTicket} onLaunchPrompt={launch} />);

  return <Shell route={eff} onNavigate={navigate}>{page}</Shell>;
}

export default function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <ToastProvider>
          <AuthProvider>
            <RealtimeProvider>
              <AceVectorApp />
            </RealtimeProvider>
          </AuthProvider>
        </ToastProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
