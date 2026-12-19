import { evaluateSafetySentinel } from './safety.js';

const CATEGORY_RULES = [
  {
    category: 'Payroll',
    keywords: ['salary', 'payroll', 'payslip', 'pay slip', 'tax', 'tds', 'form 16', 'pf', 'provident fund', 'bonus', 'stipend', 'deduction', 'overtime', 'bank account', 'सैलरी', 'वेतन', 'पेरोल', 'पेस्लिप', 'टैक्स', 'टीडीएस', 'पीएफ', 'बोनस'],
    reasonEn: 'Matched payroll/compensation keywords (salary, payslip, TDS, or deductions).',
    reasonHi: 'वेतन/पेरोल कीवर्ड (सैलरी, पेस्लिप, TDS या कटौती) से मिलान हुआ।',
  },
  {
    category: 'Finance',
    keywords: ['reimbursement', 'expense', 'invoice', 'receipt', 'travel claim', 'corporate card', 'vendor payment', 'budget', 'per diem', 'mileage', 'रिम्बर्समेंट', 'खर्च', 'बिल', 'इनवॉइस', 'यात्रा भत्ता'],
    reasonEn: 'Matched expense/reimbursement terms (invoice, receipt, or claim).',
    reasonHi: 'खर्च/रिम्बर्समेंट शब्दों (बिल, रसीद या दावा) से मिलान हुआ।',
  },
  {
    category: 'Facilities',
    keywords: ['ac ', 'air conditioning', 'temperature', 'chair', 'desk', 'ergonomic', 'badge', 'access card', 'parking', 'meeting room', 'elevator', 'washroom', 'water leak', 'exposed wire', 'electric', 'light', 'cafeteria', 'cleaning', 'पार्किंग', 'एसी', 'कुर्सी', 'डेस्क', 'मीटिंग रूम', 'एक्सेस कार्ड', 'पानी', 'बिजली', 'सफाई'],
    reasonEn: 'Matched office infrastructure/safety terms (HVAC, badge, desk, wiring, or room).',
    reasonHi: 'ऑफ़िस सुविधा/सुरक्षा शब्दों (AC, कार्ड, डेस्क, तार या कमरा) से मिलान हुआ।',
  },
  {
    category: 'HR',
    keywords: ['leave', 'pto', 'sick leave', 'casual leave', 'earned leave', 'holiday', 'onboarding', 'relocation', 'policy', 'insurance', 'mediclaim', 'maternity', 'paternity', 'resignation', 'notice period', 'appraisal', 'manager', 'harassment', 'posh', 'letter', 'employment verification', 'छुट्टी', 'अवकाश', 'नीति', 'बीमा', 'ऑनबोर्डिंग', 'जॉइनिंग', 'उत्पीड़न', 'स्थानांतरण'],
    reasonEn: 'Matched people/policy terms (leave, benefits, onboarding, relocation, or conduct).',
    reasonHi: 'कर्मचारी/नीति शब्दों (छुट्टी, लाभ, ऑनबोर्डिंग या आचरण) से मिलान हुआ।',
  },
  {
    category: 'IT',
    keywords: ['laptop', 'vpn', 'wifi', 'wi-fi', 'network', 'internet', 'password', 'mfa', 'sso', 'email', 'outlook', 'slack', 'teams', 'zoom', 'software', 'install', 'license', 'battery', 'charger', 'screen', 'keyboard', 'mouse', 'phishing', 'security', 'malware', 'git', 'staging', 'server', 'monitor', 'dock', 'लैपटॉप', 'वीपीएन', 'वाई-फाई', 'नेटवर्क', 'पासवर्ड', 'बैटरी', 'सॉफ़्टवेयर', 'फ़िशिंग', 'मॉनिटर'],
    reasonEn: 'Matched IT/hardware/security terms (laptop, VPN, Wi-Fi, SSO, or security).',
    reasonHi: 'आईटी/हार्डवेयर/सुरक्षा शब्दों (लैपटॉप, VPN, Wi-Fi या सुरक्षा) से मिलान हुआ।',
  },
];

