# Security

SMART CIVIC handles citizen reports, contact details and municipal workflow actions, so every request is authenticated, authorised and audited. This document describes the security model, the controls that are implemented, and what to harden before a public production launch.

---

## Threat model

| Asset | Primary threats | Controls |
| --- | --- | --- |
| Citizen accounts and complaints | Credential stuffing, IDOR, data scraping | Bcrypt, role-specific login, ownership scoping, rate limits, public tracking limited to a tracking ID |
| Officer/worker accounts | Privilege escalation, cross-department access | Pending-account approval, RBAC guards, department scoping, server-side assignment validation |
| Complaint lifecycle | Bypassing verification, workers self-resolving, forged transitions | Central transition map, action-specific source statuses, role checks, worker-department match |
| Uploaded images | Malicious files, path traversal, storage exhaustion | MIME allow-list, random UUID filenames, size/count limits, image-only filter |
| Refresh tokens | Theft, replay, session fixation | 48-byte random tokens, SHA-256 hashes at rest, single-use rotation, revocation on reuse/logout |
| Audit trail | Tampering, missing attribution | Append-only writes on sensitive actions, actor/IP/user-agent capture, admin-only read |
| AI service | Unauthorised access, prompt/data leakage | Shared `X-AI-Token`, private network in Docker/Render, no citizen PII sent by default |
| Secrets | Leakage via source control or logs | `.env` ignored, `.env.example` contains placeholders, production secrets managed by the platform |

Out of scope for the demo: DDoS mitigation, WAF, malware scanning of uploads, full PII retention automation, and formal penetration testing.

---

## Authentication

### Passwords

- Hashed with **bcrypt, cost 12** (`bcryptjs`).
- Minimum 8, maximum 72 characters (bcrypt input limit), enforced by DTO validation.
- Never returned by any endpoint; API responses use explicit `select` fields.
- Change-password requires the current password and revokes nothing implicitly — clients should sign out other sessions if needed.

### Role-specific login

`POST /api/auth/login` requires `{ email, password, role }`. The stored role must equal the requested portal role; otherwise the API returns `403` with a message telling the user which portal to use. This prevents a citizen credential from being used against the admin UI even if the password is valid.

Account status is checked after the password:

| Status | Result |
| --- | --- |
| `ACTIVE` | Login succeeds |
| `PENDING` | `403` — awaiting administrator approval |
| `REJECTED` | `403` — registration declined |
| `SUSPENDED` | `403` — account suspended |

### Access tokens

- JWT signed with `JWT_ACCESS_SECRET` (HMAC-SHA256).
- Default lifetime `15m` (`JWT_ACCESS_TTL`).
- Payload contains `sub`, `email`, `role` only — no PII.
- Sent as `Authorization: Bearer <token>`.
- Validated by a global Passport JWT guard; `@Public()` opts endpoints out.

### Refresh tokens

- 48 random bytes, hex-encoded (`randomBytes(48)`).
- Stored **only as a SHA-256 hash** in `refresh_tokens.tokenHash`.
- Rotated on every refresh: the old row is marked `revokedAt`, a new token is issued.
- Reuse of a revoked token returns `401` (“already been used”) — treat this as possible theft and force re-login.
- Expiry from `JWT_REFRESH_TTL_DAYS` (default 7 days).
- Logout revokes the supplied refresh token; all sessions can be invalidated by rotating `JWT_ACCESS_SECRET` (access) and revoking refresh rows.

Why not cookies: the SPA sends bearer tokens, so CSRF does not apply to authenticated API calls. The trade-off is that tokens must be stored client-side; keep the frontend free of third-party scripts and serve it over HTTPS.

---

## Authorisation (RBAC)

Two global guards run on every request:

1. `JwtAuthGuard` — verifies the bearer token unless the route is `@Public()`.
2. `RolesGuard` — compares `user.role` with `@Roles(...)` metadata; missing metadata means “any authenticated role”.

Roles: `CITIZEN`, `ADMIN`, `OFFICER`, `WORKER`.

### Scoping rules

| Role | Read scope | Write scope |
| --- | --- | --- |
| Citizen | Own complaints, own profile, own notifications, own chat sessions | Create complaint, reopen own resolved/rejected/duplicate complaint, feedback, profile |
| Worker | Complaints assigned to them, own location, own profile | Accept/start/progress/complete assigned tasks, share location |
| Officer | Own department's complaints, workers and analytics | Assign worker, review completion, escalate, hold, approve/reject workers within department rules |
| Admin | All complaints, users, catalog, analytics, audit | Verify/reject intake, assign department, user approval/status, catalog CRUD, exports, status override |

### Enforced server-side

The service layer re-checks every scope, not just the controller:

