import { useEffect, useMemo, useState } from 'react';
import {
  X, ArrowRight, ArrowLeft, PlusCircle, MessageCircleQuestion, Ticket, CheckCircle2,
  Lock, Shield, Users, Radar, FlaskConical, Bell, Search, Compass, Sparkles,
} from 'lucide-react';

function getSteps(role, locale) {
  const hi = locale === 'hi';

  if (role === 'ADMIN') {
    return [
      {
        icon: Shield,
        tag: hi ? 'एडमिन नियंत्रण केंद्र' : 'Admin Settings',
        title: hi ? 'लोग, टीमें और अधिकार एक जगह से संभालें' : 'Manage people, teams, and settings',
        desc: hi
          ? 'कर्मचारी खाते जोड़ें, टीमें और जवाब देने का समय (SLA) तय करें, सहायता गाइड अपडेट करें और पूरी गतिविधि का इतिहास देखें।'
          : 'Add employee accounts, manage support teams, set response-time goals, update help guides, and review activity history from one place.',
        bullets: hi
          ? ['Employees & Roles में हर सदस्य का काम और रेटिंग देखें', 'बंद किए गए खाते तुरंत लॉगिन नहीं कर सकते']
          : ['See request counts and satisfaction ratings for each person', 'Disabling an account blocks sign-in right away'],
        actionLabel: hi ? 'Admin Settings खोलें' : 'Open Admin Settings',
        route: 'admin',
      },
      {
        icon: Users,
        tag: hi ? 'टीम व समय-सीमा' : 'Teams & Response Goals',
        title: hi ? 'कोई भी अनुरोध अनदेखा न छूटे' : 'Keep every request on track',
        desc: hi
          ? 'हर टीम के लिए जवाब का समय सेट करें। जिस टीम में कोई एजेंट न हो (जैसे Expenses या General Help), वहाँ का नया अनुरोध तुरंत आपको सूचना देता है।'
          : 'Set target response hours for each team. If a request arrives in a team without an active helper, administrators are alerted automatically.',
        bullets: hi
          ? ['Teams & SLAs से देर से चल रहे अनुरोधों की जांच करें', 'Permissions से तय करें कि कौन क्या बदल सकता है']
          : ['Check overdue requests directly from Teams & SLAs', 'Control what each role can view or change in Permissions'],
        actionLabel: hi ? 'Teams & SLAs खोलें' : 'Manage Teams & Goals',
        route: 'admin/teams',
      },
      {
        icon: Radar,
        tag: hi ? 'रिपोर्ट्स व बार-बार समस्याएं' : 'Reports & Recurring Issues',
        title: hi ? 'बार-बार आने वाली समस्याओं को जड़ से हल करें' : 'Spot repeated problems early',
        desc: hi
          ? 'Recurring Issues पेज एक जैसी समस्याओं को साथ दिखाता है ताकि आप उन्हें बार-बार हल करने के बजाय एक बार में ठीक कर सकें।'
          : 'The Recurring Issues page groups problems reported by multiple employees so teams can fix the underlying cause once.',
        bullets: hi
          ? ['किसी समस्या समूह से सीधे नई Help Guide बनाएं', 'Test Routing Rules में कोई भी टेस्ट संदेश जांचें']
          : ['Publish a Help Guide directly from a recurring topic', 'Use Test Routing Rules to preview where a message goes'],
        actionLabel: hi ? 'Recurring Issues देखें' : 'View Recurring Issues',
        route: 'radar',
      },
      {
        icon: FlaskConical,
        tag: hi ? 'आसान शॉर्टकट्स' : 'Helpful Shortcuts',
        title: hi ? 'खोजें, भाषा बदलें और रोल स्विच करें' : 'Search fast & replay this guide anytime',
        desc: hi
          ? 'कहीं से भी Ctrl+K दबाकर कोई भी अनुरोध, गाइड या पेज खोजें। ऊपर से लाइट/डार्क मोड और हिंदी/अंग्रेज़ी भाषा बदल सकते हैं।'
          : 'Press Ctrl+K from anywhere to find a request, guide, or page. Use the top bar to switch language, light/dark mode, or demo views.',
        bullets: hi
          ? ['ऊपर ? बटन दबाकर यह गाइड कभी भी दोबारा देखें', 'सूचनाएं अपने आप बिना पेज रीफ़्रेश किए अपडेट होती हैं']
          : ['Click the ? button at the top anytime to reopen this guide', 'Notifications and request updates appear automatically'],
        actionLabel: hi ? 'शुरू करें' : 'Get started',
        route: null,
      },
    ];
  }

  if (role === 'AGENT') {
    return [
      {
        icon: Ticket,
        tag: hi ? 'सपोर्ट इनबॉक्स' : 'Support Inbox',
        title: hi ? 'अपनी टीम के सभी अनुरोध एक जगह देखें' : 'See your team’s requests in one place',
        desc: hi
          ? 'यह पेज आपकी टीम के सभी अनुरोधों पर खुलता है। आप आसानी से "Assigned to me", "My team", "Unassigned" और "All" के बीच स्विच कर सकते हैं।'
          : 'Your inbox opens on "My team" so you never miss incoming work. Switch easily between Assigned to me, My team, Unassigned, and All.',
        bullets: hi
          ? ['एक क्लिक में "Assign to me" से अनुरोध अपने नाम लें', 'तुरंत सुरक्षा वाले अनुरोध सबसे ऊपर हाइलाइट होते हैं']
          : ['Pick up unassigned requests in one click with "Assign to me"', 'Urgent safety requests are highlighted automatically'],
        actionLabel: hi ? 'Support Inbox खोलें' : 'Open Support Inbox',
        route: 'tickets',
      },
      {
        icon: Lock,
        tag: hi ? 'बातचीत व निजी नोट्स' : 'Replies & Private Notes',
        title: hi ? 'कर्मचारी को जवाब दें या टीम के लिए निजी नोट लिखें' : 'Reply clearly or leave private team notes',
        desc: hi
          ? 'कर्मचारी को भेजा गया जवाब उन्हें तुरंत दिखाई देता है। "Team Note (Private)" केवल सपोर्ट टीम और एडमिन को दिखता है — कर्मचारी को कभी नहीं।'
          : 'Replies sent to employees appear right away in their conversation. Private team notes stay hidden from employees.',
        bullets: hi
          ? ['जवाब के साथ स्क्रीनशॉट या PDF जोड़ सकते हैं', 'समस्या हल होने पर "Reply & Mark Resolved" दबाएं']
          : ['Attach screenshots or documents directly to your replies', 'Click "Reply & Mark Resolved" once the issue is fixed'],
        actionLabel: hi ? 'अनुरोध देखें' : 'View Active Requests',
        route: 'tickets',
      },
      {
        icon: Sparkles,
        tag: hi ? 'स्मार्ट जवाब सहायक' : 'Smart Reply Helper',
        title: hi ? 'एक ही कदम दोबारा न पूछें' : 'Avoid repeating steps already tried',
        desc: hi
          ? 'किसी भी अनुरोध में "Suggest next reply" दबाएं — यह पिछले संदेश पढ़कर बताता है कि क्या हो चुका है और अगला सही जवाब तैयार कर देता है।'
          : 'Click "Suggest next reply" inside any request to see what has already been tried, what is still pending, and insert a ready-to-edit reply.',
        bullets: hi
          ? ['जवाब भेजने से पहले आप उसे आसानी से बदल सकते हैं', 'हर बदलाव अपने आप गतिविधि इतिहास में जुड़ता है']
          : ['Review and customize every draft before sending', 'Every update is recorded automatically in Activity History'],
        actionLabel: hi ? 'Reports & Health देखें' : 'View Reports & Health',
        route: 'analytics',
      },
      {
        icon: Bell,
        tag: hi ? 'लाइव अपडेट्स' : 'Live Updates',
        title: hi ? 'नए जवाब और असाइनमेंट की तुरंत सूचना' : 'Stay updated without refreshing',
        desc: hi
          ? 'जब कोई कर्मचारी जवाब दे या अनुरोध दोबारा खोले, तो आपको तुरंत स्क्रीन पर सूचना मिलती है। ऊपर ? बटन से यह गाइड कभी भी देख सकते हैं।'
          : 'Employee replies, reopened requests, and new assignments show up automatically. Click the ? button anytime to replay this guide.',
        bullets: hi
          ? ['Ctrl+K से कोई भी अनुरोध या Help Guide तुरंत खोजें', 'जरूरी होने पर कारण लिखकर तुरंत एस्केलेट करें']
          : ['Press Ctrl+K to jump quickly to any request or guide', 'Flag urgent requests with a short note when escalating'],
        actionLabel: hi ? 'Notifications खोलें' : 'Open Notifications',
        route: 'notifications',
      },
    ];
  }

  return [
    {
      icon: PlusCircle,
      tag: hi ? 'कदम 1 · शुरुआत' : 'Step 1 · Get Started',
      title: hi ? 'समस्या बताएं (Report a Problem)' : 'Report a Problem in plain words',
      desc: hi
        ? 'IT, HR, वेतन या ऑफ़िस से जुड़ी कोई भी परेशानी आसान हिंदी या अंग्रेज़ी में लिखें — हम अपने आप सही टीम को भेज देंगे।'
        : 'Tell us about any IT, HR, salary, or office issue in plain English or Hindi. We help fill in the summary and send it straight to the right team.',
      bullets: hi
        ? ['फ़ोटो, स्क्रीनशॉट या PDF साथ में जोड़ सकते हैं', 'आसान चैट या सरल फ़ॉर्म — जो आपको पसंद हो चुनें']
        : ['Attach screenshots, photos, or PDFs directly', 'Choose Guided Chat or a Simple Form — whichever feels easier'],
      actionLabel: hi ? 'समस्या बताएं खोलें' : 'Report a Problem',
      route: 'intake',
    },
    {
      icon: MessageCircleQuestion,
      tag: hi ? 'कदम 2 · तुरंत जवाब' : 'Step 2 · Instant Answers',
      title: hi ? 'मदद पूछें (Ask for Help)' : 'Ask for Help before filing a request',
      desc: hi
        ? 'छुट्टी शेष, वेतन, खर्च या ऑफ़िस नीतियों से जुड़े सवाल पूछें और उपयोगी गाइड के साथ तुरंत जवाब पाएं।'
        : 'Check your remaining leave balance or ask about salary, expenses, and policies — with links to simple step-by-step Help Guides.',
      bullets: hi
        ? ['Home पर "Helpful Guides" में तुरंत खोज कर सकते हैं', 'अगर और मदद चाहिए तो वहीं से अनुरोध दर्ज करें']
        : ['Search Helpful Guides right from the Home page', 'Need a person to help? Report a Problem in one click'],
      actionLabel: hi ? 'मदद पूछें खोलें' : 'Ask for Help',
      route: 'assistant',
    },
    {
      icon: Ticket,
      tag: hi ? 'कदम 3 · लाइव स्थिति' : 'Step 3 · Follow Progress',
      title: hi ? '4 आसान चरणों में ट्रैक करें' : 'Track progress in 4 clear steps',
      desc: hi
        ? 'हर अनुरोध स्पष्ट रूप से दिखाता है कि वह कहाँ पहुँचा: Submitted → Under Review → In Progress → Resolved, और आपकी मदद कौन कर रहा है।'
        : 'Every request shows where it stands: Submitted → Under Review → In Progress → Resolved, plus who is helping you ("Ticket is Assigned To").',
      bullets: hi
        ? ['आपके अनुरोध निजी हैं — कोई और कर्मचारी नहीं देख सकता', 'सपोर्ट टीम के जवाब तुरंत आपकी बातचीत में दिखते हैं']
        : ['Your requests are private from other employees', 'Replies from support appear automatically without refreshing'],
      actionLabel: hi ? 'मेरे अनुरोध देखें' : 'Track My Requests',
      route: 'tickets',
    },
    {
      icon: CheckCircle2,
      tag: hi ? 'कदम 4 · पुष्टि' : 'Step 4 · Confirm',
      title: hi ? 'हल होने पर पुष्टि करें या दोबारा खोलें' : 'Confirm when fixed — or reopen anytime',
      desc: hi
        ? 'जब सपोर्ट टीम अनुरोध को "Resolved" कर दे, तो ठीक होने पर Confirm करें (रेटिंग के साथ), या समस्या बाकी हो तो Reopen दबा दें।'
        : 'Once support marks a request Resolved, confirm & close it with an optional rating — or reopen it with a short note if you still need help.',
      bullets: hi
        ? ['ऊपर ? बटन से यह गाइड कभी भी दोबारा खोलें', 'Ctrl+K से कोई भी अनुरोध या गाइड तुरंत खोजें']
        : ['Click the ? button at the top anytime to reopen this guide', 'Press Ctrl+K to search your requests or guides quickly'],
      actionLabel: hi ? 'शुरू करें' : 'Got it, let’s start',
      route: null,
    },
  ];
}

