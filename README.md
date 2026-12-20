# DeployPulse — Deployment & Release Management Dashboard

A full-stack MERN application for managing projects, triggering simulated deployments, inspecting pipeline logs, tracking incidents from failed releases, and analysing deployment performance with live MongoDB aggregations.

### Live Demo
- **Frontend (Vercel):** https://frigga-one.vercel.app
- **Backend API Health (Render):** https://deploypulse-api-mq14.onrender.com/api/health
- **Demo Account:** `demo.reviewer.prod@example.com` / `DemoPassword123!` *(pre-seeded with live test data — or register your own account)*

> *Note:* The Render backend runs on the free tier and sleeps after inactivity, so the first request after idle may take 30–60 seconds to wake up. Please use test/demo data only.

---

## Features

- **Authentication & Authorization**
  - Register and login with `bcryptjs` password hashing (`passwordHash` hidden via `select: false`).
  - Stateless JWT authentication with strict `sub` claim ObjectId validation.
  - Protected backend endpoints and React Router `ProtectedRoute` wrapper.
  - Automatic session restoration on reload and `401` sign-out interceptor.
- **Project Management**
  - Full CRUD (create, view, edit, delete) with per-user unique project names.
  - Live deployment count, success rate, last status, and open incident count per project.
  - Cascade deletion of linked deployments, logs, and incidents (and cancellation of active simulation timers).
- **Deployment Management & Simulation**
  - Supports `Development`, `Staging`, and `Production` environments.
  - Status lifecycle: `Queued → Running → Successful | Failed`.
  - Stores branch name, commit hash (normalized lowercase hex), commit message, deployment notes, timestamps, and computed `durationMs`.
  - Non-blocking asynchronous lifecycle simulator (`auto` ~75/25, forced `success`, or forced `fail`) using atomic conditional MongoDB updates (`findOneAndUpdate`).
  - Smart conditional frontend polling (polls only while visible deployments are `Queued` or `Running`).
- **Deployment Logs**
  - Normalized `DeploymentLog` collection (avoids unbounded embedded arrays).
  - Chronological terminal-style log stream on deployment details page.
  - Filterable cross-deployment log explorer by project, deployment status, and log level (`info`, `warn`, `error`, `success`).
- **Incident Management**
  - Strictly enforces that incidents can only be created for `Failed` deployments.
  - Severity levels (`Low`, `Medium`, `High`, `Critical`) and statuses (`Open`, `Investigating`, `Resolved`).
  - Stores resolution notes and preserves the original `resolvedAt` timestamp across duplicate `Resolved` updates (clears it when reopened).
- **Analytics Dashboard**
  - Computed in MongoDB via a single `$facet` aggregation pipeline — zero hardcoded metrics.
  - Total deployments, successful vs. failed counts, success rate (excluding in-flight deployments), average duration, open incidents, daily trend chart, environment breakdown chart, and recent activity table.
  - Timeframe (`7`, `14`, `30`, `90` days) and project filters.

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, Vite 6, React Router 6, Tailwind CSS 3, Axios, Recharts, Lucide Icons |
| **Backend** | Node.js (ESM), Express 4, Helmet, CORS, Zod, JWT (`jsonwebtoken`), `bcryptjs` |
| **Database** | MongoDB, Mongoose 8 |
| **Testing** | Vitest, Supertest, `mongodb-memory-server`, React Testing Library, `jsdom` |

---

## Architecture

