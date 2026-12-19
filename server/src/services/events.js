// Lightweight in-process SSE pub/sub bus for real-time cross-portal updates.
// Employee <-> Agent <-> Admin portals receive instant events when tickets, messages,
// statuses, assignments, notifications, or admin settings change in MySQL.

const clients = new Set();

export function registerSseClient({ userId, role, teamId, res }) {
  const client = {
    userId: Number(userId),
    role,
    teamId: teamId ? Number(teamId) : null,
    res,
  };
  clients.add(client);
  return () => {
    clients.delete(client);
  };
}

function send(client, eventName, payload) {
  try {
    client.res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
  } catch {
    clients.delete(client);
  }
}

/**
 * Broadcast an event strictly to authorized recipients.
 * - staffOnly: only AGENT and ADMIN
 * - adminOnly: only ADMIN
 * - userIds: explicit target user IDs
 * - ticketRequesterId: requester receives public (non-internal) updates
 */
export function emitPortalEvent(eventName, payload = {}, target = {}) {
  const {
    staffOnly = false,
    adminOnly = false,
    userIds = null,
    ticketRequesterId = null,
  } = target;

  const allowedUserSet = Array.isArray(userIds)
    ? new Set(userIds.map((id) => Number(id)))
    : null;

  const envelope = { ...payload, ts: new Date().toISOString() };

  for (const client of clients) {
    if (adminOnly && client.role !== 'ADMIN') continue;
    if (staffOnly && client.role === 'EMPLOYEE') continue;

    if (allowedUserSet) {
      if (allowedUserSet.has(client.userId)) {
        send(client, eventName, envelope);
      }
      continue;
    }

    if (ticketRequesterId !== null && client.role === 'EMPLOYEE') {
      if (Number(client.userId) !== Number(ticketRequesterId)) continue;
    }

    send(client, eventName, envelope);
  }
}

export function getConnectedClientsCount() {
  return clients.size;
}
