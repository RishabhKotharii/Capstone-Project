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
// Words that appear in almost every question and say nothing about its subject.
const GENERIC_WORDS = new Set(
  (
    'the and for with that this what when where which while would could should your you are was were ' +
    'how why who its into from about have has had can will use used using explain describe approach ' +
    'validate solution role example difference between give tell does work works make made also them ' +
    'their there then than some any each other more most such only just like over under after before ' +
    'difficult technical problem intern developer engineer candidate answer question'
  ).split(' '),
);
const NON_ANSWER =
  /^(?:i\s+(?:do\s*not|don'?t|dont)\s+know|i\s+have\s+no\s+idea|no\s+idea|not\s+sure|i(?:'?m|\s+am)\s+not\s+sure|idk|no\s+clue|pass|skip|nothing|n\/?a|none|no)\b[\s.!,]*(?:sorry|anything|about\s+(?:it|this|that))?[\s.!]*$/i;
const tokensOf = (s = '') =>
  (s.toLowerCase().match(/[a-z0-9+#.]+/g) || []).map((w) => w.replace(/\.+$/, ''));
const stemMatch = (term, answerTokens) =>
  answerTokens.has(term) ||
  (term.length >= 5 &&
    [...answerTokens].some((t) => t.length >= 5 && t.slice(0, 5) === term.slice(0, 5)));
const clamp = (n) => Math.max(0, Math.min(10, Math.round(n)));

// Key-free heuristic grader used in mock mode (and as the fallback when a provider fails).
// It cannot judge factual correctness, but it does check that the answer is on-topic and substantive.
export function heuristicEvaluation({ jd, question, transcript }) {
  const outline = [
    `Define the key idea in ${question.topic}.`,
    'Describe the approach or trade-offs.',
    'Give a relevant example and explain how you would verify the result.',
  ];
  const { wordCount: words, fillerCount } = speechMetrics(transcript);
  if (NON_ANSWER.test(transcript.trim()) || words < 3) {
    return {
      relevance: 0,
      accuracy: 0,
      depth: 0,
      clarity: 0,
      strengths: [],
      improvements: [
        'Attempt the question: even a partial definition or a related example earns credit',
        `Revise ${question.topic} before your next mock interview`,
      ],
      idealAnswerOutline: outline,
    };
  }
  const answerTokens = new Set(tokensOf(transcript));
  const questionTerms = [
    ...new Set(
      tokensOf(`${question.text} ${question.topic}`).filter(
        (w) => w.length > 2 && !GENERIC_WORDS.has(w),
      ),
    ),
  ];
  const questionHits = questionTerms.filter((t) => stemMatch(t, answerTokens)).length;
  const lower = ` ${transcript.toLowerCase()} `;
  const skillHits = (jd?.parsed?.mustHaveSkills || []).filter((s) => {
    const k = s.toLowerCase().replace(/\.js$/, '');
    return new RegExp(`[^a-z0-9]${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(lower);
  }).length;
  const signal = questionHits * 2 + Math.min(skillHits, 4);
  // Short single-concept questions have fewer terms to hit, so scale the target accordingly.
  const target = Math.max(3, Math.min(6, questionTerms.length * 2 + 2));
  const relevance = clamp((10 * Math.min(signal, target)) / target);
  const lengthFactor = Math.min(1, words / 80);
  const hasExample =
    /\b(for example|for instance|e\.g\.|such as|in my|i built|i used|we used)\b/i.test(transcript);
  const depth = clamp((relevance / 10) * (2 + 7 * lengthFactor + (hasExample ? 1 : 0)));
  const accuracy = clamp(relevance * 0.7 + depth * 0.3);
  let clarity = clamp(8 - fillerCount / 2 - (words < 15 ? 3 : 0));
  if (relevance < 3) clarity = Math.min(clarity, 2);
  const strengths = [];
  if (relevance >= 6) strengths.push('Stayed on the topic of the question');
  if (hasExample && relevance >= 4) strengths.push('Supported the answer with a concrete example');
  if (words >= 50 && relevance >= 4) strengths.push('Explained the answer with supporting detail');
  const improvements = [];
  if (relevance < 4)
    improvements.push(
      `Answer the question that was asked; the response did not address ${question.topic}`,
    );
  if (words < 30) improvements.push('Add a concrete example or explain the reasoning step by step');
  if (!hasExample && relevance >= 4)
    improvements.push('Back up the explanation with an example from a project');
  if (fillerCount > 3) improvements.push('Reduce filler words such as "um" and "like"');
  if (!improvements.length)
    improvements.push('Connect the explanation more explicitly to the target role');
  return {
    relevance,
    accuracy,
    depth,
    clarity,
    strengths: strengths.slice(0, 5),
    improvements: improvements.slice(0, 5),
    idealAnswerOutline: outline,
  };
}
async function evaluate({ jd, question, transcript }) {
  const mock = heuristicEvaluation({ jd, question, transcript });
  // A non-answer scores zero without spending an AI request.
  if (mock.relevance === 0 && mock.depth === 0 && !mock.strengths.length && mock.clarity === 0)
    return { ...mock, score: 0 };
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
