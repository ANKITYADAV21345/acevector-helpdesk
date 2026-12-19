import { pool } from './pool.js';

export const DEFAULT_CATEGORIES = [
  { code: 'IT', name: 'IT Support', name_hi: 'आईटी सपोर्ट', description: 'Hardware, laptops, VPN, SSO, software, access, and security incidents.', description_hi: 'हार्डवेयर, लैपटॉप, वीपीएन, सॉफ्टवेयर और सुरक्षा।', routing_keywords: 'laptop,vpn,wifi,password,sso,mfa,phishing,battery,swollen,macbook,monitor,access,email,software', is_system: 1 },
  { code: 'HR', name: 'HR & People', name_hi: 'एचआर एवं पीपल', description: 'Leave policies, onboarding, relocation, benefits, and workplace conduct.', description_hi: 'अवकाश, नीतियाँ, ऑनबोर्डिंग, लाभ और आचरण।', routing_keywords: 'leave,pto,holiday,onboarding,relocation,policy,manager,harassment,conduct,benefits,insurance', is_system: 1 },
  { code: 'Payroll', name: 'Payroll & Tax', name_hi: 'पेरोल एवं टैक्स', description: 'Salary credits, payslips, TDS deductions, PF, and Form 16.', description_hi: 'वेतन, पेस्लिप, टीडीएस, पीएफ और फॉर्म 16।', routing_keywords: 'salary,payslip,tds,tax,pf,form16,bonus,deduction,bank,stipend,payroll', is_system: 1 },
  { code: 'Facilities', name: 'Facilities & Safety', name_hi: 'सुविधाएँ एवं सुरक्षा', description: 'HVAC, seating, badges, parking, electrical and physical safety hazards.', description_hi: 'एसी, सीटिंग, कार्ड, बिजली और कार्यस्थल सुरक्षा।', routing_keywords: 'ac,hvac,chair,desk,badge,parking,wire,exposed,spark,leak,electricity,office,water,washroom', is_system: 1 },
  { code: 'Finance', name: 'Finance & Expenses', name_hi: 'वित्त एवं खर्च', description: 'Reimbursements, travel claims, GST invoices, and corporate cards.', description_hi: 'रिम्बर्समेंट, यात्रा दावे, GST बिल और कार्ड।', routing_keywords: 'reimbursement,expense,receipt,gst,invoice,travel,claim,card,refund,payout', is_system: 1 },
  { code: 'General', name: 'General Helpdesk', name_hi: 'सामान्य हेल्पडेस्क', description: 'Cross-functional inquiries and uncategorized employee requests.', description_hi: 'सामान्य पूछताछ और अन्य अनुरोध।', routing_keywords: 'question,help,general,other,info', is_system: 1 },
];

export const PERMISSION_DEFS = [
  { key: 'tickets.view_all', label: 'View All Org Tickets', description: 'Browse and open tickets submitted by any employee.' },
  { key: 'tickets.internal_notes', label: 'Private Internal Notes', description: 'Read and post agent-only internal notes hidden from employees.' },
  { key: 'tickets.assign', label: 'Assign & Change Status/Priority', description: 'Update ticket status, priority, category, team, and assigned owner.' },
  { key: 'tickets.escalate', label: 'Escalate Tickets', description: 'Manually escalate urgent tickets to leadership and admins.' },
  { key: 'tickets.ai_resolve', label: 'Context-Aware AI Copilot', description: 'Run thread memory analysis and generate suggested replies.' },
  { key: 'analytics.view', label: 'View Live Analytics', description: 'Access operational KPIs, charts, trends, and CSV export.' },
  { key: 'radar.view', label: 'View Root Cause Radar', description: 'Inspect recurring issue clusters and observed vs inferred causes.' },
  { key: 'kb.manage', label: 'Manage Knowledge Base', description: 'Create, edit, and delete bilingual policy & KB articles.' },
  { key: 'admin.users', label: 'Manage Users & Roles', description: 'Create users, edit profiles/roles/teams, activate or deactivate accounts.' },
  { key: 'admin.teams', label: 'Manage Teams & SLAs', description: 'Configure support teams, categories, and SLA response windows.' },
  { key: 'admin.permissions', label: 'Manage Permissions', description: 'Modify the role-based permission matrix.' },
  { key: 'admin.audit', label: 'View Global Audit History', description: 'Inspect ticket and system-wide governance audit logs.' },
  { key: 'admin.simulator', label: 'Run Rule Simulator & Sweeps', description: 'Execute live triage simulations and SLA escalation sweeps.' },
];

const DEFAULT_ROLE_GRANTS = {
  EMPLOYEE: new Set([]),
  AGENT: new Set([
    'tickets.view_all',
    'tickets.internal_notes',
    'tickets.assign',
    'tickets.escalate',
    'tickets.ai_resolve',
    'analytics.view',
    'radar.view',
  ]),
  ADMIN: new Set(PERMISSION_DEFS.map((p) => p.key)),
};

