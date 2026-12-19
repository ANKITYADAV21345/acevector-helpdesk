import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { env, isGeminiConfigured } from '../config/env.js';
import { pool } from '../db/pool.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/error.js';
import { seedDemoData } from '../db/seed.js';
import { logSystemAudit } from '../services/audit.js';
import { emitPortalEvent, getConnectedClientsCount } from '../services/events.js';
import { runSlaEscalationSweep } from '../services/escalation.js';
import { buildPipelineTrace, findMatchingKbArticles, findSimilarTickets, runRuleBasedTriage } from '../services/triage.js';

const router = Router();
router.use(authenticate, requireRole('ADMIN'));

const slaSchema = z.object({
  sla_critical_hrs: z.coerce.number().int().min(1).max(72),
  sla_high_hrs: z.coerce.number().int().min(2).max(120),
  sla_medium_hrs: z.coerce.number().int().min(4).max(240),
  sla_low_hrs: z.coerce.number().int().min(8).max(480),
});

const teamSchema = z.object({
  code: z.string().trim().min(2).max(16).transform((s) => s.toUpperCase()),
  name: z.string().trim().min(2).max(100),
  name_hi: z.string().trim().max(120).optional(),
  category_key: z.string().trim().min(2).max(48),
  description: z.string().trim().min(2).max(255),
  description_hi: z.string().trim().max(255).optional(),
  contact_alias: z.string().email().max(120),
  sla_critical_hrs: z.coerce.number().int().min(1).max(72).default(2),
  sla_high_hrs: z.coerce.number().int().min(2).max(120).default(8),
  sla_medium_hrs: z.coerce.number().int().min(4).max(240).default(24),
  sla_low_hrs: z.coerce.number().int().min(8).max(480).default(72),
});

const categorySchema = z.object({
  code: z.string().trim().min(2).max(48),
  name: z.string().trim().min(2).max(100),
  name_hi: z.string().trim().max(120).optional(),
  description: z.string().trim().max(255).default(''),
  description_hi: z.string().trim().max(255).default(''),
  default_team_id: z.coerce.number().int().positive().nullable().optional(),
  routing_keywords: z.string().max(400).default(''),
  is_active: z.boolean().optional(),
});

const createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().email().max(160),
  password: z.string().min(8).max(128).default('Nexora@123'),
  role: z.enum(['EMPLOYEE', 'AGENT', 'ADMIN']).default('EMPLOYEE'),
  department: z.string().trim().min(2).max(100).default('Engineering'),
  job_title: z.string().trim().min(2).max(120).default('Team Member'),
  team_id: z.coerce.number().int().positive().nullable().optional(),
  preferred_locale: z.enum(['en', 'hi']).default('en'),
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  department: z.string().trim().min(2).max(100).optional(),
  job_title: z.string().trim().min(2).max(120).optional(),
  role: z.enum(['EMPLOYEE', 'AGENT', 'ADMIN']).optional(),
  team_id: z.coerce.number().int().positive().nullable().optional(),
  is_active: z.boolean().optional(),
});

