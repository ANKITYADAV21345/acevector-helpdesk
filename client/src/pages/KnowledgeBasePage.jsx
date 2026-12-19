import { useCallback, useEffect, useState } from 'react';
import { Search, Plus, ArrowLeft, ThumbsUp, ThumbsDown, BookOpen, Edit3, X } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useI18n } from '../i18n/index.jsx';
import { CategoryBadge } from '../components/Badges.jsx';
import { EmptyState } from '../components/EmptyState.jsx';

const CATEGORIES = ['IT', 'HR', 'Payroll', 'Facilities', 'Finance', 'General'];

export function KnowledgeBasePage({ articleId = null, onNavigate }) {
  const { user } = useAuth();
  const { locale, t } = useI18n();
  const toast = useToast();
  const isAdmin = user?.role === 'ADMIN';
  const [articles, setArticles] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [detail, setDetail] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ title: '', title_hi: '', category: 'HR', tags: '', summary: '', summary_hi: '', content_md: '', content_md_hi: '' });

  const loadList = useCallback(async () => {
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (category !== 'all') qs.set('category', category);
    const d = await apiRequest(`/kb?${qs}`);
    setArticles(d.articles || []);
  }, [search, category]);

  useEffect(() => {
    if (!articleId) { const id = setTimeout(loadList, 120); return () => clearTimeout(id); }
    apiRequest(`/kb/${articleId}`).then(setDetail).catch((e) => toast.push(e.message, 'error'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [articleId, loadList]);

  const vote = async (isHelpful) => {
    const r = await apiRequest(`/kb/${detail.article.id}/vote`, { method: 'POST', body: { is_helpful: isHelpful } });
    setDetail((p) => ({ ...p, user_vote: r.user_vote, article: { ...p.article, helpful_count: r.helpful_count, not_helpful_count: r.not_helpful_count } }));
  };

  const save = async (e) => {
    e.preventDefault();
    try {
      if (editingId) { const r = await apiRequest(`/kb/${editingId}`, { method: 'PUT', body: form }); if (detail) setDetail((p) => ({ ...p, article: r.article })); }
      else await apiRequest('/kb', { method: 'POST', body: form });
      setModalOpen(false);
      toast.push('Guide saved.', 'success');
      if (!articleId) loadList();
    } catch (err) { toast.push(err.message, 'error'); }
  };

  if (articleId) {
    if (!detail?.article) return <div className="nx-card p-10 text-center text-sm text-slate-500">{t('common.loading')}</div>;
    const art = detail.article;
    return (
      <div className="max-w-4xl mx-auto space-y-5 animate-fade">
        <div className="flex justify-between">
          <button type="button" onClick={() => onNavigate('kb')} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"><ArrowLeft className="w-3.5 h-3.5" />{t('common.back')}</button>
          {isAdmin && <button type="button" onClick={() => { setEditingId(art.id); setForm({ title: art.title, title_hi: art.title_hi, category: art.category, tags: art.tags, summary: art.summary, summary_hi: art.summary_hi, content_md: art.content_md, content_md_hi: art.content_md_hi }); setModalOpen(true); }} className="nx-btn-ghost py-1.5 text-xs"><Edit3 className="w-3.5 h-3.5" />{t('kb.editBtn')}</button>}
        </div>
        <article className="nx-card p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2 text-xs text-slate-500"><CategoryBadge category={art.category} /><span className="font-mono font-bold text-teal-600">{art.article_code}</span><span>· {art.view_count} {t('kb.views')}</span></div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">{locale === 'hi' ? art.title_hi : art.title}</h1>
          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-200">{locale === 'hi' ? art.content_md_hi : art.content_md}</div>
          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 flex items-center justify-between">
            <span className="text-sm font-semibold">{t('kb.askHelpful')}</span>
            <div className="flex gap-2">
              <button type="button" onClick={() => vote(true)} className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold ${detail.user_vote === true ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/60 text-teal-700' : 'border-slate-200 dark:border-slate-700'}`}><ThumbsUp className="w-3.5 h-3.5" />{t('kb.yes')} ({art.helpful_count})</button>
              <button type="button" onClick={() => vote(false)} className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold ${detail.user_vote === false ? 'border-rose-400 bg-rose-50 dark:bg-rose-950/60 text-rose-700' : 'border-slate-200 dark:border-slate-700'}`}><ThumbsDown className="w-3.5 h-3.5" />{t('kb.no')} ({art.not_helpful_count})</button>
            </div>
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fade">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="font-display text-2xl font-extrabold flex items-center gap-2"><BookOpen className="w-6 h-6 text-teal-600" />{t('kb.title')}</h1><p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{t('kb.sub')}</p></div>
        {isAdmin && <button type="button" onClick={() => { setEditingId(null); setForm({ title: '', title_hi: '', category: 'HR', tags: '', summary: '', summary_hi: '', content_md: '', content_md_hi: '' }); setModalOpen(true); }} className="nx-btn-primary py-2 text-xs"><Plus className="w-4 h-4" />{t('kb.newBtn')}</button>}
      </div>

      <div className="nx-card p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1"><Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" /><input aria-label={t('kb.searchPh')} value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('kb.searchPh')} className="nx-input pl-9 py-2" /></div>
        <div className="flex flex-wrap gap-1.5">
          {['all', ...CATEGORIES].map((c) => <button key={c} type="button" onClick={() => setCategory(c)} className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition ${category === c ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'}`}>{c === 'all' ? t('common.all') : c}</button>)}
        </div>
      </div>

      {articles.length === 0 ? <EmptyState isFiltered={Boolean(search.trim() || category !== 'all')} onClear={() => { setSearch(''); setCategory('all'); }} /> : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {articles.map((a) => (
            <button key={a.id} type="button" onClick={() => onNavigate(`kb/${a.id}`)} className="nx-card-interactive p-5 text-left flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="flex justify-between"><CategoryBadge category={a.category} /><span className="font-mono text-[10px] text-slate-400">{a.article_code}</span></div>
                <h3 className="text-sm font-bold">{locale === 'hi' ? a.title_hi : a.title}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-3">{locale === 'hi' ? a.summary_hi : a.summary}</p>
              </div>
              <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">{a.view_count} {t('kb.views')} · {a.helpful_count} {t('kb.helpful')}</div>
            </button>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-4" onClick={() => setModalOpen(false)}>
          <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-700 p-6 space-y-3 shadow-2xl">
            <div className="flex justify-between"><h2 className="text-base font-bold">{editingId ? t('kb.editBtn') : t('kb.newBtn')}</h2><button type="button" onClick={() => setModalOpen(false)}><X className="w-5 h-5 text-slate-400" /></button></div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <input placeholder="Title (EN)" className="nx-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
              <input placeholder="Title (HI)" className="nx-input" value={form.title_hi} onChange={(e) => setForm({ ...form, title_hi: e.target.value })} />
              <select className="nx-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
              <input placeholder="Tags (comma-separated)" className="nx-input" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} />
            </div>
            <textarea rows={2} placeholder="Summary (EN)" className="nx-input" value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} required />
            <textarea rows={2} placeholder="Summary (HI)" className="nx-input" value={form.summary_hi} onChange={(e) => setForm({ ...form, summary_hi: e.target.value })} />
            <textarea rows={4} placeholder="Content Markdown (EN)" className="nx-input font-mono text-xs" value={form.content_md} onChange={(e) => setForm({ ...form, content_md: e.target.value })} required />
            <textarea rows={4} placeholder="Content Markdown (HI)" className="nx-input font-mono text-xs" value={form.content_md_hi} onChange={(e) => setForm({ ...form, content_md_hi: e.target.value })} />
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setModalOpen(false)} className="nx-btn-ghost">{t('common.cancel')}</button><button type="submit" className="nx-btn-primary">{t('common.save')}</button></div>
          </form>
        </div>
      )}
    </div>
  );
}