const PRIORITY_SIGNALS = {
  Critical: ['outage', 'down for everyone', 'entire team blocked', 'production down', 'payroll missing', 'salary not credited', 'security breach', 'compromised', 'swollen', 'smoking', 'fire', 'injury', 'electric shock', 'पूरे टीम', 'सैलरी नहीं आई', 'डाउन'],
  High: ['urgent', 'asap', 'immediately', 'blocked', 'cannot work', "can't work", 'cannot log in', 'deadline today', 'client demo', 'disconnecting every', 'not working at all', 'wrong amount', 'double deducted', 'missing pay', 'तुरंत', 'अत्यावश्यक', 'जरूरी', 'काम रुका', 'लॉगिन नहीं', 'गलत रकम'],
  Low: ['whenever', 'no rush', 'general question', 'curious', 'future', 'optional', 'nice to have', 'next month', 'how do i', 'where can i find', 'policy question', 'कोई जल्दी नहीं', 'सामान्य सवाल'],
};

const TOPIC_MAP = [
  { topic: 'vpn-connectivity', label: 'VPN Connectivity Cluster', keywords: ['vpn', 'cisco', 'wireguard', 'staging', 'वीपीएन'] },
  { topic: 'wifi-network', label: 'Office Wi-Fi / Network Drops', keywords: ['wifi', 'wi-fi', 'network drop', 'packet loss', 'वाई-फाई'] },
  { topic: 'payroll-tds', label: 'Payroll & TDS Discrepancies', keywords: ['tds', 'tax deduction', 'payslip', 'salary', 'सैलरी', 'टीडीएस', 'पेस्लिप'] },
  { topic: 'battery-hardware', label: 'Laptop Battery & Hardware Safety', keywords: ['battery', 'swollen', 'charging', 'बैटरी'] },
  { topic: 'phishing-security', label: 'Phishing & Account Security', keywords: ['phish', 'suspicious link', 'otp', 'compromise', 'फ़िशिंग', 'फिशिंग'] },
  { topic: 'leave-policy', label: 'Leave Balance & Carry-Forward', keywords: ['leave', 'carry forward', 'sick leave', 'casual leave', 'छुट्टी'] },
  { topic: 'relocation-allowance', label: 'Relocation Allowance Questions', keywords: ['relocation', 'moving allowance', 'स्थानांतरण'] },
  { topic: 'reimbursement-delay', label: 'Reimbursement Claim Delays', keywords: ['reimbursement', 'expense', 'claim pending', 'रिम्बर्समेंट'] },
  { topic: 'hvac-facilities', label: 'HVAC / Meeting Room Comfort', keywords: ['ac ', 'air conditioning', 'temperature', 'too hot', 'too cold', 'एसी'] },
  { topic: 'electrical-safety', label: 'Workplace Electrical Safety', keywords: ['exposed wire', 'electric', 'short circuit', 'खुला तार', 'बिजली'] },
];

export function detectRootCauseTopic(text) {
  const lower = ` ${String(text || '').toLowerCase()} `;
  for (const item of TOPIC_MAP) {
    if (item.keywords.some((kw) => lower.includes(kw))) return item.topic;
  }
  return 'general-inquiry';
}

export function getTopicLabel(topicKey) {
  return TOPIC_MAP.find((t) => t.topic === topicKey)?.label || 'General Requests';
}

