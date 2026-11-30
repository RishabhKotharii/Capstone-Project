import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { LlmCache } from '../../models/LlmCache.js';

// Single AI gateway: every AI feature goes through OpenRouter with the configured model.
// Callers either get schema-valid AI output or a typed LlmError; nothing is silently mocked.

class LlmError extends Error {
  constructor(message, code = 'AI_UNAVAILABLE', { status, cause } = {}) {
    super(message);
    this.code = code;
    if (status) this.upstreamStatus = status;
    if (cause) this.cause = cause;
  }
}

const USER_MESSAGES = {
  AI_NOT_CONFIGURED: 'AI is not configured on this server, so a basic rule-based result is shown.',
  AI_RATE_LIMITED:
    'The free AI quota is busy or used up right now, so a basic rule-based result is shown. Try again in a few minutes.',
  AI_CREDITS_REQUIRED:
    'The AI provider rejected the request for account credit reasons, so a basic rule-based result is shown.',
  AI_AUTH_FAILED:
    'The server’s AI key was rejected, so a basic rule-based result is shown. Ask the administrator to check OPENROUTER_API_KEY.',
  AI_TIMEOUT: 'The AI model took too long to respond, so a basic rule-based result is shown.',
  AI_INVALID_OUTPUT:
    'The AI response could not be validated, so a basic rule-based result is shown. Try again.',
  AI_UNAVAILABLE: 'The AI service is unavailable right now, so a basic rule-based result is shown.',
};

// Tests inject a transport and model; real requests use fetch with the env configuration.
// This keeps the test suite offline even when a developer's .env contains a real key.
let transport = null;
let testModel = null;
export function setTransportForTests(fn, { model = 'test/model' } = {}) {
  transport = fn;
  testModel = fn ? model : null;
}
const currentModel = () => (transport ? testModel : env.OPENROUTER_MODEL);

function isAiConfigured() {
  if (transport) return true;
  if (env.NODE_ENV === 'test') return false;
  return Boolean(env.OPENROUTER_API_KEY && env.OPENROUTER_MODEL);
}

export function aiStatus() {
  return {
    configured: isAiConfigured(),
    model: isAiConfigured() ? currentModel() : null,
    provider: 'openrouter',
  };
}

// Minimal zod (v3) -> JSON Schema conversion for the shapes used by this app.
export function toJsonSchema(schema) {
  const def = schema?._def;
  if (!def) return {};
  const described = (out) =>
    schema.description ? { ...out, description: schema.description } : out;
  const checks = (name) => (def.checks || []).find((c) => c.kind === name);
  switch (def.typeName) {
    case 'ZodObject': {
      const shape = schema.shape;
      return described({
        type: 'object',
        properties: Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, toJsonSchema(v)])),
        required: Object.keys(shape),
        additionalProperties: false,
      });
    }
    case 'ZodArray': {
      const out = { type: 'array', items: toJsonSchema(def.type) };
      if (def.minLength) out.minItems = def.minLength.value;
      if (def.maxLength) out.maxItems = def.maxLength.value;
      if (def.exactLength) out.minItems = out.maxItems = def.exactLength.value;
      return described(out);
    }
    case 'ZodString': {
      const out = { type: 'string' };
      if (checks('min')) out.minLength = checks('min').value;
      if (checks('max')) out.maxLength = checks('max').value;
      return described(out);
    }
    case 'ZodNumber': {
      const out = { type: checks('int') ? 'integer' : 'number' };
      if (checks('min')) out.minimum = checks('min').value;
      if (checks('max')) out.maximum = checks('max').value;
      return described(out);
    }
    case 'ZodBoolean':
      return described({ type: 'boolean' });
    case 'ZodEnum':
      return described({ type: 'string', enum: def.values });
    case 'ZodLiteral':
      return described({ const: def.value });
    case 'ZodDefault':
    case 'ZodOptional':
    case 'ZodNullable': {
      const inner = toJsonSchema(def.innerType);
      return schema.description ? { ...inner, description: schema.description } : inner;
    }
    case 'ZodEffects':
      return toJsonSchema(def.schema);
    default:
      return described({});
  }
}

