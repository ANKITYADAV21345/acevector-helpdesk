import mysql from 'mysql2/promise';
import { env } from '../config/env.js';

export const pool = mysql.createPool({
  host: env.mysql.host,
  port: env.mysql.port,
  user: env.mysql.user,
  password: env.mysql.password,
  database: env.mysql.database,

  ssl: env.isProd
    ? { minVersion: 'TLSv1.2' }
    : undefined,

  waitForConnections: true,
  connectionLimit: 12,
  queueLimit: 0,
  timezone: 'Z',
  multipleStatements: false,
  allowPublicKeyRetrieval: true,
});

export async function testDbConnection() {
  const conn = await pool.getConnection();
  try {
    await conn.ping();
    return true;
  } finally {
    conn.release();
  }
}

export async function nextTicketCode(conn = pool) {
  const [rows] = await conn.query(
    "SELECT COALESCE(MAX(CAST(SUBSTRING(ticket_code, 5) AS UNSIGNED)), 1000) AS maxNum FROM tickets WHERE ticket_code LIKE 'NXR-%'"
  );
  return `NXR-${Number(rows[0]?.maxNum || 1000) + 1}`;
}
