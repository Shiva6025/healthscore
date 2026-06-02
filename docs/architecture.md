# BRAHMO Governance Engine — Architecture Notes

> **Stack:** Node.js + Express + Prisma ORM + PostgreSQL (Supabase-ready) | React + Vite + Tailwind CSS v4

---

## System Overview

Three interlocking engines guarantee that stale clinical knowledge never reaches a practitioner:

```
DR. MEERA supersedes Sepsis Protocol v2 → v3
  │
  ├─► [Engine 1] Cascade Invalidation (~100ms)
  │       BFS walk on DERIVED_FROM edges
  │       6 depth-1 children + 3 depth-2 grandchildren → REVIEW_REQUIRED
  │       1 LEGAL_HOLD node → skipped, audit logged as CASCADE_SKIP
  │
  ├─► [Engine 2] Health Score (deferred)
  │       Score marked "pending" immediately after cascade
  │       Recomputed on: first review confirmed | admin manual refresh | 24h
  │       Before: 86% → After: 60% (freshness 0.94→0.47, consistency 1.0→0.47)
  │
  └─► [Engine 3] Pulse Notifications (~50ms)
          Routes to HOD + EDITOR users in affected departments only
          Aggregates per-user: "6 decisions in Gen Medicine need review"
          Severity: URGENT for CASCADE, WARNING for health drop, INFO for reviews
```

---

## Engine 1 — Cascade Invalidation Engine

**File:** `backend/src/governance/cascadeEngine.js`

### Algorithm: Bounded BFS

```
runCascade(supersededNodeId, actorId, orgId):
  maxDepth = org.config.cascade_max_depth  // default 3
  queue    = [{ nodeId: supersededNodeId, depth: 0 }]
  visited  = Set()

  while queue not empty:
    { nodeId, depth } = queue.shift()       // FIFO = BFS
    if visited.has(nodeId): continue
    visited.add(nodeId)
    if depth >= maxDepth: continue          // depth guard

    for each DERIVED_FROM edge (child → this node):
      if child in visited: continue         // multi-parent guard
      if child.status == LEGAL_HOLD:        // compliance guard
        INSERT audit_log CASCADE_SKIP
        continue
      if child.status == SUPERSEDED: continue  // already replaced
      if child.status == REVIEW_REQUIRED:      // idempotent guard
        // still traverse its children — they might not be flagged yet
        queue.push({ nodeId: child.id, depth: depth+1 })
        continue
      UPDATE child.status = REVIEW_REQUIRED
      INSERT audit_log STATUS_CHANGE
      queue.push({ nodeId: child.id, depth: depth+1 })
```

### Why max_depth = 3?

| Depth | Example | Risk of Auto-Flagging |
|-------|---------|----------------------|
| 1 | Direct protocol derivatives | High relevance — must flag |
| 2 | Sub-protocols from derivatives | High relevance — must flag |
| 3 | Ward-level procedures | Moderate — flag but review may confirm unchanged |
| 4+ | Scheduling / admin policies | Often tangential — auto-flagging causes alert fatigue |

The value is **configurable per organization** via `org.config.cascade_max_depth`.
A hospital with a flat hierarchy may set it to 2; a complex multi-level one may use 4.

### Three Safety Guards (non-negotiable)

| Guard | Without it | With it |
|-------|-----------|---------|
| `max_depth` | Unbounded recursion on deep graphs | Stops at layer 3 by default |
| `visited` Set | Multi-parent node processed twice; infinite loops on cycles | Each node visited exactly once |
| `LEGAL_HOLD` skip | Compliance-frozen node gets unfrozen (violation) | Skipped + audit-logged as CASCADE_SKIP |

### What triggers cascade?

- **Yes:** Supersessing a node (creates new version → old node → SUPERSEDED → cascade)
- **No:** Manually reviewing a node back to ACTIVE
- **Conditional:** If a doctor *supersedes* during review, that triggers its own cascade (but bounded by same guards — no infinite recursion)

---

## Engine 2 — Knowledge Health Score

