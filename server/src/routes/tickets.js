import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { nextTicketCode, pool } from '../db/pool.js';
import { authenticate, hasPermission, requirePermission, requireRole } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/error.js';
import { uploadAttachments } from '../middleware/upload.js';
import { runContextAwareResolution } from '../services/aiEngines.js';
import { logAudit } from '../services/audit.js';
import { emitPortalEvent } from '../services/events.js';
import { createNotification, notifyAdminsAndTeam } from '../services/notify.js';
import { evaluateSafetySentinel } from '../services/safety.js';
import { addHours, computeSlaHours, evaluateSlaState } from '../services/sla.js';
import { buildPipelineTrace, detectRootCauseTopic, findMatchingKbArticles, findSimilarTickets, runRuleBasedTriage } from '../services/triage.js';

const router = Router();
router.use(authenticate);

const VALID_CATEGORIES = ['IT', 'HR', 'Payroll', 'Facilities', 'Finance', 'General'];
const VALID_PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];
const VALID_STATUSES = ['Open', 'In Progress', 'Waiting on Employee', 'Resolved', 'Closed'];

const SORT_MAP = {
  created_at: 'tk.created_at',
  updated_at: 'tk.updated_at',
  priority: "FIELD(tk.priority, 'Critical','High','Medium','Low')",
  status: "FIELD(tk.status, 'Open','In Progress','Waiting on Employee','Resolved','Closed')",
  sla_due_at: 'tk.sla_due_at',
  ticket_code: 'tk.ticket_code',
  subject: 'tk.subject',
};

const createTicketSchema = z.object({
  subject: z.string().trim().min(4).max(180),
  description: z.string().trim().min(8).max(5000),
  requester_team: z.string().trim().min(2).max(100),
  category: z.string().trim().min(2).max(48).optional(),
  priority: z.enum(VALID_PRIORITIES).optional(),
  category_reason: z.string().max(600).optional(),
  priority_reason: z.string().max(600).optional(),
  source: z.enum(['conversational', 'structured', 'assistant']).default('structured'),
  ai_engine: z.enum(['gemini', 'fallback', 'manual']).default('fallback'),
  locale: z.enum(['en', 'hi']).default('en'),
});

const updateTicketSchema = z.object({
  status: z.enum(VALID_STATUSES).optional(),
  priority: z.enum(VALID_PRIORITIES).optional(),
  category: z.string().trim().min(2).max(48).optional(),
  assigned_team_id: z.coerce.number().int().positive().optional(),
  assigned_owner_id: z.coerce.number().int().positive().nullable().optional(),
  escalated: z.boolean().optional(),
  escalation_reason: z.string().max(255).optional(),
});

const bulkUpdateSchema = z.object({
  ticket_ids: z.array(z.coerce.number().int().positive()).min(1).max(50),
  status: z.enum(VALID_STATUSES).optional(),
  priority: z.enum(VALID_PRIORITIES).optional(),
  assigned_team_id: z.coerce.number().int().positive().optional(),
  assigned_owner_id: z.coerce.number().int().positive().nullable().optional(),
});

const messageSchema = z.object({
  body: z.string().trim().min(1).max(4000),
  is_internal: z.union([z.boolean(), z.string()]).optional().transform((v) => v === true || v === 'true' || v === '1'),
  is_ai_drafted: z.union([z.boolean(), z.string()]).optional().transform((v) => v === true || v === 'true' || v === '1'),
  resolve_on_send: z.union([z.boolean(), z.string()]).optional().transform((v) => v === true || v === 'true' || v === '1'),
});

const csatSchema = z.object({ rating: z.coerce.number().int().min(1).max(5), comment: z.string().max(400).optional() });

function parseJsonSafe(val, fallback) {
  if (!val) return fallback;
  if (typeof val === 'object') return val;
  try { return JSON.parse(val); } catch { return fallback; }
}

function decorateTicket(t) {
  return {
    ...t,
    matched_signals: parseJsonSafe(t.matched_signals_json, []),
    safety_guidance: parseJsonSafe(t.safety_guidance_json, []),
    pipeline_trace: parseJsonSafe(t.pipeline_trace_json, []),
    escalated: Boolean(t.escalated),
    sla: evaluateSlaState(t),
  };
}

async function loadTicketOrThrow(id, user) {
  const [rows] = await pool.query(
    `SELECT tk.*, req_u.name AS requester_name, req_u.email AS requester_email, req_u.department AS requester_department,
            own_u.name AS owner_name, own_u.email AS owner_email,
            tm.name AS team_name, tm.name_hi AS team_name_hi, tm.category_key AS team_category
       FROM tickets tk
       JOIN users req_u ON req_u.id = tk.requester_id
       JOIN teams tm ON tm.id = tk.assigned_team_id
       LEFT JOIN users own_u ON own_u.id = tk.assigned_owner_id
      WHERE tk.id = ? LIMIT 1`,
    [id]
  );
  if (!rows.length) throw new AppError(404, 'Ticket not found.', 'TICKET_NOT_FOUND');
  const ticket = rows[0];
  if (user.role === 'EMPLOYEE' && Number(ticket.requester_id) !== Number(user.id)) {
    throw new AppError(403, 'You can only view your own tickets.', 'FORBIDDEN');
  }
  return ticket;
}

