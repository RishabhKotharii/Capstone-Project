import { Profile } from '../../models/Profile.js';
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
  return Profile.findOneAndUpdate(
    { userId },
    { $set: { ...data, userId } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  ).lean();
}