export function synthesizeSubject(text, category = 'General', locale = 'en') {
  const clean = String(text || '')
    .replace(/\s+/g, ' ')
    .replace(/^(hi|hello|hey|dear team|namaste|please help|i need help|i want to raise a ticket|create a ticket|mera|mujhe|नमस्ते|कृपया)[\s,.:;-]*/i, '')
    .replace(/[.!?]+$/, '')
    .trim();
  if (!clean) return locale === 'hi' ? `${category} सहायता अनुरोध` : `${category} support request`;

  const lower = clean.toLowerCase();
  if (/swollen|bulg/.test(lower) && /batter|बैटरी/.test(lower)) return locale === 'hi' ? 'लैपटॉप बैटरी फूलने की सुरक्षा समस्या' : 'Swollen laptop battery safety hazard';
  if (/phish|suspicious link|fake email|फ़िशिंग|फिशिंग/.test(lower)) return locale === 'hi' ? 'संदिग्ध फ़िशिंग लिंक व अकाउंट जांच' : 'Suspected phishing link and account audit';
  if (/exposed wire|live wire|खुला तार|खुले तार/.test(lower)) return locale === 'hi' ? 'कार्यस्थल पर खुले तार का सुरक्षा खतरा' : 'Exposed electrical wire workplace safety hazard';
  if (/vpn/.test(lower) && /(disconnect|drop|fail|connect|error|timeout)/.test(lower)) return locale === 'hi' ? 'VPN कनेक्शन बार-बार टूटने की समस्या' : 'Frequent VPN disconnection blocking access';
  if (/wi[- ]?fi/.test(lower) && /(drop|disconnect|slow|connect)/.test(lower)) return locale === 'hi' ? 'लैपटॉप Wi-Fi कनेक्टिविटी समस्या' : 'Laptop Wi-Fi intermittent disconnection issue';
  if (/tds|tax/.test(lower) && /(deduct|wrong|high|double|payslip|regime)/.test(lower)) return locale === 'hi' ? 'पेस्लिप में TDS कटौती संबंधी जांच' : 'Payslip TDS deduction discrepancy review';
  if (/reimburs|expense|रिम्बर्समेंट/.test(lower)) return locale === 'hi' ? 'खर्च रिम्बर्समेंट स्थिति जांच' : 'Expense reimbursement claim status review';
  if (/relocation|स्थानांतरण/.test(lower)) return locale === 'hi' ? 'रीलोकेशन भत्ता नीति स्पष्टीकरण' : 'New joiner relocation allowance clarification';
  if (/leave|छुट्टी/.test(lower)) return locale === 'hi' ? 'छुट्टी शेष एवं नीति स्पष्टीकरण' : 'Leave balance and policy clarification';

  const words = clean.split(' ').filter(Boolean).slice(0, 8);
  let title = words.join(' ');
  if (title.length > 68) title = `${title.slice(0, 65).trim()}…`;
  return title.charAt(0).toUpperCase() + title.slice(1);
}

export function buildPipelineTrace({ safety, category, priority, categoryReason, priorityReason, matchedSignals, matchStrength, duplicates = [], kbMatches = [], engine = 'fallback', latencyMs = 0 }) {
  return [
    {
      stage: 'safety_sentinel',
      label: 'Safety Sentinel',
      status: safety.flagged ? (safety.severity === 'critical' ? 'triggered' : 'advisory') : 'clear',
      summary: safety.flagged ? safety.flag.replace(/_/g, ' ') : 'No hazard/compromise rules fired',
      detail: safety.flagged ? safety.summaryEn : 'Checked 5 deterministic hazard, phishing, conduct, and fraud rules.',
    },
    {
      stage: 'category_classifier',
      label: 'Category Classifier',
      status: matchStrength === 'fallback' ? 'fallback' : 'matched',
      summary: `${category} (${matchStrength})`,
      detail: categoryReason,
      signals: matchedSignals.slice(0, 5),
    },
    {
      stage: 'priority_sla',
      label: 'Priority & SLA Rules',
      status: priority === 'Critical' ? 'triggered' : 'matched',
      summary: `${priority} priority`,
      detail: priorityReason,
    },
    {
      stage: 'duplicate_kb',
      label: 'Duplicate & KB Check',
      status: duplicates.length > 0 ? 'advisory' : (kbMatches.length > 0 ? 'matched' : 'clear'),
      summary: `${duplicates.length} similar · ${kbMatches.length} KB guide(s)`,
      detail: `Engine: ${engine}${latencyMs ? ` (${latencyMs}ms)` : ''}`,
    },
  ];
}

