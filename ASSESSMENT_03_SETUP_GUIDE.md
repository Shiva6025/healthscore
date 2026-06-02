# SETUP GUIDE: Cascade Invalidation + Health Score Recomputation
## Governance Engine: Environment Setup + Seed Data + Cascade Tree + Health Formulas

---

## ENVIRONMENT SETUP

### What You Need Installed

| Tool | Why |
|------|-----|
| Python (3.11+) OR Node.js (v18+) | Runtime |
| Git | Version control |
| VS Code (recommended) | Code editor |
| Supabase account (free) | PostgreSQL database |
| No LLM API key needed | Health score and cascade are ZERO LLM — deterministic |

### Mac Setup

```bash
brew install python@3.11 node

mkdir brahmo-governance
cd brahmo-governance && git init

python3 -m venv venv && source venv/bin/activate
pip install fastapi uvicorn supabase python-dotenv

npx create-next-app@latest frontend --typescript --tailwind --app --src-dir --no-import-alias
cd frontend && npm install @supabase/supabase-js

cd ..
echo "SUPABASE_URL=your_url" > .env
echo "SUPABASE_KEY=your_key" >> .env
```

### Supabase Setup

```
1. supabase.com → Create project: "brahmo-governance"
2. Settings → API → Copy URL + anon key
3. SQL Editor → Run schema SQL below
4. SQL Editor → Run seed data SQL below
5. Verify: SELECT COUNT(*) FROM knowledge_nodes → 20
6. Verify: SELECT COUNT(*) FROM edges WHERE edge_type = 'DERIVED_FROM' → 9
```

---

## AI STARTER PROMPT

```
I'm building a Governance Engine for BRAHMO — cascade invalidation
that ripples status changes through typed edges, a 4-dimension health
score, and pulse notifications. ZERO LLM — all deterministic.

TECH STACK: FastAPI + React + Supabase + Tailwind

CORE MODULES:

1. Cascade Invalidation Engine:
   When a node is SUPERSEDED:
   a) Find all nodes connected via DERIVED_FROM edges (source → target)
      where target = superseded_node
   b) BFS walk: start from superseded node, follow DERIVED_FROM edges
   c) Each reached node: UPDATE status → 'REVIEW_REQUIRED'
      (column-level GRANT on status)
   d) INSERT audit_log entry per status change
   e) GUARDS:
      - max_depth (default 3) — stop at configured depth
      - visited set — prevent re-processing multi-parent nodes
      - LEGAL_HOLD skip — log as CASCADE_SKIP, don't change status
      - SUPERSEDED skip — already replaced, no change needed
   f) Return: list of affected nodes with depth, old_status, new_status

2. Status Transition State Machine:
   Valid transitions enforced in code + DB:
   - ACTIVE → SUPERSEDED (terminal, irreversible)
   - ACTIVE → REVIEW_REQUIRED (cascade or manual)
   - ACTIVE → EXPIRED (decay window passed)
   - ACTIVE → LEGAL_HOLD (ADMIN only)
   - REVIEW_REQUIRED → ACTIVE (after human review confirms validity)
   - REVIEW_REQUIRED → SUPERSEDED (doctor creates replacement)
   - LEGAL_HOLD → previous status (ADMIN release only)
   - EXPIRED → ACTIVE (re-validated, extend valid_until)
   BLOCKED: SUPERSEDED → anything (terminal)
   BLOCKED: Non-ADMIN attempting LEGAL_HOLD transition

3. Knowledge Health Score (4 dimensions):
   All computed via SQL aggregation — ZERO LLM:

   Coverage = (hierarchy levels with ≥1 ACTIVE node) / (total configured levels)
   Freshness = (ACTIVE nodes NOT approaching expiry) / (total ACTIVE nodes)
   Balance = 1.0 - stddev(type_counts) / avg(type_counts)
             (penalizes all-FACT or all-CONSTRAINT graphs)
   Consistency = (ACTIVE nodes) / (ACTIVE + REVIEW_REQUIRED nodes)
                 (REVIEW_REQUIRED = inconsistency)
   Overall = (coverage * 0.25) + (freshness * 0.30) + (balance * 0.20) + (consistency * 0.25)

   CRITICAL: Recomputation is DEFERRED — not immediate after cascade.
   Recompute when: (a) admin requests, (b) first review confirmed,
   or (c) 24 hours after cascade — whichever first.

4. Pulse Notification Engine:
   On cascade event:
   - Query affected_nodes → departments
   - Query users WHERE department IN affected_departments
     AND role IN ('HOD', 'EDITOR')
   - Create alert per user:
     {type: 'CASCADE', severity: 'URGENT', title: '...', link: '/nodes/N-xxx'}
   Severity mapping:
   - CONSTRAINT superseded → ⛔ URGENT
   - Health score < 70% → ⚠️ WARNING
   - Review completed → ℹ️ INFO

5. Review Flow:
   Doctor receives alert → clicks link → sees node in REVIEW_REQUIRED state
   Options:
   - "Still valid" → status back to ACTIVE + audit entry
   - "Needs update" → SUPERSEDE → creates new node + marks old SUPERSEDED
   - "No longer relevant" → EXPIRED + audit entry
   After review: health score recomputation triggered

6. Frontend:
   - Cascade trigger button (supersede a node → watch cascade ripple)
   - Cascade tree visualization (nodes with status badges + depth labels)
   - Health score dashboard (4 dimension bars + overall number)
   - Pulse alert panel (sorted by severity, clickable → navigate to node)
   - Status transition actions on each node (with state machine validation)
   - Review flow (confirm/supersede/expire)
   - Audit trail timeline (entries from cascade + reviews)
```

