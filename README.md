# BFSI Ledger — demo banking app

A full-stack demo bank built with simulated money. It covers the parts of retail banking that are interesting to build: risk-based sign-in, fraud scoring on transfers, a live transaction ledger, statements, scheduled payments, KYC review, AML monitoring, and Splitwise-style bill splitting with settlement.

No real payments, credit or identity checks are involved. Everything runs on local demo data.

## Feature tour

### Money
- Savings account with running balance and full ledger
- Search, type/category/date filters, pagination
- Automatic transaction categorisation (Food, Housing, Bills, Transfer, Split Settlement, and more)
- Cashflow and category analytics with charts
- PDF and CSV statements with derived opening/closing balances

### Transfers
- Saved beneficiaries and one-off account transfers
- Real-time fraud scoring based on amount vs average, new payees, first transfer, rapid repeats and unusual hours
- Medium-risk payments require an email OTP; high-risk payments are blocked and alerted
- Receipt with a shortcut to split the payment
- Recurring and one-time scheduled transfers with pause/resume/cancel

### Split-wise
- Split any debit equally among members (Splitwise-style paise rounding), with or without the payer's own share
- App members matched by email see it instantly; external contacts get an email invite with a personal secure link
- Owner can copy or WhatsApp each invite link, or resend all pending invites
- External members mark their share paid from the link without an account; the payer confirms and a simulated credit is posted under "Split Settlement"
- Registering with the invited email auto-claims pending shares into that ledger after a verified sign-in
- Cancel rules, per-member status and collection progress

### Trust and compliance
- Adaptive login risk (unknown device, new IP, odd hour, recent failures) with email OTP
- Optional two-factor authentication with any free authenticator app (TOTP: Google Authenticator, Authy, Microsoft Authenticator) — QR setup, 8 one-time recovery codes, replay protection
- Trusted-device indicator, known devices list, session revocation, security activity trail
- KYC submission and manual compliance review; unverified accounts have a lower transfer cap
- AML rules for large debits, structuring just below the threshold, and high-velocity debits
- Compliance desk to approve/reject KYC and review/dismiss AML alerts
- Notification inbox with Socket.IO push for transfers, fraud blocks, split updates and security events

## Stack

| Layer | Choice |
| --- | --- |
| Frontend | React 18, Vite 6, React Router 6, Recharts, socket.io-client |
| Styling | Plain CSS design system ("ledger book" palette: teal, brass, cream, ink) |
| Backend | Node.js 20+, Express 4, Sequelize 6 |
| Database | PostgreSQL 17 |
| Cache / sessions | Redis via ioredis, with in-memory fallback for local dev |
| Realtime | Socket.IO (JWT handshake, per-user rooms) |
| Auth | Short-lived JWT access token + rotating refresh token + server-side sessions; adaptive step-up with email OTP or TOTP authenticator (otplib) |
| Mail | Nodemailer SMTP, or console output in development |

## Project structure

```
backend/
  src/
    config/        env, database, Redis
    models/        Sequelize models
    middleware/    auth, validation, rate limits, errors
    controllers/   route handlers
    routes/        REST API
    services/      auth, transfer/fraud, split, KYC, AML, statements, ...
    sockets/       Socket.IO setup and emitters
    utils/         crypto, Joi schemas, logger
  scripts/         create-db, seed
frontend/
  src/
    components/    AppShell, UI primitives, SplitModal, icons
    contexts/      Auth, Socket, Toast
    lib/           API client, formatters
    pages/         all screens
    styles.css     design system
docs/
  project-overview-mock.html
```

## Local setup

### Prerequisites

- Node.js 20 or newer
- PostgreSQL running locally
- Redis is optional in development (in-memory fallback is used)

### Backend

```bash
cd backend
cp .env.example .env      # Windows: copy .env.example .env
npm install
```

Edit `backend/.env`:

- Set `DB_PASSWORD` (and any other DB settings that differ)
- Set `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` to long random strings

Generate secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Create the database and load demo data:

```bash
npm run db:create     # creates bfsi_banking if missing
npm run db:seed       # demo users, accounts, ledger, split, AML alert, schedule, KYC
npm run dev           # http://localhost:5000
```

Reset the demo data at any time:

```bash
npm run db:seed -- --force
```

That deletes the four demo users (cascading to their data) and recreates the showcase dataset.

### Frontend

```bash
cd frontend
cp .env.example .env      # Windows: copy .env.example .env
npm install
npm run dev               # http://localhost:5173
```

The frontend expects the API at `http://localhost:5000/api` by default.

## Demo accounts

All passwords are `Demo@12345`. When `DEMO_OTP` is set (default `123456` in `.env.example` and `render.yaml`), these accounts skip email and accept that fixed code; new registrations still get a real emailed code.

| Email | Role | Notes |
| --- | --- | --- |
| prakash@demo.in | Customer | KYC verified, sample split owner |
| neha@demo.in | Customer | Party to the sample split |
| rohan@demo.in | Customer | KYC pending, lower transfer cap |
| compliance@demo.in | Compliance officer | Sees the review desk |

## Suggested demo walkthrough

