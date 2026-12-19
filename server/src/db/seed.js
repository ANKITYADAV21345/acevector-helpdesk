import bcrypt from 'bcryptjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './pool.js';
import { initDatabase } from './init.js';
import { ensureEnterpriseSchema } from './migrate.js';
import { buildPipelineTrace, runRuleBasedTriage } from '../services/triage.js';
import { addHours, computeSlaHours } from '../services/sla.js';

const TEAMS = [
  { code: 'IT', name: 'IT Support', name_hi: 'आईटी सपोर्ट', category_key: 'IT', description: 'Laptops, VPN, software, access, and security incidents.', description_hi: 'लैपटॉप, वीपीएन, सॉफ़्टवेयर, एक्सेस और सुरक्षा।', contact_alias: 'it-desk@nexora.demo', sla_critical_hrs: 2, sla_high_hrs: 8, sla_medium_hrs: 24, sla_low_hrs: 72 },
  { code: 'HR', name: 'People & HR', name_hi: 'पीपल एवं एचआर', category_key: 'HR', description: 'Leave, policies, benefits, onboarding, and conduct.', description_hi: 'छुट्टियाँ, नीतियाँ, लाभ और ऑनबोर्डिंग।', contact_alias: 'hr-care@nexora.demo', sla_critical_hrs: 2, sla_high_hrs: 12, sla_medium_hrs: 36, sla_low_hrs: 72 },
  { code: 'PAY', name: 'Payroll & Compensation', name_hi: 'पेरोल एवं वेतन', category_key: 'Payroll', description: 'Payslips, TDS, tax deductions, PF, and salary.', description_hi: 'पेस्लिप, टीडीएस, पीएफ और वेतन।', contact_alias: 'payroll@nexora.demo', sla_critical_hrs: 4, sla_high_hrs: 12, sla_medium_hrs: 24, sla_low_hrs: 72 },
  { code: 'FAC', name: 'Workplace Facilities', name_hi: 'कार्यस्थल सुविधाएँ', category_key: 'Facilities', description: 'HVAC, seating, badges, parking, and office safety.', description_hi: 'एसी, सीटिंग, कार्ड और भौतिक सुरक्षा।', contact_alias: 'facilities@nexora.demo', sla_critical_hrs: 1, sla_high_hrs: 6, sla_medium_hrs: 24, sla_low_hrs: 72 },
  { code: 'FIN', name: 'Finance & Expenses', name_hi: 'वित्त एवं खर्च', category_key: 'Finance', description: 'Reimbursements, travel claims, invoices, and cards.', description_hi: 'रिम्बर्समेंट, यात्रा दावे और बिल।', contact_alias: 'finance@nexora.demo', sla_critical_hrs: 4, sla_high_hrs: 16, sla_medium_hrs: 48, sla_low_hrs: 96 },
  { code: 'GEN', name: 'General Helpdesk', name_hi: 'सामान्य हेल्पडेस्क', category_key: 'General', description: 'Cross-functional inquiries and uncategorized requests.', description_hi: 'सामान्य पूछताछ और अन्य अनुरोध।', contact_alias: 'helpdesk@nexora.demo', sla_critical_hrs: 4, sla_high_hrs: 12, sla_medium_hrs: 36, sla_low_hrs: 72 },
];

