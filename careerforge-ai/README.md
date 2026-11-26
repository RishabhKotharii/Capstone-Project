# CareerForge AI

A JD-centered recruitment preparation app for students. It combines a React PWA, Express API, MongoDB, and a FastAPI/spaCy skills service. **The default configuration is free and key-free:** AI requests use validated mock responses and there are no paid API calls unless someone deliberately changes the provider configuration.

## Product status

Phases 0–3 are implemented: authentication and profile builder; JD parsing, factual ATS resume PDFs, and uploaded PDF resume evaluation against a selected JD; seeded interview and quiz practice; deterministic roadmaps; role fit, project recommendations, and a target-role dashboard. Phase 4 hardening adds automated coverage, request limits, local/free fallback behavior, diagrams, and configuration templates. Deployment templates are included for future use; this project has not been deployed.

## Architecture

```mermaid
flowchart LR
 Browser[React + Vite PWA] -->|JWT REST| API[Express API]
 API --> DB[(MongoDB Community / Atlas)]
 API --> NLP[FastAPI + spaCy + 566 skill taxonomy entries]
 API --> Gateway[Zod-validated LLM gateway]
 Gateway --> Cache[(Mongo LLM cache)]
 Gateway --> Mock[Default deterministic mock]
 Gateway -. Optional free quota / local .-> Providers[Gemini · Groq · Ollama]
 API --> Vector[VectorStore interface]
 Vector --> Atlas[Atlas Vector Search adapter]
 Vector --> Cosine[Local deterministic cosine fallback]
 API --> PDF[PDFKit]
 Browser --> Speech[Web Speech · MediaRecorder · typed input]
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

Set `JWT_SECRET` to a private random value at least 16 characters long. Keep `LLM_PROVIDER=mock` and leave the optional provider keys blank for the key-free configuration. Start the services:

```bash
docker compose up --build
```

In a second terminal, seed the practice bank:

```bash
docker compose exec server npm run seed
```

Open <http://localhost:5173>. The API health endpoint is <http://localhost:4000/health>; the NLP health endpoint is <http://localhost:8001/health>. MongoDB is published at `localhost:27017`.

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

The service loads `en_core_web_sm` if installed, otherwise it uses a blank English spaCy pipeline. Taxonomy matching still works in the fallback case. The skills taxonomy contains 300+ canonical skills with aliases.

## Environment variables

Copy `.env.example` to `.env`. `server/.env.example`, `client/.env.example`, and `nlp-service/.env.example` document each service’s settings. Never commit `.env` or API keys.

| Variable                                           | Default                     | Purpose                                                                    |
| -------------------------------------------------- | --------------------------- | -------------------------------------------------------------------------- |
| `NODE_ENV`                                         | `development`               | Node environment                                                           |
| `PORT`                                             | `4000`                      | Express listen port                                                        |
| `CLIENT_ORIGIN`                                    | `http://localhost:5173`     | CORS allowlist                                                             |
| `MONGODB_URI`                                      | local Community DB          | Mongo connection                                                           |
| `JWT_SECRET`                                       | development placeholder     | Replace with a private 16+ character value                                 |
| `JWT_EXPIRES_IN`                                   | `7d`                        | Access token lifetime                                                      |
| `LLM_PROVIDER`                                     | `mock`                      | `mock`, `ollama`, or an explicitly configured free-quota provider          |
| `GEMINI_API_KEY`, `GEMINI_MODEL`                   | blank / configured default  | Optional Google AI Studio free quota; key is never needed in mock mode     |
| `GROQ_API_KEY`, `GROQ_MODEL`, `GROQ_WHISPER_MODEL` | blank / configured defaults | Optional Groq free quota; used only when explicitly configured             |
| `OLLAMA_BASE_URL`, `OLLAMA_MODEL`                  | local Ollama                | Optional locally run open model; no API key                                |
| `NLP_SERVICE_URL`                                  | `http://localhost:8000`     | Internal FastAPI service URL                                               |
| `ATLAS_VECTOR_INDEX`                               | blank                       | Optional Atlas Vector Search index; local cosine fallback works without it |
| `VITE_API_URL`                                     | `http://localhost:4000`     | API URL used by the browser client                                         |
| `HOST`, `PORT` (NLP)                               | `0.0.0.0`, `8000`           | FastAPI bind address and port                                              |

The server limits authenticated AI-backed requests to 40 per user every 15 minutes. The app also has a general API request limit. LLM results are schema-validated, cached in MongoDB for 30 days, retried once for invalid JSON, and fall back to deterministic mock output when a provider is unavailable. Mock mode never sends candidate data to a remote model. Optional free-quota providers can have changing limits; keep their keys blank to ensure no provider calls.

### Vector search choice

Local role similarity uses a deterministic 256-dimensional hashed-token vector with cosine scoring; this requires no model download, key, or network service. The `VectorStore` interface has an Atlas Vector Search adapter and automatically falls back to local cosine when no index is configured or the Atlas query is unavailable.

To use Atlas Vector Search later, create a Vector Search index on the `jobdescriptions` collection with a `vector` field named `embedding` (dimensions `256`, similarity `cosine`) and a `filter` field named `userId`. Set the index name in `ATLAS_VECTOR_INDEX`. This optional path does not affect local development.

## First-use workflow

1. Create an account and fill in **My profile** with your real experience.
2. Add a target role in **Job descriptions** and select it in the top bar.
3. In **Resume studio**, either generate a factual resume from your profile or upload a text-based PDF to review its required-skill match against the selected JD. Uploaded resumes are processed in memory and are not saved; scanned PDFs requiring OCR are unsupported.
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
npm run seed                # seed local MongoDB with 240 MCQs and 40 interview prompts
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

No deployment has been performed. The root `vercel.json` describes the static Vite client build; `render.yaml` describes free-plan Docker services for the API and NLP service. Before using them, create a free MongoDB database if needed and configure `MONGODB_URI`, a secret `JWT_SECRET`, `CLIENT_ORIGIN`, and Vercel’s `VITE_API_URL`. Keep `LLM_PROVIDER=mock` for the key-free setup. Review each platform’s current free-tier terms before deploying; do not select a paid plan or enable billing.
