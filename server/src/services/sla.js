export function computeSlaHours(team, priority) {
  if (!team) {
    return { Critical: 2, High: 8, Medium: 24, Low: 72 }[priority] ?? 24;
  }
  switch (priority) {
    case 'Critical': return Number(team.sla_critical_hrs || 2);
    case 'High': return Number(team.sla_high_hrs || 8);
    case 'Medium': return Number(team.sla_medium_hrs || 24);
    case 'Low': return Number(team.sla_low_hrs || 72);
    default: return 24;
  }
}

export function addHours(date, hours) {
  return new Date(new Date(date).getTime() + hours * 3600 * 1000);
}

export function evaluateSlaState(ticket, now = new Date()) {
  const due = new Date(ticket.sla_due_at);
  const done = ticket.status === 'Resolved' || ticket.status === 'Closed';
  const ref = done && ticket.resolved_at ? new Date(ticket.resolved_at) : now;
  const diffMs = due.getTime() - ref.getTime();
  const diffMinutes = Math.round(diffMs / 60000);

  if (done) {
    return { state: diffMs >= 0 ? 'met' : 'missed', remaining_minutes: diffMinutes, overdue: diffMs < 0, due_at: due.toISOString() };
  }
  if (diffMs < 0) {
    return { state: 'breached', remaining_minutes: diffMinutes, overdue: true, due_at: due.toISOString() };
  }
  const created = new Date(ticket.created_at);
  const totalWindowMs = Math.max(due.getTime() - created.getTime(), 3600 * 1000);
  if (diffMs <= Math.min(totalWindowMs * 0.25, 4 * 3600 * 1000) || diffMinutes <= 120) {
    return { state: 'at_risk', remaining_minutes: diffMinutes, overdue: false, due_at: due.toISOString() };
  }
  return { state: 'on_track', remaining_minutes: diffMinutes, overdue: false, due_at: due.toISOString() };
}
