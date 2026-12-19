import { useState } from 'react';
import { MessageSquareText, Send, BookOpen, ArrowRight, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useI18n } from '../i18n/index.jsx';
import { EngineBadge } from '../components/Badges.jsx';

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

  return (
    <div className="max-w-4xl mx-auto space-y-5 animate-fade">
      <div>
        <h1 className="font-display text-2xl font-extrabold flex items-center gap-2"><MessageSquareText className="w-6 h-6 text-teal-600" />{t('assistant.title')}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{t('assistant.sub')}</p>
      </div>

      <div className="nx-card flex flex-col min-h-[480px] overflow-hidden">
        <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[540px]">
          {turns.length === 0 ? (
            <div className="py-12 text-center flex flex-wrap justify-center gap-2">
              {['How many leaves do I have left?', 'मेरी कितनी छुट्टी बची है?', 'Relocation allowance cap', 'VPN keeps dropping'].map((s) => (
                <button key={s} type="button" onClick={() => ask(s)} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-obsidian-800 px-3.5 py-2 text-xs font-medium hover:border-teal-400 transition">{s}</button>
              ))}
            </div>
          ) : turns.map((turn, idx) => (
            <div key={idx} className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {turn.role === 'user' ? (
                <div className="max-w-[82%] rounded-2xl rounded-br-md bg-obsidian-900 dark:bg-teal-600 px-4 py-3 text-sm text-white">{turn.text}</div>
              ) : turn.error ? (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">{turn.error}</div>
              ) : (
                <div className="max-w-[88%] rounded-2xl rounded-bl-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-obsidian-800 p-4 space-y-3">
                  <EngineBadge engine={turn.data.engine} latencyMs={turn.data.latency_ms} />
                  {turn.data.safety?.flagged && <div className="flex items-center gap-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-3 py-1.5 text-xs font-bold text-rose-800 dark:text-rose-200"><ShieldAlert className="w-4 h-4" />{turn.data.safety.summary}</div>}
                  <p className="text-sm whitespace-pre-wrap leading-relaxed">{turn.data.answer}</p>
                  {turn.data.structured_card?.type === 'leave_balance' && (
                    <div className="grid grid-cols-3 gap-2">
                      {[['earned', 'text-teal-600'], ['casual', 'text-violet-600'], ['sick', 'text-sky-600']].map(([k, cls]) => (
                        <div key={k} className="rounded-xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-700 p-2.5 text-center">
                          <div className="text-[11px] text-slate-500">{t(`assistant.${k}`)}</div>
                          <div className={`text-lg font-extrabold ${cls}`}>{turn.data.structured_card[k].remaining}</div>
                          <div className="text-[10px] text-slate-400">/ {turn.data.structured_card[k].total}</div>
                        </div>
                      ))}
                    </div>
                  )}
                  {turn.data.citations?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {turn.data.citations.map((c) => (
                        <button key={c.id} type="button" onClick={() => onNavigate(`kb/${c.id}`)} className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-obsidian-900 border border-teal-200 dark:border-teal-800 px-2.5 py-1 text-xs font-medium text-teal-700 dark:text-teal-300">
                          <BookOpen className="w-3 h-3" />{c.article_code}: {c.title}
                        </button>
                      ))}
                    </div>
                  )}
                  {turn.data.suggest_ticket && (
                    <button type="button" onClick={() => onLaunchPrompt(turn.prompt)} className="inline-flex items-center gap-1 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700">
                      {t('assistant.makeTicket')}<ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
          {loading && <div className="text-xs font-semibold text-teal-600">{t('common.loading')}</div>}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); ask(q); }} className="border-t border-slate-200 dark:border-slate-800 p-3 flex gap-2 bg-white dark:bg-obsidian-900">
          <input id="asst-box" aria-label={t('assistant.placeholder')} className="nx-input flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('assistant.placeholder')} />
          <button type="submit" disabled={loading || !q.trim()} className="nx-btn-primary shrink-0"><Send className="w-4 h-4" />{t('assistant.send')}</button>
        </form>
      </div>
    </div>
  );
}
