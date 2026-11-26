import { describe, it, expect } from '@jest/globals';
import { z } from 'zod';
import { generateJSON } from '../services/ai/llm.js';
const schema = z.object({ answer: z.string() });
describe('LLM gateway', () => {
  it('validates deterministic mock output', async () => {
    await expect(
      generateJSON({ system: 's', prompt: 'p', schema, mockValue: { answer: 'sample' } }),
    ).resolves.toEqual({ answer: 'sample' });
  });
  it('falls through to the next provider on provider errors', async () => {
    const result = await generateJSON({
      system: 's',
      prompt: 'fallback test',
      schema,
      mockValue: { answer: 'never used' },
      providerOverrides: {
        primary: 'gemini',
        gemini: async () => {
          throw new Error('quota');
        },
        groq: async () => '{"answer":"fallback"}',
      },
    });
    expect(result.answer).toBe('fallback');
  });
});