- Citizens can only fetch complaints where `reportedById === user.id`.
- Workers can only fetch complaints where `assignedWorkerId === user.id`.
- Officers are filtered by `departmentId`; attempts to read another department's complaint return `403`/`404`.
- Worker assignment verifies the worker is `ACTIVE`, role `WORKER`, and in the **same department** as the complaint.
- Only the assigned worker can accept/start/progress/complete.
- Workers cannot set `RESOLVED`; completion only reaches `COMPLETED_PENDING_REVIEW`.
- Only an admin or the department officer can approve/reject completion.
- Department and category IDs are validated against active records.

### Status machine

`apps/api/src/common/complaint-state.ts` is the single source of truth. `assertTransition(from, to, allowedFrom?)` rejects:

- transitions not present in the map (`400 Invalid status transition`),
- actions performed from the wrong source status (`400 This action is not allowed while ...`).

No controller writes `status` directly; all paths call the state helper, then write history, audit and notifications.

---

## Input validation and output safety

- Global `ValidationPipe` with `whitelist: true` and `transform: true` — unknown properties are stripped, query/body types are coerced.
- DTOs use `class-validator`: string lengths, enums, UUID-ish IDs, latitude/longitude ranges, ISO dates, array limits, numeric ranges.
- Prisma parameterises all SQL; there is no string-concatenated query in the codebase.
- CSV export escapes quotes, commas and newlines (`escapeCsv` in `common/utils.ts`) to prevent CSV/formula injection of structural fields.
- React escapes rendered text by default; the app does not use `dangerouslySetInnerHTML` for user content.
- Uploaded image URLs are constructed server-side from UUID filenames, not user paths.
- API errors return NestJS-shaped messages without stack traces in production.

Known considerations:

- Rich text is not supported in complaints; descriptions are plain text.
- HTML in chatbot replies is rendered by the markdown-ish UI. Treat AI output as untrusted; do not add raw HTML rendering.

---

## Upload security

`POST /api/uploads/images`:

| Control | Value |
| --- | --- |
| Auth | Any authenticated user |
| Field | `files` (multipart) |
| Max count | 6 per request |
| Max size | `MAX_UPLOAD_MB` (default 8 MB) per file |
| MIME allow-list | `image/jpeg`, `image/png`, `image/webp`, `image/gif` |
| Filename | `randomUUID()` + lowercased extension |
| Storage | `UPLOAD_DIR` on local disk (or mounted volume) |
| Serving | Static `/uploads/` with 7-day cache |

Additional guidance:

- The MIME check trusts the client-provided content type; for high-assurance deployments, verify magic bytes (e.g. `file-type`) and re-encode images before storage.
- Serve uploads from a separate domain or object store with `Content-Disposition` and a restrictive CSP if users can upload arbitrary formats in future.
- In Docker, uploads live in the `smartcivic_uploads` volume. On Render free tier, disk is ephemeral — use Cloudinary/S3.
- Do not enable directory listing; nginx serves only `/uploads/` via the API proxy.

---

## Rate limiting

`@nestjs/throttler` is registered globally:

| Bucket | Window | Limit |
| --- | --- | --- |
| `default` | 60 s | 180 requests per IP |
| `auth` | 60 s | 20 requests per IP |

Auth routes (login, register, refresh) use the tighter bucket. Exceeding a limit returns `429`.

Limitations:

- The default store is in-memory and per instance. With multiple API replicas, use a shared Redis store for global limits.
- Rate limiting is IP-based; behind a proxy, ensure `X-Forwarded-For` is set correctly and trust only your proxy.
- Add account lockout/backoff for repeated failures on the same email if you need stronger credential-stuffing protection.

---

## Transport and browser hardening

`main.ts` enables:

- **Helmet** with `crossOriginResourcePolicy: cross-origin` so images can be embedded by the web origin; CSP is disabled on the API because it serves JSON/Swagger, not the SPA.
- **CORS allow-list** from `WEB_ORIGIN` (comma-separated). Methods limited to GET/POST/PATCH/PUT/DELETE/OPTIONS; headers limited to `Content-Type`, `Authorization`, `Accept-Language`; credentials enabled for future cookie support.
- **Global prefix** `/api`; Swagger at `/docs`.

Frontend deployment requirements:

- Serve over HTTPS only; camera, geolocation and microphone require a secure context (localhost is exempt for development).
- Set a Content-Security-Policy at the web host/nginx. Suggested baseline:

```
default-src 'self';
img-src 'self' data: blob: https://*.tile.openstreetmap.org;
script-src 'self';
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
font-src 'self' https://fonts.gstatic.com;
connect-src 'self' https://api.example.com wss://api.example.com;
frame-ancestors 'none';
```

- Add `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` limiting camera/microphone/geolocation to self.
- Keep dependency lockfiles committed and run `npm audit` / `pip-audit` in CI.

### AI service token

