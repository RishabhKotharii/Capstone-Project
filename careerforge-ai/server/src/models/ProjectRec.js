import mongoose from 'mongoose';
const projectSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    summary: { type: String, required: true },
    techStack: [String],
    features: [String],
    resumeBullet: { type: String, required: true },
    skillsCovered: [String],
    whyItHelps: { type: String, default: '' },
    estimatedWeeks: { type: Number, default: null },
    difficulty: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced'],
      default: 'intermediate',
    },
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
    missingSkills: [String],
    projects: [projectSchema],
    ai: {
      source: { type: String, enum: ['ai', 'fallback'], default: 'fallback' },
      code: String,
      message: String,
      model: String,
    },
  },
  { timestamps: true },
);
schema.index({ userId: 1, jdId: 1 }, { unique: true });
export const ProjectRec = mongoose.model('ProjectRec', schema);
