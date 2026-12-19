import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/error.js';
import { logSystemAudit } from '../services/audit.js';
import { emitPortalEvent } from '../services/events.js';

const router = Router();
router.use(authenticate);

const articleSchema = z.object({
  title: z.string().trim().min(4).max(200),
  title_hi: z.string().trim().max(220).optional(),
  category: z.string().trim().min(2).max(48),
  tags: z.string().max(255).default(''),
  summary: z.string().trim().min(8).max(320),
  summary_hi: z.string().max(340).optional(),
  content_md: z.string().trim().min(15),
  content_md_hi: z.string().optional(),
});

router.get('/', asyncHandler(async (req, res) => {
  const { search = '', category = '' } = req.query;
  const where = [];
  const params = [];
  if (category && category !== 'all') { where.push('category = ?'); params.push(category); }
  const q = String(search || '').trim();
  if (q) {
    const like = `%${q}%`;
    where.push('(title LIKE ? OR title_hi LIKE ? OR summary LIKE ? OR summary_hi LIKE ? OR tags LIKE ? OR content_md LIKE ?)');
    params.push(like, like, like, like, like, like);
  }
  const [rows] = await pool.query(
    `SELECT id, article_code, title, title_hi, category, tags, summary, summary_hi,
            view_count, helpful_count, not_helpful_count, updated_at
       FROM kb_articles ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY updated_at DESC, id ASC`,
    params
  );
  res.json({ articles: rows });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT a.*, u.name AS updated_by_name FROM kb_articles a LEFT JOIN users u ON u.id = a.updated_by WHERE a.id = ? LIMIT 1`,
    [req.params.id]
  );
  if (!rows.length) throw new AppError(404, 'Article not found.', 'KB_NOT_FOUND');
  await pool.query('UPDATE kb_articles SET view_count = view_count + 1 WHERE id = ?', [rows[0].id]);
  const [[vote]] = await pool.query('SELECT is_helpful FROM kb_votes WHERE article_id = ? AND user_id = ? LIMIT 1', [rows[0].id, req.user.id]);
  const [related] = await pool.query('SELECT id, article_code, title, title_hi, category FROM kb_articles WHERE category = ? AND id <> ? LIMIT 3', [rows[0].category, rows[0].id]);
  res.json({ article: { ...rows[0], view_count: Number(rows[0].view_count) + 1 }, user_vote: vote ? Boolean(vote.is_helpful) : null, related });
}));

router.post('/:id/vote', asyncHandler(async (req, res) => {
  const isHelpful = req.body?.is_helpful === true;
  const id = Number(req.params.id);
  const [exists] = await pool.query('SELECT id FROM kb_articles WHERE id = ? LIMIT 1', [id]);
  if (!exists.length) throw new AppError(404, 'Article not found.', 'KB_NOT_FOUND');
  await pool.query(
    'INSERT INTO kb_votes (article_id, user_id, is_helpful) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE is_helpful = VALUES(is_helpful)',
    [id, req.user.id, isHelpful ? 1 : 0]
  );
  const [[agg]] = await pool.query(
    'SELECT COUNT(CASE WHEN is_helpful = 1 THEN 1 END) AS helpful, COUNT(CASE WHEN is_helpful = 0 THEN 1 END) AS not_helpful FROM kb_votes WHERE article_id = ?',
    [id]
  );
  await pool.query('UPDATE kb_articles SET helpful_count = ?, not_helpful_count = ? WHERE id = ?', [agg.helpful, agg.not_helpful, id]);
  res.json({ ok: true, helpful_count: Number(agg.helpful), not_helpful_count: Number(agg.not_helpful), user_vote: isHelpful });
}));

router.post('/', requirePermission('kb.manage'), asyncHandler(async (req, res) => {
  const parsed = articleSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, 'Please fill all required article fields.', 'VALIDATION_ERROR');
  const d = parsed.data;
  const [[maxRow]] = await pool.query("SELECT COALESCE(MAX(CAST(SUBSTRING(article_code, 4) AS UNSIGNED)), 100) AS maxNum FROM kb_articles WHERE article_code LIKE 'KB-%'");
  const code = `KB-${Number(maxRow?.maxNum || 100) + 1}`;
  const [ins] = await pool.query(
    `INSERT INTO kb_articles (article_code, title, title_hi, category, tags, summary, summary_hi, content_md, content_md_hi, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [code, d.title, d.title_hi || d.title, d.category, d.tags, d.summary, d.summary_hi || d.summary, d.content_md, d.content_md_hi || d.content_md, req.user.id]
  );
  const [[created]] = await pool.query('SELECT * FROM kb_articles WHERE id = ?', [ins.insertId]);
  await logSystemAudit(pool, {
    actorId: req.user.id, scope: 'kb', entityType: 'kb_article', entityId: code,
    action: 'kb_created', summary: `Published ${code}: ${d.title}`, newValue: d.category,
  });
  emitPortalEvent('kb_updated', { action: 'created', article_id: created.id });
  res.status(201).json({ article: created });
}));

router.put('/:id', requirePermission('kb.manage'), asyncHandler(async (req, res) => {
  const parsed = articleSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, 'Please fill all required article fields.', 'VALIDATION_ERROR');
  const d = parsed.data;
  const [[prev]] = await pool.query('SELECT * FROM kb_articles WHERE id = ?', [req.params.id]);
  if (!prev) throw new AppError(404, 'Article not found.', 'KB_NOT_FOUND');
  await pool.query(
    `UPDATE kb_articles SET title=?, title_hi=?, category=?, tags=?, summary=?, summary_hi=?, content_md=?, content_md_hi=?, updated_by=? WHERE id=?`,
    [d.title, d.title_hi || d.title, d.category, d.tags, d.summary, d.summary_hi || d.summary, d.content_md, d.content_md_hi || d.content_md, req.user.id, req.params.id]
  );
  const [[updated]] = await pool.query('SELECT * FROM kb_articles WHERE id = ?', [req.params.id]);
  await logSystemAudit(pool, {
    actorId: req.user.id, scope: 'kb', entityType: 'kb_article', entityId: prev.article_code,
    action: 'kb_updated', summary: `Updated ${prev.article_code}: ${d.title}`, oldValue: prev.title, newValue: d.title,
  });
  emitPortalEvent('kb_updated', { action: 'updated', article_id: updated.id });
  res.json({ article: updated });
}));

router.delete('/:id', requirePermission('kb.manage'), asyncHandler(async (req, res) => {
  const [[prev]] = await pool.query('SELECT id, article_code, title FROM kb_articles WHERE id = ?', [req.params.id]);
  if (!prev) throw new AppError(404, 'Article not found.', 'KB_NOT_FOUND');
  await pool.query('DELETE FROM kb_articles WHERE id = ?', [req.params.id]);
  await logSystemAudit(pool, {
    actorId: req.user.id, scope: 'kb', entityType: 'kb_article', entityId: prev.article_code,
    action: 'kb_deleted', summary: `Deleted ${prev.article_code}: ${prev.title}`, oldValue: prev.title,
  });
  emitPortalEvent('kb_updated', { action: 'deleted', article_id: prev.id });
  res.json({ ok: true });
}));

export default router;
