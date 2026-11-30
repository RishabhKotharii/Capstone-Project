import { JobDescription } from '../../models/JobDescription.js';
import { Profile } from '../../models/Profile.js';
import { Resume } from '../../models/Resume.js';
import { Roadmap } from '../../models/Roadmap.js';
import { ProjectRec } from '../../models/ProjectRec.js';
import { InterviewSession } from '../../models/InterviewSession.js';
import { QuizAttempt } from '../../models/QuizAttempt.js';
import { analyze as analyzeRole, saved as savedRoleFit } from '../rolefit/service.js';
export async function getDashboard(userId, jdId) {
  const jd = await JobDescription.findOne({ _id: jdId, userId }).select('-rawText').lean();
  if (!jd) return null;
  const [profile, resume, roadmap, projects, quizzes, interviews, roleFit] = await Promise.all([
    Profile.findOne({ userId }).lean(),
    Resume.findOne({ userId, jdId }).sort({ createdAt: -1 }).lean(),
    Roadmap.findOne({ userId, jdId }).lean(),
    ProjectRec.findOne({ userId, jdId }).lean(),
    QuizAttempt.find({ userId, jdId, submittedAt: { $ne: null } })
      .sort({ submittedAt: -1 })
      .limit(5)
      .select('subject score submittedAt')
      .lean(),
    InterviewSession.find({ userId, jdId })
      .sort({ startedAt: -1 })
      .limit(5)
      .select('status overallScore startedAt completedAt report')
      .lean(),
    // Show the last full analysis if there is one; otherwise a coverage-only score (no AI call).
    savedRoleFit(userId, jdId).then((fit) => fit || analyzeRole(userId, jdId, { insights: false })),
  ]);
  const allTasks = roadmap?.days?.flatMap((d) => d.tasks) || [];
  const done = allTasks.filter((t) => t.done).length;
  const skillSet = new Set(
    [
      ...(profile?.skills?.technical || []),
      ...(profile?.skills?.soft || []),
      ...(profile?.projects || []).flatMap((p) => p.techStack || []),
    ].map((s) => s.toLowerCase()),
  );
  const required = jd.parsed.mustHaveSkills || [];
  return {
    dashboard: {
      jd: {
        id: jd._id,
        company: jd.company,
        roleTitle: jd.roleTitle,
        seniority: jd.parsed.seniority,
        skills: required,
      },
      profile: {
        exists: Boolean(profile),
        matchedSkills: required.filter((s) => skillSet.has(s.toLowerCase())).length,
        totalSkills: required.length,
      },
      roleFit,
      resume: resume
        ? {
            id: resume._id,
            matchScoreBefore: resume.matchScoreBefore,
            matchScoreAfter: resume.matchScoreAfter,
          }
        : null,
      roadmap: roadmap
        ? {
            id: roadmap._id,
            recruitmentDate: roadmap.recruitmentDate,
            totalTasks: allTasks.length,
            doneTasks: done,
            progress: allTasks.length ? Math.round((done / allTasks.length) * 100) : 0,
            nextTasks: roadmap.days
              .flatMap((d) => d.tasks.filter((t) => !t.done).map((t) => ({ ...t, date: d.date })))
              .slice(0, 4),
          }
        : null,
      projectCount: projects?.projects?.length || 0,
      quiz: { attemptCount: quizzes.length, recent: quizzes },
      interviews: {
        count: interviews.length,
        completed: interviews.filter((i) => i.status === 'completed').length,
        latest: interviews[0] || null,
      },
    },
  };
}
