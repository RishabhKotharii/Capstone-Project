import { Profile } from '../../models/Profile.js';
import { canonicalizeSkills } from '../../services/nlp/skills.js';
export async function getProfile(userId) {
  return (
    (await Profile.findOne({ userId }).lean()) || {
      personal: {},
      education: [],
      skills: { technical: [], soft: [] },
      projects: [],
      achievements: [],
      experience: [],
      interests: [],
      hobbies: [],
    }
  );
}
export async function saveProfile(userId, data) {
  // Store skills under their canonical names so they match JD skills ("reactjs" -> "React").
  const [technical, soft, ...stacks] = await Promise.all([
    canonicalizeSkills(data.skills.technical),
    canonicalizeSkills(data.skills.soft),
    ...data.projects.map((p) => canonicalizeSkills(p.techStack)),
  ]);
  const normalized = {
    ...data,
    skills: { technical, soft },
    projects: data.projects.map((p, i) => ({ ...p, techStack: stacks[i] })),
  };
  return Profile.findOneAndUpdate(
    { userId },
    { $set: { ...normalized, userId } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  ).lean();
}
