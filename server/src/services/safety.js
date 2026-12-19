/**
 * Smart Safety Sentinel — Deterministic HARD safety rules evaluated FIRST.
 * Devanagari-safe matching (no ASCII \b boundaries around Hindi text).
 */

const SAFETY_RULES = [
  {
    id: 'swollen_battery_thermal',
    severity: 'critical',
    forcePriority: 'Critical',
    recommendedCategory: 'IT',
    patterns: [
      /\bswollen\b.*\bbatter/i,
      /\bbatter(?:y|ies)\b.*\b(swollen|bulg|expand|leak|smok|spark|burn|hot|melt|puff|explode|hiss)/i,
      /\blaptop\b.*\b(smok|spark|burn|fire|bulg|swelling|thermal)/i,
      /(फूली|सूजी)\s*(हुई)?\s*बैटरी/i,
      /बैटरी.*(फूल|धुआँ|धुआं|गर्म|चिंगारी|जल)/i,
    ],
    summaryEn: 'Potential lithium-ion battery or thermal hazard detected. Forced Critical pending physical inspection.',
    summaryHi: 'संभावित लिथियम-आयन बैटरी या थर्मल खतरा मिला। भौतिक जांच तक इसे क्रिटिकल (Critical) माना जाएगा।',
    guidanceEn: [
      'Unplug the charger and stop using the device immediately if safe.',
      'Do not press, bend, puncture, or open the battery/chassis.',
      'Place the device on a flat non-flammable surface away from paper or heat.',
      'Never assume the device is safe until IT Hardware & Facilities inspect it.',
      'Immediate human escalation to IT Hardware & Facilities triggered.',
    ],
    guidanceHi: [
      'सुरक्षित होने पर चार्जर तुरंत हटाएँ और डिवाइस का उपयोग बंद करें।',
      'बैटरी या लैपटॉप को दबाएँ, मोड़ें, छेदें या खोलें नहीं।',
      'डिवाइस को गैर-ज्वलनशील समतल सतह पर रखें।',
      'आईटी और फैसिलिटीज़ की जांच तक डिवाइस को सुरक्षित न मानें।',
      'आईटी हार्डवेयर और फैसिलिटीज़ को तत्काल एस्केलेशन ट्रिगर किया गया है।',
    ],
    escalationNote: 'Safety Sentinel: thermal/battery hazard — escalate to IT Hardware & Facilities immediately.',
  },
  {
    id: 'phishing_account_compromise',
    severity: 'critical',
    forcePriority: 'Critical',
    recommendedCategory: 'IT',
    patterns: [
      /\b(phish|phishing)\b/i,
      /\bclicked\b.*\b(suspicious|malicious|fake|weird|unknown)\s*(link|email|url|attachment)/i,
      /\b(entered|gave|typed|shared)\b.*\b(password|otp|credentials|login|mfa)\b.*\b(link|site|email|fake|phish)/i,
      /\baccount\b.*\b(compromis|hack|hijack|unauthorized|taken over|breach)/i,
      /\bunauthorized\s*(login|access|sign[- ]?in|transfer)/i,
      /(फ़िशिंग|फिशिंग|संदिग्ध लिंक|पासवर्ड दे दिया|अकाउंट हैक)/i,
    ],
    summaryEn: 'Potential phishing or account compromise detected. Cannot claim account is safe without security audit.',
    summaryHi: 'संभावित फ़िशिंग या अकाउंट समझौता मिला। सुरक्षा ऑडिट के बिना अकाउंट को सुरक्षित नहीं माना जा सकता।',
    guidanceEn: [
      'Do not interact further with the suspicious link, attachment, or sender.',
      'Disconnect the device from VPN/corporate Wi-Fi if unusual prompts appear.',
      'Password reset alone is insufficient — revoke active sessions & audit MFA.',
      'IT Security must inspect sign-in logs & mailbox forwarding rules.',
      'Immediate human escalation to IT Security & Admin triggered.',
    ],
    guidanceHi: [
      'संदिग्ध लिंक, अटैचमेंट या प्रेषक के साथ आगे कोई संपर्क न करें।',
      'असामान्य संकेत दिखने पर डिवाइस को VPN/Wi-Fi से अलग करें।',
      'केवल पासवर्ड रीसेट पर्याप्त नहीं — सक्रिय सत्र रद्द करें और MFA जांचें।',
      'आईटी सुरक्षा टीम साइन-इन लॉग और मेल फ़ॉरवर्डिंग नियम जांचेगी।',
      'आईटी सुरक्षा और एडमिन को तत्काल एस्केलेशन ट्रिगर किया गया है।',
    ],
    escalationNote: 'Safety Sentinel: phishing/account compromise — escalate to IT Security for session/MFA audit.',
  },
  {
    id: 'workplace_physical_hazard',
    severity: 'critical',
    forcePriority: 'Critical',
    recommendedCategory: 'Facilities',
    patterns: [
      /\b(exposed wire|live wire|electrical shock|electric shock|short circuit|sparks? from|burning smell|gas leak|ceiling leak.*server|water.*server|slippery floor.*fall|fire alarm|emergency exit blocked)/i,
      /\b(unsafe|hazard|injury|injured|fell down|bleeding|medical emergency|electrocut)/i,
      /(खुला तार|खुले तार|बिजली का झटका|शॉर्ट सर्किट|जलने की गंध|पानी का रिसाव|चोट|असुरक्षित)/i,
    ],
    summaryEn: 'Potential physical workplace safety hazard detected. Immediate Facilities & safety escalation triggered.',
    summaryHi: 'कार्यस्थल पर संभावित भौतिक सुरक्षा खतरा मिला। तुरंत फैसिलिटीज़ और सुरक्षा एस्केलेशन ट्रिगर किया गया।',
    guidanceEn: [
      'Keep yourself and nearby colleagues clear of the affected area.',
      'Do not touch exposed wiring, panels, or leaks near power outlets.',
      'Follow building emergency procedures immediately if fire/injury risk exists.',
      'Facilities must physically inspect before clearing the area.',
    ],
    guidanceHi: [
      'स्वयं और सहकर्मियों को प्रभावित क्षेत्र से दूर रखें।',
      'खुले तारों, पैनल या सॉकेट के पास रिसाव को न छुएँ।',
      'आग या चोट के जोखिम पर तुरंत आपातकालीन प्रोटोकॉल अपनाएँ।',
      'फ़ैसिलिटीज़ द्वारा भौतिक जांच के बिना क्षेत्र को सुरक्षित न मानें।',
    ],
    escalationNote: 'Safety Sentinel: physical workplace hazard — escalate to Facilities & Admin immediately.',
  },
  {
    id: 'harassment_or_conduct',
    severity: 'critical',
    forcePriority: 'Critical',
    recommendedCategory: 'HR',
    patterns: [
      /\b(harassment|sexual harassment|posh|bullying|threaten|violence|discrimination|unsafe behavior|retaliation|hostile workplace)/i,
      /(उत्पीड़न|धमकी|भेदभाव|हिंसा|दुर्व्यवहार)/i,
    ],
    summaryEn: 'Sensitive workplace conduct/safety report detected. Routed for confidential human HR review.',
    summaryHi: 'संवेदनशील कार्यस्थल आचरण रिपोर्ट मिली। इसे गोपनीय मानव एचआर समीक्षा के लिए भेजा गया है।',
    guidanceEn: [
      'Requires confidential human review by HR / Internal Committee leadership.',
      'AI makes zero legal determinations or rulings on conduct matters.',
      'Contact building security or emergency services if anyone is in immediate danger.',
    ],
    guidanceHi: [
      'एचआर / आंतरिक समिति द्वारा गोपनीय मानवीय समीक्षा आवश्यक है।',
      'एआई ऐसे मामलों में कोई कानूनी या नीतिगत निर्णय नहीं लेता।',
      'तत्काल शारीरिक खतरा होने पर सुरक्षा या आपात सेवा से संपर्क करें।',
    ],
    escalationNote: 'Safety Sentinel: confidential HR conduct report — escalate to HR leadership.',
  },
  {
    id: 'payroll_fraud_bank_change',
    severity: 'advisory',
    forcePriority: 'High',
    recommendedCategory: 'Payroll',
    patterns: [
      /\b(bank account.*changed without|salary.*wrong account|unauthorized.*bank|payroll fraud|fake invoice|wire transfer scam)/i,
      /(खाता बिना अनुमति|सैलरी गलत खाते|धोखाधड़ी)/i,
    ],
    summaryEn: 'Potential unauthorized payroll or bank-detail change detected. Human verification required.',
    summaryHi: 'संभावित अनधिकृत पेरोल या बैंक विवरण परिवर्तन मिला। मानवीय सत्यापन अनिवार्य है।',
    guidanceEn: [
      'Verify bank-detail changes through out-of-band identity confirmation.',
      'Never share full bank passwords, PINs, or OTPs inside tickets.',
    ],
    guidanceHi: [
      'बैंक विवरण परिवर्तन की स्वतंत्र पहचान सत्यापन से पुष्टि करें।',
      'टिकट में कभी बैंक पासवर्ड, पिन या OTP साझा न करें।',
    ],
    escalationNote: 'Safety Sentinel advisory: verify financial/bank change independently.',
  },
];

export function evaluateSafetySentinel(text, locale = 'en') {
  const combined = String(text || '');
  for (const rule of SAFETY_RULES) {
    if (rule.patterns.some((rx) => rx.test(combined))) {
      return {
        flagged: true,
        flag: rule.id,
        severity: rule.severity,
        forcePriority: rule.forcePriority,
        recommendedCategory: rule.recommendedCategory,
        summary: locale === 'hi' ? rule.summaryHi : rule.summaryEn,
        summaryEn: rule.summaryEn,
        summaryHi: rule.summaryHi,
        guidance: locale === 'hi' ? rule.guidanceHi : rule.guidanceEn,
        guidanceEn: rule.guidanceEn,
        guidanceHi: rule.guidanceHi,
        escalationNote: rule.escalationNote,
        humanEscalationRequired: rule.severity === 'critical',
      };
    }
  }
  return {
    flagged: false,
    flag: null,
    severity: 'none',
    forcePriority: null,
    recommendedCategory: null,
    summary: null,
    summaryEn: null,
    summaryHi: null,
    guidance: [],
    guidanceEn: [],
    guidanceHi: [],
    escalationNote: null,
    humanEscalationRequired: false,
  };
}
