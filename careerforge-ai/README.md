# CareerForge AI

A JD-centered recruitment preparation app for students. It combines a React PWA, Express API, MongoDB, and a FastAPI/spaCy skills service. AI features (JD analysis, interview questions and grading, role-skill quizzes, resume tailoring and review, role fit, project ideas, and roadmap topic plans) run through [OpenRouter](https://openrouter.ai). The model is chosen with the `OPENROUTER_MODEL` environment variable (the template uses the free `particle-ai/particle-1:free`). Without an API key and model the app still works in a basic rule-based mode, and every AI-backed result says whether it came from the AI or the fallback.

## Product status

Implemented: authentication and profile builder; AI JD analysis with editable skills; AI-tailored, fact-checked ATS resume PDFs and AI review of uploaded resumes; AI mock interviews with rubric grading, resumable sessions, history, and printable reports; role-skill and core-CS quizzes; AI-planned roadmaps; role fit and project recommendations; and a target-role dashboard. Saved results reload when you return to a page, and deleting a target role removes everything prepared for it. Deployment templates are included for future use; this project has not been deployed.

## Architecture

```mermaid
flowchart LR
 Browser[React + Vite PWA] -->|JWT REST| API[Express API]
 API --> DB[(MongoDB Community / Atlas)]
 API --> NLP[FastAPI + spaCy + 475-skill taxonomy]
 API --> Gateway[Zod-validated LLM gateway]
 Gateway --> Cache[(Mongo LLM cache)]
 Gateway --> OpenRouter[OpenRouter · OPENROUTER_MODEL]
 Gateway -. unavailable .-> Rules[Labelled rule-based fallback]
 API --> PDF[PDFKit]
 Browser --> Speech[Web Speech · typed input]
```

See [the architecture, use-case, activity, and class diagrams](docs/diagrams.md) and [API reference](docs/API.md).

## Requirements

- Node.js 22+ and npm
- Docker Desktop/Engine with Compose, or MongoDB Community Server 7+
- Python 3.12+ only when running the NLP service outside Docker

MongoDB Community Server and Compose are the recommended local setup. An Atlas M0 cluster can be used as an optional free database. Avoid selecting a paid plan or enabling billing. The app does not require an account with a paid AI provider or a credit card.

## Run with Docker Compose

From the repository root:

```bash
cp .env.example .env
```

Set `JWT_SECRET` to a private random value (at least 32 characters; production refuses the development default). To enable AI features set `OPENROUTER_API_KEY` to a key from <https://openrouter.ai/keys> and `OPENROUTER_MODEL` to an OpenRouter model id; leave either blank for basic mode. Start the services:

```bash
docker compose up --build
```

The API seeds the shared practice question bank automatically on first start.

Open <http://localhost:5173>. The API health endpoint is <http://localhost:4000/health> (returns 503 if MongoDB is unreachable); the NLP health endpoint is <http://localhost:8001/health>. MongoDB is published at `localhost:27017`.

To stop the services, press Ctrl+C or run `docker compose down`. The named `mongo_data` volume retains local user data and seeded questions. `docker compose down -v` deletes that local database volume.

## Run services directly

Start MongoDB locally and keep the root `.env` at `MONGODB_URI=mongodb://localhost:27017/careerforge`. Install dependencies, then start the NLP service, API, and client in separate terminals:

```bash
npm ci
```

```bash
. .venv/bin/activate
uvicorn app.main:app --app-dir nlp-service --reload --port 8000
```

```bash
npm run dev:server
```

```bash
npm run dev:client
```

For the Python service, create the venv and install dependencies first:

```bash
python -m venv .venv
. .venv/bin/activate
pip install -r nlp-service/requirements.txt
```

The service loads `en_core_web_sm` if installed, otherwise it uses a blank English spaCy pipeline. Taxonomy matching still works in the fallback case. The skills taxonomy contains 475 canonical skills with 205 aliases.

## Environment variables

Copy `.env.example` to `.env`. `server/.env.example` and `client/.env.example` document each service’s settings. Never commit `.env` or API keys.

| Variable                                    | Default                  | Purpose                                                                    |
| ------------------------------------------- | ------------------------ | -------------------------------------------------------------------------- |
| `NODE_ENV`                                  | `development`            | Node environment                                                           |
| `PORT`                                      | `4000`                   | Express listen port                                                        |
| `CLIENT_ORIGIN`                             | `http://localhost:5173`  | CORS allowlist                                                             |
| `MONGODB_URI`                               | local Community DB       | Mongo connection                                                           |
| `JWT_SECRET`                                | development placeholder  | Private random value; production requires 32+ characters                   |
| `JWT_EXPIRES_IN`                            | `7d`                     | Access token lifetime                                                      |
| `OPENROUTER_API_KEY`                        | blank                    | OpenRouter key; blank runs basic rule-based mode                           |
| `OPENROUTER_MODEL`                          | none (required for AI)   | OpenRouter model id, e.g. `particle-ai/particle-1:free`; needs JSON output |
| `OPENROUTER_TIMEOUT_MS`                     | `60000`                  | Per-request AI timeout                                                     |
| `OPENROUTER_APP_URL`, `OPENROUTER_APP_NAME` | blank / `CareerForge AI` | Optional attribution headers shown on your OpenRouter dashboard            |
| `NLP_SERVICE_URL`                           | `http://localhost:8000`  | Internal FastAPI service URL                                               |
| `VITE_API_URL`                              | `http://localhost:4000`  | API URL used by the browser client                                         |

The server limits authenticated AI-backed requests to 40 per user every 15 minutes. The app also has a general API request limit. AI results are validated against a JSON schema (sent to the model as structured output), retried once with the validation error when invalid, and cached in MongoDB for 30 days where repeat answers are useful. When the AI is unavailable, rate-limited, or not configured, features return a clearly labelled rule-based result instead of failing. User text sent to the model is fenced as untrusted data. Uploaded resume text is sent to OpenRouter for the written review but is never stored or cached.

**Free-tier limits.** OpenRouter's free models are rate limited per minute and per day (the daily cap is higher once an account has bought credits); check OpenRouter's current documentation. Typical usage: adding a JD is 1 request, a mock interview is 1 + one per answer, a role-skill quiz is 2, a resume, role-fit analysis, project refresh, or new roadmap is 1 each. The dashboard and practice-driven roadmap updates make no AI calls.

Voice answers use the browser's built-in speech recognition (Chrome, Edge, Safari); other browsers use typed answers.

## First-use workflow

1. Create an account and fill in **My profile** with your real experience.
2. Add a target role in **Job descriptions** and select it in the top bar.
3. In **Resume studio**, either generate a factual resume from your profile or upload a text-based PDF to review its required-skill match against the selected JD. Uploaded resumes are processed in memory and are not saved (their text is sent to OpenRouter for the written review); scanned PDFs requiring OCR are unsupported.
4. Try **Mock interview** and **Revision lab**.
5. Create a **Preparation roadmap**, inspect **Role fit**, and explore **Project ideas**.
6. Return to the dashboard for a target-specific summary.

The PDF resume only uses saved profile facts. Suggested project bullets are future templates and must only be used after completing and verifying a project. Career-scope text is marked indicative and is not live market data.

## Commands and quality checks

```bash
npm run dev                 # API and client together (MongoDB and NLP run separately)
npm run lint                # ESLint for server and client
npm test                    # Jest + Supertest API/integration suite
npm run test:algorithms     # deterministic algorithm tests without a database server
npm run seed                # reseed the shared bank (240 MCQs, 40 prompts); the API also does this on startup
npm run build               # production client build
```

Python checks:

```bash
cd nlp-service
python -m unittest discover -s tests
```

The production API image installs only production dependencies. The API tests use Jest 30 and `mongodb-memory-server` and bind a local loopback port. Run them in a normal local environment or CI where processes may open localhost sockets. The deterministic algorithm suite does not need MongoDB.

GitHub Actions runs Prettier, ESLint, API tests, the client build, and NLP tests. The current npm audit has no high or critical advisories. It reports moderate findings, including three in the production dependency tree through Mammoth’s transitive CLI argument parser (`sprintf-js`). The app uses Mammoth’s document extraction API, not its CLI; npm’s suggested fix would downgrade Mammoth across a breaking version boundary, so that change was not applied. CI is configured in `.github/workflows/ci.yml`.

## Future deployment templates (not deployed)

No deployment has been performed. The root `vercel.json` describes the static Vite client build; `render.yaml` describes free-plan Docker services for the API and NLP service. Before using them, create a free MongoDB database if needed and configure `MONGODB_URI`, a secret `JWT_SECRET`, `CLIENT_ORIGIN`, and Vercel’s `VITE_API_URL`. Set `OPENROUTER_API_KEY` (secret) and `OPENROUTER_MODEL` on the API service. Review each platform’s current free-tier terms before deploying; do not select a paid plan or enable billing.
