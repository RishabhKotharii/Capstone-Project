import { JobDescription } from '../../models/JobDescription.js';
import { Profile } from '../../models/Profile.js';
import { Resume } from '../../models/Resume.js';
const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9+#]/g, '');
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function coverage(skills, jdSkills) {
  if (!jdSkills.length) return 0;
  const own = new Set(skills.map(norm));
  return Math.round((jdSkills.filter((s) => own.has(norm(s))).length / jdSkills.length) * 100);
}
const profileFacts = (p) =>
  [
    ...(p.achievements || []),
    ...(p.experience || []).map((x) => `${x.title} ${x.company} ${x.description}`),
    ...(p.projects || []).map(
      (x) => `${x.title} ${x.description} ${(x.techStack || []).join(' ')}`,
    ),
    ...(p.education || []).map((x) => `${x.degree} ${x.field} ${x.school}`),
  ]
    .join(' ')
    .toLowerCase();
export async function generate(userId, jdId) {
  const [jd, profile] = await Promise.all([
    JobDescription.findOne({ _id: jdId, userId }).lean(),
    Profile.findOne({ userId }).lean(),
  ]);
  if (!jd) {
    const e = new Error('Job description not found');
    e.status = 404;
    e.code = 'NOT_FOUND';
    throw e;
  }
  const p = profile || {
    personal: {},
    skills: { technical: [], soft: [] },
    projects: [],
    experience: [],
    education: [],
    achievements: [],
  };
  const jdSkills = jd.parsed.mustHaveSkills || [];
  const baseSkills = [...(p.skills?.technical || []), ...(p.skills?.soft || [])];
  const allSkills = [
    ...new Set([...baseSkills, ...(p.projects || []).flatMap((x) => x.techStack || [])]),
  ];
  const before = coverage(baseSkills, jdSkills);
  const after = jdSkills.length
    ? Math.round(
        (jdSkills.filter(
          (skill) =>
            allSkills.some((own) => norm(own) === norm(skill)) ||
            profileFacts(p).includes(norm(skill)),
        ).length /
          jdSkills.length) *
          100,
      )
    : 100;
  const skillOrder = [...allSkills].sort((a, b) => {
    const ai = jdSkills.findIndex((s) => norm(s) === norm(a)),
      bi = jdSkills.findIndex((s) => norm(s) === norm(b));
    return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
  });
  const content = {
    name: p.personal?.name || '',
    contact: {
      email: p.personal?.email || '',
      phone: p.personal?.phone || '',
      location: p.personal?.location || '',
      linkedin: p.personal?.linkedin || '',
      github: p.personal?.github || '',
      website: p.personal?.website || '',
    },
    summary: p.personal?.summary || '',
    skills: skillOrder,
    education: p.education || [],
    projects: p.projects || [],
    experience: p.experience || [],
    achievements: p.achievements || [],
    interests: p.interests || [],
    targetRole: jd.roleTitle,
    targetCompany: jd.company,
  };
  // Every rendered fact is copied from the saved profile. Tailoring only reorders matching skills and sections.
  return Resume.create({ userId, jdId, content, matchScoreBefore: before, matchScoreAfter: after });
}
export const getResume = (userId, id) =>
  Resume.findOne({ _id: id, userId }).populate('jdId', 'company roleTitle').lean();

export function evaluateResumeText(text, jd) {
  const requiredSkills = jd.parsed?.mustHaveSkills || [];
  const missingSkills = [];
  const matchedSkills = [];
  for (const skill of requiredSkills) {
    const phrase = String(skill).trim().split(/\s+/).map(escapeRegex).join('\\s+');
    const pattern = new RegExp(`(?:^|[^a-z0-9+#])${phrase}(?=$|[^a-z0-9+#])`, 'i');
    (pattern.test(text) ? matchedSkills : missingSkills).push(skill);
  }
  const sections = {
    skills: /\bskills?\b/i.test(text),
    experience: /\b(experience|employment|work history)\b/i.test(text),
    education: /\b(education|academic background)\b/i.test(text),
    projects: /\bprojects?\b/i.test(text),
  };
  const matchScore = requiredSkills.length
    ? Math.round((matchedSkills.length / requiredSkills.length) * 100)
    : null;
  const suggestions = [];
  if (!requiredSkills.length)
    suggestions.push(
      'No must-have skills were extracted from this job description, so keyword matching is unavailable.',
    );
  else if (missingSkills.length)
    suggestions.push(
      `If accurate for your experience, make evidence of these JD skills easier to find: ${missingSkills.slice(0, 8).join(', ')}.`,
    );
  if (!sections.experience)
    suggestions.push(
      'Add a clearly labeled Experience section if you have relevant work, internship, or volunteer experience.',
    );
  if (!sections.skills)
    suggestions.push(
      'Add a clearly labeled Skills section with the relevant tools and technologies you can support with examples.',
    );
  if (!suggestions.length)
    suggestions.push(
      'The resume contains the listed required skills and common resume sections. Review each bullet for clear, truthful evidence and measurable outcomes.',
    );
  return {
    matchScore,
    requiredSkillCount: requiredSkills.length,
    matchedSkills,
    missingSkills,
    sections,
    suggestions,
  };
}

export async function evaluateUploadedResume(userId, jdId, text) {
  const jd = await JobDescription.findOne({ _id: jdId, userId }).lean();
  if (!jd) {
    const e = new Error('Job description not found');
    e.status = 404;
    e.code = 'NOT_FOUND';
    throw e;
  }
  return {
    roleTitle: jd.roleTitle,
    company: jd.company,
    ...evaluateResumeText(text, jd),
    note: 'This is a keyword and section heuristic based on the saved job description, not a guarantee of how an employer’s ATS will rank the resume.',
  };
}
