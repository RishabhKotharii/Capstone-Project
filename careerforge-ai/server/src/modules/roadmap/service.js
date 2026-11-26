import { randomUUID } from 'node:crypto';
import { Roadmap } from '../../models/Roadmap.js';
import { JobDescription } from '../../models/JobDescription.js';
import { Profile } from '../../models/Profile.js';
import { QuizAttempt } from '../../models/QuizAttempt.js';
import { InterviewSession } from '../../models/InterviewSession.js';
const err = (status, code, message) => Object.assign(new Error(message), { status, code });
const dayKey = (d) => d.toISOString().slice(0, 10);
const normalized = (s) => String(s || '').toLowerCase();
export function buildDays({ date, skills, hours, weaknesses }) {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setUTCHours(0, 0, 0, 0);
  const days = Math.max(1, Math.min(90, Math.ceil((end - today) / 86400000)));
  const topics = [...skills].sort((a, b) => (weaknesses[b] || 0) - (weaknesses[a] || 0));
  const dailyMinutes = Math.round(hours * 60);
  const allocate = (idx, topic, minutes) => {
    const types = ['revise', 'quiz', 'project', 'resume', 'mock-interview'];
    const chosen = types[idx % types.length];
    return {
      id: randomUUID(),
      topic,
      title: `${{ revise: 'Review key ideas in', quiz: 'Practice questions on', project: 'Build a small feature using', resume: 'Map your experience to', 'mock-interview': 'Explain and defend' }[chosen]} ${topic}`,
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
export async function generate(userId, { jdId, recruitmentDate, hoursPerDay }) {
  const jd = await JobDescription.findOne({ _id: jdId, userId });
  if (!jd) throw err(404, 'NOT_FOUND', 'Job description not found');
  const profile = await Profile.findOne({ userId }).lean();
  const weaknesses = await gatherWeakness(userId, jd, profile);
  const days = buildDays({
    date: recruitmentDate,
    skills: jd.parsed.mustHaveSkills || [],
    hours: hoursPerDay,
    weaknesses,
  });
  const roadmap = await Roadmap.findOneAndUpdate(
    { userId, jdId },
    { userId, jdId, recruitmentDate, hoursPerDay, days, weaknessScores: weaknesses },
    { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true },
  );
  return roadmap.toObject();
}
export async function get(userId, id) {
  return Roadmap.findOne({ _id: id, userId }).lean();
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
  });
  const today = dayKey(new Date());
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
