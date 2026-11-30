import { JobDescription } from '../../models/JobDescription.js';
import { Question } from '../../models/Question.js';
import { QuizAttempt } from '../../models/QuizAttempt.js';
import { generateJSON, aiMeta } from '../../services/ai/llm.js';
import { generatedQuestionsSchema, verifyAnswersSchema } from './schema.js';
const SUBJECT_NAMES = {
  OS: 'Operating Systems',
  DBMS: 'Database Management Systems',
  OOPs: 'Object-Oriented Programming',
  CN: 'Computer Networks',
};
const err = (status, code, message) => Object.assign(new Error(message), { status, code });
async function difficultyFor(userId, jdId, subject) {
  const recent = await QuizAttempt.find({ userId, jdId, subject, submittedAt: { $ne: null } })
    .sort({ submittedAt: -1 })
    .limit(3)
    .lean();
  return difficultyFromScores(
    recent.map((a) => a.score),
    recent[0]?.difficulty,
  );
}
/**
 * Adaptive rule on the mean of the last (up to) three quiz scores, in percent.
 * Hysteresis: a learner promoted to hard stays there until the mean drops below 70,
 * and a learner on easy needs 65 to move up, so levels do not flip back and forth.
 * Without a current level it is the plain rule: >= 85 hard, < 50 easy, else medium.
 */
