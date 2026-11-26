import { describe, it, expect, beforeAll, afterAll, afterEach } from '@jest/globals';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { app } from '../index.js';
let mongo;
let fetchBefore;
beforeAll(async () => {
  mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  await mongoose.connect(mongo.getUri());
  fetchBefore = globalThis.fetch;
}, 30000);
afterAll(async () => {
  globalThis.fetch = fetchBefore;
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
afterEach(async () => {
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
});
async function account() {
  const r = await request(app)
    .post('/api/auth/register')
    .send({ email: 'phase1@example.com', password: 'careerforge123', name: 'Taylor Example' });
  return r.body.token;
}
describe('Phase 1 profile, JD and resume journey', () => {
  it('saves profile facts, merges NLP skill hits, computes alignment and downloads a PDF', async () => {
    const token = await account();
    const auth = { Authorization: `Bearer ${token}` };
    const p = await request(app)
      .put('/api/profile')
      .set(auth)
      .send({
        personal: {
          name: 'Taylor Example',
          email: 'phase1@example.com',
          summary: 'Built a small API for a class project.',
        },
        skills: { technical: ['Node.js'], soft: ['Communication'] },
        projects: [
          {
            title: 'Inventory API',
            description: 'Built a REST API for a student project.',
            techStack: ['MongoDB'],
          },
        ],
      });
    expect(p.status).toBe(200);
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ skills: ['Node.js', 'MongoDB'] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    const j = await request(app).post('/api/jd').set(auth).send({
      company: 'Example Labs',
      roleTitle: 'Backend Intern',
      text: 'Build Node.js and MongoDB services. Collaborate with the platform team to ship APIs.',
    });
    expect(j.status).toBe(201);
    expect(j.body.jd.parsed.mustHaveSkills).toEqual(['Node.js', 'MongoDB']);
    const generated = await request(app)
      .post('/api/resume/generate')
      .set(auth)
      .send({ jdId: j.body.jd._id });
    expect(generated.status).toBe(201);
    expect(generated.body.resume.matchScoreBefore).toBe(50);
    expect(generated.body.resume.matchScoreAfter).toBe(100);
    expect(generated.body.resume.content.projects[0].title).toBe('Inventory API');
    const pdf = await request(app).get(`/api/resume/${generated.body.resume._id}/pdf`).set(auth);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect(pdf.body.subarray(0, 4).toString()).toBe('%PDF');
    const evaluation = await request(app)
      .post('/api/resume/evaluate-upload')
      .set(auth)
      .field('jdId', j.body.jd._id)
      .attach('file', pdf.body, {
        filename: 'candidate-resume.pdf',
        contentType: 'application/pdf',
      });
    expect(evaluation.status).toBe(200);
    expect(evaluation.body.evaluation).toMatchObject({
      matchScore: 100,
      matchedSkills: ['Node.js', 'MongoDB'],
      missingSkills: [],
    });
    const imported = await request(app)
      .post('/api/jd')
      .set(auth)
      .field('roleTitle', 'Imported Resume Role')
      .attach('file', pdf.body, { filename: 'resume.pdf', contentType: 'application/pdf' });
    expect(imported.status).toBe(201);
    expect(imported.body.jd.rawText).toContain('Taylor Example');
  });
  it('rejects a profile or JD request without a valid token', async () => {
    expect((await request(app).get('/api/profile')).status).toBe(401);
    expect((await request(app).post('/api/jd').send({ text: 'some text' })).status).toBe(401);
    expect((await request(app).post('/api/resume/evaluate-upload')).status).toBe(401);
  });
});
