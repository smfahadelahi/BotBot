/**
 * All REST endpoints + the SSE reply stream, exactly matching the client's
 * `src/api/http.ts` contract. See README.md → "Endpoint contract".
 */

import { Router } from 'express';
import Busboy from 'busboy';

import { uid, now } from './store.js';
import {
  createChallenge,
  verifyChallenge,
  issueSession,
  requireAuth,
} from './auth.js';
import { buildScript, cardResolutionEvents, isDefaultScript } from './engine.js';
import { complete, transcribe } from './llm.js';

const sleep = (ms) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/**
 * Replays engine events into the store — and, when `emit` is provided,
 * streams them as SSE frames at the same time. Mirrors the app's
 * `createDispatchSink` semantics exactly (one streaming "main" message that
 * accumulates `say` text, plus separate meta/card/files/… messages).
 */
async function runEvents(events, { store, conversationId, speed = 1, emit, signal }) {
  const mainId = uid('msg');
  const main = store.appendMessage({
    id: mainId,
    conversationId,
    role: 'bot',
    text: '',
    createdAt: now(),
    status: 'sending',
  });
  let acc = '';
  let preview = '';

  const stopped = () => Boolean(signal?.aborted);

  for (const ev of events) {
    if (stopped()) break;
    switch (ev.kind) {
      case 'wait':
        await sleep(ev.ms * speed);
        break;
      case 'meta': {
        await sleep((ev.delayMs ?? 420) * speed);
        if (stopped()) break;
        store.appendMessage({ id: uid('msg'), conversationId, role: 'system', text: ev.text, createdAt: now() });
        emit?.('meta', ev.text);
        break;
      }
      case 'say': {
        const chunks = ev.text.split(/(\s+)/);
        for (const chunk of chunks) {
          if (stopped()) break;
          await sleep(chunk.trim() ? 22 * speed : 0);
          acc += chunk;
          main.text = acc;
          if (chunk.trim()) preview = acc.trim();
          store.save();
          emit?.('delta', chunk);
        }
        break;
      }
      case 'card':
        store.appendMessage({ id: uid('msg'), conversationId, role: 'bot', text: '', card: ev.card, createdAt: now() });
        preview = cardPreviewText(ev.card);
        emit?.('card', JSON.stringify(ev.card));
        break;
      case 'files':
        store.appendMessage({
          id: uid('msg'),
          conversationId,
          role: 'bot',
          text: ev.text ?? '',
          attachments: ev.attachments,
          createdAt: now(),
        });
        preview = (ev.text || ev.attachments?.[0]?.name || 'Sent files').slice(0, 140);
        emit?.('files', JSON.stringify({ text: ev.text, attachments: ev.attachments }));
        break;
      case 'usage-delta':
        if (ev.by > 0) {
          const percent = Math.min(100, store.data.usage.percent + ev.by);
          store.data.usage = { ...store.data.usage, percent, limitReached: percent >= 100 };
          store.save();
          emit?.('usage', String(ev.by));
        }
        break;
      case 'routine-created':
        store.data.routines.push(ev.routine);
        store.save();
        store.appendMessage({
          id: uid('msg'),
          conversationId,
          role: 'bot',
          text: '',
          card: { kind: 'routine', routineId: ev.routine.id, summary: `${ev.routine.name} · ${ev.routine.schedule}` },
          createdAt: now(),
        });
        preview = `Routine created · ${ev.routine.schedule}`;
        emit?.('routine', JSON.stringify(ev.routine));
        break;
      case 'computer':
        store.appendMessage({
          id: uid('msg'),
          conversationId,
          role: 'bot',
          text: '',
          card: { kind: 'computer', status: ev.status, summary: ev.summary },
          createdAt: now(),
        });
        preview = ev.summary;
        emit?.('computer', JSON.stringify({ status: ev.status, summary: ev.summary }));
        break;
      default:
        break;
    }
  }

  main.status = 'sent';
  main.text = acc;
  store.save();

  const conv = store.conversation(conversationId);
  if (conv) {
    conv.updatedAt = now();
    const p = (preview || acc.trim() || conv.lastPreview || '').slice(0, 140);
    if (p) conv.lastPreview = p;
    store.save();
  }
}

function cardPreviewText(card) {
  switch (card.kind) {
    case 'approval':
      return card.state === 'pending' ? 'Waiting for your approval' : 'Approval resolved';
    case 'draft':
      return card.state === 'pending' ? 'Draft ready for review' : card.state === 'sent' ? 'Draft sent' : 'Draft discarded';
    case 'permission':
      return card.state === 'pending' ? `Needs ${card.app} permission` : `${card.app} permission ${card.state}`;
    case 'usage':
      return 'Usage update';
    case 'routine':
      return 'Routine created';
    case 'computer':
      return card.summary;
    case 'file':
      return card.summary;
    default:
      return 'Update';
  }
}

