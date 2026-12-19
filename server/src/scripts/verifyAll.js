import assert from 'node:assert/strict';

const BASE = 'http://127.0.0.1:5000/api';

async function req(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, opts);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, text };
}

console.log('=== NEXORA Connected 3-Portal Live E2E Verification ===');

// 1. Health
const h = await req('/health');
assert.equal(h.status, 200);
assert.equal(h.json.database, 'connected');
console.log('[PASS] 1. Health:', h.json);

// 2. Employee, Agent & Admin logins
const adminLogin = await req('/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'sanya.verma@nexora.demo', password: 'Nexora@123' }) });
assert.equal(adminLogin.status, 200);
const adminAuth = { Authorization: `Bearer ${adminLogin.json.token}`, 'Content-Type': 'application/json' };

const agentLogin = await req('/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'kabir.rao@nexora.demo', password: 'Nexora@123' }) });
assert.equal(agentLogin.status, 200);
const agentAuth = { Authorization: `Bearer ${agentLogin.json.token}`, 'Content-Type': 'application/json' };

const empLogin = await req('/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'aarav.mehta@nexora.demo', password: 'Nexora@123' }) });
assert.equal(empLogin.status, 200);
const empAuth = { Authorization: `Bearer ${empLogin.json.token}`, 'Content-Type': 'application/json' };
console.log('[PASS] 2. Auth: Employee, Agent & Admin JWTs issued with live permissions');

// 3. Backend RBAC enforcement (strict 403s)
assert.equal((await req('/admin/system', { headers: empAuth })).status, 403);
assert.equal((await req('/admin/system', { headers: agentAuth })).status, 403);
assert.equal((await req('/analytics/root-cause-radar', { headers: empAuth })).status, 403);
assert.equal((await req('/admin/users', { headers: agentAuth })).status, 403);
assert.equal((await req('/admin/permissions', { headers: empAuth })).status, 403);
console.log('[PASS] 3. Backend RBAC: Employee & Agent strictly blocked (403) from protected APIs');

// 4. Live Global Search
const srch = await req('/search?q=VPN', { headers: adminAuth });
assert.equal(srch.status, 200);
assert.ok(srch.json.tickets.length >= 2 && srch.json.articles.length >= 1);
console.log('[PASS] 4. Global Search (VPN):', srch.json.tickets.length, 'tickets,', srch.json.articles.length, 'KB guides');

// 5. Context-Aware Resolution on NXR-1001
const list = await req('/tickets?search=NXR-1001', { headers: adminAuth });
assert.equal(list.status, 200);
const nxr1001Id = list.json.tickets[0].id;
const resolve = await req(`/tickets/${nxr1001Id}/ai-resolve`, { method: 'POST', headers: adminAuth, body: JSON.stringify({ locale: 'en' }) });
assert.equal(resolve.status, 200);
assert.ok(resolve.json.agent_steps_attempted.some((s) => /password reset/i.test(s)));
assert.ok(!resolve.json.agent_steps_attempted.some((s) => /session/i.test(s)));
console.log('[PASS] 5. Context-Aware Resolution (NXR-1001): engine =', resolve.json.engine);

// 6. Smart Clarification + Safety Sentinel (Hindi exposed wire)
const intakeHi = await req('/intake/analyze', {
  method: 'POST',
  headers: empAuth,
  body: JSON.stringify({ messages: [{ role: 'user', content: 'ऑफ़िस की चौथी मंजिल पर खुला तार है' }], locale: 'hi' }),
});
assert.equal(intakeHi.status, 200);
assert.equal(intakeHi.json.draft.priority, 'Critical');
assert.equal(intakeHi.json.safety.flag, 'workplace_physical_hazard');
assert.equal(intakeHi.json.pipeline.length, 4);
console.log('[PASS] 6. Smart Clarification + Hindi Safety Sentinel + 4-stage pipeline');

// 7. Admin Live Rule Simulator
const sim = await req('/admin/simulate-triage', { method: 'POST', headers: adminAuth, body: JSON.stringify({ text: 'My laptop battery is swollen and hot', locale: 'en' }) });
assert.equal(sim.status, 200);
assert.equal(sim.json.triage.priority, 'Critical');
assert.equal(sim.json.pipeline.length, 4);
console.log('[PASS] 7. Admin Rule Simulator:', sim.json.triage.category, '/', sim.json.triage.priority);

// 8. Real SLA Escalation Sweep
const sweep = await req('/admin/escalation-sweep', { method: 'POST', headers: adminAuth });
assert.equal(sweep.status, 200);
console.log('[PASS] 8. SLA Escalation Sweep:', sweep.json.summary);

// 9. Analytics + Root Cause Radar consistency
const an = await req('/analytics?range=all', { headers: adminAuth });
const radar = await req('/analytics/root-cause-radar', { headers: adminAuth });
assert.equal(an.json.kpis.total_tickets, radar.json.total_tickets_analyzed);
console.log('[PASS] 9. Single Source of Truth: Analytics =', an.json.kpis.total_tickets, '=== Radar =', radar.json.total_tickets_analyzed);

// 10. CSV Export
const csv = await req('/analytics/export-csv', { headers: adminAuth });
assert.equal(csv.status, 200);
assert.ok(csv.text.includes('NXR-1001'));
console.log('[PASS] 10. CSV Export contains NXR-1001');

// 11. Hindi KB Assistant
const hiLeave = await req('/intake/assistant', { method: 'POST', headers: empAuth, body: JSON.stringify({ question: 'मेरी कितनी छुट्टी बची है?', locale: 'hi' }) });
assert.equal(hiLeave.status, 200);
assert.ok(/[\u0900-\u097f]/.test(hiLeave.json.answer));
console.log('[PASS] 11. Hindi KB Assistant: balance =', hiLeave.json.structured_card.total);

// 12. Connected 3-Portal Lifecycle: Create -> Agent Reply -> Internal Note Isolation -> Employee Reply -> Resolve -> Reopen -> Confirm Close
const createRes = await req('/tickets', {
  method: 'POST',
  headers: empAuth,
  body: JSON.stringify({
    subject: 'E2E Connected Portal Sync Test',
    description: 'Testing live bidirectional sync between Employee, Agent, and Admin portals.',
    requester_team: 'Engineering',
    category: 'IT',
    priority: 'Medium',
  }),
});
assert.equal(createRes.status, 201);
const testTicketId = createRes.json.ticket.id;

// Employee blocked from changing status or posting internal notes
assert.equal((await req(`/tickets/${testTicketId}`, { method: 'PATCH', headers: empAuth, body: JSON.stringify({ status: 'Resolved' }) })).status, 403);

// Agent posts public reply
assert.equal((await req(`/tickets/${testTicketId}/messages`, { method: 'POST', headers: agentAuth, body: JSON.stringify({ body: 'Public reply from agent', is_internal: false }) })).status, 201);
// Agent posts private internal note
assert.equal((await req(`/tickets/${testTicketId}/messages`, { method: 'POST', headers: agentAuth, body: JSON.stringify({ body: 'SECRET internal note only for staff', is_internal: true }) })).status, 201);

const empView = await req(`/tickets/${testTicketId}`, { headers: empAuth });
assert.equal(empView.status, 200);
assert.ok(empView.json.messages.some((m) => m.body === 'Public reply from agent'));
assert.ok(!empView.json.messages.some((m) => m.body.includes('SECRET')));
assert.ok(!empView.json.audit_logs.some((a) => a.action === 'internal_note_added'));

const agentView = await req(`/tickets/${testTicketId}`, { headers: agentAuth });
assert.ok(agentView.json.messages.some((m) => m.body.includes('SECRET')));
console.log('[PASS] 12. Connected Conversations & Internal Note Privacy enforced on backend');

// Employee replies -> visible to Agent
assert.equal((await req(`/tickets/${testTicketId}/messages`, { method: 'POST', headers: empAuth, body: JSON.stringify({ body: 'Reply from employee', is_internal: false }) })).status, 201);
const agentAfterEmp = await req(`/tickets/${testTicketId}`, { headers: agentAuth });
assert.ok(agentAfterEmp.json.messages.some((m) => m.body === 'Reply from employee'));

// Agent resolves -> Employee reopens -> Agent resolves -> Employee confirms & rates
assert.equal((await req(`/tickets/${testTicketId}`, { method: 'PATCH', headers: agentAuth, body: JSON.stringify({ status: 'Resolved' }) })).status, 200);
assert.equal((await req(`/tickets/${testTicketId}/reopen`, { method: 'POST', headers: empAuth, body: JSON.stringify({ reason: 'Still seeing timeout on Wi-Fi' }) })).status, 200);
assert.equal((await req(`/tickets/${testTicketId}`, { method: 'PATCH', headers: agentAuth, body: JSON.stringify({ status: 'Resolved' }) })).status, 200);
const confirmRes = await req(`/tickets/${testTicketId}/confirm-resolution`, { method: 'POST', headers: empAuth, body: JSON.stringify({ rating: 5 }) });
assert.equal(confirmRes.status, 200);
assert.equal(confirmRes.json.ticket.status, 'Closed');
assert.equal(confirmRes.json.ticket.csat_rating, 5);
assert.ok(confirmRes.json.ticket.reopen_count >= 1);
console.log('[PASS] 13. Employee Resolve -> Reopen -> Confirm Resolution & CSAT flow verified');

// Real notifications generated for employee
const empNotifs = await req('/notifications', { headers: empAuth });
assert.equal(empNotifs.status, 200);
assert.ok(empNotifs.json.notifications.some((n) => n.ticket_id === testTicketId));
console.log('[PASS] 14. Real DB Notifications generated from ticket events');

// 15. Admin Portal APIs: Users metrics, Teams, Categories CRUD, Permissions, Global Audit
const adminUsers = await req('/admin/users', { headers: adminAuth });
assert.equal(adminUsers.status, 200);
assert.ok(adminUsers.json.users[0].tickets_raised !== undefined);
const adminTeams = await req('/admin/teams', { headers: adminAuth });
assert.ok(adminTeams.json.teams.length >= 6);
const adminPerms = await req('/admin/permissions', { headers: adminAuth });
assert.ok(adminPerms.json.permissions.length >= 13);
const adminAudit = await req('/admin/audit?source=all', { headers: adminAuth });
assert.ok(adminAudit.json.logs.length > 0);
const newCat = await req('/admin/categories', { method: 'POST', headers: adminAuth, body: JSON.stringify({ code: 'E2ECat', name: 'E2E Test Category', routing_keywords: 'e2e' }) });
assert.equal(newCat.status, 201);
assert.equal((await req(`/admin/categories/${newCat.json.category.id}`, { method: 'DELETE', headers: adminAuth })).status, 200);
console.log('[PASS] 15. Admin Portal CRUD (Users Metrics, Teams, Categories, Permissions, Global Audit)');

console.log('=== ALL 15 LIVE E2E CHECKS PASSED ===');
