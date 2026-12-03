# Deployment

SMART CIVIC ships with three deployment paths:

1. **Render (public cloud)** — static web client, API, AI and managed PostgreSQL, all from one Blueprint. This is the public deployment.
2. **Docker Compose** — PostgreSQL/PostGIS + Redis + API + AI + nginx web client on one host.
3. **Manual** — Node process for the API, static hosting for the web build, Uvicorn for AI, any PostgreSQL 16+.

All paths use the same environment variables. Start from [`.env.example`](../.env.example).

---

## Environment variables

### Core

| Variable | Required | Example | Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | yes | `postgresql://user:pass@host:5432/smartcivic?schema=public` | PostgreSQL connection string. |
| `API_PORT` | no | `4000` | API listen port. |
| `API_HOST` | no | `0.0.0.0` | API bind address. Use `127.0.0.1` when a reverse proxy is the only entry point. |
| `API_PREFIX` | no | `api` | Route prefix; changing it requires matching proxy rules. |
| `WEB_ORIGIN` | yes in prod | `https://smartcivic.vercel.app` | Comma-separated CORS allow-list. |
| `PUBLIC_API_URL` | yes in prod | `https://smartcivic-api.onrender.com` | Absolute base for seeded/uploaded image URLs. |
| `JWT_ACCESS_SECRET` | yes | 32+ random chars | Rotate to invalidate all sessions. |
| `JWT_ACCESS_TTL` | no | `15m` | Access-token lifetime. |
| `JWT_REFRESH_TTL_DAYS` | no | `7` | Refresh-token lifetime. |
| `ADMIN_INVITE_CODE` | yes | random string | Required for self-service admin registration. |
| `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` | no | — | Used by the seed to create the super admin. |
| `UPLOAD_DIR` | no | `uploads` or `/app/uploads` | Writable directory for images. |
| `MAX_UPLOAD_MB` | no | `8` | Per-file upload limit. |
| `AI_SERVICE_URL` | no | `http://ai:8001` | FastAPI base URL. |
| `AI_SERVICE_TOKEN` | yes in prod | random string | Must match the AI service. |
| `REDIS_URL` | optional | `redis://redis:6379` | Socket.IO fan-out/cache when configured. |

### AI service

| Variable | Required | Notes |
| --- | --- | --- |
| `AI_SERVICE_TOKEN` | yes in prod | Checked via `X-AI-Token`. |
| `OPENAI_API_KEY` | optional | Enables LLM-augmented chat. |
| `OPENAI_BASE_URL` | optional | Any OpenAI-compatible endpoint. |
| `OPENAI_MODEL` | optional | Default `gpt-4o-mini`. |
| `PORT` | no | Default `8001` (Render sets it). |

### Web build

| Variable | Required | Notes |
| --- | --- | --- |
| `VITE_API_URL` | no | Default `/api` (same-origin). For split hosting use `https://api.example.com/api`. |
| `VITE_WS_URL` | no | Default same-origin. For split hosting use `https://api.example.com` (no `/ws` suffix). |
| `VITE_GOOGLE_MAPS_KEY` | optional | Not required; Leaflet/OSM is the default. |

Vite variables are baked at build time. Rebuild the frontend after changing them.

---

## Option 1 — Docker Compose

```bash
cp .env.example .env
# Edit JWT_ACCESS_SECRET, ADMIN_INVITE_CODE, AI_SERVICE_TOKEN, WEB_ORIGIN
docker compose up --build
```

Services:

| Service | Container | URL / port |
| --- | --- | --- |
| PostgreSQL + PostGIS | `smartcivic-db` | `localhost:5432` |
| Redis | `smartcivic-redis` | `localhost:6379` |
| AI | `smartcivic-ai` | `localhost:8001` |
| API | `smartcivic-api` | `localhost:4000/api` |
| Web (nginx) | `smartcivic-web` | `localhost:8080` |

The API container runs `prisma db push --skip-generate` on boot and then `node dist/main.js`. To load demo data once:

```bash
docker compose exec api npx tsx prisma/seed.ts
```

Useful commands:

```bash
docker compose logs -f api
docker compose exec api npx prisma db push
docker compose exec database psql -U postgres -d smartcivic -c '\dt'
docker compose down            # keep volumes
docker compose down -v         # delete database/uploads
```

### Production notes for Compose

- Put a TLS-terminating reverse proxy (Caddy/Traefik/nginx) in front of port 8080.
- Set `WEB_ORIGIN` to the public HTTPS origin.
- Persist `smartcivic_uploads` (volume) or switch to object storage.
- Back up `smartcivic_pgdata` regularly.
- Replace `prisma db push` with `prisma migrate deploy` once you commit migrations.

---

## Option 2 — Render (public cloud, current deployment)

The live deployment is defined by [`render.yaml`](../render.yaml) and creates four resources in one Blueprint:

