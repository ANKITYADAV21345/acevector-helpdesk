import { useState } from 'react';
import {
  Sparkles, ShieldAlert, Globe, Sun, Moon, ArrowRight, Eye, EyeOff, Zap, CheckCircle2, Ban, Layers, Gauge,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useI18n } from '../i18n/index.jsx';
import { BrandMark } from '../components/BrandMark.jsx';

export function LoginPage() {
  const { login, switchDemo, register, demoAccounts, demoError, loadDemoAccounts } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { locale, setLocale, t } = useI18n();
  const toast = useToast();

  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('Engineering');
  const [jobTitle, setJobTitle] = useState('Software Engineer');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        if (!email.trim() || !password) { setError(t('auth.emptyErr')); setLoading(false); return; }
        await login(email.trim(), password);
        toast.push('Welcome to AceVector!', 'success');
      } else {
        await register({ name, email, password, department, job_title: jobTitle, preferred_locale: locale });
        toast.push('Employee account created!', 'success');
      }
    } catch (err) { setError(err.message); } finally { setLoading(false); }
  };

  const instantEnter = async (acc) => {
    setError('');
    setLoading(true);
    try {
      const next = await switchDemo(acc.email);
      window.location.hash = next.role === 'ADMIN' ? '#/admin' : next.role === 'AGENT' ? '#/tickets' : '#/home';
      toast.push(`Signed in as ${next.name} (${next.role})`, 'success');
    } catch (err) {
      setError(err.message || 'Could not sign in with demo account.');
    } finally {
      setLoading(false);
    }
  };

  const groups = [
    { label: t('auth.empGroup'), list: demoAccounts.filter((a) => a.role === 'EMPLOYEE'), dot: 'bg-teal-500' },
    { label: t('auth.agentGroup'), list: demoAccounts.filter((a) => a.role === 'AGENT'), dot: 'bg-violet-500' },
    { label: t('auth.adminGroup'), list: demoAccounts.filter((a) => a.role === 'ADMIN'), dot: 'bg-rose-500' },
  ];

  return (
    <div className="min-h-screen relative grid lg:grid-cols-12 bg-transparent">
      {/* Full-page AceVector Wallpaper */}
      <div className="av-auth-bg" aria-hidden="true" />

      {/* Left Architectural Showcase */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between bg-transparent text-white p-10 xl:p-14 relative z-10 overflow-hidden border-r border-white/[0.08]">

        <div className="relative z-10 flex items-center justify-between">
          <BrandMark light />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-medium text-slate-300 backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
            MySQL · Gemini Fallback Chain
          </span>
        </div>

        <div className="relative z-10 max-w-2xl space-y-8 my-8">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-slate-300">
              AceVector · AI Employee Helpdesk
            </div>
            <h1 className="font-display text-4xl xl:text-[3.1rem] font-extrabold tracking-[-0.03em] leading-[1.06] text-white">
              {t('auth.heroTitle')}
            </h1>
            <p className="text-[15px] text-slate-400 leading-relaxed max-w-xl">{t('auth.heroSub')}</p>
          </div>

          {/* Live Architectural Product Preview Card */}
          <div className="rounded-2xl border border-white/10 bg-[#0C1323]/90 backdrop-blur-md p-5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)] space-y-4">
            <div className="flex items-center justify-between border-b border-white/[0.07] pb-3">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-mono font-bold text-teal-400">NXR-1001</span>
                <span className="text-slate-500">·</span>
                <span className="font-semibold text-slate-200">Suspected phishing link &amp; account audit</span>
              </div>
              <span className="rounded-full bg-rose-500/20 border border-rose-500/30 px-2 py-0.5 text-[10px] font-bold text-rose-300">SAFETY CRITICAL</span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-[11px]">
              {[
                { icon: ShieldAlert, label: 'Safety Sentinel', val: 'Phishing override', cls: 'border-rose-500/30 bg-rose-500/10 text-rose-200' },
                { icon: Layers, label: 'Category Rule', val: 'IT Security', cls: 'border-teal-500/30 bg-teal-500/10 text-teal-200' },
                { icon: Gauge, label: 'SLA Target', val: '2h Critical', cls: 'border-violet-500/30 bg-violet-500/10 text-violet-200' },
              ].map((s) => {
                const Icon = s.icon;
                return (
                  <div key={s.label} className={`rounded-xl border p-2.5 ${s.cls}`}>
                    <div className="flex items-center gap-1 opacity-75 text-[10px] font-semibold"><Icon className="w-3 h-3" />{s.label}</div>
                    <div className="font-bold mt-0.5 truncate">{s.val}</div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-[11px]">
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-rose-300"><Ban className="w-3.5 h-3.5" />Do NOT Repeat</div>
                <div className="text-slate-300">Password reset already completed</div>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-teal-300"><CheckCircle2 className="w-3.5 h-3.5" />Next Best Action</div>
                <div className="text-slate-300">Revoke sessions &amp; audit MFA</div>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-slate-500">
          <span>{t('brand.proto')}</span>
          <span className="font-mono text-[11px] text-slate-600">React · Express · MySQL 9.7</span>
        </div>
      </div>

      {/* Right Clean Auth Column */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center px-5 py-8 sm:px-10 relative z-10">
        <div className="w-full max-w-[440px] mx-auto space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="lg:hidden"><BrandMark /></div>
            <div className="ml-auto flex items-center gap-2">
              <button type="button" onClick={toggleTheme} aria-label="Toggle theme" className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-obsidian-900 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-50 transition">
                {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              </button>
              <button type="button" onClick={() => setLocale(locale === 'en' ? 'hi' : 'en')} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-obsidian-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 transition">
                <Globe className="w-3.5 h-3.5 text-teal-600" />
                {locale === 'en' ? 'हिंदी' : 'EN'}
              </button>
            </div>
          </div>

          {/* Standard Login / Register */}
          <div className="nx-card p-6 sm:p-7 space-y-5">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                {mode === 'login' ? 'Sign in to workspace' : 'Create employee account'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Use a demo role below or enter your workspace credentials.
              </p>
            </div>

            <div className="grid grid-cols-2 rounded-xl bg-slate-100/90 dark:bg-obsidian-800 p-1">
              <button type="button" onClick={() => { setMode('login'); setError(''); }} className={`rounded-lg py-2 text-xs font-semibold transition ${mode === 'login' ? 'bg-white dark:bg-obsidian-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>{t('auth.signIn')}</button>
              <button type="button" onClick={() => { setMode('register'); setError(''); }} className={`rounded-lg py-2 text-xs font-semibold transition ${mode === 'register' ? 'bg-white dark:bg-obsidian-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>{t('auth.register')}</button>
            </div>

            {error && <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-200">{error}</div>}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'register' && (
                <>
                  <div><label htmlFor="reg-name" className="block text-xs font-semibold mb-1.5">{t('auth.name')}</label><input id="reg-name" className="nx-input" value={name} onChange={(e) => setName(e.target.value)} required /></div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div><label htmlFor="reg-dept" className="block text-xs font-semibold mb-1.5">{t('auth.dept')}</label><input id="reg-dept" className="nx-input" value={department} onChange={(e) => setDepartment(e.target.value)} required /></div>
                    <div><label htmlFor="reg-title" className="block text-xs font-semibold mb-1.5">{t('auth.jobTitle')}</label><input id="reg-title" className="nx-input" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} required /></div>
                  </div>
                </>
              )}
              <div><label htmlFor="login-email" className="block text-xs font-semibold mb-1.5">{t('auth.email')}</label><input id="login-email" type="email" className="nx-input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@nexora.demo" /></div>
              <div>
                <label htmlFor="login-pw" className="block text-xs font-semibold mb-1.5">{t('auth.password')}</label>
                <div className="relative">
                  <input id="login-pw" type={showPw ? 'text' : 'password'} className="nx-input pr-10" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
                  <button type="button" onClick={() => setShowPw((v) => !v)} aria-label="Toggle password" className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">{showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
                </div>
              </div>
              <button type="submit" disabled={loading} className="nx-btn-primary w-full py-2.5">
                {loading ? t('common.loading') : (mode === 'login' ? t('auth.submitLogin') : t('auth.submitRegister'))}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* 1-Click Evaluator Demo Switcher */}
          {demoAccounts.length > 0 ? (
            <div className="nx-card p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                    {t('auth.demoTitle')}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('auth.demoSub')}</p>
                </div>
              </div>
              <div className="space-y-2.5">
                {groups.map((g) => g.list.length > 0 && (
                  <div key={g.label}>
                    <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400 mb-1.5">{g.label}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {g.list.map((acc) => (
                        <button
                          key={acc.id}
                          type="button"
                          disabled={loading}
                          onClick={() => instantEnter(acc)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-teal-400/80 hover:bg-teal-50/60 dark:hover:bg-teal-500/10 hover:text-teal-800 dark:hover:text-teal-300 transition"
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${g.dot}`} />
                          <span>{acc.name}</span>
                          {acc.team_name && <span className="text-[10px] opacity-60">· {acc.team_name.split(' ')[0]}</span>}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : demoError ? (
            <div className="nx-card border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-4 flex items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-bold text-amber-900 dark:text-amber-200">Backend API se connection nahi mila</div>
                <div className="text-amber-800/80 dark:text-amber-300/80 mt-0.5">{demoError} — terminal me <code className="font-mono">npm.cmd --prefix server run start</code> chalayein.</div>
              </div>
              <button type="button" onClick={loadDemoAccounts} className="shrink-0 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-obsidian-900 px-3 py-1.5 font-semibold text-amber-800 dark:text-amber-200">Retry</button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
