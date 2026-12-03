# Architecture

SMART CIVIC is a three-service web platform. The React client talks to a NestJS REST API for all business logic and to a Socket.IO gateway for real-time notifications. The NestJS API calls a separate FastAPI service for AI analysis but degrades gracefully when the AI service is unavailable.

```
┌───────────────────────────────────────────────────────────────────────┐
│                         Browser (React SPA)                           │
│  public pages · citizen · admin · officer · worker · EN/TA · Leaflet  │
└───────────┬───────────────────────────────┬───────────────────────────┘
            │ HTTPS /api                    │ WSS /ws (Socket.IO)
            ▼                               ▼
┌───────────────────────────────────────────────────────────────────────┐
│                         NestJS API (:4000)                            │
│  Auth · RBAC · Complaints · Analytics · Users · Catalog · Uploads     │
│  Notifications REST + Gateway · Audit · Worker location · AI proxy    │
└───────┬───────────────────────┬───────────────────────┬───────────────┘
        │ Prisma                │ HTTP + X-AI-Token     │ fs / optional cloud
        ▼                       ▼                       ▼
┌──────────────────┐   ┌──────────────────────┐   ┌────────────────────┐
│ PostgreSQL 16+   │   │ FastAPI AI (:8001)   │   │ uploads/ (local)   │
│ 20 tables        │   │ text · image · chat  │   │ or Cloudinary      │
│ PostGIS-ready    │   │ hotspots · narrative │   └────────────────────┘
└──────────────────┘   └──────────────────────┘
```

Redis is optional and only used when configured for Socket.IO fan-out/caching. The default single-instance deployment does not require it.

---

## Design principles

1. **One web app, four roles.** No native applications. Field workers get a mobile-first layout inside the same SPA.
2. **Server-authoritative workflow.** The client may hide actions, but every transition, assignment and permission check is enforced again in NestJS.
3. **Graceful AI degradation.** Complaint creation, classification fallbacks, duplicate hints and chatbot replies work without the Python service.
4. **Portable database.** Geographic data is stored as indexed latitude/longitude doubles. The Docker image is PostGIS-enabled for future spatial queries.
5. **Auditable by default.** Every sensitive action writes an `audit_logs` row; every lifecycle change writes `complaint_status_history`.
6. **Bilingual from the start.** UI strings live in `en.ts`/`ta.ts`; user-generated content is stored as written.

---

## Services

### Web client (`apps/web`)

- React 18 + Vite 6 + TypeScript.
- React Router 6 with role-protected route groups.
- TanStack Query 5 for server state, caching and invalidation.
- Axios client with access-token injection and single-flight refresh on 401.
- Tailwind CSS design system (`civic`, `saffron` palettes), rounded surfaces, responsive layouts.
- Recharts for dashboards, Leaflet/OpenStreetMap for maps.
- i18next with English/Tamil resources and `Noto Sans Tamil`.
- Sonner toasts, React Hook Form + Zod forms.
- Socket.IO client for live notification updates.

Key route groups:

| Group | Paths | Guard |
| --- | --- | --- |
| Public | `/`, `/public-dashboard`, `/track`, `/how-it-works`, `/contact`, `/privacy`, `/terms`, `/accessibility`, `/login/:role`, `/register/:role` | none |
| Citizen | `/citizen/dashboard`, `/citizen/complaints`, `/citizen/complaints/new`, `/citizen/profile` | `CITIZEN` |
| Admin | `/admin/dashboard`, `/admin/complaints`, `/admin/users`, `/admin/departments`, `/admin/analytics`, `/admin/audit` | `ADMIN` |
| Officer | `/officer/dashboard`, `/officer/complaints`, `/officer/workers`, `/officer/analytics` | `OFFICER` |
| Worker | `/worker/dashboard`, `/worker/tasks`, `/worker/tasks/:id`, `/worker/profile` | `WORKER` |

### API (`apps/api`)

NestJS 11 with one module per domain:

| Module | Responsibility |
| --- | --- |
| `auth` | Registration per role, login, JWT issue, refresh rotation, logout, profile, password change, approvals |
| `users` | Admin user list/stats, worker directory, status changes, profile edits |
| `catalog` | Departments and complaint categories (CRUD for admins) |
| `complaints` | Create/list/track/detail, lifecycle actions, assignment, duplicates, feedback |
| `analytics` | Public dashboard, scoped overview, departments, hotspots, insights, CSV export |
| `notifications` | Persistent notifications + Socket.IO gateway (`/ws`) |
| `ai` | Authenticated proxy to FastAPI, chat session persistence, fallbacks |
| `uploads` | Multer image uploads with type/size limits and static serving |
| `worker` | Live worker location upsert/history |
| `audit` | Admin audit-log query |
| `prisma` | Database client lifecycle |
| `common` | Guards, decorators, interceptors, filters |

