import mongoose from 'mongoose';
const schema = new mongoose.Schema(
  {
    subject: { type: String, required: true, index: true },
    topic: { type: String, required: true },
    difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
    type: { type: String, enum: ['mcq', 'conceptual'], required: true },
    text: { type: String, required: true },
    options: { type: [String], default: [] },
    answer: { type: mongoose.Schema.Types.Mixed },
    tags: { type: [String], default: [], index: true },
    explanation: { type: String, default: '' },
    // null = shared seeded bank; otherwise an AI-generated question visible only to its owner.
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    origin: { type: String, enum: ['seed', 'ai'], default: 'seed' },
  },
  { timestamps: true },
);
schema.index({ ownerId: 1, text: 1 }, { unique: true });
export const Question = mongoose.model('Question', schema);
