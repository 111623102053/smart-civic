# SMART CIVIC

**AI-powered civic issue reporting and municipal service management.**

SMART CIVIC is a complete, responsive web platform that lets citizens report civic problems, lets administrators verify and route them, lets department officers manage field work, and lets field workers complete jobs from a mobile-first workspace. A separate Python AI service classifies issues, predicts priority and resolution time, detects duplicates, finds hotspots, and powers a bilingual English/Tamil assistant.

> **Live deployment:** <https://smartcivic-web.onrender.com>
> API health: <https://smartcivic-api-wezo.onrender.com/api/health> · AI health: <https://smartcivic-ai-mj20.onrender.com/health>

The project is a single web application with three deployable services:

| Service | Stack | Location |
| --- | --- | --- |
| Web client | React 18, Vite 6, TypeScript, Tailwind CSS | `apps/web` |
| REST API | NestJS 11, Prisma 6, PostgreSQL, Socket.IO | `apps/api` |
| AI service | Python 3.12, FastAPI, scikit-learn | `apps/ai` |

There are **no mobile/native apps**. Field workers use the same responsive web client, optimised for phones.

---

## Highlights

- **Public experience** — landing page, live public analytics dashboard, interactive Leaflet issue map, complaint tracking by tracking ID, how-it-works, contact and legal pages, English/Tamil language switch, and an always-available AI assistant.
- **Four role-based flows** — citizen, administrator, department officer, field worker, each with its own login/register route and dashboard.
- **Complete complaint lifecycle** — 14 statuses from `SUBMITTED` to `RESOLVED`, including rejection, duplicate review, reopen, escalation and hold. Workers submit completion evidence; only administrators/officers can resolve.
- **AI service** — text and image classification, priority prediction, resolution-time prediction, duplicate detection, hotspot detection, analytics narrative, EN/TA chatbot, browser voice transcription.
- **Municipal operations** — department and category catalog, department-scoped officer access, worker assignment, progress updates with photos, SLA due dates, CSV export, audit log.
- **Real-time notifications** — persistent notifications plus a Socket.IO gateway on the `/ws` namespace.
- **Security** — JWT access tokens, hashed rotating refresh tokens, RBAC guards, department scoping, validation, rate limiting, Helmet, CORS allow-list, upload restrictions, audit trail.
- **Bilingual UI** — English and Tamil with `Noto Sans Tamil`; AI replies follow the script the user writes.
- **20 PostgreSQL tables** — full schema in `apps/api/prisma/schema.prisma`, PostGIS-ready deployment image.
- **Tested** — NestJS unit tests, Supertest end-to-end tests, and Pytest tests for the AI service.
- **Deployment ready** — live on Render (static web client + API + AI + PostgreSQL) and runnable with Docker Compose (all services + PostGIS + Redis).

---

## Repository layout

```
smart-civic/
├── apps/
│   ├── api/                    NestJS REST API
│   │   ├── prisma/
│   │   │   ├── schema.prisma   20-table PostgreSQL schema
│   │   │   └── seed.ts         demo departments, users, 30 complaints
│   │   ├── src/
│   │   │   ├── auth/           login, register, refresh rotation, profile
│   │   │   ├── complaints/     lifecycle, RBAC, assignment, review
│   │   │   ├── analytics/      public/scoped analytics, CSV export
│   │   │   ├── ai/             proxy to the Python AI service + fallbacks
│   │   │   ├── notifications/  REST + Socket.IO gateway
│   │   │   ├── users/          approvals, worker directory, admin tools
│   │   │   ├── catalog/        departments and categories
│   │   │   ├── uploads/        local disk image uploads
│   │   │   ├── worker/         live worker location
│   │   │   └── audit/          audit log queries
│   │   ├── test/               Supertest e2e suite
│   │   └── Dockerfile
│   ├── web/                    React + Vite client
│   │   ├── src/
│   │   │   ├── pages/          public, citizen, admin, officer, worker
│   │   │   ├── components/     UI kit, maps, charts, chatbot, lifecycle UI
│   │   │   ├── lib/            API client, auth, socket, i18n, utils
│   │   │   └── i18n/           en.ts / ta.ts
│   │   ├── nginx.conf          SPA + API/uploads/socket proxy
│   │   └── Dockerfile
│   └── ai/                     FastAPI AI service
│       ├── main.py             HTTP endpoints
│       ├── services/           text, image, chat, hotspots, narrative, voice
│       ├── tests/              Pytest suite
│       └── Dockerfile
├── docs/                       architecture, API, deployment, security, testing
├── scripts/                    Windows start-host / stop-host helpers
├── docker-compose.yml          all-in-one local/production stack
├── render.yaml                 Render Blueprint (web + API + AI + PostgreSQL)
├── vercel.json                 Vercel frontend configuration
└── .env.example                every supported environment variable
```

---

## Quick start (local development)

### Prerequisites

- Node.js **20+** and npm **10+**
- Python **3.11/3.12** (3.13 works for the rule-based service)
- PostgreSQL **16+** (tested locally with PostgreSQL 18; PostGIS optional locally)
- Docker Desktop only if you want the containerised path