export function difficultyFromScores(scores, current = 'medium') {
  if (!scores.length) return 'medium';
  const accuracy = scores.reduce((sum, s) => sum + s, 0) / scores.length;
  if (current === 'hard') return accuracy >= 70 ? 'hard' : accuracy >= 50 ? 'medium' : 'easy';
  if (current === 'easy') return accuracy >= 85 ? 'hard' : accuracy >= 65 ? 'medium' : 'easy';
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
function shuffleOptions(q) {
  const order = [0, 1, 2, 3];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { ...q, options: order.map((i) => q.options[i]), answer: order.indexOf(q.answer) };
}
const roleSkills = (jd) =>
  [...new Set([...(jd.parsed.mustHaveSkills || []), ...(jd.parsed.niceToHaveSkills || [])])].slice(
    0,
    15,
  );

/**
 * Generate MCQs with the AI, then have the model answer them blind and keep only
 * questions whose answer key both passes agree on. Returns saved Question docs.
 */
async function aiQuestions({ userId, jd, subject, count, difficulty, avoid }) {
  const focus =
    subject === 'ROLE'
      ? `the skills this role requires: ${roleSkills(jd).join(', ')}`
      : `${SUBJECT_NAMES[subject]}, emphasising areas relevant to a ${jd.roleTitle} role`;
  const { data } = await generateJSON({
    task: 'quiz_generate',
    system:
      'You write accurate multiple-choice questions for technical interview preparation. Each question has exactly one unambiguously correct option and three plausible distractors of similar length. Avoid "all of the above", "none of the above", and trick wording. Test understanding and application, not trivia. The explanation must justify the correct option.',
    prompt: `Write ${Math.min(count + 3, 30)} ${difficulty} multiple-choice questions about ${focus}.
Spread the questions across different skills and concepts.
Do not repeat these existing questions:
${
  avoid
    .slice(0, 40)
    .map((t) => `- ${t}`)
    .join('\n') || '- none'
}`,
    schema: generatedQuestionsSchema,
    temperature: 0.6,
    // 13+ questions with explanations exceed 4,000 output tokens (measured in ai-eval A3).
    maxTokens: 12000,
    cache: false,
  });
  const candidates = data.questions
    .filter((q) => new Set(q.options.map((o) => o.toLowerCase())).size === 4)
    .slice(0, 30);
  if (!candidates.length) return [];
  const { data: check } = await generateJSON({
    task: 'quiz_verify',
    system:
      'You are an expert exam checker. Answer each multiple-choice question independently with the zero-based index of the single best option.',
    prompt: candidates
      .map((q, i) => `${i + 1}. ${q.text}\n${q.options.map((o, j) => `   ${j}) ${o}`).join('\n')}`)
      .join('\n\n'),
    schema: verifyAnswersSchema,
    temperature: 0,
    cache: false,
  });
  const verdict = new Map(check.answers.map((a) => [a.number, a.answer]));
  // Extra questions were requested so that dropping disputed answer keys still fills the quiz.
  const verified = candidates
    .filter((q, i) => verdict.get(i + 1) === q.answer)
    .slice(0, count)
    .map(shuffleOptions);
  const saved = [];
  for (const q of verified) {
    saved.push(
      await Question.findOneAndUpdate(
        { ownerId: userId, text: q.text },
        {
          $setOnInsert: {
            ...q,
            difficulty: q.difficulty || difficulty,
            subject,
            type: 'mcq',
            ownerId: userId,
            origin: 'ai',
            tags: [...new Set([...(q.tags || []), q.topic])],
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      ).lean(),
    );
  }
  return saved;
}
async function recentQuestionIds(userId, jdId) {
  const recent = await QuizAttempt.find({ userId, jdId })
    .sort({ generatedAt: -1 })
    .limit(5)
    .select('items.questionId')
    .lean();
  return new Set(recent.flatMap((a) => a.items.map((i) => String(i.questionId))));
}
export async function generate(userId, { jdId, subject, n }) {
  const jd = await JobDescription.findOne({ _id: jdId, userId }).lean();
  if (!jd) throw err(404, 'NOT_FOUND', 'Job description not found');
  const difficulty = await difficultyFor(userId, jdId, subject);
  const skills = jd.parsed.mustHaveSkills || [];
  const recentIds = await recentQuestionIds(userId, jdId);
  const fresh = (qs) => qs.filter((q) => !recentIds.has(String(q._id)));
  let selected = [];
  let aiError = null;
  if (subject === 'ROLE') {
    const focus = roleSkills(jd);
    if (!focus.length)
      throw err(
        400,
        'NO_ROLE_SKILLS',
        'No skills were extracted from this job description yet. Add them on the Job descriptions page.',
      );
    const pastOwn = await Question.find({ ownerId: userId, subject: 'ROLE', tags: { $in: focus } })
      .select('text')
      .lean();
    try {
      selected = await aiQuestions({
        userId,
        jd,
        subject,
        count: n,
        difficulty,
        avoid: pastOwn.map((q) => q.text),
      });
    } catch (error) {
      aiError = error;
    }
    if (selected.length < n) {
      // Reuse this user's earlier verified role questions, then any matching seeded ones.
      const reuse = fresh(
        await Question.find({
          type: 'mcq',
          $or: [{ ownerId: userId, subject: 'ROLE' }, { ownerId: null }],
          tags: { $in: focus },
        }).lean(),
      );
      selected = [...selected, ...rankByRelevance(reuse, focus)];
    }
    if (!selected.length)
      throw err(
        503,
        'AI_UNAVAILABLE',
        aiError?.code === 'AI_RATE_LIMITED'
          ? 'The free AI quota is used up for now and no saved questions match this role yet. Try a core CS subject, or come back later.'
          : 'AI questions are unavailable right now and no saved questions match this role yet. Try a core CS subject instead.',
      );
  } else {
    const pool = (filter) =>
      Question.find({
        subject,
        type: 'mcq',
        $or: [{ ownerId: null }, { ownerId: userId }],
        ...filter,
      }).lean();
    let bank = fresh(await pool({ difficulty }));
    if (bank.length < n)
      bank = [...bank, ...fresh(await pool({ difficulty: { $ne: difficulty } }))];
    selected = rankByRelevance(bank, skills).slice(0, n);
    if (selected.length < n) {
      try {
        selected = [
          ...selected,
          ...(await aiQuestions({
            userId,
            jd,
            subject,
            count: n - selected.length,
            difficulty,
            avoid: selected.map((q) => q.text),
          })),
        ];
      } catch (error) {
        aiError = error;
      }
    }
    if (selected.length < n) {
      // Last resort: allow recently seen questions rather than a short quiz.
      const seen = new Set(selected.map((q) => String(q._id)));
      const repeats = (await pool({})).filter((q) => !seen.has(String(q._id)));
      selected = [...selected, ...rankByRelevance(repeats, skills)];
    }
  }
  const unique = [...new Map(selected.map((q) => [String(q._id), q])).values()].slice(0, n);
  const attempt = await QuizAttempt.create({
    userId,
    jdId,
    subject,
    difficulty,
    items: unique.map((q) => ({ questionId: q._id, chosen: null, correct: false })),
  });
  const aiCount = unique.filter((q) => q.origin === 'ai').length;
  return {
    attemptId: attempt.id,
    subject,
    difficulty,
    aiQuestionCount: aiCount,
    ai: aiError ? aiMeta(aiError) : aiCount ? aiMeta(null) : { source: 'bank' },
    questions: unique.map((q) => ({
      id: String(q._id),
      topic: q.topic,
      difficulty: q.difficulty,
      text: q.text,
      options: q.options,
      origin: q.origin || 'seed',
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
      explanation:
        byId.get(String(i.questionId))?.explanation ||
        `Correct option: ${byId.get(String(i.questionId))?.options?.[byId.get(String(i.questionId))?.answer] || ''}`,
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