```mermaid
flowchart LR
    subgraph Client["Frontend (React + Vite + Tailwind)"]
        UI["Pages & Components"]
        CTX["AuthContext"]
        API["Axios Client\n(JWT + AbortController)"]
        Charts["Recharts"]
    end

    subgraph Server["Backend (Node.js + Express, ESM)"]
        MW["Middleware\n(Helmet, CORS, Auth, Zod, ErrorHandler)"]
        RT["Routes (/api/*)"]
        CT["Controllers"]
        SV["Services & Aggregations"]
        SIM["DeploymentSimulator\n(Atomic Transitions)"]
        MD["Mongoose Models"]
    end

    DB[("MongoDB")]

    UI --> CTX
    UI --> Charts
    UI --> API
    API -->|"REST JSON + Bearer JWT"| MW
    MW --> RT --> CT --> SV --> MD --> DB
    SV -->|"Non-blocking handoff"| SIM
    SIM -->|"State updates & logs"| MD
```

### Layered Backend Design
- **Routes** (`src/routes/`): Define endpoints and attach `authenticate` + Zod `validate` middleware.
- **Controllers** (`src/controllers/`): Thin HTTP adapters returning consistent `{ success, data, meta? }` envelopes.
- **Services** (`src/services/`): Own business rules, ownership isolation (`owner` / `triggeredBy` / `reportedBy`), cascade deletes, and MongoDB aggregations.
- **Models** (`src/models/`): `User`, `Project`, `Deployment`, `DeploymentLog`, and `Incident` with query-aligned indexes.
- **Error Handling** (`src/middleware/errorHandler.js`): Normalizes `AppError`, Mongoose `CastError` / `ValidationError`, duplicate key (`11000` → `409`), and malformed JSON (`400`) without leaking stack traces in production.

### Key Engineering Decisions
- **Separate `DeploymentLog` collection:** Avoids MongoDB's 16 MB document limit and unbounded embedded arrays; allows indexed pagination and cross-deployment filtering by project, status, and level without `$lookup` overhead.
- **Atomic simulator transitions:** Both `Queued → Running` and `Running → Successful | Failed` use conditional `findOneAndUpdate` queries (with `$subtract`/`$ifNull`/`$max` computing `durationMs` atomically), preventing race conditions or stray terminal logs if a deployment is deleted mid-flight.
- **Single-round-trip analytics (`$facet`):** Computes KPIs, daily trends, and environment breakdowns directly from MongoDB. In-flight (`Queued` / `Running`) deployments are excluded from the success-rate denominator so active deploys do not artificially depress metrics.
- **Anti-enumeration ownership checks:** Accessing another user's project, deployment, log stream, or incident returns `404` instead of `403`, preventing resource ID probing.
- **Testable app factory:** `src/app.js` is exported separately from `src/server.js`, so Supertest runs against the real Express middleware stack without binding a TCP port.

---

## Project Structure

```text
deploypulse/
├── backend/
│   ├── src/
│   │   ├── config/          # env.js (strict validation), db.js
│   │   ├── controllers/     # Thin HTTP handlers per resource
│   │   ├── middleware/      # auth.js, validate.js, errorHandler.js, asyncHandler.js
│   │   ├── models/          # User, Project, Deployment, DeploymentLog, Incident
│   │   ├── routes/          # Express routers mounted under /api
│   │   ├── services/        # Business logic, simulator, analytics aggregation
│   │   ├── utils/           # AppError.js
│   │   ├── validators/      # Zod request schemas
│   │   ├── app.js           # Express app factory (exported for Supertest)
│   │   └── server.js        # Entrypoint with graceful shutdown
│   ├── tests/               # Vitest regression test suites + mongodb-memory-server setup
│   ├── .env.example
│   ├── vitest.config.js
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── api/             # Axios client & endpoint wrappers
│   │   ├── components/      # common/, layout/AppShell.jsx, charts/AnalyticsCharts.jsx
│   │   ├── context/         # AuthContext.jsx
│   │   ├── hooks/           # useDeploymentPolling.js
│   │   ├── pages/           # Login, Register, Dashboard, Projects, Deployments, Detail, Logs, Incidents
│   │   ├── routes/          # ProtectedRoute.jsx
│   │   └── utils/           # formatters.js
│   ├── tests/               # Vitest + React Testing Library journey tests
│   ├── .env.example
│   ├── vite.config.js
│   └── package.json
├── docs/
│   └── screenshots/
│       └── dashboard.png
├── .gitignore
└── README.md
```

