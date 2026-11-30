import mongoose from 'mongoose';
const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    jdId: { type: mongoose.Schema.Types.ObjectId, ref: 'JobDescription', required: true },
    content: { type: mongoose.Schema.Types.Mixed, required: true },
    matchScoreBefore: { type: Number, required: true },
    matchScoreAfter: { type: Number, required: true },
    tailoring: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true },
);
export const Resume = mongoose.model('Resume', schema);