// ---- System Overview ----
router.get('/system', asyncHandler(async (_req, res) => {
  const [[counts]] = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM users) AS users,
       (SELECT COUNT(*) FROM users WHERE is_active = 1) AS active_users,
       (SELECT COUNT(*) FROM users WHERE role = 'EMPLOYEE') AS employees,
       (SELECT COUNT(*) FROM users WHERE role = 'AGENT') AS agents,
       (SELECT COUNT(*) FROM teams) AS teams,
       (SELECT COUNT(*) FROM categories WHERE is_active = 1) AS categories,
       (SELECT COUNT(*) FROM tickets) AS tickets,
       (SELECT COUNT(*) FROM tickets WHERE status IN ('Open','In Progress','Waiting on Employee')) AS open_tickets,
       (SELECT COUNT(*) FROM tickets WHERE status IN ('Open','In Progress','Waiting on Employee') AND sla_due_at < NOW()) AS sla_breached,
       (SELECT COUNT(*) FROM kb_articles) AS kb_articles,
       (SELECT COUNT(*) FROM ai_interactions) AS ai_interactions,
       (SELECT COUNT(*) FROM audit_logs) AS ticket_audit_logs,
       (SELECT COUNT(*) FROM system_audit_logs) AS system_audit_logs,
       (SELECT COUNT(*) FROM escalation_sweeps) AS sweeps`
  );
  res.json({
    ai_mode: isGeminiConfigured() ? 'gemini' : 'fallback',
    ai_model: isGeminiConfigured() ? env.geminiModel : 'deterministic-rule-engine',
    fallback_chain: isGeminiConfigured() ? env.geminiFallbackModels : ['deterministic-rule-engine'],
    database_engine: 'MySQL',
    email_delivery: 'in_app_simulated_only',
    live_connections: getConnectedClientsCount(),
    counts: Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, Number(v || 0)])),
  });
}));

// ---- Escalation Sweeps ----
router.post('/escalation-sweep', asyncHandler(async (req, res) => {
  const result = await runSlaEscalationSweep(req.user.id);
  await logSystemAudit(pool, {
    actorId: req.user.id, scope: 'sla', entityType: 'escalation_sweep', action: 'sweep_executed',
    summary: result.summary, newValue: `${result.newly_escalated} escalated`,
  });
  emitPortalEvent('tickets_bulk_updated', { sweep: true, newly_escalated: result.newly_escalated });
  res.json(result);
}));

router.get('/escalation-sweeps', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query(
    'SELECT es.*, u.name AS actor_name FROM escalation_sweeps es LEFT JOIN users u ON u.id = es.triggered_by ORDER BY es.created_at DESC LIMIT 20'
  );
  res.json({ sweeps: rows });
}));

// ---- Admin Live Rule & Pipeline Simulator ----
router.post('/simulate-triage', asyncHandler(async (req, res) => {
  const text = String(req.body?.text || '').trim();
  const locale = req.body?.locale === 'hi' ? 'hi' : 'en';
  if (text.length < 3) throw new AppError(400, 'Enter a sample complaint (3+ chars).', 'VALIDATION_ERROR');

  const triage = runRuleBasedTriage({ subject: '', description: text, requesterTeam: 'Engineering', locale });
  const [recentTickets] = await pool.query('SELECT id, ticket_code, subject, description, category, status, priority FROM tickets ORDER BY created_at DESC LIMIT 50');
  const [kbAll] = await pool.query('SELECT id, article_code, title, title_hi, category, tags, summary, summary_hi FROM kb_articles');
  const duplicates = findSimilarTickets(text, recentTickets, { category: triage.category, limit: 3 });
  const kbMatches = findMatchingKbArticles(text, kbAll, { category: triage.category, limit: 3 });
  const pipeline = buildPipelineTrace({
    safety: triage.safety, category: triage.category, priority: triage.priority,
    categoryReason: triage.category_reason, priorityReason: triage.priority_reason,
    matchedSignals: triage.matched_signals, matchStrength: triage.match_strength,
    duplicates, kbMatches, engine: 'fallback',
  });

  await pool.query(
    `INSERT INTO ai_interactions (user_id, ticket_id, feature, engine, model_used, latency_ms, language, input_excerpt, output_json, deflected)
     VALUES (?, NULL, 'rule_simulator', 'fallback', 'deterministic-rule-engine', 0, ?, ?, ?, 0)`,
    [req.user.id, locale, text.slice(0, 250), JSON.stringify({ category: triage.category, priority: triage.priority, safety: triage.safety.flag })]
  );

  res.json({ triage, pipeline, duplicates, kb_matches: kbMatches });
}));

// ---- Teams & SLA CRUD ----
router.get('/teams', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT t.*,
            (SELECT COUNT(*) FROM users u WHERE u.team_id = t.id AND u.is_active = 1) AS member_count,
            (SELECT COUNT(*) FROM tickets tk WHERE tk.assigned_team_id = t.id) AS total_tickets,
            (SELECT COUNT(*) FROM tickets tk WHERE tk.assigned_team_id = t.id AND tk.status IN ('Open','In Progress','Waiting on Employee')) AS open_tickets
       FROM teams t
      ORDER BY FIELD(t.category_key, 'IT','HR','Payroll','Facilities','Finance','General'), t.name ASC`
  );
  res.json({ teams: rows });
}));