const USERS = [
  { name: 'Aarav Mehta', email: 'aarav.mehta@nexora.demo', role: 'EMPLOYEE', department: 'Engineering', job_title: 'Senior Backend Engineer', team_code: null, locale: 'en' },
  { name: 'Neha Kapoor', email: 'neha.kapoor@nexora.demo', role: 'EMPLOYEE', department: 'Product Design', job_title: 'Staff Product Designer', team_code: null, locale: 'en' },
  { name: 'Rohan Joshi', email: 'rohan.joshi@nexora.demo', role: 'EMPLOYEE', department: 'Sales', job_title: 'Enterprise Account Lead', team_code: null, locale: 'hi' },
  { name: 'Kabir Rao', email: 'kabir.rao@nexora.demo', role: 'AGENT', department: 'IT', job_title: 'Lead IT Support Engineer', team_code: 'IT', locale: 'en' },
  { name: 'Meera Iyer', email: 'meera.iyer@nexora.demo', role: 'AGENT', department: 'HR', job_title: 'Senior People Partner', team_code: 'HR', locale: 'en' },
  { name: 'Tanvi Nair', email: 'tanvi.nair@nexora.demo', role: 'AGENT', department: 'Payroll', job_title: 'Payroll Lead', team_code: 'PAY', locale: 'en' },
  { name: 'Dev Malhotra', email: 'dev.malhotra@nexora.demo', role: 'AGENT', department: 'Facilities', job_title: 'Workplace Safety Lead', team_code: 'FAC', locale: 'en' },
  { name: 'Sanya Verma', email: 'sanya.verma@nexora.demo', role: 'ADMIN', department: 'Operations', job_title: 'VP Workplace Ops', team_code: null, locale: 'en' },
];

