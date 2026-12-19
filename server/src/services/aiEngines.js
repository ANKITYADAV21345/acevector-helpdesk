import { z } from 'zod';
import { generateValidatedJson } from './gemini.js';
import { evaluateSafetySentinel } from './safety.js';
import {
  buildPipelineTrace,
  findMatchingKbArticles,
  findSimilarTickets,
  getTopicLabel,
  runRuleBasedTriage,
  synthesizeSubject,
} from './triage.js';

function detectInputLocale(text, preferredLocale = 'en') {
  if (/[\u0900-\u097f]/.test(String(text || ''))) return 'hi';
  return preferredLocale === 'hi' ? 'hi' : 'en';
}

/* ============================================================================
 * 1. CONTEXT-AWARE AI RESOLUTION ENGINE
 * Reads full conversation thread, excludes internal TODO plans from "completed",
 * and refuses to repeat already-attempted steps.
 * ============================================================================ */

const resolutionSchema = z.object({
  original_issue: z.string().min(4),
  agent_steps_attempted: z.array(z.string()),
  employee_confirmed_resolution: z.enum(['yes', 'no', 'unclear']),
  remaining_unresolved: z.array(z.string()),
  next_best_action: z.string().min(4),
  suggested_reply: z.string().min(10),
  do_not_repeat: z.array(z.string()),
});

const STEP_EXTRACTORS = [
  { rx: /\b(reset|changed)\b.{0,20}\bpassword\b|\bpassword\b.{0,12}\b(reset|changed)\b|पासवर्ड रिसेट|पासवर्ड बदल/i, labelEn: 'Password reset completed', labelHi: 'पासवर्ड रिसेट किया गया' },
  { rx: /\b(revok|sign(ed)? out|log(ged)? out|terminat)\b.{0,20}\b(session|token)|\b(session|token)s?\b.{0,12}\b(revok|terminat|cleared)/i, labelEn: 'Active sessions revoked', labelHi: 'सक्रिय सत्र रद्द किए गए' },
  { rx: /\b(mfa|2fa|two[- ]?factor|authenticator)\b/i, labelEn: 'MFA / 2FA verification checked', labelHi: 'MFA / 2FA सत्यापन जांचा गया' },
  { rx: /\b(restart|reboot)\b/i, labelEn: 'Device restart attempted', labelHi: 'डिवाइस रीस्टार्ट किया गया' },
  { rx: /\b(reinstall|clear(ed)? cache|driver|update(d)?)\b/i, labelEn: 'Software/driver reinstall or cache clear attempted', labelHi: 'सॉफ़्टवेयर/ड्राइवर या कैश रीसेट किया गया' },
  { rx: /\b(vpn)\b.{0,24}\b(reconnect|profile|config|client)/i, labelEn: 'VPN profile / reconnection tested', labelHi: 'VPN प्रोफ़ाइल पुनः कनेक्ट करके जांची गई' },
  { rx: /\b(photo|picture|image|screenshot|underside)\b/i, labelEn: 'Requested visual evidence / photo from employee', labelHi: 'कर्मचारी से फ़ोटो/स्क्रीनशॉट मांगा गया' },
  { rx: /\b(payslip|payroll|tax sheet|calculation|statement)\b.{0,24}\b(check|review|recalc|verified)/i, labelEn: 'Payroll calculation / payslip reviewed', labelHi: 'पेस्लिप/गणना की जांच की गई' },
  { rx: /\b(escalat|hardware team|facilities|security team)\b/i, labelEn: 'Escalated to specialist team', labelHi: 'विशेषज्ञ टीम को एस्केलेट किया गया' },
  { rx: /\b(loaner|replacement)\b/i, labelEn: 'Replacement / loaner device discussed', labelHi: 'वैकल्पिक/रिप्लेसमेंट डिवाइस पर चर्चा हुई' },
  { rx: /\b(refund|credit|reprocess|next cycle|payout)\b/i, labelEn: 'Payment adjustment / reprocessing noted', labelHi: 'भुगतान समायोजन/पुनर्प्रसंस्करण दर्ज किया गया' },
];