---

## PROJECT STRUCTURE

```
brahmo-governance/
├── README.md
├── .env / .env.example
├── docs/architecture.md
├── backend/
│   ├── main.py
│   ├── governance/
│   │   ├── cascade_engine.py      ← BFS on DERIVED_FROM edges
│   │   ├── status_machine.py      ← Valid transition enforcement
│   │   ├── health_score.py        ← 4-dimension SQL computation
│   │   ├── pulse_router.py        ← Alert routing to correct users
│   │   └── review_handler.py      ← Confirm/supersede/expire flow
│   └── models/
│       ├── cascade_result.py
│       ├── health_score.py
│       └── alert.py
├── frontend/src/
│   ├── app/page.tsx
│   ├── components/
│   │   ├── CascadeTree.tsx        ← Tree with status badges
│   │   ├── HealthDashboard.tsx    ← 4 bars + overall
│   │   ├── PulseAlerts.tsx        ← Severity-sorted alert list
│   │   ├── NodeStatusActions.tsx  ← Transition buttons
│   │   ├── ReviewFlow.tsx         ← Confirm/supersede/expire
│   │   └── AuditTimeline.tsx      ← Cascade + review entries
│   └── lib/supabase.ts
└── supabase/
    ├── schema.sql
    └── seed.sql
```

---

## TIME MANAGEMENT (8 hours)

| Phase | Hours | Focus |
|-------|:-----:|-------|
| Setup + read assessment | 0.5 | Environment, Supabase, understand cascade flow |
| Schema + seed data with edges | 0.5 | Load 20 nodes + 9 DERIVED_FROM edges |
| Cascade engine (BFS + guards) | 2.0 | MOST CRITICAL — depth bound + visited set + LEGAL_HOLD skip |
| Status transition state machine | 1.0 | Valid/invalid transitions, enforcement |
| Health score (4 dimensions) | 1.0 | SQL aggregation, before/after comparison |
| Pulse notifications + review flow | 1.0 | Alert routing, severity, review actions |
| Frontend (cascade tree, health, pulse) | 1.5 | Visualize cascade ripple + health score change |
| Test + innovation | 0.5 | Surprise cascade, verify routing |

---

## DATABASE SCHEMA