router.get('/', asyncHandler(async (req, res) => {
  const { search = '', status = '', category = '', priority = '', scope = '', safety = '', sort_by = 'created_at', sort_dir = 'desc', page = '1', page_size = '12' } = req.query;
  const where = [];
  const params = [];

  if (req.user.role === 'EMPLOYEE') { where.push('tk.requester_id = ?'); params.push(req.user.id); }
  else if (req.user.role === 'AGENT' && !hasPermission(req.user, 'tickets.view_all')) {
    if (scope === 'mine') { where.push('tk.assigned_owner_id = ?'); params.push(req.user.id); }
    else if (scope === 'unassigned') { where.push('tk.assigned_owner_id IS NULL AND tk.assigned_team_id = ?'); params.push(req.user.team_id || 0); }
    else { where.push('(tk.assigned_team_id = ? OR tk.assigned_owner_id = ?)'); params.push(req.user.team_id || 0, req.user.id); }
  } else if (scope === 'mine') { where.push('tk.assigned_owner_id = ?'); params.push(req.user.id); }
  else if (scope === 'team') { where.push('tk.assigned_team_id = ?'); params.push(req.user.team_id || 0); }
  else if (scope === 'unassigned') { where.push('tk.assigned_owner_id IS NULL'); }

  if (status && status !== 'all') {
    if (status === 'active') where.push("tk.status IN ('Open','In Progress','Waiting on Employee')");
    else if (status === 'done') where.push("tk.status IN ('Resolved','Closed')");
    else if (VALID_STATUSES.includes(status)) { where.push('tk.status = ?'); params.push(status); }
  }
  if (category && category !== 'all') { where.push('tk.category = ?'); params.push(category); }
  if (priority && VALID_PRIORITIES.includes(priority)) { where.push('tk.priority = ?'); params.push(priority); }
  if (safety === 'flagged') where.push("tk.safety_severity IN ('advisory','critical')");
  else if (safety === 'critical') where.push("tk.safety_severity = 'critical'");

  const trimmed = String(search || '').trim();
  if (trimmed) {
    const like = `%${trimmed}%`;
    where.push('(tk.ticket_code LIKE ? OR tk.subject LIKE ? OR tk.description LIKE ? OR tk.requester_team LIKE ? OR req_u.name LIKE ?)');
    params.push(like, like, like, like, like);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const sortExpr = SORT_MAP[String(sort_by)] || SORT_MAP.created_at;
  const dir = String(sort_dir).toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  const pageNum = Math.max(1, Number(page) || 1);
  const limit = Math.min(50, Math.max(5, Number(page_size) || 12));
  const offset = (pageNum - 1) * limit;

  const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM tickets tk JOIN users req_u ON req_u.id = tk.requester_id ${whereSql}`, params);

  const [rows] = await pool.query(
    `SELECT tk.*, req_u.name AS requester_name, own_u.name AS owner_name,
            tm.name AS team_name, tm.name_hi AS team_name_hi,
            (SELECT COUNT(*) FROM ticket_messages m WHERE m.ticket_id = tk.id ${req.user.role === 'EMPLOYEE' ? 'AND m.is_internal = 0' : ''}) AS message_count,
            (SELECT COUNT(*) FROM attachments a WHERE a.ticket_id = tk.id) AS attachment_count
       FROM tickets tk
       JOIN users req_u ON req_u.id = tk.requester_id
       JOIN teams tm ON tm.id = tk.assigned_team_id
       LEFT JOIN users own_u ON own_u.id = tk.assigned_owner_id
       ${whereSql}
      ORDER BY ${sortExpr} ${dir}, tk.id DESC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const sumWhere = req.user.role === 'EMPLOYEE' ? 'WHERE requester_id = ?' : '';
  const sumParams = req.user.role === 'EMPLOYEE' ? [req.user.id] : [];
  const [[summary]] = await pool.query(
    `SELECT
       COUNT(CASE WHEN status IN ('Open','In Progress','Waiting on Employee') THEN 1 END) AS open_total,
       COUNT(CASE WHEN status IN ('Open','In Progress','Waiting on Employee') AND priority IN ('Critical','High') THEN 1 END) AS \`high_priority\`,
       COUNT(CASE WHEN status IN ('Open','In Progress','Waiting on Employee') AND sla_due_at < NOW() THEN 1 END) AS sla_breached,
       COUNT(CASE WHEN status IN ('Open','In Progress','Waiting on Employee') AND safety_severity = 'critical' THEN 1 END) AS safety_critical,
       COUNT(CASE WHEN status IN ('Resolved','Closed') THEN 1 END) AS resolved_total,
       COUNT(*) AS all_total
     FROM tickets ${sumWhere}`,
    sumParams
  );

  let mineCount = 0;
  let teamCount = 0;
  let unassignedCount = 0;
  if (req.user.role !== 'EMPLOYEE') {
    const [[scopeCounts]] = await pool.query(
      `SELECT
         COUNT(CASE WHEN assigned_owner_id = ? AND status IN ('Open','In Progress','Waiting on Employee') THEN 1 END) AS mine_count,
         COUNT(CASE WHEN assigned_team_id = ? AND status IN ('Open','In Progress','Waiting on Employee') THEN 1 END) AS team_count,
         COUNT(CASE WHEN assigned_owner_id IS NULL AND status IN ('Open','In Progress','Waiting on Employee') THEN 1 END) AS unassigned_count
       FROM tickets`,
      [req.user.id, req.user.team_id || 0]
    );
    mineCount = Number(scopeCounts.mine_count || 0);
    teamCount = Number(scopeCounts.team_count || 0);
    unassignedCount = Number(scopeCounts.unassigned_count || 0);
  }

  const total = Number(countRow?.total || 0);
  res.json({
    tickets: rows.map(decorateTicket),
    pagination: { total, page: pageNum, page_size: limit, total_pages: Math.max(1, Math.ceil(total / limit)) },
    summary: {
      open_total: Number(summary.open_total || 0),
      high_priority: Number(summary.high_priority || 0),
      sla_breached: Number(summary.sla_breached || 0),
      safety_critical: Number(summary.safety_critical || 0),
      resolved_total: Number(summary.resolved_total || 0),
      all_total: Number(summary.all_total || 0),
      mine_count: mineCount,
      team_count: teamCount,
      unassigned_count: unassignedCount,
    },
  });
}));

router.post('/', uploadAttachments.array('attachments', 4), asyncHandler(async (req, res) => {
  const parsed = createTicketSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, 'Please fill subject (4+ chars), description (8+ chars), and requester team.', 'VALIDATION_ERROR');
  const input = parsed.data;
  const baseline = runRuleBasedTriage({ subject: input.subject, description: input.description, requesterTeam: input.requester_team, locale: input.locale });

  const safety = baseline.safety;
  const finalCategory = safety.flagged && safety.severity === 'critical' && safety.recommendedCategory ? safety.recommendedCategory : (input.category || baseline.category);
  const finalPriority = safety.flagged && safety.forcePriority ? safety.forcePriority : (input.priority || baseline.priority);
  const categoryReason = input.category_reason && input.category_reason.length >= 6 ? input.category_reason : baseline.category_reason;
  const priorityReason = safety.flagged ? baseline.priority_reason : (input.priority_reason && input.priority_reason.length >= 6 ? input.priority_reason : baseline.priority_reason);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    let [[team]] = await conn.query('SELECT * FROM teams WHERE category_key = ? LIMIT 1', [finalCategory]);
    if (!team) {
      const [[catRow]] = await conn.query('SELECT default_team_id FROM categories WHERE code = ? LIMIT 1', [finalCategory]);
      if (catRow?.default_team_id) {
        [[team]] = await conn.query('SELECT * FROM teams WHERE id = ? LIMIT 1', [catRow.default_team_id]);
      }
    }
    if (!team) {
      [[team]] = await conn.query("SELECT * FROM teams WHERE category_key = 'General' LIMIT 1");
    }
    const [candidates] = await conn.query(
      `SELECT u.id, COUNT(tk.id) AS active_count FROM users u
         LEFT JOIN tickets tk ON tk.assigned_owner_id = u.id AND tk.status IN ('Open','In Progress','Waiting on Employee')
        WHERE u.team_id = ? AND u.role = 'AGENT' AND u.is_active = 1 GROUP BY u.id ORDER BY active_count ASC, u.id ASC LIMIT 1`,
      [team.id]
    );
    const assignedOwner = candidates[0] || null;
    const [recentAll] = await conn.query('SELECT id, ticket_code, subject, description, category, status, priority FROM tickets ORDER BY created_at DESC LIMIT 40');
    const [kbAll] = await pool.query('SELECT id, article_code, title, title_hi, category, tags, summary, summary_hi FROM kb_articles');
    const dupMatches = findSimilarTickets(`${input.subject} ${input.description}`, recentAll, { category: finalCategory, limit: 3 });
    const kbMatches = findMatchingKbArticles(`${input.subject} ${input.description}`, kbAll, { category: finalCategory, limit: 3 });

    const pipeline = buildPipelineTrace({
      safety, category: finalCategory, priority: finalPriority, categoryReason, priorityReason,
      matchedSignals: baseline.matched_signals, matchStrength: baseline.match_strength,
      duplicates: dupMatches, kbMatches, engine: input.ai_engine,
    });

    const ticketCode = await nextTicketCode(conn);
    const slaDue = addHours(new Date(), computeSlaHours(team, finalPriority));
    const autoEscalate = safety.flagged && safety.severity === 'critical';

    const [ins] = await conn.query(
      `INSERT INTO tickets (
         ticket_code, subject, description, requester_id, requester_team,
         category, priority, priority_reason, classification_reason, matched_signals_json, pipeline_trace_json,
         ai_engine, source, safety_flag, safety_severity, safety_summary, safety_guidance_json,
         root_cause_topic, status, assigned_team_id, assigned_owner_id,
         sla_due_at, escalated, escalated_at, escalation_reason
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?, ?, ?, ?, ?, ?)`,
      [
        ticketCode, input.subject, input.description, req.user.id, input.requester_team,
        finalCategory, finalPriority, priorityReason, categoryReason,
        JSON.stringify(baseline.matched_signals), JSON.stringify(pipeline),
        input.ai_engine, input.source, safety.flag, safety.severity, safety.summaryEn,
        JSON.stringify(safety.guidanceEn), detectRootCauseTopic(`${input.subject} ${input.description}`),
        team.id, assignedOwner?.id || null, slaDue, autoEscalate ? 1 : 0, autoEscalate ? new Date() : null, autoEscalate ? safety.escalationNote : null,
      ]
    );
    const ticketId = ins.insertId;

    if (Array.isArray(req.files) && req.files.length) {
      for (const f of req.files) {
        await conn.query(
          'INSERT INTO attachments (ticket_id, message_id, uploaded_by, original_name, stored_name, mime_type, size_bytes) VALUES (?, NULL, ?, ?, ?, ?, ?)',
          [ticketId, req.user.id, f.originalname.slice(0, 255), f.filename, f.mimetype, f.size]
        );
      }
      await logAudit(conn, { ticketId, actorId: req.user.id, action: 'attachment_added', fieldName: 'attachments', newValue: `${req.files.length} file(s) attached` });
    }

    await logAudit(conn, { ticketId, actorId: req.user.id, action: 'ticket_created', fieldName: 'status', newValue: 'Open', note: `Routed to ${finalCategory} / ${finalPriority} (${input.ai_engine})` });

    if (autoEscalate) {
      await logAudit(conn, { ticketId, actorId: null, action: 'safety_escalated', fieldName: 'safety_flag', newValue: safety.flag, note: safety.escalationNote });
      await notifyAdminsAndTeam(conn, { teamId: team.id, ticketId, type: 'safety_escalation', title: `Safety Escalation: ${ticketCode}`, titleHi: `सुरक्षा एस्केलेशन: ${ticketCode}`, body: safety.summaryEn, bodyHi: safety.summaryHi });
    } else if (assignedOwner) {
      await createNotification(conn, { userId: assignedOwner.id, ticketId, type: 'assignment', title: `Assigned: ${ticketCode}`, titleHi: `सौंपा गया: ${ticketCode}`, body: `${input.subject} (${finalPriority})`, bodyHi: `${input.subject} (${finalPriority})` });
    } else {
      await logAudit(conn, { ticketId, actorId: null, action: 'unassigned_queue_alert', fieldName: 'assigned_owner', newValue: 'Unassigned', note: `No active agent in ${team.name} — notified Admin queue.` });
      await notifyAdminsAndTeam(conn, {
        teamId: team.id,
        ticketId,
        type: 'assignment',
        title: `Unassigned in ${team.name}: ${ticketCode}`,
        titleHi: `${team.name_hi || team.name} में असौंपा टिकट: ${ticketCode}`,
        body: `${input.subject} (${finalPriority}) — needs agent assignment`,
        bodyHi: `${input.subject} (${finalPriority}) — एजेंट असाइन करना आवश्यक`,
      });
    }

    await conn.query(
      'INSERT INTO ai_interactions (user_id, ticket_id, feature, engine, language, input_excerpt, output_json, deflected) VALUES (?, ?, \'triage\', ?, ?, ?, ?, 0)',
      [req.user.id, ticketId, input.ai_engine === 'gemini' ? 'gemini' : 'fallback', input.locale, input.subject.slice(0, 250), JSON.stringify({ category: finalCategory, priority: finalPriority, safety: safety.flag })]
    );

    await conn.commit();
    const created = await loadTicketOrThrow(ticketId, req.user);
    emitPortalEvent(
      'ticket_created',
      {
        ticket_id: ticketId,
        ticket_code: ticketCode,
        category: finalCategory,
        priority: finalPriority,
        team_id: team.id,
        team_name: team.name,
        assigned_owner_id: assignedOwner?.id || null,
        safety_severity: safety.severity,
      },
      { ticketRequesterId: req.user.id }
    );
    res.status(201).json({ ticket: decorateTicket(created) });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}));

