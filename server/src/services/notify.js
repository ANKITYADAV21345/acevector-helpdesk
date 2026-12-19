import { pool } from '../db/pool.js';
import { emitPortalEvent } from './events.js';

/** Strictly in-app simulated notifications — ZERO real emails sent. */
export async function createNotification(conn, { userId, ticketId = null, type, title, titleHi, body, bodyHi }) {
  const executor = conn || pool;
  const [ins] = await executor.query(
    `INSERT INTO notifications (user_id, ticket_id, type, title, title_hi, body, body_hi)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      ticketId,
      type,
      String(title).slice(0, 180),
      String(titleHi || title).slice(0, 200),
      String(body).slice(0, 360),
      String(bodyHi || body).slice(0, 380),
    ]
  );
  emitPortalEvent(
    'notification',
    { id: ins.insertId, ticket_id: ticketId, type, title: String(title).slice(0, 180) },
    { userIds: [userId] }
  );
}

export async function notifyAdminsAndTeam(conn, { teamId = null, excludeUserId = null, ticketId = null, type, title, titleHi, body, bodyHi }) {
  const executor = conn || pool;
  const params = [];
  let sql = `SELECT DISTINCT id FROM users WHERE is_active = 1 AND (role = 'ADMIN'`;
  if (teamId) {
    sql += ` OR (role = 'AGENT' AND team_id = ?)`;
    params.push(teamId);
  }
  sql += `)`;
  const [rows] = await executor.query(sql, params);
  for (const row of rows) {
    if (excludeUserId && Number(row.id) === Number(excludeUserId)) continue;
    await createNotification(executor, { userId: row.id, ticketId, type, title, titleHi, body, bodyHi });
  }
}
