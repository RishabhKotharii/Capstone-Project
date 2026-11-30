// Reproducible offline experiments for the CareerForge AI paper.
// Run from the server folder:  node experiments/run.mjs
// Writes experiments/results/offline.json. No database or API key is needed.
import { mkdirSync, writeFileSync } from 'node:fs';
import { facts, makeQuestionBank, makeInterviewBank } from '../src/seed/questionBank.js';
import { heuristicEvaluation, speechMetrics } from '../src/modules/interview/service.js';
import { buildDays, weaknessScore } from '../src/modules/roadmap/service.js';
import { skillCoverage } from '../src/modules/rolefit/service.js';
import { difficultyFromScores } from '../src/modules/quiz/service.js';
import { vectorize, cosine, roleFitScore } from './legacy.mjs';

// Deterministic PRNG so every run produces identical numbers.
let seed = 20261126;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
const pick = (a) => a[Math.floor(rand() * a.length)];
const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const sd = (a) => {
  const m = mean(a);
  return Math.sqrt(mean(a.map((x) => (x - m) ** 2)));
};
const r2 = (x) => Number(x.toFixed(2));
const out = {};

// ---------------------------------------------------------------- E1 grading
// Baseline: the mock grader shipped before this study (verbatim logic).
function legacyEvaluation({ jd, transcript }) {
  const tokens = new Set(transcript.toLowerCase().match(/[a-z0-9+#.]+/g) || []);
  const relevant = (jd.parsed.mustHaveSkills || []).filter((s) =>
    tokens.has(s.toLowerCase()),
  ).length;
  const words = speechMetrics(transcript).wordCount;
  const base = Math.max(
    2,
    Math.min(9, Math.round(4 + Math.min(words, 100) / 25 + (relevant ? 1 : 0))),
  );
  return {
    relevance: Math.min(10, base + (relevant ? 1 : 0)),
    accuracy: base,
    depth: Math.max(1, Math.min(10, Math.round(words / 15))),
    clarity: Math.max(2, Math.min(10, Math.round(8 - speechMetrics(transcript).fillerCount / 2))),
  };
}
const overall = (e) => (e.relevance + e.accuracy + e.depth + e.clarity) / 4;
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const NON_ANSWERS = [
  "I don't know.",
  'No idea, sorry.',
  'I am not sure.',
  'Pass.',
  'I do not know about this.',
];
const WORDS =
  'lorem ipsum dolor sit amet blorf quazz zibber nopqr vexil trundle maxo pell sorn'.split(' ');
const jd = {
  parsed: {
    mustHaveSkills: [
      'Operating Systems',
      'DBMS',
      'SQL',
      'Java',
      'OOPs',
      'Computer Networks',
      'Linux',
    ],
  },
};
const all = Object.entries(facts).flatMap(([subject, items]) =>
  items.slice(0, 10).map((f) => ({ ...f, subject })),
);
const categories = {
  'non-answer': (f, i) => NON_ANSWERS[i % NON_ANSWERS.length],
  gibberish: () => Array.from({ length: 12 }, () => pick(WORDS)).join(' '),
  'off-topic': (f, i) => {
    const o = all[(i + 17) % all.length];
    return `${cap(o.concept)} is ${o.definition}. I would use it when ${o.scenario}.`;
  },
  'on-topic, incorrect': (f, i) => {
    const o = all[(i + 17) % all.length];
    return `${cap(f.concept)} is ${o.definition}. I would use ${f.concept} when ${o.scenario}.`;
  },
  'on-topic, partial': (f) => `${cap(f.concept)} is ${f.definition}.`,
  'on-topic, complete': (f) =>
    `${cap(f.concept)} is ${f.definition}. I would use ${f.concept} when ${f.scenario}. For example, in a course project I applied ${f.concept} and verified the behaviour with a small test case, and I would compare it with alternatives before choosing it.`,
};
const grading = {};
for (const [cat, make] of Object.entries(categories)) {
  const legacy = [];
  const proposed = [];
  all.forEach((f, i) => {
    const question = {
      text: `Explain ${f.concept} and describe when you would use it.`,
      topic: f.topic,
    };
    const transcript = make(f, i);
    legacy.push(overall(legacyEvaluation({ jd, transcript })));
    proposed.push(overall(heuristicEvaluation({ jd, question, transcript })));
  });
  grading[cat] = {
    n: legacy.length,
    legacyMean: r2(mean(legacy)),
    legacySd: r2(sd(legacy)),
    proposedMean: r2(mean(proposed)),
    proposedSd: r2(sd(proposed)),
  };
}
// Pairwise ordering: does a complete answer outscore a non-answer/gibberish/off-topic one for the same question?
const order = { legacy: 0, proposed: 0, total: 0 };
all.forEach((f, i) => {
  const question = {
    text: `Explain ${f.concept} and describe when you would use it.`,
    topic: f.topic,
  };
  const good = categories['on-topic, complete'](f, i);
  for (const bad of ['non-answer', 'gibberish', 'off-topic']) {
    const t = categories[bad](f, i);
    order.total++;
    if (
      overall(legacyEvaluation({ jd, transcript: good })) >
      overall(legacyEvaluation({ jd, transcript: t }))
    )
      order.legacy++;
    if (
      overall(heuristicEvaluation({ jd, question, transcript: good })) >
      overall(heuristicEvaluation({ jd, question, transcript: t }))
    )
      order.proposed++;
  }
});
out.E1_grading = {
  questions: all.length,
  categories: grading,
  pairwiseOrdering: {
    comparisons: order.total,
    legacyAccuracy: r2(order.legacy / order.total),
    proposedAccuracy: r2(order.proposed / order.total),
  },
};

// ---------------------------------------------------------------- E2 roadmap
const SKILLS = makeQuestionBank()
  .flatMap((q) => q.tags)
  .filter((v, i, a) => a.indexOf(v) === i);
const spearman = (x, y) => {
  const rank = (a) => {
    const s = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]);
    const r = Array(a.length);
    s.forEach(([, i], k) => (r[i] = k));
    return r;
  };
  const rx = rank(x);
  const ry = rank(y);
  const n = x.length;
  return 1 - (6 * rx.reduce((s, v, i) => s + (v - ry[i]) ** 2, 0)) / (n * (n * n - 1));
};
const rm = { scenarios: 0, budgetExact: 0, coverage: [], rho: [], maxShare: [] };
for (let s = 0; s < 1000; s++) {
  const n = 3 + Math.floor(rand() * 18);
  const skills = [...SKILLS].sort(() => rand() - 0.5).slice(0, n);
  const daysAhead = 7 + Math.floor(rand() * 84);
  const hours = 1 + Math.floor(rand() * 8);
  const weaknesses = Object.fromEntries(
    skills.map((k) => [
      k,
      weaknessScore({
        quizAccuracy: rand(),
        interviewScore: rand(),
        jdImportance: rand(),
        profileGap: rand() < 0.5 ? 1 : 0,
      }),
    ]),
  );
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + daysAhead);
  const days = buildDays({ date, skills, hours, weaknesses });
  rm.scenarios++;
  if (days.every((d) => d.tasks.reduce((a, t) => a + t.minutes, 0) === Math.round(hours * 60)))
    rm.budgetExact++;
  const firstDay = {};
  const minutes = {};
  days.forEach((d, di) =>
    d.tasks.forEach((t) => {
      if (skills.includes(t.topic)) {
        firstDay[t.topic] ??= di;
        minutes[t.topic] = (minutes[t.topic] || 0) + t.minutes;
      }
    }),
  );
  rm.coverage.push(Object.keys(firstDay).length / skills.length);
  const sched = skills.filter((k) => firstDay[k] !== undefined);
  if (sched.length >= 3)
    rm.rho.push(
      spearman(
        sched.map((k) => -weaknesses[k]),
        sched.map((k) => firstDay[k]),
      ),
    );
}
out.E2_roadmap = {
  scenarios: rm.scenarios,
  dailyBudgetRespected: r2(rm.budgetExact / rm.scenarios),
  meanSkillCoverage: r2(mean(rm.coverage)),
  fullCoverageShare: r2(rm.coverage.filter((c) => c === 1).length / rm.coverage.length),
  spearmanWeaknessVsFirstDay: { mean: r2(mean(rm.rho)), sd: r2(sd(rm.rho)) },
};

