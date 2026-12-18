/**
 * First-run seed data for the mock backend. Mirrors the reference app's
 * out-of-the-box experience: a primary bot with history, a full roster,
 * routines, library items, devices, permissions and usage state.
 */

import type {
  AppPermission,
  Bot,
  Conversation,
  CustomRule,
  Device,
  LibraryItem,
  Message,
  Routine,
  Settings,
  Usage,
  User,
} from '@/types/models';
import { deviceLabel } from '@/utils/device';
import { nextWeekdayRun, now, uid } from '@/utils/time';

const MIN = 60_000;
const HOUR = 60 * MIN;

export function seedUser(): User {
  return {
    id: 'user_me',
    // Neutral default — rename it any time in Settings → Account.
    name: 'You',
    email: 'alex@botbot.app',
    plan: 'premium',
    linkedProvider: false,
  };
}

export function seedBots(): Bot[] {
  const t = now();
  const mk = (
    id: string,
    name: string,
    title: string,
    description: string,
    avatar: Bot['avatar'],
    skills: string[],
    extra: Partial<Bot> = {},
  ): Bot => ({
    id,
    name,
    title,
    description,
    avatar,
    primary: false,
    notifications: true,
    skills,
    createdAt: t - 30 * 24 * HOUR,
    hidden: false,
    pinned: false,
    ...extra,
  });

  return [
    mk(
      'bot_chief',
      'Chief of Staff',
      'Your right hand',
      'Coordinates your day, triages your inbox, and only interrupts you when something actually needs a decision.',
      { shape: 'circle', color: 'black', face: true },
      ['Inbox triage', 'Daily briefings', 'Cross-bot coordination'],
      { primary: true, pinned: true },
    ),
    mk(
      'bot_inbox',
      'Inbox Manager',
      'Email triage & replies',
      'Sorts your email, flags what is urgent, and drafts replies in your voice for review.',
      { shape: 'clover', color: 'green', face: true },
      ['Inbox triage', 'Draft replies', 'Unsubscribe sweep'],
      { pinned: true },
    ),
    mk(
      'bot_sales',
      'Sales Outbound',
      'Prospecting & follow-ups',
      'Researches accounts, drafts outreach, and keeps the CRM up to date — queued until you approve.',
      { shape: 'drop', color: 'blue', face: true },
      ['Account research', 'Outreach drafts', 'CRM updates'],
      { pinned: true },
    ),
    mk(
      'bot_talent',
      'Talent Scout',
      'Sourcing & screening',
      'Sources candidates, skips anyone already in your ATS, and drafts outreach in your voice.',
      { shape: 'diamond', color: 'orange', face: true },
      ['Candidate sourcing', 'ATS dedupe', 'Outreach drafts'],
    ),
    mk(
      'bot_growth',
      'Growth Advisor',
      'Experiments & analysis',
      'Runs A/B readouts, watches funnels, and proposes the next experiment with expected impact.',
      { shape: 'blob', color: 'purple', face: true },
      ['A/B analysis', 'Funnel reports', 'Experiment briefs'],
    ),
    mk(
      'bot_support',
      'Customer Support',
      'Ticket triage',
      'Triages incoming tickets, escalates what is on fire, and drafts thoughtful first replies.',
      { shape: 'circle', color: 'pink', face: false },
      ['Ticket triage', 'Escalation rules', 'Reply drafts'],
    ),
    mk(
      'bot_expense',
      'Expense Manager',
      'Receipts & coding',
      'Pulls receipts from portals, codes expenses, and chases the missing items across vendors.',
      { shape: 'square', color: 'orange', face: false },
      ['Receipt capture', 'Expense coding', 'Vendor chase'],
    ),
    mk(
      'bot_invoice',
      'Invoice Collector',
      'Vendor invoices',
      'Logs into vendor portals, downloads invoices, and parks them for your review.',
      { shape: 'drop', color: 'teal', face: false },
      ['Portal logins', 'Invoice download', 'Review queue'],
    ),
    mk(
      'bot_appt',
      'Appointment Shield',
      'Calendar defense',
      'Protects your focus blocks, reschedules politely, and keeps double-bookings out.',
      { shape: 'diamond', color: 'red', face: true },
      ['Calendar defense', 'Rescheduling', 'Focus blocks'],
    ),
  ];
}