router.post('/teams', asyncHandler(async (req, res) => {
  const parsed = teamSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, 'Please fill all team fields correctly.', 'VALIDATION_ERROR');
  const d = parsed.data;
  const [exists] = await pool.query('SELECT id FROM teams WHERE code = ? OR category_key = ? LIMIT 1', [d.code, d.category_key]);
  if (exists.length) throw new AppError(409, 'Team code or category key already exists.', 'DUPLICATE_TEAM');
  const [ins] = await pool.query(
    `INSERT INTO teams (code, name, name_hi, category_key, description, description_hi, contact_alias, sla_critical_hrs, sla_high_hrs, sla_medium_hrs, sla_low_hrs)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [d.code, d.name, d.name_hi || d.name, d.category_key, d.description, d.description_hi || d.description, d.contact_alias, d.sla_critical_hrs, d.sla_high_hrs, d.sla_medium_hrs, d.sla_low_hrs]
  );
  await logSystemAudit(pool, {
    actorId: req.user.id, scope: 'teams', entityType: 'team', entityId: d.code,
    action: 'team_created', summary: `Created team ${d.name} (${d.code})`, newValue: d.category_key,
  });
  const [[team]] = await pool.query('SELECT * FROM teams WHERE id = ?', [ins.insertId]);
  res.status(201).json({ team });
}));

router.put('/teams/:id', asyncHandler(async (req, res) => {
  const parsed = teamSchema.partial().safeParse(req.body);
  if (!parsed.success) throw new AppError(400, 'Invalid team fields.', 'VALIDATION_ERROR');
  const [[prev]] = await pool.query('SELECT * FROM teams WHERE id = ?', [req.params.id]);
  if (!prev) throw new AppError(404, 'Team not found.', 'NOT_FOUND');
  const d = parsed.data;
  await pool.query(
    `UPDATE teams SET name=?, name_hi=?, description=?, description_hi=?, contact_alias=?,
            sla_critical_hrs=?, sla_high_hrs=?, sla_medium_hrs=?, sla_low_hrs=? WHERE id=?`,
    [
      d.name ?? prev.name, d.name_hi ?? prev.name_hi,
      d.description ?? prev.description, d.description_hi ?? prev.description_hi,
      d.contact_alias ?? prev.contact_alias,
      d.sla_critical_hrs ?? prev.sla_critical_hrs, d.sla_high_hrs ?? prev.sla_high_hrs,
      d.sla_medium_hrs ?? prev.sla_medium_hrs, d.sla_low_hrs ?? prev.sla_low_hrs,
      req.params.id,
    ]
  );
  await logSystemAudit(pool, {
    actorId: req.user.id, scope: 'teams', entityType: 'team', entityId: prev.code,
    action: 'team_updated', summary: `Updated team ${d.name ?? prev.name}`, oldValue: prev.name, newValue: d.name ?? prev.name,
  });
  const [[team]] = await pool.query('SELECT * FROM teams WHERE id = ?', [req.params.id]);
  res.json({ team });
}));

router.put('/teams/:id/sla', asyncHandler(async (req, res) => {
  const parsed = slaSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, 'Invalid SLA hours.', 'VALIDATION_ERROR');
  const [[prev]] = await pool.query('SELECT * FROM teams WHERE id = ?', [req.params.id]);
  if (!prev) throw new AppError(404, 'Team not found.', 'NOT_FOUND');
  const d = parsed.data;
  await pool.query(
    'UPDATE teams SET sla_critical_hrs=?, sla_high_hrs=?, sla_medium_hrs=?, sla_low_hrs=? WHERE id=?',
    [d.sla_critical_hrs, d.sla_high_hrs, d.sla_medium_hrs, d.sla_low_hrs, req.params.id]
  );
  await logSystemAudit(pool, {
    actorId: req.user.id, scope: 'sla', entityType: 'team_sla', entityId: prev.code,
    action: 'sla_updated', summary: `Updated SLA policy for ${prev.name}`,
    oldValue: `${prev.sla_critical_hrs}/${prev.sla_high_hrs}/${prev.sla_medium_hrs}/${prev.sla_low_hrs}h`,
    newValue: `${d.sla_critical_hrs}/${d.sla_high_hrs}/${d.sla_medium_hrs}/${d.sla_low_hrs}h`,
  });
  const [[team]] = await pool.query('SELECT * FROM teams WHERE id = ?', [req.params.id]);
  res.json({ team });
}));

// ---- Categories CRUD ----
router.get('/categories', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT c.*, t.name AS team_name,
            (SELECT COUNT(*) FROM tickets tk WHERE tk.category = c.code) AS ticket_count,
            (SELECT COUNT(*) FROM kb_articles kb WHERE kb.category = c.code) AS kb_count
       FROM categories c LEFT JOIN teams t ON t.id = c.default_team_id
      ORDER BY c.is_system DESC, c.name ASC`
  );
  res.json({ categories: rows.map((r) => ({ ...r, is_system: Boolean(r.is_system), is_active: Boolean(r.is_active) })) });
}));

