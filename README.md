# BRAHMO Governance Engine

> **Cascade Invalidation + Knowledge Health Score + Pulse Alerts**
> Developer Assessment 3 — BRAHMO Full-Stack Platform

---

## What This Does

When Dr. Meera supersedes the **Sepsis Protocol v2 → v3**, this governance engine:

1. **Cascades invalidation** — walks DERIVED_FROM edges via bounded BFS, flags 9 derived nodes as `REVIEW_REQUIRED`, skips the `LEGAL_HOLD` compliance node with a logged audit entry
2. **Defers health score** — marks score as `pending`, then recomputes when first review completes (before → 86%, after → 60%, recovered → 86%)
3. **Routes pulse alerts** — sends URGENT notifications to Dr. Meera + Dr. Ananya (Medicine HOD/EDITOR), NOT to Ortho or Admin users

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Node.js 18+ + Express 4 |
| ORM | Prisma 5 + PostgreSQL |
| Database | Local Docker PostgreSQL **or** Supabase (swap `DATABASE_URL`) |
| Frontend | React 19 + Vite 8 + Tailwind CSS v4 |
| Fonts | Inter + JetBrains Mono (Google Fonts) |

---

## Project Structure

```
healthscore/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma          ← All models + enums
│   │   └── seed.js                ← 20 nodes + 5 users + 14 edges
│   ├── src/
│   │   ├── index.js               ← Express server (port 4000)
│   │   ├── lib/prisma.js          ← Singleton Prisma client
│   │   ├── governance/
│   │   │   ├── cascadeEngine.js   ← BFS + 4 safety guards
│   │   │   ├── statusMachine.js   ← State transition enforcement
│   │   │   ├── healthScore.js     ← 4-dimension SQL aggregation
│   │   │   └── pulseRouter.js     ← Alert routing + aggregation
│   │   └── routes/
│   │       ├── nodes.js           ← CRUD + review + status transitions
│   │       ├── cascade.js         ← Supersede endpoint + tree view
│   │       ├── health.js          ← Score + recompute + history
│   │       ├── pulse.js           ← Alert CRUD + audit log
│   │       └── users.js           ← User listing
│   ├── tests/
│   │   └── governance.test.js     ← Jest unit tests for all 4 engines
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.jsx                ← 3-panel layout (nodes | tree | detail/pulse/audit)
│   │   ├── api.js                 ← Typed API client
│   │   ├── hooks/useAppState.js   ← Global state (users, nodes, health, alerts)
│   │   ├── components/
│   │   │   ├── CascadeTree.jsx    ← SVG tree with status badges + animations
│   │   │   ├── HealthDashboard.jsx← Radial score + 4 dimension bars
│   │   │   ├── PulseAlerts.jsx    ← Severity-sorted alerts + mark-read
│   │   │   ├── AuditTimeline.jsx  ← Chronological governance events
│   │   │   ├── NodeDetail.jsx     ← Node actions + supersede modal
│   │   │   ├── NodeList.jsx       ← Filterable node list with status badges
│   │   │   └── UserSelector.jsx   ← Active user switcher (simulates auth)
│   │   ├── index.css              ← Tailwind v4 + glassmorphism + animations
│   │   └── main.jsx
│   └── package.json
├── docs/
│   └── architecture.md            ← Cascade bounding + health deferred logic
├── supabase/
│   ├── schema.sql                 ← PostgreSQL schema (Supabase-ready)
│   └── seed.sql                   ← Full seed data for Supabase
├── docker-compose.yml             ← Local PostgreSQL (alternative to Supabase)
├── .env.example
└── README.md                      ← This file
```

---

## Quick Start

### Option A — Local PostgreSQL (Docker)

```bash
# 1. Clone and setup
git clone <repo> && cd healthscore

# 2. Start local database
docker-compose up -d

# 3. Setup backend
cd backend
cp ../.env.example .env
# Edit .env — set DATABASE_URL=postgresql://brahmo:brahmo@localhost:5432/brahmo

npm install
npx prisma migrate dev --name init
node prisma/seed.js

npm run dev   # → http://localhost:4000

# 4. Setup frontend (new terminal)
cd ../frontend
npm install
npm run dev   # → http://localhost:5173
```

### Option B — Supabase

```bash
# 1. Create Supabase project at supabase.com
# 2. Run SQL Editor → paste contents of supabase/schema.sql
# 3. Run SQL Editor → paste contents of supabase/seed.sql
# 4. Get your connection string from Settings → Database → Connection string (URI)

cd backend
echo 'DATABASE_URL="postgresql://postgres:[password]@db.[project].supabase.co:5432/postgres"' > .env

npm install
npx prisma generate   # generates client from schema
npm run dev           # server connects via Prisma to Supabase
```

---

## API Reference

### Cascade

| Method | Route | Description |
|--------|-------|-------------|
| `POST` | `/api/cascade/supersede` | Supersede a node → cascade → pulse alerts |
| `GET` | `/api/cascade/tree/:nodeId` | DERIVED_FROM tree for visualization |

**POST /api/cascade/supersede body:**
```json
{
  "supersededNodeId": "N-M08",
  "newTitle": "Sepsis Protocol v3 (2026)",
  "newContent": "Lactate within 1 hour...",
  "actorId": "U-MEERA",
  "orgId": "supra"
}
```

### Nodes

