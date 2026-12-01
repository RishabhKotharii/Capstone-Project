import { describe, it, expect, beforeAll, afterAll, afterEach } from '@jest/globals';
import { Buffer } from 'node:buffer';
import request from 'supertest';
import mongoose from 'mongoose';
import PDFDocument from 'pdfkit';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { app } from '../index.js';
import { setTransportForTests } from '../services/ai/llm.js';

// Builds a small text-based PDF in memory, like a JD or resume a student would upload.
const pdf = (lines) =>
  new Promise((resolve) => {
    const doc = new PDFDocument();
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    lines.forEach((l) => doc.text(l));
    doc.end();
  });

let mongo;
let fetchBefore;
beforeAll(async () => {
  mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  await mongoose.connect(mongo.getUri());
  // NLP stand-in: finds SQL, Python and Docker, and knows "postgres" as PostgreSQL.
  fetchBefore = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    const json = String(url).endsWith('/canonicalize')
      ? {
          skills: body.skills.map((s) => ({
            input: s,
            canonical: /^postgres(ql)?$/i.test(s) ? 'PostgreSQL' : null,
          })),
        }
      : {
          skills: [
            ...['SQL', 'Python', 'Docker'].filter((s) => body.text.includes(s)),
            ...(/postgres/i.test(body.text) ? ['PostgreSQL'] : []),
          ],
        };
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
});

async function signIn() {
  const r = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Uma', email: 'uma@example.com', password: 'careerforge123' });
  return { Authorization: `Bearer ${r.body.token}` };
}

describe('document uploads', () => {
  it('saves an uploaded JD PDF with the title and company read from it', async () => {
    const auth = await signIn();
    const file = await pdf([
      'Job Title: Data Analyst Intern',
      'Company: Tessaline Retail',
      'You will write SQL queries and analyse sales data in Python.',
    ]);
    const r = await request(app)
      .post('/api/jd')
      .set(auth)
      .field('roleTitle', '')
      .field('company', '')
      .attach('file', file, { filename: 'jd.pdf', contentType: 'application/pdf' });
    expect(r.status).toBe(201);
    expect(r.body.jd.roleTitle).toBe('Data Analyst Intern');
    expect(r.body.jd.company).toBe('Tessaline Retail');
    expect(r.body.jd.parsed.mustHaveSkills).toEqual(['SQL', 'Python']);
    expect(r.body.jd.rawText).toMatch(/write SQL queries/);
  });

  it('keeps a title the student typed and uses a placeholder when none is found', async () => {
    const auth = await signIn();
    const typed = await request(app)
      .post('/api/jd')
      .set(auth)
      .field('roleTitle', 'My chosen title')
      .attach('file', await pdf(['Role: Something else', 'Python work']), 'jd.pdf');
    expect(typed.body.jd.roleTitle).toBe('My chosen title');
    const none = await request(app)
      .post('/api/jd')
      .set(auth)
      .send({ text: 'We are hiring people who enjoy Python and data.' });
    expect(none.status).toBe(201);
    expect(none.body.jd.roleTitle).toBe('Untitled role');
  });

  it('rejects an upload that is not a PDF or DOCX, and a request with no JD at all', async () => {
    const auth = await signIn();
    const wrong = await request(app)
      .post('/api/jd')
      .set(auth)
      .attach('file', Buffer.from('plain text'), 'jd.txt');
    expect(wrong.status).toBe(400);
    const empty = await request(app).post('/api/jd').set(auth).send({ roleTitle: 'X' });
    expect(empty.status).toBe(400);
  });

  it('evaluates an uploaded resume PDF against the target JD', async () => {
    const auth = await signIn();
    const jd = await request(app)
      .post('/api/jd')
      .set(auth)
      .send({ roleTitle: 'Analyst', text: 'Requires SQL and Python for reporting.' });
    const resume = await pdf(['Skills', 'SQL, Excel', 'Experience', 'Built weekly reports.']);
    const r = await request(app)
      .post('/api/resume/evaluate-upload')
      .set(auth)
      .field('jdId', jd.body.jd._id)
      .attach('file', resume, { filename: 'resume.pdf', contentType: 'application/pdf' });
    expect(r.status).toBe(200);
    expect(r.body.evaluation.matchedSkills).toEqual(['SQL']);
    expect(r.body.evaluation.missingSkills).toEqual(['Python']);
    expect(r.body.evaluation.sections).toMatchObject({ skills: true, experience: true });
  });

  it('counts a skill named differently in the resume towards coverage, not keyword match', async () => {
    const auth = await signIn();
    const jd = await request(app)
      .post('/api/jd')
      .set(auth)
      .send({ roleTitle: 'Analyst', text: 'Requires SQL, Python and PostgreSQL.' });
    const resume = await pdf(['Skills', 'SQL', 'Experience', 'Designed tables in Postgres.']);
    const r = await request(app)
      .post('/api/resume/evaluate-upload')
      .set(auth)
      .field('jdId', jd.body.jd._id)
      .attach('file', resume, 'resume.pdf');
    expect(r.body.evaluation.skillMatches).toEqual([
      { skill: 'SQL', how: 'exact' },
      { skill: 'PostgreSQL', how: 'alias' },
    ]);
    expect(r.body.evaluation.matchScore).toBe(33);
    expect(r.body.evaluation.coverageScore).toBe(67);
    expect(r.body.evaluation.missingSkills).toEqual(['Python']);
  });

  it('accepts AI skill evidence only when its quote is really in the resume', async () => {
    setTransportForTests(async (body) => {
      if (body.response_format.json_schema.name !== 'resume_review')
        return { status: 429, payload: { error: { message: 'not scripted' } } };
      const reply = {
        overallAssessment: 'A clear resume with relevant reporting work for this role.',
        strengths: ['Shows SQL'],
        improvements: ['Add measurable outcomes to the reporting bullet'],
        bulletSuggestions: [],
        skillEvidence: [
          { skill: 'Python', quote: 'Automated the weekly reports with pandas scripts' },
          { skill: 'Docker', quote: 'Packaged the reporting app in containers' },
          { skill: 'Kubernetes', quote: 'Automated the weekly reports with pandas scripts' },
        ],
      };
      return {
        status: 200,
        payload: { choices: [{ message: { content: JSON.stringify(reply) } }] },
      };
    });
    try {
      const auth = await signIn();
      const jd = await request(app)
        .post('/api/jd')
        .set(auth)
        .send({ roleTitle: 'Analyst', text: 'Requires SQL, Python and Docker.' });
      const resume = await pdf([
        'Skills: SQL',
        'Experience',
        'Automated the weekly reports with pandas scripts.',
      ]);
      const r = await request(app)
        .post('/api/resume/evaluate-upload')
        .set(auth)
        .field('jdId', jd.body.jd._id)
        .attach('file', resume, 'resume.pdf');
      const e = r.body.evaluation;
      expect(e.ai.source).toBe('ai');
      // Python is backed by a real quote; the Docker quote is invented; Kubernetes was not asked.
      expect(e.skillMatches).toEqual([
        { skill: 'SQL', how: 'exact' },
        {
          skill: 'Python',
          how: 'meaning',
          evidence: 'Automated the weekly reports with pandas scripts',
        },
      ]);
      expect(e.missingSkills).toEqual(['Docker']);
      expect(e.coverageScore).toBe(67);
      expect(e.review.skillEvidence).toBeUndefined();
    } finally {
      setTransportForTests(null);
    }
  });
});