export function seedConversations(bots: Bot[]): Conversation[] {
  const t = now();
  const dm = (bot: Bot, unread: number, minutesAgo: number, preview: string): Conversation => ({
    id: `conv_${bot.id.replace('bot_', '')}`,
    type: 'dm',
    botIds: [bot.id],
    unread,
    pinned: bot.pinned,
    hidden: false,
    updatedAt: t - minutesAgo * MIN,
    lastPreview: preview,
  });

  const byId = (id: string) => bots.find((b) => b.id === id)!;

  const convs = [
    dm(byId('bot_chief'), 2, 4, 'Morning run complete. 6 drafts ready, 1 urgent.'),
    dm(byId('bot_inbox'), 3, 55, '4 replies need your review'),
    dm(byId('bot_sales'), 0, 95, '4 outreach drafts queued for approval'),
    dm(byId('bot_talent'), 0, 110, 'Shortlist of 20 candidates ready'),
    dm(byId('bot_growth'), 1, 150, 'A/B test outcomes ready to review'),
    dm(byId('bot_support'), 0, 60 * 26, '12 tickets triaged, 2 escalated'),
    dm(byId('bot_expense'), 0, 60 * 27, '3 receipts matched, 1 needs a look'),
    dm(byId('bot_invoice'), 0, 60 * 50, '5 invoices pulled from vendor portals'),
    dm(byId('bot_appt'), 0, 60 * 74, 'Double-booking avoided tomorrow at 2 PM'),
  ];

  convs.push({
    id: 'conv_group_launch',
    type: 'group',
    botIds: ['bot_chief', 'bot_sales', 'bot_growth'],
    title: 'Launch crew',
    unread: 0,
    pinned: false,
    hidden: false,
    updatedAt: t - 300 * MIN,
    lastPreview: 'Chief: I will coordinate — Sales drafts the teaser.',
  });

  return convs;
}