// ---------------------------------------------------------------- E3 adaptive quiz
// Simulated learners: probability of a correct answer depends on true ability and difficulty.
const shift = { easy: 0.15, medium: 0, hard: -0.15 };
// rule(history, previousLevel) -> level for the next attempt.
function simulateQuiz(rule, rng) {
  const quiz = {};
  for (const ability of [0.3, 0.5, 0.7, 0.9]) {
    const finalDist = { easy: 0, medium: 0, hard: 0 };
    const settle = [];
    for (let learner = 0; learner < 500; learner++) {
      const history = [];
      let level = 'medium';
      const levels = [];
      for (let attempt = 0; attempt < 10; attempt++) {
        level = rule(history, attempt ? level : undefined);
        levels.push(level);
        const p = Math.max(0.02, Math.min(0.98, ability + shift[level]));
        let correct = 0;
        for (let q = 0; q < 10; q++) if (rng() < p) correct++;
        history.push(correct * 10);
      }
      finalDist[level]++;
      const last = levels[levels.length - 1];
      let k = levels.length - 1;
      while (k > 0 && levels[k - 1] === last) k--;
      settle.push(k + 1);
    }
    quiz[ability] = {
      finalLevel: Object.fromEntries(Object.entries(finalDist).map(([k, v]) => [k, r2(v / 500)])),
      meanAttemptToSettle: r2(mean(settle)),
    };
  }
  return { learnersPerAbility: 500, attempts: 10, questionsPerAttempt: 10, byAbility: quiz };
}
const e3Seed = seed;
// E3: the stateless rule used before hysteresis (difficultyFromScores without a current level).
out.E3_adaptiveQuiz = simulateQuiz((h) => difficultyFromScores(h.slice(-3)), rand);
// E3b: the deployed rule with hysteresis, on the identical random stream (same simulated learners).
let seedB = e3Seed;
const randB = () => {
  seedB = (seedB * 1664525 + 1013904223) >>> 0;
  return seedB / 2 ** 32;
};
out.E3b_adaptiveQuizHysteresis = simulateQuiz(
  (h, level) => difficultyFromScores(h.slice(-3), level),
  randB,
);