router.patch('/bulk', requireRole('AGENT', 'ADMIN'), requirePermission('tickets.assign'), asyncHandler(async (req, res) => {
  const parsed = bulkUpdateSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, 'Invalid bulk update payload.', 'VALIDATION_ERROR');
  const { ticket_ids, status, priority, assigned_team_id, assigned_owner_id } = parsed.data;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    let updatedCount = 0;
    for (const id of ticket_ids) {
      const [rows] = await conn.query('SELECT * FROM tickets WHERE id = ? LIMIT 1', [id]);
      if (!rows.length) continue;
      const prev = rows[0];
      const sets = [];
      const vals = [];
      if (status && status !== prev.status) {
        sets.push('status = ?'); vals.push(status);
        if (status === 'Resolved' && !prev.resolved_at) sets.push('resolved_at = NOW()');
        if (status === 'Closed' && !prev.closed_at) { sets.push('closed_at = NOW()'); if (!prev.resolved_at) sets.push('resolved_at = NOW()'); }
        await logAudit(conn, { ticketId: id, actorId: req.user.id, action: 'bulk_update', fieldName: 'status', oldValue: prev.status, newValue: status });
      }
      if (priority && priority !== prev.priority) { sets.push('priority = ?'); vals.push(priority); await logAudit(conn, { ticketId: id, actorId: req.user.id, action: 'bulk_update', fieldName: 'priority', oldValue: prev.priority, newValue: priority }); }
      if (assigned_team_id && Number(assigned_team_id) !== Number(prev.assigned_team_id)) { sets.push('assigned_team_id = ?'); vals.push(assigned_team_id); }
      if (assigned_owner_id !== undefined && Number(assigned_owner_id || 0) !== Number(prev.assigned_owner_id || 0)) { sets.push('assigned_owner_id = ?'); vals.push(assigned_owner_id); }
      if (sets.length) { await conn.query(`UPDATE tickets SET ${sets.join(', ')} WHERE id = ?`, [...vals, id]); updatedCount += 1; }
    }
    await conn.commit();
    emitPortalEvent('tickets_bulk_updated', { ticket_ids, updated_count: updatedCount }, { staffOnly: false });
    res.json({ ok: true, updated_count: updatedCount });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}));

