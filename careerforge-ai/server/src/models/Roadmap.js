import mongoose from 'mongoose';
const taskSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    topic: { type: String, default: 'General' },
    title: { type: String, required: true },
    minutes: { type: Number, min: 5, required: true },
    type: {
      type: String,
      enum: ['revise', 'quiz', 'mock-interview', 'project', 'resume'],
      required: true,
    },
    detail: { type: String, default: '' },
    resources: { type: [String], default: [] },
    done: { type: Boolean, default: false },
  },
  { _id: false },
);
const daySchema = new mongoose.Schema(
  { date: { type: String, required: true }, tasks: [taskSchema] },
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
    recruitmentDate: { type: Date, required: true },
    hoursPerDay: { type: Number, min: 1, max: 12, required: true },
    timezoneOffset: { type: Number, default: 0 },
    days: [daySchema],
    weaknessScores: { type: mongoose.Schema.Types.Mixed, default: {} },
    topicPlans: { type: [mongoose.Schema.Types.Mixed], default: [] },
    planSource: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true },
);
schema.index({ userId: 1, jdId: 1 }, { unique: true });
export const Roadmap = mongoose.model('Roadmap', schema);
