import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { Question } from '../models/Question.js';
import { makeQuestionBank, makeInterviewBank } from './questionBank.js';
async function seed() {
  await connectDB();
  const bank = [...makeQuestionBank(), ...makeInterviewBank()];
  const ops = bank.map((q) => ({
    updateOne: { filter: { text: q.text }, update: { $set: q }, upsert: true },
  }));
  if (ops.length) await Question.bulkWrite(ops, { ordered: false });
  const mcqCounts = ['OS', 'DBMS', 'OOPs', 'CN']
    .map((s) => `${s}: ${bank.filter((q) => q.subject === s && q.type === 'mcq').length}`)
    .join(', ');
  console.log(
    `Seeded ${bank.length} question records (MCQs — ${mcqCounts}; ${bank.filter((q) => q.type === 'conceptual').length} conceptual questions).`,
  );
  for (const subject of ['OS', 'DBMS', 'OOPs', 'CN']) {
    const count = await Question.countDocuments({ subject, type: 'mcq' });
    if (count < 60) throw new Error(`${subject} expected at least 60 MCQs, got ${count}`);
  }
  await mongoose.disconnect();
}
seed().catch(async (e) => {
  console.error('Seeding failed', e);
  await mongoose.disconnect();
  process.exit(1);
});