| Method | Route | Description |
|--------|-------|-------------|
| `GET` | `/api/nodes` | List all nodes (filter by `department`, `status`) |
| `GET` | `/api/nodes/:id` | Single node with edges + audit log |
| `POST` | `/api/nodes/:id/review` | Review: `confirm` → ACTIVE or `expire` → EXPIRED |
| `PATCH` | `/api/nodes/:id/status` | Manual status transition (admin ops) |
| `GET` | `/api/nodes/:id/transitions` | Allowed next statuses for a user |

### Health Score

| Method | Route | Description |
|--------|-------|-------------|
| `GET` | `/api/health/:orgId` | Latest cached score (or compute if none) |
| `POST` | `/api/health/:orgId/recompute` | Force recomputation |
| `GET` | `/api/health/:orgId/history` | Score history (last 20) |

### Pulse Alerts

| Method | Route | Description |
|--------|-------|-------------|
| `GET` | `/api/pulse/:userId` | Alerts for a user (sorted by severity) |
| `PATCH` | `/api/pulse/:alertId/read` | Mark alert as read |
| `PATCH` | `/api/pulse/user/:userId/read-all` | Mark all read |
| `GET` | `/api/pulse/audit-all/:orgId` | Full org audit log |

---

## Demo Scenarios

### Scenario 1 — The Cascade

1. Open as **Dr. Meera** (HOD Medicine)
2. Select **Sepsis Protocol v2** (`N-M08`) from the node list
3. Click **⚡ Supersede** → enter title "Sepsis Protocol v3 (2026)"
4. Watch **9 nodes** animate from green (ACTIVE) to yellow (REVIEW_REQUIRED) in the cascade tree
5. Check the Audit Timeline for 9 `STATUS_CHANGE` entries + 1 `CASCADE_SKIP`

### Scenario 2 — Legal Hold Compliance

1. `N-HELD` is pre-loaded as `LEGAL_HOLD`
2. Trigger the cascade from `N-M08`
3. `N-HELD` stays **locked** (padlock icon) — does NOT change to REVIEW_REQUIRED
4. Audit Timeline shows: `CASCADE_SKIP` — "LEGAL_HOLD prevents status change"

### Scenario 3 — Health Score Before & After

| State | Coverage | Freshness | Balance | Consistency | Overall |
|-------|----------|-----------|---------|-------------|---------|
| Before cascade | 75% | 94% | 72% | 100% | **86%** |
| After cascade | 75% | 47% | 72% | 47% | **60%** |
| After all reviews | 75% | 94% | 72% | 100% | **86%** |

Health Dashboard shows "⏳ Recomputation Deferred" immediately after cascade.
Click **Refresh** or review a node to trigger recomputation.

### Scenario 4 — Pulse Routing

- **Dr. Meera** (HOD Medicine): ⛔ URGENT alert for cascade
- **Dr. Ananya** (EDITOR Medicine): ⛔ URGENT alert for cascade  
- **Dr. Vikram** (HOD Ortho): ❌ No alert (wrong department)
- **Nurse Priya** (VIEWER Ortho): ❌ No alert (wrong role + department)
- **Admin Suresh**: ⚠️ WARNING alert for health score drop (HOD role for global)

### Surprise Test — Ortho Cascade

1. Switch to **Dr. Vikram** (HOD Ortho)
2. Select **DVT Prophylaxis Protocol** (`N-O01`) and Supersede it
3. `N-O02` and `N-O03` cascade → REVIEW_REQUIRED
4. Only Ortho users receive alerts
5. Medicine health score unchanged — Ortho drops

---

## Architecture Decisions

See [docs/architecture.md](./docs/architecture.md) for full details on:
- Why `max_depth = 3` (configurable per org)
- Why health score is deferred (not immediate)
- How contradiction detection enhances consistency dimension
- BFS vs DFS choice (BFS visits closest derivatives first — more clinically meaningful)
- Notification aggregation strategy (anti-fatigue)

---

## Seed Data

| Entity | Count |
|--------|-------|
| Organizations | 1 (Supra Multi-Specialty Hospital) |
| Hierarchy Levels | 8 |
| Knowledge Nodes | 20 |
| Users | 5 |
| Edges | 14 (10 DERIVED_FROM + 2 SUPPORTS + 2 Ortho DERIVED_FROM) |

**Users:**
- `U-MEERA` — Dr. Meera (HOD, Medicine)
- `U-ANANYA` — Dr. Ananya (EDITOR, Medicine)
- `U-VIKRAM` — Dr. Vikram (HOD, Ortho)
- `U-PRIYA` — Nurse Priya (VIEWER, Ortho)
- `U-SURESH` — Admin Suresh (ADMIN, admin)

---

## Running Tests

```bash
cd backend
npm test
# Runs Jest unit tests for cascadeEngine, statusMachine, healthScore, pulseRouter
```

Test coverage:
- `test_cascade_bfs_depth_bound` — BFS stops at max_depth=3
- `test_legal_hold_survival` — LEGAL_HOLD skipped with CASCADE_SKIP audit
- `test_state_machine_transitions` — valid transitions pass; invalid (SUPERSEDED→ACTIVE) throw
- `test_health_score_deterministic` — formula math verified before/after cascade
- `test_pulse_alert_routing` — alerts only target affected department + correct roles

---

*BRAHMO Core — Knowledge Infrastructure | Assessment 3 Submission*
