import mongoose from 'mongoose';
const schema = new mongoose.Schema(
  {
    key: { type: String, unique: true, required: true },
    response: { type: mongoose.Schema.Types.Mixed, required: true },
    createdAt: { type: Date, default: Date.now, expires: 2592000 },
  },
  { versionKey: false },
);
export const LlmCache = mongoose.models.LlmCache || mongoose.model('LlmCache', schema);