Every FastAPI route except `/health` requires `X-AI-Token` to equal `AI_SERVICE_TOKEN`. The NestJS proxy adds the header server-side; the token is never exposed to browsers. In Docker Compose the AI port is published for development convenience — remove the `ports` mapping or firewall it in production so only the API network can reach it.

---

## Audit logging

`audit_logs` records sensitive actions with:

- `actorId` (nullable for system actions),
- `action` (e.g. `complaint.verify`, `user.status`, `auth.login`),
- `entity` / `entityId`,
- JSON `metadata` (non-secret context),
- IP address and user agent,
- `createdAt`.

Written on: registration, login, approval/status changes, complaint creation, every lifecycle transition, assignment, duplicate review, escalation, feedback, exports and admin profile edits.

Read access is admin-only via `GET /api/audit`. The table is append-only from the application's perspective; no update/delete endpoints exist.

Recommendations:

- Ship audit logs to an append-only store (CloudWatch, Loki, S3 Object Lock) for tamper resistance.
- Define a retention period (e.g. 2 years) and redact PII where legally required.
- Alert on spikes in `auth.login` failures, `user.status` changes and exports.

---

## Secrets management

Never commit real values. `.env` is git-ignored; `.env.example` documents every variable with placeholders.

Production secrets:

| Secret | Rotation impact |
| --- | --- |
| `JWT_ACCESS_SECRET` | All access tokens become invalid immediately; refresh still works until rotated/revoked. |
| `ADMIN_INVITE_CODE` | Old invites stop working; existing admins unaffected. |
| `AI_SERVICE_TOKEN` | Update API and AI together; AI calls fail until both match. |
| `DATABASE_URL` password | Requires coordinated DB/API restart. |
| `SUPER_ADMIN_PASSWORD` | Seed-time only; change the password after first login. |

Use your platform's secret manager (Render env groups, Docker secrets, AWS Secrets Manager). Do not bake secrets into Docker images or `VITE_*` variables — Vite variables are public.

---

## Data protection and privacy

- Public endpoints expose aggregate analytics, approximate map points and complaint data by tracking ID. They do not expose email, phone, user IDs or internal notes.
- Complaint tracking requires the full `SC-YY-XXXXXX` ID; IDs are random enough for the demo but not cryptographically unguessable at scale. For stricter privacy, add a per-complaint access PIN or require login.
- Officers see citizen name/phone only for complaints in their department; workers see the contact/location needed to do the job.
- Chat sessions and messages are scoped to the owning user; admins do not have a chat-browsing endpoint.
- Data retention, deletion requests and consent capture are policy decisions not implemented in the demo. Add an admin erasure workflow before handling real citizen data.

---

## Dependency and supply chain

- Backend: NestJS 11, Prisma 6, bcryptjs, class-validator, Helmet, Throttler.
- Frontend: React 18, Vite 6, TanStack Query, Leaflet, Recharts.
- AI: FastAPI, Uvicorn, scikit-learn, Pillow, httpx.

Practices:

- `npm ci` with the committed lockfile in CI and Docker.
- Pin Python versions in `requirements.txt` (already pinned).
- Run `npm audit --omit=dev` and `pip-audit -r apps/ai/requirements.txt` before releases.
- Rebuild images on base-image security updates (Node 20, Python 3.12, nginx 1.27).
- Review Dependabot/Renovate PRs; do not auto-merge major versions.

---

## Production hardening checklist

- [ ] Replace all example secrets; use ≥32 random characters for JWT and AI tokens.
- [ ] Set `NODE_ENV=production` and a strict `WEB_ORIGIN` (no wildcards).
- [ ] Terminate TLS at the edge; redirect HTTP → HTTPS; enable HSTS.
- [ ] Add CSP and security headers at nginx/Vercel.
- [ ] Disable or protect Swagger (`/docs`) if the API is public; it reveals the route surface.
- [ ] Restrict PostgreSQL to the API network; use a least-privilege DB user (not `postgres`).
- [ ] Keep the AI service on a private network; rotate `AI_SERVICE_TOKEN`.
- [ ] Move uploads to object storage with malware scanning and signed URLs if needed.
- [ ] Replace `prisma db push` with reviewed migrations (`prisma migrate deploy`).
- [ ] Enable database backups, point-in-time recovery and restore drills.
- [ ] Configure the Socket.IO Redis adapter before scaling API replicas.
- [ ] Use a shared rate-limit store; add login lockout/backoff.
- [ ] Ship audit logs to append-only storage; add alerting.
- [ ] Add monitoring/uptime checks for `/api/health`, `/health` (AI) and error rates.
- [ ] Run a dependency audit and a penetration test before public launch.
- [ ] Document data retention, privacy policy and incident response contacts.

---

## Reporting a vulnerability

For this demonstration project, open a private issue with the maintainer rather than disclosing details publicly. Include the affected endpoint, reproduction steps, impact and any suggested fix. Do not test against production data you do not own.