async function columnExists(table, column) {
  const [rows] = await pool.query(
    `SELECT COUNT(*) AS cnt FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return Number(rows[0]?.cnt || 0) > 0;
}

async function columnType(table, column) {
  const [rows] = await pool.query(
    `SELECT DATA_TYPE AS dt FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return String(rows[0]?.dt || '').toLowerCase();
}

export async function ensureEnterpriseSchema() {
  // Ensure new tables exist on existing databases without dropping data
  await pool.query(`
    CREATE TABLE IF NOT EXISTS categories (
      id INT AUTO_INCREMENT PRIMARY KEY,
      code VARCHAR(48) NOT NULL UNIQUE,
      name VARCHAR(100) NOT NULL,
      name_hi VARCHAR(120) NOT NULL,
      description VARCHAR(255) NOT NULL DEFAULT '',
      description_hi VARCHAR(255) NOT NULL DEFAULT '',
      default_team_id INT NULL,
      routing_keywords VARCHAR(400) NOT NULL DEFAULT '',
      is_system TINYINT(1) NOT NULL DEFAULT 0,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_cat_team FOREIGN KEY (default_team_id) REFERENCES teams(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS role_permissions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      role ENUM('EMPLOYEE','AGENT','ADMIN') NOT NULL,
      permission_key VARCHAR(64) NOT NULL,
      label VARCHAR(120) NOT NULL,
      description VARCHAR(255) NOT NULL DEFAULT '',
      enabled TINYINT(1) NOT NULL DEFAULT 1,
      is_locked TINYINT(1) NOT NULL DEFAULT 0,
      updated_by INT NULL,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_role_perm (role, permission_key),
      CONSTRAINT fk_rperm_user FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS system_audit_logs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      actor_id INT NULL,
      scope VARCHAR(32) NOT NULL,
      entity_type VARCHAR(48) NOT NULL,
      entity_id VARCHAR(48) NULL,
      action VARCHAR(64) NOT NULL,
      summary VARCHAR(255) NOT NULL,
      old_value VARCHAR(255) NULL,
      new_value VARCHAR(255) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_sys_audit_actor FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL,
      INDEX idx_sys_audit_scope (scope, created_at),
      INDEX idx_sys_audit_created (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Safe additive column migrations
  if (!(await columnExists('users', 'is_active'))) {
    await pool.query('ALTER TABLE users ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER preferred_locale');
  }
  if (!(await columnExists('users', 'last_login_at'))) {
    await pool.query('ALTER TABLE users ADD COLUMN last_login_at DATETIME NULL AFTER is_active');
  }
  if (!(await columnExists('tickets', 'employee_confirmed_at'))) {
    await pool.query('ALTER TABLE tickets ADD COLUMN employee_confirmed_at DATETIME NULL AFTER resolved_at');
  }
  if (!(await columnExists('tickets', 'reopen_count'))) {
    await pool.query('ALTER TABLE tickets ADD COLUMN reopen_count INT NOT NULL DEFAULT 0 AFTER employee_confirmed_at');
  }

  // Widen ENUM category columns to VARCHAR(48) so admins can create custom categories & teams
  if ((await columnType('teams', 'category_key')) === 'enum') {
    await pool.query('ALTER TABLE teams MODIFY COLUMN category_key VARCHAR(48) NOT NULL');
  }
  if ((await columnType('tickets', 'category')) === 'enum') {
    await pool.query('ALTER TABLE tickets MODIFY COLUMN category VARCHAR(48) NOT NULL');
  }
  if ((await columnType('kb_articles', 'category')) === 'enum') {
    await pool.query('ALTER TABLE kb_articles MODIFY COLUMN category VARCHAR(48) NOT NULL');
  }

  // Seed default categories linked to existing teams
  const [teams] = await pool.query('SELECT id, category_key FROM teams');
  const teamByCat = Object.fromEntries(teams.map((t) => [t.category_key, t.id]));
  for (const c of DEFAULT_CATEGORIES) {
    await pool.query(
      `INSERT IGNORE INTO categories (code, name, name_hi, description, description_hi, default_team_id, routing_keywords, is_system, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [c.code, c.name, c.name_hi, c.description, c.description_hi, teamByCat[c.code] || null, c.routing_keywords, c.is_system]
    );
  }

  // Seed default role permissions matrix
  for (const role of ['EMPLOYEE', 'AGENT', 'ADMIN']) {
    for (const def of PERMISSION_DEFS) {
      const enabled = DEFAULT_ROLE_GRANTS[role].has(def.key) ? 1 : 0;
      const isLocked = role === 'ADMIN' && ['admin.users', 'admin.permissions', 'admin.audit'].includes(def.key) ? 1 : 0;
      await pool.query(
        `INSERT IGNORE INTO role_permissions (role, permission_key, label, description, enabled, is_locked)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [role, def.key, def.label, def.description, enabled, isLocked]
      );
    }
  }
}
