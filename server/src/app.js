/**
 * Express app factory — separated from index.js so tests can boot it on
 * an ephemeral port without side effects.
 */

import express from 'express';

import { Store } from './store.js';
import { createRoutes } from './routes.js';

export function createApp(config) {
  const store = new Store(config.dataFile);
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.use(createRoutes(store, config));

  // JSON error handler (thrown HttpErrors + anything unexpected).
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const status = err.status || 500;
    if (status >= 500) console.error('[error]', err);
    res.status(status).json({ message: err.message || 'Server error' });
  });

  return { app, store };
}
