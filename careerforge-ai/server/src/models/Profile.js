import mongoose from 'mongoose';
const profileSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    personal: {
      name: String,
      email: String,
      phone: String,
      location: String,
      summary: String,
      linkedin: String,
      github: String,
      website: String,
    },
    education: [
      {
        school: String,
        degree: String,
        field: String,
        startDate: String,
        endDate: String,
        grade: String,
      },
    ],
    skills: { technical: [String], soft: [String] },
    projects: [{ title: String, description: String, techStack: [String], link: String }],
    achievements: [String],
    experience: [
      { company: String, title: String, description: String, startDate: String, endDate: String },
    ],
    interests: [String],
    hobbies: [String],
  },
  { timestamps: true },
);
export const Profile = mongoose.model('Profile', profileSchema);
