import { useState } from 'react';
import { MessageCircleQuestion, Send, BookOpen, ArrowRight, ShieldAlert, Calendar } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useI18n } from '../i18n/index.jsx';

export function AssistantPage({ onNavigate, onLaunchPrompt }) {
  const { locale, t } = useI18n();
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(false);
  const [turns, setTurns] = useState([]);

  const ask = async (text) => {
    const clean = text.trim();
    if (!clean || loading) return;
    setTurns((p) => [...p, { role: 'user', text: clean }]);
    setQ('');
    setLoading(true);
    try {
      const res = await apiRequest('/intake/assistant', { method: 'POST', body: { question: clean, locale } });
      setTurns((p) => [...p, { role: 'assistant', data: res, prompt: clean }]);
    } catch (err) {
      setTurns((p) => [...p, { role: 'assistant', error: err.message }]);
    } finally {
      setLoading(false);
    }
  };

  const quickQuestions = [
    'How many leaves do I have left?',
    'मेरी कितनी छुट्टी बची है?',
    'How do I claim travel expenses?',
    'My VPN keeps disconnecting',
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-5 animate-fade">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
          <MessageCircleQuestion className="w-6 h-6 text-slate-500" />
          {t('assistant.title')}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">{t('assistant.sub')}</p>
      </div>

      <div className="nx-card flex flex-col min-h-[480px] overflow-hidden">
        <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[540px]">
          {turns.length === 0 ? (
            <div className="py-10 text-center space-y-4">
              <div className="space-y-1">
                <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {locale === 'hi' ? 'लोकप्रिय सवाल — क्लिक करके पूछें' : 'Common questions — click any to start'}
                </div>
                <p className="text-xs text-slate-500">
                  {locale === 'hi' ? 'नीचे अपनी भाषा में कोई भी प्रश्न लिखें।' : 'Or type your own question below in English or Hindi.'}
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {quickQuestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => ask(s)}
                    className="nx-press rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-slate-400 transition"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : turns.map((turn, idx) => (
            <div key={idx} className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {turn.role === 'user' ? (
                <div className="max-w-[82%] rounded-2xl rounded-br-md bg-slate-900 dark:bg-white px-4 py-3 text-sm text-white dark:text-slate-900">
                  {turn.text}
                </div>
              ) : turn.error ? (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
                  {turn.error}
                </div>
              ) : (
                <div className="max-w-[88%] rounded-2xl rounded-bl-md border border-slate-200 dark:border-white/10 bg-slate-50/90 dark:bg-white/[0.04] p-4 space-y-3">
                  {turn.data.safety?.flagged && (
                    <div className="flex items-center gap-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-3 py-2 text-xs font-semibold text-red-800 dark:text-red-200">
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                      {turn.data.safety.summary}
                    </div>
                  )}
                  <p className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                    {turn.data.answer}
                  </p>
                  {turn.data.structured_card?.type === 'leave_balance' && (
                    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d131f] p-3 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" /> Your Leave Summary
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {['earned', 'casual', 'sick'].map((k) => (
                          <div key={k} className="rounded-lg bg-slate-50 dark:bg-white/[0.04] p-2.5 text-center">
                            <div className="text-[11px] text-slate-500">{t(`assistant.${k}`)}</div>
                            <div className="text-lg font-semibold text-slate-900 dark:text-white nx-tabular">{turn.data.structured_card[k].remaining}</div>
                            <div className="text-[10px] text-slate-400">of {turn.data.structured_card[k].total}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {turn.data.citations?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {turn.data.citations.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => onNavigate(`kb/${c.id}`)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-slate-400 transition"
                        >
                          <BookOpen className="w-3 h-3 text-slate-400" />{c.title}
                        </button>
                      ))}
                    </div>
                  )}
                  {turn.data.suggest_ticket && (
                    <button
                      type="button"
                      onClick={() => onLaunchPrompt(turn.prompt)}
                      className="nx-btn-primary py-1.5 text-xs"
                    >
                      {t('assistant.makeTicket')}<ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
          {loading && <div className="text-xs font-medium text-slate-500">{t('common.loading')}</div>}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); ask(q); }} className="border-t border-slate-200 dark:border-white/[0.08] p-3 flex gap-2 bg-white/80 dark:bg-[#0d131f]">
          <input
            id="asst-box"
            aria-label={t('assistant.placeholder')}
            className="nx-input flex-1"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('assistant.placeholder')}
          />
          <button type="submit" disabled={loading || !q.trim()} className="nx-btn-primary shrink-0">
            <Send className="w-4 h-4" />{t('assistant.send')}
          </button>
        </form>
      </div>
    </div>
  );
}