### 1. Install dependencies

```bash
npm install
python -m pip install -r apps/ai/requirements.txt
```

Using a virtual environment is recommended:

```bash
python -m venv .venv
# Windows
.venv\Scripts\activate
# macOS/Linux
source .venv/bin/activate
pip install -r apps/ai/requirements.txt
```

### 2. Configure the environment

```bash
cp .env.example .env            # Windows: copy .env.example .env
```

The example points at a local PostgreSQL instance on **port 5433**:

```env
DATABASE_URL="postgresql://postgres@localhost:5433/smartcivic?schema=public"
```

If your PostgreSQL runs on the default port, change it to `5432` and add your password if needed. Create the database once:

```sql
CREATE DATABASE smartcivic;
```

### 3. Create the schema and seed demo data

```bash
npm run db:generate
npm run db:setup        # prisma db push + seed
```

The seed creates 6 departments, 8 categories, 19 users and 30 complaints covering every workflow status.

### 4. Run the services

All three services:

```bash
npm run dev:all
```

API + web only (the AI service falls back to deterministic bilingual results when it is offline):

```bash
npm run dev
```

Or run each service separately:

```bash
npm run start:dev -w @smartcivic/api     # http://localhost:4000/api
npm run dev -w @smartcivic/web           # http://localhost:5173
npm run ai:dev                           # http://localhost:8001
```

Open:

- Web app — <http://localhost:5173>
- API health — <http://localhost:4000/api/health>
- Swagger — <http://localhost:4000/docs>
- AI health — <http://localhost:8001/health>

### Host the production build on this machine

To serve the built app on the LAN instead of running the dev server:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/start-host.ps1 -Build
```

This starts PostgreSQL, the API, the AI service, and the built web app on port `4173`, then prints the local-network URL. Stop it with:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/stop-host.ps1
```

See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md#windows-local-production-host) for firewall and logging notes.

### 5. Demo accounts

| Role | Email | Password | Notes |
| --- | --- | --- | --- |
| Citizen | `citizen@smartcivic.gov` | `Citizen@123` | Seeded complaints and feedback |
| Administrator | `admin@smartcivic.gov` | `Admin@123` | Full municipal administration |
| Super admin | `superadmin@smartcivic.gov` | `SuperAdmin@123` | Seeded from environment |
| Department officer | `officer@smartcivic.gov` | `Officer@123` | Public Works department |
| Sanitation officer | `sanitation.officer@smartcivic.gov` | `Officer@123` | Sanitation-scoped queue |
| Field worker | `worker@smartcivic.gov` | `Worker@123` | Public Works field worker |
| Sanitation worker | `sanitation.worker@smartcivic.gov` | `Worker@123` | Sanitation field worker |
| Pending officer | `pending.officer@smartcivic.gov` | `Officer@123` | Demonstrates approval workflow |

Additional seeded accounts exist for every department (`water.*`, `electricity.*`, `parks.*`, `safety.*`). See `apps/api/prisma/seed.ts`.

---

## Using the application

### Citizen

1. Sign in at `/login/citizen` or register at `/register/citizen`.
2. Open **New Complaint**, add a title, description, photo and optional GPS location.
3. Review the AI category, priority and duplicate warning, then submit.
4. Track the complaint from **My Complaints** or the public **Track Complaint** page.
5. After resolution, rate the service and optionally reopen the complaint.

### Administrator

- Verify or reject new complaints.
- Assign complaints to departments and field workers.
- Review completion evidence and resolve, request more work, hold or escalate.
- Approve/reject/suspend officers and workers; manage departments and categories.
- Inspect analytics, public insights, CSV exports and the audit log.

### Department officer

- Sees only their department's complaints and workers.
- Assigns workers, monitors progress, reviews completed work.
- Uses department-scoped analytics and worker directory.

### Field worker

- Mobile-first dashboard with today's tasks, overdue badges and priority ordering.
- Accepts a task, starts work, posts progress (with photos), shares live GPS location.
- Submits completion with remarks and at least one completion photo.
- Cannot mark a complaint `RESOLVED`; an officer/admin must approve the completion.

### Complaint statuses

`SUBMITTED` → `UNDER_VERIFICATION` → `VERIFIED` → `ASSIGNED_TO_DEPARTMENT` → `ASSIGNED_TO_WORKER` → `ACCEPTED` → `IN_PROGRESS` → `COMPLETED_PENDING_REVIEW` → `RESOLVED`

Side paths: `REJECTED`, `REOPENED`, `ESCALATED`, `ON_HOLD`, `DUPLICATE`.

Transitions are validated on the server; invalid jumps return HTTP 400 and every transition is written to `complaint_status_history`.

---

## Database

The Prisma schema defines **20 tables**:

1. `users`
2. `user_profiles`
3. `departments`
4. `complaint_categories`
5. `complaints`
6. `complaint_images`
7. `complaint_assignments`
8. `complaint_status_history`
9. `complaint_progress`
10. `complaint_feedback`
11. `complaint_duplicates`
12. `complaint_escalations`
13. `notifications`
14. `ai_predictions`
15. `ai_chat_sessions`
16. `ai_chat_messages`
17. `audit_logs`
18. `voice_transcriptions`
19. `refresh_tokens`
20. `worker_locations`

