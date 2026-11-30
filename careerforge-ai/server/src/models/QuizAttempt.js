import mongoose from 'mongoose';
const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    jdId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobDescription',
      required: true,
      index: true,
    },
    subject: { type: String, required: true, enum: ['OS', 'DBMS', 'OOPs', 'CN', 'ROLE'] },
    items: [
      {
        questionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true },
        chosen: { type: Number, default: null },
        correct: { type: Boolean, default: false },
      },
    ],
    score: { type: Number, default: null },
    difficulty: { type: String, default: 'medium' },
    generatedAt: { type: Date, default: Date.now },
    submittedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
export const QuizAttempt = mongoose.model('QuizAttempt', schema);