router.post('/categories', asyncHandler(async (req, res) => {
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, 'Please enter valid category code and name.', 'VALIDATION_ERROR');
  const d = parsed.data;
  const [exists] = await pool.query('SELECT id FROM categories WHERE code = ? LIMIT 1', [d.code]);
  if (exists.length) throw new AppError(409, 'Category code already exists.', 'DUPLICATE_CATEGORY');
  const [ins] = await pool.query(
    `INSERT INTO categories (code, name, name_hi, description, description_hi, default_team_id, routing_keywords, is_system, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1)`,
    [d.code, d.name, d.name_hi || d.name, d.description, d.description_hi || d.description, d.default_team_id || null, d.routing_keywords]
  );
  await logSystemAudit(pool, {
    actorId: req.user.id, scope: 'categories', entityType: 'category', entityId: d.code,
    action: 'category_created', summary: `Created category ${d.name} (${d.code})`, newValue: d.routing_keywords || d.code,
  });
  const [[category]] = await pool.query('SELECT * FROM categories WHERE id = ?', [ins.insertId]);
  res.status(201).json({ category });
}));

router.put('/categories/:id', asyncHandler(async (req, res) => {
  const parsed = categorySchema.partial().safeParse(req.body);
  if (!parsed.success) throw new AppError(400, 'Invalid category payload.', 'VALIDATION_ERROR');
  const [[prev]] = await pool.query('SELECT * FROM categories WHERE id = ?', [req.params.id]);
  if (!prev) throw new AppError(404, 'Category not found.', 'NOT_FOUND');
  const d = parsed.data;
  await pool.query(
    `UPDATE categories SET name=?, name_hi=?, description=?, description_hi=?, default_team_id=?, routing_keywords=?, is_active=? WHERE id=?`,
    [
      d.name ?? prev.name, d.name_hi ?? prev.name_hi,
      d.description ?? prev.description, d.description_hi ?? prev.description_hi,
      d.default_team_id !== undefined ? d.default_team_id : prev.default_team_id,
      d.routing_keywords ?? prev.routing_keywords,
      d.is_active !== undefined ? (d.is_active ? 1 : 0) : prev.is_active,
      req.params.id,
    ]
  );
  await logSystemAudit(pool, {
    actorId: req.user.id, scope: 'categories', entityType: 'category', entityId: prev.code,
    action: 'category_updated', summary: `Updated category ${d.name ?? prev.name}`, oldValue: prev.name, newValue: d.name ?? prev.name,
  });
  const [[category]] = await pool.query('SELECT * FROM categories WHERE id = ?', [req.params.id]);
  res.json({ category });
}));