---

## Setup Instructions

### Prerequisites
- **Node.js** v18+ (verified on v22.19.0)
- **npm** v9+ (verified on v10.9.3)
- **MongoDB** (local instance or MongoDB Atlas connection URI)

### 1. Backend Setup
```bash
cd backend
npm install
cp .env.example .env
```
Edit `backend/.env` with your MongoDB URI and a strong random `JWT_SECRET` (at least 32 characters in production).

Start the backend:
```bash
npm run dev     # watch mode (development)
npm start       # standard start
```
The API listens on `http://localhost:5000` by default (`GET /api/health` checks database connectivity).

### 2. Frontend Setup
```bash
cd frontend
npm install
cp .env.example .env   # optional; Vite proxies /api -> http://localhost:5000 in dev
npm run dev
```
Open `http://localhost:5173`.

### 3. Production Build
```bash
cd frontend
npm run build
```
Serve `frontend/dist` behind your preferred static host/reverse proxy and set `VITE_API_BASE_URL` at build time to your deployed backend `/api` URL and `CLIENT_URL` on the backend to your frontend origin.

### 4. Cloud Deployment (MongoDB Atlas + Render + Vercel)
Deployment configuration files are included in the repository:
- [`render.yaml`](render.yaml) — Render Blueprint for the Express API (`rootDir: backend`, health check `/api/health`, auto-generated `JWT_SECRET`).
- [`frontend/vercel.json`](frontend/vercel.json) — SPA rewrite rule so direct navigation/refresh on `/dashboard`, `/deployments/:id`, etc. works on Vercel.

**Steps:**
1. **MongoDB Atlas:** Create a free M0 cluster, add a database user, allow network access (`0.0.0.0/0` for Render free tier), and copy the connection URI.
2. **Backend (Render):** Create a new **Blueprint** (or Web Service with root `backend`, build `npm install`, start `npm start`) connected to this GitHub repo. Set:
   - `MONGODB_URI` = your Atlas URI (include database name, e.g. `/deploypulse`)
   - `CLIENT_URL` = your Vercel frontend URL (e.g. `https://your-app.vercel.app`)
   - Copy the resulting backend URL (e.g. `https://deploypulse-api.onrender.com`).
3. **Frontend (Vercel):** Import this GitHub repo with **Root Directory** = `frontend`, **Build Command** = `npm run build`, **Output Directory** = `dist`, and set:
   - `VITE_API_BASE_URL` = `https://deploypulse-api.onrender.com/api`
   - Deploy, then update `CLIENT_URL` on Render if your Vercel URL changed.

> *Note:* Render free-tier services sleep after inactivity, so the first request after idle may take 30–60 seconds to wake up. Treat the free-tier hosted instance as a portfolio demo with non-sensitive test data.

---

## Environment Variables

### Backend (`backend/.env.example`)
| Variable | Required | Default | Validation / Notes |
| --- | --- | --- | --- |
| `NODE_ENV` | No | `development` | `development`, `test`, or `production` |
| `PORT` | No | `5000` | Integer `1–65535` |
| `MONGODB_URI` | No | `mongodb://127.0.0.1:27017/deploypulse` | MongoDB connection string |
| `JWT_SECRET` | Yes (non-test) | Test fallback in `NODE_ENV=test` | Must be `>= 32` chars and non-placeholder in `production` |
| `JWT_EXPIRES_IN` | No | `7d` | Standard `jsonwebtoken` duration string |
| `CLIENT_URL` | No | `http://localhost:5173` | Allowed CORS origin |
| `BCRYPT_ROUNDS` | No | `10` (`4` in test) | Integer `8–15` (`4–15` in test) |
| `SIMULATION_STEP_MS` | No | `1500` | Integer `10–60000` ms per simulated pipeline step |

