import { randomUUID } from 'node:crypto';
import { Roadmap } from '../../models/Roadmap.js';
import { JobDescription } from '../../models/JobDescription.js';
import { Profile } from '../../models/Profile.js';
import { QuizAttempt } from '../../models/QuizAttempt.js';
import { InterviewSession } from '../../models/InterviewSession.js';
import { z } from 'zod';
import { generateWithFallback } from '../../services/ai/llm.js';
const err = (status, code, message) => Object.assign(new Error(message), { status, code });
const dayKey = (d) => d.toISOString().slice(0, 10);
const DAY_MS = 86400000;
export const MAX_PLAN_DAYS = 180;
/** The student's current calendar date (YYYY-MM-DD) given their timezone offset in minutes. */
export const localDay = (timezoneOffset = 0, now = Date.now()) =>
  dayKey(new Date(now - timezoneOffset * 60000));
export const daysBetween = (from, to) =>
  Math.round((new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) / DAY_MS);
const normalized = (s) => String(s || '').toLowerCase();
export function buildDays({
  date,
  skills,
  hours,
  weaknesses,
  plans = {},
  today: start,
  maxDays = 90,
}) {
  const today = start ? new Date(start) : new Date();
  today.setUTCHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setUTCHours(0, 0, 0, 0);
  const days = Math.max(1, Math.min(maxDays, Math.ceil((end - today) / DAY_MS)));
  const topics = [...skills].sort((a, b) => (weaknesses[b] || 0) - (weaknesses[a] || 0));
  const dailyMinutes = Math.round(hours * 60);
  const seenCount = {};
  const allocate = (idx, topic, minutes) => {
    const types = ['revise', 'quiz', 'project', 'resume', 'mock-interview'];
    const chosen = types[idx % types.length];
    const plan = plans[normalized(topic)];
    const n = (seenCount[topic] = (seenCount[topic] ?? -1) + 1);
    const sub = plan?.subtopics?.length ? plan.subtopics[n % plan.subtopics.length] : null;
    const generic = `${{ revise: 'Review key ideas in', quiz: 'Practice questions on', project: 'Build a small feature using', resume: 'Map your experience to', 'mock-interview': 'Explain and defend' }[chosen]} ${topic}`;
    const specific =
      plan &&
      {
        revise: sub && { title: `Study ${topic}: ${sub.name}`, detail: sub.goal },
        quiz: sub && { title: `Practice ${topic}: ${sub.name}`, detail: plan.practice },
        project: { title: `Build with ${topic}`, detail: plan.buildTask },
        resume: {
          title: `Map your experience to ${topic}`,
          detail: `Note where your projects or work show ${topic}; only add it to your profile if you can back it up.`,
        },
        'mock-interview': { title: `Explain ${topic} aloud`, detail: plan.interviewPrompt },
      }[chosen];
    return {
      id: randomUUID(),
      topic,
      title: specific?.title || generic,
      detail: specific?.detail || '',
      resources: plan?.resources || [],
      minutes,
      type: chosen,
      done: false,
    };
  };
  const result = [];
  for (let day = 0; day < days; day++) {
    const dateAt = new Date(today);
    dateAt.setUTCDate(today.getUTCDate() + day);
    let tasks = [];
    if (days <= 2 || day >= days - 2) {
      tasks = [
        {
          id: randomUUID(),
          topic: 'Priority review',
          title: 'Review your highest priority skills',
          minutes: Math.max(10, Math.round((dailyMinutes * 0.55) / 5) * 5),
          type: 'revise',
          done: false,
        },
        {
          id: randomUUID(),
          topic: 'Interview readiness',
          title: 'Complete a focused mock interview',
          minutes: Math.max(
            10,
            dailyMinutes - Math.max(10, Math.round((dailyMinutes * 0.55) / 5) * 5),
          ),
          type: 'mock-interview',
          done: false,
        },
      ];
    } else {
      const primary = topics[day % Math.max(1, topics.length)] || 'Role fundamentals';
      const secondary = topics[(day + 1) % Math.max(1, topics.length)] || primary;
      const firstWeight = weaknesses[primary] ?? 0.5;
      const secondWeight = weaknesses[secondary] ?? 0.5;
      const firstMinutes = Math.max(
        10,
        Math.min(
          dailyMinutes - 10,
          Math.round((dailyMinutes * firstWeight) / (firstWeight + secondWeight || 1) / 5) * 5,
        ),
      );
      tasks = [
        allocate(day, primary, firstMinutes),
        allocate(day + 1, secondary, dailyMinutes - firstMinutes),
      ];
    }
    result.push({ date: dayKey(dateAt), tasks });
  }
  return result;
}
export function weaknessScore({
  quizAccuracy = 0.5,
  interviewScore = 0.5,
  jdImportance = 0.5,
  profileGap = 1,
}) {
  return Number(
    (
      0.35 * (1 - quizAccuracy) +
      0.3 * (1 - interviewScore) +
      0.2 * jdImportance +
      0.15 * profileGap
    ).toFixed(3),
  );
}
async function gatherWeakness(userId, jd, profile) {
  const skills = jd.parsed.mustHaveSkills || [];
  const own = new Set(
    [
      ...(profile?.skills?.technical || []),
      ...(profile?.skills?.soft || []),
      ...(profile?.projects || []).flatMap((p) => p.techStack || []),
    ].map(normalized),
  );
  const quizzes = await QuizAttempt.find({ userId, jdId: jd._id, submittedAt: { $ne: null } })
    .populate('items.questionId', 'topic tags')
    .lean();
  const interviews = await InterviewSession.find({ userId, jdId: jd._id, status: 'completed' })
    .select('report')
    .lean();
  const scores = {};
  for (const skill of skills) {
    const quizItems = quizzes
      .flatMap((a) => a.items)
      .filter((i) => {
        const topic = normalized(i.questionId?.topic);
        return (
          topic.includes(normalized(skill)) ||
          normalized(skill).includes(topic) ||
          (i.questionId?.tags || []).some(
            (t) =>
              normalized(t).includes(normalized(skill)) ||
              normalized(skill).includes(normalized(t)),
          )
        );
      });
    const quizAcc = quizItems.length
      ? quizItems.filter((i) => i.correct).length / quizItems.length
      : 0.5;
    const interviewScores = interviews
      .flatMap((i) => Object.entries(i.report?.topicBreakdown || {}))
      .filter(
        ([topic]) =>
          normalized(topic).includes(normalized(skill)) ||
          normalized(skill).includes(normalized(topic)),
      )
      .map(([, score]) => score / 10);
    const interviewScore = interviewScores.length
      ? interviewScores.reduce((a, b) => a + b, 0) / interviewScores.length
      : 0.5;
    const importance = skills.length ? 1 - skills.indexOf(skill) / Math.max(1, skills.length) : 0.5;
    const profileGap = own.has(normalized(skill)) ? 0 : 1;
    scores[skill] = weaknessScore({
      quizAccuracy: quizAcc,
      interviewScore,
      jdImportance: importance,
      profileGap,
    });
  }
  return scores;
}
const topicPlanSchema = z.object({
  topics: z
    .array(
      z.object({
        topic: z.string().min(1).max(80).describe('Exactly one of the skill names given.'),
        subtopics: z
          .array(
            z.object({
              name: z.string().min(3).max(80),
              goal: z.string().min(10).max(200).describe('What the student should be able to do.'),
            }),
          )
          .min(3)
          .max(8)
          .describe('Ordered from fundamentals to advanced.'),
        practice: z.string().min(10).max(200).describe('A concrete practice exercise.'),
        buildTask: z
          .string()
          .min(10)
          .max(240)
          .describe('A small build task doable in one session.'),
        interviewPrompt: z
          .string()
          .min(10)
          .max(240)
          .describe('An interview question to answer out loud.'),
        resources: z
          .array(z.string().min(3).max(120))
          .min(1)
          .max(4)
          .describe(
            'Named resources such as an official documentation section or a well-known book. No URLs.',
          ),
      }),
    )
    .max(15),
});
const MAX_PLANNED_TOPICS = 12;
async function planTopics(jd, skills) {
  const topics = skills.slice(0, MAX_PLANNED_TOPICS);
  if (!topics.length) return { plans: {}, ai: null };
  const { data, ai } = await generateWithFallback(
    {
      task: 'roadmap_topics',
      system:
        'You design focused interview-preparation study plans for students. For each skill, break it into subtopics that interviewers for this role commonly probe, from fundamentals to advanced, with concrete exercises. Recommend only real, well-known resources by name and never output URLs.',
      prompt: `Role: ${jd.roleTitle} (${jd.parsed.seniority || 'unspecified'} level)
Responsibilities: ${(jd.parsed.responsibilities || []).slice(0, 5).join(' | ') || 'n/a'}
Plan each of these skills: ${topics.join(', ')}`,
      schema: topicPlanSchema,
      temperature: 0.3,
      // Up to 12 skills with 3-8 subtopics each: as long as a quiz, so allow the same room.
      maxTokens: 12000,
    },
    { topics: [] },
  );
  const wanted = new Map(topics.map((t) => [normalized(t), t]));
  const plans = {};
  for (const plan of data.topics) {
    const key = normalized(plan.topic);
    if (wanted.has(key)) plans[key] = { ...plan, topic: wanted.get(key) };
  }
  return { plans, ai };
}
export async function generate(
  userId,
  { jdId, recruitmentDate, hoursPerDay, timezoneOffset = 0, reusePlans = null },
) {
  const jd = await JobDescription.findOne({ _id: jdId, userId });
  if (!jd) throw err(404, 'NOT_FOUND', 'Job description not found');
  const profile = await Profile.findOne({ userId }).lean();
  const weaknesses = await gatherWeakness(userId, jd, profile);
  const skills = jd.parsed.mustHaveSkills || [];
  // Practice-driven recomputes reuse the saved plan; only an explicit generate spends an AI call.
  let plans = Object.fromEntries(
    (reusePlans?.plans || []).map((plan) => [normalized(plan.topic), plan]),
  );
  let planSource = reusePlans?.source || null;
  if (!reusePlans) {
    const result = await planTopics(jd, skills);
    plans = result.plans;
    planSource = result.ai;
  }
  const due = typeof recruitmentDate === 'string' ? recruitmentDate : dayKey(recruitmentDate);
  const days = buildDays({
    date: new Date(`${due}T00:00:00Z`),
    today: new Date(`${localDay(timezoneOffset)}T00:00:00Z`),
    maxDays: MAX_PLAN_DAYS,
    skills,
    hours: hoursPerDay,
    weaknesses,
    plans,
  });
  const roadmap = await Roadmap.findOneAndUpdate(
    { userId, jdId },
    {
      userId,
      jdId,
      recruitmentDate: new Date(`${due}T00:00:00Z`),
      hoursPerDay,
      timezoneOffset,
      days,
      weaknessScores: weaknesses,
      // Stored as an array: skill names such as Node.js are unsafe as Mongo object keys.
      topicPlans: Object.values(plans),
      planSource,
    },
    { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true },
  );
  return roadmap.toObject();
}
export async function getForJd(userId, jdId) {
  return Roadmap.findOne({ userId, jdId }).lean();
}
export async function recomputeForTarget(userId, jdId) {
  const roadmap = await Roadmap.findOne({ userId, jdId }).select('_id').lean();
  if (!roadmap) return null;
  try {
    return await recompute(userId, String(roadmap._id));
  } catch (error) {
    console.error('Roadmap refresh failed after new practice', error);
    return null;
  }
}
export async function updateTask(userId, id, taskId, done) {
  const roadmap = await Roadmap.findOne({ _id: id, userId });
  if (!roadmap) return null;
  let found = false;
  for (const day of roadmap.days) {
    const task = day.tasks.find((x) => x.id === taskId);
    if (task) {
      task.done = done;
      found = true;
      break;
    }
  }
  if (!found) throw err(404, 'TASK_NOT_FOUND', 'Roadmap task not found');
  await roadmap.save();
  return roadmap.toObject();
}
export async function recompute(userId, id) {
  const old = await Roadmap.findOne({ _id: id, userId }).lean();
  if (!old) return null;
  const fresh = await generate(userId, {
    jdId: String(old.jdId),
    recruitmentDate: old.recruitmentDate,
    hoursPerDay: old.hoursPerDay,
    timezoneOffset: old.timezoneOffset || 0,
    reusePlans: {
      plans: Array.isArray(old.topicPlans) ? old.topicPlans : [],
      source: old.planSource || null,
    },
  });
  const today = localDay(old.timezoneOffset || 0);
  // Past days are history: keep them exactly as the student left them.
  const pastDays = old.days.filter((d) => d.date < today);
  const upcoming = fresh.days.filter((d) => d.date >= today);
  for (const day of upcoming) {
    const prior = old.days.find((d) => d.date === day.date);
    if (!prior) continue;
    const used = new Set();
    for (const task of day.tasks) {
      const match = prior.tasks.find(
        (t) => !used.has(t.id) && t.topic === task.topic && t.type === task.type,
      );
      if (match) {
        used.add(match.id);
        task.done = match.done;
      }
    }
    // Never drop work the student already completed, even if priorities changed.
    for (const t of prior.tasks) if (t.done && !used.has(t.id)) day.tasks.push(t);
  }
  const saved = await Roadmap.findOneAndUpdate(
    { _id: fresh._id },
    { $set: { days: [...pastDays, ...upcoming] } },
    { new: true },
  );
  return saved.toObject();
}
