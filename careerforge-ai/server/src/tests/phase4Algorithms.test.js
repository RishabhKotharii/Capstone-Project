import { describe, it, expect } from '@jest/globals';
import { makeQuestionBank, makeInterviewBank } from '../seed/questionBank.js';
import { speechMetrics, heuristicEvaluation } from '../modules/interview/service.js';
import { buildDays, weaknessScore } from '../modules/roadmap/service.js';
import { roleFitScore, skillCoverage } from '../modules/rolefit/service.js';
import { scoreQuiz } from '../modules/quiz/service.js';
import { vectorize, cosine } from '../services/vector/vectorStore.js';
import { evaluateResumeText } from '../modules/resume/service.js';

const futureDate = (days) => {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
};

describe('Phase 2 and 3 deterministic algorithms', () => {
  it('matches resume skills as whole phrases and reports missing JD skills', () => {
    const result = evaluateResumeText(
      'Skills: Node.js, C++, and JavaScript. Experience building web services.',
      { parsed: { mustHaveSkills: ['Node.js', 'C++', 'Java'] } },
    );
    expect(result).toMatchObject({
      matchScore: 67,
      requiredSkillCount: 3,
      matchedSkills: ['Node.js', 'C++'],
      missingSkills: ['Java'],
      sections: { experience: true, skills: true },
    });
    expect(
      evaluateResumeText('A resume without recognized requirements.', { parsed: {} }).matchScore,
    ).toBeNull();
  });
  it('keeps the seeded question bank complete, valid and unique', () => {
    const bank = makeQuestionBank();
    const interviews = makeInterviewBank();
    for (const subject of ['OS', 'DBMS', 'OOPs', 'CN']) {
      const questions = bank.filter((q) => q.subject === subject);
      expect(questions.length).toBeGreaterThanOrEqual(60);
      expect(
        questions.every(
          (q) => q.options.length === 4 && q.answer >= 0 && q.answer < 4 && q.tags.length > 0,
        ),
      ).toBe(true);
    }
    expect(new Set([...bank, ...interviews].map((q) => q.text)).size).toBe(
      bank.length + interviews.length,
    );
    expect(interviews.length).toBeGreaterThanOrEqual(40);
  });
  it('computes spoken delivery metrics, including empty answers', () => {
    expect(speechMetrics('Um, I would like to test it, you know.', 30)).toEqual({
      wpm: 18,
      fillerCount: 3,
      wordCount: 9,
    });
    expect(speechMetrics('', 0)).toEqual({ wpm: 0, fillerCount: 0, wordCount: 0 });
  });
  it('scores quiz selections by answer key and handles empty quiz data', () => {
    const ids = ['a', 'b', 'c'];
    const items = ids.map((questionId) => ({ questionId }));
    const questions = new Map(ids.map((id, i) => [id, { answer: i === 1 ? 2 : i }]));
    const scored = scoreQuiz(
      items,
      questions,
      new Map([
        ['a', 0],
        ['b', 1],
        ['c', 2],
      ]),
    );
    expect(scored).toMatchObject({ correct: 2, score: 67 });
    expect(scoreQuiz([], new Map(), new Map())).toMatchObject({ correct: 0, score: 0 });
  });
  it('uses the documented role fit weighting and zero-skill default', () => {
    expect(roleFitScore(0.8, 0.5)).toBe(68);
    expect(skillCoverage([], ['Go'])).toBe(0);
    expect(skillCoverage(['Go', 'React'], ['go'])).toBe(0.5);
  });
  it('bounds weak-area scores and uses the documented formula', () => {
    expect(
      weaknessScore({ quizAccuracy: 1, interviewScore: 1, jdImportance: 0, profileGap: 0 }),
    ).toBe(0);
    expect(
      weaknessScore({ quizAccuracy: 0, interviewScore: 0, jdImportance: 1, profileGap: 1 }),
    ).toBe(1);
    expect(weaknessScore({})).toBe(0.575);
  });
  it('allocates roadmap minutes, prioritizes gaps, and reserves the final days for review/interviews', () => {
    const date = futureDate(8);
    const weakness = { React: 0.9, Node: 0.3 };
    const plan = buildDays({ date, skills: ['Node', 'React'], hours: 2, weaknesses: weakness });
    expect(plan).toHaveLength(8);
    for (const day of plan.slice(0, -2))
      expect(day.tasks.reduce((sum, t) => sum + t.minutes, 0)).toBe(120);
    expect(plan[0].tasks[0].topic).toBe('React');
    expect(
      plan
        .slice(-2)
        .flatMap((d) => d.tasks)
        .every((t) => ['revise', 'mock-interview'].includes(t.type)),
    ).toBe(true);
    const oneDay = buildDays({ date: futureDate(1), skills: [], hours: 1, weaknesses: {} });
    expect(oneDay.length).toBe(1);
    expect(oneDay[0].tasks.map((t) => t.type)).toEqual(['revise', 'mock-interview']);
    const overdue = buildDays({ date: futureDate(-2), skills: [], hours: 1, weaknesses: {} });
    expect(overdue.length).toBe(1);
    expect(
      buildDays({ date: futureDate(130), skills: ['X'], hours: 1, weaknesses: {} }),
    ).toHaveLength(90);
  });
  it('returns stable local cosine vectors for the same text', () => {
    const a = vectorize('JavaScript MongoDB APIs');
    expect(a).toHaveLength(256);
    expect(cosine(a, vectorize('JavaScript MongoDB APIs'))).toBeCloseTo(1);
    expect(cosine(a, vectorize('unrelated gardening phrase'))).toBeGreaterThanOrEqual(0);
  });
});

describe('mock interview grading', () => {
  const jd = { parsed: { mustHaveSkills: ['SQL', 'MongoDB', 'Node.js'] } };
  const question = {
    text: 'Explain Normalization and describe when you would use it.',
    topic: 'Normalization',
  };
  const score = (transcript) => {
    const e = heuristicEvaluation({ jd, question, transcript });
    return (e.relevance + e.accuracy + e.depth + e.clarity) / 4;
  };
  it('gives zero for non-answers', () => {
    for (const t of ["I don't know", 'I am not sure.', 'no idea', 'I do not know.', 'pass', 'idk'])
      expect(score(t)).toBe(0);
  });
  it('scores gibberish and off-topic answers near zero', () => {
    expect(score('asdf qwer zxcv banana purple')).toBeLessThan(1);
    expect(
      score(
        'I like pizza and movies with my friends on weekends, and we play football in the park for hours.',
      ),
    ).toBeLessThan(1);
  });
  it('rewards an on-topic answer with an example', () => {
    const good = score(
      'Normalization organises relational tables to remove redundancy and update anomalies. For example in SQL I split customers and orders into separate tables linked by a foreign key, reaching third normal form, and denormalise only for read-heavy reporting queries.',
    );
    expect(good).toBeGreaterThanOrEqual(6);
  });
});