export function seedMessages(): Message[] {
  const t = now();
  const conv = 'conv_chief';
  let n = 0;
  const m = (partial: Omit<Message, 'id' | 'conversationId' | 'createdAt'> & { agoMin: number }): Message => {
    n += 1;
    const { agoMin, ...rest } = partial;
    return {
      id: `msg_seed_${n}`,
      conversationId: conv,
      createdAt: t - agoMin * MIN,
      ...rest,
    };
  };

  const messages: Message[] = [
    m({
      role: 'user',
      text: 'Every weekday at 8am, check my inbox for anything that needs a reply, draft the replies, and only tell me if something is urgent.',
      status: 'sent',
      agoMin: 60 * 20,
    }),
    m({
      role: 'bot',
      text: "Got it. I'll run this every weekday morning, draft the replies, and only notify you when something needs a decision. First run is tomorrow.",
      agoMin: 60 * 20 - 1,
    }),
    m({
      role: 'bot',
      text: 'Morning run complete. 6 drafts ready, 1 urgent (Acme asked about the delay). Everything else is quiet.',
      agoMin: 60 * 15,
    }),
    m({
      role: 'bot',
      text: 'Summary of the week attached — I also parked two invoices for your review.',
      attachments: [
        {
          id: 'att_seed_doc',
          kind: 'file',
          name: 'Summary.docx',
          uri: 'mock://files/summary.docx',
          size: 184_320,
          mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        },
      ],
      agoMin: 60 * 14,
    }),
    m({
      role: 'user',
      text: 'Draft a reply to Dana about the Acme renewal — keep it short and send it from my address.',
      status: 'sent',
      agoMin: 46,
    }),
    m({
      role: 'bot',
      text: 'Draft ready for your review. Nothing goes out until you approve it.',
      card: {
        kind: 'draft',
        channel: 'email',
        to: 'dana@acme.com',
        subject: 'Re: Acme renewal timeline',
        body: 'Hi Dana,\n\nThanks for the nudge — renewal is on track on our side. I will confirm the final numbers by Thursday and send them over.\n\nBest,\nAlex',
        state: 'pending',
      },
      agoMin: 45,
    }),
    m({
      role: 'user',
      text: 'Also order more of the standing coffee subscription — same as last time.',
      status: 'sent',
      agoMin: 30,
    }),
    m({
      role: 'bot',
      text: 'I can place that order, but it spends money — please confirm the details first.',
      card: {
        kind: 'approval',
        title: 'Place this order?',
        detail: 'Coffee subscription — 2 bags / month · $59.00 · ships to 1 Market St',
        warnings: ["This can't be undone"],
        variant: 'allow-once',
        state: 'pending',
        scope: 'Submits the order on the vendor portal using the card saved in the vault',
        ruleHint: 'Ask first before buying anything online',
        onAllow: [
          { kind: 'meta', text: 'Signing in to the vendor portal…', delayMs: 700 },
          { kind: 'meta', text: 'Submitting order #4821…', delayMs: 900 },
          { kind: 'say', text: 'Done — order #4821 confirmed. $59.00, arriving Monday. Receipt saved to your library.' },
          { kind: 'usage-delta', by: 2 },
        ],
        onDeny: [{ kind: 'say', text: "Understood — I didn't place the order. Nothing was charged." }],
      },
      agoMin: 29,
    }),
    m({
      role: 'bot',
      text: 'One more thing needs your phone: I want to add a focus block tomorrow at 2 PM to guard the Acme call prep.',
      card: {
        kind: 'permission',
        app: 'Calendar',
        device: deviceLabel(),
        detail: 'Read and add events to your default calendar',
        state: 'pending',
        onAllow: [
          { kind: 'meta', text: `Opening Calendar on ${deviceLabel()}…`, delayMs: 600 },
          { kind: 'meta', text: 'Adding “Focus: Acme prep” — tomorrow 2:00–3:00 PM', delayMs: 700 },
          { kind: 'say', text: 'Added. Your focus block is on the calendar and I will protect it from new invites.' },
          { kind: 'usage-delta', by: 1 },
        ],
        onDeny: [{ kind: 'say', text: 'No problem — I left your calendar untouched. Ask me again any time.' }],
      },
      agoMin: 12,
    }),
  ];

  // Secondary conversations get short, believable histories.
  const quick = (
    conversationId: string,
    role: Message['role'],
    text: string,
    agoMin: number,
    extra: Partial<Message> = {},
  ): Message => ({
    id: uid('msg'),
    conversationId,
    role,
    text,
    createdAt: t - agoMin * MIN,
    status: role === 'user' ? 'sent' : undefined,
    ...extra,
  });

  messages.push(
    quick('conv_inbox', 'bot', '4 drafts ready: renewal nudge, intro to Priya, invoice chase, and a polite no. All waiting in Outbox for your review.', 58),
    quick('conv_sales', 'bot', '4 outreach drafts queued for approval — I researched each account and cited the trigger event in every note.', 96),
    quick('conv_talent', 'bot', 'Shortlist of 20 candidates ready. I skipped the 6 already in your ATS and ranked the rest by stage-company fit.', 112),
    quick('conv_growth', 'bot', 'A/B test outcomes: variant B lifts checkout completion +8.4% (p=0.03). Full readout attached — want me to draft the ship note?', 152),
    quick('conv_support', 'bot', '12 tickets triaged overnight, 2 escalated as urgent (billing outage reports). First replies drafted for all 10 others.', 60 * 26),
    quick('conv_expense', 'bot', '3 receipts matched to card charges. One is missing — I chased the vendor by email and drafted the follow-up.', 60 * 27),
    quick('conv_invoice', 'bot', '5 invoices pulled from vendor portals and parked in your review queue. Two are due within a week.', 60 * 50),
    quick('conv_appt', 'bot', 'I moved your dentist follow-up off the Acme prep block. Polite reschedule note drafted and waiting for you.', 60 * 74),
    quick('conv_group_launch', 'bot', 'I will coordinate — Sales drafts the teaser, Growth lines up the metrics readout. Both will post here when ready.', 300),
  );

  return messages;
}

export function seedRoutines(): Routine[] {
  const t = now();
  return [
    {
      id: 'rtn_inbox',
      botId: 'bot_chief',
      name: 'Weekday inbox triage',
      schedule: 'Every weekday at 8:00 AM',
      nextRun: nextWeekdayRun(8, 0, t),
      instruction:
        'Check my inbox for anything that needs a reply, draft the replies, and only tell me if something is urgent.',
      active: true,
      runs: [
        { id: uid('run'), at: t - 15 * HOUR, status: 'success', summary: '6 drafts ready, 1 urgent' },
        { id: uid('run'), at: t - 39 * HOUR, status: 'success', summary: '4 drafts ready, nothing urgent' },
        { id: uid('run'), at: t - 63 * HOUR, status: 'success', summary: '2 drafts ready, 1 urgent' },
      ],
    },
    {
      id: 'rtn_prospect',
      botId: 'bot_sales',
      name: 'Daily prospect research',
      schedule: 'Every day at 7:00 AM',
      nextRun: new Date(t + 9 * HOUR).setHours(7, 0, 0, 0),
      instruction:
        'Research yesterday’s signups, draft one tailored opener per account, and queue everything for my approval.',
      active: true,
      runs: [
        { id: uid('run'), at: t - 8 * HOUR, status: 'success', summary: '11 openers drafted, all queued' },
        { id: uid('run'), at: t - 32 * HOUR, status: 'failed', summary: 'CRM login expired — re-auth needed' },
      ],
    },
    {
      id: 'rtn_expense',
      botId: 'bot_expense',
      name: 'Weekly receipt chase',
      schedule: 'Every Friday at 4:00 PM',
      nextRun: new Date(t + 3 * 24 * HOUR).setHours(16, 0, 0, 0),
      instruction:
        'Chase missing receipts from this week’s card charges. Email vendors politely, cc me, and stop after two attempts.',
      active: false,
      runs: [{ id: uid('run'), at: t - 5 * 24 * HOUR, status: 'success', summary: '5 chased, 4 recovered' }],
    },
  ];
}