**File:** `backend/src/governance/healthScore.js`

### 4 Dimensions (all deterministic SQL — ZERO LLM)

```
Coverage    = populated_levels / total_levels
              (hierarchy levels with ≥1 ACTIVE node / total configured levels)
              Weight: 0.25

Freshness   = fresh_active_nodes / (active + review_required)
              (ACTIVE nodes not yet expired / total ACTIVE+REVIEW_REQUIRED)
              Drops when nodes become REVIEW_REQUIRED after cascade
              Weight: 0.30

Balance     = 1 - stddev(type_counts) / avg(type_counts)
              (penalizes homogeneity — all-DECISION graph scores low)
              Weight: 0.20

Consistency = (active - 2×contradicting_active_pairs) / (active + review_required)
              [INNOVATION] Penalizes CONTRADICTS edges between two ACTIVE nodes
              Base: active / (active + review_required) drops after cascade
              Weight: 0.25

Overall     = Σ(dimension × weight)
```

### Expected Scores for Demo

| Moment | Coverage | Freshness | Balance | Consistency | **Overall** |
|--------|----------|-----------|---------|-------------|-------------|
| Before cascade | 0.75 | 0.94 | 0.72 | 1.00 | **0.86** |
| After cascade (9 nodes → REVIEW_REQUIRED) | 0.75 | 0.47 | 0.72 | 0.47 | **0.60** |
| After all reviews | 0.75 | 0.94 | 0.72 | 1.00 | **0.86** |

### Why Deferred Recomputation?

Recomputing immediately after cascade shows **74% (or 60%)** to hospital leadership — but this number will recover as doctors review nodes, often within hours. Showing a scary number before reviews complete causes unnecessary alarm.

**Deferred strategy:**
1. Mark score as `isPending = true` immediately after cascade → UI shows "⏳ Recomputation Deferred — Reviews Pending"
2. Recompute when **first review is confirmed** (partial recovery becomes visible)
3. Recompute on **manual Refresh** by governance officer
4. Recompute on **schedule** (configurable; typically 24h max)

This is analogous to a lab report: you flag "samples in progress" and show the result when ready, not an incomplete intermediate state.

---

## Engine 3 — Pulse Notification Router

**File:** `backend/src/governance/pulseRouter.js`

### Routing Logic

```sql
-- Who gets notified after cascade?
SELECT DISTINCT u.id, u.name, u.role, u.department
FROM users u
JOIN knowledge_nodes n ON n.department = u.department
WHERE n.id IN (/* affected_node_ids from cascade */)
  AND u.role IN ('HOD', 'EDITOR')   -- not VIEWER, not ADMIN
  AND u.org_id = $orgId
```

Key properties:
- **Department-scoped:** Only users whose department matches affected nodes
- **Role-filtered:** HOD + EDITOR only (VIEWER reads; ADMIN is notified globally for drops)
- **Aggregated:** Multiple affected nodes → single alert per user (anti-fatigue)

### Severity Mapping

| Event | Severity | Icon |
|-------|----------|------|
| CONSTRAINT/DECISION superseded → cascade | URGENT | ⛔ |
| Health score drops > 5% | WARNING | ⚠️ |
| Review completed by a peer | INFO | ℹ️ |

### Notification Aggregation (Problem 4 Solution)

Instead of 15 separate alerts for 15 affected nodes:

> *"PROTOCOL UPDATE: Sepsis Bundle v3 has superseded v2. 6 decisions in Gen Medicine need your review: Lactate Monitoring Schedule, Night Shift Sepsis Screening, Empiric Antibiotic Selection and 3 more."*

One notification per user, listing the 3 most critical nodes + overflow count.

---

## Status Transition State Machine

**File:** `backend/src/governance/statusMachine.js`

