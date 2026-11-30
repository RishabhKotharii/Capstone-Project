import { describe, it, expect, beforeAll, afterAll, afterEach } from '@jest/globals';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { app } from '../index.js';
import { Question } from '../models/Question.js';
import { InterviewSession } from '../models/InterviewSession.js';
import { QuizAttempt } from '../models/QuizAttempt.js';
import { Roadmap } from '../models/Roadmap.js';
import { RoleFit } from '../models/RoleFit.js';
import { ensureQuestionBank } from '../seed/seedQuestions.js';

// NLP stand-in: finds React/Node.js in text and canonicalizes common aliases.
const aliases = { reactjs: 'React', 'react.js': 'React', node: 'Node.js', nodejs: 'Node.js' };
let mongo;
let fetchBefore;
beforeAll(async () => {
  mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  await mongoose.connect(mongo.getUri());
  await Question.syncIndexes();
  fetchBefore = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    const json = String(url).endsWith('/canonicalize')
      ? {
          skills: body.skills.map((s) => ({
            input: s,
            canonical: aliases[s.toLowerCase()] || null,
          })),
        }
      : { skills: ['React', 'Node.js'] };
    return new Response(JSON.stringify(json), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
}, 30000);
afterAll(async () => {
  globalThis.fetch = fetchBefore;
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
afterEach(async () => {
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
  await Question.syncIndexes();
});

async function setup() {
  await ensureQuestionBank();
  const reg = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Sam', email: 'sam@example.com', password: 'careerforge123' });
  const auth = { Authorization: `Bearer ${reg.body.token}` };
  const jd = await request(app)
    .post('/api/jd')
    .set(auth)
    .send({ roleTitle: 'Web Intern', text: 'Build React interfaces backed by Node.js APIs.' });
  return { auth, jdId: jd.body.jd._id };
}

describe('saved state, cleanup, and hardening', () => {
  it('reports database health', async () => {
    const r = await request(app).get('/health');
    expect(r.status).toBe(200);
    expect(r.body.database).toBe('ok');
  });

  it('seeds the shared bank once and only when incomplete', async () => {
    expect(await ensureQuestionBank()).toBe(true);
    expect(await ensureQuestionBank()).toBe(false);
    expect(await Question.countDocuments({ ownerId: null })).toBe(280);
  });

  it('stores profile skills under canonical names and reports field errors', async () => {
    const { auth, jdId } = await setup();
    const saved = await request(app)
      .put('/api/profile')
      .set(auth)
      .send({
        skills: { technical: ['reactjs', 'node', 'Rust'], soft: [] },
        projects: [{ title: 'Site', techStack: ['React.js'] }],
      });
    expect(saved.body.profile.skills.technical).toEqual(['React', 'Node.js', 'Rust']);
    expect(saved.body.profile.projects[0].techStack).toEqual(['React']);
    const fit = await request(app).post('/api/rolefit/analyze').set(auth).send({ jdId });
    expect(fit.body.analysis.matchedSkills).toEqual(['React', 'Node.js']);
    const bad = await request(app)
      .put('/api/profile')
      .set(auth)
      .send({ personal: { email: 'not-an-email' } });
    expect(bad.status).toBe(400);
    expect(bad.body.error.details.fields).toEqual([
      expect.objectContaining({ path: 'personal.email' }),
    ]);
  });

  it('reloads the latest resume, role fit, and project ideas for a role', async () => {
    const { auth, jdId } = await setup();
    for (const path of ['resume', 'rolefit', 'projects']) {
      const empty = await request(app).get(`/api/${path}/for-jd/${jdId}`).set(auth);
      expect(Object.values(empty.body)[0]).toBeNull();
    }
    await request(app).post('/api/resume/generate').set(auth).send({ jdId }).expect(201);
    const second = await request(app).post('/api/resume/generate').set(auth).send({ jdId });
    await request(app).post('/api/rolefit/analyze').set(auth).send({ jdId }).expect(200);
    await request(app).post('/api/projects/recommend').set(auth).send({ jdId }).expect(200);
    const resume = await request(app).get(`/api/resume/for-jd/${jdId}`).set(auth);
    expect(resume.body.resume._id).toBe(second.body.resume._id);
    const fit = await request(app).get(`/api/rolefit/for-jd/${jdId}`).set(auth);
    expect(fit.body.analysis).toMatchObject({
      roleTitle: 'Web Intern',
      missingSkills: ['React', 'Node.js'],
    });
    expect(fit.body.analysis.analyzedAt).toBeTruthy();
    const dash = await request(app).get(`/api/dashboard/${jdId}`).set(auth);
    expect(dash.body.dashboard.roleFit.analyzedAt).toBeTruthy();
    const ideas = await request(app).get(`/api/projects/for-jd/${jdId}`).set(auth);
    expect(ideas.body.recommendation.projects.length).toBeGreaterThanOrEqual(3);
  });

  it('resumes, discards, and lists interview sessions', async () => {
    const { auth, jdId } = await setup();
    const first = await request(app)
      .post('/api/interview/start')
      .set(auth)
      .send({ jdId, count: 1 });
    const active = await request(app).get(`/api/interview/active/${jdId}`).set(auth);
    expect(active.body.session).toMatchObject({ id: first.body.sessionId, answered: 0, total: 1 });
    await request(app).delete(`/api/interview/${first.body.sessionId}`).set(auth).expect(204);
    expect(
      (await request(app).get(`/api/interview/active/${jdId}`).set(auth)).body.session,
    ).toBeNull();

    const second = await request(app)
      .post('/api/interview/start')
      .set(auth)
      .send({ jdId, count: 1 });
    const next = await request(app).get(`/api/interview/${second.body.sessionId}/next`).set(auth);
    await request(app)
      .post(`/api/interview/${second.body.sessionId}/answer`)
      .set(auth)
      .send({
        questionId: next.body.question.id,
        transcript: 'React renders components from state and props, for example a list view.',
        durationSec: 20,
      })
      .expect(200);
    await request(app).delete(`/api/interview/${second.body.sessionId}`).set(auth).expect(404);
    const history = await request(app).get('/api/interview/history').query({ jdId }).set(auth);
    expect(history.body.sessions).toHaveLength(1);
    const report = await request(app)
      .get(`/api/interview/${second.body.sessionId}/report`)
      .set(auth);
    expect(report.body.questions[0].transcript).toMatch(/React renders/);
  });

  it("plans roadmaps on the student's calendar and rejects dates over 180 days", async () => {
    const { auth, jdId } = await setup();
    const day = (offsetDays, tz) =>
      new Date(Date.now() - tz * 60000 + offsetDays * 86400000).toISOString().slice(0, 10);
    const tz = -330; // India
    const r = await request(app)
      .post('/api/roadmap/generate')
      .set(auth)
      .send({ jdId, recruitmentDate: day(3, tz), hoursPerDay: 1, timezoneOffset: tz });
    expect(r.status).toBe(201);
    expect(r.body.roadmap.days.map((d) => d.date)).toEqual([day(0, tz), day(1, tz), day(2, tz)]);
    const far = await request(app)
      .post('/api/roadmap/generate')
      .set(auth)
      .send({ jdId, recruitmentDate: day(200, 0), hoursPerDay: 1 });
    expect(far.status).toBe(400);
    expect(far.body.error.message).toMatch(/180 days/);
  });

  it('deletes everything prepared for a role together with the role', async () => {
    const { auth, jdId } = await setup();
    await request(app).post('/api/interview/start').set(auth).send({ jdId, count: 1 });
    await request(app).post('/api/quiz/generate').set(auth).send({ jdId, subject: 'OS', n: 3 });
    await request(app).post('/api/rolefit/analyze').set(auth).send({ jdId });
    await request(app)
      .post('/api/roadmap/generate')
      .set(auth)
      .send({
        jdId,
        recruitmentDate: new Date(Date.now() + 5 * 86400000).toISOString(),
        hoursPerDay: 1,
      });
    await request(app).delete(`/api/jd/${jdId}`).set(auth).expect(204);
    for (const Model of [InterviewSession, QuizAttempt, Roadmap, RoleFit])
      expect(await Model.countDocuments({ jdId })).toBe(0);
  });
});