const KB_ARTICLES = [
  {
    article_code: 'KB-101', category: 'HR', tags: 'leave,pto,earned,casual,sick,carry-forward',
    title: 'Annual Leave Policy & Carry-Forward Rules', title_hi: 'वार्षिक अवकाश नीति और कैरी-फ़ॉरवर्ड नियम',
    summary: 'Employees receive 18 Earned, 8 Casual, and 10 Sick days annually. Up to 12 Earned days carry forward.',
    summary_hi: 'कर्मचारियों को प्रति वर्ष 18 अर्जित, 8 आकस्मिक और 10 बीमारी अवकाश मिलते हैं। अधिकतम 12 अर्जित कैरी-फ़ॉरवर्ड।',
    content_md: '## Leave Entitlement\n- **Earned Leave:** 18 days/year (up to 12 carry forward)\n- **Casual Leave:** 8 days/year (lapses 31 Dec)\n- **Sick Leave:** 10 days/year (medical note beyond 3 consecutive days)\n\nLive balances pull directly from MySQL inside AceVector Assistant.',
    content_md_hi: '## अवकाश पात्रता\n- **अर्जित:** 18 दिन/वर्ष (अधिकतम 12 कैरी-फ़ॉरवर्ड)\n- **आकस्मिक:** 8 दिन/वर्ष\n- **बीमारी:** 10 दिन/वर्ष\n\nलाइव बैलेंस AceVector सहायक में देखें।',
  },
  {
    article_code: 'KB-102', category: 'IT', tags: 'vpn,disconnect,wireguard,staging,certificate,network',
    title: 'VPN Setup & Frequent Disconnection Recovery', title_hi: 'VPN सेटअप और डिस्कनेक्ट समाधान',
    summary: 'Refresh corporate VPN profile, verify split-tunnel DNS, and re-auth SSO after OS updates.',
    summary_hi: 'OS अपडेट के बाद VPN प्रोफ़ाइल रीफ़्रेश करें, DNS जांचें और SSO पुनः प्रमाणित करें।',
    content_md: '## Recovery Steps\n1. Update VPN client to v4.8+.\n2. Clear stale session tokens and re-authenticate via SSO + MFA.\n3. Disable IPv6 on flaky Wi-Fi networks.\n4. Attach disconnect timestamps when filing a ticket.',
    content_md_hi: '## समाधान चरण\n1. VPN क्लाइंट v4.8+ पर अपडेट करें।\n2. पुराने सत्र हटाएं और SSO + MFA से जुड़ें।\n3. Wi-Fi पर IPv6 बंद कर जांचें।\n4. सटीक समय संलग्न करें।',
  },
  {
    article_code: 'KB-103', category: 'IT', tags: 'phishing,security,mfa,session,compromise,email',
    title: 'Phishing Click & Account Compromise Protocol', title_hi: 'फ़िशिंग लिंक और अकाउंट समझौता प्रोटोकॉल',
    summary: 'Never stop at password reset — revoke active sessions, audit MFA, and inspect mailbox forwarding rules.',
    summary_hi: 'केवल पासवर्ड रीसेट पर्याप्त नहीं — सक्रिय सत्र रद्द करें, MFA और मेल नियम जांचें।',
    content_md: '## Containment Checklist\n1. Force password reset **once** (skip if already done).\n2. **Revoke all active OAuth/browser sessions**.\n3. Audit MFA device list.\n4. Check inbox forwarding rules.\n5. Never declare account safe before security log sign-off.',
    content_md_hi: '## नियंत्रण चेकलिस्ट\n1. पासवर्ड रीसेट एक बार करें।\n2. सभी सक्रिय सत्र रद्द करें।\n3. MFA डिवाइस सूची जांचें।\n4. मेल फ़ॉरवर्डिंग नियम जांचें।\n5. ऑडिट लॉग सत्यापन से पहले सुरक्षित न मानें।',
  },
  {
    article_code: 'KB-104', category: 'IT', tags: 'battery,swollen,hardware,safety,thermal,laptop',
    title: 'Swollen Laptop Battery & Thermal Safety Procedure', title_hi: 'फूली बैटरी और थर्मल सुरक्षा प्रक्रिया',
    summary: 'Unplug immediately, never press or puncture, place on non-flammable surface, escalate Critical.',
    summary_hi: 'तुरंत अनप्लग करें, दबाएँ नहीं, गैर-ज्वलनशील सतह पर रखें और Critical एस्केलेट करें।',
    content_md: '## Safety Protocol\n1. Unplug power adapter if safe.\n2. Power off and place on flat non-flammable surface.\n3. Never press, bend, or open chassis.\n4. Escalate **Critical** to IT Hardware & Facilities.',
    content_md_hi: '## सुरक्षा प्रोटोकॉल\n1. चार्जर तुरंत हटाएँ।\n2. बंद कर समतल गैर-ज्वलनशील सतह पर रखें।\n3. दबाएँ या खोलें नहीं।\n4. Critical एस्केलेट करें।',
  },
  {
    article_code: 'KB-105', category: 'Payroll', tags: 'tds,tax,payslip,salary,form16,regime',
    title: 'Payslip TDS Deductions & Tax Regime Sync', title_hi: 'पेस्लिप TDS कटौती और टैक्स रेजीम सिंक',
    summary: 'Unexpected TDS usually reflects pending investment proofs or old/new regime mismatch after the 20th cutoff.',
    summary_hi: 'उच्च TDS अक्सर 20 तारीख के कटऑफ़ के बाद निवेश प्रमाण या टैक्स रेजीम मिसमैच से होता है।',
    content_md: '## Check Before Filing\n- Verify selected regime in HRIS.\n- Confirm investment proof submission date.\n- Never send bank passwords or OTPs in tickets.',
    content_md_hi: '## टिकट से पहले जांचें\n- HRIS में टैक्स रेजीम देखें।\n- निवेश प्रमाण तिथि की पुष्टि करें।\n- कभी पासवर्ड/OTP साझा न करें।',
  },
  {
    article_code: 'KB-106', category: 'Finance', tags: 'reimbursement,expense,receipt,gst,claim,travel',
    title: 'Expense Reimbursement Checklist & Payout SLA', title_hi: 'खर्च रिम्बर्समेंट चेकलिस्ट और भुगतान SLA',
    summary: 'Requires itemized GST invoices, manager approval within 48h, settled in bi-weekly payout.',
    summary_hi: 'आइटमाइज़्ड GST बिल और 48 घंटे में मैनेजर स्वीकृति आवश्यक है।',
    content_md: '## Required Docs\n- Itemized GST invoice.\n- Claim ID, date, and business justification.\n- Manager approvals over 48h escalate automatically.',
    content_md_hi: '## आवश्यक दस्तावेज़\n- आइटमाइज़्ड GST बिल।\n- क्लेम आईडी और तारीख।\n- 48 घंटे से अधिक लंबित दावे एस्केलेट होते हैं।',
  },
  {
    article_code: 'KB-107', category: 'HR', tags: 'relocation,new joiner,moving,allowance,onboarding',
    title: 'New Joiner Relocation Allowance FAQ', title_hi: 'नए कर्मचारी रीलोकेशन भत्ता FAQ',
    summary: 'Relocations >150 km cover up to ₹50,000 verified moving costs and 14 days transit stay.',
    summary_hi: '150 किमी से अधिक के स्थानांतरण पर ₹50,000 तक खर्च और 14 दिन अस्थायी आवास कवर होता है।',
    content_md: '## Eligibility\n- Move >150 km from permanent address.\n- Submit GST moving bills within 60 days of joining.',
    content_md_hi: '## पात्रता\n- 150 किमी से अधिक स्थानांतरण।\n- जॉइनिंग के 60 दिनों में GST बिल जमा करें।',
  },
  {
    article_code: 'KB-108', category: 'Facilities', tags: 'hvac,ac,safety,electrical,hazard,office',
    title: 'Workplace Safety & Facilities Escalation Guide', title_hi: 'कार्यस्थल सुरक्षा और फैसिलिटीज़ एस्केलेशन गाइड',
    summary: 'Flag electrical hazards, exposed wiring, or water leaks near outlets as Critical (1h SLA).',
    summary_hi: 'खुले तार या बिजली पैनल के पास रिसाव को Critical (1h SLA) में रिपोर्ट करें।',
    content_md: '## SLA Guide\n- **Critical (1h):** Exposed wire, sparks, water near power.\n- **Medium (24h):** HVAC comfort, desk lights, access badges.',
    content_md_hi: '## SLA गाइड\n- **क्रिटिकल (1h):** खुला तार, चिंगारी, रिसाव।\n- **मध्यम (24h):** AC, लाइट, एक्सेस कार्ड।',
  },
];

