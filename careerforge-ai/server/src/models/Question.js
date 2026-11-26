import mongoose from 'mongoose';
const schema = new mongoose.Schema(
  {
    subject: { type: String, required: true, index: true },
    topic: { type: String, required: true },
    difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
    type: { type: String, enum: ['mcq', 'conceptual'], required: true },
    text: { type: String, required: true, unique: true },
    options: { type: [String], default: [] },
    answer: { type: mongoose.Schema.Types.Mixed },
    tags: { type: [String], default: [], index: true },
  },
  { timestamps: true },
);
export const Question = mongoose.model('Question', schema);