| Resource | Type | Public URL |
| --- | --- | --- |
| `smartcivic-web` | Static site (global CDN) | `https://smartcivic-web.onrender.com` |
| `smartcivic-api` | Node web service | `https://smartcivic-api-wezo.onrender.com` |
| `smartcivic-ai` | Python web service | `https://smartcivic-ai-mj20.onrender.com` |
| `smartcivic-db` | PostgreSQL 16 | private connection string |

> Render appends a random suffix to web-service hostnames. If you recreate the services, copy the new URLs from each service page and update `render.yaml` (`VITE_*`, `PUBLIC_API_URL`, `AI_SERVICE_URL`, `WEB_ORIGIN`), then run a Blueprint sync.

### Deploy from scratch

1. Push the repository to GitHub (public or connected Git provider).
2. Render Dashboard → **New → Blueprint** → select the repository. Render reads `render.yaml`.
3. Provide the two secret values when prompted:
   - `AI_SERVICE_TOKEN` (the same random value for both the API and AI services)
   - `WEB_ORIGIN`, `PUBLIC_API_URL`, `AI_SERVICE_URL` (the URLs above; adjust after the first deploy if Render assigns suffixes)
4. Deploy. `JWT_ACCESS_SECRET` and `ADMIN_INVITE_CODE` are generated by Render.
5. Check health:
   - `https://smartcivic-api-wezo.onrender.com/api/health`
   - `https://smartcivic-ai-mj20.onrender.com/health`
6. Demo data is seeded once automatically. The API start command runs `prisma db push`, then `prisma:seed:if-empty` (which skips when departments already exist), then boots NestJS.

After changing `render.yaml`, open the Blueprint → **Manual sync** → **Approve**. Only the changed services rebuild.

### How the pieces connect

- `VITE_API_URL` and `VITE_WS_URL` are baked into the static build and point at `smartcivic-api-wezo.onrender.com`.
- `WEB_ORIGIN` must match the static site origin exactly (`https://smartcivic-web.onrender.com`, no trailing slash).
- `PUBLIC_API_URL` makes seeded/uploaded image URLs absolute.
- `AI_SERVICE_URL` and the shared `AI_SERVICE_TOKEN` connect the API to FastAPI.
- The API uses bearer tokens, not cookies, so cross-site cookies are not required.

### Render free-tier caveats

- The API and AI services sleep after 15 minutes of inactivity; the next request can take 30–60 seconds. Static sites never sleep.
- The API filesystem is ephemeral: uploaded photos and runtime-generated files are lost on redeploy/restart. Seeded demo images are committed under `apps/api/uploads/seed`, so they survive. For persistent user uploads, upgrade the API to a paid instance and attach a disk at `/opt/render/project/src/apps/api/uploads` (or move uploads to S3/Cloudinary).
- Free PostgreSQL expires 30 days after creation. Upgrade it (or point `DATABASE_URL` at a persistent Postgres such as Neon) before the expiry date.
- For production use, upgrade both web services and the database to paid plans. This also removes cold starts and enables a persistent upload disk.

### Alternative: Vercel for the frontend

[`vercel.json`](../vercel.json) remains valid. Import the repository into Vercel, set `VITE_API_URL=https://smartcivic-api-wezo.onrender.com/api` and `VITE_WS_URL=https://smartcivic-api-wezo.onrender.com`, deploy, then add the Vercel origin to the API's `WEB_ORIGIN`.

---

## Option 3 — Manual server

### API

```bash
npm ci
npm run prisma:generate -w @smartcivic/api
npm run build -w @smartcivic/api
npm run prisma:push -w @smartcivic/api   # or migrate deploy
NODE_ENV=production npm run start:prod -w @smartcivic/api
```

Run it under systemd/PM2 behind nginx. Ensure `UPLOAD_DIR` is writable and persisted.

### Web

```bash
VITE_API_URL=https://api.example.com/api \
VITE_WS_URL=https://api.example.com \
npm run build -w @smartcivic/web
```

Serve `apps/web/dist` with nginx/Caddy. Configure SPA fallback to `index.html` and proxy `/api`, `/uploads`, `/socket.io` if you prefer same-origin.

### AI

```bash
pip install -r apps/ai/requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8001 --app-dir apps/ai
```

Run under systemd with `Restart=always`. Set `AI_SERVICE_TOKEN` and keep the port private if possible.

### Windows local production host

For hosting the whole stack on one Windows machine, the repository ships two helper scripts. They expect the local PostgreSQL cluster in `.pgdata` (port `5433`) used by the development setup.

```powershell
# Build once (or after changing frontend/backend code).
# -Build stops any running instance, rebuilds, then starts everything again.
powershell -ExecutionPolicy Bypass -File scripts/start-host.ps1 -Build

# Start everything and print the LAN URL
powershell -ExecutionPolicy Bypass -File scripts/start-host.ps1

# Stop everything
powershell -ExecutionPolicy Bypass -File scripts/stop-host.ps1
```