router.delete('/categories/:id', asyncHandler(async (req, res) => {
  const [[prev]] = await pool.query('SELECT * FROM categories WHERE id = ?', [req.params.id]);
  if (!prev) throw new AppError(404, 'Category not found.', 'NOT_FOUND');
  if (prev.is_system) throw new AppError(400, 'System core categories cannot be deleted (you may edit or disable keywords).', 'PROTECTED_CATEGORY');
  await pool.query('DELETE FROM categories WHERE id = ?', [req.params.id]);
  await logSystemAudit(pool, {
    actorId: req.user.id, scope: 'categories', entityType: 'category', entityId: prev.code,
    action: 'category_deleted', summary: `Deleted category ${prev.name} (${prev.code})`, oldValue: prev.code,
  });
  res.json({ ok: true });
}));

// ---- Employees / Users CRUD + Real DB Metrics (ResumeArchitect-inspired!) ----
router.get('/users', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT u.id, u.name, u.email, u.role, u.department, u.job_title, u.team_id,
            u.preferred_locale, u.is_active, u.is_demo_account, u.last_login_at, u.created_at,
            t.name AS team_name,
            (SELECT COUNT(*) FROM tickets tk WHERE tk.requester_id = u.id) AS tickets_raised,
            (SELECT COUNT(*) FROM tickets tk WHERE tk.assigned_owner_id = u.id AND tk.status IN ('Open','In Progress','Waiting on Employee')) AS active_assigned,
            (SELECT COUNT(*) FROM tickets tk WHERE tk.assigned_owner_id = u.id AND tk.status IN ('Resolved','Closed')) AS resolved_assigned,
            (SELECT ROUND(AVG(tk.csat_rating), 2) FROM tickets tk WHERE tk.assigned_owner_id = u.id AND tk.csat_rating IS NOT NULL) AS avg_csat
       FROM users u LEFT JOIN teams t ON t.id = u.team_id
      ORDER BY FIELD(u.role, 'ADMIN', 'AGENT', 'EMPLOYEE'), u.is_active DESC, u.name ASC`
  );
  res.json({ users: rows.map((r) => ({ ...r, is_active: Boolean(r.is_active), is_demo_account: Boolean(r.is_demo_account) })) });
}));

router.post('/users', asyncHandler(async (req, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, 'Please fill all user fields (valid email, password 8+ chars).', 'VALIDATION_ERROR');
  const d = parsed.data;
  const [exists] = await pool.query('SELECT id FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1', [d.email]);
  if (exists.length) throw new AppError(409, 'Email is already registered.', 'EMAIL_EXISTS');
  const hash = await bcrypt.hash(d.password, 10);
  const teamId = d.role === 'AGENT' ? (d.team_id || null) : null;
  const [ins] = await pool.query(
    `INSERT INTO users (name, email, password_hash, role, department, job_title, team_id, preferred_locale, is_active, is_demo_account)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0)`,
    [d.name, d.email.toLowerCase(), hash, d.role, d.department, d.job_title, teamId, d.preferred_locale]
  );
  await pool.query('INSERT IGNORE INTO leave_balances (user_id) VALUES (?)', [ins.insertId]);
  await logSystemAudit(pool, {
    actorId: req.user.id, scope: 'users', entityType: 'user', entityId: String(ins.insertId),
    action: 'user_created', summary: `Created ${d.role} account: ${d.name} (${d.email})`, newValue: d.role,
  });
  const [[user]] = await pool.query(
    'SELECT id, name, email, role, department, job_title, team_id, preferred_locale, is_active FROM users WHERE id = ?',
    [ins.insertId]
  );
  res.status(201).json({ user: { ...user, is_active: Boolean(user.is_active) } });
}));

router.patch('/users/:id', asyncHandler(async (req, res) => {
  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, 'Invalid user update payload.', 'VALIDATION_ERROR');
  const [[prev]] = await pool.query('SELECT * FROM users WHERE id = ?', [req.params.id]);
  if (!prev) throw new AppError(404, 'User not found.', 'NOT_FOUND');
  const d = parsed.data;
  if (Number(prev.id) === Number(req.user.id) && d.is_active === false) {
    throw new AppError(400, 'You cannot deactivate your own admin account.', 'SELF_LOCKOUT');
  }
  if (Number(prev.id) === Number(req.user.id) && d.role && d.role !== 'ADMIN') {
    throw new AppError(400, 'You cannot demote your own admin role.', 'SELF_LOCKOUT');
  }
  const nextRole = d.role ?? prev.role;
  const nextTeam = nextRole === 'AGENT' ? (d.team_id !== undefined ? d.team_id : prev.team_id) : null;
  await pool.query(
    `UPDATE users SET name=?, department=?, job_title=?, role=?, team_id=?, is_active=? WHERE id=?`,
    [
      d.name ?? prev.name, d.department ?? prev.department, d.job_title ?? prev.job_title,
      nextRole, nextTeam, d.is_active !== undefined ? (d.is_active ? 1 : 0) : prev.is_active,
      req.params.id,
    ]
  );
  await logSystemAudit(pool, {
    actorId: req.user.id, scope: 'users', entityType: 'user', entityId: String(prev.id),
    action: d.is_active === false ? 'user_deactivated' : (d.role && d.role !== prev.role ? 'role_changed' : 'user_updated'),
    summary: `Updated user ${prev.name} (${prev.email})`,
    oldValue: `${prev.role}/${prev.is_active ? 'active' : 'disabled'}`,
    newValue: `${nextRole}/${(d.is_active !== undefined ? d.is_active : Boolean(prev.is_active)) ? 'active' : 'disabled'}`,
  });
  const [[user]] = await pool.query('SELECT id, name, email, role, department, job_title, team_id, is_active FROM users WHERE id = ?', [req.params.id]);
  res.json({ user: { ...user, is_active: Boolean(user.is_active) } });
}));

router.patch('/users/:id/role', asyncHandler(async (req, res) => {
  const role = String(req.body?.role || '');
  if (!['EMPLOYEE', 'AGENT', 'ADMIN'].includes(role)) throw new AppError(400, 'Invalid role.', 'VALIDATION_ERROR');
  const [[prev]] = await pool.query('SELECT * FROM users WHERE id = ?', [req.params.id]);
  if (!prev) throw new AppError(404, 'User not found.', 'NOT_FOUND');
  if (Number(prev.id) === Number(req.user.id) && role !== 'ADMIN') {
    throw new AppError(400, 'You cannot demote your own admin role.', 'SELF_LOCKOUT');
  }
  const teamId = role === 'AGENT' ? (req.body?.team_id || prev.team_id || null) : null;
  await pool.query('UPDATE users SET role = ?, team_id = ? WHERE id = ?', [role, teamId, req.params.id]);
  await logSystemAudit(pool, {
    actorId: req.user.id, scope: 'users', entityType: 'user', entityId: String(prev.id),
    action: 'role_changed', summary: `Changed role for ${prev.name}: ${prev.role} → ${role}`,
    oldValue: prev.role, newValue: role,
  });
  const [[user]] = await pool.query('SELECT id, name, email, role, department, team_id, is_active FROM users WHERE id = ?', [req.params.id]);
  res.json({ user: { ...user, is_active: Boolean(user.is_active) } });
}));

// ---- Role Permissions Matrix ----
router.get('/permissions', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT * FROM role_permissions ORDER BY FIELD(role, 'EMPLOYEE', 'AGENT', 'ADMIN'), id ASC`
  );
  res.json({
    permissions: rows.map((r) => ({ ...r, enabled: Boolean(r.enabled), is_locked: Boolean(r.is_locked) })),
  });
}));

