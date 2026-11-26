import { JobDescription } from '../../models/JobDescription.js';
import { Profile } from '../../models/Profile.js';
import { generateJSON } from '../../services/ai/llm.js';
import { vectorStore } from '../../services/vector/vectorStore.js';
import { insightSchema } from './schema.js';
const err = (status, code, message) => Object.assign(new Error(message), { status, code });
export const roleFitScore = (similarity, coverage) =>
  Math.round((0.6 * similarity + 0.4 * coverage) * 100);
export const skillCoverage = (required, available) => {
  const own = new Set(available.map((s) => s.trim().toLowerCase()));
  return required.length
    ? required.filter((s) => own.has(s.trim().toLowerCase())).length / required.length
    : 0;
};
export async function analyze(userId, jdId) {
  const [jd, profile] = await Promise.all([
    JobDescription.findOne({ _id: jdId, userId }).lean(),
    Profile.findOne({ userId }).lean(),
  ]);
  if (!jd) throw err(404, 'NOT_FOUND', 'Job description not found');
  const technical = profile?.skills?.technical || [],
    soft = profile?.skills?.soft || [],
    projectSkills = (profile?.projects || []).flatMap((p) => p.techStack || []);
  const all = [...technical, ...soft, ...projectSkills];
  const have = new Set(all.map((s) => s.trim().toLowerCase()));
  const skills = jd.parsed.mustHaveSkills || [];
  const matches = skills.filter((s) => have.has(s.trim().toLowerCase()));
  const missing = skills.filter((s) => !have.has(s.trim().toLowerCase()));
  const coverage = skillCoverage(skills, all);
  const profileText = [
    profile?.personal?.summary,
    ...technical,
    ...soft,
    ...projectSkills,
    ...(profile?.interests || []),
    ...(profile?.hobbies || []),
  ]
    .filter(Boolean)
    .join(' ');
  const similarity = await vectorStore.roleSimilarity({ jd, profileText });
  const score = roleFitScore(similarity, coverage);
  const fallback = {
    interestAlignment: (profile?.interests || []).length
      ? `Your listed interests (${profile.interests.join(', ')}) provide context, but compare them with the day-to-day work described in this role.`
      : 'Add career interests to your profile to get a more specific interest comparison.',
    strengths: [
      ...(matches.length
        ? [`Your profile covers ${matches.length} of ${skills.length} listed required skills.`]
        : []),
      ...(technical.length ? [`You have listed ${technical.length} technical skills.`] : []),
    ].slice(0, 5),
    risks: missing.length
      ? missing.slice(0, 5).map((s) => `The profile does not yet show evidence of ${s}.`)
      : [
          'No listed required skills are missing from your profile; validate proficiency with examples.',
        ],
    careerScope:
      'This is an indicative role-fit summary based on your profile and the supplied job description, not live market data.',
    growth: missing.slice(0, 4).map((s) => `Build and document practical experience with ${s}.`),
  };
  let insights = fallback;
  try {
    insights = await generateJSON({
      system:
        'Return structured career guidance based only on the supplied profile and job description. Do not invent candidate experience. State career outlook as indicative model knowledge, not live market data.',
      prompt: `Role: ${jd.roleTitle}
Job description: ${(jd.rawText || '').slice(0, 5000)}
Profile skills: ${all.join(', ')}
Interests: ${(profile?.interests || []).join(', ')}
Skill matches: ${matches.join(', ')}
Skill gaps: ${missing.join(', ')}`,
      schema: insightSchema,
      mockValue: fallback,
      temperature: 0.2,
    });
  } catch {}
  return {
    jdId,
    roleTitle: jd.roleTitle,
    score,
    embeddingSimilarity: Number(similarity.toFixed(3)),
    skillCoverage: Number(coverage.toFixed(3)),
    matchedSkills: matches,
    missingSkills: missing,
    ...insights,
    disclaimer:
      'Indicative; based on model knowledge and the provided job description, not live market data.',
  };
}
