import mongoose from 'mongoose';
// Latest role-fit analysis per user and target JD, so results survive navigation.
const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    jdId: { type: mongoose.Schema.Types.ObjectId, ref: 'JobDescription', required: true },
    analysis: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { timestamps: true },
);
schema.index({ userId: 1, jdId: 1 }, { unique: true });
export const RoleFit = mongoose.model('RoleFit', schema);