router.put('/permissions', asyncHandler(async (req, res) => {
  const updates = Array.isArray(req.body?.updates) ? req.body.updates : [];
  if (!updates.length) throw new AppError(400, 'No permission updates provided.', 'VALIDATION_ERROR');
  let changed = 0;
  for (const u of updates) {
    if (!['EMPLOYEE', 'AGENT', 'ADMIN'].includes(u.role) || !u.permission_key) continue;
    const [[row]] = await pool.query(
      'SELECT * FROM role_permissions WHERE role = ? AND permission_key = ? LIMIT 1',
      [u.role, u.permission_key]
    );
    if (!row || row.is_locked) continue;
    const nextVal = u.enabled ? 1 : 0;
    if (Number(row.enabled) !== nextVal) {
      await pool.query(
        'UPDATE role_permissions SET enabled = ?, updated_by = ? WHERE id = ?',
        [nextVal, req.user.id, row.id]
      );
      await logSystemAudit(pool, {
        actorId: req.user.id, scope: 'permissions', entityType: 'role_permission',
        entityId: `${u.role}:${u.permission_key}`, action: 'permission_toggled',
        summary: `${u.role} permission "${row.label}" ${nextVal ? 'ENABLED' : 'DISABLED'}`,
        oldValue: row.enabled ? 'enabled' : 'disabled', newValue: nextVal ? 'enabled' : 'disabled',
      });
      changed += 1;
    }
  }
  emitPortalEvent('permissions_updated', { changed });
  const [rows] = await pool.query(`SELECT * FROM role_permissions ORDER BY FIELD(role, 'EMPLOYEE', 'AGENT', 'ADMIN'), id ASC`);
  res.json({ ok: true, changed, permissions: rows.map((r) => ({ ...r, enabled: Boolean(r.enabled), is_locked: Boolean(r.is_locked) })) });
}));