### Frontend (`frontend/.env.example`)
| Variable | Required | Default | Notes |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | No | `/api` | Override for deployed API origin (e.g. `https://api.example.com/api`) |

---

## API Overview

All endpoints live under `/api`. Every route except `/health`, `/auth/register`, and `/auth/login` requires `Authorization: Bearer <jwt>`. Ownership is scoped to the authenticated user; accessing another user's resource returns `404`.

| Method | Endpoint | Auth | Status | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/api/health` | Public | `200` / `503` | Server & MongoDB readiness check |
| `POST` | `/api/auth/register` | Public | `201` / `400` / `409` | Register account, hash password, issue JWT |
| `POST` | `/api/auth/login` | Public | `200` / `400` / `401` | Verify credentials, issue JWT |
| `GET` | `/api/auth/me` | Protected | `200` / `401` | Get current user profile |
| `GET` | `/api/projects` | Protected | `200` | List user's projects with live deployment stats |
| `POST` | `/api/projects` | Protected | `201` / `400` / `409` | Create project |
| `GET` | `/api/projects/:id` | Protected | `200` / `400` / `404` | Get project by ID |
| `PATCH` | `/api/projects/:id` | Protected | `200` / `400` / `404` / `409` | Update project |
| `DELETE` | `/api/projects/:id` | Protected | `204` / `400` / `404` | Delete project + cascade deployments/logs/incidents |
| `GET` | `/api/deployments` | Protected | `200` | Paginated deployments (`?projectId&status&environment&page&limit`) |
| `POST` | `/api/deployments` | Protected | `201` / `400` / `404` | Create `Queued` deployment & start simulation |
| `GET` | `/api/deployments/:id` | Protected | `200` / `404` | Deployment details with linked logs & incidents |
| `GET` | `/api/deployments/:id/logs` | Protected | `200` / `404` | Ordered chronological log stream |
| `DELETE` | `/api/deployments/:id` | Protected | `204` / `404` | Cancel timer & delete deployment + logs + incidents |
| `GET` | `/api/logs` | Protected | `200` | Filterable log explorer (`?projectId&deploymentId&status&level&page&limit`) |
| `GET` | `/api/incidents` | Protected | `200` | Paginated incidents (`?projectId&deploymentId&status&severity&page&limit`) |
| `POST` | `/api/incidents` | Protected | `201` / `400` / `404` | Create incident (enforces `deployment.status === 'Failed'`) |
| `GET` | `/api/incidents/:id` | Protected | `200` / `404` | Get incident by ID |
| `PATCH` | `/api/incidents/:id` | Protected | `200` / `400` / `404` | Update status/severity/resolution notes (preserves original `resolvedAt`) |
| `GET` | `/api/analytics/summary` | Protected | `200` | MongoDB `$facet` totals, success rate, trends, environment breakdown, recent activity |

---

## Screenshots

### Analytics Dashboard (Desktop)
![DeployPulse Analytics Dashboard](docs/screenshots/dashboard.png)

---

## Code0 Usage Evidence

I used the **Code0 VS Code Extension** (`frigga.code0`) during testing and codebase verification for DeployPulse, keeping full ownership of architecture, validation, and final checks. Below are the **4 specific Code0 activities** documented from my sessions (with screenshots verifying each step):

| # | Development Activity | How Code0 Helped | What I Independently Verified | Final Outcome |
| --- | --- | --- | --- | --- |
| 1 | **Incident Creation Flow Trace** | Traced `POST /api/incidents` end-to-end across `incidentRoutes.js`, `createIncidentSchema`, `incidentController.js`, `incidentService.js`, and `models/Incident.js` (`Auto` mode). | Confirmed the traced service rules (`deployment.status === 'Failed'`, default status `'Open'`, populated refs) matched the actual codebase and ownership checks. | Clear mental map of the request lifecycle used to write targeted API tests without changing production code. |
| 2 | **Test Coverage Gap Analysis & Planning** | Generated the structured *"DeployPulse regression and integration test coverage"* plan identifying gaps between simulator unit tests and full Express + MongoDB API integration tests. | Reviewed the plan scope to ensure it kept production code untouched and reused the existing Supertest + `MongoMemoryServer` harness in `backend/tests/setup.js`. | Prioritized P0 deployment lifecycle and incident API integration tests plus frontend incident-report journey coverage. |
| 3 | **Incident API Integration Testing** | Executed the planned task *"Test incident creation rules and persistence through the API"*, producing `backend/tests/incidentApi.integration.test.js` covering accepted `201` creation, invalid state/ownership rejections, and unchanged DB counts. | Inspected the assertions (`status === 'Failed'`, `errorMessage`, `DEPLOYMENT_NOT_FAILED`, `DEPLOYMENT_NOT_FOUND`) and independently re-ran `cd backend && npm test`. | Verified **44 backend tests across 6 files** immediately after task completion (subsequently expanded to **46**). |
| 4 | **Deployment API & Frontend Test Completion** | Added `backend/tests/deploymentApi.integration.test.js` (lifecycle polling, ownership scoping, delete cancellation) and expanded `frontend/tests/LogsAndIncidents.test.jsx` for manual incident reporting. | Independently executed both `cd backend && npm test` and `cd frontend && npm test` on `main` (and kept `.code0/` out of Git via `.gitignore`). | **46/46 backend tests (6 files)** and **17/17 frontend tests (5 files)** passing on `main`. |

### Evidence Screenshots

1. **Incident creation backend flow trace** — Code0 tracing `POST /incidents` across routes, Zod validator, controller, service, and Mongoose model:
   ![Code0 Incident Backend Flow Trace](docs/code0-evidence/code0-incident-backend-flow-trace.png)
2. **Test coverage analysis plan** — Code0 plan titled *"DeployPulse regression and integration test coverage"* prioritizing P0 deployment API integration tests:
   ![Code0 Test Coverage Analysis Plan](docs/code0-evidence/test-coverage-analysis-plan.jpg)
3. **Incident API task execution** — Code0 executing the planned task *"Test incident creation rules and persistence through the API"* and reporting `44` backend tests across `6` files:
   ![Code0 Incident API Task Execution](docs/code0-evidence/incident-api-task-execution-44-tests.jpg)
4. **Incident API test assertions** — Code0 showing `201` creation assertions and noting `46` passing backend tests across `6` files:
   ![Code0 Incident API Test Assertions](docs/code0-evidence/incident-api-test-assertions-46-passed.png)
5. **Final verification summary** — Code0 summary reporting completion of remaining plan tasks (`46` backend tests across `6` files, `17` frontend tests across `5` files):
   ![Code0 Final Verification Summary](docs/code0-evidence/code0-final-verification-46-backend-17-frontend.png)

---

## Test Results

All tests below were executed against real code paths:

| Suite | Command | Result |
| --- | --- | --- |
| Backend regression & API integration suite (Vitest + Supertest + `mongodb-memory-server`) | `cd backend && npm test` | **6 files passed, 46/46 tests passed** |
| Backend live API verification script (health, auth, JWT, CRUD, simulation, logs, incidents, analytics, isolation, cascade delete) | `node verify_backend.mjs` | **55/55 assertions passed** |
| Frontend journey & formatter suite (Vitest + React Testing Library) | `cd frontend && npm test` | **5 files passed, 17/17 tests passed** |
| Frontend production build | `cd frontend && npm run build` | **Passed** (`dist/` built cleanly; Vite warns >500 kB chunk due to Recharts) |
| Live browser end-to-end walkthrough (13 journeys, `390×844` mobile & `1280×800` desktop) | Live Vite + Express + MongoDB `7.0.24` | **13/13 journeys passed**, 0 console errors, 0 unexpected HTTP ≥ 400 responses |
| Live production smoke test (Vercel + Render + MongoDB Atlas) | `https://frigga-one.vercel.app` | **10/10 flows passed**, 0 console/CORS errors, 0 failed HTTP requests (`Dec 20, 2026`) |

