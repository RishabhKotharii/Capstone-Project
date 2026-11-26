import { z } from 'zod';
import { JobDescription } from '../../models/JobDescription.js';
import { generateJSON } from '../../services/ai/llm.js';
import { parsedJdSchema } from './schema.js';
import { vectorize } from '../../services/vector/vectorStore.js';
const llmSchema = z.object({
  niceToHaveSkills: z.array(z.string()).default([]),
  responsibilities: z.array(z.string()).default([]),
  keywords: z.array(z.string()).default([]),
  seniority: z.string().default('unspecified'),
});
const sentences = (text) =>
  text
    .split(/[.!?\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 30)
    .slice(0, 12);
async function skillsFromNlp(text) {
  try {
    const base = process.env.NLP_SERVICE_URL || 'http://localhost:8000';
    const origin = /^https?:\/\//i.test(base) ? base : `https://${base}`;
    const r = await fetch(`${origin}/extract-skills`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(4000),
    });
    if (r.ok) {
      const j = await r.json();
      return Array.isArray(j.skills) ? j.skills : [];
    }
  } catch {}
  return [];
}
export async function createJd(userId, { company, roleTitle, rawText }) {
  const mustHaveSkills = await skillsFromNlp(rawText);
  const fallback = {
    niceToHaveSkills: [],
    responsibilities: sentences(rawText),
    keywords: mustHaveSkills,
    seniority: /\b(senior|staff|lead|principal)\b/i.test(rawText)
      ? 'senior'
      : /\b(intern|entry.level|junior|graduate)\b/i.test(rawText)
        ? 'entry'
        : 'unspecified',
  };
  let structured = fallback;
  try {
    structured = await generateJSON({
      system:
        'Extract job description structure. Return JSON only. Do not add facts not present in the text.',
      prompt: `Identify optional skills, responsibilities, keywords, seniority from this job description:\n${rawText.slice(0, 20000)}`,
      schema: llmSchema,
      mockValue: fallback,
      temperature: 0,
    });
  } catch {}
  const parsed = parsedJdSchema.parse({ ...structured, mustHaveSkills });
  return JobDescription.create({
    userId,
    company,
    roleTitle,
    rawText,
    parsed,
    embedding: vectorize(`${roleTitle || ''} ${mustHaveSkills.join(' ')} ${rawText}`),
  });
}
export const listJds = (userId) =>
  JobDescription.find({ userId }).select('-rawText').sort({ createdAt: -1 }).lean();
export async function getJd(userId, id) {
  return JobDescription.findOne({ _id: id, userId }).lean();
}
export async function deleteJd(userId, id) {
  const result = await JobDescription.deleteOne({ _id: id, userId });
  return result.deletedCount > 0;
}