function hoursAgo(h) { return new Date(Date.now() - h * 3600 * 1000); }
function daysAgo(d) { return hoursAgo(d * 24); }

export async function seedDemoData({ reset = false } = {}) {
  await initDatabase({ fresh: reset });
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();
    if (!reset) {
      const [[existing]] = await conn.query('SELECT COUNT(*) AS cnt FROM tickets');
      if (Number(existing?.cnt || 0) > 0) {
        console.log('[db:seed] Already seeded. Use --reset to rebuild.');
        await conn.commit();
        return;
      }
    }

    const teamMap = {};
    for (const t of TEAMS) {
      const [res] = await conn.query(
        `INSERT INTO teams (code, name, name_hi, category_key, description, description_hi, contact_alias, sla_critical_hrs, sla_high_hrs, sla_medium_hrs, sla_low_hrs)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [t.code, t.name, t.name_hi, t.category_key, t.description, t.description_hi, t.contact_alias, t.sla_critical_hrs, t.sla_high_hrs, t.sla_medium_hrs, t.sla_low_hrs]
      );
      teamMap[t.code] = { ...t, id: res.insertId };
      teamMap[t.category_key] = teamMap[t.code];
    }

    const hash = await bcrypt.hash('Nexora@123', 10);
    const userMap = {};
    for (const u of USERS) {
      const teamId = u.team_code ? teamMap[u.team_code].id : null;
      const [res] = await conn.query(
        `INSERT INTO users (name, email, password_hash, role, department, job_title, team_id, preferred_locale, is_demo_account)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [u.name, u.email, hash, u.role, u.department, u.job_title, teamId, u.locale]
      );
      userMap[u.email] = { ...u, id: res.insertId, team_id: teamId };
      if (u.role === 'EMPLOYEE') {
        const bal = u.email.startsWith('aarav') ? [11.5, 18, 3, 8, 7, 10] : u.email.startsWith('neha') ? [14, 18, 5, 8, 9, 10] : [9.5, 18, 2, 8, 8, 10];
        await conn.query(
          'INSERT INTO leave_balances (user_id, earned_remaining, earned_total, casual_remaining, casual_total, sick_remaining, sick_total) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [res.insertId, ...bal]
        );
      }
    }

    for (const a of KB_ARTICLES) {
      await conn.query(
        `INSERT INTO kb_articles (article_code, title, title_hi, category, tags, summary, summary_hi, content_md, content_md_hi, view_count, helpful_count, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [a.article_code, a.title, a.title_hi, a.category, a.tags, a.summary, a.summary_hi, a.content_md, a.content_md_hi, Math.floor(140 + Math.random() * 380), Math.floor(30 + Math.random() * 80), userMap['sanya.verma@nexora.demo'].id]
      );
    }

    const seedTickets = [
      {
        code: 'NXR-1001',
        subject: 'Suspected phishing link click and account audit',
        description: 'I accidentally clicked a fake payroll verification phishing link this morning and typed my work password before realizing it looked suspicious.',
        requester: 'neha.kapoor@nexora.demo', requester_team: 'Product Design', owner: 'kabir.rao@nexora.demo',
        status: 'In Progress', source: 'conversational', createdHoursAgo: 1.5,
        messages: [
          { from: 'kabir.rao@nexora.demo', internal: false, body: 'Thanks for reporting promptly, Neha. I forced a password reset on your SSO account right away. Could you confirm you completed the reset?', hoursAfter: 0.3 },
          { from: 'kabir.rao@nexora.demo', internal: true, body: 'TODO: need to still revoke active OAuth sessions, inspect mailbox forwarding rules, and verify MFA before marking safe.', hoursAfter: 0.5 },
          { from: 'neha.kapoor@nexora.demo', internal: false, body: 'Yes, I already reset my password and signed back in. Is my account completely safe now?', hoursAfter: 0.9 },
        ],
      },
      {
        code: 'NXR-1002',
        subject: 'Swollen laptop battery safety hazard',
        description: 'My issued laptop battery is not charging and the bottom chassis looks swollen and bulging near the trackpad.',
        requester: 'aarav.mehta@nexora.demo', requester_team: 'Engineering', owner: 'kabir.rao@nexora.demo',
        status: 'Open', source: 'conversational', createdHoursAgo: 0.6,
        messages: [
          { from: 'kabir.rao@nexora.demo', internal: false, body: 'Keep it unplugged on a non-flammable surface. Please attach a safe underside photo without pressing on it.', hoursAfter: 0.2 },
        ],
      },
      {
        code: 'NXR-1003',
        subject: 'Frequent VPN disconnection blocking staging access',
        description: 'Since updating to the latest OS patch, my corporate VPN disconnects every 5 minutes and I cannot reach staging. Urgent blocker.',
        requester: 'aarav.mehta@nexora.demo', requester_team: 'Engineering', owner: 'kabir.rao@nexora.demo',
        status: 'In Progress', source: 'conversational', createdHoursAgo: 4,
        messages: [
          { from: 'kabir.rao@nexora.demo', internal: false, body: 'Pushed a refreshed VPN profile and restarted your client session. Let me know if drops continue.', hoursAfter: 1 },
          { from: 'aarav.mehta@nexora.demo', internal: false, body: 'Still disconnecting every few minutes even after restarting the VPN client.', hoursAfter: 2.5 },
        ],
      },
      {
        code: 'NXR-1004',
        subject: 'Corporate VPN session drops during client demos',
        description: 'VPN drops repeatedly during external Zoom screen shares. Sales CRM staging links time out.',
        requester: 'rohan.joshi@nexora.demo', requester_team: 'Sales', owner: 'kabir.rao@nexora.demo',
        status: 'Open', source: 'structured', createdHoursAgo: 5, messages: [],
      },
      {
        code: 'NXR-1005',
        subject: 'VPN timeout after MacBook sleep wake',
        description: 'Every time my MacBook wakes from sleep, corporate VPN stays stuck connecting and needs a reboot.',
        requester: 'neha.kapoor@nexora.demo', requester_team: 'Product Design', owner: 'kabir.rao@nexora.demo',
        status: 'Resolved', resolvedDaysAgo: 4, csat: 5, source: 'structured', createdHoursAgo: 140,
        messages: [
          { from: 'kabir.rao@nexora.demo', internal: false, body: 'Cleared stale certificate cache and upgraded VPN client to v4.8.', hoursAfter: 3 },
          { from: 'neha.kapoor@nexora.demo', internal: false, body: 'Works cleanly after sleep now, thanks!', hoursAfter: 5 },
        ],
      },
      {
        code: 'NXR-1006',
        subject: 'Unexpected TDS tax deduction spike on payslip',
        description: 'My payslip shows a much higher TDS deduction than expected even though I submitted my investment declaration last week.',
        requester: 'aarav.mehta@nexora.demo', requester_team: 'Engineering', owner: 'tanvi.nair@nexora.demo',
        status: 'Waiting on Employee', source: 'structured', createdHoursAgo: 16,
        messages: [{ from: 'tanvi.nair@nexora.demo', internal: false, body: 'Reviewed payslip calculation. Declarations past the 20th reflect next cycle. Please attach the submission receipt.', hoursAfter: 3 }],
      },
      {
        code: 'NXR-1007',
        subject: 'Tax regime mismatch on monthly payslip',
        description: 'Payroll processed my salary under old tax regime instead of new regime selected in HRIS. Wrong amount deducted.',
        requester: 'rohan.joshi@nexora.demo', requester_team: 'Sales', owner: 'tanvi.nair@nexora.demo',
        status: 'In Progress', source: 'conversational', createdHoursAgo: 10,
        messages: [{ from: 'tanvi.nair@nexora.demo', internal: true, body: 'Checking HRIS sync flag — recurring TDS issue this week.', hoursAfter: 2 }],
      },
      {
        code: 'NXR-1008',
        subject: 'Quarterly bonus TDS clarification',
        description: 'Please explain why TDS was deducted at 20% on my quarterly performance bonus payslip.',
        requester: 'neha.kapoor@nexora.demo', requester_team: 'Product Design', owner: 'tanvi.nair@nexora.demo',
        status: 'Resolved', resolvedDaysAgo: 7, csat: 5, source: 'structured', createdHoursAgo: 210,
        messages: [{ from: 'tanvi.nair@nexora.demo', internal: false, body: 'Shared marginal slab adjustment breakdown worksheet.', hoursAfter: 5 }],
      },
      {
        code: 'NXR-1009',
        subject: 'Travel expense reimbursement claim pending',
        description: 'Travel reimbursement claim #EXP-4418 submitted 12 days ago with GST invoice is still pending approval.',
        requester: 'rohan.joshi@nexora.demo', requester_team: 'Sales', owner: 'tanvi.nair@nexora.demo',
        status: 'Open', source: 'structured', createdHoursAgo: 62, messages: [],
      },
      {
        code: 'NXR-1010',
        subject: 'Client dinner reimbursement receipt resubmission',
        description: 'Resubmitting itemized GST invoice for claim #EXP-4201.',
        requester: 'rohan.joshi@nexora.demo', requester_team: 'Sales', owner: 'tanvi.nair@nexora.demo',
        status: 'Resolved', resolvedDaysAgo: 8, csat: 5, source: 'structured', createdHoursAgo: 260,
        messages: [{ from: 'tanvi.nair@nexora.demo', internal: false, body: 'Verified itemized bill and queued payout.', hoursAfter: 6 }],
      },
      {
        code: 'NXR-1011',
        subject: 'Relocation allowance eligibility clarification',
        description: 'What moving costs qualify under the relocation allowance policy for new joiners?',
        requester: 'neha.kapoor@nexora.demo', requester_team: 'Product Design', owner: 'meera.iyer@nexora.demo',
        status: 'Resolved', resolvedDaysAgo: 5, csat: 4, source: 'assistant', createdHoursAgo: 132,
        messages: [{ from: 'meera.iyer@nexora.demo', internal: false, body: 'Shared KB-107 covering ₹50,000 cap and 60-day submission window.', hoursAfter: 2 }],
      },
      {
        code: 'NXR-1012',
        subject: 'Relocation transit stay extension policy',
        description: 'Can relocation transit hotel stay extend past 14 days if movers are delayed?',
        requester: 'aarav.mehta@nexora.demo', requester_team: 'Engineering', owner: 'meera.iyer@nexora.demo',
        status: 'Open', source: 'assistant', createdHoursAgo: 12, messages: [],
      },
      {
        code: 'NXR-1013',
        subject: 'Exposed electrical wire near Floor 4 pantry',
        description: 'There is an exposed wire hanging loose beneath the socket near Floor 4 pantry coffee station with water nearby. Unsafe.',
        requester: 'neha.kapoor@nexora.demo', requester_team: 'Product Design', owner: 'dev.malhotra@nexora.demo',
        status: 'Open', source: 'conversational', createdHoursAgo: 0.35,
        messages: [{ from: 'dev.malhotra@nexora.demo', internal: false, body: 'Area cordoned off and building electrician dispatched immediately.', hoursAfter: 0.1 }],
      },
      {
        code: 'NXR-1014',
        subject: 'Meeting room Orion AC not cooling',
        description: 'AC in Floor 3 meeting room Orion has been stuck at 29°C since morning.',
        requester: 'aarav.mehta@nexora.demo', requester_team: 'Engineering', owner: 'dev.malhotra@nexora.demo',
        status: 'Resolved', resolvedDaysAgo: 6, csat: 4, source: 'structured', createdHoursAgo: 168,
        messages: [{ from: 'dev.malhotra@nexora.demo', internal: false, body: 'Thermostat recalibrated to 22°C.', hoursAfter: 4 }],
      },
      {
        code: 'NXR-1015',
        subject: 'Year-end earned leave carry-forward confirmation',
        description: 'No rush — checking how many earned leave days carry forward past Dec 31.',
        requester: 'rohan.joshi@nexora.demo', requester_team: 'Sales', owner: 'meera.iyer@nexora.demo',
        status: 'Closed', resolvedDaysAgo: 12, csat: 5, source: 'assistant', createdHoursAgo: 310,
        messages: [{ from: 'meera.iyer@nexora.demo', internal: false, body: 'Up to 12 Earned Leave days carry forward automatically (KB-101).', hoursAfter: 4 }],
      },
      {
        code: 'NXR-1016',
        subject: 'Office Wi-Fi drops near Design Studio bay',
        description: 'Wi-Fi keeps dropping on Floor 2 Design Studio bay 4. Urgent before client review today.',
        requester: 'neha.kapoor@nexora.demo', requester_team: 'Product Design', owner: 'kabir.rao@nexora.demo',
        status: 'Open', source: 'structured', createdHoursAgo: 18, messages: [], // Intentionally overdue un-escalated so Admin SLA Sweep demo fires live!
      },
    ];

    const createdRefs = [];
    for (const s of seedTickets) {
      const triage = runRuleBasedTriage({ subject: s.subject, description: s.description, requesterTeam: s.requester_team, locale: 'en' });
      const team = teamMap[triage.category] || teamMap.GEN;
      const reqUser = userMap[s.requester];
      const ownUser = userMap[s.owner];
      const createdAt = hoursAgo(s.createdHoursAgo);
      const slaDueAt = addHours(createdAt, computeSlaHours(team, triage.priority));
      const resolvedAt = s.resolvedDaysAgo != null ? daysAgo(s.resolvedDaysAgo) : null;
      const closedAt = s.status === 'Closed' ? resolvedAt : null;
      const escalated = triage.safety.flagged && triage.safety.severity === 'critical';
      const pipeline = buildPipelineTrace({
        safety: triage.safety, category: triage.category, priority: triage.priority,
        categoryReason: triage.category_reason, priorityReason: triage.priority_reason,
        matchedSignals: triage.matched_signals, matchStrength: triage.match_strength,
        engine: 'fallback',
      });

      const [ins] = await conn.query(
        `INSERT INTO tickets (
           ticket_code, subject, description, requester_id, requester_team,
           category, priority, priority_reason, classification_reason, matched_signals_json, pipeline_trace_json,
           ai_engine, source, safety_flag, safety_severity, safety_summary, safety_guidance_json,
           root_cause_topic, status, assigned_team_id, assigned_owner_id,
           sla_due_at, escalated, escalated_at, escalation_reason,
           csat_rating, resolved_at, closed_at, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'fallback', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          s.code, s.subject, s.description, reqUser.id, s.requester_team,
          triage.category, triage.priority, triage.priority_reason, triage.category_reason,
          JSON.stringify(triage.matched_signals), JSON.stringify(pipeline),
          s.source, triage.safety.flag, triage.safety.severity, triage.safety.summaryEn,
          JSON.stringify(triage.safety.guidanceEn), triage.root_cause_topic,
          s.status, team.id, ownUser.id, slaDueAt,
          escalated ? 1 : 0, escalated ? createdAt : null, escalated ? triage.safety.escalationNote : null,
          s.csat || null, resolvedAt, closedAt, createdAt, resolvedAt || createdAt,
        ]
      );
      const tid = ins.insertId;
      createdRefs.push({ tid, code: s.code, escalated, safety: triage.safety, createdAt });

      await conn.query(
        `INSERT INTO audit_logs (ticket_id, actor_id, action, field_name, new_value, note, created_at)
         VALUES (?, ?, 'ticket_created', 'status', 'Open', ?, ?)`,
        [tid, reqUser.id, `Seeded fictional ticket — ${triage.category} / ${triage.priority}`, createdAt]
      );
      if (escalated) {
        await conn.query(
          `INSERT INTO audit_logs (ticket_id, actor_id, action, field_name, new_value, note, created_at)
           VALUES (?, NULL, 'safety_escalated', 'safety_flag', ?, ?, ?)`,
          [tid, triage.safety.flag, triage.safety.escalationNote, createdAt]
        );
      }
      for (const m of s.messages) {
        await conn.query(
          'INSERT INTO ticket_messages (ticket_id, sender_id, body, is_internal, created_at) VALUES (?, ?, ?, ?, ?)',
          [tid, userMap[m.from].id, m.body, m.internal ? 1 : 0, addHours(createdAt, m.hoursAfter)]
        );
      }
      await conn.query(
        `INSERT INTO ai_interactions (user_id, ticket_id, feature, engine, model_used, latency_ms, language, input_excerpt, output_json, deflected, created_at)
         VALUES (?, ?, 'triage', 'fallback', 'deterministic-rule-engine', 0, 'en', ?, ?, 0, ?)`,
        [reqUser.id, tid, s.subject.slice(0, 250), JSON.stringify({ category: triage.category, priority: triage.priority }), createdAt]
      );
    }

    for (const [email, excerpt, deflected, hAgo] of [
      ['aarav.mehta@nexora.demo', 'How many leaves do I have left?', 1, 18],
      ['rohan.joshi@nexora.demo', 'मेरी कितनी छुट्टी बची है?', 1, 8],
      ['neha.kapoor@nexora.demo', 'Relocation allowance cap', 1, 36],
      ['aarav.mehta@nexora.demo', 'VPN keeps dropping every 5 minutes', 0, 5],
    ]) {
      await conn.query(
        `INSERT INTO ai_interactions (user_id, ticket_id, feature, engine, model_used, latency_ms, language, input_excerpt, deflected, created_at)
         VALUES (?, NULL, 'kb_assistant', 'fallback', 'deterministic-kb-retrieval', 0, ?, ?, ?, ?)`,
        [userMap[email].id, /[\u0900-\u097f]/.test(excerpt) ? 'hi' : 'en', excerpt, deflected, hoursAgo(hAgo)]
      );
    }

    const admin = userMap['sanya.verma@nexora.demo'];
    for (const ref of createdRefs.filter((x) => x.escalated)) {
      await conn.query(
        `INSERT INTO notifications (user_id, ticket_id, type, title, title_hi, body, body_hi, created_at)
         VALUES (?, ?, 'safety_escalation', ?, ?, ?, ?, ?)`,
        [admin.id, ref.tid, `Safety Escalation: ${ref.code}`, `सुरक्षा एस्केलेशन: ${ref.code}`, ref.safety.summaryEn, ref.safety.summaryHi, ref.createdAt]
      );
    }

    await conn.commit();
    await ensureEnterpriseSchema();
    console.log(`[db:seed] AceVector seeded: ${TEAMS.length} teams, ${USERS.length} users, ${KB_ARTICLES.length} KB guides, ${seedTickets.length} tickets. Password: Nexora@123`);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  seedDemoData({ reset: process.argv.includes('--reset') })
    .then(() => process.exit(0))
    .catch((err) => { console.error('[db:seed] Failed:', err.message); process.exit(1); });
}
