import { z } from 'zod';
import { InterviewSession } from '../../models/InterviewSession.js';
import { JobDescription } from '../../models/JobDescription.js';
import { Profile } from '../../models/Profile.js';
import { Question } from '../../models/Question.js';
import { generateJSON } from '../../services/ai/llm.js';
const generatedSchema = z.object({
  questions: z
    .array(
      z.object({
        text: z.string().min(12).max(500),
        topic: z.string().default('Role fundamentals'),
      }),
    )
    .max(10),
});
const evalSchema = z.object({
  relevance: z.number().int().min(0).max(10),
  accuracy: z.number().int().min(0).max(10),
  depth: z.number().int().min(0).max(10),
  clarity: z.number().int().min(0).max(10),
  strengths: z.array(z.string()).max(5),
  improvements: z.array(z.string()).max(5),
  idealAnswerOutline: z.array(z.string()).max(6),
});
const asSet = (a) => new Set((a || []).map((x) => String(x).toLowerCase()));
const shuffle = (a) => [...a].sort(() => Math.random() - 0.5);
export function speechMetrics(transcript, durationSec = 0) {
  const words = transcript.trim().split(/\s+/).filter(Boolean);
  const fillers = (
    transcript.match(/\b(?:um+|uh+|erm+|ah+|like|basically|actually)\b|\byou\s+know\b/gi) || []
  ).length;
  return {
    wpm: durationSec > 0 ? Math.round((words.length * 60) / durationSec) : 0,
    fillerCount: fillers,
    wordCount: words.length,
  };
}
function uniqueByText(items, seen) {
  const found = [];
  for (const q of items) {
    const key = q.text.trim().toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      found.push(q);
    }
  }
  return found;
}
async function generatedQuestions(jd, profile, count, gaps) {
  const skills = jd.parsed.mustHaveSkills || [];
  const fallback = Array.from({ length: count }, (_, i) => ({
    topic:
      gaps[i % Math.max(gaps.length, 1)] ||
      skills[i % Math.max(skills.length, 1)] ||
      'Role fundamentals',
    text: `For the ${jd.roleTitle} role, explain how you would approach ${skills[i % Math.max(skills.length, 1)] || 'a difficult technical problem'} and how you would validate your solution.`,
  }));
  try {
    return (
      await generateJSON({
        system:
          'Generate concise, role-specific technical interview questions. Return JSON only. Do not assume unprovided candidate facts.',
        prompt: `Role: ${jd.roleTitle}\nMust-have skills: ${skills.join(', ')}\nCandidate profile skills: ${(profile?.skills?.technical || []).join(', ')}\nGap skills to probe: ${gaps.join(', ')}\nCreate ${count} distinct open-ended questions.`,
        schema: generatedSchema,
        mockValue: { questions: fallback },
        temperature: 0.3,
      })
    ).questions;
  } catch {
    return fallback;
  }
}
export async function startSession(userId, { jdId, count = 5, difficulty = 'medium' }) {
  const jd = await JobDescription.findOne({ _id: jdId, userId }).lean();
  if (!jd) {
    const e = new Error('Job description not found');
    e.status = 404;
    e.code = 'NOT_FOUND';
    throw e;
  }
  const profile = await Profile.findOne({ userId }).lean();
  const have = asSet([
    ...(profile?.skills?.technical || []),
    ...(profile?.skills?.soft || []),
    ...(profile?.projects || []).flatMap((p) => p.techStack || []),
  ]);
  const skills = jd.parsed.mustHaveSkills || [];
  const gaps = skills.filter((s) => !have.has(s.toLowerCase()));
  const prior = await InterviewSession.find({ userId }).select('questions.text').lean();
  const seen = new Set(prior.flatMap((x) => x.questions.map((q) => q.text.trim().toLowerCase())));
  const seeded = await Question.find({
    type: 'conceptual',
    tags: { $in: skills },
    difficulty,
  }).lean();
  const gapQuestions = gaps.length
    ? await Question.find({ type: 'conceptual', tags: { $in: gaps } }).lean()
    : [];
  let picked = uniqueByText(
    shuffle([...seeded, ...gapQuestions]).map((q) => ({
      ...q,
      source: gapQuestions.some((g) => String(g._id) === String(q._id)) ? 'profile-gap' : 'seed',
    })),
    seen,
  ).slice(0, Math.max(0, count - 1));
  const aiCount = Math.max(1, count - picked.length);
  const fresh = uniqueByText(
    (await generatedQuestions(jd, profile, Math.min(aiCount + 2, 10), gaps)).map((q) => ({
      ...q,
      source: 'llm',
      topic: q.topic || 'Role fundamentals',
    })),
    seen,
  );
  picked = [...picked, ...fresh].slice(0, count);
  if (picked.length < count) {
    const backups = await Question.find({ type: 'conceptual', difficulty }).lean();
    picked = [
      ...picked,
      ...uniqueByText(
        shuffle(backups).map((q) => ({ ...q, source: 'seed' })),
        seen,
      ),
    ].slice(0, count);
  }
  return InterviewSession.create({
    userId,
    jdId,
    questions: picked.map((q) => ({
      questionId: q._id,
      text: q.text,
      topic: q.topic || 'Role fundamentals',
      source: q.source || 'seed',
    })),
  });
}
export async function nextQuestion(userId, id) {
  const session = await InterviewSession.findOne({ _id: id, userId }).lean();
  if (!session) return null;
  const index = session.questions.findIndex((q) => !q.answeredAt);
  if (index < 0) {
    if (session.status !== 'completed') return finalize(userId, id);
    return { completed: true, report: session.report };
  }
  const q = session.questions[index];
  return {
    completed: false,
    question: { id: String(q._id), text: q.text, topic: q.topic, source: q.source },
    current: index + 1,
    total: session.questions.length,
  };
}
function summarize(questions) {
  const answered = questions.filter((q) => q.evaluation);
  const avg = (key) =>
    answered.length
      ? Number((answered.reduce((a, q) => a + q.evaluation[key], 0) / answered.length).toFixed(1))
      : 0;
  const strengths = answered.flatMap((q) => q.evaluation.strengths);
  const improvements = answered.flatMap((q) => q.evaluation.improvements);
  const counts = (a) =>
    Object.entries(
      a.reduce((o, x) => {
        const k = x.trim();
        if (k) o[k] = (o[k] || 0) + 1;
        return o;
      }, {}),
    )
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([text]) => text);
  const topics = {};
  for (const q of answered) {
    const t = q.topic || 'General';
    topics[t] ??= { sum: 0, count: 0 };
    topics[t].sum += q.evaluation.score;
    topics[t].count++;
  }
  return {
    overallScore: avg('score'),
    dimensions: {
      relevance: avg('relevance'),
      accuracy: avg('accuracy'),
      depth: avg('depth'),
      clarity: avg('clarity'),
    },
    topStrengths: counts(strengths),
    topWeaknesses: counts(improvements),
    topicBreakdown: Object.fromEntries(
      Object.entries(topics).map(([k, v]) => [k, Number((v.sum / v.count).toFixed(1))]),
    ),
    answered: answered.length,
    total: questions.length,
  };
}
async function finalize(userId, id) {
  const session = await InterviewSession.findOne({ _id: id, userId });
  if (!session) return null;
  if (session.questions.some((q) => !q.answeredAt)) return null;
  const report = summarize(session.questions);
  session.status = 'completed';
  session.overallScore = report.overallScore;
  session.report = report;
  session.completedAt = new Date();
  await session.save();
  const { recomputeForTarget } = await import('../roadmap/service.js');
  await recomputeForTarget(userId, String(session.jdId));
  return { completed: true, report };
}
async function evaluate({ jd, question, transcript }) {
  const tokens = new Set(transcript.toLowerCase().match(/[a-z0-9+#.]+/g) || []);
  const relevant = (jd.parsed.mustHaveSkills || []).filter((s) =>
    tokens.has(s.toLowerCase()),
  ).length;
  const words = speechMetrics(transcript).wordCount;
  const base = Math.max(
    2,
    Math.min(9, Math.round(4 + Math.min(words, 100) / 25 + (relevant ? 1 : 0))),
  );
  const mock = {
    relevance: Math.min(10, base + (relevant ? 1 : 0)),
    accuracy: base,
    depth: Math.max(1, Math.min(10, Math.round(words / 15))),
    clarity: Math.max(2, Math.min(10, Math.round(8 - speechMetrics(transcript).fillerCount / 2))),
    strengths:
      words > 35
        ? ['Explained the answer with supporting detail']
        : ['Addressed the question directly'],
    improvements:
      words < 25
        ? ['Add a concrete example or explain the reasoning step by step']
        : ['Connect the explanation more explicitly to the target role'],
    idealAnswerOutline: [
      `Define the key idea in ${question.topic}.`,
      'Describe the approach or trade-offs.',
      'Give a relevant example and explain how you would verify the result.',
    ],
  };
  let result = mock;
  try {
    result = await generateJSON({
      system:
        'Evaluate a technical interview answer fairly. Return only JSON. Score relevance, accuracy, depth, clarity as integers from 0 to 10. Do not claim the candidate said facts absent from their transcript.',
      prompt: `Target role: ${jd.roleTitle}\nQuestion: ${question.text}\nCandidate answer: ${transcript}`,
      schema: evalSchema,
      mockValue: mock,
      temperature: 0.1,
    });
  } catch {
    // Keep interview completion available when an optional AI provider is down.
  }
  return {
    ...result,
    score: Number(
      ((result.relevance + result.accuracy + result.depth + result.clarity) / 4).toFixed(1),
    ),
  };
}
export async function submitAnswer(userId, id, { questionId, transcript, durationSec }) {
  const session = await InterviewSession.findOne({ _id: id, userId });
  if (!session) {
    const e = new Error('Interview session not found');
    e.status = 404;
    e.code = 'NOT_FOUND';
    throw e;
  }
  if (session.status === 'completed') {
    const e = new Error('This interview is already complete');
    e.status = 409;
    e.code = 'SESSION_COMPLETE';
    throw e;
  }
  const q = session.questions.id(questionId);
  if (!q) {
    const e = new Error('Question does not belong to this interview');
    e.status = 404;
    e.code = 'NOT_FOUND';
    throw e;
  }
  if (q.answeredAt) {
    const e = new Error('This answer has already been submitted');
    e.status = 409;
    e.code = 'ANSWER_EXISTS';
    throw e;
  }
  const jd = await JobDescription.findOne({ _id: session.jdId, userId }).lean();
  q.transcript = transcript;
  q.durationSec = durationSec;
  q.metrics = speechMetrics(transcript, durationSec);
  q.evaluation = await evaluate({ jd, question: q, transcript });
  q.answeredAt = new Date();
  await session.save();
  let next = session.questions.findIndex((x) => !x.answeredAt);
  if (next < 0) {
    const completed = await finalize(userId, id);
    return {
      evaluation: q.evaluation,
      metrics: q.metrics,
      completed: true,
      report: completed.report,
    };
  }
  return { evaluation: q.evaluation, metrics: q.metrics, completed: false, nextIndex: next };
}
export async function report(userId, id) {
  const session = await InterviewSession.findOne({ _id: id, userId }).lean();
  if (!session) return null;
  return {
    sessionId: session._id,
    status: session.status,
    overallScore: session.overallScore,
    report: session.report,
    questions: session.questions,
  };
}
export const history = (userId) =>
  InterviewSession.find({ userId })
    .select('jdId overallScore status startedAt completedAt questions')
    .populate('jdId', 'company roleTitle')
    .sort({ startedAt: -1 })
    .lean();