Complaint coordinates are stored as indexed `latitude`/`longitude` doubles, which keeps the schema portable. The Docker deployment uses `postgis/postgis:16-3.4`, so a PostGIS `geography` column and spatial indexes can be added without changing the stack.

Common database commands:

```bash
npm run db:generate                 # regenerate Prisma client
npm run db:push                     # sync schema (development)
npm run db:migrate                  # create a migration (development)
npm run db:seed                     # reseed demo data
npm run db:setup                    # push + seed
```

> `prisma db push` is used for the demo. For a production database with retained data, use `prisma migrate deploy` with committed migrations (see `docs/DEPLOYMENT.md`).

---

## AI service

The FastAPI service exposes:

| Endpoint | Purpose |
| --- | --- |
| `GET /health` | Service status and capabilities |
| `POST /analyze` | Combined text + optional image analysis |
| `POST /classify-text` | Category classification |
| `POST /predict-priority` | Priority prediction |
| `POST /predict-resolution` | Resolution-time estimate |
| `POST /detect-duplicate` | TF-IDF/cosine duplicate detection |
| `POST /classify-image` | Image label prediction |
| `POST /chat` | Bilingual civic assistant |
| `POST /transcribe` | Voice transcription metadata/fallback |
| `POST /hotspots` | Complaint clustering |
| `POST /narrative` | Natural-language analytics summary |
| `GET /categories` | Supported AI category codes |

Protected endpoints require `X-AI-Token`. The default development token is `smart-civic-ai-dev-token`; set `AI_SERVICE_TOKEN` in production.

The service is deterministic and works offline. If an OpenAI-compatible key is configured (`OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`), the chatbot augments rule-based answers with an LLM and falls back safely on error. The NestJS API also has deterministic fallbacks if the Python service is unreachable, so complaint creation never depends on AI uptime.

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | API + web with hot reload |
| `npm run dev:all` | API + web + AI |
| `npm run ai:dev` | AI service with reload |
| `npm run build` | Production build of API and web |
| `npm start` | Run the built API |
| `npm test` | API unit tests + AI Pytest suite |
| `npm run test:ai` | AI Pytest suite only |
| `npm run test:e2e -w @smartcivic/api` | Supertest end-to-end suite |
| `npm run db:*` | Prisma generate/push/migrate/seed/setup |
| `npm run format` | Prettier across the workspace |

---

## Deployment

Three supported paths:

1. **Docker Compose (everything)** — `docker compose up --build`
   - Web on `http://localhost:8080`
   - API on `http://localhost:4000`
   - AI on `http://localhost:8001`
   - PostgreSQL/PostGIS on `5432`, Redis on `6379`
2. **Render (managed, live)** — static web client, API, AI and PostgreSQL from one Blueprint. Live at <https://smartcivic-web.onrender.com>. See `render.yaml` and `docs/DEPLOYMENT.md`.
3. **Any Node/Python host** — build the API and web separately; run the FastAPI service with Uvicorn; point `DATABASE_URL` at PostgreSQL.

Full instructions, environment matrices, and post-deploy checks are in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

---

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — system design, modules, data model, lifecycle.
- [`docs/API.md`](docs/API.md) — REST endpoints, auth, payloads, status codes, Socket.IO events.
- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) — Render, Docker, environment variables, operations.
- [`docs/SECURITY.md`](docs/SECURITY.md) — auth model, RBAC, threat mitigations, hardening checklist.
- [`docs/TESTING.md`](docs/TESTING.md) — unit, e2e, AI tests, manual verification matrix.

Swagger UI is generated at `/docs` when the API is running.

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Can't reach database server` | Start PostgreSQL and confirm the host/port in `DATABASE_URL` (local example uses `5433`). |
| `P1001` / connection refused | Create the `smartcivic` database, or run `docker compose up database`. |
| Prisma `EPERM ... query_engine-windows.dll.node` | Stop any running API process before `prisma generate` on Windows. |
| `Module not found: ./prisma/prisma.module` after build | Run `npm run build` again; `tsconfig.build.json` must include `prisma` in the output. |
| Uploads return 404 | Ensure `UPLOAD_DIR` exists and the API serves `/uploads`; in Docker the volume is `smartcivic_uploads`. |
| AI calls fail but app still works | Start the AI service on port `8001`; the API falls back to deterministic analysis. |
| WebSocket not connecting | Check `VITE_WS_URL`; nginx/Vite must proxy `/socket.io` and the API must allow the web origin. |
| Tamil text shows boxes | `Noto Sans Tamil` is bundled via Google Fonts; check network access or self-host the font. |
| Camera/voice unavailable | Browser APIs require HTTPS (or localhost) and user permission; file upload and typed input are the fallbacks. |
| e2e tests fail with demo lookups | Run `npm run db:seed` first; the e2e suite intentionally uses the seeded demo database. |

---

## License

This project is provided for demonstration and evaluation. Add your own license before commercial distribution.
