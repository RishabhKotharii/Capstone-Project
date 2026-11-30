// API latency benchmark. Start an API instance first in basic mode (no OPENROUTER_API_KEY), then:
//   BASE=http://localhost:4100 node experiments/latency.mjs
// Creates one throwaway user; run it against a test database, not production.
import { mkdirSync, writeFileSync } from 'node:fs';
const BASE = process.env.BASE || 'http://localhost:4100';
const RUNS = Number(process.env.RUNS || 30);
let token = '';
async function call(method, path, body) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  const t0 = performance.now();
  const r = await fetch(BASE + path, { method, headers, body: body && JSON.stringify(body) });
  const json = r.headers.get('content-type')?.includes('json') ? await r.json() : await r.arrayBuffer();
  return { ms: performance.now() - t0, status: r.status, json };
}
const email = `bench${Date.now()}@example.com`;
await call('POST', '/api/auth/register', { name: 'Bench', email, password: 'careerforge123' });
token = (await call('POST', '/api/auth/login', { email, password: 'careerforge123' })).json.token;
await call('PUT', '/api/profile', {
  skills: { technical: ['JavaScript', 'Node.js', 'MongoDB', 'React', 'SQL'], soft: ['Communication'] },
  projects: [{ title: 'Todo API', description: 'REST API', techStack: ['Express.js', 'MongoDB'] }],
  interests: ['Backend development'],
});
const jdText =
  'Backend Developer intern: build REST APIs with Node.js and Express, MongoDB and SQL, Docker, Git, ' +
  'unit testing, data structures and algorithms, operating systems and computer networks fundamentals.';
const jdId = (await call('POST', '/api/jd', { roleTitle: 'Backend Developer Intern', text: jdText })).json.jd._id;
const resumeId = (await call('POST', '/api/resume/generate', { jdId })).json.resume._id;
const date = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
const cases = {
  'Login (bcrypt)': () => call('POST', '/api/auth/login', { email, password: 'careerforge123' }),
  'JD create + skill extraction': () => call('POST', '/api/jd', { roleTitle: 'Backend Intern', text: jdText }),
  'Resume generate': () => call('POST', '/api/resume/generate', { jdId }),
  'Resume PDF render': () => call('GET', `/api/resume/${resumeId}/pdf`),
  'Quiz generate (10 MCQ)': () => call('POST', '/api/quiz/generate', { jdId, subject: 'OS', n: 10 }),
  'Interview start (5 Q)': () => call('POST', '/api/interview/start', { jdId, count: 5 }),
  'Roadmap generate': () => call('POST', '/api/roadmap/generate', { jdId, recruitmentDate: date, hoursPerDay: 3 }),
  'Role-fit analysis': () => call('POST', '/api/rolefit/analyze', { jdId }),
  'Project recommendation': () => call('POST', '/api/projects/recommend', { jdId }),
  'Dashboard': () => call('GET', `/api/dashboard/${jdId}`),
};
// Interview answer grading needs a fresh unanswered question per run.
const session = (await call('POST', '/api/interview/start', { jdId, count: 15 })).json.sessionId;
const pct = (a, p) => a[Math.min(a.length - 1, Math.floor((p / 100) * a.length))];
const results = {};
for (const [name, fn] of Object.entries(cases)) {
  await fn(); // warm-up
  const times = [];
  for (let i = 0; i < RUNS; i++) {
    const r = await fn();
    if (r.status >= 400) throw new Error(`${name} failed with ${r.status}`);
    times.push(r.ms);
  }
  times.sort((a, b) => a - b);
  results[name] = { median: +pct(times, 50).toFixed(1), p95: +pct(times, 95).toFixed(1) };
}
const answerTimes = [];
for (let i = 0; i < 15; i++) {
  const q = (await call('GET', `/api/interview/${session}/next`)).json.question;
  if (!q) break;
  answerTimes.push(
    (
      await call('POST', `/api/interview/${session}/answer`, {
        questionId: q.id,
        transcript: 'Processes are isolated programs in execution; for example I used fork in a lab and tested it.',
        durationSec: 20,
      })
    ).ms,
  );
}
answerTimes.sort((a, b) => a - b);
results['Interview answer grading'] = {
  median: +pct(answerTimes, 50).toFixed(1),
  p95: +pct(answerTimes, 95).toFixed(1),
  runs: answerTimes.length,
};
mkdirSync(new URL('./results/', import.meta.url), { recursive: true });
writeFileSync(new URL('./results/latency.json', import.meta.url), JSON.stringify({ runs: RUNS, results }, null, 2));
console.table(results);
