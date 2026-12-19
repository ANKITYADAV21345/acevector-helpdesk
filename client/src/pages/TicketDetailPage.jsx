import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft, ShieldAlert, Sparkles, Lock, Send, Paperclip, History, BookOpen, AlertTriangle, Star, CheckCircle2, Ban, Clock, RotateCcw, UserCheck, Radio,
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useI18n } from '../i18n/index.jsx';
import { CategoryBadge, EngineBadge, PriorityBadge, SafetyBadge, SlaPill, StatusBadge } from '../components/Badges.jsx';
import { AttachmentList } from '../components/AttachmentList.jsx';
import { PipelineVisualizer } from '../components/PipelineVisualizer.jsx';

const LIFECYCLE = ['Open', 'In Progress', 'Waiting on Employee', 'Resolved', 'Closed'];
const PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];
const CATEGORIES = ['IT', 'HR', 'Payroll', 'Facilities', 'Finance', 'General'];

export function TicketDetailPage({ ticketId, onBack, onOpenTicket, onNavigate }) {
  const { user, refreshMe } = useAuth();
  const { subscribe, connected } = useRealtime();
  const { locale, t } = useI18n();
  const toast = useToast();
  const isStaff = user?.role === 'AGENT' || user?.role === 'ADMIN';

  const [bundle, setBundle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('thread');
  const [teams, setTeams] = useState([]);
  const [agents, setAgents] = useState([]);
  const [categories, setCategories] = useState(CATEGORIES);
  const [composerMode, setComposerMode] = useState('public');
  const [replyText, setReplyText] = useState('');
  const [replyFiles, setReplyFiles] = useState([]);
  const [isAiDraft, setIsAiDraft] = useState(false);
  const [sending, setSending] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [csat, setCsat] = useState(0);
  const [reopenMode, setReopenMode] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [escalateOpen, setEscalateOpen] = useState(false);
  const [escalateReason, setEscalateReason] = useState('');

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try { setBundle(await apiRequest(`/tickets/${ticketId}`)); } catch (err) { if (!silent) toast.push(err.message, 'error'); } finally { if (!silent) setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticketId]);

  useEffect(() => { load(); setAiResult(null); setReopenMode(false); setEscalateOpen(false); }, [load]);

  // Real-time live sync: instantly reflect replies, status, priority & assignment changes
  useEffect(() => {
    const unsub = subscribe((evt) => {
      const tid = evt.data?.ticket_id;
      if ((evt.type === 'message_created' || evt.type === 'ticket_updated') && Number(tid) === Number(ticketId)) {
        load(true);
      } else if (evt.type === 'tickets_bulk_updated') {
        load(true);
      }
    });
    return unsub;
  }, [subscribe, ticketId, load]);

  useEffect(() => {
    if (isStaff) {
      apiRequest('/teams').then((d) => setTeams(d.teams || [])).catch(() => {});
      apiRequest('/teams/agents').then((d) => setAgents(d.agents || [])).catch(() => {});
      apiRequest('/teams/categories').then((d) => {
        if (d.categories?.length) setCategories(d.categories.map((c) => c.code));
      }).catch(() => {});
    }
  }, [isStaff]);

  const patchTicket = async (patch) => {
    try { await apiRequest(`/tickets/${ticketId}`, { method: 'PATCH', body: patch }); await load(); await refreshMe(); toast.push(t('settings.saved'), 'success'); }
    catch (err) { toast.push(err.message, 'error'); }
  };

  const sendMessage = async (resolveOnSend = false) => {
    if (!replyText.trim() && !replyFiles.length) return;
    setSending(true);
    try {
      const fd = new FormData();
      fd.append('body', replyText.trim() || '(Attached file)');
      fd.append('is_internal', String(isStaff && composerMode === 'internal'));
      fd.append('is_ai_drafted', String(isAiDraft));
      fd.append('resolve_on_send', String(resolveOnSend));
      replyFiles.slice(0, 4).forEach((f) => fd.append('attachments', f));
      await apiRequest(`/tickets/${ticketId}/messages`, { method: 'POST', body: fd, isFormData: true });
      setReplyText(''); setReplyFiles([]); setIsAiDraft(false);
      await load(); await refreshMe();
      toast.push(resolveOnSend ? 'Reply sent & resolved!' : 'Message posted.', 'success');
    } catch (err) { toast.push(err.message, 'error'); } finally { setSending(false); }
  };

  const runAi = async () => {
    setAiLoading(true);
    try { setAiResult(await apiRequest(`/tickets/${ticketId}/ai-resolve`, { method: 'POST', body: { locale } })); toast.push('Thread memory extracted.', 'success'); }
    catch (err) { toast.push(err.message, 'error'); } finally { setAiLoading(false); }
  };

  const submitCsat = async () => {
    if (!csat) return;
    await apiRequest(`/tickets/${ticketId}/csat`, { method: 'POST', body: { rating: csat } });
    await load();
    toast.push(t('detail.csatDone'), 'success');
  };

  const confirmResolution = async () => {
    try {
      await apiRequest(`/tickets/${ticketId}/confirm-resolution`, { method: 'POST', body: csat ? { rating: csat } : {} });
      await load();
      await refreshMe();
      toast.push('Resolution confirmed & ticket closed!', 'success');
    } catch (err) { toast.push(err.message, 'error'); }
  };

  const reopenTicket = async () => {
    if (reopenReason.trim().length < 4) { toast.push('Please describe what is still unresolved (4+ chars).', 'error'); return; }
    try {
      await apiRequest(`/tickets/${ticketId}/reopen`, { method: 'POST', body: { reason: reopenReason.trim() } });
      setReopenReason(''); setReopenMode(false);
      await load();
      await refreshMe();
      toast.push('Ticket reopened and agent notified.', 'info');
    } catch (err) { toast.push(err.message, 'error'); }
  };

  if (loading) return <div className="nx-card p-10 text-center text-sm text-slate-500">{t('common.loading')}</div>;
  if (!bundle?.ticket) return <div className="nx-card p-10 text-center text-sm text-rose-600">Ticket not found.</div>;

  const { ticket, safety, messages, ticket_attachments, audit_logs, similar_tickets, kb_suggestions } = bundle;
  const activeStep = Math.max(0, LIFECYCLE.indexOf(ticket.status));

  return (
    <div className="space-y-5 animate-fade">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2 min-w-0">
          <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"><ArrowLeft className="w-3.5 h-3.5" />{t('common.back')}</button>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-extrabold text-teal-600 dark:text-teal-400">{ticket.ticket_code}</span>
            <CategoryBadge category={ticket.category} /><PriorityBadge priority={ticket.priority} /><StatusBadge status={ticket.status} /><SafetyBadge severity={ticket.safety_severity} />
            {ticket.escalated && <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 dark:bg-rose-950 border border-rose-300 dark:border-rose-800 px-2 py-0.5 text-[10px] font-bold text-rose-800 dark:text-rose-200"><AlertTriangle className="w-3 h-3" />{t('detail.escalated')}</span>}
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-extrabold">{ticket.subject}</h1>
          <p className="text-xs text-slate-500">{ticket.requester_name} ({ticket.requester_team}) · {new Date(ticket.created_at).toLocaleString()}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${connected ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300' : 'border-slate-200 dark:border-slate-700 text-slate-400'}`} title="Real-time cross-portal sync">
            <Radio className={`w-3 h-3 ${connected ? 'animate-pulse' : ''}`} />{connected ? 'Live' : 'Sync'}
          </span>
          <SlaPill sla={ticket.sla} live /><EngineBadge engine={ticket.ai_engine} />
        </div>
      </div>

      {/* Smart Safety Sentinel Banner */}
      {safety?.flagged && (
        <div className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 p-4 text-rose-950 dark:text-rose-100 space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-extrabold"><ShieldAlert className="w-5 h-5" />{t('intake.safetyTitle')} — {safety.flag?.replace(/_/g, ' ')}</div>
          <p className="text-xs font-medium">{safety.summary}</p>
          <ul className="list-disc pl-5 text-xs space-y-0.5">{(safety.guidance || []).map((g, i) => <li key={i}>{g}</li>)}</ul>
        </div>
      )}

      {/* Interactive 4-Stage Pipeline */}
      <PipelineVisualizer pipeline={ticket.pipeline_trace} engine={ticket.ai_engine} />

      {/* Lifecycle Progress */}
      <div className="nx-card p-4 overflow-x-auto">
        <div className="flex items-center min-w-[520px]">
          {LIFECYCLE.map((step, i) => (
            <div key={step} className="flex-1 flex items-center">
              <div className="flex items-center gap-2">
                <div className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${i <= activeStep ? 'bg-teal-600 text-white' : 'bg-slate-200 dark:bg-obsidian-700 text-slate-500'}`}>{i < activeStep ? <CheckCircle2 className="w-3.5 h-3.5" /> : i + 1}</div>
                <span className={`text-xs font-semibold whitespace-nowrap ${i <= activeStep ? '' : 'text-slate-400'}`}>{t(`status.${step}`)}</span>
              </div>
              {i < LIFECYCLE.length - 1 && <div className={`mx-2 h-0.5 flex-1 ${i < activeStep ? 'bg-teal-500' : 'bg-slate-200 dark:bg-obsidian-700'}`} />}
            </div>
          ))}
        </div>
      </div>

      {/* 3-Pane Desktop Grid: Thread + Thread Memory AI + Controls */}
      <div className="grid xl:grid-cols-12 gap-5 items-start">
        <div className={`${isStaff ? 'xl:col-span-5' : 'xl:col-span-8'} space-y-4`}>
          <div className="nx-card p-5 space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Original Request</div>
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{ticket.description}</p>
            <AttachmentList attachments={ticket_attachments} />
          </div>

          <div className="nx-card overflow-hidden">
            <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-obsidian-800/50 px-3">
              <button type="button" onClick={() => setTab('thread')} className={`border-b-2 px-3 py-3 text-xs font-bold ${tab === 'thread' ? 'border-teal-600 text-teal-600 dark:text-teal-400' : 'border-transparent text-slate-500'}`}>{t('detail.threadTab')} ({messages.length})</button>
              <button type="button" onClick={() => setTab('audit')} className={`inline-flex items-center gap-1 border-b-2 px-3 py-3 text-xs font-bold ${tab === 'audit' ? 'border-teal-600 text-teal-600 dark:text-teal-400' : 'border-transparent text-slate-500'}`}><History className="w-3.5 h-3.5" />{t('detail.auditTab')} ({audit_logs.length})</button>
            </div>

            {tab === 'thread' ? (
              <div className="p-4 space-y-3">
                {messages.length === 0 ? <p className="text-xs text-slate-500 py-4 text-center">No replies yet.</p> : messages.map((m) => (
                  <div key={m.id} className={`rounded-2xl border p-3.5 space-y-1.5 ${m.is_internal ? 'border-amber-300 dark:border-amber-700 bg-amber-50/80 dark:bg-amber-950/35' : m.sender_role === 'EMPLOYEE' ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-obsidian-800' : 'border-teal-200 dark:border-teal-800 bg-teal-50/50 dark:bg-teal-950/30'}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold flex items-center gap-1.5">{m.sender_name}{m.is_internal && <span className="inline-flex items-center gap-1 rounded bg-amber-200/80 dark:bg-amber-900 px-1.5 py-0.5 text-[10px] text-amber-950 dark:text-amber-100"><Lock className="w-2.5 h-2.5" />INTERNAL</span>}{m.is_ai_drafted && <span className="rounded bg-violet-100 dark:bg-violet-900 px-1.5 py-0.5 text-[10px] text-violet-700 dark:text-violet-200">AI</span>}</span>
                      <span className="text-[10px] text-slate-400">{new Date(m.created_at).toLocaleString()}</span>
                    </div>
                    <p className="text-sm whitespace-pre-wrap leading-relaxed">{m.body}</p>
                    <AttachmentList attachments={m.attachments} />
                  </div>
                ))}

                <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2.5">
                  {isStaff && (
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => setComposerMode('public')} className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${composerMode === 'public' ? 'bg-teal-600 text-white' : 'bg-slate-100 dark:bg-obsidian-800 text-slate-600 dark:text-slate-300'}`}>{t('detail.publicReply')}</button>
                      <button type="button" onClick={() => setComposerMode('internal')} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${composerMode === 'internal' ? 'bg-amber-600 text-white' : 'bg-slate-100 dark:bg-obsidian-800 text-slate-600 dark:text-slate-300'}`}><Lock className="w-3 h-3" />{t('detail.internalNote')}</button>
                    </div>
                  )}
                  <textarea id="reply-box" aria-label={t('detail.replyPh')} rows={3} value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder={composerMode === 'internal' && isStaff ? t('detail.notePh') : t('detail.replyPh')} className="nx-input" />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="reply-files" className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-obsidian-800"><Paperclip className="w-3.5 h-3.5" />{replyFiles.length ? `${replyFiles.length} file(s)` : t('common.attachFiles')}</label>
                    <input id="reply-files" type="file" multiple accept="image/*,.pdf,.txt,.csv,.docx" onChange={(e) => setReplyFiles(Array.from(e.target.files || []))} className="hidden" />
                    <div className="flex gap-1.5">
                      {isStaff && composerMode === 'public' && <button type="button" disabled={sending || (!replyText.trim() && !replyFiles.length)} onClick={() => sendMessage(true)} className="nx-btn-ghost py-1.5 text-xs">{t('detail.sendResolve')}</button>}
                      <button type="button" disabled={sending || (!replyText.trim() && !replyFiles.length)} onClick={() => sendMessage(false)} className={composerMode === 'internal' && isStaff ? 'inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white' : 'nx-btn-primary py-1.5 text-xs'}><Send className="w-3.5 h-3.5" />{composerMode === 'internal' && isStaff ? t('detail.sendNote') : t('detail.sendReply')}</button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4">
                <ol className="space-y-3 border-l-2 border-slate-200 dark:border-slate-700 pl-4">
                  {audit_logs.map((al) => (
                    <li key={al.id} className="relative text-xs">
                      <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-teal-500 ring-4 ring-white dark:ring-obsidian-900" />
                      <div className="flex flex-wrap items-center gap-2"><span className="font-bold">{al.action.replace(/_/g, ' ')}</span><span className="text-slate-500">{al.actor_name || 'System'}</span><span className="ml-auto text-[10px] text-slate-400">{new Date(al.created_at).toLocaleString()}</span></div>
                      {(al.old_value || al.new_value) && <div className="text-slate-600 dark:text-slate-400">{al.old_value && <span className="line-through mr-1.5">{al.old_value}</span>}<span className="font-semibold text-teal-700 dark:text-teal-400">{al.new_value}</span></div>}
                      {al.note && <p className="text-[11px] text-slate-400">{al.note}</p>}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>

          {/* Employee Resolution Confirmation & Reopen Panel */}
          {!isStaff && ticket.status === 'Resolved' && (
            <div className="nx-card border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Support marked this ticket as Resolved
                  </h3>
                  <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80 mt-0.5">
                    Please confirm if your issue is completely fixed, or reopen it to notify the agent immediately.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-200 mr-1">Optional rating:</span>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setCsat(n)} aria-label={`Rate ${n}`} className="p-0.5">
                    <Star className={`w-4 h-4 ${n <= csat ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
                  </button>
                ))}
              </div>
              {!reopenMode ? (
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={confirmResolution} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white transition">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Resolution & Close
                  </button>
                  <button type="button" onClick={() => setReopenMode(true)} className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-obsidian-900 px-4 py-2 text-xs font-bold text-amber-800 dark:text-amber-300">
                    <RotateCcw className="w-3.5 h-3.5" /> Still Not Fixed — Reopen
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <textarea rows={2} value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} placeholder="Briefly describe what is still happening…" className="nx-input text-xs" />
                  <div className="flex gap-2">
                    <button type="button" onClick={reopenTicket} className="rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-bold text-white">Reopen Ticket</button>
                    <button type="button" onClick={() => setReopenMode(false)} className="nx-btn-ghost py-1.5 text-xs">Cancel</button>
                  </div>
                </div>
              )}
            </div>
          )}

          {!isStaff && ticket.status === 'Closed' && (
            <div className="nx-card p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-bold">{t('detail.csat')}</div>
                {ticket.employee_confirmed_at && <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">Confirmed closed</span>}
              </div>
              {ticket.csat_rating ? <div className="text-xs font-semibold text-teal-600">{t('detail.csatDone')} ({ticket.csat_rating}/5)</div> : (
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" onClick={() => setCsat(n)} aria-label={`Rate ${n}`} className="p-1"><Star className={`w-5 h-5 ${n <= csat ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} /></button>
                  ))}
                  <button type="button" disabled={!csat} onClick={submitCsat} className="nx-btn-primary py-1.5 px-3 text-xs ml-auto">{t('detail.submitCsat')}</button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Center Pane (Staff): Thread Memory & Context-Aware AI Resolution Engine */}
        {isStaff && (
          <div className="xl:col-span-4 nx-card p-5 space-y-3.5">
            <div>
              <h2 className="text-sm font-semibold flex items-center gap-1.5 text-slate-900 dark:text-white"><Sparkles className="w-4 h-4 text-slate-500" />{t('detail.aiTitle')}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t('detail.aiSub')}</p>
            </div>
            <button type="button" disabled={aiLoading} onClick={runAi} className="nx-btn-ai w-full py-2.5 text-xs">
              <Sparkles className="w-3.5 h-3.5" />{aiLoading ? t('common.loading') : t('detail.aiBtn')}
            </button>

            {aiResult && (
              <div className="space-y-2.5 text-xs pt-2 border-t border-violet-200 dark:border-violet-800/70 animate-fade">
                <div className="flex items-center justify-between gap-2">
                  <EngineBadge engine={aiResult.engine} latencyMs={aiResult.latency_ms} />
                  <span className="text-[11px] font-semibold">{t('detail.confirmed')} <strong className="uppercase">{aiResult.employee_confirmed_resolution}</strong></span>
                </div>

                <div className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/30 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-rose-800 dark:text-rose-200"><Ban className="w-3.5 h-3.5" />{t('detail.attempted')}</div>
                  {aiResult.agent_steps_attempted?.length ? <ul className="list-disc pl-4 space-y-0.5 text-rose-900 dark:text-rose-100">{aiResult.agent_steps_attempted.map((s, i) => <li key={i}>{s}</li>)}</ul> : <p className="text-slate-500">{t('detail.noneYet')}</p>}
                </div>

                <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-200"><Clock className="w-3.5 h-3.5" />{t('detail.pending')}</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-amber-950 dark:text-amber-100">{(aiResult.remaining_unresolved || []).map((s, i) => <li key={i}>{s}</li>)}</ul>
                </div>

                <div className="rounded-xl bg-violet-100/70 dark:bg-violet-950/50 border border-violet-200 dark:border-violet-800 p-3">
                  <div className="font-bold text-violet-950 dark:text-violet-200 mb-0.5">{t('detail.nextAction')}</div>
                  <p>{aiResult.next_best_action}</p>
                </div>

                <div className="nx-subtle p-3 space-y-2">
                  <p className="whitespace-pre-wrap leading-relaxed">{aiResult.suggested_reply}</p>
                  <p className="text-[10px] text-slate-400">{aiResult.engine_note}</p>
                  <button type="button" onClick={() => { setComposerMode('public'); setReplyText(aiResult.suggested_reply); setIsAiDraft(true); toast.push('Draft inserted — review before sending.', 'info'); }} className="nx-btn-primary w-full py-2 text-xs">{t('detail.insertDraft')}</button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Right Pane: Routing Controls + Similar + KB */}
        <div className={`${isStaff ? 'xl:col-span-3' : 'xl:col-span-4'} space-y-4`}>
          <div className="nx-card p-4 space-y-2.5 text-xs">
            <h3 className="text-sm font-bold">{isStaff ? t('detail.controls') : t('detail.assignedTo')}</h3>
            {isStaff ? (
              <>
                <select aria-label="Status" className="nx-input py-2 text-xs" value={ticket.status} onChange={(e) => patchTicket({ status: e.target.value })}>{LIFECYCLE.map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}</select>
                <select aria-label="Priority" className="nx-input py-2 text-xs" value={ticket.priority} onChange={(e) => patchTicket({ priority: e.target.value })}>{PRIORITIES.map((p) => <option key={p} value={p}>{t(`priority.${p}`)}</option>)}</select>
                <select aria-label="Category" className="nx-input py-2 text-xs" value={ticket.category} onChange={(e) => patchTicket({ category: e.target.value })}>{categories.map((c) => <option key={c} value={c}>{t(`categories.${c}`) !== `categories.${c}` ? t(`categories.${c}`) : c}</option>)}</select>
                <select aria-label="Team" className="nx-input py-2 text-xs" value={ticket.assigned_team_id} onChange={(e) => patchTicket({ assigned_team_id: Number(e.target.value) })}>{teams.map((tm) => <option key={tm.id} value={tm.id}>{locale === 'hi' ? tm.name_hi : tm.name}</option>)}</select>
                <select aria-label="Owner" className="nx-input py-2 text-xs" value={ticket.assigned_owner_id || ''} onChange={(e) => patchTicket({ assigned_owner_id: e.target.value ? Number(e.target.value) : null })}><option value="">{t('detail.unassigned')}</option>{agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
                {Number(ticket.assigned_owner_id) !== Number(user?.id) && (
                  <button type="button" onClick={() => patchTicket({ assigned_owner_id: user.id })} className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/40 py-2 font-semibold text-teal-800 dark:text-teal-300 hover:bg-teal-100/70 transition"><UserCheck className="w-3.5 h-3.5" /> Assign to me</button>
                )}
                {!ticket.escalated && !escalateOpen && (
                  <button type="button" onClick={() => setEscalateOpen(true)} className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 py-2 font-semibold text-rose-800 dark:text-rose-200"><AlertTriangle className="w-3.5 h-3.5" />{t('detail.escalate')}</button>
                )}
                {!ticket.escalated && escalateOpen && (
                  <div className="space-y-1.5 pt-1 border-t border-slate-200 dark:border-slate-700">
                    <textarea rows={2} value={escalateReason} onChange={(e) => setEscalateReason(e.target.value)} placeholder="Escalation reason…" className="nx-input text-xs py-1.5" />
                    <div className="flex gap-1.5">
                      <button type="button" onClick={async () => { await patchTicket({ escalated: true, escalation_reason: escalateReason.trim() || `Manual escalation by ${user?.name}` }); setEscalateOpen(false); setEscalateReason(''); }} className="flex-1 rounded-lg bg-rose-600 py-1.5 font-semibold text-white">Confirm</button>
                      <button type="button" onClick={() => setEscalateOpen(false)} className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5">Cancel</button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <dl className="space-y-1.5">
                <div className="flex justify-between"><dt className="text-slate-500">{t('detail.team')}</dt><dd className="font-semibold">{locale === 'hi' ? ticket.team_name_hi : ticket.team_name}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">{t('detail.owner')}</dt><dd className="font-semibold">{ticket.owner_name || t('detail.unassigned')}</dd></div>
              </dl>
            )}
          </div>

          {similar_tickets?.length > 0 && (
            <div className="nx-card p-4 space-y-2">
              <div className="text-xs font-bold">{t('detail.similar')}</div>
              {similar_tickets.map((s) => (
                <button key={s.id} type="button" onClick={() => onOpenTicket(s.id)} className="block w-full nx-subtle p-2.5 text-left hover:border-teal-400">
                  <div className="flex justify-between text-[10px]"><span className="font-mono font-bold text-teal-600">{s.ticket_code} · {s.similarity_pct}%</span><StatusBadge status={s.status} /></div>
                  <div className="text-xs font-medium mt-0.5 truncate">{s.subject}</div>
                </button>
              ))}
            </div>
          )}

          {kb_suggestions?.length > 0 && (
            <div className="nx-card p-4 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold"><BookOpen className="w-3.5 h-3.5 text-teal-600" />{t('detail.kb')}</div>
              {kb_suggestions.map((k) => (
                <button key={k.id} type="button" onClick={() => onNavigate(`kb/${k.id}`)} className="block w-full nx-subtle px-3 py-2 text-left text-xs font-medium hover:border-teal-400">
                  <span className="font-mono text-[10px] text-teal-600 mr-1.5">{k.article_code}</span>{locale === 'hi' ? k.title_hi : k.title}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
