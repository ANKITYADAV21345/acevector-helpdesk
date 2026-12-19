import { SearchX, Inbox } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';

export function EmptyState({ isFiltered = false, title, description, onClear, action }) {
  const { t } = useI18n();
  const Icon = isFiltered ? SearchX : Inbox;
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-obsidian-900/60 px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white dark:bg-obsidian-800 border border-slate-200 dark:border-slate-700 text-slate-500">
        <Icon className="w-6 h-6" />
      </div>
      <h3 className="text-base font-semibold text-slate-900 dark:text-white">{title || (isFiltered ? t('common.noSearchTitle') : t('common.noDataTitle'))}</h3>
      <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">{description || (isFiltered ? t('common.noSearchDesc') : t('common.noDataDesc'))}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {isFiltered && onClear && <button type="button" onClick={onClear} className="nx-btn-ghost">{t('common.clearFilters')}</button>}
        {action}
      </div>
    </div>
  );
}
