import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { authenticate } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/error.js';
import { runKbAssistant, runSmartClarification } from '../services/aiEngines.js';
import { buildPipelineTrace, findMatchingKbArticles, findSimilarTickets, runRuleBasedTriage } from '../services/triage.js';

const router = Router();
router.use(authenticate);

const previewSchema = z.object({ subject: z.string().max(180).default(''), description: z.string().max(4000).default(''), requester_team: z.string().max(100).default(''), locale: z.enum(['en', 'hi']).default('en') });
const analyzeSchema = z.object({ messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().min(1).max(2000) })).min(1).max(20), requester_team: z.string().max(100).optional(), locale: z.enum(['en', 'hi']).default('en') });
const assistantSchema = z.object({ question: z.string().trim().min(2).max(1200), locale: z.enum(['en', 'hi']).default('en') });

router.post('/triage-preview', asyncHandler(async (req, res) => {
  const parsed = previewSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, 'Invalid input.', 'VALIDATION_ERROR');
  const { subject, description, requester_team, locale } = parsed.data;
  const combined = `${subject} ${description}`.trim();
  if (combined.length < 4) return res.json({ triage: null, pipeline: [], kb_suggestions: [], possible_duplicates: [] });

  const triage = runRuleBasedTriage({ subject, description, requesterTeam: requester_team || req.user.department, locale });
  const [kbAll] = await pool.query('SELECT id, article_code, title, title_hi, category, tags, summary, summary_hi FROM kb_articles');
  const [recentTickets] = await pool.query('SELECT id, ticket_code, subject, description, category, status, priority FROM tickets ORDER BY created_at DESC LIMIT 60');
  const kbSuggestions = findMatchingKbArticles(combined, kbAll, { category: triage.category, limit: 3 });
  const dupes = findSimilarTickets(combined, recentTickets, { category: triage.category, limit: 3 });
  const pipeline = buildPipelineTrace({
    safety: triage.safety, category: triage.category, priority: triage.priority,
    categoryReason: triage.category_reason, priorityReason: triage.priority_reason,
    matchedSignals: triage.matched_signals, matchStrength: triage.match_strength,
    duplicates: dupes, kbMatches: kbSuggestions, engine: triage.engine,
  });

  res.json({ triage: { ...triage, pipeline }, pipeline, kb_suggestions: kbSuggestions, possible_duplicates: dupes });
}));

router.post('/analyze', asyncHandler(async (req, res) => {
  const parsed = analyzeSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, 'Describe your issue to begin.', 'VALIDATION_ERROR');
  const { messages, requester_team, locale } = parsed.data;
  const [kbAll] = await pool.query('SELECT * FROM kb_articles');
  const [recentTickets] = await pool.query('SELECT id, ticket_code, subject, description, category, status, priority FROM tickets ORDER BY created_at DESC LIMIT 60');
  const result = await runSmartClarification({ messages, requesterTeam: requester_team || req.user.department, candidateTickets: recentTickets, kbArticles: kbAll, locale });

  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
  await pool.query(
    `INSERT INTO ai_interactions (user_id, ticket_id, feature, engine, model_used, latency_ms, language, input_excerpt, output_json, deflected)
     VALUES (?, NULL, 'smart_clarification', ?, ?, ?, ?, ?, ?, 0)`,
    [req.user.id, result.engine, result.model_used, result.latency_ms, result.language, lastUser.slice(0, 250), JSON.stringify({ completeness: result.completeness, category: result.draft.category, priority: result.draft.priority })]
  );
  res.json(result);
}));

router.post('/assistant', asyncHandler(async (req, res) => {
  const parsed = assistantSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, 'Enter a question.', 'VALIDATION_ERROR');
  const { question, locale } = parsed.data;
  const [[leave]] = await pool.query('SELECT * FROM leave_balances WHERE user_id = ? LIMIT 1', [req.user.id]);
  const [kbAll] = await pool.query('SELECT * FROM kb_articles');
  const result = await runKbAssistant({ question, leaveBalance: leave, kbArticles: kbAll, locale });
  const deflected = !result.suggest_ticket && (result.citations?.length > 0 || Boolean(result.structured_card));

  await pool.query(
    `INSERT INTO ai_interactions (user_id, ticket_id, feature, engine, model_used, latency_ms, language, input_excerpt, output_json, deflected)
     VALUES (?, NULL, 'kb_assistant', ?, ?, ?, ?, ?, ?, ?)`,
    [req.user.id, result.engine, result.model_used, result.latency_ms, locale, question.slice(0, 250), JSON.stringify({ citations: result.citations?.length || 0 }), deflected ? 1 : 0]
  );
  res.json(result);
}));

export default router;