```sql
CREATE TABLE organizations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    config JSONB DEFAULT '{}'
);

CREATE TABLE hierarchy_levels (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES organizations(id),
    level_number INTEGER NOT NULL,
    level_name TEXT NOT NULL,
    department TEXT
);

CREATE TABLE knowledge_nodes (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES organizations(id),
    hierarchy_level_id TEXT REFERENCES hierarchy_levels(id),
    type TEXT NOT NULL CHECK (type IN ('CONSTRAINT', 'DECISION', 'ANTI_PATTERN', 'FACT')),
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    importance DECIMAL(3,2) NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN (
        'ACTIVE', 'REVIEW_REQUIRED', 'SUPERSEDED', 'EXPIRED', 'LEGAL_HOLD'
    )),
    superseded_by TEXT REFERENCES knowledge_nodes(id),
    department TEXT,
    valid_until TIMESTAMPTZ,
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE edges (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    source_id TEXT NOT NULL REFERENCES knowledge_nodes(id),
    target_id TEXT NOT NULL REFERENCES knowledge_nodes(id),
    edge_type TEXT NOT NULL CHECK (edge_type IN (
        'SUPPORTS', 'CONTRADICTS', 'SUPERSEDES', 'DERIVED_FROM', 'REQUIRES'
    )),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE users (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES organizations(id),
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('ADMIN', 'HOD', 'EDITOR', 'VIEWER')),
    department TEXT NOT NULL
);

CREATE TABLE audit_log (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    node_id TEXT REFERENCES knowledge_nodes(id),
    action TEXT NOT NULL CHECK (action IN (
        'CREATE', 'SUPERSEDE', 'STATUS_CHANGE', 'CASCADE_TRIGGER',
        'CASCADE_SKIP', 'LEGAL_HOLD', 'LEGAL_RELEASE', 'REVIEW_CONFIRMED'
    )),
    old_value TEXT,
    new_value TEXT,
    actor_id TEXT NOT NULL,
    org_id TEXT NOT NULL,
    reason TEXT,
    metadata JSONB DEFAULT '{}',
    timestamp TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE pulse_alerts (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    org_id TEXT NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id),
    alert_type TEXT NOT NULL CHECK (alert_type IN (
        'CASCADE', 'HEALTH_DROP', 'STALE_NODE', 'REVIEW_COMPLETED'
    )),
    severity TEXT NOT NULL CHECK (severity IN ('URGENT', 'WARNING', 'INFO')),
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    link TEXT,                    -- e.g., '/nodes/N-DRV-01'
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_edges_target ON edges(target_id);
CREATE INDEX idx_edges_source ON edges(source_id);
CREATE INDEX idx_edges_type ON edges(edge_type);
CREATE INDEX idx_nodes_status ON knowledge_nodes(status);
CREATE INDEX idx_nodes_dept ON knowledge_nodes(department);
CREATE INDEX idx_audit_node ON audit_log(node_id);
CREATE INDEX idx_audit_timestamp ON audit_log(timestamp);
CREATE INDEX idx_alerts_user ON pulse_alerts(user_id);
CREATE INDEX idx_alerts_read ON pulse_alerts(is_read);
```

---

## SEED DATA

