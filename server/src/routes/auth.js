import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { env } from '../config/env.js';
import { authenticate, loadRolePermissions, signToken } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/error.js';

const router = Router();

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });
const registerSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(160),
  password: z.string().min(8).max(128),
  department: z.string().min(2).max(100).default('Engineering'),
  job_title: z.string().min(2).max(120).default('Employee'),
  preferred_locale: z.enum(['en', 'hi']).default('en'),
});

router.get('/demo-accounts', asyncHandler(async (_req, res) => {
  if (!env.enableDemoAccounts) return res.json({ enabled: false, accounts: [] });
  const [rows] = await pool.query(
    `SELECT u.id, u.name, u.email, u.role, u.department, u.job_title, t.name AS team_name
       FROM users u LEFT JOIN teams t ON t.id = u.team_id
      WHERE u.is_demo_account = 1
      ORDER BY FIELD(u.role, 'EMPLOYEE', 'AGENT', 'ADMIN'), u.id ASC`
  );
  res.json({ enabled: true, shared_demo_password_hint: 'Nexora@123', accounts: rows });
}));

router.post('/demo-switch', asyncHandler(async (req, res) => {
  if (!env.enableDemoAccounts) throw new AppError(403, 'Demo switcher is disabled.', 'DISABLED');
  const email = String(req.body?.email || '').trim();
  const [rows] = await pool.query(
    `SELECT u.id, u.name, u.email, u.role, u.department, u.job_title, u.team_id,
            u.preferred_locale, u.is_active, u.is_demo_account, t.name AS team_name, t.category_key AS team_category
       FROM users u LEFT JOIN teams t ON t.id = u.team_id
      WHERE LOWER(u.email) = LOWER(?) AND u.is_demo_account = 1 LIMIT 1`,
    [email]
  );
  if (!rows.length) throw new AppError(404, 'Demo account not found.', 'NOT_FOUND');
  if (rows[0].is_active === 0) throw new AppError(403, 'Account is deactivated.', 'ACCOUNT_DISABLED');
  await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [rows[0].id]);
  const permissions = await loadRolePermissions(rows[0].role);
  const token = signToken(rows[0]);
  res.json({ token, user: { ...rows[0], is_active: true, permissions } });
}));

router.post('/login', asyncHandler(async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, 'Please enter a valid work email and password.', 'VALIDATION_ERROR');
  const [rows] = await pool.query(
    `SELECT u.id, u.name, u.email, u.password_hash, u.role, u.department, u.job_title,
            u.team_id, u.preferred_locale, u.is_active, u.is_demo_account, t.name AS team_name, t.category_key AS team_category
       FROM users u LEFT JOIN teams t ON t.id = u.team_id
      WHERE LOWER(u.email) = LOWER(?) LIMIT 1`,
    [parsed.data.email.trim()]
  );
  if (!rows.length) throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  if (rows[0].is_active === 0) throw new AppError(403, 'Your account has been deactivated by an administrator.', 'ACCOUNT_DISABLED');
  const valid = await bcrypt.compare(parsed.data.password, rows[0].password_hash);
  if (!valid) throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [rows[0].id]);
  const permissions = await loadRolePermissions(rows[0].role);
  const token = signToken(rows[0]);
  const { password_hash: _p, ...safeUser } = rows[0];
  res.json({ token, user: { ...safeUser, is_active: true, permissions } });
}));

router.post('/register', asyncHandler(async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, 'Complete all fields (password min 8 chars).', 'VALIDATION_ERROR');
  const d = parsed.data;
  const [exists] = await pool.query('SELECT id FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1', [d.email.trim()]);
  if (exists.length) throw new AppError(409, 'Work email already registered.', 'EMAIL_EXISTS');
  const hash = await bcrypt.hash(d.password, 10);
  const [ins] = await pool.query(
    `INSERT INTO users (name, email, password_hash, role, department, job_title, preferred_locale, is_demo_account)
     VALUES (?, ?, ?, 'EMPLOYEE', ?, ?, ?, 0)`,
    [d.name.trim(), d.email.trim().toLowerCase(), hash, d.department.trim(), d.job_title.trim(), d.preferred_locale]
  );
  await pool.query('INSERT IGNORE INTO leave_balances (user_id) VALUES (?)', [ins.insertId]);
  const [[user]] = await pool.query(
    'SELECT id, name, email, role, department, job_title, team_id, preferred_locale, is_active, is_demo_account FROM users WHERE id = ?',
    [ins.insertId]
  );
  const permissions = await loadRolePermissions(user.role);
  res.status(201).json({ token: signToken(user), user: { ...user, is_active: Boolean(user.is_active), permissions } });
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  const [[leave]] = await pool.query('SELECT * FROM leave_balances WHERE user_id = ? LIMIT 1', [req.user.id]);
  const [[unread]] = await pool.query('SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0', [req.user.id]);
  const ticketWhere = req.user.role === 'EMPLOYEE' ? 'requester_id = ?' : (req.user.role === 'AGENT' ? '(assigned_owner_id = ? OR assigned_team_id = ?)' : '1=1');
  const ticketParams = req.user.role === 'EMPLOYEE' ? [req.user.id] : (req.user.role === 'AGENT' ? [req.user.id, req.user.team_id || 0] : []);
  const [[openTickets]] = await pool.query(
    `SELECT COUNT(*) AS count FROM tickets WHERE status IN ('Open','In Progress','Waiting on Employee') AND ${ticketWhere}`,
    ticketParams
  );
  const [[criticalCount]] = await pool.query(
    `SELECT COUNT(*) AS count FROM tickets WHERE status IN ('Open','In Progress','Waiting on Employee') AND safety_severity = 'critical' AND ${ticketWhere}`,
    ticketParams
  );
  const [[awaitingConfirm]] = await pool.query(
    `SELECT COUNT(*) AS count FROM tickets WHERE requester_id = ? AND status = 'Resolved'`,
    [req.user.id]
  );

  res.json({
    user: req.user,
    leave_balance: leave || null,
    badges: {
      unread_notifications: Number(unread?.count || 0),
      open_tickets: Number(openTickets?.count || 0),
      critical_safety: Number(criticalCount?.count || 0),
      awaiting_confirmation: Number(awaitingConfirm?.count || 0),
    },
  });
}));

router.patch('/preferences', authenticate, asyncHandler(async (req, res) => {
  const locale = req.body?.preferred_locale === 'hi' ? 'hi' : 'en';
  await pool.query('UPDATE users SET preferred_locale = ? WHERE id = ?', [locale, req.user.id]);
  res.json({ ok: true, preferred_locale: locale });
}));

export default router;