export function seedLibrary(): LibraryItem[] {
  const t = now();
  const conv = 'conv_chief';
  return [
    { id: uid('lib'), botId: 'bot_chief', conversationId: conv, kind: 'file', name: 'Summary.docx', uri: 'mock://files/summary.docx', size: 184_320, createdAt: t - 14 * HOUR },
    { id: uid('lib'), botId: 'bot_chief', conversationId: conv, kind: 'page', name: 'Q4 account health', visibility: 'public', createdAt: t - 20 * HOUR },
    { id: uid('lib'), botId: 'bot_chief', conversationId: conv, kind: 'image', name: 'focus-block.png', uri: 'mock://files/focus-block.png', createdAt: t - 26 * HOUR },
    { id: uid('lib'), botId: 'bot_chief', conversationId: conv, kind: 'link', name: 'Acme renewal tracker', uri: 'https://example.com/tracker/acme', createdAt: t - 3 * 24 * HOUR },
    { id: uid('lib'), botId: 'bot_chief', conversationId: conv, kind: 'file', name: 'Weekly brief.pdf', uri: 'mock://files/weekly-brief.pdf', size: 921_600, createdAt: t - 9 * 24 * HOUR },
    { id: uid('lib'), botId: 'bot_chief', conversationId: conv, kind: 'image', name: 'org-chart.png', uri: 'mock://files/org-chart.png', createdAt: t - 20 * 24 * HOUR },
    { id: uid('lib'), botId: 'bot_inbox', conversationId: 'conv_inbox', kind: 'file', name: 'outbox-drafts.csv', uri: 'mock://files/outbox-drafts.csv', size: 12_288, createdAt: t - 2 * HOUR },
  ];
}

export function seedDevices(): Device[] {
  const t = now();
  return [
    { id: 'dev_phone', name: deviceLabel(), kind: 'phone', online: true, lastSeen: t, current: true },
    { id: 'dev_mac', name: 'MacBook Pro', kind: 'computer', online: true, lastSeen: t - 2 * MIN, current: false, execution: 'ask' },
    { id: 'dev_home', name: 'Home PC', kind: 'computer', online: false, lastSeen: t - 6 * 24 * HOUR, current: false, execution: 'never' },
  ];
}

export function seedAppPermissions(): AppPermission[] {
  return [
    { id: 'perm_calendar', name: 'Calendar', detail: 'Read, add, change and delete events', state: 'allowed' },
    { id: 'perm_contacts', name: 'Contacts', detail: 'Look up names, numbers and addresses', state: 'allowed' },
    { id: 'perm_location', name: 'Location', detail: 'Read your current position', state: 'unset' },
    { id: 'perm_alarms', name: 'Alarms', detail: 'Set an alarm or start a timer', state: 'unset' },
  ];
}

export function seedUsage(): Usage {
  return {
    percent: 62,
    resets: [{ id: uid('reset'), expiresAt: now() + 12 * 24 * HOUR }],
    limitReached: false,
  };
}

export function seedRules(): CustomRule[] {
  return [
    { id: uid('rule'), text: 'Ask first before sending any external email', mode: 'ask' },
    { id: uid('rule'), text: 'Ask first before buying anything online', mode: 'ask' },
    { id: uid('rule'), text: 'Allow automatically when running git status in /workspace/reports', mode: 'allow' },
  ];
}

export function seedSettings(): Settings {
  return {
    appearance: 'system',
    accent: 'bot',
    language: 'en',
    haptics: true,
    notifications: true,
    spellcheck: true,
    autoReview: true,
    timezoneAuto: true,
    timezone: 'Asia/Seoul',
  };
}
