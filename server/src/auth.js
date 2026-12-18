/**
 * Auth: email challenge → 6-digit code → session token.
 *
 * Modes:
 *  - AUTH_MODE=open (default): any 6-digit code is accepted (local dev)
 *  - AUTH_MODE=code:          only AUTH_CODE is accepted (printed on request)
 *
 * Browser sign-in: GET /auth/browser issues a session immediately and
 * redirects to `botbot://auth?token=…&challengeId=…` (matches the app's
 * WebBrowser.openAuthSessionAsync flow).
 */

import { uid, now } from './store.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_RE = /^\d{6}$/;

export function maskEmail(email) {
  const [local, domain] = email.split('@');
  const head = local.slice(0, 1);
  return `${head}${'*'.repeat(Math.max(3, local.length - 1))}@${domain}`;
}

export function createChallenge(store, config, email) {
  const normalized = email.trim().toLowerCase();
  if (!EMAIL_RE.test(normalized)) {
    const err = new Error('Enter a valid email address');
    err.status = 400;
    throw err;
  }
  const challengeId = uid('chal');
  const code = config.authMode === 'code' ? config.authCode : String(Math.floor(100000 + Math.random() * 900000));
  store.data.challenges[challengeId] = { email: normalized, code, createdAt: now() };
  store.save();
  if (config.authMode === 'code') {
    console.log(`[auth] verification code for ${normalized}: ${code}`);
  }
  return { challengeId, maskedDest: maskEmail(normalized) };
}

function upsertUser(store, email) {
  const existing = store.data.users[email];
  if (existing) return existing;
  const local = email.split('@')[0];
  const user = {
    id: uid('user'),
    name: local.charAt(0).toUpperCase() + local.slice(1),
    email,
    plan: 'free',
    linkedProvider: false,
  };
  store.data.users[email] = user;
  store.save();
  return user;
}

export function issueSession(store, email) {
  const token = `tok_${uid('s').slice(2)}`;
  store.data.sessions[token] = email;
  store.save();
  return token;
}

export function verifyChallenge(store, config, challengeId, code) {
  const challenge = store.data.challenges[challengeId];
  if (!challenge) {
    const err = new Error('Sign in again to get a new code');
    err.status = 400;
    throw err;
  }
  // The browser flow re-verifies with the literal code 'browser' to fetch
  // the user for a token that was already issued in the redirect.
  if (code === 'browser') {
    if (!challenge.token) {
      const err = new Error('Sign in again to get a new code');
      err.status = 400;
      throw err;
    }
    return { token: challenge.token, user: upsertUser(store, challenge.email) };
  }
  if (!CODE_RE.test(code)) {
    const err = new Error('Enter the 6-digit code');
    err.status = 400;
    throw err;
  }
  if (config.authMode === 'code' && code !== challenge.code) {
    const err = new Error('That code is not correct');
    err.status = 400;
    throw err;
  }
  const token = issueSession(store, challenge.email);
  return { token, user: upsertUser(store, challenge.email) };
}

/** Express middleware: enforces auth when an API key is configured. */
export function requireAuth(store, config) {
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    const bearer = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!config.apiKey) {
      // Open mode: no key configured — any caller is the (single) user.
      req.user = currentOrFirstUser(store);
      return next();
    }
    if (bearer && (store.data.sessions[bearer] || bearer === config.apiKey)) {
      req.user = currentOrFirstUser(store);
      req.sessionToken = store.data.sessions[bearer] ? bearer : undefined;
      return next();
    }
    res.status(401).json({ message: 'Not signed in' });
  };
}

function currentOrFirstUser(store) {
  const emails = Object.keys(store.data.users);
  if (emails.length === 0) {
    // No user yet (pre-verify calls) — return a placeholder identity.
    return { id: 'user_pending', name: 'You', email: 'you@botbot.app', plan: 'free', linkedProvider: false };
  }
  return store.data.users[emails[0]];
}