export function extractJson(text) {
  const s = String(text || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  try {
    return JSON.parse(s);
  } catch (error) {
    // Some models wrap JSON in prose; fall back to the outermost object.
    const start = s.indexOf('{');
    const end = s.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(s.slice(start, end + 1));
    throw error;
  }
}

async function fetchTransport(body) {
  const headers = {
    'content-type': 'application/json',
    authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
    'X-Title': env.OPENROUTER_APP_NAME,
  };
  if (env.OPENROUTER_APP_URL) headers['HTTP-Referer'] = env.OPENROUTER_APP_URL;
  let response;
  try {
    response = await fetch(`${env.OPENROUTER_BASE_URL.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(env.OPENROUTER_TIMEOUT_MS),
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError')
      throw new LlmError('AI request timed out', 'AI_TIMEOUT', { cause: error });
    throw new LlmError(`AI request failed: ${error.message}`, 'AI_UNAVAILABLE', { cause: error });
  }
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    /* handled below */
  }
  return { status: response.status, payload };
}

function errorFor(status, payload) {
  const upstream = payload?.error?.message || `status ${status}`;
  const code = payload?.error?.code ?? status;
  if (code === 401 || code === 403 || status === 401 || status === 403)
    return new LlmError(`AI key rejected: ${upstream}`, 'AI_AUTH_FAILED', { status });
  if (code === 402 || status === 402)
    return new LlmError(`AI credits required: ${upstream}`, 'AI_CREDITS_REQUIRED', { status });
  if (code === 429 || status === 429)
    return new LlmError(`AI rate limited: ${upstream}`, 'AI_RATE_LIMITED', { status });
  if (code === 408 || status === 408)
    return new LlmError(`AI timed out: ${upstream}`, 'AI_TIMEOUT', { status });
  return new LlmError(`AI provider error: ${upstream}`, 'AI_UNAVAILABLE', { status });
}

async function complete({ messages, temperature, maxTokens, jsonSchema, schemaName }) {
  const body = {
    model: currentModel(),
    messages,
    temperature,
    max_tokens: maxTokens,
    response_format: {
      type: 'json_schema',
      json_schema: { name: schemaName, strict: false, schema: jsonSchema },
    },
    // Reasoning models: keep thinking short and out of the returned content.
    reasoning: { effort: 'low', exclude: true },
  };
  const { status, payload } = await (transport || fetchTransport)(body);
  if (status >= 400 || payload?.error) throw errorFor(status, payload);
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim())
    throw new LlmError('AI returned an empty response', 'AI_INVALID_OUTPUT');
  return content;
}

const isTransient = (e) =>
  e instanceof LlmError &&
  (e.code === 'AI_TIMEOUT' || (e.code === 'AI_UNAVAILABLE' && (e.upstreamStatus || 500) >= 500));

const issueSummary = (error) =>
  error instanceof z.ZodError
    ? error.issues
        .slice(0, 5)
        .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
        .join('; ')
    : 'the response was not valid JSON';

/**
 * Ask the configured OpenRouter model for JSON that matches `schema`.
 * @returns {Promise<{data: any, cached: boolean, model: string}>}
 * @throws {LlmError}
 */
export async function generateJSON({
  task = 'task',
  system,
  prompt,
  schema,
  temperature = 0.2,
  maxTokens = 4000,
  cache = true,
  refresh = false,
}) {
  if (!isAiConfigured())
    throw new LlmError(
      'OPENROUTER_API_KEY and OPENROUTER_MODEL must both be set',
      'AI_NOT_CONFIGURED',
    );
  const model = currentModel();
  const jsonSchema = toJsonSchema(schema);
  const key = createHash('sha256')
    .update(`${model}\n${task}\n${system}\n${prompt}\n${JSON.stringify(jsonSchema)}`)
    .digest('hex');
  const dbReady = LlmCache?.db?.readyState === 1;
  if (cache && !refresh && dbReady) {
    try {
      const hit = await LlmCache.findOne({ key }).lean();
      if (hit) return { data: schema.parse(hit.response), cached: true, model };
    } catch {
      /* stale or incompatible cache entry: regenerate */
    }
  }
  const messages = [
    {
      role: 'system',
      content: `${system}\n\nRespond with one JSON object only, no prose or markdown, matching this JSON Schema:\n${JSON.stringify(jsonSchema)}`,
    },
    { role: 'user', content: prompt },
  ];
  let lastError;
  let transientRetried = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    let raw;
    try {
      raw = await complete({
        messages,
        temperature,
        maxTokens,
        jsonSchema,
        schemaName: task.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'result',
      });
    } catch (error) {
      lastError = error;
      if (isTransient(error) && !transientRetried) {
        transientRetried = true;
        await sleep(1000);
        continue;
      }
      throw error;
    }
    try {
      const data = schema.parse(extractJson(raw));
      if (cache && dbReady) {
        LlmCache.updateOne(
          { key },
          { $set: { response: data, createdAt: new Date() }, $setOnInsert: { key } },
          { upsert: true },
        ).catch(() => {});
      }
      return { data, cached: false, model };
    } catch (error) {
      lastError = error;
      if (attempt >= 1) break;
      // One corrective round trip with the validation problem spelled out.
      messages.push(
        { role: 'assistant', content: raw.slice(0, 8000) },
        {
          role: 'user',
          content: `That JSON did not match the schema (${issueSummary(error)}). Return the corrected JSON object only.`,
        },
      );
    }
  }
  throw new LlmError(
    `AI output failed validation: ${issueSummary(lastError)}`,
    'AI_INVALID_OUTPUT',
    { cause: lastError },
  );
}

export function aiMeta(error) {
  if (!error) return { source: 'ai', model: currentModel() };
  const code = error instanceof LlmError ? error.code : 'AI_UNAVAILABLE';
  return { source: 'fallback', code, message: USER_MESSAGES[code] || USER_MESSAGES.AI_UNAVAILABLE };
}

/**
 * Run an AI generation and fall back to a rule-based value when AI is unavailable.
 * @returns {Promise<{data: any, ai: {source: 'ai'|'fallback', code?: string, message?: string, model?: string}}>}
 */
export async function generateWithFallback(options, fallback) {
  try {
    const { data } = await generateJSON(options);
    return { data, ai: aiMeta(null) };
  } catch (error) {
    if (!(error instanceof LlmError)) console.error(`AI task ${options.task} crashed`, error);
    else if (error.code !== 'AI_NOT_CONFIGURED')
      console.warn(`AI task ${options.task} fell back: ${error.code} ${error.message}`);
    const data = typeof fallback === 'function' ? await fallback() : fallback;
    return { data, ai: aiMeta(error) };
  }
}

// Wrap untrusted user text so prompts can tell the model to treat it as data.
export const quote = (tag, text, max = 12000) =>
  `<${tag}>\n${String(text || '')
    .slice(0, max)
    .replaceAll(`</${tag}>`, '')}\n</${tag}>`;
