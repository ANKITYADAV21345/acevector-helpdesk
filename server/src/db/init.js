import fs from 'node:fs/promises';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function initDatabase({ fresh = false } = {}) {

  const bootstrap = await mysql.createConnection({
    host: env.mysql.host,
    port: env.mysql.port,
    user: env.mysql.user,
    password: env.mysql.password,

    ssl: env.isProd
      ? { minVersion: 'TLSv1.2' }
      : undefined,

    multipleStatements: true,
    timezone: 'Z',
    allowPublicKeyRetrieval: true,
  });

  try {
    const dbName = env.mysql.database.replace(/[^a-zA-Z0-9_]/g, '');
    if (fresh) {
      await bootstrap.query(`DROP DATABASE IF EXISTS \`${dbName}\``);
    }
    await bootstrap.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await bootstrap.query(`USE \`${dbName}\``);
    const sql = await fs.readFile(path.join(__dirname, 'schema.sql'), 'utf8');
    await bootstrap.query(sql);
    console.log(`[db:init] V2 schema ready on "${dbName}" (${env.mysql.host}:${env.mysql.port})`);
  } finally {
    await bootstrap.end();
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  initDatabase({ fresh: process.argv.includes('--fresh') })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[db:init] Failed:', err.message);
      process.exit(1);
    });
}