#### Live Production Verification Details (`Dec 20, 2026`)
Verified directly against the live Vercel frontend, Render API, and MongoDB Atlas cluster:
- Redirect to `/login`, registration (`Demo Reviewer`), session persistence across reload.
- Created project `checkout-service` and triggered both a `Production` (`Force Success` → `Successful`, `3.0s`, 4 stage logs) and `Staging` (`Force Failure` → `Failed`, `3.0s`, error log + failure banner) deployment.
- Created a `High` severity incident linked to the failed deployment, filtered `/logs` by `ERROR`, and resolved the incident with resolution notes and `resolvedAt` timestamp.
- Confirmed live Atlas-backed KPIs on `/dashboard`: **Total Deployments: `2`**, **Success Rate: `50%`**, **Successful / Failed: `1 / 1`**, **Avg duration: `3.0s`**, **Open Incidents: `0`**.
- **Demo account (optional preview):** `demo.reviewer.prod@example.com` / `DemoPassword123!` *(test data only — you can also register your own account).*

### Security Audit Status (Unresolved — Documented Intentionally)
No major-version upgrades or warning suppressions were applied automatically:
- **Backend (`npm audit`):** `11` advisories (`3 moderate, 1 high, 7 critical`):
  - *Production:* `mongoose@8.24.15` → transitive `mongodb@6.20.0` (fixed in `mongoose@9.13.6`) and direct `zod@3.25.76` (fixed in `zod@4.6.7`).
  - *Dev/test only:* `mongodb-memory-server@10.4.3` (latest `12.1.0`) and `vitest@2.1.9` toolchain (`@vitest/mocker`, `vite`, `vite-node`, `esbuild`, `tinypool`; fixed in `vitest@5.1.2`).