router.get('/attachments/:attachmentId', asyncHandler(async (req, res) => {
  const [rows] = await pool.query('SELECT a.*, tk.requester_id FROM attachments a JOIN tickets tk ON tk.id = a.ticket_id WHERE a.id = ? LIMIT 1', [req.params.attachmentId]);
  if (!rows.length) throw new AppError(404, 'Attachment not found.', 'NOT_FOUND');
  const att = rows[0];
  if (req.user.role === 'EMPLOYEE' && Number(att.requester_id) !== Number(req.user.id)) throw new AppError(403, 'Forbidden.', 'FORBIDDEN');
  const filePath = path.join(env.uploadsDir, path.basename(att.stored_name));
  if (!fs.existsSync(filePath)) throw new AppError(404, 'File missing.', 'FILE_MISSING');
  res.setHeader('Content-Type', att.mime_type);
  const disp = att.mime_type.startsWith('image/') || att.mime_type === 'application/pdf' ? 'inline' : 'attachment';
  res.setHeader('Content-Disposition', `${disp}; filename="${encodeURIComponent(att.original_name)}"`);
  fs.createReadStream(filePath).pipe(res);
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const ticket = await loadTicketOrThrow(req.params.id, req.user);
  const isEmployee = req.user.role === 'EMPLOYEE';
  const [messages] = await pool.query(
    `SELECT m.*, u.name AS sender_name, u.role AS sender_role FROM ticket_messages m JOIN users u ON u.id = m.sender_id
      WHERE m.ticket_id = ? ${isEmployee ? 'AND m.is_internal = 0' : ''} ORDER BY m.created_at ASC, m.id ASC`,
    [ticket.id]
  );
  const [attachments] = await pool.query(
    `SELECT a.id, a.ticket_id, a.message_id, a.original_name, a.mime_type, a.size_bytes, a.created_at, u.name AS uploaded_by_name
       FROM attachments a JOIN users u ON u.id = a.uploaded_by WHERE a.ticket_id = ? ORDER BY a.created_at ASC`,
    [ticket.id]
  );
  const [audit] = await pool.query(
    `SELECT al.*, u.name AS actor_name, u.role AS actor_role FROM audit_logs al LEFT JOIN users u ON u.id = al.actor_id
      WHERE al.ticket_id = ? ${isEmployee ? "AND al.action NOT IN ('internal_note_added','ai_resolution_analyzed')" : ''} ORDER BY al.created_at DESC, al.id DESC`,
    [ticket.id]
  );
  const [candidates] = await pool.query('SELECT id, ticket_code, subject, description, category, status, priority FROM tickets WHERE id <> ? ORDER BY created_at DESC LIMIT 60', [ticket.id]);
  const [kbAll] = await pool.query('SELECT id, article_code, title, title_hi, category, tags, summary, summary_hi FROM kb_articles');
  const similar = findSimilarTickets(`${ticket.subject} ${ticket.description}`, candidates, { excludeId: ticket.id, category: ticket.category, limit: 3 });
  const kbSugs = findMatchingKbArticles(`${ticket.subject} ${ticket.description}`, kbAll, { category: ticket.category, limit: 3 });
  const safety = evaluateSafetySentinel(`${ticket.subject} ${ticket.description}`, req.user.preferred_locale || 'en');

  const dec = decorateTicket(ticket);
  if (!dec.pipeline_trace?.length) {
    dec.pipeline_trace = buildPipelineTrace({
      safety, category: ticket.category, priority: ticket.priority,
      categoryReason: ticket.classification_reason, priorityReason: ticket.priority_reason,
      matchedSignals: dec.matched_signals, matchStrength: safety.flagged ? 'rule-override' : (dec.matched_signals.length >= 2 ? 'strong' : 'moderate'),
      duplicates: similar, kbMatches: kbSugs, engine: ticket.ai_engine,
    });
  }

  res.json({
    ticket: dec,
    safety,
    messages: messages.map((m) => ({ ...m, is_internal: Boolean(m.is_internal), is_ai_drafted: Boolean(m.is_ai_drafted), attachments: attachments.filter((a) => Number(a.message_id) === Number(m.id)) })),
    ticket_attachments: attachments.filter((a) => a.message_id === null),
    audit_logs: audit,
    similar_tickets: similar,
    kb_suggestions: kbSugs,
  });
}));

