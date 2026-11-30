import { describe, it, expect } from '@jest/globals';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { app } from '../index.js';
let mongo;
beforeAll(async () => {
  mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  process.env.MONGODB_URI = mongo.getUri();
  await mongoose.connect(mongo.getUri());
}, 30000);
afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
afterEach(async () => {
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
});
describe('auth routes', () => {
  it('registers, signs in, and rejects duplicates and wrong passwords with codes', async () => {
    const user = { email: 'a@example.com', password: 'secret123', name: 'Ada' };
    const result = await request(app).post('/api/auth/register').send(user);
    expect(result.status).toBe(201);
    expect(result.body.token).toBeTruthy();
    const profile = await request(app)
      .get('/api/profile')
      .set('Authorization', `Bearer ${result.body.token}`);
    expect(profile.status).toBe(200);
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'A@example.com', password: 'secret123' });
    expect(login.body.user.email).toBe('a@example.com');
    const dup = await request(app).post('/api/auth/register').send(user);
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('EMAIL_TAKEN');
    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ email: 'a@example.com', password: 'nope-nope' });
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');
  });
  it('rejects invalid registration data', async () => {
    expect((await request(app).post('/api/auth/register').send({ email: 'nope' })).status).toBe(
      400,
    );
  });
});
