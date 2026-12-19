import { useState } from 'react';
import {
  User, Headphones, Eye, EyeOff, ArrowRight, ChevronUp, ChevronDown,
  Globe, Sun, Moon, ShieldAlert, CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useI18n } from '../i18n/index.jsx';
import { BrandMark } from '../components/BrandMark.jsx';

const AVATAR_COLORS = [
  'bg-violet-600 text-white',
  'bg-sky-600 text-white',
  'bg-rose-600 text-white',
  'bg-amber-500 text-white',
  'bg-emerald-600 text-white',
];

function getInitials(name = '') {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function getDemoSubtitle(acc) {
  if (acc.role === 'ADMIN') return 'Admin';
  if (acc.role === 'AGENT') {
    if (acc.team_name) {
      const first = acc.team_name.includes('IT')
        ? 'IT'
        : acc.team_name.includes('HR')
          ? 'HR'
          : acc.team_name.includes('Payroll')
            ? 'Payroll'
            : acc.team_name.includes('Facilities')
              ? 'Facilities'
              : acc.team_name.split(' ')[0];
      return `${first} Agent`;
    }
    return 'Support Agent';
  }
  return acc.department || 'Employee';
}

export function LoginPage() {
  const { login, switchDemo, register, demoAccounts, demoError, loadDemoAccounts } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { locale, setLocale, t } = useI18n();
  const toast = useToast();

  // Matches the clean 2-tab portal format: "employee" | "staff" (Admin & Support)
  const [portalTab, setPortalTab] = useState('staff');
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPw, setShowPw] = useState(false);
  const [demoOpen, setDemoOpen] = useState(true);
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('Engineering');
  const [jobTitle, setJobTitle] = useState('Team Member');
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const navigateByRole = (next) => {
    window.location.hash = next.role === 'ADMIN' ? '#/admin' : next.role === 'AGENT' ? '#/tickets' : '#/home';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      if (isRegister) {
        const next = await register({ name, email, password, department, job_title: jobTitle, preferred_locale: locale });
        navigateByRole(next);
        toast.push('Employee account created!', 'success');
      } else {
        if (!email.trim() || !password) {
          setError(t('auth.emptyErr'));
          setLoading(false);
          return;
        }
        const next = await login(email.trim(), password, remember);
        navigateByRole(next);
        toast.push('Welcome to AceVector!', 'success');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const instantEnter = async (acc) => {
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      const next = await switchDemo(acc.email, remember);
      navigateByRole(next);
      toast.push(`Signed in as ${next.name}`, 'success');
    } catch (err) {
      setError(err.message || 'Could not sign in with demo account.');
    } finally {
      setLoading(false);
    }
  };

  const employeeAccounts = demoAccounts.filter((a) => a.role === 'EMPLOYEE');
  const staffAccounts = [
    ...demoAccounts.filter((a) => a.role === 'ADMIN'),
    ...demoAccounts.filter((a) => a.role === 'AGENT'),
  ];
  const visibleDemoAccounts = portalTab === 'employee' ? employeeAccounts : staffAccounts;

  return (
    <div className="min-h-screen relative grid lg:grid-cols-12 bg-transparent">
      {/* Full-page AceVector Wallpaper */}
      <div className="av-auth-bg" aria-hidden="true" />

      {/* Left Clean Showcase */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between bg-transparent text-white p-10 xl:p-14 relative z-10 overflow-hidden border-r border-white/[0.08]">
        <div className="relative z-10 flex items-center justify-between">
          <BrandMark light />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-slate-200 backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Support Desk Available
          </span>
        </div>

        <div className="relative z-10 max-w-xl space-y-6 my-8">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-slate-200">
              AceVector · Employee Helpdesk
            </div>
            <h1 className="text-4xl xl:text-[2.9rem] font-bold tracking-tight leading-[1.08] text-white">
              {t('auth.heroTitle')}
            </h1>
            <p className="text-[15px] text-slate-300 leading-relaxed max-w-lg">{t('auth.heroSub')}</p>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#0b1019]/80 backdrop-blur-md p-5 space-y-3.5">
            <div className="text-xs font-medium text-slate-300">How it works — 4 simple steps</div>
            <div className="grid grid-cols-4 gap-2 text-xs">
              {[
                { num: '1', label: 'Submitted', sub: 'Report issue' },
                { num: '2', label: 'Under Review', sub: 'Right team' },
                { num: '3', label: 'In Progress', sub: 'Live replies' },
                { num: '4', label: 'Resolved', sub: 'Confirm fix' },
              ].map((s) => (
                <div key={s.num} className="rounded-lg border border-white/[0.08] bg-white/[0.04] p-2.5 space-y-1">
                  <div className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/15 text-[10px] font-bold text-white">{s.num}</div>
                  <div className="font-semibold text-white leading-tight">{s.label}</div>
                  <div className="text-[10px] text-slate-400">{s.sub}</div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs pt-1 border-t border-white/[0.07] text-slate-300">
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />English &amp; Hindi support</span>
              <span className="inline-flex items-center gap-1.5"><ShieldAlert className="w-3.5 h-3.5 text-amber-400" />Urgent safety priority</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-slate-400">
          <span>{t('brand.proto')}</span>
          <span>IT · HR · Payroll · Office Support</span>
        </div>
      </div>

      {/* Right Clean Auth Card matching user's requested format */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center px-5 py-8 sm:px-10 relative z-10">
        <div className="w-full max-w-[420px] mx-auto space-y-4">
          {/* Top controls */}
          <div className="flex items-center justify-between gap-2">
            <div className="lg:hidden"><BrandMark light={theme === 'dark'} /></div>
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="rounded-lg border border-slate-200 dark:border-white/15 bg-white/90 dark:bg-[#0d131f]/90 p-2 text-slate-600 dark:text-slate-300 hover:bg-white transition"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setLocale(locale === 'en' ? 'hi' : 'en')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white/90 dark:bg-[#0d131f]/90 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white transition"
              >
                <Globe className="w-3.5 h-3.5 text-[#0e4d6b] dark:text-sky-400" />
                {locale === 'en' ? 'हिंदी' : 'EN'}
              </button>
            </div>
          </div>

          {/* Main Login Card */}
          <div className="rounded-2xl border border-slate-200/90 dark:border-white/[0.12] bg-white/[0.95] dark:bg-[#0d131f]/[0.92] backdrop-blur-md shadow-xl p-6 sm:p-7 space-y-5">
            {/* 2-Tab Role Toggle: Employee | Admin & Support */}
            <div className="grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-white/[0.06] p-1 gap-1" role="tablist" aria-label="Account type">
              <button
                type="button"
                role="tab"
                aria-selected={portalTab === 'employee'}
                onClick={() => { setPortalTab('employee'); setIsRegister(false); setError(''); setInfoMsg(''); }}
                className={`inline-flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition-all ${
                  portalTab === 'employee'
                    ? 'bg-[#0e4d6b] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <User className="w-4 h-4" />
                <span>{locale === 'hi' ? 'कर्मचारी' : 'Employee'}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={portalTab === 'staff'}
                onClick={() => { setPortalTab('staff'); setIsRegister(false); setError(''); setInfoMsg(''); }}
                className={`inline-flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition-all ${
                  portalTab === 'staff'
                    ? 'bg-[#0e4d6b] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Headphones className="w-4 h-4" />
                <span>{locale === 'hi' ? 'एडमिन व सपोर्ट' : 'Admin & Support'}</span>
              </button>
            </div>

            {error && (
              <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-200">
                {error}
              </div>
            )}
            {infoMsg && (
              <div className="rounded-xl border border-sky-200 dark:border-sky-500/30 bg-sky-50 dark:bg-sky-500/10 px-3.5 py-2.5 text-xs text-sky-900 dark:text-sky-200">
                {infoMsg}
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {isRegister && (
                <>
                  <input
                    id="reg-name"
                    aria-label={t('auth.name')}
                    className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#131a27] px-4 py-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#0e4d6b] focus:outline-none focus:ring-2 focus:ring-[#0e4d6b]/15 transition"
                    placeholder={t('auth.name')}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      id="reg-dept"
                      aria-label={t('auth.dept')}
                      className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#131a27] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#0e4d6b] focus:outline-none focus:ring-2 focus:ring-[#0e4d6b]/15 transition"
                      placeholder={t('auth.dept')}
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      required
                    />
                    <input
                      id="reg-title"
                      aria-label={t('auth.jobTitle')}
                      className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#131a27] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#0e4d6b] focus:outline-none focus:ring-2 focus:ring-[#0e4d6b]/15 transition"
                      placeholder={t('auth.jobTitle')}
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                      required
                    />
                  </div>
                </>
              )}

              <input
                id="login-email"
                type="email"
                aria-label={t('auth.email')}
                className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#131a27] px-4 py-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#0e4d6b] focus:outline-none focus:ring-2 focus:ring-[#0e4d6b]/15 transition"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('auth.email')}
                autoComplete="email"
              />

              <div className="relative">
                <input
                  id="login-pw"
                  type={showPw ? 'text' : 'password'}
                  aria-label={t('auth.password')}
                  className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#131a27] px-4 py-3 pr-11 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#0e4d6b] focus:outline-none focus:ring-2 focus:ring-[#0e4d6b]/15 transition"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('auth.password')}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {!isRegister && (
                <div className="flex items-center justify-between pt-0.5 text-sm">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 accent-rose-600 cursor-pointer"
                    />
                    <span className="text-[13px] font-medium">
                      {locale === 'hi' ? 'साइन इन रखें' : 'Keep me signed in'}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setInfoMsg(
                        locale === 'hi'
                          ? 'पासवर्ड रीसेट के लिए कृपया IT / Admin टीम से संपर्क करें। डेमो खातों का पासवर्ड: Nexora@123'
                          : 'To reset your password, contact your IT or Admin team. For demo accounts, use: Nexora@123'
                      );
                    }}
                    className="text-[13px] font-medium text-rose-700 dark:text-rose-400 hover:underline"
                  >
                    {locale === 'hi' ? 'पासवर्ड भूल गए?' : 'Forgot password?'}
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0e4d6b] hover:bg-[#0a3c54] active:scale-[0.99] py-3 text-sm font-semibold text-white shadow-sm transition disabled:opacity-60"
              >
                <span>
                  {loading
                    ? t('common.loading')
                    : isRegister
                      ? t('auth.submitRegister')
                      : (locale === 'hi' ? 'साइन इन' : 'Sign in')}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Subtle Employee Signup Link */}
            {portalTab === 'employee' && (
              <div className="text-center text-xs text-slate-500 dark:text-slate-400">
                {isRegister ? (
                  <>
                    Already have an account?{' '}
                    <button type="button" onClick={() => { setIsRegister(false); setError(''); }} className="font-semibold text-[#0e4d6b] dark:text-sky-400 hover:underline">
                      Sign in
                    </button>
                  </>
                ) : (
                  <>
                    New employee?{' '}
                    <button type="button" onClick={() => { setIsRegister(true); setError(''); setInfoMsg(''); }} className="font-semibold text-[#0e4d6b] dark:text-sky-400 hover:underline">
                      Create an account
                    </button>
                  </>
                )}
              </div>
            )}

            {/* Collapsible "Use a demo account" section */}
            {demoAccounts.length > 0 ? (
              <div className="border-t border-slate-200/80 dark:border-white/[0.08] pt-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => setDemoOpen((v) => !v)}
                  className="flex w-full items-center justify-between text-left"
                >
                  <span className="text-[13px] font-semibold text-slate-800 dark:text-slate-100">
                    {locale === 'hi' ? 'डेमो खाता चुनें' : 'Use a demo account'}
                  </span>
                  {demoOpen ? (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </button>

                {demoOpen && (
                  <div className="space-y-1.5 animate-fade">
                    {visibleDemoAccounts.map((acc, idx) => (
                      <button
                        key={acc.id}
                        type="button"
                        disabled={loading}
                        onClick={() => instantEnter(acc)}
                        className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-slate-100/90 dark:hover:bg-white/[0.06] transition disabled:opacity-60"
                      >
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold shadow-xs ${AVATAR_COLORS[idx % AVATAR_COLORS.length]}`}
                        >
                          {getInitials(acc.name)}
                        </span>
                        <div className="min-w-0 flex-1 leading-tight">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{acc.name}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{getDemoSubtitle(acc)}</div>
                        </div>
                      </button>
                    ))}

                    <div className="pt-2 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <span>{locale === 'hi' ? 'सभी का पासवर्ड:' : 'Password for all:'}</span>
                      <code className="rounded-md bg-slate-100 dark:bg-white/[0.08] border border-slate-200/80 dark:border-white/10 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700 dark:text-slate-200">
                        Nexora@123
                      </code>
                    </div>
                  </div>
                )}
              </div>
            ) : demoError ? (
              <div className="border-t border-slate-200/80 dark:border-white/[0.08] pt-4 flex items-center justify-between gap-2 text-xs">
                <span className="text-amber-700 dark:text-amber-300">Demo accounts unavailable ({demoError})</span>
                <button type="button" onClick={loadDemoAccounts} className="font-semibold text-[#0e4d6b] dark:text-sky-400 hover:underline shrink-0">
                  Retry
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
