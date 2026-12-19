-- NEXORA V2 — Normalized Relational MySQL Schema
-- Single source of truth for tickets, pipeline traces, threads, attachments, KB, audits, SLA sweeps, radar & analytics.

CREATE TABLE IF NOT EXISTS teams (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  name_hi VARCHAR(120) NOT NULL,
  category_key VARCHAR(48) NOT NULL UNIQUE,
  description VARCHAR(255) NOT NULL,
  description_hi VARCHAR(255) NOT NULL,
  contact_alias VARCHAR(120) NOT NULL,
  sla_critical_hrs INT NOT NULL DEFAULT 2,
  sla_high_hrs INT NOT NULL DEFAULT 8,
  sla_medium_hrs INT NOT NULL DEFAULT 24,
  sla_low_hrs INT NOT NULL DEFAULT 72,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('EMPLOYEE','AGENT','ADMIN') NOT NULL DEFAULT 'EMPLOYEE',
  department VARCHAR(100) NOT NULL DEFAULT 'General',
  job_title VARCHAR(120) NOT NULL DEFAULT 'Team Member',
  team_id INT NULL,
  preferred_locale ENUM('en','hi') NOT NULL DEFAULT 'en',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL,
  is_demo_account TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_team FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE SET NULL,
  INDEX idx_users_role (role),
  INDEX idx_users_team (team_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tickets (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ticket_code VARCHAR(24) NOT NULL UNIQUE,
  subject VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  requester_id INT NOT NULL,
  requester_team VARCHAR(100) NOT NULL,
  category VARCHAR(48) NOT NULL,
  priority ENUM('Critical','High','Medium','Low') NOT NULL,
  priority_reason TEXT NOT NULL,
  classification_reason TEXT NOT NULL,
  matched_signals_json JSON NULL,
  pipeline_trace_json JSON NULL,
  ai_engine ENUM('gemini','fallback','manual') NOT NULL DEFAULT 'fallback',
  source ENUM('conversational','structured','assistant') NOT NULL DEFAULT 'structured',
  safety_flag VARCHAR(64) NULL,
  safety_severity ENUM('none','advisory','critical') NOT NULL DEFAULT 'none',
  safety_summary TEXT NULL,
  safety_guidance_json JSON NULL,
  root_cause_topic VARCHAR(80) NULL,
  status ENUM('Open','In Progress','Waiting on Employee','Resolved','Closed') NOT NULL DEFAULT 'Open',
  assigned_team_id INT NOT NULL,
  assigned_owner_id INT NULL,
  sla_due_at DATETIME NOT NULL,
  escalated TINYINT(1) NOT NULL DEFAULT 0,
  escalated_at DATETIME NULL,
  escalation_reason VARCHAR(255) NULL,
  csat_rating TINYINT NULL,
  csat_comment VARCHAR(400) NULL,
  resolved_at DATETIME NULL,
  employee_confirmed_at DATETIME NULL,
  reopen_count INT NOT NULL DEFAULT 0,
  closed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_tickets_requester FOREIGN KEY (requester_id) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT fk_tickets_team FOREIGN KEY (assigned_team_id) REFERENCES teams(id) ON DELETE RESTRICT,
  CONSTRAINT fk_tickets_owner FOREIGN KEY (assigned_owner_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_tickets_status (status),
  INDEX idx_tickets_category (category),
  INDEX idx_tickets_priority (priority),
  INDEX idx_tickets_requester (requester_id),
  INDEX idx_tickets_team (assigned_team_id),
  INDEX idx_tickets_owner (assigned_owner_id),
  INDEX idx_tickets_sla (sla_due_at),
  INDEX idx_tickets_created (created_at),
  INDEX idx_tickets_safety (safety_severity),
  INDEX idx_tickets_topic (root_cause_topic)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ticket_messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ticket_id INT NOT NULL,
  sender_id INT NOT NULL,
  body TEXT NOT NULL,
  is_internal TINYINT(1) NOT NULL DEFAULT 0,
  is_ai_drafted TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_messages_ticket FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
  CONSTRAINT fk_messages_sender FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE RESTRICT,
  INDEX idx_messages_ticket_created (ticket_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attachments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ticket_id INT NOT NULL,
  message_id INT NULL,
  uploaded_by INT NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(255) NOT NULL UNIQUE,
  mime_type VARCHAR(120) NOT NULL,
  size_bytes INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_attach_ticket FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
  CONSTRAINT fk_attach_message FOREIGN KEY (message_id) REFERENCES ticket_messages(id) ON DELETE SET NULL,
  CONSTRAINT fk_attach_user FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE RESTRICT,
  INDEX idx_attach_ticket (ticket_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kb_articles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  article_code VARCHAR(24) NOT NULL UNIQUE,
  title VARCHAR(200) NOT NULL,
  title_hi VARCHAR(220) NOT NULL,
  category VARCHAR(48) NOT NULL,
  tags VARCHAR(255) NOT NULL DEFAULT '',
  summary VARCHAR(320) NOT NULL,
  summary_hi VARCHAR(340) NOT NULL,
  content_md MEDIUMTEXT NOT NULL,
  content_md_hi MEDIUMTEXT NOT NULL,
  view_count INT NOT NULL DEFAULT 0,
  helpful_count INT NOT NULL DEFAULT 0,
  not_helpful_count INT NOT NULL DEFAULT 0,
  updated_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_kb_updated_by FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_kb_category (category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kb_votes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  article_id INT NOT NULL,
  user_id INT NOT NULL,
  is_helpful TINYINT(1) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_kb_vote (article_id, user_id),
  CONSTRAINT fk_kbv_article FOREIGN KEY (article_id) REFERENCES kb_articles(id) ON DELETE CASCADE,
  CONSTRAINT fk_kbv_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ticket_id INT NOT NULL,
  actor_id INT NULL,
  action VARCHAR(64) NOT NULL,
  field_name VARCHAR(64) NULL,
  old_value VARCHAR(255) NULL,
  new_value VARCHAR(255) NULL,
  note VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_audit_ticket FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
  CONSTRAINT fk_audit_actor FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_audit_ticket_created (ticket_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  ticket_id INT NULL,
  type ENUM('assignment','reply','status','sla_warning','sla_breach','safety_escalation','system') NOT NULL,
  title VARCHAR(180) NOT NULL,
  title_hi VARCHAR(200) NOT NULL,
  body VARCHAR(360) NOT NULL,
  body_hi VARCHAR(380) NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_notif_ticket FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
  INDEX idx_notif_user_read (user_id, is_read, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ai_interactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  ticket_id INT NULL,
  feature ENUM('smart_clarification','context_resolution','root_cause_radar','kb_assistant','triage','rule_simulator') NOT NULL,
  engine ENUM('gemini','fallback') NOT NULL,
  model_used VARCHAR(80) NULL,
  latency_ms INT NULL,
  language ENUM('en','hi') NOT NULL DEFAULT 'en',
  input_excerpt VARCHAR(255) NOT NULL,
  output_json JSON NULL,
  deflected TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ai_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ai_ticket FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE SET NULL,
  INDEX idx_ai_feature_created (feature, created_at),
  INDEX idx_ai_engine (engine)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS escalation_sweeps (
  id INT AUTO_INCREMENT PRIMARY KEY,
  triggered_by INT NULL,
  tickets_scanned INT NOT NULL DEFAULT 0,
  newly_escalated INT NOT NULL DEFAULT 0,
  alerts_created INT NOT NULL DEFAULT 0,
  summary VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sweep_actor FOREIGN KEY (triggered_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS leave_balances (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  earned_remaining DECIMAL(4,1) NOT NULL DEFAULT 12.0,
  earned_total DECIMAL(4,1) NOT NULL DEFAULT 18.0,
  casual_remaining DECIMAL(4,1) NOT NULL DEFAULT 4.0,
  casual_total DECIMAL(4,1) NOT NULL DEFAULT 8.0,
  sick_remaining DECIMAL(4,1) NOT NULL DEFAULT 6.0,
  sick_total DECIMAL(4,1) NOT NULL DEFAULT 10.0,
  next_holiday_name VARCHAR(100) NOT NULL DEFAULT 'Republic Day',
  next_holiday_name_hi VARCHAR(120) NOT NULL DEFAULT 'गणतंत्र दिवस',
  next_holiday_date DATE NOT NULL DEFAULT '2027-01-26',
  CONSTRAINT fk_leave_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
