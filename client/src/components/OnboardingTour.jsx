import { useEffect, useMemo, useState } from 'react';
import {
  X, ArrowRight, ArrowLeft, Sparkles, MessageSquareText, Ticket, CheckCircle2,
  Lock, Shield, Users, Radar, FlaskConical, Bell, Search, Compass,
} from 'lucide-react';

function getSteps(role, locale) {
  const hi = locale === 'hi';

  if (role === 'ADMIN') {
    return [
      {
        icon: Shield,
        tag: hi ? 'एडमिन कंट्रोल पोर्टल' : 'Admin Control Portal',
        title: hi ? 'एक जगह से पूरा हेल्पडेस्क मैनेज करें' : 'Manage the entire platform from one place',
        desc: hi
          ? 'Employees & Roles, Teams & SLAs, Categories, Permissions Matrix, Knowledge Base aur Global Audit History — sab live MySQL database se jude hain.'
          : 'Control Employees & Roles, Teams & SLAs, custom Categories, the backend-enforced RBAC Permissions Matrix, Knowledge Base, and Global Audit History — all live on MySQL.',
        bullets: hi
          ? ['Employees & Roles me real ticket/CSAT metrics dekhein aur naye users add karein', 'Disable kiye gaye accounts turant login block ho jaate hain']
          : ['View real ticket & CSAT metrics per user and create/edit accounts', 'Deactivating a user immediately blocks backend authentication'],
        actionLabel: hi ? 'Admin Portal kholein' : 'Open Admin Portal',
        route: 'admin',
      },
      {
        icon: Users,
        tag: hi ? 'SLA व अनअसाइंड रूटिंग' : 'SLAs & Routing',
        title: hi ? 'SLA policies aur unassigned alerts control karein' : 'Configure SLAs and catch unassigned tickets',
        desc: hi
          ? 'Har team ke Critical / High / Medium / Low SLA hours set karein. Agar koi ticket kisi agent-less team (jaise Finance ya General) me aaye toh aapko turant live alert milta hai.'
          : 'Set Critical, High, Medium, and Low SLA windows per team. Tickets routed to teams without active agents (like Finance or General) immediately alert Admins so nothing gets missed.',
        bullets: hi
          ? ['Teams & SLAs tab se live SLA Escalation Sweep chalayein', 'Permissions tab me toggle karte hi backend API access update hota hai']
          : ['Trigger live SLA Escalation Sweeps directly from Teams & SLAs', 'Permission toggles take effect immediately on Express middleware'],
        actionLabel: hi ? 'Teams & SLAs dekhein' : 'Manage Teams & SLAs',
        route: 'admin/teams',
      },
      {
        icon: Radar,
        tag: hi ? 'ऑपरेशन्स व रडार' : 'Analytics & Radar',
        title: hi ? 'बार-बार आने वाली समस्याओं को पकड़ें' : 'Spot recurring issues & root causes',
        desc: hi
          ? 'Root Cause Radar live MySQL ticket clusters (Observed Evidence) ko inferred root causes se alag dikhata hai — aur Operations Analytics me live trends, CSAT aur CSV export milta hai.'
          : 'Root Cause Radar separates Observed MySQL ticket clusters from Inferred potential causes with clickable evidence tickets, alongside live Operations KPIs and CSV export.',
        bullets: hi
          ? ['Cluster se seedha Knowledge Base fix publish karein', 'Rule Simulator me kisi bhi sample text ki 4-stage pipeline test karein']
          : ['Jump directly from recurring clusters to publish KB fixes', 'Test any complaint live inside the 4-stage Rule Simulator'],
        actionLabel: hi ? 'Root Cause Radar dekhein' : 'Open Root Cause Radar',
        route: 'radar',
      },
      {
        icon: FlaskConical,
        tag: hi ? 'तेज़ शॉर्टकट्स' : 'Quick Shortcuts',
        title: hi ? 'Global Search, Live Alerts & Role Switcher' : 'Search anything, switch roles & track live',
        desc: hi
          ? 'Kahin se bhi Ctrl+K / ⌘K dabakar tickets, KB guides ya pages search karein. Top-right se Dark/Light mode, EN/हिंदी भाषा aur 1-click Role Switcher use karein.'
          : 'Press Ctrl+K / ⌘K from anywhere to search tickets, KB guides, and pages. Use the top bar to switch theme, EN/हिंदी language, or jump between demo roles in one click.',
        bullets: hi
          ? ['Upar ? (Guide) button se ye tour kabhi bhi dubara dekh sakte hain', 'Alerts bell real-time SSE events se turant update hoti hai']
          : ['Click the ? button in the header anytime to replay this guide', 'Notifications and ticket queues sync in real time over SSE'],
        actionLabel: hi ? 'Rule Simulator try karein' : 'Open Rule Simulator',
        route: 'simulator',
      },
    ];
  }

  if (role === 'AGENT') {
    return [
      {
        icon: Ticket,
        tag: hi ? 'HR / सपोर्ट एजेंट पोर्टल' : 'Agent Queue',
        title: hi ? 'अपनी टीम के टिकट एक लाइव कतार में देखें' : 'Work from one live, real-time queue',
        desc: hi
          ? 'Default tab "My team" hai jisme aapki team ke saare assigned aur unassigned tickets dikhte hain. Live counts ke saath Mine / My team / Unassigned / All ke beech switch karein.'
          : 'Your default view opens on "My team" so you never miss department requests. Switch seamlessly between Mine, My team, Unassigned, and All with live open counts.',
        bullets: hi
          ? ['Kisi bhi ticket ko 1-click "Assign to me" se claim karein', 'Safety-critical tickets automatically Critical + Escalated tag hote hain']
          : ['Claim unassigned tickets in one click using "Assign to me"', 'Safety-critical tickets auto-escalate with live alerts'],
        actionLabel: hi ? 'Ticket Queue kholein' : 'Open Ticket Queue',
        route: 'tickets',
      },
      {
        icon: Lock,
        tag: hi ? 'संवाद और गोपनीयता' : 'Conversations & Privacy',
        title: hi ? 'Public Replies बनाम Private Internal Notes' : 'Public replies vs. private internal notes',
        desc: hi
          ? 'Employee se persistent live chat karein — aapka public reply unke portal par turant dikhega. Internal Notes sirf Agents aur Admin ko dikhte hain (backend par strictly protected).'
          : 'Communicate in persistent real-time threads. Public replies appear immediately in the employee portal, while Private Internal Notes stay strictly hidden from employees on the backend.',
        bullets: hi
          ? ['Attachments (screenshots, PDF, docs) reply me attach karein', 'Issue fix hone par "Send & resolve" click karein']
          : ['Attach screenshots, PDFs, or logs directly inside replies', 'Use "Send & resolve" to reply and prompt employee confirmation'],
        actionLabel: hi ? 'Queue me replies dekhein' : 'Browse Active Tickets',
        route: 'tickets',
      },
      {
        icon: Sparkles,
        tag: hi ? 'संदर्भ-आधारित AI' : 'Thread Memory AI',
        title: hi ? 'AI सुझाव से एक ही स्टेप दोबारा न दोहराएं' : 'Never repeat already-attempted steps',
        desc: hi
          ? 'Har ticket detail page ke beech me Context-Aware AI Resolution Engine poora conversation thread padh kar Already Attempted vs Still Pending nikalta hai aur reply draft banata hai.'
          : 'Open any ticket and click "Analyze full thread" — the Context-Aware AI reads the entire conversation, separates Already Attempted vs. Still Pending steps, and drafts a non-repetitive reply.',
        bullets: hi
          ? ['Internal TODO plans ko completed steps me count nahi karta', '1-click "Insert reply draft" se edit karke bhej sakte hain']
          : ['Ignores internal TODO plans when listing completed steps', 'Insert the AI draft in one click, review it, then send'],
        actionLabel: hi ? 'Analytics dekhein' : 'View Operations Metrics',
        route: 'analytics',
      },
      {
        icon: Bell,
        tag: hi ? 'लाइव सिंक व शॉर्टकट' : 'Live Sync & Tips',
        title: hi ? 'रियल-टाइम अलर्ट और त्वरित खोज' : 'Real-time updates & quick navigation',
        desc: hi
          ? 'Employee ka reply, reopen, ya naya ticket assignment turant live toast alert aur bell notification ke saath dikhta hai. Ctrl+K / ⌘K se koi bhi ticket turant kholein.'
          : 'Employee replies, ticket reopens, and new assignments arrive instantly via live SSE toasts and notification badges. Press Ctrl+K / ⌘K to jump to any ticket or KB article.',
        bullets: hi
          ? ['Kisi ticket ko escalate karne par custom reason darj karein', 'Upar ? button se ye guide dubara open kar sakte hain']
          : ['Add a clear reason when escalating urgent tickets to leadership', 'Click the ? button in the header anytime to replay this guide'],
        actionLabel: hi ? 'Alerts dekhein' : 'Open Alerts',
        route: 'notifications',
      },
    ];
  }

  // EMPLOYEE
  return [
    {
      icon: Sparkles,
      tag: hi ? 'कर्मचारी पोर्टल' : 'Employee Portal',
      title: hi ? 'Smart Intake से सेकंडों में सही टिकट बनाएँ' : 'Raise tickets fast with Smart Intake',
      desc: hi
        ? 'अपनी समस्या सामान्य हिंदी या अंग्रेज़ी में लिखें — AI missing details पूछेगा, Live Ticket Blueprint बनाएगा, duplicate tickets दिखाएगा और सही विभाग (IT, HR, Payroll, Facilities) को auto-assign करेगा।'
        : 'Describe your issue in plain English or Hindi. Our Smart Clarification Studio asks quick follow-ups, builds a live editable ticket blueprint, checks duplicates & KB guides, and routes straight to the right team.',
      bullets: hi
        ? ['Screenshots, PDF ya documents seedha attach kar sakte hain', 'Har routing decision apni 4-stage explainable pipeline dikhata hai']
        : ['Attach screenshots, PDFs, or documents right when filing', 'Every routing decision shows its transparent 4-stage rule pipeline'],
      actionLabel: hi ? 'Smart Intake शुरू करें' : 'Open Smart Intake',
      route: 'intake',
    },
    {
      icon: MessageSquareText,
      tag: hi ? 'AI नॉलेज सहायक' : 'AI Assistant',
      title: hi ? 'टिकट बनाने से पहले तुरंत जवाब पाएँ' : 'Get instant policy & leave answers',
      desc: hi
        ? 'Leave balance, TDS, reimbursement, VPN ya office policies ke baare me Hindi/English me puchein — AI live MySQL records aur Knowledge Base se citations ke saath jawab deta hai.'
        : 'Ask about your live leave balance, TDS deductions, reimbursements, VPN setup, or policies in English or Hindi — answers are grounded directly in MySQL guides with clickable citations.',
      bullets: hi
        ? ['Home page ke Policy Guides me instant search filter available hai', 'Agar answer kaafi na ho toh 1-click me Smart Intake kholein']
        : ['Use the inline search filter on Home to scan Policy Guides', 'Need human help? Escalate into Smart Intake in one click'],
      actionLabel: hi ? 'AI सहायक खोलें' : 'Ask AI Assistant',
      route: 'assistant',
    },
    {
      icon: Ticket,
      tag: hi ? 'लाइव ट्रैकिंग' : 'Live Tracking',
      title: hi ? 'अपने टिकट और सपोर्ट एजेंट का उत्तर लाइव देखें' : 'Track status, SLA & replies in real time',
      desc: hi
        ? 'My Tickets me har ticket ka assigned team/agent ("Ticket is Assigned To"), live SLA countdown aur full conversation dikhta hai. Agent ke reply karte hi aapko live alert milega.'
        : 'Open any ticket in My Tickets to see who it is assigned to ("Ticket is Assigned To"), the live SLA countdown, and replies. Agent responses pop into your conversation in real time.',
      bullets: hi
        ? ['Aapke tickets private hain — doosre employees unhe nahi dekh sakte', 'Reply me kabhi bhi extra attachments bhej sakte hain']
        : ['Your tickets are private — other employees cannot view them', 'Reply anytime and attach extra files directly in the thread'],
      actionLabel: hi ? 'मेरे टिकट देखें' : 'View My Tickets',
      route: 'tickets',
    },
    {
      icon: CheckCircle2,
      tag: hi ? 'समाधान की पुष्टि' : 'Close or Reopen',
      title: hi ? 'संतुष्ट होने पर Confirm करें या Reopen करें' : 'Confirm resolution — or reopen if unresolved',
      desc: hi
        ? 'Jab support agent ticket ko Resolved mark kare, toh aapko notification milega. Issue solve ho gaya ho toh Confirm Resolution & Close (+ rating) karein, warna Still Not Fixed — Reopen click karein.'
        : 'Once support marks a ticket Resolved, you are notified to review it. Confirm & close with an optional 1–5 rating when fixed — or reopen with a reason so the agent jumps right back in.',
      bullets: hi
        ? ['Ctrl+K / ⌘K se koi bhi ticket ya policy guide turant search karein', 'Upar ? button se ye guide kabhi bhi dubara dekh sakte hain']
        : ['Press Ctrl+K / ⌘K anytime to search your tickets or guides', 'Click the ? button in the header anytime to replay this guide'],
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
      aria-label="Portal Welcome Guide"
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0d131f] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Progress Bar */}
        <div className="h-1 w-full bg-slate-100 dark:bg-white/[0.06]">
          <div
            className="h-full bg-slate-900 dark:bg-sky-400 transition-all duration-300 ease-out"
            style={{ width: `${((stepIdx + 1) / steps.length) * 100}%` }}
          />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
            <Compass className="w-3.5 h-3.5" />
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

        {/* Body */}
        <div className="px-6 pb-5 space-y-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900">
              <Icon className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              {stepIdx === 0 && (
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {hi ? `स्वागत है, ${(user?.name || '').split(' ')[0]}!` : `Welcome, ${(user?.name || '').split(' ')[0]}!`}
                </div>
              )}
              <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white leading-snug">
                {step.title}
              </h2>
            </div>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {step.desc}
          </p>

          <ul className="space-y-2 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/80 dark:bg-white/[0.03] p-3.5">
            {step.bullets.map((b, i) => (
              <li key={i} className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>{b}</span>
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={handleAction}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-sky-300 hover:underline"
          >
            <Search className="w-3.5 h-3.5 opacity-70" />
            {step.actionLabel}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200/80 dark:border-white/[0.08] bg-slate-50/60 dark:bg-white/[0.02] px-6 py-3.5">
          <div className="flex items-center gap-1.5">
            {steps.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setStepIdx(i)}
                aria-label={`Step ${i + 1}`}
                className={`h-1.5 rounded-full transition-all ${
                  i === stepIdx
                    ? 'w-5 bg-slate-900 dark:bg-white'
                    : 'w-1.5 bg-slate-300 dark:bg-white/20 hover:bg-slate-400'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {!isLast && (
              <button
                type="button"
                onClick={onClose}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-white transition"
              >
                {hi ? 'छोड़ें' : 'Skip'}
              </button>
            )}
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="nx-btn-ghost py-1.5 px-3 text-xs"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {hi ? 'पिछला' : 'Back'}
              </button>
            )}
            {isLast ? (
              <button
                type="button"
                onClick={handleAction}
                className="nx-btn-primary py-1.5 px-4 text-xs"
              >
                {hi ? 'शुरू करें' : 'Get started'}
                <CheckCircle2 className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
                className="nx-btn-primary py-1.5 px-4 text-xs"
              >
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
