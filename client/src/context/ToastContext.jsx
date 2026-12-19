import { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const push = useCallback((message, type = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((p) => [...p.slice(-3), { id, message, type }]);
    setTimeout(() => setToasts((p) => p.filter((x) => x.id !== id)), 3800);
  }, []);

  return (
    <ToastContext.Provider value={{ push }}>
      {children}
      <div className="fixed top-4 right-4 z-[90] flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((t) => {
          const Icon = t.type === 'success' ? CheckCircle2 : t.type === 'error' ? AlertCircle : Info;
          const cls = t.type === 'success'
            ? 'border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/90 text-teal-900 dark:text-teal-100'
            : t.type === 'error'
              ? 'border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/90 text-rose-900 dark:text-rose-100'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-obsidian-800 text-slate-800 dark:text-slate-100';
          return (
            <div key={t.id} className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 shadow-xl text-sm animate-fade ${cls}`}>
              <Icon className="w-4 h-4 mt-0.5 shrink-0" />
              <span className="flex-1 font-medium">{t.message}</span>
              <button onClick={() => setToasts((p) => p.filter((x) => x.id !== t.id))} aria-label="Dismiss" className="opacity-60 hover:opacity-100"><X className="w-4 h-4" /></button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
