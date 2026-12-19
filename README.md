# AceVector — AI-Powered Employee Helpdesk

An enterprise, role-based **AI-powered Employee Helpdesk** connecting **Employees**, **HR / Support Agents**, and **Administrators** over one shared Express backend and MySQL database.

## Three Connected Portals
1. **Employee Portal** — Raise tickets via Smart Clarification Studio or structured form, attach files, chat with grounded EN/HI AI Assistant, track live SLA countdowns, reply to agents, confirm resolutions (with CSAT), or reopen tickets.
2. **HR / Support Agent Portal** — Live team queues (`Mine / My team / Unassigned / All`) with counts, persistent conversations, **Private Internal Notes** (strictly hidden from employees on the backend & SSE), 1-click *Assign to me*, status/priority/team routing, custom escalations, and **Context-Aware AI Thread Memory** reply suggestions.
3. **Admin Control Portal (`#/admin`)** — Live MySQL-backed management for **Employees & Roles** (with aggregated ticket/CSAT metrics), **Teams & SLAs**, **Custom Categories**, **RBAC Permissions Matrix**, **Bilingual Knowledge Base**, **Global Audit History**, **SLA Escalation Sweeps**, **Analytics**, **Root Cause Radar**, and **Live Rule Simulator**.

## Four Signature AI Intelligence Features
1. **Interactive 4-Stage AI Decision Pipeline** (`Safety Sentinel → Category Classifier → Priority & SLA → Duplicate & KB Check`) — zero fabricated confidence percentages.
2. **Context-Aware Thread Memory Engine** (`POST /api/tickets/:id/ai-resolve`) — reads the full conversation thread, excludes internal TODO plans from completed steps, highlights **Already Attempted (Do NOT Repeat)** vs **Still Pending**, and drafts non-repetitive replies.
3. **Smart Clarification Studio** — conversational intake with Live Editable Ticket Blueprint, Radial Completeness Ring (`0–100%`), Duplicate Radar, and KB Deflection.
4. **Smart Safety Sentinel & HR Root Cause Radar** — deterministic hard safety rules run first (swollen battery, phishing, exposed wire, harassment, payroll fraud), forcing `Critical` + immediate escalation; Radar strictly separates **Observed Evidence (Live MySQL)** from **Inferred Root Cause**.

## Security & Privacy
- Real-time SSE (`GET /api/events`) and all API endpoints enforce **JWT authentication + active-account checks + backend RBAC/permission middleware** (`requireRole`, `requirePermission`).
- `server/.env` is **gitignored** — copy `server/.env.example` to `server/.env` and provide your own MySQL credentials, strong `JWT_SECRET`, and optional `GEMINI_API_KEY`.
- In-app simulated notifications only — **zero real emails sent**.

## Quick Start
```powershell
# 1. Configure environment (never commit server/.env)
copy server\.env.example server\.env

# 2. Install dependencies
npm.cmd --prefix server install
npm.cmd --prefix client install

# 3. Initialize schema & seed demo data
npm.cmd --prefix server run db:seed -- --reset

# 4. Run Backend (5000) & Frontend (5173)
npm.cmd --prefix server run start
npm.cmd --prefix client run dev

# 5. Run live 15-check E2E API verification suite
node server/src/scripts/verifyAll.js
```

## Demo Accounts (Password: `Nexora@123`)
- **Employees:** `aarav.mehta@nexora.demo`, `neha.kapoor@nexora.demo`, `rohan.joshi@nexora.demo`
- **Agents:** `kabir.rao@nexora.demo` (IT), `meera.iyer@nexora.demo` (HR), `tanvi.nair@nexora.demo` (Payroll), `dev.malhotra@nexora.demo` (Facilities)
- **Admin:** `sanya.verma@nexora.demo`
