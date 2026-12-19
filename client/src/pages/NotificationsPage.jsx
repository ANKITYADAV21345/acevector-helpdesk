import { useCallback, useEffect, useState } from 'react';
import { Bell, ShieldAlert, AlertTriangle, CheckCheck, MessageSquare, UserCheck } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { useI18n } from '../i18n/index.jsx';
import { EmptyState } from '../components/EmptyState.jsx';

export function NotificationsPage({ onOpenTicket }) {
  const { refreshMe } = useAuth();
  const { subscribe } = useRealtime();
  const { locale, t } = useI18n();
  const [items, setItems] = useState([]);

  const load = useCallback(() => { apiRequest('/notifications').then((d) => setItems(d.notifications || [])).catch(() => {}); }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => subscribe((evt) => { if (evt.type === 'notification') load(); }), [subscribe, load]);

  const open = async (n) => {
    if (!n.is_read) { await apiRequest(`/notifications/${n.id}/read`, { method: 'PATCH' }); await refreshMe(); load(); }
    if (n.ticket_id) onOpenTicket(n.ticket_id);
  };

  const iconFor = (type) => type === 'safety_escalation' ? ShieldAlert : type.startsWith('sla') ? AlertTriangle : type === 'reply' ? MessageSquare : type === 'assignment' ? UserCheck : Bell;

  return (
    <div className="max-w-3xl mx-auto space-y-5 animate-fade">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="font-display text-2xl font-extrabold">{t('notifications.title')}</h1><p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{t('notifications.sub')}</p></div>
        {items.some((i) => !i.is_read) && <button type="button" onClick={async () => { await apiRequest('/notifications/read-all', { method: 'POST' }); await refreshMe(); load(); }} className="nx-btn-ghost py-2 text-xs"><CheckCheck className="w-4 h-4" />{t('notifications.markAll')}</button>}
      </div>

      {items.length === 0 ? <EmptyState title={t('notifications.empty')} description={t('notifications.sub')} /> : (
        <div className="space-y-2.5">
          {items.map((n) => {
            const Icon = iconFor(n.type);
            const crit = n.type === 'safety_escalation' || n.type === 'sla_breach';
            return (
              <button key={n.id} type="button" onClick={() => open(n)} className={`nx-card w-full p-4 text-left flex items-start gap-3 transition hover:border-teal-400 ${!n.is_read ? (crit ? 'border-rose-300 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/30' : 'border-teal-200 dark:border-teal-800 bg-teal-50/30 dark:bg-teal-950/20') : ''}`}>
                <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${crit ? 'bg-rose-600 text-white' : 'bg-slate-100 dark:bg-obsidian-800 text-slate-600 dark:text-slate-300'}`}><Icon className="w-4 h-4" /></div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2"><span className="text-sm font-bold">{locale === 'hi' ? n.title_hi : n.title}</span>{!n.is_read && <span className="h-2 w-2 rounded-full bg-teal-500 shrink-0" />}</div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{locale === 'hi' ? n.body_hi : n.body}</p>
                  <div className="text-[10px] text-slate-400">{new Date(n.created_at).toLocaleString()}</div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