```sql
INSERT INTO organizations (id, name, config) VALUES
('supra', 'Supra Multi-Specialty Hospital',
 '{"cascade_max_depth": 3, "health_score_weights": {"coverage": 0.25, "freshness": 0.30, "balance": 0.20, "consistency": 0.25}}');

INSERT INTO hierarchy_levels (id, org_id, level_number, level_name, department) VALUES
('HL-01', 'supra', 1, 'Hospital', NULL),
('HL-03', 'supra', 3, 'Clinical Division', NULL),
('HL-05-MED', 'supra', 5, 'Gen Medicine Dept', 'medicine'),
('HL-05-ORTHO', 'supra', 5, 'Orthopaedics Dept', 'ortho'),
('HL-08-MED', 'supra', 8, 'Medicine General', 'medicine'),
('HL-08-ORTHO', 'supra', 8, 'Ortho General', 'ortho'),
('HL-10-MED', 'supra', 10, 'Medicine Ward', 'medicine'),
('HL-10-ORTHO', 'supra', 10, 'Ortho Ward', 'ortho');

INSERT INTO users (id, org_id, name, role, department) VALUES
('U-MEERA', 'supra', 'Dr. Meera (HOD Medicine)', 'HOD', 'medicine'),
('U-ANANYA', 'supra', 'Dr. Ananya (Junior)', 'EDITOR', 'medicine'),
('U-VIKRAM', 'supra', 'Dr. Vikram (HOD Ortho)', 'HOD', 'ortho'),
('U-PRIYA', 'supra', 'Nurse Priya', 'VIEWER', 'ortho'),
('U-SURESH', 'supra', 'Admin Suresh', 'ADMIN', 'admin');

-- ============================================================
-- 20 KNOWLEDGE NODES — CASCADE TREE STRUCTURE
-- ============================================================

INSERT INTO knowledge_nodes (id, org_id, hierarchy_level_id, type, title, content, importance, status, department, created_by, created_at) VALUES

-- THE NODE TO SUPERSEDE (Sepsis v2 → triggers cascade)
('N-M08', 'supra', 'HL-05-MED', 'DECISION', 'Sepsis Protocol v2 (2024)',
 'Supra Sepsis Bundle v2 (2024): blood cultures before antibiotics, lactate within 3 HOURS, 30mL/kg crystalloid for hypotension.',
 0.95, 'ACTIVE', 'medicine', 'U-MEERA', '2024-03-01 10:00:00+05:30'),

-- THE REPLACEMENT (Sepsis v3 — ready to be created during demo)
-- NOTE: This node will be CREATED during the demo via SUPERSEDE action
-- Do NOT pre-load it — the demo creates it

-- 6 DEPTH-1 DERIVED_FROM CHILDREN (direct derivatives of Sepsis v2)
('N-DRV-01', 'supra', 'HL-08-MED', 'DECISION', 'Lactate Monitoring Schedule',
 'Lactate levels monitored per Sepsis v2 protocol: every 3 hours for suspected sepsis patients. ICU escalation if lactate > 4 mmol/L.',
 0.78, 'ACTIVE', 'medicine', 'U-ANANYA', '2024-05-10 11:00:00+05:30'),

('N-DRV-02', 'supra', 'HL-08-MED', 'DECISION', 'Night Shift Sepsis Screening',
 'Night shift nurses screen for sepsis using qSOFA (based on Sepsis v2 parameters): altered mentation, RR >= 22, SBP <= 100.',
 0.75, 'ACTIVE', 'medicine', 'U-MEERA', '2024-06-20 08:00:00+05:30'),

('N-DRV-03', 'supra', 'HL-08-MED', 'DECISION', 'Empiric Antibiotic Selection',
 'Based on Sepsis v2 bundle: Piperacillin-Tazobactam 4.5g IV within 3-hour window. Culture-guided de-escalation at 72 hours.',
 0.82, 'ACTIVE', 'medicine', 'U-MEERA', '2024-07-05 15:00:00+05:30'),

('N-DRV-04', 'supra', 'HL-05-MED', 'DECISION', 'ICU Admission from Sepsis Screening',
 'Patients meeting 2/3 qSOFA criteria with lactate > 2 mmol/L: assess for ICU admission within 1 hour.',
 0.80, 'ACTIVE', 'medicine', 'U-ANANYA', '2024-08-12 10:00:00+05:30'),

('N-DRV-05', 'supra', 'HL-05-MED', 'FACT', 'Sepsis Mortality Tracking',
 'Supra sepsis mortality Q3 2024: 18% (national average 22%). Improvement attributed to v2 bundle compliance reaching 78%.',
 0.60, 'ACTIVE', 'medicine', 'U-MEERA', '2024-10-01 09:00:00+05:30'),

('N-DRV-06', 'supra', 'HL-10-MED', 'DECISION', 'Pharmacy Pre-Auth for IV Antibiotics',
 'Per Sepsis v2 timing: pharmacy pre-authorizes Pip-Tazo for suspected sepsis. No approval delay within 3-hour window.',
 0.72, 'ACTIVE', 'medicine', 'U-ANANYA', '2024-11-15 14:00:00+05:30'),

-- 3 DEPTH-2 GRANDCHILDREN (derived from DRV-04 and DRV-02)
('N-DRV-04-A', 'supra', 'HL-08-MED', 'DECISION', 'ICU Bed Reservation Protocol',
 'Based on ICU admission criteria (N-DRV-04): reserve 2 ICU beds per shift for suspected sepsis admissions.',
 0.65, 'ACTIVE', 'medicine', 'U-ANANYA', '2025-01-20 10:00:00+05:30'),

('N-DRV-04-B', 'supra', 'HL-10-MED', 'FACT', 'ICU Occupancy from Sepsis Admissions',
 'ICU sepsis admissions average 3 per week (2024). Peak: 7 in monsoon season (water-borne infections).',
 0.55, 'ACTIVE', 'medicine', 'U-MEERA', '2025-02-15 09:00:00+05:30'),

('N-DRV-02-A', 'supra', 'HL-10-MED', 'DECISION', 'Night Shift Escalation Timing',
 'Night shift sepsis screening positive: call duty doctor within 15 minutes. If no response: escalate to HOD within 30 minutes.',
 0.70, 'ACTIVE', 'medicine', 'U-ANANYA', '2025-03-01 08:00:00+05:30'),

-- LEGAL_HOLD NODE (in cascade path — must be SKIPPED)
('N-HELD', 'supra', 'HL-08-MED', 'DECISION', 'Sepsis Bundle Compliance Audit Data',
 'Compliance data under medico-legal review: v2 bundle adherence was 78% in Q3 2024. Two adverse outcomes under investigation.',
 0.75, 'LEGAL_HOLD', 'medicine', 'U-MEERA', '2024-09-01 10:00:00+05:30'),

-- UNRELATED MEDICINE NODES (should NOT be affected by cascade)
('N-M01', 'supra', 'HL-05-MED', 'CONSTRAINT', 'Diabetic Fasting Protocol',
 'Fasting diabetic patients: adjust insulin timing not dose. Skip Glimepiride on fast days.',
 0.90, 'ACTIVE', 'medicine', 'U-MEERA', '2025-06-01 09:00:00+05:30'),

('N-M03', 'supra', 'HL-05-MED', 'ANTI_PATTERN', 'Insulin Sliding Scale Alone',
 'Do NOT use sliding scale as sole glycemic management. Always include basal insulin.',
 0.87, 'ACTIVE', 'medicine', 'U-ANANYA', '2025-07-15 14:00:00+05:30'),

-- ORTHO NODES (different department — for surprise test)
('N-O01', 'supra', 'HL-05-ORTHO', 'CONSTRAINT', 'DVT Prophylaxis Protocol',
 'ALL ortho surgical patients: Enoxaparin 40mg SC daily. TKR 14d, THR 28d.',
 0.93, 'ACTIVE', 'ortho', 'U-VIKRAM', '2025-04-01 10:00:00+05:30'),

('N-O02', 'supra', 'HL-08-ORTHO', 'DECISION', 'Paracetamol First-Line Post-TKR',
 'Paracetamol 650mg QDS first-line. Tramadol if VAS > 6. No NSAIDs.',
 0.88, 'ACTIVE', 'ortho', 'U-VIKRAM', '2025-01-20 11:00:00+05:30'),

('N-O03', 'supra', 'HL-08-ORTHO', 'DECISION', 'PT Within 24 Hours Post-TKR',
 'Physiotherapy must begin within 24 hours of TKR. Day 1: ankle pumps.',
 0.90, 'ACTIVE', 'ortho', 'U-VIKRAM', '2025-03-10 08:00:00+05:30'),

('N-O04', 'supra', 'HL-10-ORTHO', 'FACT', 'Ortho Ward Capacity',
 'Ortho Ward: 45 beds. 85-90% occupancy. Overflow to Medicine in winter.',
 0.50, 'ACTIVE', 'ortho', 'U-VIKRAM', '2025-05-01 09:00:00+05:30'),

-- EXPIRED NODE (for health score freshness dimension)
('N-EXP', 'supra', 'HL-05-MED', 'FACT', 'Antibiotic Sensitivity Report Q2 2024',
 'E. coli sensitivity to Pip-Tazo: 89%. K. pneumoniae: 72%. Based on 2024 Q2 data.',
 0.55, 'EXPIRED', 'medicine', 'U-MEERA', '2024-07-01 09:00:00+05:30');

-- Set valid_until for expired node
UPDATE knowledge_nodes SET valid_until = '2025-01-01 00:00:00+05:30' WHERE id = 'N-EXP';
```