router.patch('/:id', requireRole('AGENT', 'ADMIN'), requirePermission('tickets.assign'), asyncHandler(async (req, res) => {
  const parsed = updateTicketSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, 'Invalid update payload.', 'VALIDATION_ERROR');
  const prev = await loadTicketOrThrow(req.params.id, req.user);
  const d = parsed.data;
  if (d.escalated === true && !hasPermission(req.user, 'tickets.escalate')) {
    throw new AppError(403, 'Missing permission to escalate tickets.', 'PERMISSION_DENIED');
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const sets = [];
    const vals = [];
    if (d.status && d.status !== prev.status) {
      sets.push('status = ?'); vals.push(d.status);
      if (d.status === 'Resolved') sets.push('resolved_at = COALESCE(resolved_at, NOW())');
      if (d.status === 'Closed') sets.push('closed_at = COALESCE(closed_at, NOW()), resolved_at = COALESCE(resolved_at, NOW())');
      if (d.status === 'Open' || d.status === 'In Progress') sets.push('closed_at = NULL');
      await logAudit(conn, { ticketId: prev.id, actorId: req.user.id, action: 'status_changed', fieldName: 'status', oldValue: prev.status, newValue: d.status });
      await createNotification(conn, { userId: prev.requester_id, ticketId: prev.id, type: 'status', title: `${prev.ticket_code} → ${d.status}`, titleHi: `${prev.ticket_code} → ${d.status}`, body: d.status === 'Resolved' ? `Resolved — please confirm or reopen: ${prev.subject}` : prev.subject, bodyHi: d.status === 'Resolved' ? `हल हुआ — कृपया पुष्टि करें या पुनः खोलें: ${prev.subject}` : prev.subject });
    }
    if (d.priority && d.priority !== prev.priority) {
      const [[team]] = await conn.query('SELECT * FROM teams WHERE id = ?', [d.assigned_team_id || prev.assigned_team_id]);
      sets.push('priority = ?, sla_due_at = ?');
      vals.push(d.priority, addHours(prev.created_at, computeSlaHours(team, d.priority)));
      await logAudit(conn, { ticketId: prev.id, actorId: req.user.id, action: 'priority_changed', fieldName: 'priority', oldValue: prev.priority, newValue: d.priority });
      await createNotification(conn, { userId: prev.requester_id, ticketId: prev.id, type: 'status', title: `${prev.ticket_code} priority → ${d.priority}`, titleHi: `${prev.ticket_code} प्राथमिकता → ${d.priority}`, body: prev.subject, bodyHi: prev.subject });
    }
    if (d.category && d.category !== prev.category) {
      sets.push('category = ?'); vals.push(d.category);
      await logAudit(conn, { ticketId: prev.id, actorId: req.user.id, action: 'category_changed', fieldName: 'category', oldValue: prev.category, newValue: d.category });
    }
    if (d.assigned_team_id && Number(d.assigned_team_id) !== Number(prev.assigned_team_id)) {
      const [[nt]] = await conn.query('SELECT id, name FROM teams WHERE id = ?', [d.assigned_team_id]);
      if (!nt) throw new AppError(400, 'Team not found.', 'TEAM_NOT_FOUND');
      sets.push('assigned_team_id = ?'); vals.push(nt.id);
      await logAudit(conn, { ticketId: prev.id, actorId: req.user.id, action: 'team_reassigned', fieldName: 'assigned_team', oldValue: prev.team_name, newValue: nt.name });
      await notifyAdminsAndTeam(conn, { teamId: nt.id, excludeUserId: req.user.id, ticketId: prev.id, type: 'assignment', title: `Team handoff: ${prev.ticket_code}`, titleHi: `टीम हस्तांतरण: ${prev.ticket_code}`, body: `${prev.subject} → ${nt.name}`, bodyHi: `${prev.subject} → ${nt.name}` });
    }
    if (d.assigned_owner_id !== undefined && Number(d.assigned_owner_id || 0) !== Number(prev.assigned_owner_id || 0)) {
      let newName = 'Unassigned';
      if (d.assigned_owner_id !== null) {
        const [[ow]] = await conn.query("SELECT id, name FROM users WHERE id = ? AND role IN ('AGENT','ADMIN') AND is_active = 1", [d.assigned_owner_id]);
        if (!ow) throw new AppError(400, 'Invalid or inactive owner.', 'OWNER_NOT_FOUND');
        newName = ow.name;
        await createNotification(conn, { userId: ow.id, ticketId: prev.id, type: 'assignment', title: `Assigned: ${prev.ticket_code}`, titleHi: `सौंपा गया: ${prev.ticket_code}`, body: prev.subject, bodyHi: prev.subject });
      }
      sets.push('assigned_owner_id = ?'); vals.push(d.assigned_owner_id);
      await logAudit(conn, { ticketId: prev.id, actorId: req.user.id, action: 'owner_changed', fieldName: 'assigned_owner', oldValue: prev.owner_name || 'Unassigned', newValue: newName });
    }
    if (d.escalated === true && !prev.escalated) {
      sets.push('escalated = 1, escalated_at = NOW(), escalation_reason = ?');
      vals.push(d.escalation_reason || 'Manual escalation.');
      await logAudit(conn, { ticketId: prev.id, actorId: req.user.id, action: 'manual_escalation', fieldName: 'escalated', oldValue: 'false', newValue: 'true', note: d.escalation_reason || null });
      await notifyAdminsAndTeam(conn, { teamId: prev.assigned_team_id, excludeUserId: req.user.id, ticketId: prev.id, type: 'safety_escalation', title: `Escalated: ${prev.ticket_code}`, titleHi: `एस्केलेट: ${prev.ticket_code}`, body: d.escalation_reason || prev.subject, bodyHi: d.escalation_reason || prev.subject });
    }
    if (sets.length) await conn.query(`UPDATE tickets SET ${sets.join(', ')} WHERE id = ?`, [...vals, prev.id]);
    await conn.commit();
    emitPortalEvent('ticket_updated', { ticket_id: prev.id, ticket_code: prev.ticket_code, changes: d }, { ticketRequesterId: prev.requester_id });
    res.json({ ticket: decorateTicket(await loadTicketOrThrow(prev.id, req.user)) });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}));

