# Testing

SMART CIVIC has three automated suites and a manual verification matrix:

| Suite | Tool | Location | Scope |
| --- | --- | --- | --- |
| API unit tests | Jest | `apps/api/src/**/*.spec.ts` | Lifecycle state machine and shared utilities |
| API end-to-end tests | Jest + Supertest | `apps/api/test/app.e2e-spec.ts` | Real HTTP against a running Nest app and seeded PostgreSQL |
| AI service tests | Pytest | `apps/ai/tests/test_service.py` | Classification, duplicate, chat, hotspots, auth, narrative |

There is no frontend unit-test suite in this build; the UI is verified manually and with the browser-based checklist below.

---

## Prerequisites

1. PostgreSQL is running and `DATABASE_URL` points at it.
2. The schema is pushed and demo data is seeded:

```bash
npm install
npm run db:generate
npm run db:push
npm run db:seed
```

3. Python dependencies are installed:

```bash
python -m pip install -r apps/ai/requirements.txt
```

The e2e suite intentionally runs against the **seeded demo database**, not a separate test database. That keeps it fast and exercises the same data the UI uses, but it also means:

- Run `npm run db:seed` before e2e when data may have drifted.
- Do not point e2e at production.
- Tests read `SC-26-1001` and the seeded demo accounts; reseeding restores them.

---

## Commands

| Command | What it runs |
| --- | --- |
| `npm test` | API unit tests, then AI Pytest |
| `npm run test -w @smartcivic/api` | API unit tests only |
| `npm run test:e2e -w @smartcivic/api` | Supertest e2e suite |
| `npm run test:ai` | AI Pytest suite |
| `npm run build` | Production build of API and web (also a type check) |
| `npm run lint -w @smartcivic/web` | TypeScript check (`tsc --noEmit`) |

All Jest suites run with `--runInBand` to avoid database contention.

---

## API unit tests

Files:

- `apps/api/src/common/complaint-state.spec.ts`
- `apps/api/src/common/utils.spec.ts`

### Lifecycle state machine

| Test | Assertion |
| --- | --- |
| transition table completeness | Every `ComplaintStatus` has an entry |
| happy path | `SUBMITTED → … → RESOLVED` is walkable |
| worker cannot resolve | A jump from worker-owned status directly to `RESOLVED` throws |
| completion review required | `IN_PROGRESS → RESOLVED` is rejected; `COMPLETED_PENDING_REVIEW` is required |
| citizen reopen | `RESOLVED → REOPENED` is allowed |
| action-specific source statuses | `allowedFrom` guards reject wrong-state actions |
| terminal states | `RESOLVED`, `REJECTED`, `DUPLICATE` are not in the active queue |
| pending work | `ESCALATED` and `ON_HOLD` remain pending |

### Utilities

| Test | Assertion |
| --- | --- |
| tracking ID format | Matches `SC-YY-XXXXXX` |
| tracking ID uniqueness | Repeated generation yields distinct IDs |
| distance | Chennai-scale haversine results are correct |
| zero distance | Identical coordinates return 0 |
| CSV escaping | Quotes, commas and newlines are escaped |
| role labels | Human-readable labels are produced |

Expected result: **14 passing**.

---

## API end-to-end tests

File: `apps/api/test/app.e2e-spec.ts`
Config: `apps/api/test/jest-e2e.json` (30 s timeout, `ts-jest`).

The suite boots the full Nest application with the real Prisma client and calls it over HTTP with Supertest.

### Health and public data (5)

- `GET /api/health` works without a token.
- `GET /api/analytics/public` returns aggregate data.
- `GET /api/complaints/track/SC-26-1001` returns the seeded complaint.
- Unknown tracking IDs return `404`.
- `GET /api/complaints/nearby` validates coordinates (`400` on bad input).

### Authentication and RBAC (8)

- Invalid credentials return `401`.
- Signing in through the wrong role portal returns `403`.
- `GET /api/auth/me` returns the authenticated profile.
- Protected routes require a token (`401` without one).
- Citizens are blocked from admin endpoints (`403`).
- Admins can list users.
- Refresh tokens rotate and reuse is rejected.
- Registration payload validation rejects weak/short input.

### Complaint access scoping (3)

