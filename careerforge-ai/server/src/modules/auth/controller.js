import * as service from './service.js';
import { registerSchema, loginSchema } from './schema.js';
const parse = (schema, body) => {
  const r = schema.safeParse(body);
  if (!r.success) {
    const e = new Error('Invalid request');
    e.status = 400;
    e.code = 'VALIDATION_ERROR';
    e.details = r.error.flatten();
    throw e;
  }
  return r.data;
};
export const register = async (req, res) =>
  res.status(201).json(await service.register(parse(registerSchema, req.body)));
export const login = async (req, res) =>
  res.json(await service.login(parse(loginSchema, req.body)));
