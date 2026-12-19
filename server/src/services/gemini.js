import { GoogleGenAI } from '@google/genai';
import { env, isGeminiConfigured } from '../config/env.js';

let cachedClient = null;

function getClient() {
  if (!isGeminiConfigured()) return null;
  if (!cachedClient) cachedClient = new GoogleGenAI({ apiKey: env.geminiApiKey });
  return cachedClient;
}

/**
 * Calls Google Gemini across configured fallback chain, validates JSON with Zod,
 * and measures exact latency_ms. Never fabricates Gemini success.
 */
export async function generateValidatedJson({ systemInstruction, prompt, schema, temperature = 0.2 }) {
  const client = getClient();
  if (!client) {
    return { ok: false, reason: 'GEMINI_API_KEY not configured', model_used: null, latency_ms: 0 };
  }

  let lastReason = 'Unknown error';
  const started = Date.now();

  for (const model of env.geminiFallbackModels) {
    try {
      const response = await client.models.generateContent({
        model,
        contents: prompt,
        config: { systemInstruction, temperature, responseMimeType: 'application/json' },
      });

      const rawText = (response?.text || '').trim();
      if (!rawText) {
        lastReason = `Empty response from ${model}`;
        continue;
      }

      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();
      const parsed = JSON.parse(cleaned);
      const validated = schema.safeParse(parsed);
      if (!validated.success) {
        lastReason = `Schema mismatch from ${model}`;
        continue;
      }

      return { ok: true, data: validated.data, engine: 'gemini', model_used: model, latency_ms: Date.now() - started };
    } catch (err) {
      lastReason = err.message;
      console.warn(`[gemini:${model}] Fallback triggered:`, err.message?.slice(0, 180));
    }
  }

  return { ok: false, reason: lastReason, model_used: null, latency_ms: Date.now() - started };
}