---

## SEED DATA — DERIVED_FROM EDGES (Cascade Tree)

```sql
-- ============================================================
-- CASCADE TREE: N-M08 (Sepsis v2) → 6 children → 3 grandchildren
-- ============================================================

INSERT INTO edges (source_id, target_id, edge_type) VALUES
-- Depth 1: 6 direct children of Sepsis v2
('N-DRV-01', 'N-M08', 'DERIVED_FROM'),
('N-DRV-02', 'N-M08', 'DERIVED_FROM'),
('N-DRV-03', 'N-M08', 'DERIVED_FROM'),
('N-DRV-04', 'N-M08', 'DERIVED_FROM'),
('N-DRV-05', 'N-M08', 'DERIVED_FROM'),
('N-DRV-06', 'N-M08', 'DERIVED_FROM'),

-- Depth 2: grandchildren
('N-DRV-04-A', 'N-DRV-04', 'DERIVED_FROM'),
('N-DRV-04-B', 'N-DRV-04', 'DERIVED_FROM'),
('N-DRV-02-A', 'N-DRV-02', 'DERIVED_FROM'),

-- LEGAL_HOLD node is also derived from Sepsis v2
('N-HELD', 'N-M08', 'DERIVED_FROM'),

-- SUPPORTS edges (should NOT trigger cascade)
('N-M01', 'N-DRV-01', 'SUPPORTS'),
('N-O01', 'N-O02', 'SUPPORTS'),

-- Ortho cascade tree (for surprise test)
('N-O02', 'N-O01', 'DERIVED_FROM'),
('N-O03', 'N-O01', 'DERIVED_FROM');
```

