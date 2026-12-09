/**
 * Startet den Server:  npm run server
 */
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { serve } from '@hono/node-server';
import { createApp } from './app';
import { loadConfig } from './config';
import { openStore } from './store';

const config = loadConfig();
mkdirSync(dirname(config.db), { recursive: true });
const store = openStore(config.db);
const app = createApp({ store, ai: config.ai, dailyAiCalls: config.dailyAiCalls, webRoot: config.web });

serve({ fetch: app.fetch, port: config.port, hostname: '0.0.0.0' }, () => {
  const users = store.users();
  console.log(`Polly-Server läuft auf Port ${config.port} (${config.publicUrl})`);
  console.log(`Konten: ${users.length ? users.map((u) => u.name).join(', ') : 'noch keine – anlegen mit: npm run server:user -- add Alex'}`);
  console.log(`Sprachmodell: ${config.ai ? config.ai.name : 'keins (Betrieb ohne KI)'}`);
});

const stop = () => {
  store.close();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