export function runRuleBasedTriage({ subject = '', description = '', requesterTeam = '', locale = 'en' }) {
  const combined = ` ${subject} ${description} `.toLowerCase();
  const safety = evaluateSafetySentinel(`${subject} ${description}`, locale);

  const scored = CATEGORY_RULES.map((rule) => {
    const hits = rule.keywords.filter((kw) => combined.includes(kw));
    return { ...rule, hits, score: hits.length };
  }).sort((a, b) => b.score - a.score);

  let category = 'General';
  let matchedSignals = [];
  let categoryReasonEn = 'No department-specific keywords matched; routed to General Helpdesk for manual review.';
  let categoryReasonHi = 'किसी विशिष्ट विभाग के कीवर्ड नहीं मिले; मानवीय समीक्षा के लिए जनरल हेल्पडेस्क को रूट किया गया।';
  let matchStrength = 'fallback';

  if (safety.flagged && safety.recommendedCategory) {
    category = safety.recommendedCategory;
    matchedSignals = [`safety:${safety.flag}`];
    categoryReasonEn = `Safety Sentinel rule (${safety.flag.replace(/_/g, ' ')}) assigned ${category} as primary response team.`;
    categoryReasonHi = `सेफ़्टी सेंटिनल नियम (${safety.flag.replace(/_/g, ' ')}) ने ${category} टीम को प्राथमिक उत्तरदायी चुना।`;
    matchStrength = 'rule-override';
  } else if (scored[0].score > 0) {
    category = scored[0].category;
    matchedSignals = scored[0].hits.slice(0, 5);
    categoryReasonEn = `${scored[0].reasonEn} Matched: ${matchedSignals.join(', ')}.`;
    categoryReasonHi = `${scored[0].reasonHi} मिलान शब्द: ${matchedSignals.join(', ')}.`;
    matchStrength = scored[0].score >= 2 ? 'strong' : 'moderate';
  }

  let priority = 'Medium';
  let priorityReasonEn = 'Default Medium priority: standard request without outage or safety blocker signals.';
  let priorityReasonHi = 'डिफ़ॉल्ट मध्यम प्राथमिकता: कोई रुकावट या सुरक्षा खतरा नहीं मिला।';

  if (safety.flagged && safety.forcePriority) {
    priority = safety.forcePriority;
    priorityReasonEn = `Escalated to ${priority} by Smart Safety Sentinel: ${safety.summaryEn}`;
    priorityReasonHi = `स्मार्ट सेफ़्टी सेंटिनल द्वारा ${priority} पर एस्केलेट: ${safety.summaryHi}`;
  } else {
    const critHits = PRIORITY_SIGNALS.Critical.filter((kw) => combined.includes(kw));
    const highHits = PRIORITY_SIGNALS.High.filter((kw) => combined.includes(kw));
    const lowHits = PRIORITY_SIGNALS.Low.filter((kw) => combined.includes(kw));

    if (critHits.length > 0) {
      priority = 'Critical';
      matchedSignals = [...new Set([...matchedSignals, ...critHits.slice(0, 3)])];
      priorityReasonEn = `Critical rule triggered by severe impact keywords: ${critHits.slice(0, 3).join(', ')}.`;
      priorityReasonHi = `गंभीर प्रभाव वाले शब्दों से क्रिटिकल नियम लागू हुआ: ${critHits.slice(0, 3).join(', ')}.`;
    } else if (highHits.length > 0) {
      priority = 'High';
      matchedSignals = [...new Set([...matchedSignals, ...highHits.slice(0, 3)])];
      priorityReasonEn = `High rule triggered because work is blocked/urgent: ${highHits.slice(0, 3).join(', ')}.`;
      priorityReasonHi = `काम रुकने/अत्यावश्यक संकेत से हाई नियम लागू हुआ: ${highHits.slice(0, 3).join(', ')}.`;
    } else if (lowHits.length > 0) {
      priority = 'Low';
      matchedSignals = [...new Set([...matchedSignals, ...lowHits.slice(0, 2)])];
      priorityReasonEn = `Low rule triggered because request is non-urgent: ${lowHits.slice(0, 2).join(', ')}.`;
      priorityReasonHi = `गैर-तत्काल प्रश्न का संकेत मिलने पर लो नियम लागू हुआ: ${lowHits.slice(0, 2).join(', ')}.`;
    }
  }

  const cleanSubject = subject.trim().length >= 6 && subject.trim().length <= 120
    ? subject.trim()
    : synthesizeSubject(description || subject, category, locale);

  const categoryReason = locale === 'hi' ? categoryReasonHi : categoryReasonEn;
  const priorityReason = locale === 'hi' ? priorityReasonHi : priorityReasonEn;

  return {
    subject: cleanSubject,
    category,
    priority,
    requester_team: requesterTeam || 'General',
    category_reason: categoryReason,
    priority_reason: priorityReason,
    matched_signals: matchedSignals,
    match_strength: matchStrength,
    root_cause_topic: detectRootCauseTopic(`${cleanSubject} ${description}`),
    safety,
    pipeline: buildPipelineTrace({
      safety, category, priority, categoryReason, priorityReason, matchedSignals, matchStrength, engine: 'fallback',
    }),
    engine: 'fallback',
  };
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'has', 'not', 'are', 'was', 'were',
  'your', 'you', 'our', 'can', 'will', 'would', 'about', 'into', 'when', 'what', 'which', 'where',
  'who', 'how', 'why', 'please', 'help', 'need', 'issue', 'problem', 'ticket', 'getting', 'since',
  'also', 'very', 'just', 'been', 'being', 'there', 'here', 'my', 'me', 'his', 'her', 'its',
]);

