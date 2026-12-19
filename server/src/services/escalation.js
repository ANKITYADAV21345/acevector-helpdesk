import { pool } from '../db/pool.js';
import { logAudit } from './audit.js';
import { notifyAdminsAndTeam } from './notify.js';

/**
 * Real in-app SLA Escalation Sweep Engine (ZERO real emails sent!).
 * Scans open tickets whose SLA has breached or is within 2 hours of breach,
 * escalates un-escalated breached tickets, records immutable audit logs, and notifies Admin/Team.
 */
export async function runSlaEscalationSweep(triggeredBy = null) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [openTickets] = await conn.query(
      `SELECT tk.id, tk.ticket_code, tk.subject, tk.priority, tk.assigned_team_id,
              tk.sla_due_at, tk.escalated,
              TIMESTAMPDIFF(MINUTE, NOW(), tk.sla_due_at) AS minutes_left
         FROM tickets tk
        WHERE tk.status IN ('Open','In Progress','Waiting on Employee')`
    );

    let newlyEscalated = 0;
    let alertsCreated = 0;
    const affectedCodes = [];

    for (const tk of openTickets) {
      const minsLeft = Number(tk.minutes_left);
      if (minsLeft < 0 && !tk.escalated) {
        await conn.query(
          `UPDATE tickets SET escalated = 1, escalated_at = NOW(),
           escalation_reason = ? WHERE id = ?`,
          [`SLA breached by ${Math.abs(minsLeft)}m during escalation sweep.`, tk.id]
        );
        await logAudit(conn, {
          ticketId: tk.id,
          actorId: triggeredBy,
          action: 'sla_auto_escalated',
          fieldName: 'escalated',
          oldValue: 'false',
          newValue: 'true',
          note: `SLA overdue by ${Math.abs(minsLeft)} minute(s).`,
        });
        await notifyAdminsAndTeam(conn, {
          teamId: tk.assigned_team_id,
          ticketId: tk.id,
          type: 'sla_breach',
          title: `SLA Breach Escalated: ${tk.ticket_code}`,
          titleHi: `SLA उल्लंघन एस्केलेशन: ${tk.ticket_code}`,
          body: `"${tk.subject}" exceeded its SLA window and was auto-escalated (in-app only).`,
          bodyHi: `"${tk.subject}" ने अपनी SLA समय-सीमा पार कर ली और एस्केलेट किया गया।`,
        });
        newlyEscalated += 1;
        alertsCreated += 1;
        affectedCodes.push(tk.ticket_code);
      }
    }

    const summary = newlyEscalated > 0
      ? `Scanned ${openTickets.length} open ticket(s); escalated ${newlyEscalated} newly breached (${affectedCodes.join(', ')}).`
      : `Scanned ${openTickets.length} open ticket(s); no new SLA breaches required escalation.`;

    const [ins] = await conn.query(
      `INSERT INTO escalation_sweeps (triggered_by, tickets_scanned, newly_escalated, alerts_created, summary)
       VALUES (?, ?, ?, ?, ?)`,
      [triggeredBy, openTickets.length, newlyEscalated, alertsCreated, summary]
    );

    await conn.commit();
    return {
      sweep_id: ins.insertId,
      tickets_scanned: openTickets.length,
      newly_escalated: newlyEscalated,
      alerts_created: alertsCreated,
      affected_codes: affectedCodes,
      summary,
      ran_at: new Date().toISOString(),
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
