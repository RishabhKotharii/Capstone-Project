import { JobDescription } from '../../models/JobDescription.js';
import { Profile } from '../../models/Profile.js';
import { ProjectRec } from '../../models/ProjectRec.js';
import { generateJSON } from '../../services/ai/llm.js';
import { projectsSchema } from './schema.js';
const err = (status, code, message) => Object.assign(new Error(message), { status, code });
export async function recommend(userId, jdId) {
  const [jd, profile] = await Promise.all([
    JobDescription.findOne({ _id: jdId, userId }).lean(),
    Profile.findOne({ userId }).lean(),
  ]);
  if (!jd) throw err(404, 'NOT_FOUND', 'Job description not found');
  const skills = [
    ...(profile?.skills?.technical || []),
    ...(profile?.projects || []).flatMap((p) => p.techStack || []),
  ];
  const own = new Set(skills.map((x) => x.trim().toLowerCase()));
  const required = jd.parsed.mustHaveSkills || [];
  const missingSkills = required.filter((x) => !own.has(x.trim().toLowerCase()));
  const focus = missingSkills.length ? missingSkills : required.slice(0, 3);
  const fallback = {
    projects: focus.slice(0, 3).map((skill, i) => ({
      title: `${skill} ${['skills dashboard', 'practice service', 'learning project'][i % 3]}`,
      summary: `A portfolio project to demonstrate practical use of ${skill} in a small, testable application related to ${jd.roleTitle}.`,
      techStack: [skill, ...skills.slice(0, 2)].slice(0, 3),
      features: [
        `Implement a core workflow using ${skill}`,
        'Add validation, error handling, and automated tests',
        'Document design decisions and trade-offs',
      ],
      resumeBullet: `Planned project: build a ${jd.roleTitle}-focused application demonstrating ${skill}; add a measurable result after completing and validating the work.`,
      difficulty: i === 0 ? 'beginner' : i === 1 ? 'intermediate' : 'advanced',
    })),
  };
  while (fallback.projects.length < 3) {
    const topic = required[fallback.projects.length] || jd.roleTitle;
    fallback.projects.push({
      title: `${topic} portfolio capstone`,
      summary: `A scoped portfolio project that explores ${topic} concepts relevant to ${jd.roleTitle}.`,
      techStack: [topic],
      features: [`Build a working ${topic} feature`, 'Add automated tests and setup documentation'],
      resumeBullet: `Planned project: build and validate a portfolio application demonstrating ${topic}.`,
      difficulty: 'intermediate',
    });
  }
  let result = fallback;
  try {
    result = await generateJSON({
      system:
        'Suggest realistic portfolio project ideas that help a student demonstrate job requirements. Resume bullets are templates for future use and must be clearly marked as planned, never as completed achievements. Return JSON only.',
      prompt: `Target role: ${jd.roleTitle}
Required skills: ${required.join(', ')}
Profile and project skills: ${skills.join(', ')}
Missing skills: ${missingSkills.join(', ')}
Suggest 3 distinct projects. Each should include stack, 2-6 features, difficulty and a future resume-bullet template.`,
      schema: projectsSchema,
      mockValue: fallback,
      temperature: 0.35,
    });
  } catch {}
  const saved = await ProjectRec.findOneAndUpdate(
    { userId, jdId },
    { userId, jdId, missingSkills, projects: result.projects },
    { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true },
  );
  return saved.toObject();
}
