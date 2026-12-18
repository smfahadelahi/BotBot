/**
 * Agent script engine — the server-side twin of the app's
 * `src/engine/buildScript.ts`. Turns a user message into scripted events
 * (say / meta / card / files / usage-delta / routine-created / computer)
 * that map 1:1 onto SSE frames. Deterministic; no I/O.
 */

import { uid, now } from './store.js';

const HOUR_MS = 3600_000;

const money = (n) => `$${n.toFixed(2)}`;

function approvalCard(partial) {
  return { kind: 'approval', state: 'pending', variant: 'allow-once', ...partial };
}

function permissionCard(partial) {
  return { kind: 'permission', state: 'pending', ...partial };
}

function nextWeekdayRun(hour, minute) {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  if (d.getTime() <= now()) d.setDate(d.getDate() + 1);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return d.getTime();
}

function route(ctx) {
  const { text, bot } = ctx;
  const q = text.toLowerCase();
  const has = (...words) => words.some((w) => q.includes(w));

  // ── stop / interrupt ────────────────────────────────────────────────
  if (/\bstop( now)?\b|\bcancel (it|that|the)\b/.test(q)) {
    return [
      { kind: 'meta', text: 'Stopping current work…', delayMs: 500 },
      { kind: 'say', text: "Stopped. I won't start anything new until you say so. What I already finished is listed above." },
      { kind: 'usage-delta', by: 1 },
    ];
  }

  // ── routines / scheduling ───────────────────────────────────────────
  if (has('routine', 'every day', 'every weekday', 'each day', 'daily', 'weekly', 'every morning', 'every hour', 'schedule this')) {
    const schedule = /weekday/.test(q)
      ? 'Every weekday at 8:00 AM'
      : /hour/.test(q)
        ? 'Every hour'
        : /friday/.test(q)
          ? 'Every Friday at 4:00 PM'
          : 'Every day at 8:00 AM';
    const routine = {
      id: uid('rtn'),
      botId: bot.id,
      name: schedule.includes('weekday') ? 'Weekday morning check-in' : 'Scheduled check-in',
      schedule,
      nextRun: /hour/.test(q) ? now() + HOUR_MS : nextWeekdayRun(8, 0),
      instruction: text.trim(),
      active: true,
      runs: [],
    };
    return [
      { kind: 'meta', text: 'Parsing schedule and time zone…', delayMs: 600 },
      {
        kind: 'say',
        text: `Done — I created a routine that runs ${schedule.toLowerCase()} (your time zone). It waits for its next scheduled time; I won't run it right now unless you ask.`,
      },
      { kind: 'routine-created', routine },
      { kind: 'usage-delta', by: 2 },
    ];
  }

  // ── money / destructive actions → approval card ─────────────────────
  if (has('buy', 'purchase', 'order', 'pay ', 'refund', 'book the', 'subscribe', 'transfer')) {
    const isOrder = has('order', 'buy', 'purchase', 'subscribe');
    return [
      { kind: 'meta', text: isOrder ? 'Checking the vendor portal…' : 'Verifying the transaction details…', delayMs: 700 },
      { kind: 'meta', text: 'Preparing the action for review', delayMs: 500 },
      { kind: 'say', text: 'This one spends money, so it needs your confirmation first. Review the details below.' },
      {
        kind: 'card',
        card: approvalCard({
          title: isOrder ? 'Place this order?' : 'Confirm this transaction?',
          detail: isOrder
            ? `${bot.name} · standing order — 2 items · ${money(59)} · ships to 1 Market St`
            : `${bot.name} · ${money(120)} · vendor portal`,
          warnings: ["This can't be undone"],
          scope: isOrder
            ? 'Submits the order on the vendor portal using the card saved in the vault'
            : 'Initiates the payment with your saved payment method',
          ruleHint: 'Ask first before buying anything online',
          onAllow: [
            { kind: 'meta', text: 'Signing in to the portal…', delayMs: 700 },
            { kind: 'meta', text: 'Submitting…', delayMs: 900 },
            {
              kind: 'say',
              text: `Confirmed — ${isOrder ? 'order #4821 placed' : 'payment sent'}. Receipt saved to your library and a note is in the chat.`,
            },
            { kind: 'usage-delta', by: 2 },
          ],
          onDeny: [{ kind: 'say', text: "Understood — I didn't do it. Nothing was charged and nothing left your account." }],
        }),
      },
      { kind: 'usage-delta', by: 1 },
    ];
  }

  if (has('delete', 'remove ', 'wipe', 'drop the', 'deactivate', 'revoke', 'production', 'deploy')) {
    return [
      { kind: 'meta', text: 'Scoping the change…', delayMs: 600 },
      { kind: 'say', text: 'Before I touch that — here is exactly what would happen. Confirm to proceed.' },
      {
        kind: 'card',
        card: approvalCard({
          title: 'Allow this change?',
          detail: `${bot.name} · ${text.trim().slice(0, 120)}`,
          warnings: ["This can't be undone"],
          scope: 'Applies the change to the selected records and writes an audit note',
          ruleHint: 'Ask first before deleting or overwriting data',
          onAllow: [
            { kind: 'meta', text: 'Applying change…', delayMs: 800 },
            {
              kind: 'say',
              text: 'Done — the change is applied and logged. Undo window: nothing further I can reverse, so double-check the result above.',
            },
            { kind: 'usage-delta', by: 2 },
          ],
          onDeny: [{ kind: 'say', text: 'Stopped — nothing was changed.' }],
        }),
      },
      { kind: 'usage-delta', by: 1 },
    ];
  }

  // ── outbound messages → draft card ──────────────────────────────────
  if (has('draft', 'email', 'reply to', 'write to', 'send ', 'message ', 'slack', 'follow-up', 'follow up', 'outreach')) {
    const toMatch = text.match(/[\w.+-]+@[\w-]+\.[\w.]+/);
    const to = toMatch ? toMatch[0] : 'dana@acme.com';
    const subject = /renewal/.test(q)
      ? 'Re: Acme renewal timeline'
      : /invoice/.test(q)
        ? 'Invoice follow-up'
        : 'Following up';
    return [
      { kind: 'meta', text: 'Reading the thread and your past phrasing…', delayMs: 700 },
      { kind: 'meta', text: 'Matching your usual sign-off and tone', delayMs: 600 },
      { kind: 'say', text: 'Draft ready for your review — I never send without you. Edit anything you want before it goes out.' },
      {
        kind: 'card',
        card: {
          kind: 'draft',
          channel: q.includes('slack') ? 'slack' : 'email',
          to: q.includes('slack') ? '#customer-escalations' : to,
          subject: q.includes('slack') ? undefined : subject,
          body: `Hi there,\n\n${
            /invoice/.test(q)
              ? 'Following up on the invoice from last week — could you confirm it is in the queue? Happy to resend anything you need.'
              : 'Quick follow-up on what we discussed. I wanted to keep the momentum going and confirm next steps on our side.'
          }\n\nBest,\nAlex`,
          state: 'pending',
        },
      },
      { kind: 'usage-delta', by: 2 },
    ];
  }

  // ── phone-tool permissions ──────────────────────────────────────────
  const permissionApps = [
    {
      match: ['calendar', 'meeting', 'event', 'focus block', 'schedule a '],
      app: 'Calendar',
      detail: 'Read, add, change and delete events on your default calendar',
    },
    { match: ['contact', 'phone number', 'address of'], app: 'Contacts', detail: 'Look up names, phone numbers and addresses (read-only)' },
    { match: ['location', 'where am i', 'nearby', 'directions to'], app: 'Location', detail: 'Read your current position (not an address)' },
    { match: ['alarm', 'timer', 'wake me'], app: 'Alarms', detail: 'Set an alarm or start a timer (up to 24 hours)' },
  ];
  const perm = permissionApps.find((p) => p.match.some((m) => q.includes(m)));
  if (perm) {
    return [
      { kind: 'meta', text: `Requesting ${perm.app} access on your phone…`, delayMs: 700 },
      {
        kind: 'say',
        text: `I need your phone's ${perm.app} permission to do this. Approve below and I'll continue — the card waits up to five minutes.`,
      },
      {
        kind: 'card',
        card: permissionCard({
          app: perm.app,
          device: 'your phone',
          detail: perm.detail,
          onAllow: [
            { kind: 'meta', text: `Opening ${perm.app} on your phone…`, delayMs: 700 },
            {
              kind: 'meta',
              text: perm.app === 'Calendar' ? 'Adding “Focus: deep work” — tomorrow 2:00–3:00 PM' : `Running ${perm.app.toLowerCase()} request…`,
              delayMs: 800,
            },
            {
              kind: 'say',
              text:
                perm.app === 'Calendar'
                  ? 'Added. Your focus block is on the calendar — I will defend it from new invites.'
                  : perm.app === 'Alarms'
                    ? 'Alarm set for 7:00 AM. It rings once; manage it in your Clock app.'
                    : perm.app === 'Contacts'
                      ? 'Found them — number and email are in the thread above.'
                      : 'Got your position: 37.5665, 126.9780.',
            },
            { kind: 'usage-delta', by: 1 },
          ],
          onDeny: [{ kind: 'say', text: 'No problem — I left it untouched. You can allow it later in Settings → Connect apps.' }],
        }),
      },
      { kind: 'usage-delta', by: 1 },
    ];
  }

  // ── computer-use tasks ──────────────────────────────────────────────
  if (has('computer', 'browser', 'website', 'log in', 'login to', 'portal', 'captcha', '2fa', 'screen')) {
    return [
      { kind: 'computer', status: 'working', summary: 'Opening the vendor portal in the shared browser' },
      { kind: 'meta', text: 'Launching browser on your computer…', delayMs: 700 },
      { kind: 'meta', text: 'Portal asks for a one-time code — I need you on the screen', delayMs: 1200 },
      { kind: 'computer', status: 'needs-you', summary: 'Waiting for you to enter the 2FA code' },
      {
        kind: 'say',
        text: 'The portal wants a 2FA code only you can provide. Open the computer from the header, take over, enter the code, then hand control back with “I’m done”.',
      },
      { kind: 'usage-delta', by: 3 },
    ];
  }

  // ── documents / heavy work with file output ─────────────────────────
  if (has('invoice', 'receipt', 'expense', 'pull the', 'download')) {
    return [
      { kind: 'meta', text: 'Signing in to vendor portals…', delayMs: 700 },
      { kind: 'meta', text: 'Downloading documents (5 of 5)…', delayMs: 1100 },
      {
        kind: 'files',
        text: 'Done — 5 invoices pulled and parked in your review queue. Two are due within a week; I flagged them in red.',
        attachments: [
          { id: uid('att'), kind: 'file', name: 'invoices-week-49.pdf', uri: 'mock://files/invoices-week-49.pdf', size: 640_000, mimeType: 'application/pdf' },
          { id: uid('att'), kind: 'file', name: 'due-soon.csv', uri: 'mock://files/due-soon.csv', size: 4_096, mimeType: 'text/csv' },
        ],
      },
      { kind: 'usage-delta', by: 3 },
    ];
  }

  if (has('candidate', 'shortlist', 'source', 'sourcing', 'linkedin', 'resume', 'screen them')) {
    return [
      { kind: 'meta', text: 'Searching boards and your ATS…', delayMs: 800 },
      { kind: 'meta', text: 'Dedupe against ATS — skipping 6 existing candidates', delayMs: 900 },
      {
        kind: 'files',
        text: 'Shortlist ready: 20 candidates ranked by stage-company fit, outreach drafts included. Everything is queued for your approval.',
        attachments: [
          { id: uid('att'), kind: 'file', name: 'shortlist-20.csv', uri: 'mock://files/shortlist-20.csv', size: 18_432, mimeType: 'text/csv' },
        ],
      },
      { kind: 'usage-delta', by: 3 },
    ];
  }

  if (has('brief', 'summary', 'report', 'digest', 'over view', 'overview', 'recap')) {
    return [
      { kind: 'meta', text: 'Collecting signals from your tools…', delayMs: 700 },
      { kind: 'meta', text: 'Writing the summary', delayMs: 800 },
      {
        kind: 'files',
        text: 'Here is the recap: 6 items need you today (1 urgent — Acme asked about the delay), 2 invoices due this week, and the launch crew is on track.',
        attachments: [
          {
            id: uid('att'),
            kind: 'file',
            name: 'Summary.docx',
            uri: 'mock://files/summary.docx',
            size: 184_320,
            mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          },
        ],
      },
      { kind: 'usage-delta', by: 2 },
    ];
  }

  // ── inbox triage ────────────────────────────────────────────────────
  if (has('inbox', 'triage', 'urgent', 'emails', 'my mail')) {
    return [
      { kind: 'meta', text: 'Opening your inbox…', delayMs: 600 },
      { kind: 'meta', text: 'Classifying 23 new messages', delayMs: 1000 },
      {
        kind: 'say',
        text: 'Triage done: 6 drafts ready for review, 1 urgent (Acme asked about the delay — they need an answer today), the rest can wait. Open Outbox whenever you want to approve them.',
      },
      { kind: 'usage-delta', by: 2 },
    ];
  }

  // ── usage / limits ──────────────────────────────────────────────────
  if (has('usage', 'token', 'limit', 'how much have i used')) {
    return [
      {
        kind: 'say',
        text: `You're at ${ctx.usage.percent}% of this week's usage. Resets happen automatically every week; you can also burn a usage-limit reset from Settings → Usage if you're about to hit the wall.`,
      },
      {
        kind: 'card',
        card: { kind: 'usage', percent: ctx.usage.percent, resetAt: now() + 5 * 24 * 3600_000, hasReset: ctx.usage.resets.length > 0 },
      },
      { kind: 'usage-delta', by: 0 },
    ];
  }

  // ── voice ───────────────────────────────────────────────────────────
  if (has('voice', 'call you', 'talk it through', 'voice memo')) {
    return [
      {
        kind: 'say',
        text: 'I can do that by voice — tap the waveform button in the composer to start a voice chat with me. Or dictate your message with the mic and I will reply in text.',
      },
      { kind: 'usage-delta', by: 1 },
    ];
  }

  // ── status / capabilities / identity ────────────────────────────────
  if (has('what can you do', 'help', 'capabilities', 'features')) {
    return [
      {
        kind: 'say',
        text: `I'm ${bot.name} — ${bot.description.toLowerCase()} Try any of these:\n\n• “Draft a reply to Dana about the renewal”\n• “Pull this week's invoices”\n• “Every weekday at 8am, triage my inbox”\n• “Open the vendor portal on my computer”`,
      },
      { kind: 'usage-delta', by: 1 },
    ];
  }

  if (has('who are you', 'introduce yourself', 'your job', 'what do you do')) {
    return [
      {
        kind: 'say',
        text: `I'm ${bot.name}. ${bot.description} My standing skills: ${bot.skills.join(', ')}. Give me a job with a clear finish line and I'll take it from there.`,
      },
      { kind: 'usage-delta', by: 1 },
    ];
  }

  if (/^(hi|hey|hello|yo|good (morning|afternoon|evening))\b/.test(q)) {
    const hour = new Date().getHours();
    const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    return [
      {
        kind: 'say',
        text: `${greet}. Nothing on fire on my side — ${ctx.usage.percent}% weekly usage left and 2 things waiting for your approval. What should we work on?`,
      },
      { kind: 'usage-delta', by: 1 },
    ];
  }

  if (has('status', 'progress', "how's it going", 'how is it going', 'any update', 'check in')) {
    const pending = ctx.history.filter(
      (m) => m.card && ['approval', 'draft', 'permission'].includes(m.card.kind) && isPendingCard(m),
    ).length;
    return [
      {
        kind: 'say',
        text:
          pending > 0
            ? `Running: 2 background tasks. Waiting on you: ${pending} card${pending > 1 ? 's' : ''} in this thread. Everything else is on schedule.`
            : 'All quiet — no background tasks running and nothing waiting on you. Next scheduled run is tomorrow morning.',
      },
      { kind: 'usage-delta', by: 1 },
    ];
  }

  // ── default: contextual answer (LLM replaces this when configured) ──
  return [
    { kind: 'meta', text: `Reading context from ${bot.skills[0] ?? 'your workspace'}…`, delayMs: 500 },
    {
      kind: 'say',
      text: `On it. I'll take "${text.trim().slice(0, 80)}" from here: first I'll gather the context, then come back with a result or a question — only interrupting you if something needs your yes. Want me to save this as a routine if it works well the first time?`,
    },
    { kind: 'usage-delta', by: 2 },
  ];
}

