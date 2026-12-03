# API Reference

Base URL: `http://localhost:4000/api` (development) · Swagger UI: `http://localhost:4000/docs`

The API is versionless; all routes are prefixed with `/api` unless configured otherwise (`API_PREFIX`).

---

## Authentication

Two-token JWT flow:

- **Access token** — short-lived JWT (`JWT_ACCESS_TTL`, default `15m`), sent as `Authorization: Bearer <token>`.
- **Refresh token** — opaque 64-byte token, stored hashed in `refresh_tokens`, rotated on every refresh (`JWT_REFRESH_TTL_DAYS`, default 7 days).

Login is **role-specific**: a citizen credential cannot sign in through the admin form. The `role` field is part of the login body and is checked against the user's stored role.

### Auth endpoints

| Method | Path | Access | Body / notes |
| --- | --- | --- | --- |
| POST | `/auth/register/:role` | public | `role` ∈ `citizen`, `admin`, `officer`, `worker`. Body: `name`, `email`, `password` (8–72), optional `phone`, `preferredLanguage`, `departmentId`, `employeeId`, `zone`, `skills[]`, `inviteCode`, `address`, `city`. Citizens activate immediately; admins need a valid invite code; officers/workers are `PENDING`. |
| POST | `/auth/login` | public | `{ email, password, role }` (`CITIZEN`/`ADMIN`/`OFFICER`/`WORKER`). Returns `{ user, accessToken, refreshToken, expiresAt }`. |
| POST | `/auth/refresh` | public | `{ refreshToken }`. Rotates the token; returns a new pair. Reuse of a revoked token fails. |
| POST | `/auth/logout` | authenticated | Optional `{ refreshToken }`; revokes it. |
| GET | `/auth/me` | authenticated | Current user and profile. |
| PATCH | `/auth/me` | authenticated | `name`, `phone`, `preferredLanguage`, `address`, `city`, `ward`, `bio`, `avatarUrl`, `zone`. |
| POST | `/auth/change-password` | authenticated | `{ currentPassword, newPassword }`. |

Registration responses:

- Citizen (active): `{ user, accessToken, refreshToken, expiresAt }`
- Admin with valid invite: same as citizen
- Admin without invite / officer / worker: `{ requiresApproval: true, message, user }`

### Auth headers

```http
Authorization: Bearer <accessToken>
Content-Type: application/json
```

Missing/expired access tokens return `401`. The web client automatically attempts a single refresh and replays the request.

---

## Common response shapes

Complaint list:

```json
{
  "data": [ { "id": "...", "trackingId": "SC-26-1001", "status": "IN_PROGRESS" } ],
  "meta": { "page": 1, "limit": 10, "total": 30, "pages": 3 }
}
```

Notifications:

```json
{ "data": [ { "id": "...", "title": "...", "readAt": null } ], "unread": 8 }
```

Errors use NestJS defaults:

```json
{ "statusCode": 400, "message": "The worker belongs to a different department", "error": "Bad Request" }
```

Validation errors return `400` with an array of messages from `class-validator`.

---

## Complaints

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| POST | `/complaints` | citizen | Create a complaint. |
| GET | `/complaints` | authenticated | Role-scoped list with filters. |
| GET | `/complaints/track/:trackingId` | public | Public tracking by `SC-YY-XXXXXX`. |
| GET | `/complaints/nearby?lat=&lng=&radius=&limit=` | public | Nearby complaints for the map (max radius 50 km, max 300 records). |
| GET | `/complaints/:id` | authenticated | Full detail, timeline, assignments, AI data, duplicates, progress. |
| PATCH | `/complaints/:id/verify` | admin | `{ note? }` |
| PATCH | `/complaints/:id/reject` | admin | `{ reason }` (5–500) |
| PATCH | `/complaints/:id/assign-department` | admin | `{ departmentId, categoryId?, priority?, dueAt?, note? }` |
| PATCH | `/complaints/:id/assign-worker` | admin, officer | `{ workerId, note? }`; worker must belong to the complaint department. |
| PATCH | `/complaints/:id/accept` | assigned worker | No body. |
| PATCH | `/complaints/:id/start` | assigned worker | No body. |
| POST | `/complaints/:id/progress` | assigned worker | `{ note, percent 1–100, imageUrls? }` |
| POST | `/complaints/:id/complete` | assigned worker | `{ remarks, imageUrls[] }` (at least one image). Moves to `COMPLETED_PENDING_REVIEW`. |
| PATCH | `/complaints/:id/review` | admin, officer | `{ approve: boolean, reason?, resolutionNote? }` |
| PATCH | `/complaints/:id/reopen` | citizen owner | `{ reason }` |
| PATCH | `/complaints/:id/escalate` | admin, officer | `{ reason }`; creates an escalation record. |
| PATCH | `/complaints/:id/hold` | admin, officer | `{ reason }` |
| POST | `/complaints/:id/feedback` | citizen owner | `{ rating 1–5, comment? }` after resolution. |
| PATCH | `/complaints/:id/duplicates/:duplicateId/review` | admin | `{ decision: "CONFIRM" \| "DISMISS", note? }` |
| PATCH | `/complaints/:id/status` | admin | `{ status, note? }` — validated override. |

