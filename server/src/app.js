import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import { env, isGeminiConfigured } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { pool } from './db/pool.js';

import authRoutes from './routes/auth.js';
import teamRoutes from './routes/teams.js';
import ticketRoutes from './routes/tickets.js';
import intakeRoutes from './routes/intake.js';
import kbRoutes from './routes/kb.js';
import analyticsRoutes from './routes/analytics.js';
import notificationRoutes from './routes/notifications.js';
import adminRoutes from './routes/admin.js';
import searchRoutes from './routes/search.js';
import eventRoutes from './routes/events.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(__dirname, '../../client/dist');

export function createApp() {
  const app = express();

  app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' }
  }));

  app.use(cors({
    origin: env.clientOrigin.split(',').map((o) => o.trim()),
    credentials: true
  }));

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.use('/api/auth', rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false
  }));

  app.get('/api/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');

      res.json({
        status: 'ok',
        version: '2.0',
        database: 'connected',
        ai_mode: isGeminiConfigured() ? 'gemini' : 'fallback',
        model: env.geminiModel
      });
    } catch {
      res.status(503).json({
        status: 'degraded',
        version: '2.0',
        database: 'unreachable'
      });
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/teams', teamRoutes);
  app.use('/api/tickets', ticketRoutes);
  app.use('/api/intake', intakeRoutes);
  app.use('/api/kb', kbRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/search', searchRoutes);
  app.use('/api/events', eventRoutes);

  // Serve React production frontend
  app.use(express.static(clientDist));

  // Handle React frontend routes
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) {
      return next();
    }

    res.sendFile(path.join(clientDist, 'index.html'), (err) => {
      if (err) next(err);
    });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
