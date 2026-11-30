import { describe, it, expect, afterEach } from '@jest/globals';
import { z } from 'zod';
import {
  generateJSON,
  generateWithFallback,
  setTransportForTests,
  toJsonSchema,
  extractJson,
} from '../services/ai/llm.js';

const schema = z.object({ answer: z.string().min(2), score: z.number().int().min(0).max(10) });
const ok = (content) => ({ status: 200, payload: { choices: [{ message: { content } }] } });

afterEach(() => setTransportForTests(null));

describe('OpenRouter gateway', () => {
  it('reports AI_NOT_CONFIGURED without a key and lets callers fall back', async () => {
    await expect(generateJSON({ system: 's', prompt: 'p', schema })).rejects.toMatchObject({
      code: 'AI_NOT_CONFIGURED',
    });
    const result = await generateWithFallback(
      { task: 't', system: 's', prompt: 'p', schema },
      { answer: 'rule based', score: 1 },
    );
    expect(result.data.answer).toBe('rule based');
    expect(result.ai).toMatchObject({ source: 'fallback', code: 'AI_NOT_CONFIGURED' });
    expect(result.ai.message).toMatch(/not configured/i);
  });

  it('sends the configured model, a JSON schema, and low reasoning effort', async () => {
    let body;
    setTransportForTests(async (b) => {
      body = b;
      return ok('```json\n{"answer":"yes","score":7}\n```');
    });
    const result = await generateWithFallback(
      { task: 'grade', system: 'sys', prompt: 'hello', schema, cache: false },
      null,
    );
    expect(result).toMatchObject({ data: { answer: 'yes', score: 7 }, ai: { source: 'ai' } });
    expect(body.model).toBe('test/model');
    expect(body.response_format.type).toBe('json_schema');
    expect(body.response_format.json_schema.schema.required).toEqual(['answer', 'score']);
    expect(body.reasoning).toEqual({ effort: 'low', exclude: true });
    expect(body.messages[1]).toEqual({ role: 'user', content: 'hello' });
  });

  it('asks the model to correct output that fails validation', async () => {
    const calls = [];
    setTransportForTests(async (b) => {
      calls.push(b);
      return calls.length === 1
        ? ok('{"answer":"y","score":40}')
        : ok('{"answer":"fixed","score":4}');
    });
    const { data } = await generateJSON({ system: 's', prompt: 'p', schema, cache: false });
    expect(data).toEqual({ answer: 'fixed', score: 4 });
    expect(calls).toHaveLength(2);
    expect(calls[1].messages.at(-1).content).toMatch(/did not match the schema/);
  });

  it('gives up after a second invalid response', async () => {
    setTransportForTests(async () => ok('not json at all'));
    await expect(
      generateJSON({ system: 's', prompt: 'p', schema, cache: false }),
    ).rejects.toMatchObject({ code: 'AI_INVALID_OUTPUT' });
  });

  it('does not retry rate limits but retries one transient server error', async () => {
    let calls = 0;
    setTransportForTests(async () => {
      calls++;
      return { status: 429, payload: { error: { code: 429, message: 'free limit' } } };
    });
    await expect(
      generateJSON({ system: 's', prompt: 'p', schema, cache: false }),
    ).rejects.toMatchObject({ code: 'AI_RATE_LIMITED' });
    expect(calls).toBe(1);

    calls = 0;
    setTransportForTests(async () =>
      ++calls === 1 ? { status: 502, payload: null } : ok('{"answer":"back","score":5}'),
    );
    const { data } = await generateJSON({ system: 's', prompt: 'p', schema, cache: false });
    expect(data.answer).toBe('back');
    expect(calls).toBe(2);
  });

  it('treats an error object in a 200 response as a provider failure', async () => {
    setTransportForTests(async () => ({
      status: 200,
      payload: { error: { code: 402, message: 'needs credits' } },
    }));
    const result = await generateWithFallback(
      { task: 't', system: 's', prompt: 'p', schema, cache: false },
      { answer: 'fb', score: 0 },
    );
    expect(result.ai.code).toBe('AI_CREDITS_REQUIRED');
  });

  it('converts zod schemas and extracts JSON wrapped in prose', () => {
    const converted = toJsonSchema(
      z.object({
        level: z.enum(['easy', 'hard']),
        items: z.array(z.string().max(5)).min(1).max(3),
        n: z.number().int().min(0).default(1),
      }),
    );
    expect(converted).toEqual({
      type: 'object',
      properties: {
        level: { type: 'string', enum: ['easy', 'hard'] },
        items: { type: 'array', items: { type: 'string', maxLength: 5 }, minItems: 1, maxItems: 3 },
        n: { type: 'integer', minimum: 0 },
      },
      required: ['level', 'items', 'n'],
      additionalProperties: false,
    });
    expect(extractJson('Sure! Here it is: {"a":1} Hope that helps.')).toEqual({ a: 1 });
  });
});
