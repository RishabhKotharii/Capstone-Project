import mongoose from 'mongoose';
const evaluation = new mongoose.Schema(
  {
    relevance: { type: Number, min: 0, max: 10 },
    accuracy: { type: Number, min: 0, max: 10 },
    depth: { type: Number, min: 0, max: 10 },
    clarity: { type: Number, min: 0, max: 10 },
    score: { type: Number, min: 0, max: 10 },
    strengths: [String],
    improvements: [String],
    idealAnswerOutline: [String],
  },
  { _id: false },
);
const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    jdId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobDescription',
      required: true,
      index: true,
    },
    questions: [
      {
        questionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Question' },
        text: { type: String, required: true },
        topic: { type: String, default: 'General' },
        source: { type: String, enum: ['seed', 'llm', 'profile-gap'], default: 'seed' },
        transcript: { type: String, default: '' },
        durationSec: { type: Number, default: 0 },
        evaluation: { type: evaluation, default: null },
        metrics: { wpm: { type: Number, default: 0 }, fillerCount: { type: Number, default: 0 } },
        answeredAt: { type: Date, default: null },
      },
    ],
    overallScore: { type: Number, default: null },
    report: { type: mongoose.Schema.Types.Mixed, default: null },
    status: { type: String, enum: ['active', 'completed'], default: 'active' },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
export const InterviewSession = mongoose.model('InterviewSession', schema);
