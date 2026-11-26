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
  it('registers, then authenticates the user', async () => {
    const result = await request(app)
      .post('/api/auth/register')
      .send({ email: 'a@example.com', password: 'secret123', name: 'Ada' });
    expect(result.status).toBe(201);
    expect(result.body.token).toBeTruthy();
    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${result.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('a@example.com');
  });
  it('rejects invalid registration data', async () => {
    expect((await request(app).post('/api/auth/register').send({ email: 'nope' })).status).toBe(
      400,
    );
  });
});