What runs:

| Process | Address | Notes |
| --- | --- | --- |
| PostgreSQL | `127.0.0.1:5433` | Local `.pgdata` cluster. |
| API | `http://localhost:4000/api` | Proxied by the web server. |
| AI | `http://localhost:8001` | Called by the API. |
| Web | `http://<lan-ip>:4173` | Production build served by Vite preview. |

The web server is the only port other devices need. If they cannot connect, allow inbound TCP `4173` through Windows Firewall (this needs an elevated PowerShell prompt):

```powershell
New-NetFirewallRule -DisplayName 'SMART CIVIC web 4173' -Direction Inbound -Protocol TCP -LocalPort 4173 -Action Allow -Profile Private
```

Logs are written to `logs/api.log`, `logs/ai.log`, and `logs/web.log`. The scripts are start-on-demand helpers, not Windows services; use Task Scheduler or a service wrapper such as NSSM if the stack must survive a reboot.

---

## Database lifecycle

### Development

```bash
npm run db:push      # sync schema without a migration
npm run db:seed      # reset demo data
```

### Production (recommended)

```bash
cd apps/api
npx prisma migrate dev --name init     # once, locally
git add prisma/migrations
npm run build
npx prisma migrate deploy              # on deploy
```

`prisma db push` is acceptable for the demo and ephemeral databases, but it can drop columns during destructive schema changes. Use migrations for retained data.

### Backups

```bash
pg_dump "$DATABASE_URL" --format=custom --file=smartcivic.dump
pg_restore --dbname="$DATABASE_URL" smartcivic.dump
```

Test restores on a staging database. Include the uploads volume/object store in the backup policy.

---

## Reverse proxy requirements

If the web client is served same-origin (Docker nginx), these routes must proxy to the API:

| Path | Target | Notes |
| --- | --- | --- |
| `/api/` | `api:4000` | Increase body limit for uploads (nginx example: 20 MB). |
| `/uploads/` | `api:4000` | Public images. |
| `/socket.io/` | `api:4000` | Must forward `Upgrade`/`Connection`; long read timeout. |
| everything else | `index.html` | SPA fallback. |

Set `X-Forwarded-For`/`X-Forwarded-Proto` so audit logs and rate limiting see the real client.

---

## Post-deploy checklist

- [ ] `GET /api/health` returns 200.
- [ ] `GET /health` on AI returns 200 and capabilities.
- [ ] Citizen login works; dashboard loads.
- [ ] Admin login works; complaint list and analytics load.
- [ ] Create a complaint; AI analysis appears (or fallback).
- [ ] Verify → assign department → assign worker; worker accepts/starts.
- [ ] Worker submits completion; officer approves → `RESOLVED`.
- [ ] Notification bell updates in real time (two browsers).
- [ ] Uploaded image loads from its public URL.
- [ ] CSV export downloads.
- [ ] Tamil switch renders correctly.
- [ ] CORS rejects an unlisted origin (check browser console).
- [ ] Swagger (`/docs`) is reachable or disabled publicly.
- [ ] Database backup schedule is configured.

---

## Troubleshooting

| Problem | Cause / fix |
| --- | --- |
| Browser CORS error | `WEB_ORIGIN` mismatch. Include scheme, no trailing slash; restart API. |
| WebSocket 400/401 | `VITE_WS_URL` wrong, proxy not forwarding upgrades, or token expired. |
| Images load as `localhost:4000` in production | `PUBLIC_API_URL` still local. Set it to the public API URL and reseed/upload again. |
| API cannot reach AI | `AI_SERVICE_URL` must include scheme and port; use the internal Render URL when possible. |
| `prisma: command not found` in a slim image | Use `npx prisma …` (the Dockerfiles and Render commands already do). |
| Seed fails on Render | Ensure `DATABASE_URL` is set in the shell and the schema was pushed. |
| 413 on upload | Raise nginx `client_max_body_size` and `MAX_UPLOAD_MB`. |
| 429 on login | Auth rate limit is 20/min per IP; wait or raise the `auth` throttle. |
| Frontend calls `localhost` after deploy | Rebuild with the correct `VITE_*` values; Vite bakes them at build time. |

---

## Scaling notes

- **API:** stateless; scale horizontally behind a load balancer. Configure the Socket.IO Redis adapter when running more than one instance.
- **AI:** stateless; scale independently. Watch CPU and memory for scikit-learn/Pillow work.
- **Uploads:** local disk is single-instance only. Move to S3/Cloudinary for multiple instances or serverless.
- **PostgreSQL:** add connection pooling (PgBouncer) before raising Prisma connection limits; monitor slow queries and add indexes as data grows.
- **Rate limiting:** the in-memory throttler is per instance. Use a shared store (Redis) if strict global limits are required.
