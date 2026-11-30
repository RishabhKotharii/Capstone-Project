import mongoose from 'mongoose';
import { env } from './env.js';
import { Question } from '../models/Question.js';
export async function connectDB() {
  await mongoose.connect(env.MONGODB_URI);
  console.info('MongoDB connected');
  // Questions moved from a global unique text index to a per-owner one; drop the stale index.
  try {
    await Question.syncIndexes();
  } catch (error) {
    console.error('Question index sync failed', error);
  }
}
