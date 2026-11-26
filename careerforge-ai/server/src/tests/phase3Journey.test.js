import { describe, it, expect, beforeAll, afterAll, afterEach } from '@jest/globals';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { app } from '../index.js';
import { Question } from '../models/Question.js';
import { makeQuestionBank, makeInterviewBank } from '../seed/questionBank.js';
let mongo;
let fetchBefore;
beforeAll(async () => {
  mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  await mongoose.connect(mongo.getUri());
  fetchBefore = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ skills: ['Operating Systems', 'Processes', 'Node.js'] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
}, 30000);
afterAll(async () => {
  globalThis.fetch = fetchBefore;
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
afterEach(async () => {
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
});
async function createUser() {
  const result = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Taylor Student', email: 'phase3@example.com', password: 'careerforge123' });
  expect(result.status).toBe(201);
  return result.body.token;
}
describe('Phase 3 complete target-role journey', () => {
  it('creates practice data, generates a plan, and consolidates the target dashboard', async () => {
    await Question.insertMany([...makeQuestionBank(), ...makeInterviewBank()]);
    const token = await createUser();
    const auth = { Authorization: `Bearer ${token}` };
    const profile = await request(app)
      .put('/api/profile')
      .set(auth)
      .send({
        personal: {
          name: 'Taylor Student',
          summary: 'Student with a Node.js API project and an interest in operating systems.',
        },
        skills: { technical: ['Node.js'], soft: ['Communication'] },
        projects: [
          {
            title: 'Course API',
            description: 'Created a small learning API.',
            techStack: ['Node.js'],
          },
        ],
        interests: ['Systems engineering'],
      });
    expect(profile.status).toBe(200);
    const jd = await request(app).post('/api/jd').set(auth).send({
      company: 'Example Systems',
      roleTitle: 'Software Engineering Intern',
      text: 'Build Node.js services and understand operating systems and processes. Collaborate with engineers and test services.',
    });
    expect(jd.status).toBe(201);
    const jdId = jd.body.jd._id;
    const quiz = await request(app)
      .post('/api/quiz/generate')
      .set(auth)
      .send({ jdId, subject: 'OS', n: 5 });
    expect(quiz.status).toBe(201);
    expect(quiz.body.questions).toHaveLength(5);
    const bankQuestions = await Question.find({
      _id: { $in: quiz.body.questions.map((q) => q.id) },
    }).lean();
    const quizAnswers = quiz.body.questions.map((q) => ({
      questionId: q.id,
      chosen: bankQuestions.find((x) => String(x._id) === q.id).answer,
    }));
    const scored = await request(app)
      .post(`/api/quiz/${quiz.body.attemptId}/submit`)
      .set(auth)
      .send({ answers: quizAnswers });
    expect(scored.status).toBe(200);
    expect(scored.body.score).toBe(100);
    const stats = await request(app).get(`/api/quiz/stats?jdId=${jdId}`).set(auth);
    expect(stats.body.attemptCount).toBe(1);
    expect(stats.body.overallAccuracy).toBe(100);
    const roadmap = await request(app)
      .post('/api/roadmap/generate')
      .set(auth)
      .send({
        jdId,
        recruitmentDate: new Date(Date.now() + 5 * 86400000).toISOString(),
        hoursPerDay: 2,
      });
    expect(roadmap.status).toBe(201);
    expect(roadmap.body.roadmap.days.length).toBeGreaterThan(0);
    const firstTask = roadmap.body.roadmap.days[0].tasks[0];
    const checked = await request(app)
      .patch(`/api/roadmap/${roadmap.body.roadmap._id}/task/${firstTask.id}`)
      .set(auth)
      .send({ done: true });
    expect(checked.status).toBe(200);
    expect(checked.body.roadmap.days[0].tasks[0].done).toBe(true);
    const reopened = await request(app).get(`/api/roadmap/for-jd/${jdId}`).set(auth);
    expect(reopened.body.roadmap._id).toBe(roadmap.body.roadmap._id);
    const interview = await request(app)
      .post('/api/interview/start')
      .set(auth)
      .send({ jdId, count: 2, difficulty: 'medium' });
    expect(interview.status).toBe(201);
    for (let index = 0; index < 2; index++) {
      const next = await request(app)
        .get(`/api/interview/${interview.body.sessionId}/next`)
        .set(auth);
      expect(next.status).toBe(200);
      const answer = await request(app)
        .post(`/api/interview/${interview.body.sessionId}/answer`)
        .set(auth)
        .send({
          questionId: next.body.question.id,
          transcript:
            'Operating systems manage processes and memory. I would test the behavior with a small reproducible case.',
          durationSec: 30,
        });
      expect(answer.status).toBe(200);
    }
    const report = await request(app)
      .get(`/api/interview/${interview.body.sessionId}/report`)
      .set(auth);
    expect(report.body.status).toBe('completed');
    expect(report.body.report.answered).toBe(2);
    const fit = await request(app).post('/api/rolefit/analyze').set(auth).send({ jdId });
    expect(fit.status).toBe(200);
    expect(fit.body.analysis.matchedSkills).toContain('Node.js');
    expect(fit.body.analysis.missingSkills).toContain('Operating Systems');
    const projects = await request(app).post('/api/projects/recommend').set(auth).send({ jdId });
    expect(projects.status).toBe(200);
    expect(projects.body.recommendation.projects.length).toBeGreaterThanOrEqual(3);
    expect(projects.body.recommendation.missingSkills).toContain('Operating Systems');
    const dashboard = await request(app).get(`/api/dashboard/${jdId}`).set(auth);
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.dashboard.quiz.attemptCount).toBe(1);
    expect(dashboard.body.dashboard.interviews.completed).toBe(1);
    expect(dashboard.body.dashboard.projectCount).toBeGreaterThanOrEqual(3);
    expect(dashboard.body.dashboard.roadmap.doneTasks).toBeGreaterThanOrEqual(1);
  });
  it('returns consistent validation errors for malformed target ids and dates', async () => {
    const token = await createUser();
    const auth = { Authorization: `Bearer ${token}` };
    expect((await request(app).get('/api/roadmap/for-jd/nope').set(auth)).status).toBe(400);
    expect(
      (
        await request(app)
          .post('/api/roadmap/generate')
          .set(auth)
          .send({ jdId: 'not-id', recruitmentDate: 'yesterday', hoursPerDay: 99 })
      ).status,
    ).toBe(400);
  });
});