- A citizen list contains only their own complaints.
- A worker list contains only tasks assigned to them.
- Workers cannot call review/resolve actions (`403`).

Expected result: **16 passing** against a freshly seeded database.

### Notes

- The suite logs in with the seeded demo accounts (`admin@`, `citizen@`, `worker@`).
- If a demo password was changed manually, reseed or update the test credentials.
- The e2e suite does not start the AI service; the API's deterministic fallbacks keep creation tests stable.

---

## AI service tests

File: `apps/ai/tests/test_service.py`
Config: `apps/ai/tests/conftest.py` sets `AI_SERVICE_TOKEN` and provides a FastAPI `TestClient`.

| Test | Assertion |
| --- | --- |
| `test_health` | Health returns `ok` and capabilities |
| `test_analyze_road_damage` | English pothole text maps to `road-damage` with priority/resolution output |
| `test_analyze_tamil_water_leakage` | Tamil text is classified correctly and language is detected |
| `test_priority_critical_signal` | Urgent vocabulary raises priority |
| `test_duplicate_detection` | Similar descriptions score above threshold; dissimilar ones do not |
| `test_chat_english_and_tamil` | Replies follow the message script (English vs Tamil) |
| `test_hotspots_cluster` | Nearby points form a cluster with a centre and count |
| `test_narrative` | Stats produce a readable summary |
| `test_categories_taxonomy` | Category codes match the seeded catalog |
| `test_rejects_unauthorised_when_token_required` | Missing `X-AI-Token` returns `401`/`403` |

Expected result: **10 passing**.

Run directly:

```bash
python -m pytest apps/ai/tests -q
```

---

## What is not covered automatically

- Frontend component rendering and routing.
- File uploads to disk (covered manually).
- Socket.IO delivery (covered manually with two browsers).
- Email/SMS/push delivery (not implemented).
- Load, soak and security testing.

For a production project, add:

- **Frontend:** Vitest + React Testing Library for forms, guards and lifecycle action visibility; Playwright for the critical journeys.
- **API:** integration tests for every transition (not just the state map), upload validation, throttling and cross-department denial.
- **AI:** contract tests that pin the JSON shape consumed by the NestJS proxy.
- **Security:** `npm audit`, `pip-audit`, and an authenticated DAST scan.

---

## Manual verification matrix

These journeys were exercised in a browser against the running stack (web `5173`, API `4000`, AI `8001`).

### Public

- [x] Landing page loads; hero, features and CTAs render.
- [x] Public dashboard shows KPIs and charts without login.
- [x] Public map renders markers and popups.
- [x] Track complaint with `SC-26-1001` returns the timeline.
- [x] Unknown tracking ID shows a friendly not-found state.
- [x] Language switch changes navigation, labels and `<html lang>`.
- [x] Header and footer “How it works” open `/how-it-works` with all lifecycle stages.
- [x] Footer Product, Support and Legal links open real routes; Administrator link is absent.
- [x] Footer “Help centre” and the contact-page assistant button open the chatbot.
- [x] `/privacy`, `/terms`, `/accessibility` and `/contact` render in English and Tamil.
- [x] Announced categorised complaint cards show icons, not raw category-icon names.

### Auth

- [x] Citizen login/registration works; new citizen is active immediately.
- [x] Admin login works; wrong-portal login is rejected with a clear message.
- [x] Officer/worker login works; pending officer is blocked until approved.
- [x] Admin invite code path creates an active admin.
- [x] Logout clears the session; refresh rotates silently.
- [x] Protected routes redirect unauthenticated users.

### Citizen

- [x] Create complaint with title, description, photo and GPS.
- [x] AI category/priority suggestion appears and can be accepted.
- [x] Duplicate warning appears for similar nearby text.
- [x] Tracking ID is shown after submit and listed in **My Complaints**.
- [x] Detail page shows status timeline, images and AI panel.
- [x] Feedback can be submitted after resolution.
- [x] Reopen is available on a resolved complaint.

### Admin

