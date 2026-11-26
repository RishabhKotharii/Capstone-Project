import mongoose from 'mongoose';
const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    company: { type: String, default: '' },
    roleTitle: { type: String, default: 'Untitled role' },
    rawText: { type: String, required: true },
    parsed: {
      mustHaveSkills: [String],
      niceToHaveSkills: [String],
      responsibilities: [String],
      keywords: [String],
      seniority: { type: String, default: 'unspecified' },
    },
    embedding: [Number],
  },
  { timestamps: true },
);
export const JobDescription = mongoose.model('JobDescription', schema);
