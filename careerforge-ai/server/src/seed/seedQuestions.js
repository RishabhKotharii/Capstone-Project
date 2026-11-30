import { Question } from '../models/Question.js';
import { makeQuestionBank, makeInterviewBank } from './questionBank.js';
/** Upsert the shared practice bank. Safe to run repeatedly. */
export async function seedQuestionBank() {
  const bank = [...makeQuestionBank(), ...makeInterviewBank()];
  await Question.bulkWrite(
    bank.map((q) => ({
      updateOne: {
        filter: { text: q.text, ownerId: null },
        update: { $set: { ...q, ownerId: null, origin: 'seed' } },
        upsert: true,
      },
    })),
    { ordered: false },
  );
  return bank;
}
/** Seed on startup when the shared bank is missing or incomplete. */
export async function ensureQuestionBank() {
  const expected = makeQuestionBank().length + makeInterviewBank().length;
  const present = await Question.countDocuments({ ownerId: null });
  if (present >= expected) return false;
  await seedQuestionBank();
  console.info(`Seeded the shared question bank (${expected} questions).`);
  return true;
}