router.post('/:id/messages', uploadAttachments.array('attachments', 4), asyncHandler(async (req, res) => {
  const parsed = messageSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, 'Message cannot be empty.', 'VALIDATION_ERROR');
  const ticket = await loadTicketOrThrow(req.params.id, req.user);
  const { body, is_internal, is_ai_drafted, resolve_on_send } = parsed.data;
  const finalInternal = req.user.role === 'EMPLOYEE' ? false : Boolean(is_internal);
  if (finalInternal && !hasPermission(req.user, 'tickets.internal_notes')) {
    throw new AppError(403, 'Missing permission to post internal notes.', 'PERMISSION_DENIED');
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [ins] = await conn.query(
      'INSERT INTO ticket_messages (ticket_id, sender_id, body, is_internal, is_ai_drafted) VALUES (?, ?, ?, ?, ?)',
      [ticket.id, req.user.id, body, finalInternal ? 1 : 0, is_ai_drafted ? 1 : 0]
    );
    if (Array.isArray(req.files) && req.files.length) {
      for (const f of req.files) {
        await conn.query(
          'INSERT INTO attachments (ticket_id, message_id, uploaded_by, original_name, stored_name, mime_type, size_bytes) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [ticket.id, ins.insertId, req.user.id, f.originalname.slice(0, 255), f.filename, f.mimetype, f.size]
        );
      }
      await logAudit(conn, { ticketId: ticket.id, actorId: req.user.id, action: 'attachment_added', fieldName: 'attachments', newValue: `${req.files.length} file(s)` });
    }
    await logAudit(conn, { ticketId: ticket.id, actorId: req.user.id, action: finalInternal ? 'internal_note_added' : (is_ai_drafted ? 'ai_draft_reply_sent' : 'reply_added'), fieldName: 'conversation', newValue: req.user.name });

    if (resolve_on_send && req.user.role !== 'EMPLOYEE' && !finalInternal) {
      await conn.query("UPDATE tickets SET status = 'Resolved', resolved_at = COALESCE(resolved_at, NOW()) WHERE id = ?", [ticket.id]);
      await logAudit(conn, { ticketId: ticket.id, actorId: req.user.id, action: 'status_changed', fieldName: 'status', oldValue: ticket.status, newValue: 'Resolved' });
      await createNotification(conn, { userId: ticket.requester_id, ticketId: ticket.id, type: 'status', title: `${ticket.ticket_code} → Resolved`, titleHi: `${ticket.ticket_code} → हल हुआ`, body: `Please confirm resolution or reopen: ${ticket.subject}`, bodyHi: `कृपया पुष्टि करें या पुनः खोलें: ${ticket.subject}` });
    } else if (!finalInternal && req.user.role === 'EMPLOYEE' && ticket.status === 'Waiting on Employee') {
      await conn.query("UPDATE tickets SET status = 'In Progress' WHERE id = ?", [ticket.id]);
      await logAudit(conn, { ticketId: ticket.id, actorId: req.user.id, action: 'status_changed', fieldName: 'status', oldValue: 'Waiting on Employee', newValue: 'In Progress', note: 'Employee replied' });
    } else {
      await conn.query('UPDATE tickets SET updated_at = NOW() WHERE id = ?', [ticket.id]);
    }

    if (!finalInternal) {
      if (req.user.role === 'EMPLOYEE') {
        if (ticket.assigned_owner_id) {
          await createNotification(conn, { userId: ticket.assigned_owner_id, ticketId: ticket.id, type: 'reply', title: `Employee reply on ${ticket.ticket_code}`, titleHi: `${ticket.ticket_code} पर कर्मचारी का उत्तर`, body: `${req.user.name}: ${body.slice(0, 120)}`, bodyHi: `${req.user.name}: ${body.slice(0, 120)}` });
        } else {
          await notifyAdminsAndTeam(conn, { teamId: ticket.assigned_team_id, excludeUserId: req.user.id, ticketId: ticket.id, type: 'reply', title: `Reply on unassigned ${ticket.ticket_code}`, titleHi: `असौंपे ${ticket.ticket_code} पर उत्तर`, body: `${req.user.name}: ${body.slice(0, 120)}`, bodyHi: `${req.user.name}: ${body.slice(0, 120)}` });
        }
      } else {
        await createNotification(conn, { userId: ticket.requester_id, ticketId: ticket.id, type: 'reply', title: `Support reply on ${ticket.ticket_code}`, titleHi: `${ticket.ticket_code} पर सपोर्ट का उत्तर`, body: `${req.user.name}: ${body.slice(0, 120)}`, bodyHi: `${req.user.name}: ${body.slice(0, 120)}` });
      }
    }
    await conn.commit();
    // Internal notes MUST only broadcast to staff (AGENT/ADMIN), never employees
    emitPortalEvent(
      'message_created',
      { ticket_id: ticket.id, ticket_code: ticket.ticket_code, message_id: ins.insertId, is_internal: finalInternal, sender_role: req.user.role },
      finalInternal ? { staffOnly: true } : { ticketRequesterId: ticket.requester_id }
    );
    res.status(201).json({ ok: true, message_id: ins.insertId });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}));

