import { Router } from 'express';
import { pool } from '../db/pool.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';

const router = Router();
router.use(authenticate);

router.get('/', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT t.*, COUNT(CASE WHEN tk.status IN ('Open','In Progress','Waiting on Employee') THEN 1 END) AS open_tickets
       FROM teams t LEFT JOIN tickets tk ON tk.assigned_team_id = t.id
      GROUP BY t.id
      ORDER BY FIELD(t.category_key, 'IT','HR','Payroll','Facilities','Finance','General'), t.name ASC`
  );
  res.json({ teams: rows });
}));

router.get('/agents', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT u.id, u.name, u.email, u.role, u.job_title, u.team_id, t.name AS team_name, t.category_key
       FROM users u LEFT JOIN teams t ON t.id = u.team_id
      WHERE u.role IN ('AGENT','ADMIN') AND u.is_active = 1
      ORDER BY FIELD(u.role, 'AGENT', 'ADMIN'), u.name ASC`
  );
  res.json({ agents: rows });
}));

router.get('/categories', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT c.*, t.name AS team_name, t.code AS team_code
       FROM categories c LEFT JOIN teams t ON t.id = c.default_team_id
      WHERE c.is_active = 1
      ORDER BY c.is_system DESC, c.name ASC`
  );
  res.json({ categories: rows });
}));

export default router;
