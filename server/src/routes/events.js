import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { registerSseClient } from '../services/events.js';

const router = Router();

// Authenticated Server-Sent Events stream for instant real-time cross-portal updates.
router.get('/', authenticate, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ userId: req.user.id, role: req.user.role })}\n\n`);

  const unregister = registerSseClient({
    userId: req.user.id,
    role: req.user.role,
    teamId: req.user.team_id,
    res,
  });

  const keepAlive = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      clearInterval(keepAlive);
      unregister();
    }
  }, 20000);

  req.on('close', () => {
    clearInterval(keepAlive);
    unregister();
  });
});

export default router;