export function OnboardingTour({ open, onClose, user, locale, onNavigate }) {
  const [stepIdx, setStepIdx] = useState(0);
  const steps = useMemo(() => getSteps(user?.role || 'EMPLOYEE', locale), [user?.role, locale]);

  useEffect(() => {
    if (open) setStepIdx(0);
  }, [open, user?.id, user?.role]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') setStepIdx((i) => Math.min(steps.length - 1, i + 1));
      else if (e.key === 'ArrowLeft') setStepIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, steps.length]);

  if (!open) return null;
  const step = steps[stepIdx];
  const Icon = step.icon;
  const isLast = stepIdx === steps.length - 1;
  const hi = locale === 'hi';

  const handleAction = () => {
    onClose();
    if (step.route) onNavigate(step.route);
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4 animate-fade"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="How to use AceVector Helpdesk"
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0d131f] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 w-full bg-slate-100 dark:bg-white/[0.06]">
          <div
            className="h-full bg-slate-900 dark:bg-sky-400 transition-all duration-300 ease-out"
            style={{ width: `${((stepIdx + 1) / steps.length) * 100}%` }}
          />
        </div>

        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{step.tag}</span>
            <span className="text-slate-300 dark:text-slate-600">·</span>
            <span>{stepIdx + 1} / {steps.length}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={hi ? 'गाइड बंद करें' : 'Close guide'}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-700 dark:hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 pb-5 space-y-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900">
              <Icon className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              {stepIdx === 0 && (
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {hi ? `नमस्ते, ${(user?.name || '').split(' ')[0]}!` : `Welcome, ${(user?.name || '').split(' ')[0]}!`}
                </div>
              )}
              <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white leading-snug">
                {step.title}
              </h2>
            </div>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{step.desc}</p>

          <ul className="space-y-2 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/80 dark:bg-white/[0.03] p-3.5">
            {step.bullets.map((b, i) => (
              <li key={i} className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{b}</span>
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={handleAction}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-sky-300 hover:underline"
          >
            <Search className="w-3.5 h-3.5 opacity-70" aria-hidden="true" />
            {step.actionLabel}
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-200/80 dark:border-white/[0.08] bg-slate-50/60 dark:bg-white/[0.02] px-6 py-3.5">
          <div className="flex items-center gap-1.5">
            {steps.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setStepIdx(i)}
                aria-label={`Step ${i + 1}`}
                className={`h-1.5 rounded-full transition-all ${
                  i === stepIdx ? 'w-5 bg-slate-900 dark:bg-white' : 'w-1.5 bg-slate-300 dark:bg-white/20 hover:bg-slate-400'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {!isLast && (
              <button type="button" onClick={onClose} className="px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-white transition">
                {hi ? 'छोड़ें' : 'Skip'}
              </button>
            )}
            {stepIdx > 0 && (
              <button type="button" onClick={() => setStepIdx((i) => Math.max(0, i - 1))} className="nx-btn-ghost py-1.5 px-3 text-xs">
                <ArrowLeft className="w-3.5 h-3.5" />
                {hi ? 'पिछला' : 'Back'}
              </button>
            )}
            {isLast ? (
              <button type="button" onClick={handleAction} className="nx-btn-primary py-1.5 px-4 text-xs">
                {hi ? 'शुरू करें' : 'Get started'}
                <CheckCircle2 className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button type="button" onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))} className="nx-btn-primary py-1.5 px-4 text-xs">
                {hi ? 'आगे' : 'Next'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
