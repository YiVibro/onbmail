# ONB Email Scheduler

A production-style email scheduler: an Express/TypeScript API and worker that schedule and send email with
**BullMQ + Redis** (no cron), **PostgreSQL** as the source of truth, **Ethereal** fake SMTP, **Elasticsearch**
search, real **Google OAuth** login, real **Slack OAuth** alerts, and a **React + Tailwind** dashboard.

- **Live demo:** https://yishith.duckdns.org (single EC2 instance, see [Hosted deployment](#hosted-deployment))
- **Demo video:** *(https://drive.google.com/file/d/1CjNF0z4PpFlrmNPiNJqXpa09bJu1ivJ0/view?usp=drive_link)*

## Features

| Area | Implemented |
|---|---|
| Scheduling | `POST /api/campaigns` stores emails in Postgres and schedules them as **BullMQ delayed jobs**. No cron anywhere. |
| Persistence | Postgres is the truth, Redis runs with AOF, and a reconciler re-adds any missing jobs on worker start. |
| No duplicates | Unique constraint, `jobId = emailId`, atomic claim in the DB, fixed `Message-ID` (see delivery guarantees below). |
| Multiple senders | Each user gets Ethereal SMTP accounts; the compose screen has a **From** dropdown. |
| Concurrency | `WORKER_CONCURRENCY` (default 5). |
| Delay between sends | Per-sender minimum delay. **Default 2 seconds** (`MIN_DELAY_SECONDS`); the form can only be slower. |
| Hourly limit | Per-sender, Redis-backed, safe across workers. **Default 200/hour** (`MAX_EMAILS_PER_HOUR_PER_SENDER`); the form can only be lower. |
| At the limit | Emails are **rescheduled** into the next window, never dropped or failed. |
| Slack | Real OAuth (incoming webhook). A real message is sent when a sender's limit is hit. |
| Search | Elasticsearch index with async indexing and `/api/search`. |
| Queue monitor | Bull Board at `/admin/queues`. |
| Frontend | Google login, Scheduled / Sent tabs, compose (rich text, CSV/TXT upload, send later), email detail, cancel, search. |

## Architecture

```
React (Vite) ──► API (Express) ──► PostgreSQL   (source of truth)
                    │                  ▲
                    ▼                  │ claim / update
                  Redis  ◄────────►  Worker (BullMQ)  ──► Ethereal SMTP
          (queues, rate-limit keys)        │
                                           ├──► Slack webhook (rate-limit alerts)
                                           └──► Elasticsearch (via a separate index queue)
```

The API and worker are separate processes. Elasticsearch is a disposable copy that can be rebuilt from Postgres.

### How scheduling works
1. `POST /api/campaigns` validates input, re-validates and de-duplicates recipients, sanitizes the HTML body, and
   commits the campaign plus one `EmailJob` row per recipient in **one transaction**.
2. After the commit it adds BullMQ jobs with `delay = scheduledAt - now` and `jobId = emailJob.id`.
   Adding an existing `jobId` is a no-op, which makes enqueueing idempotent.
3. If enqueueing fails (crash, Redis down), the rows stay `SCHEDULED` with `enqueuedAt = null` and the
   reconciler picks them up.

Email states: `SCHEDULED → SENDING → SENT | FAILED | CANCELLED`.

### How persistence on restart works
- Delayed jobs live in Redis (AOF enabled in `docker-compose.yml`), so they survive a worker/API restart.
- On worker start, `reconcile({full: true})` re-adds every `SCHEDULED` row from Postgres. Existing jobs are
  ignored (same `jobId`), missing ones are restored. A lightweight check repeats every 60 seconds using a plain
  `setInterval` (not cron). This is a **self-healing safety net, not the scheduler**; BullMQ does the scheduling.
- A job stuck in `SENDING` past its lease (worker died) is returned to `SCHEDULED` and retried.

### Rate limiting and concurrency
Each send first asks a **Redis Lua script** (atomic, shared by all workers) for a time slot for that sender:

1. **Minimum delay:** slots are chained, so each slot is at least `delay` after the previous one.
2. **Hourly limit:** at most `limit` slots per fixed clock-aligned window. A full window pushes the slot to the start
   of the next window with room.
3. The job is **parked as a delayed job until its slot** (the worker slot is freed immediately) and the slot is saved
   to Postgres, so the dashboard shows the real send time.

Because slots are handed out in the order jobs ask for them, order is preserved as much as concurrency allows.
The script uses Redis `TIME`, so worker clock skew doesn't matter.

**Expected behavior under load (by design, not load-tested):** workers only perform the quick Redis reservation and
park jobs, so they should not block on slow senders; the emails then drain at the configured pace, within the hourly
limit, with nothing dropped. Different senders are independent.

Trade-offs:
- **Fixed window:** simple and cheap, but allows up to ~2x the limit around a window boundary
  (end of one window plus the start of the next). A sliding window would fix that at higher cost.
- **Slots are counted when reserved**, and retries reserve again (they are real SMTP attempts).
- **Limits are per sender.** When two campaigns share a sender with different limits, each job checks the shared counter
  against its own limit.
- Windows are aligned to UTC clock boundaries. `RATE_LIMIT_WINDOW_SECONDS` (default 3600) can be lowered to demo
  the overflow quickly.

### Slack
User clicks **Connect Slack** → real Slack OAuth v2 (`incoming-webhook` scope) → the webhook URL is stored
**encrypted** (AES-256-GCM) per user. When a sender's window is full, the worker looks up the owner's Slack
connection **at that moment** and posts a message (one per sender per window). Not connected: nothing happens, no
error. Connect later: it works on the next hit, no redeploy.

### Idempotency and delivery guarantees
SMTP cannot guarantee exactly-once delivery. This system gives **at-least-once with a very small duplicate window**:
- `UNIQUE(campaignId, toEmail)` and `jobId = emailId` prevent duplicate rows/jobs.
- The worker claims an email with an atomic `SCHEDULED → SENDING` update, so two workers never send the same one.
- Each send uses a deterministic `Message-ID`, so a duplicate is at least detectable by the recipient.
- **Retries:** a failed send is retried up to 5 times with exponential backoff (30s base). After that the email is
  marked `FAILED` and the last error is saved.
- **Known gap:** if the SMTP server accepts a message and the worker crashes before saving `SENT`, the lease expires
  and the email is retried. I chose a possible rare duplicate over silently losing an email.

## Setup (run locally)

**Prerequisites:** Node 20+, Docker Desktop.

```bash
cp .env.example .env          # then fill in the values below (on Windows PowerShell: copy .env.example .env)
npm install
docker compose up -d postgres redis elasticsearch
cd apps/server && npx prisma generate && npx prisma migrate dev && cd ../..
```

Generate secrets (run twice: once for `SESSION_SECRET`, once for `ENCRYPTION_KEY`, 64 hex chars each):
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**Ethereal:** nothing to configure. When a user first logs in, the server creates real Ethereal SMTP accounts via
`nodemailer.createTestAccount()` and stores the credentials encrypted. Sent mail is **not delivered to real inboxes**;
every email has an "Open in Ethereal" link in the dashboard that shows the captured message.

**Google OAuth:** Google Cloud Console → OAuth client (Web). Redirect URI `http://localhost:4000/auth/google/callback`.
Set `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.

**Slack:** api.slack.com/apps → create an app, turn on **Incoming Webhooks**, add redirect URL
`http://localhost:4000/integrations/slack/callback`, and set `SLACK_CLIENT_ID` / `SLACK_CLIENT_SECRET`.

### Environment variables (`.env`)

| Variable | Purpose |
|---|---|
| `NODE_ENV`, `PORT` | Runtime mode and API port (4000). |
| `WEB_URL`, `API_URL` | Public URLs of the web app and API (`http://localhost:5173` / `:4000` locally). |
| `DATABASE_URL`, `REDIS_URL`, `ELASTICSEARCH_URL` | Connections to the Docker Compose services. |
| `SESSION_SECRET`, `ENCRYPTION_KEY` | Session signing and encryption of stored credentials. Never commit these. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Google OAuth. |
| `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET`, `SLACK_REDIRECT_URI` | Slack OAuth. |
| `WORKER_CONCURRENCY` | Parallel jobs per worker (default 5). |
| `MIN_DELAY_SECONDS` | Minimum delay between sends per sender (**default 2**). |
| `MAX_EMAILS_PER_HOUR_PER_SENDER` | Hourly cap per sender (default 200). |
| `RATE_LIMIT_WINDOW_SECONDS` | Rate-limit window length (default 3600; lowered for demos). |
| `SENDING_LEASE_SECONDS` | How long a `SENDING` claim is valid before recovery (default 120). |
| `ADMIN_EMAILS` | Emails allowed to open Bull Board in production. |

### Run
```bash
npm run dev:api       # terminal 1  → http://localhost:4000
npm run dev:worker    # terminal 2
npm run dev:web       # terminal 3  → http://localhost:5173
npm run search:reindex -w apps/server   # one-off: backfill Elasticsearch from Postgres
```
Bull Board: `http://localhost:4000/admin/queues` (log in first). In production only emails listed in `ADMIN_EMAILS`
can open it; in development any logged-in user can. A dev-only test page lives at `/dev` on the API.

## Hosted deployment

The live demo runs on a single AWS EC2 instance (Ubuntu 24.04):
- Postgres, Redis and Elasticsearch run through Docker Compose.
- The API and worker run as two `pm2` processes using the same `npm run dev:api` / `npm run dev:worker` scripts as locally.
- The React app is built (`npm run build` in `apps/web`) and served as static files by **Caddy**, which also proxies
  `/api`, `/auth`, `/integrations` and `/admin` to the API and provides HTTPS (needed for Google and Slack OAuth).
- `RATE_LIMIT_WINDOW_SECONDS` is set to 120 there so the rate-limit behavior can be shown quickly.

## API (all except auth routes need the session cookie)

```
GET  /auth/google · /auth/google/callback       POST /auth/logout      GET /api/me
GET  /api/senders                               POST /api/senders/ethereal   PATCH /api/senders/:id
POST /api/csv/preview                           (multipart .csv/.txt → {count, emails, invalid, duplicates})
POST /api/campaigns                             GET  /api/config
GET  /api/emails?status=scheduled|sent          GET  /api/emails/counts   GET /api/emails/:id
POST /api/emails/:id/cancel                     GET  /api/search?q=&status=
GET  /integrations/slack/install · /callback    GET/DELETE /api/integrations/slack   POST /api/integrations/slack/test
```

## Demo script (restart + rate limit)
1. Compose an email to a few recipients, **start in ~3 minutes**. Show them in **Scheduled**.
2. Stop the worker (`Ctrl+C`), start it again. They still send at the right time, with no duplicates.
3. With `RATE_LIMIT_WINDOW_SECONDS=120`, schedule 6 recipients with **hourly limit 2**: the extra emails move to
   later windows and a Slack alert arrives.

## Tests
```bash
docker compose up -d redis
npm test -w apps/server      # 14 tests: CSV extraction, encryption, and the Redis rate limiter
npm run typecheck -w apps/server
npm run typecheck -w apps/web
```
The rate-limiter tests run against real Redis and check: minimum spacing, the per-window cap, overflow moving to the start
of a later window, ordering, concurrency safety (20 simultaneous callers), and sender independence.

## Assumptions, shortcuts and trade-offs
- Email and password login from the Figma is **not built**; the assignment requires Google OAuth only.
- Attachments, star/archive/delete actions and the filter button are not implemented.
- `docker-compose.yml` runs only Postgres, Redis and Elasticsearch. The API, worker and web app are not containerized;
  they run with `npm run dev:*` (locally) or `pm2` (hosted demo).
- If Redis loses its data, queued jobs are restored from Postgres, but the **rate-limit counters restart empty**
  (they are not rebuilt from Postgres), so limits can briefly be exceeded right after such a loss.
- Elasticsearch is eventually consistent (about a second). If it is down, search returns 503; sending is unaffected.
- Dev-only: Elasticsearch runs with security off (the hosted instance exposes only ports 80/443/22), and the `/dev`
  page is not mounted in production.
- Tests cover the pure logic and the Redis slot allocator (see Tests above); the worker, API routes and UI were verified
  manually against the demo script.