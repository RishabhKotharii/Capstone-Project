import { JobDescription } from '../../models/JobDescription.js';
import { Question } from '../../models/Question.js';
import { QuizAttempt } from '../../models/QuizAttempt.js';
import { generateJSON } from '../../services/ai/llm.js';
import { generatedQuestionsSchema } from './schema.js';
const fallbacks = {
  OS: {
    topic: 'Processes',
    text: 'Which OS structure stores the state needed to resume a paused process?',
    options: ['Process control block', 'DNS cache', 'Page directory only', 'Socket buffer'],
    answer: 0,
    tags: ['Operating Systems', 'Processes'],
  },
  DBMS: {
    topic: 'Transactions',
    text: 'Which ACID property ensures a committed transaction survives a crash?',
    options: ['Durability', 'Isolation', 'Atomicity', 'Normalization'],
    answer: 0,
    tags: ['DBMS', 'Transactions'],
  },
  OOPs: {
    topic: 'Polymorphism',
    text: 'Which concept allows different object types to respond to the same interface operation?',
    options: ['Polymorphism', 'Normalization', 'Paging', 'Subnets'],
    answer: 0,
    tags: ['OOPs', 'Java'],
  },
  CN: {
    topic: 'Transport protocols',
    text: 'Which transport protocol provides ordered reliable byte-stream delivery?',
    options: ['TCP', 'UDP', 'DNS', 'ARP'],
    answer: 0,
    tags: ['Computer Networks', 'Networking'],
  },
};
async function difficultyFor(userId, jdId, subject) {
  const recent = await QuizAttempt.find({ userId, jdId, subject, submittedAt: { $ne: null } })
    .sort({ submittedAt: -1 })
    .limit(3)
    .lean();
  return difficultyFromScores(recent.map((a) => a.score));
}
// Adaptive rule: mean of the last (up to) three quiz scores, in percent.
export function difficultyFromScores(scores) {
  if (!scores.length) return 'medium';
  const accuracy = scores.reduce((sum, s) => sum + s, 0) / scores.length;
  return accuracy >= 85 ? 'hard' : accuracy < 50 ? 'easy' : 'medium';
}
function rankByRelevance(questions, skills) {
  const key = skills.map((s) => s.toLowerCase());
  return [...questions].sort((a, b) => {
    const rank = (q) =>
      (q.tags || []).filter((t) =>
        key.some(
          (s) =>
            s === t.toLowerCase() || t.toLowerCase().includes(s) || s.includes(t.toLowerCase()),
        ),
      ).length;
    return rank(b) - rank(a) || Math.random() - 0.5;
  });
}
async function llmTopUp(subject, jd, count, difficulty) {
  const fallback = Array.from({ length: count }, (_, i) => ({
    ...fallbacks[subject],
    difficulty,
    topic: i ? fallbacks[subject].topic : `${fallbacks[subject].topic} fundamentals`,
    text: i
      ? `${fallbacks[subject].text} Select the best answer for a standard ${subject} interview.`
      : fallbacks[subject].text,
  }));
  try {
    return (
      await generateJSON({
        system:
          'Create original, technically correct CS multiple-choice questions. Provide exactly four options and the zero-based correct answer index. Return JSON only.',
        prompt: `Subject ${subject}; target role ${jd.roleTitle}; relevant skills ${(jd.parsed.mustHaveSkills || []).join(', ')}; difficulty ${difficulty}; create ${count} questions.`,
        schema: generatedQuestionsSchema,
        mockValue: { questions: fallback },
        temperature: 0.2,
      })
    ).questions;
  } catch {
    return fallback;
  }
}
export async function generate(userId, { jdId, subject, n }) {
  const jd = await JobDescription.findOne({ _id: jdId, userId }).lean();
  if (!jd) {
    const e = new Error('Job description not found');
    e.status = 404;
    e.code = 'NOT_FOUND';
    throw e;
  }
  const difficulty = await difficultyFor(userId, jdId, subject);
  let bank = await Question.find({ subject, type: 'mcq', difficulty }).lean();
  if (bank.length < n)
    bank = [
      ...bank,
      ...(await Question.find({ subject, type: 'mcq', difficulty: { $ne: difficulty } }).lean()),
    ];
  const relevant = rankByRelevance(bank, jd.parsed.mustHaveSkills || []).slice(0, n);
  if (relevant.length < n) {
    const extras = await llmTopUp(subject, jd, n - relevant.length, difficulty);
    for (const q of extras) {
      const doc = await Question.findOneAndUpdate(
        { text: q.text },
        { $setOnInsert: { ...q, subject, type: 'mcq' } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
      relevant.push(doc);
    }
  }
  const unique = [...new Map(relevant.map((q) => [String(q._id), q])).values()].slice(0, n);
  const attempt = await QuizAttempt.create({
    userId,
    jdId,
    subject,
    difficulty,
    items: unique.map((q) => ({ questionId: q._id, chosen: null, correct: false })),
  });
  return {
    attemptId: attempt.id,
    subject,
    difficulty,
    questions: unique.map((q) => ({
      id: String(q._id),
      topic: q.topic,
      difficulty: q.difficulty,
      text: q.text,
      options: q.options,
    })),
  };
}
export function scoreQuiz(items, questionsById, answerMap) {
  let correct = 0;
  const byId = new Map();
  for (const item of items) {
    const id = String(item.questionId);
    const chosen = answerMap.get(id);
    const isCorrect = questionsById.get(id)?.answer === chosen;
    if (isCorrect) correct++;
    byId.set(id, { chosen, correct: isCorrect });
  }
  return { correct, score: items.length ? Math.round((correct / items.length) * 100) : 0, byId };
}
export async function submit(userId, id, answers) {
  const attempt = await QuizAttempt.findOne({ _id: id, userId });
  if (!attempt) {
    const e = new Error('Quiz attempt not found');
    e.status = 404;
    e.code = 'NOT_FOUND';
    throw e;
  }
  if (attempt.submittedAt) {
    const e = new Error('This quiz has already been submitted');
    e.status = 409;
    e.code = 'QUIZ_ALREADY_SUBMITTED';
    throw e;
  }
  const answerMap = new Map(answers.map((a) => [a.questionId, a.chosen]));
  if (
    answerMap.size !== answers.length ||
    answerMap.size !== attempt.items.length ||
    attempt.items.some((i) => !answerMap.has(String(i.questionId)))
  ) {
    const e = new Error('Submit one answer for every quiz question');
    e.status = 400;
    e.code = 'INVALID_ANSWERS';
    throw e;
  }
  const ids = attempt.items.map((i) => i.questionId);
  const questions = await Question.find({ _id: { $in: ids } }).lean();
  const byId = new Map(questions.map((q) => [String(q._id), q]));
  const scored = scoreQuiz(attempt.items, byId, answerMap);
  for (const item of attempt.items) {
    item.chosen = scored.byId.get(String(item.questionId)).chosen;
    item.correct = scored.byId.get(String(item.questionId)).correct;
  }
  attempt.score = scored.score;
  attempt.submittedAt = new Date();
  await attempt.save();
  const result = {
    attemptId: attempt.id,
    subject: attempt.subject,
    score: attempt.score,
    correct: scored.correct,
    total: attempt.items.length,
    results: attempt.items.map((i) => ({
      questionId: String(i.questionId),
      chosen: i.chosen,
      correct: i.correct,
      answer: byId.get(String(i.questionId))?.answer,
      explanation: `Correct option: ${byId.get(String(i.questionId))?.options?.[byId.get(String(i.questionId))?.answer] || ''}`,
    })),
  };
  const { recomputeForTarget } = await import('../roadmap/service.js');
  await recomputeForTarget(userId, String(attempt.jdId));
  return result;
}
export async function stats(userId, jdId) {
  const filter = { userId, submittedAt: { $ne: null } };
  if (jdId) filter.jdId = jdId;
  const attempts = await QuizAttempt.find(filter)
    .sort({ submittedAt: -1 })
    .limit(50)
    .populate('items.questionId', 'topic')
    .lean();
  const totals = {};
  let totalCorrect = 0,
    totalQuestions = 0;
  for (const attempt of attempts) {
    for (const item of attempt.items) {
      const topic = item.questionId?.topic || 'Other';
      totals[topic] ??= { correct: 0, total: 0 };
      totals[topic].total++;
      totals[topic].correct += Number(item.correct);
      totalCorrect += Number(item.correct);
      totalQuestions++;
    }
  }
  return {
    attemptCount: attempts.length,
    averageScore: attempts.length
      ? Number((attempts.reduce((sum, a) => sum + a.score, 0) / attempts.length).toFixed(1))
      : 0,
    overallAccuracy: totalQuestions ? Math.round((totalCorrect / totalQuestions) * 100) : 0,
    recent: attempts
      .slice(0, 10)
      .reverse()
      .map((a) => ({ date: a.submittedAt, subject: a.subject, score: a.score })),
    byTopic: Object.fromEntries(
      Object.entries(totals).map(([k, v]) => [
        k,
        { correct: v.correct, total: v.total, accuracy: Math.round((v.correct / v.total) * 100) },
      ]),
    ),
  };
}
