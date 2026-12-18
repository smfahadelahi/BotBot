/** Entry point: `npm start` (or `npm run dev` for watch mode). */

import { loadConfig } from './config.js';
import { createApp } from './app.js';

const config = loadConfig();
const { app, store } = createApp(config);

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(`▸ BotBot server listening on http://localhost:${config.port}`);
  console.log(`  data file : ${config.dataFile || '(memory only)'}`);
  console.log(`  auth mode : ${config.authMode}${config.authMode === 'code' ? ` (code ${config.authCode})` : ' (any 6-digit code)'}`);
  console.log(`  llm       : ${config.llm.provider}${config.llm.apiKey ? ` (${config.llm.model || 'default model'})` : ' — scripted replies'}`);
  if (!config.apiKey) console.log('  api key   : not set — server is open (set API_KEY to lock it down)');
});

function shutdown() {
  console.log('\n▸ shutting down…');
  store.flush();
  server.close(() => process.exit(0));
  // Force-exit if connections hang.
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
