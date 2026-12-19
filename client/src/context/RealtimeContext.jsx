import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { getToken } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';
import { useToast } from './ToastContext.jsx';

const RealtimeContext = createContext({ connected: false, lastEvent: null, subscribe: () => () => {} });

export function RealtimeProvider({ children }) {
  const { user, refreshMe } = useAuth();
  const toast = useToast();
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState(null);
  const listenersRef = useRef(new Set());

  useEffect(() => {
    const token = getToken();
    if (!user || !token) {
      setConnected(false);
      return undefined;
    }

    const url = `/api/events?token=${encodeURIComponent(token)}`;
    const es = new EventSource(url);

    const dispatch = (type) => (evt) => {
      let data = {};
      try { data = JSON.parse(evt.data || '{}'); } catch { /* ignore */ }
      const payload = { type, data, ts: Date.now() };
      setLastEvent(payload);
      listenersRef.current.forEach((fn) => {
        try { fn(payload); } catch { /* ignore */ }
      });

      if (type === 'notification' && data?.title) {
        const kind = data.type === 'safety_escalation' || data.type === 'sla_breach' ? 'error' : 'info';
        toast.push(data.title, kind);
      }

      if (type === 'notification' || type === 'ticket_created' || type === 'ticket_updated' || type === 'tickets_bulk_updated' || type === 'permissions_updated') {
        refreshMe();
      }
    };

    es.addEventListener('connected', () => setConnected(true));
    es.addEventListener('notification', dispatch('notification'));
    es.addEventListener('ticket_created', dispatch('ticket_created'));
    es.addEventListener('ticket_updated', dispatch('ticket_updated'));
    es.addEventListener('message_created', dispatch('message_created'));
    es.addEventListener('tickets_bulk_updated', dispatch('tickets_bulk_updated'));
    es.addEventListener('kb_updated', dispatch('kb_updated'));
    es.addEventListener('permissions_updated', dispatch('permissions_updated'));
    es.onerror = () => setConnected(false);

    return () => {
      es.close();
      setConnected(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, refreshMe]);

  const subscribe = (fn) => {
    listenersRef.current.add(fn);
    return () => listenersRef.current.delete(fn);
  };

  return (
    <RealtimeContext.Provider value={{ connected, lastEvent, subscribe }}>
      {children}
    </RealtimeContext.Provider>
  );
}

export const useRealtime = () => useContext(RealtimeContext);