1. Sign in as `prakash@demo.in`. A new device triggers verification: demo accounts use the fixed `DEMO_OTP` (123456), and the screen shows it; accounts outside `@demo.in` get an emailed code (backend terminal when SMTP is unset).
2. Open Security → Two-factor authentication → Set up authenticator. Scan the QR code with any free TOTP app (Google Authenticator, Authy, Microsoft Authenticator), enter the 6-digit code, and save the 8 recovery codes shown once. On the next high-risk sign-in, the app's code (or a recovery code) replaces the email OTP. Turn it off from the same panel with a current code.
3. Show the dashboard, then open Transactions and split a debit. Copy the public link and open it in a private window — it shows the breakdown read-only.
4. On the split page, mark a share paid, then confirm it as the payer. A "Split Settlement" credit appears in the ledger and the balance updates.
5. Make a transfer to a new payee. Larger or unusual transfers trigger a confirmation code (`confirmation code is …` in the terminal); very high scores are blocked and raise an alert.
6. Open Statements and download a PDF or CSV; check Analytics for cashflow and category splits.
7. Sign in as `compliance@demo.in` to approve/reject KYC submissions and review or dismiss AML alerts.
8. Check Security for devices, sessions, 2FA and the sign-in risk trail; check KYC for the verification state.

## Configuration

Key backend variables (see `backend/.env.example`):

| Variable | Purpose |
| --- | --- |
| `DB_*`, `DB_SSL` | PostgreSQL connection; enable SSL for managed providers |
| `REDIS_URL` | Redis connection; empty uses the development memory store |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Token signing secrets |
| `CORS_ORIGIN` | Allowed frontend origin |
| `PUBLIC_APP_URL` | Base URL used when generating public split links |
| `DEMO_OTP` | Fixed code for `@demo.in` accounts, and for everyone when SMTP is unset; empty means always random |
| `MFA_ENCRYPTION_KEY` | Optional key for encrypting stored TOTP secrets; when empty, derived from `JWT_ACCESS_SECRET` |
| `SMTP_*`, `MAIL_FROM` | SMTP mailer; without it, development logs mail to the console |
| `AML_STRUCTURING_LIMIT` | AML reporting threshold (default ₹50,000) |
| `KYC_UNVERIFIED_TRANSFER_LIMIT` | Per-transfer cap before KYC (default ₹10,000) |

Frontend variables:

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | API base, including `/api` |
| `VITE_SOCKET_URL` | Socket.IO origin, without `/api` |

Never commit `.env`; it is already in `.gitignore`.

## Deployment notes (free tiers)

A practical combination is Render (backend), Netlify (frontend), Neon or Supabase (Postgres) and Upstash (Redis).

The repo ships `render.yaml` (Render Blueprint) and `netlify.toml` (frontend build + SPA redirect). With the Blueprint, Render creates the service automatically; the `sync: false` variables are filled in the dashboard.

### 1. Database (Neon or Supabase)

- Create a project, then copy the connection details (host, database, user, password) from the connection string.
- Use the **pooled** host (Neon: host containing `-pooler`) so IPv4-only networks can connect.

### 2. Backend on Render

- New + Blueprint → pick this repo; `render.yaml` creates `bfsi-banking-api` (root `backend`, build `npm ci`, start `npm start`, health `/api/health`).
- Environment: `NODE_ENV=production`, `DB_SSL=true`, DB credentials above, `REDIS_URL` (`rediss://…` from Upstash), `DEMO_OTP=123456`, `CORS_ORIGIN` and `PUBLIC_APP_URL` set to the Netlify URL, and SMTP (Brevo/Resend free tier) so non-demo registrations receive real OTP email.
- JWT secrets are generated by the Blueprint.

### 3. Schema and demo data

Production does not run `sequelize.sync()` at boot, so initialise the schema once from your machine against the hosted database:

```bash
cd backend
DB_HOST=<pooler-host> DB_PORT=5432 DB_NAME=<db> DB_USER=<user> DB_PASSWORD=<password> DB_SSL=true npm run db:seed
```

`db:seed` syncs the schema first and then inserts the demo users, accounts and transactions. Running it again is a no-op unless you pass `-- --force`.

### 4. Frontend on Netlify

- Add new site → import this repo. `netlify.toml` already sets base `frontend`, build `npm run build`, publish `dist`.
- Environment: `VITE_API_URL=https://<backend-host>/api`, `VITE_SOCKET_URL=https://<backend-host>`.
- After the first deploy, put the Netlify URL into the Render `CORS_ORIGIN` and `PUBLIC_APP_URL` variables (Render redeploys automatically), then redeploy the Netlify site so the frontend picks up `VITE_API_URL`.

### Caveats

- Render free web services sleep after inactivity. The scheduled-transfer runner pauses while the service is asleep; a free uptime pinger can keep it warm.
- Without `REDIS_URL`, sessions live in process memory and are lost on restart. That is fine locally, not for production.
- One instance only while using the memory store.
- Public split links use `PUBLIC_APP_URL`; update it after the frontend is deployed.
- With SMTP unset, every OTP falls back to `DEMO_OTP` — fine for a demo, not for anything real.

## Scripts

| Location | Command | What it does |
| --- | --- | --- |
| backend | `npm run dev` | Start API with nodemon |
| backend | `npm start` | Start API |
| backend | `npm run db:create` | Create the database |
| backend | `npm run db:seed` | Sync the schema and seed demo data |
| backend | `npm run db:seed -- --force` | Reset demo data |
| backend | `npm test` | Run the login-risk and fraud scoring unit tests |
| frontend | `npm run dev` | Vite dev server |
| frontend | `npm run build` | Production build |
| frontend | `npm run preview` | Preview the build |

## Limitations

- Simulated money and KYC only. Do not use real documents or payment details.
- Second factor is email OTP or a TOTP authenticator app; there is no SMS provider.
- Demo accounts with `DEMO_OTP` set can always use the fixed demo code even when TOTP is enabled, so the demo stays usable without a phone.
- Tokens are stored in `localStorage` for demo simplicity; a production app would prefer httpOnly cookies and CSRF protection.
- This is a portfolio project, not a regulated banking product.