Cross-cutting: global `ValidationPipe` (`whitelist`, `transform`), Helmet, CORS allow-list, throttling, global exception filter, Prisma error mapping.

### AI service (`apps/ai`)

FastAPI application exposing text classification, priority/resolution prediction, duplicate detection, image classification, chatbot, transcription metadata, hotspots and narrative generation. Models are lightweight and deterministic:

- TF-IDF-style keyword scoring with calibrated confidence for text.
- Category seeds that match the database category codes (`road-damage`, `water-leakage`, …).
- Cosine similarity over normalized descriptions for duplicate detection.
- Heuristic image labels and confidence when no vision model is configured.
- Rule-based bilingual chat with optional OpenAI-compatible augmentation.
- Browser speech recognition is the primary voice path; `/transcribe` stores metadata and offers a deterministic fallback.

See [`API.md`](API.md) for endpoints and [`SECURITY.md`](SECURITY.md) for token handling.

---

## Request and data flow

### Complaint creation

1. Citizen submits title, description, category, optional coordinates/address/ward, language and uploaded image URLs.
2. API validates the payload, generates a unique tracking ID (`SC-YY-XXXXXX`), and calls `/analyze` plus `/detect-duplicate` when AI is available.
3. AI results are stored on the complaint (`aiCategory`, `aiPriority`, `aiResolutionHours`, confidence) and in `ai_predictions`.
4. The complaint is created in `SUBMITTED` (or immediately routed if the citizen selects a category), with `dueAt` derived from the category SLA.
5. Initial status history, audit log, citizen notification and admin notifications are written.
6. If duplicate candidates exist, a `complaint_duplicates` row is created for administrator review.

### Lifecycle

```
SUBMITTED
  ├─ verify ─────────────► VERIFIED
  │                          └─ assign department ─► ASSIGNED_TO_DEPARTMENT
  │                                                      └─ assign worker ─► ASSIGNED_TO_WORKER
  │                                                                            ├─ accept ─► ACCEPTED
  │                                                                            │             └─ start ─► IN_PROGRESS
  │                                                                            │                          ├─ progress (photos) ─► IN_PROGRESS
  │                                                                            │                          └─ complete ─► COMPLETED_PENDING_REVIEW
  │                                                                            │                                             ├─ review approve ─► RESOLVED
  │                                                                            │                                             └─ review reject ─► IN_PROGRESS
  │                                                                            ├─ escalate ─► ESCALATED
  │                                                                            └─ hold ─► ON_HOLD
  ├─ reject ─────────────► REJECTED
  └─ duplicate review ───► DUPLICATE

RESOLVED ─ reopen ───────► REOPENED ─ verify ─► VERIFIED …
```

Rules enforced server-side:

- Only admins verify/reject at intake; officers can handle their department's later stages.
- An administrator can assign a department; admins and officers can assign a worker.
- A worker must belong to the complaint's department.
- Only the assigned worker can accept/start/progress/complete a task.
- Workers **cannot** resolve; they submit `COMPLETED_PENDING_REVIEW`.
- Only an admin or the department officer can approve completion (`RESOLVED`) or send it back (`IN_PROGRESS`).
- Reopen is citizen-only and allowed from `RESOLVED`/`REJECTED`/`DUPLICATE`.
- Escalation creates a `complaint_escalations` record with an increasing level; resolution closes open escalations.
- Invalid transitions return 400; unauthorized transitions return 403.

Every transition writes:

- `complaints.status` (+ timestamps such as `verifiedAt`, `resolvedAt`)
- `complaint_status_history`
- an `audit_logs` row
- notifications for affected users/roles
- a Socket.IO event

### Notifications

Persistent rows in `notifications` are created per recipient. The gateway emits to rooms:

- `user:<userId>` for personal notifications
- `role:<ROLE>` for role-wide events

The client connects to namespace `/ws` with the access token. The bell shows unread count from `GET /api/notifications/unread-count`; live events invalidate the notification query.

### Analytics

- `/api/analytics/public` is unauthenticated and returns aggregate totals/trends with no personal data.
- `/api/analytics/overview` is authenticated; officers are automatically scoped to their department.
- `/api/analytics/export/complaints` streams CSV with role scoping.
- Public maps use approximate complaint coordinates; personal details are not exposed.

---

## Data model

20 tables, defined in `apps/api/prisma/schema.prisma`.