router.post('/:id/confirm-resolution', asyncHandler(async (req, res) => {
  const ticket = await loadTicketOrThrow(req.params.id, req.user);
  if (Number(ticket.requester_id) !== Number(req.user.id)) {
    throw new AppError(403, 'Only the ticket requester can confirm resolution.', 'FORBIDDEN');
  }
  if (ticket.status !== 'Resolved') {
    throw new AppError(400, 'Ticket must be in Resolved state before confirmation.', 'INVALID_STATE');
  }
  const rating = req.body?.rating ? Math.min(5, Math.max(1, Number(req.body.rating))) : null;
  const comment = req.body?.comment ? String(req.body.comment).trim().slice(0, 400) : null;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      `UPDATE tickets SET status = 'Closed', employee_confirmed_at = NOW(), closed_at = COALESCE(closed_at, NOW()),
              csat_rating = COALESCE(?, csat_rating), csat_comment = COALESCE(?, csat_comment) WHERE id = ?`,
      [rating, comment, ticket.id]
    );
    await logAudit(conn, {
      ticketId: ticket.id, actorId: req.user.id, action: 'resolution_confirmed',
      fieldName: 'status', oldValue: 'Resolved', newValue: 'Closed',
      note: rating ? `Confirmed & rated ${rating}/5` : 'Confirmed by employee',
    });
    if (ticket.assigned_owner_id) {
      await createNotification(conn, {
        userId: ticket.assigned_owner_id, ticketId: ticket.id, type: 'status',
        title: `Confirmed closed: ${ticket.ticket_code}`, titleHi: `समाधान पुष्टि: ${ticket.ticket_code}`,
        body: `${req.user.name} confirmed the issue is resolved${rating ? ` (${rating}/5)` : ''}.`,
        bodyHi: `${req.user.name} ने समाधान की पुष्टि की${rating ? ` (${rating}/5)` : ''}।`,
      });
    }
    await conn.commit();
    emitPortalEvent('ticket_updated', { ticket_id: ticket.id, ticket_code: ticket.ticket_code, status: 'Closed', confirmed: true }, { ticketRequesterId: ticket.requester_id });
    res.json({ ok: true, ticket: decorateTicket(await loadTicketOrThrow(ticket.id, req.user)) });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}));

