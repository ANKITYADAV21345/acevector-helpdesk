import { createApp } from './app.js';
import { env, isGeminiConfigured } from './config/env.js';
import { testDbConnection } from './db/pool.js';
import { ensureEnterpriseSchema } from './db/migrate.js';

const app = createApp();

async function start() {
  try {
    await testDbConnection();
    console.log(`[acevector] MySQL connected (${env.mysql.host}:${env.mysql.port}/${env.mysql.database})`);
    await ensureEnterpriseSchema();
    console.log('[acevector] Enterprise schema & permissions verified.');
  } catch (err) {
    console.warn(`[acevector] MySQL not reachable: ${err.message}`);
  }

  app.listen(env.port, () => {
    console.log(`[acevector] API listening on http://localhost:${env.port}`);
    console.log(`[acevector] AI Engine: ${isGeminiConfigured() ? env.geminiFallbackModels.join(' → ') + ' → deterministic fallback' : 'Deterministic Rule-Based Fallback'}`);
  });
}

start();
