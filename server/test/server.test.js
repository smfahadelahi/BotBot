/**
 * Integration tests for the reference backend — boots the real Express app
 * on an ephemeral port and exercises the same contract the mobile client
 * uses (auth → bots → conversations → SSE reply → cards → settings).
 */

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { loadConfig } from '../src/config.js';
import { createApp } from '../src/app.js';

let server;
let base;
let token;

async function api(path, { method = 'GET', body, headers = {} } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, json };
}

/** Reads an entire SSE reply stream into a flat string. */
async function readReply(conversationId, message) {
  const res = await fetch(`${base}/conversations/${conversationId}/messages/${message.id}/reply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/event-stream/);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let out = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    out += decoder.decode(value, { stream: true });
  }
  return out;
}

before(async () => {
  const config = loadConfig({
    DATA_FILE: '', // memory only
    REPLY_SPEED: '0', // instant scripted delays
    AUTH_MODE: 'open',
  });
  const created = createApp(config);
  await new Promise((resolve) => {
    server = created.app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;

  // Sign in
  const challenge = await api('/auth/challenge', { method: 'POST', body: { email: 'ada@example.com' } });
  assert.equal(challenge.status, 200);
  const verified = await api('/auth/verify', {
    method: 'POST',
    body: { challengeId: challenge.json.challengeId, code: '000000' },
  });
  assert.equal(verified.status, 200);
  token = verified.json.token;
  assert.ok(token);
});

after(() => {
  server?.close();
});

test('auth rejects bad input', async () => {
  const badEmail = await api('/auth/challenge', { method: 'POST', body: { email: 'nope' } });
  assert.equal(badEmail.status, 400);

  const challenge = await api('/auth/challenge', { method: 'POST', body: { email: 'x@y.z' } });
  const badCode = await api('/auth/verify', {
    method: 'POST',
    body: { challengeId: challenge.json.challengeId, code: '12' },
  });
  assert.equal(badCode.status, 400);
});

test('when API_KEY is set, requests without it get 401', async () => {
  const config = loadConfig({ DATA_FILE: '', API_KEY: 'sekrit', AUTH_MODE: 'open' });
  const { app } = createApp(config);
  const s = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  try {
    const url = `http://127.0.0.1:${s.address().port}`;
    const anon = await fetch(`${url}/bots`);
    assert.equal(anon.status, 401);
    const withKey = await fetch(`${url}/bots`, { headers: { Authorization: 'Bearer sekrit' } });
    assert.equal(withKey.status, 200);
  } finally {
    s.close();
  }
});

test('seeded bots and profile', async () => {
  const me = await api('/me');
  assert.equal(me.status, 200);
  assert.equal(me.json.email, 'ada@example.com');

  const bots = await api('/bots');
  assert.equal(bots.status, 200);
  assert.ok(bots.json.length >= 1);
  assert.equal(bots.json[0].name, 'Chief of Staff');
});

test('bot CRUD', async () => {
  const created = await api('/bots', {
    method: 'POST',
    body: { name: 'Researcher', title: 'Finds things', avatar: { shape: 'square', color: 'green', face: true } },
  });
  assert.equal(created.status, 201);
  const patched = await api(`/bots/${created.json.id}`, { method: 'PATCH', body: { pinned: true } });
  assert.equal(patched.json.pinned, true);
  const list = await api('/bots');
  assert.ok(list.json.some((b) => b.id === created.json.id));
  const deleted = await api(`/bots/${created.json.id}`, { method: 'DELETE' });
  assert.equal(deleted.status, 204);
});

test('conversation + SSE reply stream produces messages', async () => {
  const bots = await api('/bots');
  const conv = await api('/conversations', { method: 'POST', body: { botIds: [bots.json[0].id], type: 'dm' } });
  assert.equal(conv.status, 201);
  const conversationId = conv.json.id;

  const sent = await api(`/conversations/${conversationId}/messages`, { method: 'POST', body: { text: 'hello there' } });
  assert.equal(sent.status, 201);
  assert.equal(sent.json.role, 'user');

  const stream = await readReply(conversationId, sent.json);
  assert.match(stream, /event: done/);
  assert.match(stream, /event: delta\ndata: [^\n]+/);

  const messages = await api(`/conversations/${conversationId}/messages`);
  const botText = messages.json.filter((m) => m.role === 'bot').map((m) => m.text).join('');
  assert.ok(botText.length > 0, 'bot reply persisted');
});