| Table | Purpose |
| --- | --- |
| `users` | All roles, status, department, employee ID, skills, language |
| `user_profiles` | Optional address/city/ward/avatar/bio |
| `departments` | Municipal departments, bilingual names, contacts |
| `complaint_categories` | Category catalog, SLA hours, owning department |
| `complaints` | Core record, status, priority, location, AI fields, due/resolved timestamps |
| `complaint_images` | Citizen/progress/completion images with AI labels |
| `complaint_assignments` | Assignment history and active/completed state |
| `complaint_status_history` | Immutable lifecycle timeline |
| `complaint_progress` | Worker progress notes and percentages |
| `complaint_feedback` | One 1–5 rating and comment per complaint |
| `complaint_duplicates` | Candidate duplicate links, score and review decision |
| `complaint_escalations` | Escalation level, reason, who escalated, resolution time |
| `notifications` | Per-user notifications, link and read timestamp |
| `ai_predictions` | Raw AI outputs with model name and metadata |
| `ai_chat_sessions` | Chatbot conversations |
| `ai_chat_messages` | Individual chat messages |
| `audit_logs` | Actor, action, entity, metadata, IP, user agent |
| `voice_transcriptions` | Voice text, language, confidence, duration, provider |
| `refresh_tokens` | Hashed refresh tokens, expiry, rotation/revocation |
| `worker_locations` | Historical GPS points from field workers |

Enums: `Role`, `UserStatus`, `ComplaintStatus`, `Priority`, `ImageKind`, `AssignmentStatus`, `DuplicateStatus`.

### Indexing

Frequent access paths are indexed: complaints by `(status, createdAt)`, `(departmentId, status)`, `(assignedWorkerId, status)`, `(reportedById)`, `(latitude, longitude)`; notifications by `(userId, readAt)`; audit logs by `(actorId, createdAt)` and `(entity, entityId)`; worker locations by `(workerId, createdAt)`.

### PostGIS path

The Docker Compose database is `postgis/postgis:16-3.4`. To enable spatial queries:

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
ALTER TABLE complaints ADD COLUMN location geography(Point, 4326);
UPDATE complaints
SET location = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
WHERE latitude IS NOT NULL AND longitude IS NOT NULL;
CREATE INDEX complaints_location_gix ON complaints USING GIST (location);
```

The API can keep writing latitude/longitude and optionally maintain `location` with a trigger.

---

## Security boundaries

- Public endpoints: landing assets, `/api/health`, `/api/analytics/public`, `/api/complaints/track/:trackingId`, `/api/departments`, `/api/categories`.
- Authenticated endpoints: everything else.
- Role guards: `@Roles(Role.ADMIN)`, etc.
- Department scope: officers can only read/act on complaints and workers in their department.
- Ownership scope: citizens can only read their own complaints; workers only their assigned tasks.
- Upload restrictions: image MIME allow-list, extension check, size limit, random filenames.
- Audit: state changes, approvals, assignments, user status changes, exports.

Detailed threat model and controls: [`SECURITY.md`](SECURITY.md).

---

## Frontend structure

```
src/
├── components/
│   ├── ui/                 buttons, cards, dialogs, inputs, badges, tabs…
│   ├── layout/             public layout, role sidebar/topbar, mobile nav
│   ├── ComplaintDetailView  permission-driven lifecycle actions + timeline
│   ├── ComplaintListPage    shared filterable list for every role
│   ├── AnalyticsView        shared charts/KPIs with role scoping
│   ├── ComplaintMap         Leaflet map + markers
│   ├── Chatbot              bilingual assistant, voice input
│   ├── ImageUploader        camera/file upload with previews
│   ├── NotificationsBell    unread count + live updates
│   └── ShareLocationButton  GPS sharing with permission fallbacks
├── pages/                   public + role dashboards/details
├── lib/                     api.ts, auth, socket, i18n, utils
└── i18n/                    en.ts, ta.ts
```

The role dashboards reuse `ComplaintListPage`, `ComplaintDetailView` and `AnalyticsView`, passing role-specific route prefixes and action permissions. This keeps lifecycle behaviour consistent across citizen/admin/officer/worker views.

### Responsiveness

- Mobile-first worker module: single column, large tap targets, sticky action bar, safe-area padding.
- Admin/officer tables collapse into cards on small screens.
- Sidebar becomes a slide-over; maps and charts resize fluidly.
- Camera, geolocation and speech APIs are used when available, with file upload, manual coordinates and typed input as fallbacks.

---

## Operational notes

- **Horizontal scaling:** Socket.IO needs a Redis adapter for multiple API instances; `REDIS_URL` is already read by the deployment configuration.
- **Uploads:** local disk is fine for a single instance. For multi-instance/serverless, use Cloudinary or object storage and update `uploads.service.ts`.
- **AI latency:** the NestJS client uses short timeouts and deterministic fallbacks; complaint creation is never blocked by AI.
- **SLA:** due dates come from `complaint_categories.slaHours`; overdue is computed at read time.
- **Time zones:** timestamps are stored in UTC and rendered with `date-fns` in the browser locale.

---

## Extension points

- Add a `WARD` reference table and relate complaints to it for strict ward-level analytics.
- Replace heuristic image classification with a hosted vision model behind `/classify-image`.
- Add a scheduled job (NestJS cron) for SLA breach escalations.
- Add push notifications using VAPID keys (already listed as optional in `.env.example`).
- Add migration-backed production deployments instead of `prisma db push`.
