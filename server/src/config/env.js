import dotenv from 'dotenv';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

const rawSecret = (process.env.JWT_SECRET || '').trim();
if (isProd && (!rawSecret || rawSecret.startsWith('replace-with-'))) {
  throw new Error('FATAL: JWT_SECRET must be set to a strong random value in production.');
}

const jwtSecret = rawSecret && !rawSecret.startsWith('replace-with-')
  ? rawSecret
  : crypto.randomBytes(48).toString('hex');

const primaryModel = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();

export const env = {
  nodeEnv,
  isProd,
  port: Number(process.env.PORT || 5000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  mysql: {
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD ?? '',
    database: process.env.MYSQL_DATABASE || 'nexora_helpdesk',
  },
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: primaryModel,
  geminiFallbackModels: [primaryModel, 'gemini-2.0-flash'].filter((v, i, a) => Boolean(v) && a.indexOf(v) === i),
  enableDemoAccounts: (process.env.ENABLE_DEMO_ACCOUNTS || 'true').toLowerCase() !== 'false',
  uploadMaxMb: Number(process.env.UPLOAD_MAX_MB || 8),
  uploadsDir: path.resolve(__dirname, '../../uploads'),
};

export const isGeminiConfigured = () => Boolean(env.geminiApiKey);