test('approval card resolves with continuation messages', async () => {
  const bots = await api('/bots');
  const conv = await api('/conversations', { method: 'POST', body: { botIds: [bots.json[0].id], type: 'dm' } });
  const conversationId = conv.json.id;
  const sent = await api(`/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: { text: 'transfer $500 to the vendor account' },
  });

  const stream = await readReply(conversationId, sent.json);
  assert.match(stream, /event: card\ndata: \{.*"kind":"approval"/);

  const messages = await api(`/conversations/${conversationId}/messages`);
  assert.ok(messages.json.some((m) => m.role === 'system'), 'meta line persisted');
  const cardMsg = messages.json.find((m) => m.card?.kind === 'approval');
  assert.ok(cardMsg, 'approval card message stored');
  assert.equal(cardMsg.card.state, 'pending');

  const before = messages.json.length;
  const resolved = await api(`/conversations/${conversationId}/messages/${cardMsg.id}/cards`, {
    method: 'POST',
    body: { action: 'allow' },
  });
  assert.equal(resolved.status, 204);

  const after = await api(`/conversations/${conversationId}/messages`);
  assert.ok(after.json.length > before, 'continuation messages appended');
  const approvalMsg = after.json.find((m) => m.card?.kind === 'approval');
  assert.equal(approvalMsg.card.state, 'approved');
  assert.ok(after.json.some((m) => m.role === 'bot' && m.text.includes('Confirmed')));
});

test('routine creation via script + CRUD', async () => {
  const bots = await api('/bots');
  const conv = await api('/conversations', { method: 'POST', body: { botIds: [bots.json[0].id], type: 'dm' } });
  const sent = await api(`/conversations/${conv.json.id}/messages`, {
    method: 'POST',
    body: { text: 'every day at 9 am send me a summary' },
  });
  await readReply(conv.json.id, sent.json);

  const routines = await api('/routines');
  assert.ok(routines.json.length >= 1);
  const routine = routines.json[0];

  const patched = await api(`/routines/${routine.id}`, { method: 'PATCH', body: { active: false } });
  assert.equal(patched.json.active, false);
  const removed = await api(`/routines/${routine.id}`, { method: 'DELETE' });
  assert.equal(removed.status, 204);
});

test('settings, usage, rules and devices', async () => {
  const settings = await api('/settings');
  assert.equal(settings.status, 200);
  await api('/settings', { method: 'PATCH', body: { appearance: 'dark' } });
  const after = await api('/settings');
  assert.equal(after.json.appearance, 'dark');

  const usage = await api('/usage');
  assert.ok(typeof usage.json.percent === 'number');

  const rule = await api('/rules', { method: 'POST', body: { text: 'Ask before sending email', mode: 'ask' } });
  assert.equal(rule.status, 201);
  await api(`/rules/${rule.json.id}`, { method: 'DELETE' });

  const devices = await api('/devices');
  assert.ok(devices.json.some((d) => d.kind === 'computer'));
  const computer = devices.json.find((d) => d.kind === 'computer');
  await api(`/devices/${computer.id}/execution`, { method: 'PUT', body: { execution: 'always' } });
  const devAfter = await api('/devices');
  assert.equal(devAfter.json.find((d) => d.id === computer.id).execution, 'always');
});

test('draft + pin + read endpoints', async () => {
  const bots = await api('/bots');
  const conv = await api('/conversations', { method: 'POST', body: { botIds: [bots.json[0].id], type: 'dm' } });
  const id = conv.json.id;

  assert.equal((await api(`/conversations/${id}/draft`, { method: 'PUT', body: { draft: 'half-written' } })).status, 204);
  assert.equal((await api(`/conversations/${id}`, { method: 'PATCH', body: { pinned: true } })).json.pinned, true);
  assert.equal((await api(`/conversations/${id}/read`, { method: 'POST' })).status, 204);

  const list = await api('/conversations');
  const stored = list.json.find((c) => c.id === id);
  assert.equal(stored.draft, 'half-written');
  assert.equal(stored.pinned, true);
});

test('feedback + health', async () => {
  assert.equal((await api('/feedback', { method: 'POST', body: { text: 'great' } })).status, 204);
  const health = await api('/health');
  assert.equal(health.json.ok, true);
});

test('stt returns a clear error when transcription is not configured', async () => {
  const form = new FormData();
  form.append('audio', new Blob([Buffer.from('fake')], { type: 'audio/m4a' }), 'a.m4a');
  const res = await fetch(`${base}/stt`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
  assert.equal(res.status, 400);
  const json = await res.json();
  assert.match(json.message, /Transcription not configured/);
});
