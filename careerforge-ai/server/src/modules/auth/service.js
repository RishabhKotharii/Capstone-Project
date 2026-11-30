import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../../models/User.js';
import { env } from '../../config/env.js';
const tokenFor = (user) =>
  jwt.sign({ sub: user.id, email: user.email }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });
export async function register(data) {
  const email = data.email.toLowerCase();
  if (await User.exists({ email })) {
    const e = new Error('Email is already registered');
    e.status = 409;
    e.code = 'EMAIL_TAKEN';
    throw e;
  }
  const user = await User.create({
    email,
    name: data.name,
    passwordHash: await bcrypt.hash(data.password, 12),
  });
  return { token: tokenFor(user), user: { id: user.id, email: user.email, name: user.name } };
}
export async function login(data) {
  const user = await User.findOne({ email: data.email.toLowerCase() });
  if (!user || !(await bcrypt.compare(data.password, user.passwordHash))) {
    const e = new Error('Email or password is incorrect');
    e.status = 401;
    e.code = 'INVALID_CREDENTIALS';
    throw e;
  }
  return { token: tokenFor(user), user: { id: user.id, email: user.email, name: user.name } };
}