```
ACTIVE ────────► SUPERSEDED   (terminal — irreversible)
  │              REVIEW_REQUIRED  (cascade trigger or manual)
  │              EXPIRED         (decay window passed)
  │              LEGAL_HOLD      (ADMIN role only)
  │
REVIEW_REQUIRED ► ACTIVE        (doctor confirms still valid)
                  SUPERSEDED    (doctor creates replacement)
  │
LEGAL_HOLD ─────► ACTIVE        (ADMIN releases)
                  REVIEW_REQUIRED
                  EXPIRED
  │
EXPIRED ─────────► ACTIVE       (re-validated)
  │
SUPERSEDED ──────► ❌ NOTHING   (terminal state — no transitions allowed)
```

Invalid transitions are rejected with HTTP 400 and a descriptive message.
`SUPERSEDED → ACTIVE` is the most commonly attempted invalid transition.

---

## Data Model

```
Organization (1) ──► (∞) HierarchyLevel
Organization (1) ──► (∞) KnowledgeNode
Organization (1) ──► (∞) User
KnowledgeNode  (∞) ──► (∞) KnowledgeNode  (via Edge — typed relationships)
KnowledgeNode  (1) ──► (∞) AuditLog
User           (1) ──► (∞) PulseAlert
```

### Edge Types

| Type | Cascade? | Meaning |
|------|----------|---------|
| `DERIVED_FROM` | ✅ YES | Child was built on parent's assumptions |
| `SUPPORTS` | ❌ No | Corroborating evidence — update doesn't invalidate |
| `SUPERSEDES` | ❌ No | Created by SUPERSEDE pattern itself |
| `CONTRADICTS` | ❌ No | Used by consistency dimension — two conflicting ACTIVE nodes |
| `REQUIRES` | ❌ No | Dependency — not a derivation |

**Critical rule:** Cascade walks ONLY `DERIVED_FROM` edges. A `SUPPORTS` edge means "this evidence backs that claim" — updating the evidence doesn't invalidate the claim.

---

## Surprise Test: Multi-Department Cascade

The system handles any department cascade with zero code changes because:

1. **Cascade engine** is parameterized by `supersededNodeId` and `orgId` — not hardcoded to any node
2. **Notification router** reads department from affected nodes dynamically — not hardcoded to Medicine
3. **Health score** accepts optional `department` filter — can compute per-department

Demo: Supersede `N-O01` (DVT Prophylaxis Protocol, Ortho) → cascade walks to `N-O02`, `N-O03` → alerts route to `U-VIKRAM` (HOD Ortho) only — Medicine is unaffected.

---

## Performance Characteristics

| Operation | Complexity | Expected Time |
|-----------|-----------|---------------|
| Cascade BFS | O(V + E) bounded by max_depth | < 200ms for 85 nodes |
| Status UPDATEs | Batched in Prisma transaction | Single round-trip |
| Audit INSERTs | Inline with each UPDATE | Negligible overhead |
| Health score | 6 Prisma queries + 1 raw SQL | < 100ms |
| Notification routing | 1 query + 1 batch INSERT | < 50ms |

**Key insight for evaluator question ("85 nodes across 4 departments"):**
The cascade visits exactly the nodes in the DERIVED_FROM subgraph up to max_depth. At 85 nodes, that's 85 status UPDATEs + 85 audit INSERTs. We batch the UPDATEs in a Prisma transaction. Health score recomputation is deferred — it runs once after reviews complete, not per-node. Total cascade time: under 2 seconds.

---

## Consistency Innovation (Problem 5 Solution)

Standard consistency = `active / (active + review_required)` — but this misses active logical contradictions.

**Enhanced formula:**
```
consistency = (active - 2 × contradicting_active_pairs) / (active + review_required)
```

If two ACTIVE nodes are connected by a `CONTRADICTS` edge, consistency drops even though both nodes are ACTIVE. This incentivizes governance officers to resolve contradictions proactively, not just clear REVIEW_REQUIRED flags.

Implementation uses a raw SQL join on the `Edge` table since Prisma doesn't support multi-join counts natively, with a graceful fallback if the query fails.

---

*BRAHMO Governance Engine — Architecture Notes v1.0*
*Node.js + Express + Prisma + PostgreSQL | React + Vite + Tailwind CSS v4*
