import { useEffect, useState } from 'react';
import { Search, ArrowRight, X, Ticket, BookOpen } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useI18n } from '../i18n/index.jsx';
import { PriorityBadge, StatusBadge } from './Badges.jsx';

export function CommandPalette({ open, onClose, navItems, onNavigate }) {
  const { locale, t } = useI18n();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState({ tickets: [], articles: [] });

  useEffect(() => {
    if (!open) { setQuery(''); setResults({ tickets: [], articles: [] }); return; }
  }, [open]);

  useEffect(() => {
    if (!open || query.trim().length < 2) { setResults({ tickets: [], articles: [] }); return; }
    const timer = setTimeout(() => {
      apiRequest(`/search?q=${encodeURIComponent(query.trim())}`)
        .then((d) => setResults(d))
        .catch(() => {});
    }, 180);
    return () => clearTimeout(timer);
  }, [open, query]);

  if (!open) return null;
  const q = query.trim().toLowerCase();
  const pages = q ? navItems.filter((n) => n.label.toLowerCase().includes(q) || n.id.includes(q)) : navItems;

  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center bg-slate-950/60 backdrop-blur-sm pt-16 px-4" onClick={onClose}>
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-obsidian-900 shadow-2xl overflow-hidden animate-fade" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800 px-4 py-3">
          <Search className="w-4 h-4 text-teal-600" />
          <input id="global-cmd-search" name="global_search" autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('nav.searchPlaceholder')} className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none" />
          <button type="button" onClick={onClose} aria-label={t('common.close')} className="text-slate-400 hover:text-slate-700 dark:hover:text-white"><X className="w-4 h-4" /></button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto p-2 space-y-3">
          {results.tickets.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Tickets</div>
              {results.tickets.map((tk) => (
                <button key={tk.id} type="button" onClick={() => { onNavigate(`tickets/${tk.id}`); onClose(); }} className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-obsidian-800 transition">
                  <span className="flex items-center gap-2 min-w-0">
                    <Ticket className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span className="font-mono font-bold text-teal-700 dark:text-teal-400 shrink-0">{tk.ticket_code}</span>
                    <span className="truncate font-medium text-slate-900 dark:text-slate-100">{tk.subject}</span>
                  </span>
                  <span className="flex items-center gap-1 shrink-0"><PriorityBadge priority={tk.priority} /><StatusBadge status={tk.status} /></span>
                </button>
              ))}
            </div>
          )}

          {results.articles.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Knowledge Base</div>
              {results.articles.map((art) => (
                <button key={art.id} type="button" onClick={() => { onNavigate(`kb/${art.id}`); onClose(); }} className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-obsidian-800 transition">
                  <span className="flex items-center gap-2 min-w-0">
                    <BookOpen className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                    <span className="font-mono text-violet-700 dark:text-violet-400 shrink-0">{art.article_code}</span>
                    <span className="truncate font-medium text-slate-900 dark:text-slate-100">{locale === 'hi' ? art.title_hi : art.title}</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          )}

          {pages.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Pages</div>
              {pages.map((item) => {
                const Icon = item.icon;
                return (
                  <button key={item.id} type="button" onClick={() => { onNavigate(item.id); onClose(); }} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-obsidian-800 transition">
                    <span className="flex items-center gap-2.5 font-medium"><Icon className="w-4 h-4 text-teal-600" />{item.label}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                );
              })}
            </div>
          )}

          {!pages.length && !results.tickets.length && !results.articles.length && (
            <div className="py-8 text-center text-xs text-slate-500">{t('common.noSearchTitle')}</div>
          )}
        </div>
      </div>
    </div>
  );
}
