# Experiments behind the CareerForge AI paper

Every number in `docs/paper/careerforge-ieee.tex` comes from a script in this folder. Each script
writes its output to `results/`, and the files there are the ones the paper's tables were filled from.

| Paper item                                                         | Script                      | Result file                                       | Re-runs identically?          |
| ------------------------------------------------------------------ | --------------------------- | ------------------------------------------------- | ----------------------------- |
| E1 rule-based grader (Table and bar chart)                         | `run.mjs`                   | `results/offline.json` → `E1_grading`             | Yes (fixed seed)              |
| E2 roadmap scheduling                                              | `run.mjs`                   | `results/offline.json` → `E2_roadmap`             | Yes                           |
| E3 adaptive quiz, original and hysteresis rules                    | `run.mjs`                   | `E3_adaptiveQuiz`, `E3b_adaptiveQuizHysteresis`   | Yes                           |
| E4 earlier role-fit design (line chart)                            | `run.mjs` + `legacy.mjs`    | `results/offline.json` → `E4_roleFit`             | Yes                           |
| Question bank counts                                               | `run.mjs`                   | `results/offline.json` → `content`                | Yes                           |
| E5 latency in rule-based mode                                      | `latency.mjs`               | `results/latency.json`                            | Similar (machine timing)      |
| A1 JD analysis with the model                                      | `ai-eval.mjs`               | `results/ai-eval.json` → `A1_jdAnalysis`          | Similar (model output varies) |
| A2 resume grounding check                                          | `ai-eval.mjs`               | `results/ai-eval.json` → `A2_resumeGrounding`     | Similar                       |
| A3 quiz generation and verification                                | `ai-eval.mjs`               | `results/ai-eval.json` → `A3_quizVerification`    | Similar                       |
| A4 model grading vs rule-based grading                             | `ai-eval.mjs`               | `results/ai-eval.json` → `A4_grading`             | Similar                       |
| Model requests, tokens and latency                                 | `ai-eval.mjs`               | `results/ai-eval.json` → `run`, `requestsByTask`  | Similar                       |
| Output truncation found before the token-limit fix                 | `ai-eval.mjs` (first run)   | `results/ai-eval-run1.json` → `requestsByTask`    | Historical record             |

## Inputs

- `data/jds.json`: 20 job descriptions written for this evaluation. Company names are fictional, and
  the formats vary on purpose.
- `data/profiles.json`: 10 fictional student profiles. Each one is paired with three of the job
  descriptions (two related roles and one weaker match).
- E1 and A4 use the same 240 constructed interview answers, built from the seeded question bank
  (`src/seed/questionBank.js`) with a fixed random seed.

## Evidence for each AI result

`results/ai-eval-raw.jsonl` has one JSON line per evaluated item:

- **A1**: the JD, dictionary skills, the model's must-have and nice-to-have skills, and the request.
- **A2**: every resume line the model wrote, the profile text it was checked against, whether the
  grounding check accepted it and why not, and taxonomy skills that the line names but its source
  does not (for human review).
- **A3**: every generated question with its options, the generator's answer key and the checker's
  answer key.
- **A4**: the question, the answer, the model's four scores and summary, and the rule-based scores.

Every item also lists its model requests: task, time taken, tokens, finish reason and the model
response.

## How to run

```bash
cd server
node experiments/run.mjs                       # E1-E4, no database or key needed

# E5: start an API without AI on a throwaway database, then:
BASE=http://localhost:4100 node experiments/latency.mjs

# A1-A4: needs OPENROUTER_API_KEY and OPENROUTER_MODEL in .env, a local MongoDB and the
# NLP service. Uses and then deletes the database careerforge_eval.
NLP_SERVICE_URL=http://localhost:8001 node experiments/ai-eval.mjs
```

`EVAL_SMOKE=1` runs `ai-eval.mjs` on a tiny subset to check the setup; it writes
`ai-eval-smoke.*` files that are not part of the paper.

## Notes on the AI runs

The paper reports the third run of `ai-eval.mjs` (`ai-eval.json`, `ai-eval-raw.jsonl`).

- **Run 1** (`ai-eval-run1.*`) found that quiz generation was cut off at the 4,000-token output
  limit: 18 of 35 generation responses stopped at the limit (2 with no content at all), 14 quizzes
  needed a corrective request and 3 of 20 fell back to saved questions. The quiz and roadmap calls
  were then given a 12,000-token limit. Run 1 is kept only as the record of that finding. Its A4
  per-answer request lists are misattributed because of a recorder bug (concurrent items shared one
  label), fixed with `AsyncLocalStorage`; its scores are unaffected.
- **Run 2** was discarded without being reported: its per-request times stopped at the response
  headers instead of the full response. The recorder now times the full response.
- `run.mjs` results are byte-identical on every run. Model results are not: re-running
  `ai-eval.mjs` gives similar but not identical numbers, so the committed files are the record of
  the run reported in the paper.
