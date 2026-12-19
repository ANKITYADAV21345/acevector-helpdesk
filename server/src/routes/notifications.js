import { Router } from 'express';
import { pool } from '../db/pool.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';

const router = Router();
router.use(authenticate);

router.get('/', asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT n.*, tk.ticket_code FROM notifications n LEFT JOIN tickets tk ON tk.id = n.ticket_id
      WHERE n.user_id = ? ORDER BY n.is_read ASC, n.created_at DESC LIMIT 50`,
    [req.user.id]
  );
  res.json({
    notifications: rows.map((r) => ({ ...r, is_read: Boolean(r.is_read) })),
    unread_count: rows.filter((r) => !r.is_read).length,
  });
}));

router.patch('/:id/read', asyncHandler(async (req, res) => {
  await pool.query('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  res.json({ ok: true });
}));

router.post('/read-all', asyncHandler(async (req, res) => {
  await pool.query('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user.id]);
  res.json({ ok: true });
}));

export default router;
