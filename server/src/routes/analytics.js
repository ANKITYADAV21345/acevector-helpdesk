import { Router } from 'express';
import { pool } from '../db/pool.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';
import { buildRootCauseRadar } from '../services/aiEngines.js';

const router = Router();
router.use(authenticate);

function resolveRange(key) {
  if (key === '7d') return { sql: 'AND tk.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)', aiSql: 'AND created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)' };
  if (key === '14d') return { sql: 'AND tk.created_at >= DATE_SUB(NOW(), INTERVAL 14 DAY)', aiSql: 'AND created_at >= DATE_SUB(NOW(), INTERVAL 14 DAY)' };
  if (key === '30d') return { sql: 'AND tk.created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)', aiSql: 'AND created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)' };
  return { sql: '', aiSql: '' };
}

router.get('/', requirePermission('analytics.view'), asyncHandler(async (req, res) => {
  const rangeKey = String(req.query.range || 'all');
  const range = resolveRange(rangeKey);

  const [[kpis]] = await pool.query(
    `SELECT
       COUNT(*) AS total_tickets,
       COUNT(CASE WHEN tk.status IN ('Open','In Progress','Waiting on Employee') THEN 1 END) AS open_tickets,
       COUNT(CASE WHEN tk.status IN ('Resolved','Closed') THEN 1 END) AS resolved_tickets,
       COUNT(CASE WHEN tk.status IN ('Open','In Progress','Waiting on Employee') AND tk.sla_due_at < NOW() THEN 1 END) AS sla_breached_open,
       COUNT(CASE WHEN tk.safety_severity = 'critical' THEN 1 END) AS safety_critical_total,
       COUNT(CASE WHEN tk.escalated = 1 THEN 1 END) AS escalated_total,
       ROUND(AVG(CASE WHEN tk.resolved_at IS NOT NULL THEN TIMESTAMPDIFF(MINUTE, tk.created_at, tk.resolved_at) / 60 END), 1) AS avg_resolution_hours,
       ROUND(AVG(tk.csat_rating), 2) AS avg_csat,
       COUNT(tk.csat_rating) AS csat_count,
       COUNT(CASE
         WHEN tk.status IN ('Resolved','Closed') AND tk.resolved_at <= tk.sla_due_at THEN 1
         WHEN tk.status IN ('Open','In Progress','Waiting on Employee') AND NOW() <= tk.sla_due_at THEN 1
       END) AS sla_compliant_count
     FROM tickets tk WHERE 1=1 ${range.sql}`
  );

  const [[aiStats]] = await pool.query(
    `SELECT
       COUNT(*) AS total_interactions,
       COUNT(CASE WHEN engine = 'gemini' THEN 1 END) AS gemini_count,
       COUNT(CASE WHEN engine = 'fallback' THEN 1 END) AS fallback_count,
       COUNT(CASE WHEN feature = 'kb_assistant' THEN 1 END) AS assistant_queries,
       COUNT(CASE WHEN feature = 'kb_assistant' AND deflected = 1 THEN 1 END) AS deflected_queries
     FROM ai_interactions WHERE 1=1 ${range.aiSql}`
  );

  const [byCategory] = await pool.query(
    `SELECT tk.category, COUNT(*) AS count,
            COUNT(CASE WHEN tk.status IN ('Open','In Progress','Waiting on Employee') THEN 1 END) AS open_count
       FROM tickets tk WHERE 1=1 ${range.sql} GROUP BY tk.category ORDER BY count DESC`
  );
  const [byPriority] = await pool.query(
    `SELECT tk.priority, COUNT(*) AS count FROM tickets tk WHERE 1=1 ${range.sql}
      GROUP BY tk.priority ORDER BY FIELD(tk.priority, 'Critical','High','Medium','Low')`
  );
  const [bySource] = await pool.query(`SELECT tk.source, COUNT(*) AS count FROM tickets tk WHERE 1=1 ${range.sql} GROUP BY tk.source ORDER BY count DESC`);
  const [dailyTrend] = await pool.query(
    `SELECT DATE_FORMAT(tk.created_at, '%Y-%m-%d') AS day, COUNT(*) AS created,
            COUNT(CASE WHEN tk.status IN ('Resolved','Closed') THEN 1 END) AS resolved
       FROM tickets tk WHERE 1=1 ${range.sql} GROUP BY day ORDER BY day ASC`
  );
  const [agentPerformance] = await pool.query(
    `SELECT u.id, u.name, t.name AS team_name,
            COUNT(CASE WHEN tk.status IN ('Open','In Progress','Waiting on Employee') THEN 1 END) AS open_count,
            COUNT(CASE WHEN tk.status IN ('Resolved','Closed') THEN 1 END) AS resolved_count,
            ROUND(AVG(CASE WHEN tk.resolved_at IS NOT NULL THEN TIMESTAMPDIFF(MINUTE, tk.created_at, tk.resolved_at) / 60 END), 1) AS avg_hours,
            ROUND(AVG(tk.csat_rating), 2) AS avg_csat
       FROM users u LEFT JOIN teams t ON t.id = u.team_id LEFT JOIN tickets tk ON tk.assigned_owner_id = u.id ${range.sql}
      WHERE u.role = 'AGENT' GROUP BY u.id, u.name, t.name ORDER BY resolved_count DESC, open_count DESC`
  );
  const [recentSweeps] = await pool.query(
    `SELECT es.*, u.name AS actor_name FROM escalation_sweeps es LEFT JOIN users u ON u.id = es.triggered_by ORDER BY es.created_at DESC LIMIT 5`
  );

  const total = Number(kpis.total_tickets || 0);
  const asst = Number(aiStats.assistant_queries || 0);
  res.json({
    range: rangeKey,
    data_source: 'live_mysql',
    kpis: {
      total_tickets: total,
      open_tickets: Number(kpis.open_tickets || 0),
      resolved_tickets: Number(kpis.resolved_tickets || 0),
      sla_breached_open: Number(kpis.sla_breached_open || 0),
      sla_compliance_pct: total > 0 ? Math.round((Number(kpis.sla_compliant_count || 0) / total) * 100) : 100,
      safety_critical_total: Number(kpis.safety_critical_total || 0),
      escalated_total: Number(kpis.escalated_total || 0),
      avg_resolution_hours: kpis.avg_resolution_hours == null ? null : Number(kpis.avg_resolution_hours),
      avg_csat: kpis.avg_csat == null ? null : Number(kpis.avg_csat),
      csat_count: Number(kpis.csat_count || 0),
      ai_total_interactions: Number(aiStats.total_interactions || 0),
      ai_gemini_count: Number(aiStats.gemini_count || 0),
      ai_fallback_count: Number(aiStats.fallback_count || 0),
      ai_deflection_pct: asst > 0 ? Math.round((Number(aiStats.deflected_queries || 0) / asst) * 100) : 0,
    },
    by_category: byCategory,
    by_priority: byPriority,
    by_source: bySource,
    daily_trend: dailyTrend,
    agent_performance: agentPerformance,
    recent_sweeps: recentSweeps,
  });
}));