// ---- Global Audit History Explorer ----
router.get('/audit', asyncHandler(async (req, res) => {
  const source = String(req.query.source || 'all');
  const q = String(req.query.search || '').trim();
  const limit = Math.min(200, Math.max(20, Number(req.query.limit) || 100));
  const like = `%${q}%`;

  let ticketLogs = [];
  let sysLogs = [];

  if (source === 'all' || source === 'tickets') {
    const where = q ? 'WHERE (tk.ticket_code LIKE ? OR al.action LIKE ? OR al.note LIKE ? OR u.name LIKE ? OR al.new_value LIKE ?)' : '';
    const params = q ? [like, like, like, like, like, limit] : [limit];
    const [rows] = await pool.query(
      `SELECT al.id, 'ticket' AS source, tk.id AS ticket_id, tk.ticket_code AS ref_code,
              al.action, al.field_name AS scope, al.old_value, al.new_value,
              COALESCE(al.note, CONCAT(COALESCE(al.field_name, 'ticket'), ' updated')) AS summary,
              COALESCE(u.name, 'System') AS actor_name, COALESCE(u.role, 'SYSTEM') AS actor_role, al.created_at
         FROM audit_logs al
         JOIN tickets tk ON tk.id = al.ticket_id
         LEFT JOIN users u ON u.id = al.actor_id
         ${where}
        ORDER BY al.created_at DESC, al.id DESC LIMIT ?`,
      params
    );
    ticketLogs = rows;
  }

  if (source === 'all' || source === 'system') {
    const where = q ? 'WHERE (sal.scope LIKE ? OR sal.action LIKE ? OR sal.summary LIKE ? OR u.name LIKE ? OR sal.entity_id LIKE ?)' : '';
    const params = q ? [like, like, like, like, like, limit] : [limit];
    const [rows] = await pool.query(
      `SELECT sal.id, 'system' AS source, NULL AS ticket_id, COALESCE(sal.entity_id, sal.entity_type) AS ref_code,
              sal.action, sal.scope, sal.old_value, sal.new_value, sal.summary,
              COALESCE(u.name, 'System') AS actor_name, COALESCE(u.role, 'SYSTEM') AS actor_role, sal.created_at
         FROM system_audit_logs sal
         LEFT JOIN users u ON u.id = sal.actor_id
         ${where}
        ORDER BY sal.created_at DESC, sal.id DESC LIMIT ?`,
      params
    );
    sysLogs = rows;
  }

  const combined = [...ticketLogs, ...sysLogs]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, limit);

  res.json({ logs: combined });
}));

// ---- Reset Demo ----
router.post('/reset-demo', asyncHandler(async (_req, res) => {
  await seedDemoData({ reset: true });
  emitPortalEvent('tickets_bulk_updated', { reset: true });
  res.json({ ok: true, message: 'Sample demo data reset cleanly.' });
}));

export default router;