- [x] Verify a complaint → `VERIFIED`.
- [x] Assign department → `ASSIGNED_TO_DEPARTMENT`.
- [x] Worker dropdown is filtered to the complaint's department.
- [x] Assign worker → `ASSIGNED_TO_WORKER`.
- [x] Approve/reject pending officers and workers.
- [x] Department and category CRUD.
- [x] Audit log lists recent actions.
- [x] CSV export downloads `text/csv` with the expected filename and headers.
- [x] Analytics charts and public insights load.

### Worker

- [x] Mobile-first task list shows priority, due date and overdue badge.
- [x] Accept → `ACCEPTED`; start → `IN_PROGRESS`.
- [x] Progress update with note, percent and photo.
- [x] Complete with remarks + photo → `COMPLETED_PENDING_REVIEW`.
- [x] Share-location button requests GPS and stores a point.
- [x] Worker cannot resolve; no resolve action is shown.

### Officer

- [x] Department-scoped complaint list.
- [x] Review completion and approve → `RESOLVED`.
- [x] Reject completion → back to `IN_PROGRESS`.
- [x] Escalate and hold actions.
- [x] Department-scoped worker directory.
- [x] Analytics scoped to department.
- [x] Tamil labels render with the Tamil font stack.

### Cross-cutting

- [x] Notification bell shows unread count and recent items.
- [x] Socket.IO connects with the access token and logs role rooms.
- [x] Chatbot opens, sends a message and persists the session.
- [x] Chatbot is available bottom-right on public pages and in every role layout.
- [x] Camera action opens the live camera modal on HTTPS/localhost and falls back to the gallery input when a camera is unavailable.
- [x] Photo capture works on the new-complaint form (camera or gallery).
- [x] Tamil chatbot question receives a Tamil answer.
- [x] Uploaded image loads from `/uploads/...`.
- [x] API health, AI health and web root return `200`.
- [x] All role dashboards and key pages fit at 390/768/820/1440 px without horizontal overflow.
- [x] Production build succeeds for API and web.

### Responsive pass

Automated Chromium checks were run against the live dev stack at **390, 768/820 and 1440 px** for:

- all four role dashboards,
- public home, public dashboard and tracking,
- citizen complaint list and new-complaint form,
- admin complaint list, analytics, users, audit and departments,
- officer complaint list and analytics,
- worker task list, task detail and profile.

Result: every page fit the viewport with no horizontal overflow, no page errors and no blank screens. The check measured `document.documentElement.scrollWidth` against `window.innerWidth` and failed on any difference greater than 1 px.

Two mobile overflows were found and fixed during this pass (public dashboard and admin/officer analytics charts and map cards needed `min-w-0` on grid children).

### Still recommended before release

- [ ] Responsive pass at 360 px and 1024 px, plus landscape orientation.
- [ ] Keyboard-only navigation and screen-reader labels.
- [ ] Cross-browser check (Chrome, Edge, Firefox, Safari).
- [ ] Slow-network and AI-offline behaviour.
- [ ] Large dataset performance (1k+ complaints).

---

## Troubleshooting test runs

| Symptom | Fix |
| --- | --- |
| `P1001` / connection refused | Start PostgreSQL and check `DATABASE_URL`. |
| e2e `404` for `SC-26-1001` | Run `npm run db:seed`. |
| e2e login failures | Demo password changed — reseed. |
| `EPERM ... query_engine-windows.dll.node` | Stop the running API before `prisma generate` on Windows. |
| Pytest import errors | Run from the repository root; `conftest.py` adds `apps/ai` to `sys.path`. |
| AI tests return `401` | The fixture sets `AI_SERVICE_TOKEN`; ensure no stale env override. |
| Jest hangs | Suites use `--runInBand`; make sure no other process holds the Prisma pool. |
| Build fails on types | Run `npm run build` after `prisma generate` so the client types match the schema. |

---

## CI outline

A minimal pipeline:

```yaml
steps:
  - checkout
  - setup-node 20 + cache npm
  - npm ci
  - npm run db:generate
  - npm run build
  - npm test
  - setup-python 3.12 + pip install -r apps/ai/requirements.txt
  - npm run test:ai

  # e2e job with a PostgreSQL service
  - npm run db:push
  - npm run db:seed
  - npm run test:e2e -w @smartcivic/api
```

Use a disposable PostgreSQL service container for CI and seed it in the job. Keep the AI tests independent of the database; they already are.