### Create complaint payload

```json
{
  "title": "Overflowing garbage bins near bus stop",
  "description": "Bins near the T. Nagar bus stop have not been cleared for three days.",
  "categoryId": "optional-category-uuid",
  "latitude": 13.0418,
  "longitude": 80.2337,
  "address": "Bus stop, T. Nagar, Chennai",
  "ward": "Ward 7, T. Nagar",
  "priority": "HIGH",
  "imageUrls": ["/uploads/complaints/abc.jpg"],
  "language": "en",
  "voiceTranscript": "optional browser speech transcript",
  "voiceLanguage": "en"
}
```

`title` 5–160 chars, `description` 10–4000 chars, max 6 images. If `categoryId` is omitted, the AI category is used to select the catalog category. The response includes the tracking ID and AI analysis.

### List query parameters

`status`, `priority`, `categoryId`, `departmentId`, `search`, `from`, `to`, `overdue=true|false`, `unassigned=true|false`, `page`, `limit`, `sort` (`createdAt|priority|status|dueAt`), `order` (`asc|desc`).

Role scoping:

- Citizen → own complaints only.
- Worker → complaints assigned to them.
- Officer → own department.
- Admin → all.

### Status values

`SUBMITTED`, `UNDER_VERIFICATION`, `VERIFIED`, `ASSIGNED_TO_DEPARTMENT`, `ASSIGNED_TO_WORKER`, `ACCEPTED`, `IN_PROGRESS`, `COMPLETED_PENDING_REVIEW`, `RESOLVED`, `REJECTED`, `REOPENED`, `ESCALATED`, `ON_HOLD`, `DUPLICATE`.