- **Frontend (`npm audit`):** `8` advisories (`4 moderate, 1 high, 3 critical`):
  - *Production:* direct `react-router-dom@6.x` → transitive `react-router` (fixed in `react-router-dom@7.18.8`; SSR-related advisories do not apply to this client-only SPA).
  - *Dev/test only:* `vitest@2.1.9` toolchain (`@vitest/mocker`, nested `vite`, `vite-node`, `esbuild`, `tinypool`; fixed in `vitest@5.1.2`).

---

## Known Limitations

1. **In-memory deployment simulation:** Active timers live inside Node process memory. Restarting the server mid-deployment leaves in-flight `Queued`/`Running` records stalled (*production fix: BullMQ + Redis or dedicated worker service*).
2. **Polling instead of WebSockets/SSE:** Status updates use smart conditional HTTP polling that stops when idle (*production fix: Server-Sent Events or WebSockets*).
3. **JWT in `localStorage`:** Easier for a decoupled SPA + REST assignment, but carries XSS trade-offs vs. `HttpOnly; Secure; SameSite=Strict` cookies with CSRF protection.
4. **No token revocation or refresh rotation:** Valid JWTs remain accepted on non-`/me` endpoints until expiry even if a user logs out or is deleted.
5. **Non-transactional cascade delete:** `deleteProject` deletes child documents sequentially (multi-document transactions require a MongoDB Replica Set / Atlas).
6. **Single-user ownership model:** Users own and view only their own projects, deployments, logs, and incidents (no team/organization sharing yet).
7. **Known minor UI note:** In the built-in preview webview, native `<select>` picker icons wrapped vertically beneath labels; verify native dropdown appearance in Chrome/Firefox/Edge when recording final demo screenshots.
8. **Pending major dependency upgrades:** Documented above in the Security Audit Status section.