router.get('/root-cause-radar', requirePermission('radar.view'), asyncHandler(async (req, res) => {
  const locale = req.query.locale === 'hi' ? 'hi' : (req.user.preferred_locale || 'en');
  const [tickets] = await pool.query(
    `SELECT id, ticket_code, subject, category, priority, status, requester_team,
            root_cause_topic, safety_severity, escalated, created_at FROM tickets ORDER BY created_at DESC`
  );
  res.json(buildRootCauseRadar(tickets, locale));
}));

router.get('/export-csv', requirePermission('analytics.view'), asyncHandler(async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT tk.ticket_code, tk.subject, tk.requester_team, req_u.name AS requester_name,
            tk.category, tk.priority, tk.status, tm.name AS assigned_team,
            COALESCE(own_u.name, 'Unassigned') AS owner_name, tk.ai_engine,
            tk.safety_severity, tk.escalated, tk.csat_rating, tk.sla_due_at, tk.created_at, tk.resolved_at
       FROM tickets tk JOIN users req_u ON req_u.id = tk.requester_id
       JOIN teams tm ON tm.id = tk.assigned_team_id LEFT JOIN users own_u ON own_u.id = tk.assigned_owner_id
      ORDER BY tk.created_at DESC`
  );
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const headers = ['ticket_code', 'subject', 'requester_team', 'requester_name', 'category', 'priority', 'status', 'assigned_team', 'owner_name', 'ai_engine', 'safety_severity', 'escalated', 'csat_rating', 'sla_due_at', 'created_at', 'resolved_at'];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="acevector-tickets-report.csv"');
  res.send([headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\n'));
}));

export default router;