See [`ARCHITECTURE.md`](ARCHITECTURE.md#lifecycle) for the state machine.

---

## Notifications

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| GET | `/notifications?limit=` | authenticated | List current user's notifications + unread count. |
| GET | `/notifications/unread-count` | authenticated | `{ unread }` |
| PATCH | `/notifications/read-all` | authenticated | Mark all read. |
| PATCH | `/notifications/:id/read` | authenticated | Mark one read. |

### Socket.IO

- URL: `ws(s)://<api-host>/ws` (namespace `/ws`)
- Auth: `{ auth: { token: accessToken } }`
- Rooms: `user:<userId>`, `role:<ROLE>`

Server events include `notification`, `complaint:updated`, `complaint:resolved`. Clients should still refetch from REST after reconnect; WebSocket delivery is best-effort.

---

## Users and approvals

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| GET | `/users` | admin | Filters: `role`, `status`, `search`, `departmentId`, `page`, `limit`. |
| GET | `/users/stats` | admin | Counts by role/status. |
| GET | `/users/workers?search=&departmentId=` | admin, officer | Active workers; officers are always scoped to their department. |
| GET | `/users/:id` | admin, officer (scoped) | User detail. |
| PATCH | `/users/:id/status` | admin | `{ status: PENDING\|ACTIVE\|REJECTED\|SUSPENDED, departmentId?, reason? }` |
| PATCH | `/users/:id` | admin | Profile/role metadata: `name`, `phone`, `departmentId`, `employeeId`, `zone`, `skills`, `preferredLanguage`, `address`, `city`, `ward`. |

---

## Catalog

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| GET | `/departments` | public | Active departments (bilingual). |
| GET | `/departments/:id` | public | Department detail. |
| POST | `/departments` | admin | `{ code, name, nameTa, description?, contactEmail?, contactPhone?, active? }` |
| PATCH | `/departments/:id` | admin | Partial update. |
| DELETE | `/departments/:id` | admin | Soft delete (`active=false`) when referenced. |
| GET | `/categories` | public | Categories with SLA and department. |
| POST | `/categories` | admin | `{ code, name, nameTa, departmentId, slaHours?, icon?, active? }` |
| PATCH | `/categories/:id` | admin | Partial update. |
| DELETE | `/categories/:id` | admin | Soft delete when referenced. |

---

## Analytics

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| GET | `/analytics/public` | public | Aggregate KPIs, trends, categories, wards, recent resolved issues (no personal data). |
| GET | `/analytics/overview` | authenticated | Scoped KPIs, trends and status breakdown. Officers are department-scoped. |
| GET | `/analytics/hotspots` | authenticated | Ward/coordinate clusters. |
| GET | `/analytics/departments` | authenticated | Department performance, SLA and completion. |
| GET | `/analytics/insights` | authenticated | AI narrative and operational insights. |
| GET | `/analytics/export/complaints` | authenticated | CSV export with role scoping. |

CSV columns: tracking ID, title, category, department, status, priority, citizen, phone, worker, ward, address, latitude, longitude, created/due/resolved times, overdue flag, resolution hours.

Example:

```bash
curl -H "Authorization: Bearer $TOKEN" \
  -o complaints.csv \
  "http://localhost:4000/api/analytics/export/complaints?status=RESOLVED"
```

---

## AI proxy

All routes require authentication. The API adds `X-AI-Token` when calling FastAPI.

| Method | Path | Description |
| --- | --- | --- |
| POST | `/ai/analyze` | `{ title, description, language?, imageUrl? }` → category/priority/resolution/duplicate insight. |
| POST | `/ai/classify-image` | `{ imageUrl }` → label/confidence. |
| POST | `/ai/chat` | `{ message, language?, sessionId? }` → reply, language, suggestions; persists session/messages. |
| GET | `/ai/chat/sessions` | Current user's chat sessions. |
| GET | `/ai/chat/sessions/:id` | Session with messages. |
| POST | `/ai/transcribe` | `{ transcript, language?, durationSec?, complaintId? }` → stores voice record. |
| POST | `/ai/hotspots` | `{ complaints[] }` → clusters. |
| POST | `/ai/narrative` | `{ stats }` → natural-language summary. |

When the FastAPI service is down, deterministic local fallbacks return a compatible shape with `source: "fallback"` or `model: "smart-civic-fallback"`.

---

## Uploads

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| POST | `/uploads/images` | authenticated | `multipart/form-data`, field `files`, max 6 files, 8 MB each. Returns `{ files: [{ url, path, filename, size, mimetype }] }`. |

Allowed types: JPEG, PNG, WebP, GIF. Public URL example: `http://localhost:4000/uploads/complaints/<uuid>.jpg`.

---

## Worker location

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| POST | `/worker/location` | worker | `{ latitude, longitude, accuracy? }`; stores a new point. |
| GET | `/worker/location/me` | worker | Latest own location. |
| GET | `/worker/location/:workerId` | admin, officer | Latest worker location (officer scoped to department). |

---

## Audit log

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| GET | `/audit?page=&limit=&entity=&actorId=&action=` | admin | Paginated audit entries with actor, action, entity, IP and metadata. |

---

## Health

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| GET | `/health` | public | `{ status: "ok", service: "smart-civic-api", timestamp }` |

---

## AI service endpoints (direct)

Base: `http://localhost:8001`. Protected routes require `X-AI-Token: <AI_SERVICE_TOKEN>`.

| Method | Path | Body |
| --- | --- | --- |
| GET | `/health` | — |
| POST | `/analyze` | `{ title, description, language?, image_url? }` |
| POST | `/classify-text` | `{ text, language? }` |
| POST | `/predict-priority` | `{ text, category? }` |
| POST | `/predict-resolution` | `{ text, category?, priority? }` |
| POST | `/detect-duplicate` | `{ text, candidates: [{ id, text }] }` |
| POST | `/classify-image` | `{ image_url? , filename? }` |
| POST | `/chat` | `{ message, language?, history? }` |
| POST | `/transcribe` | `{ transcript?, language?, duration_sec? }` |
| POST | `/hotspots` | `{ complaints: [{ id, latitude, longitude, category?, status? }] }` |
| POST | `/narrative` | `{ stats }` |
| GET | `/categories` | — |

---

## Status codes

| Code | Meaning |
| --- | --- |
| 200 | Success |
| 201 | Created (register, complaint, upload) |
| 400 | Validation error, invalid transition, department/worker mismatch |
| 401 | Missing/expired/invalid token, bad credentials |
| 403 | Role not allowed, department/ownership violation, pending account |
| 404 | Resource not found |
| 409 | Duplicate email, unique conflict |
| 429 | Rate limit exceeded |
| 500 | Unexpected server error |

Rate limits: 180 requests/minute per IP overall; 20 requests/minute for auth routes (login/register/refresh).

---

## cURL quickstart

```bash
# Login as admin
curl -s -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@smartcivic.gov","password":"Admin@123","role":"ADMIN"}'

# Use the token
TOKEN="<accessToken>"
curl -s http://localhost:4000/api/complaints?status=SUBMITTED \
  -H "Authorization: Bearer $TOKEN"

# Public tracking
curl -s http://localhost:4000/api/complaints/track/SC-26-1001
```