export async function runContextAwareResolution({ ticket, messages, kbArticles, locale = 'en' }) {
  const lang = locale === 'hi' ? 'hi' : 'en';
  const safety = evaluateSafetySentinel(`${ticket.subject} ${ticket.description}`, lang);
  const relevantKb = findMatchingKbArticles(`${ticket.subject} ${ticket.description} ${ticket.category}`, kbArticles, {
    category: ticket.category,
    limit: 3,
  });

  const transcript = messages.map((m) => ({
    role: m.sender_role,
    sender: m.sender_name,
    is_internal: Boolean(m.is_internal),
    body: m.body,
    created_at: m.created_at,
  }));

  const geminiResult = await generateValidatedJson({
    temperature: 0.2,
    schema: resolutionSchema,
    systemInstruction: [
      'You are AceVector Context-Aware AI Resolution Engine for an internal employee helpdesk.',
      `Respond strictly in ${lang === 'hi' ? 'Hindi (Devanagari)' : 'English'}.`,
      'Read the FULL conversation history before drafting.',
      'CRITICAL RULES:',
      '- Never repeat steps the agent already completed.',
      '- Treat internal notes labeled TODO / "need to still" as PENDING, NOT completed.',
      '- Never tell a user "do not click links" after they already clicked a phishing link.',
      '- Never claim an account or device is safe without physical/security audit.',
      '- Never leak internal-only notes verbatim into suggested_reply.',
    ].join('\n'),
    prompt: JSON.stringify({
      ticket: { code: ticket.ticket_code, subject: ticket.subject, description: ticket.description, category: ticket.category, priority: ticket.priority, status: ticket.status, safety_flag: safety.flag },
      conversation_history: transcript,
      grounded_kb: relevantKb.map((k) => ({ code: k.article_code, title: lang === 'hi' ? k.title_hi : k.title, summary: lang === 'hi' ? k.summary_hi : k.summary })),
    }),
  });

  if (geminiResult.ok) {
    return {
      ...geminiResult.data,
      safety,
      grounded_kb: relevantKb.map((k) => ({ id: k.id, article_code: k.article_code, title: lang === 'hi' ? k.title_hi : k.title })),
      engine: 'gemini',
      model_used: geminiResult.model_used,
      latency_ms: geminiResult.latency_ms,
      engine_note: lang === 'hi'
        ? `पूर्ण संवाद के आधार पर ${geminiResult.model_used} (${geminiResult.latency_ms}ms) द्वारा तैयार। भेजने से पहले समीक्षा करें।`
        : `Generated by ${geminiResult.model_used} (${geminiResult.latency_ms}ms) from the full thread. Review before sending.`,
    };
  }

  // Deterministic Context-Aware Fallback — skips internal TODO notes!
  const publicAgentMsgs = messages.filter((m) => m.sender_role !== 'EMPLOYEE' && !m.is_internal);
  const employeeReplies = messages.filter((m) => m.sender_role === 'EMPLOYEE');

  const agentText = publicAgentMsgs
    .map((m) => m.body)
    .join(' ')
    .replace(/\b(need to|still need to|will|going to|plan to|have not|haven't|not yet)\b[^.!\n]{0,60}/gi, '');

  const attempted = [];
  const doNotRepeat = [];
  for (const step of STEP_EXTRACTORS) {
    if (step.rx.test(agentText)) {
      const label = lang === 'hi' ? step.labelHi : step.labelEn;
      attempted.push(label);
      doNotRepeat.push(label);
    }
  }

  const latestEmp = employeeReplies.length ? employeeReplies[employeeReplies.length - 1].body : '';
  let confirmed = 'unclear';
  if (/\b(works now|resolved|fixed|thank you, it works|all good now|confirmed)\b|ठीक हो गया|हल हो गया|अब काम कर रहा/i.test(latestEmp)) {
    confirmed = 'yes';
  } else if (/\b(still|not working|same issue|failed again|didn't work|hasn't worked|did not help)\b|अभी भी|नहीं हुआ|काम नहीं/i.test(latestEmp) || employeeReplies.length >= 1) {
    confirmed = 'no';
  }

  const remaining = [];
  if (safety.flag === 'phishing_account_compromise') {
    if (!/session|token|revok/i.test(agentText)) remaining.push(lang === 'hi' ? 'सभी सक्रिय सत्र (active sessions) और OAuth टोकन रद्द करना शेष है।' : 'Revoke all active sessions / OAuth tokens.');
    if (!/inbox rule|forward/i.test(agentText)) remaining.push(lang === 'hi' ? 'ईमेल फ़ॉरवर्डिंग नियमों की जांच शेष है।' : 'Audit email forwarding / inbox rules for persistence.');
    if (!/mfa|2fa/i.test(agentText)) remaining.push(lang === 'hi' ? 'MFA डिवाइस एवं साइन-इन ऑडिट लॉग सत्यापन शेष है।' : 'Verify MFA devices and review recent sign-in audit logs.');
    remaining.push(lang === 'hi' ? 'सुरक्षा टीम की पुष्टि तक अकाउंट को सुरक्षित न मानें।' : 'Confirm security sign-off before declaring account safe.');
  } else if (safety.flag === 'swollen_battery_thermal') {
    remaining.push(lang === 'hi' ? 'आईटी और फैसिलिटीज़ द्वारा भौतिक जांच और सुरक्षित बैटरी डिस्पोज़ल।' : 'Physical IT/Facilities inspection and safe battery disposal.');
    remaining.push(lang === 'hi' ? 'कर्मचारी के लिए रिप्लेसमेंट/लोनर लैपटॉप आवंटन।' : 'Assign safe replacement/loaner laptop.');
  } else if (confirmed === 'no') {
    remaining.push(lang === 'hi' ? 'पिछले प्रयास के बाद भी मूल समस्या बनी हुई है।' : 'Core issue remains unresolved after previous support step(s).');
  } else if (!attempted.length) {
    remaining.push(lang === 'hi' ? 'प्रारंभिक जांच और मूल कारण सत्यापन शेष है।' : 'Initial triage verification and targeted diagnostic step required.');
  } else {
    remaining.push(lang === 'hi' ? 'कर्मचारी से अंतिम समाधान की पुष्टि प्राप्त करना शेष है।' : 'Final confirmation from employee that issue is resolved.');
  }

  const firstName = String(ticket.requester_name || 'there').split(' ')[0];
  let nextBestAction;
  let suggestedReply;

  if (safety.flag === 'phishing_account_compromise') {
    const alreadyReset = /reset|changed.*password/i.test(agentText);
    nextBestAction = lang === 'hi'
      ? (alreadyReset ? 'पासवर्ड रीसेट पहले हो चुका है — सीधे सक्रिय सत्र रद्द करें, MFA और मेल फ़ॉरवर्डिंग नियम जांचें।' : 'तुरंत पासवर्ड रीसेट, सत्र रद्दीकरण और MFA जांच हेतु सुरक्षा टीम को सौंपें।')
      : (alreadyReset
        ? 'Skip password reset (already done). Proceed straight to revoking active sessions, auditing sign-in logs, and verifying inbox forwarding rules.'
        : 'Initiate password reset, revoke active sessions, and escalate to IT Security for MFA & sign-in audit.');

    suggestedReply = lang === 'hi'
      ? `नमस्ते ${firstName},\n\nआपके अपडेट के लिए धन्यवाद।${alreadyReset ? ' चूंकि पासवर्ड रीसेट पहले ही पूरा हो चुका है, हम उस चरण को दोबारा नहीं दोहरा रहे हैं।' : ''}\n\nअगले कदम:\n1. आईटी सुरक्षा टीम सभी सक्रिय सत्र रद्द कर रही है और हालिया साइन-इन लॉग जांच रही है।\n2. कृपया अपनी MFA डिवाइस सूची जांचें और बताएं कि क्या कोई अज्ञात फ़ॉरवर्डिंग नियम दिख रहा है।\n3. सुरक्षा लॉग सत्यापन पूरा होने तक कृपया अकाउंट को पूर्णतः सुरक्षित न मानें।`
      : `Hi ${firstName},\n\nThanks for the update.${alreadyReset ? ' Since the password reset is already completed, we will not ask you to repeat that step.' : ''}\n\nNext steps from our side:\n1. IT Security is revoking active sessions and checking recent sign-in logs for unusual activity.\n2. Please review your MFA device list and confirm there are no unfamiliar email forwarding rules.\n3. We cannot confirm the account is completely safe until the security audit finishes — we will update you immediately after review.`;
  } else if (safety.flag === 'swollen_battery_thermal') {
    nextBestAction = lang === 'hi'
      ? 'डिवाइस के उपयोग पर रोक सुनिश्चित करें, भौतिक जांच स्लॉट दें और लोनर लैपटॉप व्यवस्थित करें।'
      : 'Keep device powered off/unplugged, arrange physical IT Hardware pickup, and issue a loaner laptop.';
    suggestedReply = lang === 'hi'
      ? `नमस्ते ${firstName},\n\nबैटरी फूलने के संकेत के कारण इसे **क्रिटिकल (Critical)** सुरक्षा प्राथमिकता दी गई है। कृपया डिवाइस को चार्ज न करें और दबाएं/खोलें नहीं। हमारी आईटी हार्डवेयर और फैसिलिटीज़ टीम सुरक्षित जांच और लोनर लैपटॉप के लिए तुरंत संपर्क कर रही है।`
      : `Hi ${firstName},\n\nDue to the reported swollen battery, this ticket is flagged **Critical** for safety. Please keep it unplugged, powered off, and on a non-flammable surface without pressing or opening it. IT Hardware & Facilities are coordinating pickup and a loaner laptop — please do not assume it is safe until inspected.`;
  } else if (attempted.length > 0 && confirmed === 'no') {
    const prevSummary = attempted.join('; ');
    nextBestAction = lang === 'hi'
      ? `पिछले चरणों (${prevSummary}) से हल नहीं हुआ — स्तर-2 जांच या लाइव सेशन पर बढ़ें।`
      : `Prior step(s) (${prevSummary}) did not resolve the issue — escalate to Tier-2 diagnostic or live troubleshooting.`;
    suggestedReply = lang === 'hi'
      ? `नमस्ते ${firstName},\n\nजानकारी के लिए धन्यवाद। चूंकि पिछला चरण (${prevSummary}) काम नहीं आया, हम इसे दोबारा नहीं दोहराएंगे। हम इसे स्तर-2 जांच में ले जा रहे हैं — कृपया एरर स्क्रीनशॉट या सटीक समय संलग्न करें।`
      : `Hi ${firstName},\n\nThanks for confirming. Since ${prevSummary.toLowerCase()} did not resolve it, we will not repeat those steps. I am moving this to Tier-2 diagnostics — please attach the latest error screenshot or exact timestamp so we can isolate the cause.`;
  } else if (attempted.length > 0) {
    const prevSummary = attempted.join('; ');
    nextBestAction = lang === 'hi'
      ? `पिछले चरणों (${prevSummary}) पर कर्मचारी से पुष्टि लें।`
      : `Follow up on prior step(s) (${prevSummary}) and ask employee to confirm full resolution.`;
    suggestedReply = lang === 'hi'
      ? `नमस्ते ${firstName},\n\nहमारे पिछले अपडेट (${prevSummary}) के बाद क्या आपकी समस्या पूरी तरह हल हो गई है?`
      : `Hi ${firstName},\n\nFollowing up after our previous step (${prevSummary.toLowerCase()}). Is everything working smoothly now, or is any part still pending?`;
  } else {
    const kbHint = relevantKb[0]
      ? (lang === 'hi' ? ` संदर्भ लेख: "${relevantKb[0].title_hi}" (${relevantKb[0].article_code})।` : ` Reference guide: "${relevantKb[0].title}" (${relevantKb[0].article_code}).`)
      : '';
    nextBestAction = lang === 'hi' ? `नए अनुरोध की पुष्टि करें और लक्षित विवरण मांगें।${kbHint}` : `Acknowledge receipt and share the next diagnostic step.${kbHint}`;
    suggestedReply = lang === 'hi'
      ? `नमस्ते ${firstName},\n\n"${ticket.subject}" दर्ज करने के लिए धन्यवाद। इसे ${ticket.category} टीम की ${ticket.priority} कतार में ले लिया गया है।${kbHint} हम शीघ्र अपडेट देंगे।`
      : `Hi ${firstName},\n\nThanks for reporting "${ticket.subject}". I have picked this up in the ${ticket.category} queue (${ticket.priority} priority).${kbHint} We will share the next actionable update shortly.`;
  }

  return {
    original_issue: `${ticket.subject}: ${String(ticket.description || '').slice(0, 180)}`,
    agent_steps_attempted: attempted,
    employee_confirmed_resolution: confirmed,
    remaining_unresolved: remaining,
    next_best_action: nextBestAction,
    suggested_reply: suggestedReply,
    do_not_repeat: doNotRepeat,
    safety,
    grounded_kb: relevantKb.map((k) => ({ id: k.id, article_code: k.article_code, title: lang === 'hi' ? k.title_hi : k.title })),
    engine: 'fallback',
    model_used: 'deterministic-context-engine',
    latency_ms: geminiResult.latency_ms || 0,
    engine_note: lang === 'hi'
      ? 'डिटरमिनिस्टिक संदर्भ-आधारित फ़ॉलबैक इंजन द्वारा तैयार (भेजने से पहले समीक्षा करें)।'
      : 'Generated by deterministic context-aware fallback engine (review before sending).',
  };
}

/* ============================================================================
 * 2. SMART CLARIFICATION ENGINE
 * ============================================================================ */

const clarificationSchema = z.object({
  subject: z.string().min(4).max(120),
  description: z.string().min(6),
  category: z.enum(['IT', 'HR', 'Payroll', 'Facilities', 'Finance', 'General']),
  priority: z.enum(['Critical', 'High', 'Medium', 'Low']),
  category_reason: z.string().min(6),
  priority_reason: z.string().min(6),
  follow_up_questions: z.array(z.string()).max(2),
  missing_details: z.array(z.string()).max(4),
  assistant_message: z.string().min(6),
  completeness: z.number().min(0).max(100),
});

function computeMissingDetails(category, fullText, lang) {
  const missing = [];
  const questions = [];

  if (category === 'IT') {
    if (!/\b(mac|macbook|windows|win 11|ubuntu|linux|iphone|android|laptop|desktop|chromebook|asset)\b|लैपटॉप|विंडोज|मैक/i.test(fullText)) {
      missing.push(lang === 'hi' ? 'डिवाइस / OS विवरण' : 'Device / OS');
      questions.push(lang === 'hi' ? 'आप कौन-सा डिवाइस/OS उपयोग कर रहे हैं (जैसे Windows, MacBook)?' : 'Which device/OS is affected (e.g., Windows laptop, MacBook)?');
    }
    if (!/\b(since|today|yesterday|morning|hour|minute|day|every|error|code|timeout|started)\b|सुबह|आज|कल|मिनट|घंटे|एरर/i.test(fullText)) {
      missing.push(lang === 'hi' ? 'शुरू होने का समय / एरर' : 'Start time / error message');
      questions.push(lang === 'hi' ? 'यह कब शुरू हुआ और क्या कोई एरर संदेश दिख रहा है?' : 'When did this start, and do you see any exact error message?');
    }
  } else if (category === 'Payroll') {
    if (!/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|month|cycle|quarter|fy)\b|महीने|माह|जनवरी|फ़रवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|अक्टूबर|नवंबर|दिसंबर/i.test(fullText)) {
      missing.push(lang === 'hi' ? 'वेतन माह / चक्र' : 'Pay month / cycle');
      questions.push(lang === 'hi' ? 'यह किस वेतन माह या पेरोल चक्र से संबंधित है?' : 'Which pay month or payroll cycle is affected?');
    }
    if (!/\b(rs\.?|inr|\d{3,}|amount|percent)\b|₹|%|रुपये|रकम|राशि/i.test(fullText)) {
      missing.push(lang === 'hi' ? 'अनुमानित अंतर राशि' : 'Discrepancy amount');
      questions.push(lang === 'hi' ? 'पेस्लिप में कितना अंतर दिख रहा है (बैंक पासवर्ड/OTP साझा न करें)?' : 'What discrepancy amount appears on your payslip (never share passwords/OTPs)?');
    }
  } else if (category === 'Facilities') {
    if (!/\b(floor|room|cabin|wing|building|zone|desk|bay|washroom|parking)\b|मंजिल|कमरा|विंग|फ़्लोर|केबिन|डेस्क/i.test(fullText)) {
      missing.push(lang === 'hi' ? 'मंजिल / कमरा स्थान' : 'Floor / room location');
      questions.push(lang === 'hi' ? 'यह ऑफ़िस की किस मंजिल, विंग या कमरे में है?' : 'Which floor, wing, or meeting room is affected?');
    }
  } else if (category === 'Finance') {
    if (!/\b(claim|invoice|receipt|bill|id|\d{3,}|rs\.?|inr|date|month)\b|#|₹|दावा|बिल|रसीद|राशि/i.test(fullText)) {
      missing.push(lang === 'hi' ? 'क्लेम आईडी / रसीद दिनांक' : 'Claim ID / receipt date');
      questions.push(lang === 'hi' ? 'कृपया क्लेम आईडी, खर्च की तारीख या राशि बताएं।' : 'Please share the claim/invoice ID, date, or approximate amount.');
    }
  } else if (category === 'HR') {
    if (!/\b(date|from|to|week|month|join|day|policy|relocation|leave)\b|तिथि|तारीख|सप्ताह|महीने|जॉइनिंग/i.test(fullText)) {
      missing.push(lang === 'hi' ? 'तिथियाँ / नीति संदर्भ' : 'Dates / policy reference');
      questions.push(lang === 'hi' ? 'क्या कोई विशिष्ट तिथि सीमा या नीति संदर्भ है?' : 'Are there specific dates or a policy document this relates to?');
    }
  }
  return { missing, questions: questions.slice(0, 2) };
}

export async function runSmartClarification({ messages, requesterTeam, candidateTickets, kbArticles, locale = 'en' }) {
  const combinedUserText = messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n').trim();
  const lang = detectInputLocale(combinedUserText, locale);
  const safety = evaluateSafetySentinel(combinedUserText, lang);
  const ruleTriage = runRuleBasedTriage({ subject: '', description: combinedUserText, requesterTeam, locale: lang });

  const duplicates = findSimilarTickets(combinedUserText, candidateTickets, { category: ruleTriage.category, limit: 3 });
  const kbSuggestions = findMatchingKbArticles(combinedUserText, kbArticles, { category: ruleTriage.category, limit: 3 });

  const { missing, questions } = computeMissingDetails(ruleTriage.category, combinedUserText, lang);
  const wordCount = combinedUserText.split(/\s+/).filter(Boolean).length;
  let baseCompleteness = 30;
  if (wordCount >= 8) baseCompleteness += 20;
  if (wordCount >= 18) baseCompleteness += 15;
  if (ruleTriage.match_strength !== 'fallback') baseCompleteness += 15;
  if (missing.length === 0) baseCompleteness += 20;
  else if (missing.length === 1) baseCompleteness += 10;
  if (safety.flagged && safety.severity === 'critical') baseCompleteness = Math.max(baseCompleteness, 88);
  const completeness = Math.min(100, baseCompleteness);

  const geminiResult = await generateValidatedJson({
    temperature: 0.25,
    schema: clarificationSchema,
    systemInstruction: [
      'You are AceVector Smart Clarification Engine for employee helpdesk ticket intake.',
      `Respond strictly in ${lang === 'hi' ? 'Hindi (Devanagari)' : 'English'}.`,
      'Synthesize a concise 4-8 word ticket subject (never echo raw prompt verbatim).',
      'Ask at most 2 short follow-up questions if details are missing. If a safety hazard exists, do NOT delay submission.',
      'Never emit numeric confidence percentages like "100% sure".',
    ].join('\n'),
    prompt: JSON.stringify({
      requester_team: requesterTeam,
      conversation: messages,
      safety_override: safety.flagged ? { flag: safety.flag, force_priority: safety.forcePriority, category: safety.recommendedCategory } : null,
      baseline_triage: { category: ruleTriage.category, priority: ruleTriage.priority, signals: ruleTriage.matched_signals },
    }),
  });

  const finalCategory = safety.flagged && safety.recommendedCategory ? safety.recommendedCategory : (geminiResult.ok ? geminiResult.data.category : ruleTriage.category);
  const finalPriority = safety.flagged && safety.forcePriority ? safety.forcePriority : (geminiResult.ok ? geminiResult.data.priority : ruleTriage.priority);
  const finalEngine = geminiResult.ok ? 'gemini' : 'fallback';
  const finalCategoryReason = safety.flagged ? ruleTriage.category_reason : (geminiResult.ok ? geminiResult.data.category_reason : ruleTriage.category_reason);
  const finalPriorityReason = safety.flagged ? ruleTriage.priority_reason : (geminiResult.ok ? geminiResult.data.priority_reason : ruleTriage.priority_reason);

  const pipeline = buildPipelineTrace({
    safety,
    category: finalCategory,
    priority: finalPriority,
    categoryReason: finalCategoryReason,
    priorityReason: finalPriorityReason,
    matchedSignals: ruleTriage.matched_signals,
    matchStrength: ruleTriage.match_strength,
    duplicates,
    kbMatches: kbSuggestions,
    engine: finalEngine,
    latencyMs: geminiResult.latency_ms || 0,
  });

  const draft = {
    subject: geminiResult.ok ? geminiResult.data.subject : synthesizeSubject(combinedUserText, finalCategory, lang),
    description: geminiResult.ok ? geminiResult.data.description : combinedUserText,
    requester_team: requesterTeam || 'General',
    category: finalCategory,
    priority: finalPriority,
    category_reason: finalCategoryReason,
    priority_reason: finalPriorityReason,
    matched_signals: ruleTriage.matched_signals,
    match_strength: ruleTriage.match_strength,
    root_cause_topic: ruleTriage.root_cause_topic,
    pipeline,
  };

  let assistantMessage;
  if (safety.flagged && safety.severity === 'critical') {
    assistantMessage = lang === 'hi'
      ? `⚠️ सुरक्षा प्राथमिकता: ${safety.summaryHi} कृपया तुरंत टिकट सबमिट करें — इसे Critical के रूप में एस्केलेट किया जाएगा।`
      : `⚠️ Safety Priority: ${safety.summaryEn} Review the blueprint on the right and submit immediately — flagged Critical for urgent human escalation.`;
  } else if (geminiResult.ok) {
    assistantMessage = geminiResult.data.assistant_message;
  } else if (questions.length > 0 && completeness < 85) {
    assistantMessage = lang === 'hi'
      ? `इसे **${finalCategory}** (${finalPriority}) में रूट किया गया है। तेज़ समाधान हेतु कृपया बताएं:\n• ${questions.join('\n• ')}`
      : `Routed provisionally to **${finalCategory}** (${finalPriority}). To speed up resolution, could you clarify:\n• ${questions.join('\n• ')}`;
  } else {
    assistantMessage = lang === 'hi'
      ? `बढ़िया! आवश्यक विवरण पूर्ण हैं (${completeness}%)। दाईं ओर टिकट ब्लूप्रिंट जांचें और सबमिट करें।`
      : `Excellent — details look complete (${completeness}%). Review your editable blueprint on the right and submit.`;
  }

  return {
    assistant_message: assistantMessage,
    completeness: geminiResult.ok && !safety.flagged ? Math.round(geminiResult.data.completeness) : completeness,
    missing_details: safety.flagged ? [] : (geminiResult.ok ? geminiResult.data.missing_details : missing),
    follow_up_questions: safety.flagged ? [] : (geminiResult.ok ? geminiResult.data.follow_up_questions : questions),
    ready_to_submit: safety.flagged || completeness >= 70 || wordCount >= 12,
    draft,
    safety,
    pipeline,
    possible_duplicates: duplicates,
    kb_suggestions: kbSuggestions.map((k) => ({ id: k.id, article_code: k.article_code, title: lang === 'hi' ? k.title_hi : k.title, summary: lang === 'hi' ? k.summary_hi : k.summary, category: k.category })),
    engine: finalEngine,
    model_used: geminiResult.model_used || 'deterministic-rule-engine',
    latency_ms: geminiResult.latency_ms || 0,
    language: lang,
  };
}

/* ============================================================================
 * 3. HR ROOT CAUSE RADAR
 * ============================================================================ */

const INFERRED_CAUSES = {
  'vpn-connectivity': {
    causeEn: 'Likely VPN concentrator session timeout, split-tunnel DNS mismatch, or outdated client cert after OS patch.',
    causeHi: 'OS पैच के बाद VPN सर्वर सेशन टाइमआउट, DNS मिसमैच या पुराना सर्टिफिकेट संभावित कारण है।',
    actionEn: 'Audit VPN gateway logs during peak hours, push updated client cert profile, and pin KB-102 recovery steps.',
    actionHi: 'पीक आवर्स के VPN लॉग जांचें, नया सर्टिफिकेट रोलआउट करें और KB-102 पिन करें।',
    kbTitle: 'VPN Gateway Recovery Update (Post-Patch)',
  },
  'payroll-tds': {
    causeEn: 'Likely missed investment-declaration cutoff sync or tax-regime flag mismatch between HRIS and payroll engine.',
    causeHi: 'HRIS और पेरोल के बीच टैक्स-रेजीम या निवेश घोषणा डेटा सिंक न होना संभावित कारण है।',
    actionEn: 'Send pre-payroll TDS summary 5 days before payday and add a self-service tax-regime confirmation banner.',
    actionHi: 'वेतन दिन से 5 दिन पहले TDS सारांश भेजें और टैक्स-रेजीम पुष्टि बैनर जोड़ें।',
    kbTitle: 'Monthly TDS & Tax Regime Sync FAQ',
  },
  'reimbursement-delay': {
    causeEn: 'Manager approval bottleneck or missing itemized GST invoice causing manual back-and-forth.',
    causeHi: 'मैनेजर स्वीकृति में देरी या GST बिल की कमी से मैनुअल सुधार संभावित कारण है।',
    actionEn: 'Trigger automated 48h approval reminders and enforce receipt checklist before claim submission.',
    actionHi: '48 घंटे बाद स्वीकृति रिमाइंडर जोड़ें और रसीद चेकलिस्ट अनिवार्य करें।',
    kbTitle: 'Faster Reimbursement Approval Checklist',
  },
  'phishing-security': {
    causeEn: 'External spoofing campaign targeting employees without sender-verification banners.',
    causeHi: 'बाहरी स्पूफ़िंग/फ़िशिंग अभियान संभावित कारण हो सकता है।',
    actionEn: 'Enable external-email warning banners, run phishing simulation drill, and enforce FIDO/MFA review.',
    actionHi: 'बाहरी ईमेल पर चेतावनी बैनर लगाएँ, जागरूकता ड्रिल चलाएँ और MFA समीक्षा करें।',
    kbTitle: 'Phishing Post-Click Containment Guide',
  },
  'battery-hardware': {
    causeEn: 'Aging laptop batch nearing battery cycle limit or docking heat exposure.',
    causeHi: 'पुरानी लैपटॉप बैच की बैटरी लाइफ समाप्त होना या अधिक गर्मी संभावित कारण है।',
    actionEn: 'Audit serial numbers from the same procurement batch and offer preventive battery inspections.',
    actionHi: 'उसी बैच के सभी सीरियल नंबर जांचें और निवारक बैटरी निरीक्षण करें।',
    kbTitle: 'Laptop Battery Safety Inspection Notice',
  },
  'relocation-allowance': {
    causeEn: 'New-joiner relocation policy caps and transit stay extensions are unclear in onboarding materials.',
    causeHi: 'ऑनबोर्डिंग सामग्री में रीलोकेशन नीति की सीमाएँ स्पष्ट नहीं हैं।',
    actionEn: 'Publish updated relocation FAQ directly in the welcome kit and KB.',
    actionHi: 'वेलकम किट और KB में अपडेटेड रीलोकेशन FAQ प्रकाशित करें।',
    kbTitle: 'Relocation Allowance & Transit Stay Extension Policy',
  },
};

export function buildRootCauseRadar(tickets, locale = 'en') {
  const lang = locale === 'hi' ? 'hi' : 'en';
  const groups = new Map();

  for (const t of tickets) {
    const topic = t.root_cause_topic || 'general-inquiry';
    if (!groups.has(topic)) {
      groups.set(topic, {
        topic, label: getTopicLabel(topic), tickets: [], categories: new Set(),
        departments: {}, priorities: { Critical: 0, High: 0, Medium: 0, Low: 0 },
        openCount: 0, resolvedCount: 0, escalatedCount: 0, safetyCount: 0, last7Days: 0, prev7Days: 0,
      });
    }
    const g = groups.get(topic);
    g.tickets.push(t);
    g.categories.add(t.category);
    g.departments[t.requester_team] = (g.departments[t.requester_team] || 0) + 1;
    g.priorities[t.priority] = (g.priorities[t.priority] || 0) + 1;
    if (t.status === 'Resolved' || t.status === 'Closed') g.resolvedCount += 1;
    else g.openCount += 1;
    if (t.escalated) g.escalatedCount += 1;
    if (t.safety_severity && t.safety_severity !== 'none') g.safetyCount += 1;
    const ageDays = (Date.now() - new Date(t.created_at).getTime()) / (86400 * 1000);
    if (ageDays <= 7) g.last7Days += 1;
    else if (ageDays <= 14) g.prev7Days += 1;
  }

  const clusters = Array.from(groups.values()).map((g) => {
    const inferred = INFERRED_CAUSES[g.topic] || {
      causeEn: 'Insufficient repeated volume to isolate a systemic cause; keep monitoring.',
      causeHi: 'प्रणालीगत कारण पहचानने हेतु पर्याप्त दोहराव नहीं है; निगरानी जारी रखें।',
      actionEn: 'Tag recurring root causes at closure and update KB if volume rises.',
      actionHi: 'टिकट बंद करते समय मूल कारण टैग करें और पैटर्न बढ़ने पर KB अपडेट करें।',
      kbTitle: `${g.label} Quick Guide`,
    };
    let trend = 'stable';
    if (g.last7Days > g.prev7Days && g.last7Days >= 2) trend = 'rising';
    else if (g.last7Days < g.prev7Days) trend = 'easing';

    const weight = g.safetyCount * 4 + g.priorities.Critical * 3 + g.priorities.High * 1.5 + g.tickets.length;
    const riskLevel = weight >= 7 ? 'high' : weight >= 4 ? 'medium' : 'low';

    return {
      topic: g.topic,
      label: g.label,
      risk_level: riskLevel,
      trend,
      observed: {
        ticket_count: g.tickets.length,
        open_count: g.openCount,
        resolved_count: g.resolvedCount,
        escalated_count: g.escalatedCount,
        safety_flagged_count: g.safetyCount,
        categories: Array.from(g.categories),
        department_impact: Object.entries(g.departments).map(([department, count]) => ({ department, count })).sort((a, b) => b.count - a.count),
        last_7_days: g.last7Days,
        prev_7_days: g.prev7Days,
        supporting_tickets: g.tickets.map((t) => ({ id: t.id, ticket_code: t.ticket_code, subject: t.subject, status: t.status, priority: t.priority, requester_team: t.requester_team, created_at: t.created_at })),
      },
      inferred: {
        label: lang === 'hi' ? 'अनुमानित कारण (सत्यापन आवश्यक)' : 'Inferred potential cause (requires human validation)',
        potential_root_cause: lang === 'hi' ? inferred.causeHi : inferred.causeEn,
        recommended_action: lang === 'hi' ? inferred.actionHi : inferred.actionEn,
        suggested_kb_title: inferred.kbTitle,
        evidence_basis: g.tickets.length >= 2 ? 'multi-ticket-cluster' : 'single-incident-watch',
      },
    };
  }).sort((a, b) => {
    const rank = { high: 3, medium: 2, low: 1 };
    return (rank[b.risk_level] - rank[a.risk_level]) || (b.observed.ticket_count - a.observed.ticket_count);
  });

  const deptCounts = {};
  for (const t of tickets) deptCounts[t.requester_team] = (deptCounts[t.requester_team] || 0) + 1;

  return {
    total_tickets_analyzed: tickets.length,
    recurring_clusters_count: clusters.filter((c) => c.observed.ticket_count >= 2).length,
    safety_clusters_count: clusters.filter((c) => c.observed.safety_flagged_count > 0).length,
    rising_clusters_count: clusters.filter((c) => c.trend === 'rising').length,
    department_totals: Object.entries(deptCounts).map(([department, count]) => ({ department, count })).sort((a, b) => b.count - a.count),
    clusters,
    methodology_note: lang === 'hi'
      ? 'देखे गए पैटर्न (Observed) सीधे MySQL डेटा से गिने गए हैं। अनुमानित कारण (Inferred) केवल निवारक समीक्षा के लिए संकेत हैं।'
      : 'Observed patterns are exact counts from live MySQL tickets. Inferred causes are hypotheses requiring human confirmation.',
    engine: 'fallback',
  };
}

/* ============================================================================
 * 4. GROUNDED KB ASSISTANT
 * ============================================================================ */

const assistantSchema = z.object({ answer: z.string().min(8), suggest_ticket: z.boolean() });

export async function runKbAssistant({ question, leaveBalance, kbArticles, locale = 'en' }) {
  const lang = detectInputLocale(question, locale);
  const safety = evaluateSafetySentinel(question, lang);
  const matchedKb = findMatchingKbArticles(question, kbArticles, { limit: 3 });

  if ((/\b(leave balance|how many leaves|leaves left|remaining leave|pto balance)\b/i.test(question) || /छुट्टी|अवकाश/.test(question)) && leaveBalance) {
    const total = Number(leaveBalance.earned_remaining) + Number(leaveBalance.casual_remaining) + Number(leaveBalance.sick_remaining);
    const leaveKb = kbArticles.find((a) => /leave/i.test(a.title)) || matchedKb[0] || null;
    return {
      answer: lang === 'hi'
        ? `आपके लाइव डेटाबेस रिकॉर्ड के अनुसार कुल **${total.toFixed(1)} छुट्टियाँ** शेष हैं: अर्जित **${leaveBalance.earned_remaining}/${leaveBalance.earned_total}**, आकस्मिक **${leaveBalance.casual_remaining}/${leaveBalance.casual_total}**, बीमारी **${leaveBalance.sick_remaining}/${leaveBalance.sick_total}**। अगला अवकाश: **${leaveBalance.next_holiday_name_hi}** (${String(leaveBalance.next_holiday_date).slice(0, 10)})।`
        : `According to your live HR record, you have **${total.toFixed(1)} days** remaining: Earned **${leaveBalance.earned_remaining}/${leaveBalance.earned_total}**, Casual **${leaveBalance.casual_remaining}/${leaveBalance.casual_total}**, Sick **${leaveBalance.sick_remaining}/${leaveBalance.sick_total}**. Next holiday: **${leaveBalance.next_holiday_name}** (${String(leaveBalance.next_holiday_date).slice(0, 10)}).`,
      structured_card: {
        type: 'leave_balance',
        total: Number(total.toFixed(1)),
        earned: { remaining: Number(leaveBalance.earned_remaining), total: Number(leaveBalance.earned_total) },
        casual: { remaining: Number(leaveBalance.casual_remaining), total: Number(leaveBalance.casual_total) },
        sick: { remaining: Number(leaveBalance.sick_remaining), total: Number(leaveBalance.sick_total) },
        next_holiday: lang === 'hi' ? leaveBalance.next_holiday_name_hi : leaveBalance.next_holiday_name,
        next_holiday_date: String(leaveBalance.next_holiday_date).slice(0, 10),
      },
      citations: leaveKb ? [{ id: leaveKb.id, article_code: leaveKb.article_code, title: lang === 'hi' ? leaveKb.title_hi : leaveKb.title }] : [],
      suggest_ticket: false,
      safety,
      engine: 'fallback',
      model_used: 'live-mysql-hr-lookup',
      latency_ms: 0,
    };
  }

  if (safety.flagged && safety.severity === 'critical') {
    return {
      answer: `${safety.summary}\n\n${safety.guidance.map((g, i) => `${i + 1}. ${g}`).join('\n')}`,
      citations: matchedKb.map((k) => ({ id: k.id, article_code: k.article_code, title: lang === 'hi' ? k.title_hi : k.title })),
      suggest_ticket: true,
      safety,
      engine: 'fallback',
      model_used: 'safety-sentinel-override',
      latency_ms: 0,
    };
  }

  const geminiResult = await generateValidatedJson({
    temperature: 0.2,
    schema: assistantSchema,
    systemInstruction: [
      'You are AceVector grounded employee helpdesk assistant.',
      `Respond strictly in ${lang === 'hi' ? 'Hindi (Devanagari)' : 'English'}.`,
      'Ground answers ONLY in the provided knowledge base articles.',
    ].join('\n'),
    prompt: JSON.stringify({
      question,
      kb_articles: matchedKb.map((k) => ({ code: k.article_code, title: lang === 'hi' ? k.title_hi : k.title, content: (lang === 'hi' ? k.content_md_hi : k.content_md).slice(0, 1000) })),
    }),
  });

  if (geminiResult.ok) {
    return {
      answer: geminiResult.data.answer,
      citations: matchedKb.map((k) => ({ id: k.id, article_code: k.article_code, title: lang === 'hi' ? k.title_hi : k.title })),
      suggest_ticket: geminiResult.data.suggest_ticket,
      safety,
      engine: 'gemini',
      model_used: geminiResult.model_used,
      latency_ms: geminiResult.latency_ms,
    };
  }

  if (matchedKb.length > 0) {
    const top = matchedKb[0];
    return {
      answer: lang === 'hi'
        ? `**${top.title_hi}** (${top.article_code}) के अनुसार:\n${top.summary_hi}\n\nयदि समस्या बनी रहे, तो स्मार्ट इंटेक से टिकट बनाएँ।`
        : `From **${top.title}** (${top.article_code}):\n${top.summary}\n\nIf you still need assistance, open a tracked ticket via Smart Intake.`,
      citations: matchedKb.map((k) => ({ id: k.id, article_code: k.article_code, title: lang === 'hi' ? k.title_hi : k.title })),
      suggest_ticket: /\b(not working|broken|issue|error|drop|wrong|missing|failed|raise ticket)\b|काम नहीं|गलत|टूट/i.test(question),
      safety,
      engine: 'fallback',
      model_used: 'deterministic-kb-retrieval',
      latency_ms: geminiResult.latency_ms || 0,
    };
  }

  return {
    answer: lang === 'hi' ? 'नॉलेज बेस में सीधा उत्तर नहीं मिला। कृपया स्मार्ट इंटेक से टिकट दर्ज करें।' : 'No exact match found in the knowledge base. Please start Smart Intake to raise a ticket.',
    citations: [],
    suggest_ticket: true,
    safety,
    engine: 'fallback',
    model_used: 'deterministic-kb-retrieval',
    latency_ms: geminiResult.latency_ms || 0,
  };
}
