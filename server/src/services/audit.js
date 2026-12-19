import { pool } from '../db/pool.js';

export async function logAudit(conn, { ticketId, actorId = null, action, fieldName = null, oldValue = null, newValue = null, note = null }) {
  const executor = conn || pool;
  await executor.query(
    `INSERT INTO audit_logs (ticket_id, actor_id, action, field_name, old_value, new_value, note)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      ticketId,
      actorId,
      action,
      fieldName,
      oldValue == null ? null : String(oldValue).slice(0, 255),
      newValue == null ? null : String(newValue).slice(0, 255),
      note == null ? null : String(note).slice(0, 255),
    ]
  );
}

export async function logSystemAudit(conn, { actorId = null, scope, entityType, entityId = null, action, summary, oldValue = null, newValue = null }) {
  const executor = conn || pool;
  await executor.query(
    `INSERT INTO system_audit_logs (actor_id, scope, entity_type, entity_id, action, summary, old_value, new_value)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      actorId,
      String(scope).slice(0, 32),
      String(entityType).slice(0, 48),
      entityId == null ? null : String(entityId).slice(0, 48),
      String(action).slice(0, 64),
      String(summary).slice(0, 255),
      oldValue == null ? null : String(oldValue).slice(0, 255),
      newValue == null ? null : String(newValue).slice(0, 255),
    ]
  );
}
