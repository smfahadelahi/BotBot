/**
 * Persistence: a single JSON document on disk (or memory-only when
 * DATA_FILE is empty). One workspace per server — the app is a personal
 * product, so bots/conversations/messages are shared by all sessions.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes } from 'node:crypto';

export const now = () => Date.now();

export function uid(prefix) {
  return `${prefix}_${randomBytes(6).toString('hex')}`;
}

function seedBots() {
  const t = now();
  return [
    {
      id: 'bot_chief',
      name: 'Chief of Staff',
      title: 'Your right hand',
      description:
        'Coordinates your day, triages your inbox, and only interrupts you when something actually needs a decision.',
      avatar: { shape: 'circle', color: 'blue', face: true },
      primary: true,
      notifications: true,
      skills: ['Inbox & ops', 'Scheduling', 'Research'],
      createdAt: t - 30 * 24 * 3600_000,
      hidden: false,
      pinned: true,
    },
  ];
}

function seedState() {
  return {
    users: {}, // email -> User
    sessions: {}, // token -> email
    challenges: {}, // challengeId -> { email, code, token?, createdAt }
    bots: seedBots(),
    conversations: [],
    messages: [],
    routines: [],
    library: [],
    devices: [
      { id: 'dev_phone', name: 'This phone', kind: 'phone', online: true, lastSeen: now(), current: true },
      { id: 'dev_pc', name: 'Workstation', kind: 'computer', online: true, lastSeen: now(), current: false, execution: 'ask' },
    ],
    appPermissions: [
      { id: 'perm_cal', name: 'Calendar', detail: 'Read, add, change and delete events on your default calendar', state: 'unset' },
      { id: 'perm_con', name: 'Contacts', detail: 'Look up names, phone numbers and addresses (read-only)', state: 'unset' },
      { id: 'perm_loc', name: 'Location', detail: 'Read your current position (not an address)', state: 'unset' },
      { id: 'perm_ala', name: 'Alarms', detail: 'Set an alarm or start a timer (up to 24 hours)', state: 'unset' },
    ],
    rules: [],
    settings: {
      appearance: 'system',
      accent: 'bot',
      language: 'en',
      haptics: true,
      notifications: true,
      spellcheck: true,
      autoReview: true,
      timezoneAuto: true,
      timezone: 'Asia/Seoul',
    },
    usage: { percent: 0, resets: [], limitReached: false },
    feedback: [],
  };
}

export class Store {
  constructor(dataFile) {
    this.dataFile = dataFile;
    this.data = seedState();
    this.saveTimer = null;
    if (dataFile && existsSync(dataFile)) {
      try {
        const parsed = JSON.parse(readFileSync(dataFile, 'utf8'));
        this.data = { ...seedState(), ...parsed };
      } catch {
        // Corrupt file — start fresh (seeded) rather than crash.
      }
    }
  }

  /** Queue a debounced write to disk (no-op when dataFile is empty). */
  save() {
    if (!this.dataFile) return;
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flush();
    }, 200);
    // Don't keep the process alive just for a pending save.
    if (this.saveTimer.unref) this.saveTimer.unref();
  }

  flush() {
    if (!this.dataFile) return;
    try {
      mkdirSync(dirname(this.dataFile), { recursive: true });
      writeFileSync(this.dataFile, JSON.stringify(this.data, null, 2));
    } catch (err) {
      console.error('[store] persist failed:', err.message);
    }
  }

  // ── lookups ──────────────────────────────────────────────────────────────
  bot(id) {
    return this.data.bots.find((b) => b.id === id);
  }
  conversation(id) {
    return this.data.conversations.find((c) => c.id === id);
  }
  messagesFor(conversationId) {
    return this.data.messages.filter((m) => m.conversationId === conversationId);
  }
  message(id) {
    return this.data.messages.find((m) => m.id === id);
  }
  routine(id) {
    return this.data.routines.find((r) => r.id === id);
  }

  appendMessage(message) {
    this.data.messages.push(message);
    const conv = this.conversation(message.conversationId);
    if (conv) {
      conv.updatedAt = now();
      if (message.role !== 'system') {
        const preview = (message.text || message.card?.summary || message.attachments?.[0]?.name || '').trim();
        if (preview) conv.lastPreview = preview.slice(0, 140);
      }
    }
    this.save();
    return message;
  }

  /** Wipe workspace data but keep auth tables (used by deleteAccount). */
  resetWorkspace() {
    const fresh = seedState();
    this.data.bots = fresh.bots;
    this.data.conversations = [];
    this.data.messages = [];
    this.data.routines = [];
    this.data.library = [];
    this.data.devices = fresh.devices;
    this.data.appPermissions = fresh.appPermissions;
    this.data.rules = [];
    this.data.settings = fresh.settings;
    this.data.usage = fresh.usage;
    this.data.feedback = [];
    this.save();
  }
}