**CASCADE TREE VISUALIZATION:**
```
N-M08 (Sepsis v2) ← WILL BE SUPERSEDED
├── N-DRV-01 (Lactate Schedule) ............. depth 1 → REVIEW_REQUIRED
├── N-DRV-02 (Night Shift Screening) ....... depth 1 → REVIEW_REQUIRED
│   └── N-DRV-02-A (Escalation Timing) .... depth 2 → REVIEW_REQUIRED
├── N-DRV-03 (Antibiotic Selection) ........ depth 1 → REVIEW_REQUIRED
├── N-DRV-04 (ICU Admission) ............... depth 1 → REVIEW_REQUIRED
│   ├── N-DRV-04-A (ICU Bed Reservation) .. depth 2 → REVIEW_REQUIRED
│   └── N-DRV-04-B (ICU Occupancy Stats) .. depth 2 → REVIEW_REQUIRED
├── N-DRV-05 (Mortality Tracking) .......... depth 1 → REVIEW_REQUIRED
├── N-DRV-06 (Pharmacy Pre-Auth) ........... depth 1 → REVIEW_REQUIRED
└── N-HELD (Compliance Audit) .............. depth 1 → ⚠️ SKIPPED (LEGAL_HOLD)

Total affected: 9 nodes (6 depth-1 + 3 depth-2)
Skipped: 1 node (LEGAL_HOLD)
```

---

## HEALTH SCORE FORMULAS

