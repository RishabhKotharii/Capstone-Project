import { createHash } from 'node:crypto';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { LlmCache } from '../../models/LlmCache.js';
export class LlmError extends Error {
  constructor(message, code = 'LLM_UNAVAILABLE') {
    super(message);
    this.code = code;
  }
}
const cacheKey = (prompt, model) =>
  createHash('sha256').update(`${model}\n${prompt}`).digest('hex');
const extractJson = (text) => {
  const s = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  return JSON.parse(s);
};
async function gemini(system, prompt, temperature) {
  if (!env.GEMINI_API_KEY) throw new LlmError('Gemini key missing', 'PROVIDER_UNAVAILABLE');
  const { GoogleGenerativeAI } = await import('@google/generative-ai');
  const model = new GoogleGenerativeAI(env.GEMINI_API_KEY).getGenerativeModel({
    model: env.GEMINI_MODEL,
    systemInstruction: system,
    generationConfig: { responseMimeType: 'application/json', temperature },
  });
  return (await model.generateContent(prompt)).response.text();
}
async function groq(system, prompt, temperature) {
  if (!env.GROQ_API_KEY) throw new LlmError('Groq key missing', 'PROVIDER_UNAVAILABLE');
  const { default: Groq } = await import('groq-sdk');
  const c = new Groq({ apiKey: env.GROQ_API_KEY });
  return (
    await c.chat.completions.create({
      model: env.GROQ_MODEL,
      temperature,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
    })
  ).choices[0].message.content;
}
async function ollama(system, prompt, temperature) {
  const r = await fetch(`${env.OLLAMA_BASE_URL}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: env.OLLAMA_MODEL,
      stream: false,
      format: 'json',
      options: { temperature },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: prompt },
      ],
    }),
  });
  if (!r.ok) throw new LlmError(`Ollama returned ${r.status}`);
  return (await r.json()).message.content;
}
const providers = { gemini, groq, ollama };
export async function generateJSON({
  system,
  prompt,
  schema,
  temperature = 0.2,
  mockValue,
  providerOverrides = {},
}) {
  const primaryProvider = providerOverrides.primary || env.LLM_PROVIDER;
  const model =
    primaryProvider === 'mock'
      ? 'mock'
      : env[`${primaryProvider.toUpperCase()}_MODEL`] || primaryProvider;
  const key = cacheKey(`${system}\n${prompt}`, model);
  if (LlmCache?.db?.readyState === 1) {
    try {
      const hit = await LlmCache.findOne({ key }).lean();
      if (hit) {
        const parsed = schema.parse(hit.response);
        return parsed;
      }
    } catch {}
  }
  if (primaryProvider === 'mock' && !providerOverrides.primary) {
    const val = typeof mockValue === 'function' ? mockValue() : mockValue;
    if (val === undefined)
      throw new LlmError('mockValue is required in mock mode', 'MOCK_VALUE_REQUIRED');
    return schema.parse(val);
  }
  const order = [
    primaryProvider,
    ...['gemini', 'groq', 'ollama'].filter((p) => p !== primaryProvider),
  ];
  let last;
  const activeProviders = { ...providers, ...providerOverrides };
  for (const provider of order) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const raw = await activeProviders[provider](system, prompt, temperature);
        const parsed = schema.parse(extractJson(raw));
        if (LlmCache?.db?.readyState === 1) {
          try {
            await LlmCache.updateOne(
              { key },
              { $setOnInsert: { key, response: parsed } },
              { upsert: true },
            );
          } catch {}
        }
        return parsed;
      } catch (err) {
        last = err;
        if (err instanceof z.ZodError || err instanceof SyntaxError) {
          if (attempt === 0) continue;
        }
        break;
      }
    }
  }
  throw new LlmError(`All LLM providers failed: ${last?.message || 'unknown error'}`);
}