export function createRoutes(store, config) {
  const router = Router();

  // ── CORS (the web app calls this server directly) ────────────────────────
  router.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') return res.status(204).end();
    next();
  });

  router.get('/health', (_req, res) => res.json({ ok: true, provider: config.llm.provider }));

  // ── auth (unauthenticated) ───────────────────────────────────────────────
  router.post('/auth/challenge', (req, res) => {
    const { email } = req.body ?? {};
    res.json(createChallenge(store, config, email ?? ''));
  });

  router.post('/auth/verify', (req, res) => {
    const { challengeId, code } = req.body ?? {};
    res.json(verifyChallenge(store, config, challengeId ?? '', code ?? ''));
  });

  // Browser sign-in: issue a session now, bounce back to the app scheme.
  router.get('/auth/browser', (req, res) => {
    const email = String(req.query.email ?? '');
    const { challengeId } = createChallenge(store, config, email);
    const token = issueSession(store, store.data.challenges[challengeId].email);
    store.data.challenges[challengeId].token = token;
    store.save();
    const target = `${config.authRedirectScheme}?token=${encodeURIComponent(token)}&challengeId=${encodeURIComponent(challengeId)}`;
    res.redirect(302, target);
  });

  router.delete('/auth/session', (req, res) => {
    const header = req.headers.authorization || '';
    const bearer = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (bearer && store.data.sessions[bearer]) {
      delete store.data.sessions[bearer];
      store.save();
    }
    res.status(204).end();
  });

  // Everything below requires auth (open when no API_KEY is configured).
  router.use(requireAuth(store, config));

  router.get('/me', (req, res) => res.json(req.user));

  // ── bots ─────────────────────────────────────────────────────────────────
  router.get('/bots', (_req, res) => res.json(store.data.bots));

  router.post('/bots', (req, res) => {
    const { name, title, avatar } = req.body ?? {};
    if (!name || !String(name).trim()) throw httpError(400, 'Bot name is required');
    const bot = {
      id: uid('bot'),
      name: String(name).trim(),
      title: (title ?? '').trim() || 'New teammate',
      description: `${String(name).trim()} is ready for work. Give it a job with a clear finish line to get started.`,
      avatar: avatar ?? { shape: 'circle', color: 'blue', face: true },
      primary: false,
      notifications: true,
      skills: ['General'],
      createdAt: now(),
      hidden: false,
      pinned: false,
    };
    store.data.bots.push(bot);
    store.save();
    res.status(201).json(bot);
  });

  router.patch('/bots/:id', (req, res) => {
    const bot = store.bot(req.params.id);
    if (!bot) throw httpError(404, 'Bot not found');
    Object.assign(bot, req.body ?? {});
    store.save();
    res.json(bot);
  });

  router.delete('/bots/:id', (req, res) => {
    const bot = store.bot(req.params.id);
    if (!bot) throw httpError(404, 'Bot not found');
    store.data.bots = store.data.bots.filter((b) => b.id !== bot.id);
    const convIds = store.data.conversations.filter((c) => c.botIds.includes(bot.id)).map((c) => c.id);
    store.data.conversations = store.data.conversations.filter((c) => !c.botIds.includes(bot.id));
    store.data.messages = store.data.messages.filter((m) => !convIds.includes(m.conversationId));
    store.data.routines = store.data.routines.filter((r) => r.botId !== bot.id);
    store.save();
    res.status(204).end();
  });

  // ── conversations & messages ─────────────────────────────────────────────
  router.get('/conversations', (_req, res) => res.json(store.data.conversations));

  router.post('/conversations', (req, res) => {
    const { botIds, title, type } = req.body ?? {};
    if (!Array.isArray(botIds) || botIds.length === 0) throw httpError(400, 'botIds is required');
    if (type === 'dm') {
      const existing = store.data.conversations.find(
        (c) => c.type === 'dm' && c.botIds.length === 1 && c.botIds[0] === botIds[0],
      );
      if (existing) return res.json(existing);
    }
    const conversation = {
      id: uid('conv'),
      type: type === 'group' ? 'group' : 'dm',
      botIds,
      title,
      unread: 0,
      pinned: false,
      hidden: false,
      updatedAt: now(),
    };
    store.data.conversations.push(conversation);
    store.save();
    res.status(201).json(conversation);
  });

  router.get('/conversations/:id/messages', (req, res) => {
    if (!store.conversation(req.params.id)) throw httpError(404, 'Conversation not found');
    const messages = store.messagesFor(req.params.id).slice().sort((a, b) => a.createdAt - b.createdAt);
    res.json(messages);
  });

  router.post('/conversations/:id/messages', (req, res) => {
    const conv = store.conversation(req.params.id);
    if (!conv) throw httpError(404, 'Conversation not found');
    const text = String(req.body?.text ?? '').trim();
    if (!text) throw httpError(400, 'text is required');
    const message = store.appendMessage({
      id: uid('msg'),
      conversationId: conv.id,
      role: 'user',
      text,
      createdAt: now(),
      status: 'sent',
    });
    res.status(201).json(message);
  });

  router.put('/conversations/:id/draft', (req, res) => {
    const conv = store.conversation(req.params.id);
    if (!conv) throw httpError(404, 'Conversation not found');
    const draft = req.body?.draft;
    if (draft === undefined || draft === null || draft === '') delete conv.draft;
    else conv.draft = String(draft);
    store.save();
    res.status(204).end();
  });

  router.patch('/conversations/:id', (req, res) => {
    const conv = store.conversation(req.params.id);
    if (!conv) throw httpError(404, 'Conversation not found');
    const { pinned, hidden } = req.body ?? {};
    if (typeof pinned === 'boolean') conv.pinned = pinned;
    if (typeof hidden === 'boolean') conv.hidden = hidden;
    store.save();
    res.json(conv);
  });

  router.post('/conversations/:id/read', (req, res) => {
    const conv = store.conversation(req.params.id);
    if (!conv) throw httpError(404, 'Conversation not found');
    conv.unread = 0;
    store.save();
    res.status(204).end();
  });

  // Client-driven retry: the app re-streams via the reply endpoint itself.
  router.post('/messages/:id/retry', (req, res) => {
    const msg = store.message(req.params.id);
    if (!msg) throw httpError(404, 'Message not found');
    res.status(204).end();
  });

  // ── SSE reply stream ─────────────────────────────────────────────────────
  router.post('/conversations/:id/messages/:msgId/reply', async (req, res) => {
    const conv = store.conversation(req.params.id);
    const userMsg = store.message(req.params.msgId);
    if (!conv || !userMsg || userMsg.conversationId !== conv.id || userMsg.role !== 'user') {
      throw httpError(404, 'Conversation not found');
    }
    const bot = store.bot(conv.botIds[0]) ?? store.data.bots[0];
    if (!bot) throw httpError(400, 'No Bot in this conversation');

    const events = buildScript({
      bot,
      conversation: conv,
      text: userMsg.text,
      history: store.messagesFor(conv.id),
      usage: store.data.usage,
    });

    // Real LLM brains replace the generic default branch when configured.
    if (config.llm.provider !== 'mock' && config.llm.apiKey && isDefaultScript(events)) {
      try {
        const answer = await complete(config.llm, {
          system: `You are ${bot.name}, a capable agent teammate. ${bot.description} Be concise and concrete.`,
          prompt: userMsg.text,
        });
        if (answer) events[1] = { kind: 'say', text: answer };
      } catch (err) {
        console.warn('[llm] falling back to scripted reply:', err.message);
      }
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const emit = (type, data) => {
      if (!res.writableEnded) res.write(`event: ${type}\ndata: ${data}\n\n`);
    };
    const controller = new AbortController();
    // Abort only if the client disconnects BEFORE we finish writing —
    // `res` closes after a normal end too, hence the writableEnded guard.
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    try {
      await runEvents(events, {
        store,
        conversationId: conv.id,
        speed: config.replySpeed,
        emit,
        signal: controller.signal,
      });
      emit('done', '{}');
    } catch (err) {
      emit('error', err.message || 'Reply failed');
    } finally {
      if (!res.writableEnded) res.end();
    }
  });

  // ── card resolution ──────────────────────────────────────────────────────
  router.post('/conversations/:id/messages/:msgId/cards', async (req, res) => {
    const conv = store.conversation(req.params.id);
    const msg = store.message(req.params.msgId);
    if (!conv || !msg || msg.conversationId !== conv.id || !msg.card) throw httpError(404, 'Card not found');

    const card = msg.card;
    const action = String(req.body?.action ?? '');
    let events = [];

    if (card.kind === 'approval') {
      if (card.state !== 'pending') return res.status(204).end();
      card.state = action === 'allow' ? 'approved' : 'denied';
      events = cardResolutionEvents(card, action === 'allow' ? 'allow' : 'deny');
    } else if (card.kind === 'permission') {
      if (card.state !== 'pending') return res.status(204).end();
      card.state = action === 'allow' ? 'granted' : 'denied';
      events = cardResolutionEvents(card, action === 'allow' ? 'allow' : 'deny');
      if (action === 'allow') {
        const perm = store.data.appPermissions.find((p) => p.name === card.app);
        if (perm) perm.state = 'allowed';
      }
    } else if (card.kind === 'draft') {
      if (card.state !== 'pending') return res.status(204).end();
      card.state = action === 'send' ? 'sent' : 'discarded';
      events = cardResolutionEvents(card, action === 'send' ? 'send' : 'discard');
    } else if (card.kind === 'usage') {
      if (action === 'reset') {
        if (store.data.usage.resets.length === 0) throw httpError(400, 'No resets available');
        store.data.usage = {
          percent: 0,
          limitReached: false,
          resets: store.data.usage.resets.slice(1),
        };
        events = cardResolutionEvents(card, 'reset');
      }
    } else {
      return res.status(204).end();
    }

    store.save();
    await runEvents(events, { store, conversationId: conv.id, speed: config.replySpeed });
    res.status(204).end();
  });

  // ── routines ─────────────────────────────────────────────────────────────
  router.get('/routines', (_req, res) => res.json(store.data.routines));

  router.post('/routines', (req, res) => {
    const { botId, name, schedule, instruction } = req.body ?? {};
    if (!name) throw httpError(400, 'name is required');
    const routine = {
      id: uid('rtn'),
      botId: botId ?? store.data.bots[0]?.id ?? 'bot_chief',
      name: String(name),
      schedule: String(schedule ?? 'Every day at 9:00 AM'),
      nextRun: now() + 24 * 3600_000,
      instruction: String(instruction ?? ''),
      active: true,
      runs: [],
    };
    store.data.routines.push(routine);
    store.save();
    res.status(201).json(routine);
  });

  router.patch('/routines/:id', (req, res) => {
    const routine = store.routine(req.params.id);
    if (!routine) throw httpError(404, 'Routine not found');
    const { active, name, schedule, instruction } = req.body ?? {};
    if (typeof active === 'boolean') routine.active = active;
    if (name !== undefined) routine.name = String(name);
    if (schedule !== undefined) routine.schedule = String(schedule);
    if (instruction !== undefined) routine.instruction = String(instruction);
    store.save();
    res.json(routine);
  });

  router.delete('/routines/:id', (req, res) => {
    const routine = store.routine(req.params.id);
    if (!routine) throw httpError(404, 'Routine not found');
    store.data.routines = store.data.routines.filter((r) => r.id !== routine.id);
    store.save();
    res.status(204).end();
  });

  // ── library ──────────────────────────────────────────────────────────────
  router.get('/bots/:id/library', (req, res) => {
    if (!store.bot(req.params.id)) throw httpError(404, 'Bot not found');
    res.json(store.data.library.filter((i) => i.botId === req.params.id));
  });

  // ── settings & usage ─────────────────────────────────────────────────────
  router.get('/settings', (_req, res) => res.json(store.data.settings));

  router.patch('/settings', (req, res) => {
    store.data.settings = { ...store.data.settings, ...(req.body ?? {}) };
    store.save();
    res.status(204).end();
  });

  router.put('/settings/auto-review', (req, res) => {
    store.data.settings.autoReview = Boolean(req.body?.enabled);
    store.save();
    res.status(204).end();
  });

  router.get('/usage', (_req, res) => res.json(store.data.usage));

  router.post('/usage/reset', (req, res) => {
    if (store.data.usage.resets.length === 0) throw httpError(400, 'No usage limit resets available');
    store.data.usage = { percent: 0, limitReached: false, resets: store.data.usage.resets.slice(1) };
    store.save();
    res.json(store.data.usage);
  });

  // ── devices ──────────────────────────────────────────────────────────────
  router.get('/devices', (_req, res) => res.json(store.data.devices));

  router.patch('/devices/:id', (req, res) => {
    const device = store.data.devices.find((d) => d.id === req.params.id);
    if (!device) throw httpError(404, 'Device not found');
    if (req.body?.name !== undefined) device.name = String(req.body.name);
    store.save();
    res.status(204).end();
  });

  router.put('/devices/:id/execution', (req, res) => {
    const device = store.data.devices.find((d) => d.id === req.params.id);
    if (!device) throw httpError(404, 'Device not found');
    const execution = req.body?.execution;
    if (!['ask', 'always', 'never'].includes(execution)) throw httpError(400, 'execution must be ask|always|never');
    device.execution = execution;
    store.save();
    res.status(204).end();
  });

  router.delete('/devices/:id', (req, res) => {
    const device = store.data.devices.find((d) => d.id === req.params.id);
    if (!device) throw httpError(404, 'Device not found');
    if (device.kind !== 'computer') throw httpError(400, "Phones can't be removed");
    store.data.devices = store.data.devices.filter((d) => d.id !== device.id);
    store.save();
    res.status(204).end();
  });

  // ── phone permissions ────────────────────────────────────────────────────
  router.get('/phone-permissions', (_req, res) => res.json(store.data.appPermissions));

  router.put('/phone-permissions/:id', (req, res) => {
    const perm = store.data.appPermissions.find((p) => p.id === req.params.id);
    if (!perm) throw httpError(404, 'Permission not found');
    const state = req.body?.state;
    if (!['allowed', 'denied', 'unset'].includes(state)) throw httpError(400, 'Invalid state');
    perm.state = state;
    store.save();
    res.status(204).end();
  });

  // ── auto-review rules ────────────────────────────────────────────────────
  router.get('/rules', (_req, res) => res.json(store.data.rules));

  router.post('/rules', (req, res) => {
    const { text, mode } = req.body ?? {};
    if (!text || !['allow', 'ask'].includes(mode)) throw httpError(400, 'text and mode (allow|ask) are required');
    if (store.data.rules.filter((r) => r.mode === mode).length >= 20) throw httpError(400, 'Rule limit reached');
    const rule = { id: uid('rule'), text: String(text).slice(0, 1000), mode };
    store.data.rules.push(rule);
    store.save();
    res.status(201).json(rule);
  });

  router.delete('/rules/:id', (req, res) => {
    const rule = store.data.rules.find((r) => r.id === req.params.id);
    if (!rule) throw httpError(404, 'Rule not found');
    store.data.rules = store.data.rules.filter((r) => r.id !== rule.id);
    store.save();
    res.status(204).end();
  });

  // ── billing & account ────────────────────────────────────────────────────
  router.post('/billing/purchase', (req, res) => {
    const plan = req.body?.plan;
    if (!['free', 'premium', 'super', 'ultra'].includes(plan)) throw httpError(400, 'Unknown plan');
    // No payment processor is bundled — the plan is applied immediately.
    // Wire Stripe (or similar) here for real charges.
    const email = Object.keys(store.data.users)[0];
    if (email) {
      store.data.users[email].plan = plan;
      store.save();
      return res.json(store.data.users[email]);
    }
    res.json(req.user);
  });

  router.post('/account/link', (req, res) => {
    const email = Object.keys(store.data.users)[0];
    if (email) {
      store.data.users[email].linkedProvider = true;
      store.save();
      return res.json(store.data.users[email]);
    }
    res.json({ ...req.user, linkedProvider: true });
  });

  router.post('/feedback', (req, res) => {
    const text = String(req.body?.text ?? '').trim();
    if (!text) throw httpError(400, 'text is required');
    store.data.feedback.push({ id: uid('fb'), text, at: now() });
    store.save();
    console.log('[feedback]', text.slice(0, 200));
    res.status(204).end();
  });

  router.delete('/account', (req, res) => {
    store.data.sessions = {};
    store.data.users = {};
    store.data.challenges = {};
    store.resetWorkspace();
    res.status(204).end();
  });

  // ── speech-to-text ───────────────────────────────────────────────────────
  router.post('/stt', (req, res, next) => {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.includes('multipart/form-data')) {
      return res.status(400).json({ message: 'Expected multipart/form-data with an "audio" field' });
    }
    const busboy = Busboy({ headers: req.headers, limits: { fileSize: 25 * 1024 * 1024 } });
    const chunks = [];
    let filename = 'dictation.m4a';
    let mimetype = 'audio/m4a';
    let finished = false;

    busboy.on('file', (field, file, info) => {
      if (field !== 'audio') {
        file.resume();
        return;
      }
      filename = info.filename || filename;
      mimetype = info.mimeType || mimetype;
      file.on('data', (data) => chunks.push(data));
      file.on('limit', () => {
        finished = true;
        res.status(413).json({ message: 'Audio file is too large (25 MB max)' });
      });
    });
    busboy.on('close', async () => {
      if (finished) return;
      try {
        const buffer = Buffer.concat(chunks);
        const result = await transcribe(config.llm, { buffer, filename, mimetype });
        res.json(result);
      } catch (err) {
        res.status(err.status || 500).json({ message: err.message });
      }
    });
    busboy.on('error', (err) => next(err));
    req.pipe(busboy);
  });

  return router;
}