export function extractTokens(text) {
  return new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\u0900-\u097f\s]/g, ' ')
      .split(/\s+/)
      .filter((tok) => tok.length >= 3 && !STOP_WORDS.has(tok))
  );
}

export function findSimilarTickets(queryText, candidateTickets, { excludeId = null, category = null, limit = 3 } = {}) {
  const qTokens = extractTokens(queryText);
  if (!qTokens.size) return [];

  return candidateTickets
    .filter((t) => !excludeId || Number(t.id) !== Number(excludeId))
    .map((t) => {
      const tTokens = extractTokens(`${t.subject} ${t.description} ${t.category}`);
      let overlap = 0;
      for (const tok of qTokens) if (tTokens.has(tok)) overlap += 1;
      const union = new Set([...qTokens, ...tTokens]).size || 1;
      let score = overlap / Math.min(qTokens.size, 6);
      if (category && t.category === category) score += 0.15;
      return { ticket: t, overlap, score, similarity_pct: Math.min(98, Math.round((overlap / union) * 100)) };
    })
    .filter((x) => x.overlap >= 2 && x.score >= 0.35)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ ticket, overlap, similarity_pct }) => ({
      id: ticket.id,
      ticket_code: ticket.ticket_code,
      subject: ticket.subject,
      category: ticket.category,
      status: ticket.status,
      priority: ticket.priority,
      shared_terms: overlap,
      similarity_pct,
    }));
}

export function findMatchingKbArticles(queryText, articles, { category = null, limit = 3 } = {}) {
  const qTokens = extractTokens(queryText);
  return articles
    .map((a) => {
      const hayTokens = extractTokens(`${a.title} ${a.title_hi} ${a.tags} ${a.summary} ${a.summary_hi}`);
      let overlap = 0;
      for (const tok of qTokens) if (hayTokens.has(tok)) overlap += 1;
      const boost = category && a.category === category ? 1.5 : 0;
      return { article: a, score: overlap + boost, overlap };
    })
    .filter((x) => x.score >= 1.5 || x.overlap >= 1)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ article }) => article);
}