```python
def compute_health_score(org_id: str) -> dict:
    """Compute 4-dimension health score from live data."""
    
    # Coverage: % of hierarchy levels with ≥1 ACTIVE node
    total_levels = count(hierarchy_levels WHERE org_id = X)
    populated_levels = count(DISTINCT hierarchy_level_id 
                            FROM nodes WHERE org_id = X AND status = 'ACTIVE')
    coverage = populated_levels / total_levels  # e.g., 6/8 = 0.75
    
    # Freshness: % of ACTIVE nodes not in REVIEW_REQUIRED or approaching expiry
    total_active = count(nodes WHERE status IN ('ACTIVE', 'REVIEW_REQUIRED'))
    fresh_nodes = count(nodes WHERE status = 'ACTIVE'
                        AND (valid_until IS NULL OR valid_until > NOW()))
    freshness = fresh_nodes / total_active  # drops when nodes become REVIEW_REQUIRED
    
    # Balance: type distribution health (penalizes homogeneity)
    type_counts = [count_constraint, count_decision, count_antipattern, count_fact]
    avg_count = mean(type_counts)
    std_count = stddev(type_counts)
    balance = 1.0 - (std_count / avg_count) if avg_count > 0 else 0.0
    # Perfect balance (equal types) = 1.0. All one type = low score.
    
    # Consistency: % of active nodes NOT in REVIEW_REQUIRED
    active_nodes = count(nodes WHERE status = 'ACTIVE')
    review_nodes = count(nodes WHERE status = 'REVIEW_REQUIRED')
    consistency = active_nodes / (active_nodes + review_nodes) if (active_nodes + review_nodes) > 0 else 1.0
    
    # Overall (weighted)
    weights = org_config.health_score_weights  # {coverage: 0.25, freshness: 0.30, balance: 0.20, consistency: 0.25}
    overall = (coverage * weights['coverage'] +
               freshness * weights['freshness'] +
               balance * weights['balance'] +
               consistency * weights['consistency'])
    
    return {
        "coverage": round(coverage, 2),
        "freshness": round(freshness, 2),
        "balance": round(balance, 2),
        "consistency": round(consistency, 2),
        "overall": round(overall, 2)
    }
```

---

## EXPECTED HEALTH SCORES

### Before Cascade (all nodes ACTIVE)

| Dimension | Value | Calculation |
|-----------|:-----:|-------------|
| Coverage | 0.75 | 6 of 8 hierarchy levels have ACTIVE nodes |
| Freshness | 0.94 | 16 ACTIVE of 17 (ACTIVE + REVIEW_REQUIRED); 1 EXPIRED excluded from denominator |
| Balance | 0.72 | Types: 3 CONSTRAINT, 9 DECISION, 2 ANTI_PATTERN, 4 FACT — skewed toward DECISION |
| Consistency | 1.00 | 0 REVIEW_REQUIRED nodes |
| **Overall** | **0.86** | Weighted average |

### After Cascade (9 nodes → REVIEW_REQUIRED)

| Dimension | Value | Change | Why |
|-----------|:-----:|:------:|-----|
| Coverage | 0.75 | unchanged | No nodes removed, levels still populated |
| Freshness | 0.47 | ▼ 0.47 | 8 ACTIVE of 17 total (9 now REVIEW_REQUIRED) |
| Balance | 0.72 | unchanged | Type distribution didn't change |
| Consistency | 0.47 | ▼ 0.53 | 8 ACTIVE / (8 ACTIVE + 9 REVIEW_REQUIRED) |
| **Overall** | **0.60** | **▼ 0.26** | Freshness and consistency both dropped |

### After All Reviews Complete (9 confirmed → ACTIVE)

| Dimension | Value | Change |
|-----------|:-----:|:------:|
| Coverage | 0.75 | unchanged |
| Freshness | 0.94 | ▲ recovered |
| Balance | 0.72 | unchanged |
| Consistency | 1.00 | ▲ recovered |
| **Overall** | **0.86** | ▲ recovered |

---

## CASCADE ENGINE PSEUDOCODE