// ---------------------------------------------------------------- E4 role fit
const jdSkills = [
  'JavaScript',
  'Node.js',
  'Express.js',
  'MongoDB',
  'SQL',
  'Docker',
  'Git',
  'REST API',
  'React',
  'AWS',
];
const jdText = `Backend developer. Build REST APIs with ${jdSkills.join(', ')}. Write tests and deploy services.`;
const jdVec = vectorize(`Backend developer ${jdSkills.join(' ')} ${jdText}`);
const fillers = [
  'Photoshop',
  'Illustrator',
  'Accounting',
  'Marketing',
  'Excel',
  'Tally',
  'Figma',
  'SEO',
  'Sales',
  'Canva',
];
const fit = [];
for (let k = 0; k <= jdSkills.length; k += 2) {
  const profile = [...jdSkills.slice(0, k), ...fillers.slice(0, jdSkills.length - k)];
  const sim = cosine(vectorize(profile.join(' ')), jdVec);
  const cov = skillCoverage(jdSkills, profile);
  fit.push({
    matched: k,
    of: jdSkills.length,
    coverage: r2(cov),
    similarity: r2(sim),
    score: roleFitScore(sim, cov),
  });
}
out.E4_roleFit = fit;

// ---------------------------------------------------------------- content stats
const bank = makeQuestionBank();
out.content = {
  mcq: bank.length,
  mcqBySubject: Object.fromEntries(
    ['OS', 'DBMS', 'OOPs', 'CN'].map((s) => [s, bank.filter((q) => q.subject === s).length]),
  ),
  answerKeyDistribution: [0, 1, 2, 3].map((i) => bank.filter((q) => q.answer === i).length),
  interviewQuestions: makeInterviewBank().length,
};

mkdirSync(new URL('./results/', import.meta.url), { recursive: true });
writeFileSync(new URL('./results/offline.json', import.meta.url), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