export function isPendingCard(m) {
  const c = m.card;
  if (!c) return false;
  if (c.kind === 'approval' || c.kind === 'permission' || c.kind === 'draft') return c.state === 'pending';
  return false;
}

/** True when the script is the generic default branch (safe to LLM-replace). */
export function isDefaultScript(events) {
  return (
    events.length === 3 &&
    events[0].kind === 'meta' &&
    typeof events[0].text === 'string' &&
    events[0].text.startsWith('Reading context') &&
    events[1].kind === 'say' &&
    typeof events[1].text === 'string' &&
    events[1].text.startsWith('On it.')
  );
}

export function buildScript(ctx) {
  return route(ctx);
}

/** Follow-up events when a card action resolves. */
export function cardResolutionEvents(card, action) {
  if (!card) return [];
  if (card.kind === 'approval' || card.kind === 'permission') {
    if (action === 'allow') return card.onAllow ?? [{ kind: 'say', text: 'Done.' }];
    return card.onDeny ?? [{ kind: 'say', text: "Understood — I didn't do it." }];
  }
  if (card.kind === 'draft') {
    if (action === 'send') {
      return [
        { kind: 'meta', text: card.channel === 'slack' ? 'Posting to Slack…' : 'Sending email…', delayMs: 800 },
        {
          kind: 'say',
          text: card.channel === 'slack' ? `Posted to ${card.to}.` : `Sent to ${card.to}. I'll thread any reply back here.`,
        },
        { kind: 'usage-delta', by: 1 },
      ];
    }
    return [
      { kind: 'meta', text: 'Discarding draft…', delayMs: 400 },
      { kind: 'say', text: 'Draft discarded — nothing was sent. Tell me how you would like it reworded and I will redo it.' },
    ];
  }
  if (card.kind === 'usage' && action === 'reset') {
    return [{ kind: 'say', text: 'Usage limit reset applied — you are back to 0% for this week.' }];
  }
  return [];
}