```python
def run_cascade(superseded_node_id: str, max_depth: int = 3) -> CascadeResult:
    """Walk DERIVED_FROM edges from superseded node, flag affected."""
    
    affected = []
    skipped = []
    visited = set()
    queue = [(superseded_node_id, 0)]  # (node_id, depth)
    
    while queue:
        current_id, depth = queue.pop(0)  # BFS — FIFO
        
        if current_id in visited:
            continue
        visited.add(current_id)
        
        if depth > max_depth:
            continue
        
        # Find children: nodes that DERIVED_FROM this node
        children = SELECT source_id FROM edges
                   WHERE target_id = current_id
                   AND edge_type = 'DERIVED_FROM'
        
        for child_id in children:
            child = get_node(child_id)
            
            # Guard: already visited (multi-parent)
            if child_id in visited:
                continue
            
            # Guard: LEGAL_HOLD — skip with logging
            if child.status == 'LEGAL_HOLD':
                skipped.append({
                    "node_id": child_id,
                    "reason": "LEGAL_HOLD — status frozen",
                    "depth": depth + 1
                })
                INSERT audit_log (node_id=child_id, action='CASCADE_SKIP',
                    reason='LEGAL_HOLD prevents status change during cascade')
                continue
            
            # Guard: already SUPERSEDED — skip
            if child.status == 'SUPERSEDED':
                continue
            
            # Guard: already REVIEW_REQUIRED — skip (idempotent)
            if child.status == 'REVIEW_REQUIRED':
                continue
            
            # Apply cascade: ACTIVE → REVIEW_REQUIRED
            UPDATE knowledge_nodes SET status = 'REVIEW_REQUIRED'
                WHERE id = child_id
            INSERT audit_log (node_id=child_id, action='STATUS_CHANGE',
                old_value='ACTIVE', new_value='REVIEW_REQUIRED',
                reason=f'Cascade from {superseded_node_id} at depth {depth+1}')
            
            affected.append({"node_id": child_id, "depth": depth + 1})
            
            # Add to queue for further traversal
            queue.append((child_id, depth + 1))
    
    return CascadeResult(
        source_node_id=superseded_node_id,
        affected_nodes=affected,
        skipped_nodes=skipped,
        max_depth_reached=max(a["depth"] for a in affected) if affected else 0,
        max_depth_configured=max_depth
    )
```

---

## NOTIFICATION ROUTING QUERY

```sql
-- Find users to notify after cascade
SELECT DISTINCT u.id, u.name, u.role, u.department
FROM users u
JOIN knowledge_nodes n ON n.department = u.department
WHERE n.id IN (/* affected_node_ids from cascade */)
  AND u.role IN ('HOD', 'EDITOR')
  AND u.org_id = 'supra';
```

---

## SUBMISSION CHECKLIST

```
□ 20 nodes loaded with DERIVED_FROM edges forming cascade tree
□ 5 users loaded (Meera, Ananya, Vikram, Priya, Suresh)
□ Superseding Sepsis v2 triggers cascade of 9 nodes
□ Cascade follows DERIVED_FROM edges only (not SUPPORTS)
□ Max_depth = 3 enforced (deeper nodes not cascaded)
□ Visited set prevents re-processing multi-parent nodes
□ LEGAL_HOLD node skipped with CASCADE_SKIP audit entry
□ SUPERSEDED nodes skipped (no status change)
□ Each cascaded node has audit_log entry
□ Status transitions enforce state machine (SUPERSEDED is terminal)
□ Health score computes 4 dimensions from live data
□ Health score drops after cascade (freshness + consistency)
□ Health score recovers after reviews complete
□ Health score recomputation is deferred (not immediate)
□ Pulse alerts route to Medicine doctors (Meera + Ananya)
□ Pulse alerts NOT sent to Ortho doctors (Vikram, Priya)
□ Alert severity: ⛔ URGENT for cascade, ⚠️ WARNING for health drop
□ Review flow: confirm (→ ACTIVE) or supersede (→ new version)
□ Cascade visualization shows tree with status badges
□ Ortho cascade works for surprise test (zero code changes)
□ docs/architecture.md explains depth bounding + deferred health
□ Clean git, README present
```

---

## FREE TIER SUFFICIENCY

| Resource | Free Tier | Sufficient? |
|---|---|---|
| **Supabase** | 500 MB, 50K rows | YES — 20 nodes trivial |
| **LLM API** | Not needed | ZERO LLM — all deterministic SQL |

**Total cost: $0**

---

*Setup Guide v1.0 — Cascade Invalidation + Health Score Recomputation*
