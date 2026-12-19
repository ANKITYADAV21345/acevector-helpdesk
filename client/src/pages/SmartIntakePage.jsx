import { useEffect, useState } from 'react';
import { Sparkles, FileText, Send, RotateCcw, AlertTriangle, Paperclip, BookOpen, CheckCircle2, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useI18n } from '../i18n/index.jsx';
import { CategoryBadge, EngineBadge, StatusBadge } from '../components/Badges.jsx';
import { CompletenessRing } from '../components/CompletenessRing.jsx';
import { PipelineVisualizer } from '../components/PipelineVisualizer.jsx';

const CATEGORIES = ['IT', 'HR', 'Payroll', 'Facilities', 'Finance', 'General'];
const PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];
const REQ_TEAMS = ['Engineering', 'Product Design', 'Sales', 'Marketing', 'Operations', 'Finance', 'HR'];

export function SmartIntakePage({ initialPrompt = '', onClearInitialPrompt, onTicketCreated, onNavigate }) {
  const { user, refreshMe } = useAuth();
  const { locale, t } = useI18n();
  const toast = useToast();

  const [tab, setTab] = useState('chat');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState(null);

  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [requesterTeam, setRequesterTeam] = useState(user?.department || 'Engineering');
  const [category, setCategory] = useState('IT');
  const [priority, setPriority] = useState('Medium');
  const [categoryReason, setCategoryReason] = useState('');
  const [priorityReason, setPriorityReason] = useState('');
  const [aiEngine, setAiEngine] = useState('fallback');
  const [files, setFiles] = useState([]);
  const [categories, setCategories] = useState(CATEGORIES);
  const [submitting, setSubmitting] = useState(false);
  const [preview, setPreview] = useState({ triage: null, pipeline: [], kb_suggestions: [], possible_duplicates: [] });

  useEffect(() => {
    apiRequest('/teams/categories').then((d) => {
      if (d.categories?.length) setCategories(d.categories.map((c) => c.code));
    }).catch(() => {});
  }, []);

  const analyze = async (msgs) => {
    setAnalyzing(true);
    try {
      const res = await apiRequest('/intake/analyze', { method: 'POST', body: { messages: msgs, requester_team: requesterTeam, locale } });
      setAnalysis(res);
      setMessages([...msgs, { role: 'assistant', content: res.assistant_message }]);
      if (res.draft) {
        setSubject(res.draft.subject);
        setDescription(res.draft.description);
        setCategory(res.draft.category);
        setPriority(res.draft.priority);
        setCategoryReason(res.draft.category_reason);
        setPriorityReason(res.draft.priority_reason);
        setAiEngine(res.engine);
      }
    } catch (err) {
      toast.push(err.message, 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  useEffect(() => {
    if (initialPrompt) {
      const seeded = [{ role: 'user', content: initialPrompt }];
      setMessages(seeded);
      setTab('chat');
      onClearInitialPrompt?.();
      analyze(seeded);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);

  useEffect(() => {
    if (tab !== 'form') return;
    if (`${subject} ${description}`.trim().length < 5) { setPreview({ triage: null, pipeline: [], kb_suggestions: [], possible_duplicates: [] }); return; }
    const id = setTimeout(() => {
      apiRequest('/intake/triage-preview', { method: 'POST', body: { subject, description, requester_team: requesterTeam, locale } })
        .then((d) => setPreview(d))
        .catch(() => {});
    }, 320);
    return () => clearTimeout(id);
  }, [tab, subject, description, requesterTeam, locale]);

  const submitTicket = async (e) => {
    e.preventDefault();
    if (subject.trim().length < 4 || description.trim().length < 8) {
      toast.push('Subject (4+ chars) and description (8+ chars) required.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('subject', subject.trim());
      fd.append('description', description.trim());
      fd.append('requester_team', requesterTeam);
      fd.append('category', category);
      fd.append('priority', priority);
      if (categoryReason) fd.append('category_reason', categoryReason);
      if (priorityReason) fd.append('priority_reason', priorityReason);
      fd.append('source', tab === 'chat' ? 'conversational' : 'structured');
      fd.append('ai_engine', aiEngine);
      fd.append('locale', locale);
      files.slice(0, 4).forEach((f) => fd.append('attachments', f));
      const res = await apiRequest('/tickets', { method: 'POST', body: fd, isFormData: true });
      await refreshMe();
      toast.push(`Ticket ${res.ticket.ticket_code} created!`, 'success');
      onTicketCreated(res.ticket.id);
    } catch (err) {
      toast.push(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const applyAi = () => {
    if (!preview.triage) return;
    setCategory(preview.triage.category);
    setPriority(preview.triage.priority);
    if (!subject.trim()) setSubject(preview.triage.subject);
    setCategoryReason(preview.triage.category_reason);
    setPriorityReason(preview.triage.priority_reason);
    setAiEngine(preview.triage.engine);
    toast.push(t('intake.applyAi'), 'success');
  };

  const activePipeline = tab === 'chat' ? analysis?.pipeline : preview.pipeline;
  const activeSafety = tab === 'chat' ? analysis?.safety : preview.triage?.safety;
  const activeDupes = tab === 'chat' ? (analysis?.possible_duplicates || []) : (preview.possible_duplicates || []);
  const activeKb = tab === 'chat' ? (analysis?.kb_suggestions || []) : (preview.kb_suggestions || []);

  return (
    <div className="space-y-5 animate-fade">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">{t('intake.title')}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">{t('intake.sub')}</p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#0d131f] p-1 self-start">
          <button type="button" onClick={() => setTab('chat')} className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition ${tab === 'chat' ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900' : 'text-slate-600 dark:text-slate-300'}`}><Sparkles className="w-3.5 h-3.5" />{t('intake.chatTab')}</button>
          <button type="button" onClick={() => setTab('form')} className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition ${tab === 'form' ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900' : 'text-slate-600 dark:text-slate-300'}`}><FileText className="w-3.5 h-3.5" />{t('intake.formTab')}</button>
        </div>
      </div>

      {/* Live Safety Alert */}
      {activeSafety?.flagged && (
        <div className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 p-4 text-rose-950 dark:text-rose-100 space-y-1.5 animate-fade">
          <div className="flex items-center gap-2 text-sm font-extrabold"><ShieldAlert className="w-5 h-5" />{t('intake.safetyTitle')} — {activeSafety.flag?.replace(/_/g, ' ')}</div>
          <p className="text-xs font-medium">{activeSafety.summary}</p>
          <ul className="list-disc pl-5 text-xs space-y-0.5">{(activeSafety.guidance || []).map((g, i) => <li key={i}>{g}</li>)}</ul>
        </div>
      )}

      {/* Friendly routing reassurance for employees; expandable 4-stage pipeline for Admins only */}
      {user?.role === 'ADMIN' && activePipeline?.length > 0 && (
        <details className="nx-card overflow-hidden">
          <summary className="cursor-pointer select-none px-5 py-3 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50/70 dark:hover:bg-white/[0.03] transition">
            Technical details (Admin only) — View auto-routing steps
          </summary>
          <div className="p-4 pt-0">
            <PipelineVisualizer pipeline={activePipeline} engine={tab === 'chat' ? analysis?.engine : preview.triage?.engine} latencyMs={analysis?.latency_ms} />
          </div>
        </details>
      )}
      {user?.role !== 'ADMIN' && activePipeline?.length > 0 && (
        <div className="nx-card px-4 py-3 text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            This looks like a <strong className="text-slate-900 dark:text-white">{t(`categories.${category}`, category)}</strong> request — we will mark it <strong className="text-slate-900 dark:text-white">{t(`priority.${priority}`, priority)}</strong> and send it to the right team.
          </span>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          {tab === 'chat' ? (
            <div className="nx-card flex flex-col min-h-[460px] overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-5 py-3 bg-slate-50/70 dark:bg-obsidian-800/50">
                <div className="flex items-center gap-3">
                  {analysis && <CompletenessRing value={analysis.completeness} size={46} />}
                  <div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">{t('intake.completeness')} {analysis && user?.role === 'ADMIN' && <EngineBadge engine={analysis.engine} latencyMs={analysis.latency_ms} />}</div>
                    {analysis?.missing_details?.length > 0 && (
                      <div className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">{t('intake.missing')}: {analysis.missing_details.join(', ')}</div>
                    )}
                  </div>
                </div>
                {messages.length > 0 && (
                  <button type="button" onClick={() => { setMessages([]); setAnalysis(null); setSubject(''); setDescription(''); }} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white"><RotateCcw className="w-3.5 h-3.5" />{t('intake.reset')}</button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-3 max-h-[380px]">
                {messages.length === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    <Sparkles className="w-8 h-8 text-violet-600 mx-auto" />
                    <p className="text-sm text-slate-500 max-w-md mx-auto">{t('intake.inputPlaceholder')}</p>
                    <div className="flex flex-wrap justify-center gap-2">
                      {['My VPN is not working', 'My laptop battery looks swollen and hot', 'My payslip shows higher TDS deduction', 'ऑफ़िस की चौथी मंजिल पर खुला तार है'].map((s) => (
                        <button key={s} type="button" onClick={() => { const n = [{ role: 'user', content: s }]; setMessages(n); analyze(n); }} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-obsidian-800 px-3 py-1.5 text-xs font-medium hover:border-violet-400 transition">{s}</button>
                      ))}
                    </div>
                  </div>
                ) : messages.map((m, i) => (
                  <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed ${m.role === 'user' ? 'bg-obsidian-900 dark:bg-teal-600 text-white rounded-br-md' : 'bg-slate-100 dark:bg-obsidian-800 text-slate-800 dark:text-slate-100 rounded-bl-md border border-slate-200 dark:border-slate-700'}`}>{m.content}</div>
                  </div>
                ))}
                {analyzing && <div className="text-xs font-semibold text-violet-600">{t('common.loading')}</div>}
              </div>

              <form onSubmit={(e) => { e.preventDefault(); if (!input.trim()) return; const n = [...messages, { role: 'user', content: input.trim() }]; setMessages(n); setInput(''); analyze(n); }} className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-obsidian-800/50 p-3 flex gap-2">
                <input id="intake-chat-box" aria-label={t('intake.inputPlaceholder')} className="nx-input flex-1" value={input} onChange={(e) => setInput(e.target.value)} placeholder={t('intake.inputPlaceholder')} />
                <button type="submit" disabled={analyzing || !input.trim()} className="nx-btn-ai shrink-0"><Send className="w-4 h-4" />{t('intake.analyze')}</button>
              </form>
            </div>
          ) : (
            <form onSubmit={submitTicket} className="nx-card p-6 space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div><label htmlFor="sf-team" className="block text-xs font-semibold mb-1">{t('intake.reqTeam')}</label><select id="sf-team" className="nx-input" value={requesterTeam} onChange={(e) => setRequesterTeam(e.target.value)}>{Array.from(new Set([user?.department || 'Engineering', ...REQ_TEAMS])).map((x) => <option key={x} value={x}>{x}</option>)}</select></div>
                <div><label htmlFor="sf-cat" className="block text-xs font-semibold mb-1">{t('intake.category')}</label><select id="sf-cat" className="nx-input" value={category} onChange={(e) => setCategory(e.target.value)}>{categories.map((c) => <option key={c} value={c}>{t(`categories.${c}`, c)}</option>)}</select></div>
              </div>
              <div><label htmlFor="sf-sub" className="block text-xs font-semibold mb-1">{t('intake.subject')}</label><input id="sf-sub" className="nx-input" value={subject} onChange={(e) => setSubject(e.target.value)} required /></div>
              <div><label htmlFor="sf-desc" className="block text-xs font-semibold mb-1">{t('intake.description')}</label><textarea id="sf-desc" rows={5} className="nx-input" value={description} onChange={(e) => setDescription(e.target.value)} required /></div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div><label htmlFor="sf-prio" className="block text-xs font-semibold mb-1">{t('intake.priority')}</label><select id="sf-prio" className="nx-input" value={priority} onChange={(e) => setPriority(e.target.value)}>{PRIORITIES.map((p) => <option key={p} value={p}>{t(`priority.${p}`)}</option>)}</select></div>
                <div><label htmlFor="sf-file" className="block text-xs font-semibold mb-1">{t('common.attachFiles')}</label><input id="sf-file" type="file" multiple accept="image/*,.pdf,.txt,.csv,.docx" onChange={(e) => setFiles(Array.from(e.target.files || []))} className="block w-full text-xs text-slate-500 file:mr-2 file:rounded-lg file:border-0 file:bg-slate-200 dark:file:bg-obsidian-700 file:px-3 file:py-2 file:text-xs file:font-semibold" /></div>
              </div>
              <div className="flex flex-wrap gap-2">
                {preview.triage && <button type="button" onClick={applyAi} className="nx-btn-ghost">{t('intake.applyAi')}</button>}
                <button type="submit" disabled={submitting} className="nx-btn-primary flex-1"><CheckCircle2 className="w-4 h-4" />{t('intake.submit')}</button>
              </div>
            </form>
          )}
        </div>

        {/* Right: Editable Blueprint + Duplicate Radar + KB Deflection */}
        <div className="lg:col-span-5 space-y-4">
          {tab === 'chat' && (
            <form onSubmit={submitTicket} className="nx-card p-5 space-y-3">
              <h2 className="text-sm font-bold">{t('intake.blueprint')}</h2>
              <div><label htmlFor="bp-sub" className="block text-xs font-semibold mb-1">{t('intake.subject')}</label><input id="bp-sub" className="nx-input" value={subject} onChange={(e) => setSubject(e.target.value)} required /></div>
              <div><label htmlFor="bp-desc" className="block text-xs font-semibold mb-1">{t('intake.description')}</label><textarea id="bp-desc" rows={3} className="nx-input" value={description} onChange={(e) => setDescription(e.target.value)} required /></div>
              <div className="grid grid-cols-2 gap-2.5">
                <div><label htmlFor="bp-rt" className="block text-xs font-semibold mb-1">{t('intake.reqTeam')}</label><select id="bp-rt" className="nx-input" value={requesterTeam} onChange={(e) => setRequesterTeam(e.target.value)}>{Array.from(new Set([user?.department || 'Engineering', ...REQ_TEAMS])).map((x) => <option key={x} value={x}>{x}</option>)}</select></div>
                <div><label htmlFor="bp-cat" className="block text-xs font-semibold mb-1">{t('intake.category')}</label><select id="bp-cat" className="nx-input" value={category} onChange={(e) => setCategory(e.target.value)}>{categories.map((c) => <option key={c} value={c}>{t(`categories.${c}`, c)}</option>)}</select></div>
                <div><label htmlFor="bp-prio" className="block text-xs font-semibold mb-1">{t('intake.priority')}</label><select id="bp-prio" className="nx-input" value={priority} onChange={(e) => setPriority(e.target.value)}>{PRIORITIES.map((p) => <option key={p} value={p}>{t(`priority.${p}`)}</option>)}</select></div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t('common.attachFiles')}</label>
                  <label htmlFor="bp-file" className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 py-2 text-xs font-medium hover:bg-slate-50 dark:hover:bg-obsidian-800"><Paperclip className="w-3.5 h-3.5" />{files.length ? `${files.length} file(s)` : t('common.attachFiles')}</label>
                  <input id="bp-file" type="file" multiple accept="image/*,.pdf,.txt,.csv,.docx" onChange={(e) => setFiles(Array.from(e.target.files || []))} className="hidden" />
                </div>
              </div>
              <button type="submit" disabled={submitting || !subject.trim()} className="nx-btn-primary w-full"><CheckCircle2 className="w-4 h-4" />{t('intake.submit')}</button>
            </form>
          )}

          {activeDupes.length > 0 && (
            <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 p-4 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-200"><AlertTriangle className="w-4 h-4" />{t('intake.duplicates')}</div>
              {activeDupes.map((d) => (
                <button key={d.id} type="button" onClick={() => onTicketCreated(d.id)} className="block w-full rounded-xl bg-white dark:bg-obsidian-900 border border-amber-200 dark:border-amber-800/70 p-2.5 text-left">
                  <div className="flex items-center justify-between gap-2 text-[11px]"><span className="font-mono font-bold text-amber-800 dark:text-amber-300">{d.ticket_code} · {d.similarity_pct}%</span><StatusBadge status={d.status} /></div>
                  <div className="text-xs font-medium mt-0.5 truncate">{d.subject}</div>
                </button>
              ))}
            </div>
          )}

          {activeKb.length > 0 && (
            <div className="nx-card p-4 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold"><BookOpen className="w-4 h-4 text-teal-600" />{t('intake.kbDeflect')}</div>
              {activeKb.map((k) => (
                <button key={k.id} type="button" onClick={() => onNavigate(`kb/${k.id}`)} className="block w-full nx-subtle p-2.5 text-left hover:border-teal-400 transition">
                  <div className="flex items-center gap-2 mb-0.5"><CategoryBadge category={k.category} /><span className="font-mono text-[10px] text-slate-400">{k.article_code}</span></div>
                  <div className="text-xs font-semibold">{locale === 'hi' ? (k.title_hi || k.title) : k.title}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