router.post('/:id/reopen', asyncHandler(async (req, res) => {
  const ticket = await loadTicketOrThrow(req.params.id, req.user);
  if (Number(ticket.requester_id) !== Number(req.user.id)) {
    throw new AppError(403, 'Only the ticket requester can reopen this ticket.', 'FORBIDDEN');
  }
  if (!['Resolved', 'Closed'].includes(ticket.status)) {
    throw new AppError(400, 'Only Resolved or Closed tickets can be reopened.', 'INVALID_STATE');
  }
  const reason = String(req.body?.reason || '').trim();
  if (reason.length < 4) throw new AppError(400, 'Please explain what is still unresolved (4+ chars).', 'VALIDATION_ERROR');
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      `UPDATE tickets SET status = 'In Progress', closed_at = NULL, employee_confirmed_at = NULL, reopen_count = reopen_count + 1 WHERE id = ?`,
      [ticket.id]
    );
    await conn.query(
      'INSERT INTO ticket_messages (ticket_id, sender_id, body, is_internal, is_ai_drafted) VALUES (?, ?, ?, 0, 0)',
      [ticket.id, req.user.id, `[Reopened] ${reason}`]
    );
    await logAudit(conn, {
      ticketId: ticket.id, actorId: req.user.id, action: 'ticket_reopened',
      fieldName: 'status', oldValue: ticket.status, newValue: 'In Progress', note: reason.slice(0, 200),
    });
    if (ticket.assigned_owner_id) {
      await createNotification(conn, {
        userId: ticket.assigned_owner_id, ticketId: ticket.id, type: 'status',
        title: `Reopened: ${ticket.ticket_code}`, titleHi: `पुनः खोला गया: ${ticket.ticket_code}`,
        body: `${req.user.name}: ${reason.slice(0, 120)}`, bodyHi: `${req.user.name}: ${reason.slice(0, 120)}`,
      });
    } else {
      await notifyAdminsAndTeam(conn, {
        teamId: ticket.assigned_team_id, ticketId: ticket.id, type: 'status',
        title: `Reopened: ${ticket.ticket_code}`, titleHi: `पुनः खोला गया: ${ticket.ticket_code}`,
        body: `${req.user.name}: ${reason.slice(0, 120)}`, bodyHi: `${req.user.name}: ${reason.slice(0, 120)}`,
      });
    }
    await conn.commit();
    emitPortalEvent('ticket_updated', { ticket_id: ticket.id, ticket_code: ticket.ticket_code, status: 'In Progress', reopened: true }, { ticketRequesterId: ticket.requester_id });
    res.json({ ok: true, ticket: decorateTicket(await loadTicketOrThrow(ticket.id, req.user)) });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}));

router.post('/:id/csat', asyncHandler(async (req, res) => {
  const parsed = csatSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, 'Rating must be 1–5.', 'VALIDATION_ERROR');
  const ticket = await loadTicketOrThrow(req.params.id, req.user);
  if (Number(ticket.requester_id) !== Number(req.user.id)) throw new AppError(403, 'Only requester can rate.', 'FORBIDDEN');
  await pool.query('UPDATE tickets SET csat_rating = ?, csat_comment = ? WHERE id = ?', [parsed.data.rating, parsed.data.comment || null, ticket.id]);
  await logAudit(pool, { ticketId: ticket.id, actorId: req.user.id, action: 'csat_submitted', fieldName: 'csat_rating', newValue: `${parsed.data.rating}/5` });
  res.json({ ok: true });
}));

router.post('/:id/ai-resolve', requireRole('AGENT', 'ADMIN'), requirePermission('tickets.ai_resolve'), asyncHandler(async (req, res) => {
  const locale = req.body?.locale === 'hi' ? 'hi' : (req.user.preferred_locale || 'en');
  const ticket = await loadTicketOrThrow(req.params.id, req.user);
  const [messages] = await pool.query(
    'SELECT m.*, u.name AS sender_name, u.role AS sender_role FROM ticket_messages m JOIN users u ON u.id = m.sender_id WHERE m.ticket_id = ? ORDER BY m.created_at ASC, m.id ASC',
    [ticket.id]
  );
  const [kbArticles] = await pool.query('SELECT * FROM kb_articles');
  const analysis = await runContextAwareResolution({ ticket, messages, kbArticles, locale });

  await pool.query(
    `INSERT INTO ai_interactions (user_id, ticket_id, feature, engine, model_used, latency_ms, language, input_excerpt, output_json, deflected)
     VALUES (?, ?, 'context_resolution', ?, ?, ?, ?, ?, ?, 0)`,
    [req.user.id, ticket.id, analysis.engine, analysis.model_used, analysis.latency_ms, locale, ticket.subject.slice(0, 250), JSON.stringify({ steps: analysis.agent_steps_attempted, next: analysis.next_best_action })]
  );
  await logAudit(pool, { ticketId: ticket.id, actorId: req.user.id, action: 'ai_resolution_analyzed', fieldName: 'ai_engine', newValue: analysis.engine, note: `${messages.length} msg(s), ${analysis.agent_steps_attempted.length} attempted step(s)` });
  res.json(analysis);
}));

export default router;
