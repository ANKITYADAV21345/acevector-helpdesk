import { Router } from 'express';
import { pool } from '../db/pool.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';

const router = Router();
router.use(authenticate);

// Live global search across tickets AND KB articles for Ctrl+K Command Palette!
router.get('/', asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json({ tickets: [], articles: [] });

  const like = `%${q}%`;
  const scopeSql = req.user.role === 'EMPLOYEE' ? 'AND tk.requester_id = ?' : '';
  const scopeParams = req.user.role === 'EMPLOYEE' ? [req.user.id] : [];

  const [tickets] = await pool.query(
    `SELECT tk.id, tk.ticket_code, tk.subject, tk.category, tk.priority, tk.status, tk.safety_severity
       FROM tickets tk
      WHERE (tk.ticket_code LIKE ? OR tk.subject LIKE ? OR tk.description LIKE ? OR tk.requester_team LIKE ?) ${scopeSql}
      ORDER BY tk.created_at DESC LIMIT 6`,
    [like, like, like, like, ...scopeParams]
  );

  const [articles] = await pool.query(
    `SELECT id, article_code, title, title_hi, category
       FROM kb_articles
      WHERE title LIKE ? OR title_hi LIKE ? OR tags LIKE ? OR summary LIKE ?
      ORDER BY view_count DESC LIMIT 5`,
    [like, like, like, like]
  );

  res.json({ tickets, articles });
}));

export default router;
