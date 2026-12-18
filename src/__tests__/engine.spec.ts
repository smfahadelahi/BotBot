/**
 * Engine: plan generation from natural language.
 */

import { buildScript } from '../engine/buildScript';
import type { Bot, Conversation, Message, Usage } from '../types/models';

const bot: Bot = {
  id: 'bot_atlas',
  name: 'Atlas',
  title: 'Inbox & ops',
  description: 'Keeps your inbox and docs tidy',
  avatar: { shape: 'circle', color: 'red', face: true },
  primary: true,
  notifications: true,
  skills: [],
  createdAt: 1,
  hidden: false,
  pinned: false,
};

const conversation: Conversation = {
  id: 'conv_atlas',
  type: 'dm',
  botIds: ['bot_atlas'],
  unread: 0,
  pinned: false,
  hidden: false,
  updatedAt: 1,
};

const usage: Usage = { percent: 72, resets: [], limitReached: false };

const run = (text: string, history: Message[] = []) =>
  buildScript({ bot, conversation, text, history, usage });

describe('buildScript', () => {
  it('answers greetings with a greeting', () => {
    const events = run('hi there!');
    expect(events[0]).toMatchObject({ kind: 'say' });
    expect((events[0] as { text: string }).text.toLowerCase()).toContain('hi');
  });

  it('handles report requests by delivering files with a recap', () => {
    const events = run('give me a summary report');
    const kinds = events.map((e) => e.kind);
    expect(kinds).toContain('meta');
    expect(kinds).toContain('files');
    const files = events.find((e) => e.kind === 'files') as {
      text: string;
      attachments: { name: string }[];
    };
    expect(files.attachments[0].name).toBe('Summary.docx');
    expect(files.text.length).toBeGreaterThan(20);
  });

  it('raises an approval card for money actions with allow/deny continuations', () => {
    const events = run('transfer $500 to the vendor account');
    const approval = events.find(
      (e) => e.kind === 'card' && (e as { card: { kind: string } }).card.kind === 'approval',
    ) as { card: { onAllow: unknown[]; onDeny: unknown[] } } | undefined;
    expect(approval).toBeDefined();
    expect(Array.isArray(approval!.card.onAllow)).toBe(true);
    expect(approval!.card.onAllow.length).toBeGreaterThan(0);
    expect(approval!.card.onDeny.length).toBeGreaterThan(0);
  });

  it('schedules routines with a routine-created event', () => {
    const events = run('every day at 9 am send me a summary');
    const kinds = events.map((e) => e.kind);
    expect(kinds).toContain('meta');
    expect(kinds).toContain('say');
    expect(kinds).toContain('routine-created');
    const created = events.find((e) => e.kind === 'routine-created') as {
      routine: { name: string; schedule: string; active: boolean };
    };
    expect(created.routine.schedule.toLowerCase()).toContain('every day');
    expect(created.routine.active).toBe(true);
  });

  it('includes a computer session when the user asks for a browser task', () => {
    const events = run('open the vendor portal in the browser');
    const kinds = events.map((e) => e.kind);
    expect(kinds).toContain('computer');
    const session = events.find((e) => e.kind === 'computer') as { status: string };
    expect(['working', 'needs-you']).toContain(session.status);
  });

  it('answers status checks with a quiet report', () => {
    const events = run('any update?');
    expect(events[0]).toMatchObject({ kind: 'say' });
    const text = (events[0] as { text: string }).text;
    expect(text.toLowerCase()).toContain('quiet');
  });

  it('never crashes on an empty prompt', () => {
    expect(() => run('')).not.toThrow();
  });
});
