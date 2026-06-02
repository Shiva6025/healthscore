# DEVELOPER ASSESSMENT 3: Make Knowledge Stay Alive
## Cascade Invalidation + Health Score Recomputation + Pulse Alerts
### BRAHMO — Full-Stack Developer Assessment

**Time:** 5-8 hours | **Demo:** 20-25 minutes | **Deadline:** 72 hours
**Stack:** Supabase + Python (FastAPI) OR Node.js + React + Tailwind CSS
**Tools:** Use ANY AI tool — no paid subscriptions required (see Setup Guide)
**Deliverables:** Working demo + source code + architecture notes

---

## THE STORY THAT STARTED THIS (Why This Matters)

Dr. Meera, the General Medicine HOD at Supra Hospital, updates the Sepsis Protocol. Version 2 (2024) said "lactate measurement within 3 hours." Version 3 (2026) tightens it to "lactate within 1 hour" — a critical clinical change based on new SCCM guidelines.

That single change ripples outward. Six decisions DERIVED FROM the Sepsis Protocol are now potentially stale: the lactate monitoring schedule was built around a 3-hour window. The night shift sepsis screening criteria references v2 parameters. The pharmacy pre-authorization timing was based on the 3-hour empiric antibiotic window. Two of those decisions have their OWN derivatives — ICU admission criteria derived from the sepsis screening, and an ICU bed reservation protocol derived from the admission criteria.

Total: 1 protocol update → 6 direct children → 3 grandchildren = 9 nodes that need human review. If any of those 9 are used in an AI session before review, the doctor gets OUTDATED clinical guidance.

Meanwhile, the Gen Medicine department's Knowledge Health Score drops. Before the update: 89% (strong). After: 74% — freshness dropped because 6 nodes are now REVIEW_REQUIRED, and consistency dropped because v2 and v3 temporarily coexist.

Three doctors are affected. They need to know NOW — not when they happen to check the dashboard. The Pulse system sends targeted notifications: "PROTOCOL UPDATE: Sepsis Bundle v3 has superseded v2. 6 of your decisions may need review."

**Your job:** Build the cascade engine that walks DERIVED_FROM edges, flags affected nodes, recomputes health scores, and routes notifications to the right doctors — all while respecting append-only constraints and skipping LEGAL_HOLD nodes.

---

## WHAT YOU'RE BUILDING (2-minute read)

A Governance Engine with three interlocking systems: cascade invalidation that ripples status changes through typed edges, a 4-dimension knowledge health score that reflects graph quality in real time, and a pulse notification system that alerts the right people when their knowledge needs attention.

**The data flow:**
```
Dr. Meera supersedes Sepsis Protocol v2 → v3:
  → SUPERSEDE Pattern (from Assessment 6):
    INSERT new node (Sepsis v3)
    UPDATE old node status → 'SUPERSEDED', superseded_by → new_id
    INSERT audit_log entry with FULL content snapshots

  → Cascade Invalidation Engine (~100ms):
    ├── Walk DERIVED_FROM edges from superseded node (BFS)
    ├── Depth 1: 6 direct children found
    │   └── Each: status → REVIEW_REQUIRED + audit_log entry
    ├── Depth 2: 3 grandchildren found (from 2 of the 6 children)
    │   └── Each: status → REVIEW_REQUIRED + audit_log entry
    ├── Depth 3: max_depth reached → STOP (even if more exist)
    ├── SKIP: Node N-HELD is LEGAL_HOLD → logged as CASCADE_SKIP
    ├── SKIP: Node N-OLD is already SUPERSEDED → no change needed
    └── Visited set prevents re-processing multi-parent nodes

  → Health Score Recomputation (DEFERRED — not immediate):
    ├── OPTION A: Recompute after all reviews confirmed
    ├── OPTION B: Recompute after 24 hours (whichever comes first)
    └── WHY DEFERRED: Immediate recompute shows misleading low score
        before reviews complete

  → Pulse Notifications (~50ms):
    ├── Query: affected_nodes → department → users in department
    ├── Filter: notify HOD + DOCTOR roles (not VIEWER/ADMIN)
    ├── Alert: "Sepsis v3 superseded v2. 6 decisions need review."
    ├── Severity: ⛔ URGENT (CONSTRAINT superseded)
    └── Each notification links to the affected node for review

  → After Reviews Complete:
    ├── Each doctor reviews their affected node
    ├── Confirms: status → ACTIVE (reviewed, still valid)
    │   OR Supersedes: creates new version of their decision
    └── Health score recomputed → recovers from 74% to ~85%
```

**What we provide:** 20 seed nodes with DERIVED_FROM edges forming a cascade tree, 5 user profiles, status transition rules, health score formula — all in Setup Guide.

**What you figure out (25-30%):** Cascade depth bounding strategy, health score deferred vs immediate recomputation, notification routing logic, how to handle LEGAL_HOLD during cascade, state machine enforcement for status transitions.

---

## HOW TO THINK ABOUT THIS (Read Before You Code)

### Mental Model

Think of this system as THREE cooperating engines:

**Engine 1 — Cascade Invalidation (the ripple):**
When a parent node is superseded, its DERIVED_FROM children become "stale by association." They were built on assumptions from the old version. The cascade engine walks edges, flags affected nodes, and STOPS at a configurable depth. It's like recalling products when a component supplier reports a defect — you trace the supply chain but you don't recall everything in every warehouse.

**Engine 2 — Health Score (the vital signs):**
Four dimensions measure graph quality like a patient's vitals: Coverage (are hierarchy levels populated?), Freshness (are nodes within their decay window?), Balance (is the type distribution healthy?), Consistency (are there contradictions or stale flags?). The aggregate score gives leadership a single number to watch.

**Engine 3 — Pulse (the nervous system):**
Pulse converts governance events into actionable notifications. A cascade event becomes "3 decisions need your review." A declining health score becomes "Medicine department dropped below 75%." Pulse doesn't compute — it routes. It's the last mile of governance intelligence.

### Decision Priority

| Priority | Component | Why | Time Allocation |
|---|---|---|---|
| 1 | Cascade invalidation with bounded BFS | The CORE — stale knowledge propagation without this is a clinical safety issue | 30% |
| 2 | Status transition state machine | Controls what cascade CAN do — invalid transitions corrupt the graph | 20% |
| 3 | Knowledge health score (4 dimensions) | Makes governance VISIBLE — the dashboard that tells leadership what needs attention | 20% |
| 4 | Pulse notifications + UI | Routes governance events to the RIGHT people | 15% |
| 5 | Innovation | Your 25-30% | 15% |

**The single most important thing:** The cascade MUST be bounded. Without a max_depth, a deep graph produces unbounded recursion. Without a visited set, multi-parent nodes cause infinite loops. Without LEGAL_HOLD skip logic, frozen nodes get unfrozen (compliance violation). These three guards — depth bound, visited set, hold skip — are the safety mechanisms.

### What NOT to Overthink

- Don't build the SUPERSEDE pattern from scratch — it's provided in the seed data. Focus on what happens AFTER supersession (the cascade)
- Don't build the Rules Engine or Composition Agent — this assessment is about governance, not filtering or assembly
- Don't build real email notifications — in-app alerts are sufficient
- Don't build a full admin dashboard — a pulse panel showing alerts and health scores is sufficient
- Don't build real Clerk auth — user selection dropdown

---

## WHAT YOUR FINISHED PRODUCT LOOKS LIKE

**Main View — Governance Dashboard:**
```
┌──────────────────────────────────────────────────────────────────┐
│  BRAHMO Governance — Cascade + Health Score + Pulse               │
│                                                                  │
│  [User: ▼ Dr. Meera — HOD, Gen Medicine]                         │
│                                                                  │
├──────────────────────────────────────────────────────────────────┤
│                                                                  │
│  KNOWLEDGE HEALTH SCORE: Gen Medicine                            │
│  ┌──────────────────────────────────────────┐                    │
│  │ OVERALL: 74% ▼ (was 89%)                │                    │
│  │                                          │                    │
│  │ Coverage:    82% ████████░░ (unchanged)   │                    │
│  │ Freshness:   65% ██████░░░░ (▼ from 91%)  │                    │
│  │ Balance:     78% ███████░░░ (unchanged)   │                    │
│  │ Consistency: 57% █████░░░░░ (▼ from 92%)  │                    │
│  │                                          │                    │
│  │ ⚠️ 6 nodes in REVIEW_REQUIRED status      │                    │
│  │ ⚠️ Consistency dropped due to v2/v3       │                    │
│  │    coexistence                            │                    │
│  └──────────────────────────────────────────┘                    │
│                                                                  │
├───────────────────────┬──────────────────────────────────────────┤
│ PULSE ALERTS          │ CASCADE VISUALIZATION                    │
│                       │                                          │
│ ⛔ URGENT             │  ┌─ N-M02 Sepsis v3 (NEW) ───────┐     │
│ Sepsis v3 superseded  │  │ Status: ✅ ACTIVE               │     │
│ v2. 6 decisions need  │  │ Supersedes: N-M08              │     │
│ review.               │  └────────────────────────────────┘     │
│ [Review affected →]   │         │ SUPERSEDES                    │
│                       │  ┌─ N-M08 Sepsis v2 (OLD) ───────┐     │
│ ⚠️ WARNING            │  │ Status: 🔒 SUPERSEDED           │     │
│ Health score dropped  │  └────────────────────────────────┘     │
│ from 89% to 74%.      │         │ DERIVED_FROM (6 children)     │
│ Freshness and         │  ┌──────┼──────┬──────┬──────┐          │
│ consistency affected. │  │      │      │      │      │          │
│ [View details →]      │  DRV1  DRV2  DRV3  DRV4  DRV5  DRV6   │
│                       │  ⚠️    ⚠️    ⚠️    ⚠️    ⚠️    ⚠️      │
│ ℹ️ INFO               │        │            │                    │
│ Dr. Ananya reviewed   │     DRV4-A       DRV4-B (depth 2)      │
│ N-DRV-01. Status →    │     ⚠️           ⚠️                     │
│ ACTIVE.               │                                          │
│                       │  🔒 N-HELD: LEGAL_HOLD — SKIPPED        │
│ [Mark all as read]    │     (logged as CASCADE_SKIP)             │
└───────────────────────┴──────────────────────────────────────────┘
```

**Status Transition State Machine:**
```
┌──────────────────────────────────────────────────┐
│  STATUS TRANSITIONS (enforced in code + DB)       │
│                                                  │
│  ACTIVE ───→ SUPERSEDED   (permanent, terminal)  │
│    │ ──────→ REVIEW_REQUIRED (cascade trigger)   │
│    │ ──────→ EXPIRED      (decay window passed)  │
│    │ ──────→ LEGAL_HOLD   (ADMIN only, frozen)   │
│                                                  │
│  REVIEW_REQUIRED ──→ ACTIVE (after human review) │
│                  ──→ SUPERSEDED (replaced instead)│
│                                                  │
│  LEGAL_HOLD ──→ previous status (ADMIN release)  │
│                                                  │
│  SUPERSEDED ──→ ❌ NOTHING (terminal state)      │
│  EXPIRED ──→ ACTIVE (if re-validated)            │
│                                                  │
│  Invalid: SUPERSEDED → ACTIVE ❌ (auto-reject)   │
│  Invalid: LEGAL_HOLD → anything (non-ADMIN) ❌   │
└──────────────────────────────────────────────────┘
```

---

## DEMO SCENARIOS (Run all 4)

### Scenario 1: "The Cascade" (Protocol Update Ripples)
**Action:** Dr. Meera supersedes Sepsis v2 → v3. Trigger the cascade.
**What to show:** New node created (v3). Old node marked SUPERSEDED. Cascade engine walks DERIVED_FROM edges — 6 depth-1 children, 2 depth-2 grandchildren. All 8 set to REVIEW_REQUIRED. Show the cascade visualization: tree structure with status badges changing from ACTIVE to REVIEW_REQUIRED in real time. Show: depth-3 nodes (if any) are NOT cascaded — max_depth = 3 reached.

**What we're evaluating:** Does cascade follow DERIVED_FROM edges only (not SUPPORTS or REQUIRES)? Does it stop at max_depth? Does it use a visited set (no re-processing)? Does it create audit_log entries for each status change?

### Scenario 2: "Legal Hold Survives Cascade" (Compliance Protection)
**Action:** Admin places legal hold on node N-HELD (which is derived from a node in the cascade path). Then trigger the cascade.
**What to show:** Cascade reaches N-HELD → SKIPS it → creates a CASCADE_SKIP audit_log entry explaining why. N-HELD stays in LEGAL_HOLD status. All other affected nodes get REVIEW_REQUIRED. Show: the skip is LOGGED (not silent) — the audit entry says "Node N-HELD skipped during cascade: LEGAL_HOLD status prevents status change."

**Critical test:** If the cascade changes N-HELD's status to REVIEW_REQUIRED → compliance violation. If the cascade skips without logging → audit gap.

### Scenario 3: "Health Score Before and After" (4-Dimension Scoring)
**Action:** Show the health score before cascade, then after.
**What to show:** Before cascade: coverage 82%, freshness 91%, balance 78%, consistency 92%, overall 86%. After cascade: coverage 82% (unchanged — no nodes removed), freshness 65% (6 nodes now stale), balance 78% (unchanged — type distribution same), consistency 57% (6 REVIEW_REQUIRED nodes). Overall drops from 86% to 74%.

**CRITICAL: When does recomputation happen?** Show the deferred approach: immediately after cascade, display a "pending recomputation" indicator. Recompute AFTER the first review is confirmed (or after 24 hours). Explain: immediate recomputation shows a misleading low score before reviews complete — it scares leadership unnecessarily.

### Scenario 4: "Pulse Notifications Route to Right People" (Targeted Alerts)
**Action:** After cascade, show which doctors receive notifications.
**What to show:** The cascade affected Gen Medicine nodes. Notifications sent to: Dr. Meera (HOD Medicine), Dr. Ananya (Medicine junior). NOT sent to: Dr. Vikram (Ortho), Nurse Priya (Ortho), Admin Suresh (hospital admin). Show: the routing query joins affected_nodes → department → users WHERE department matches AND role IN ('HOD', 'DOCTOR', 'EDITOR'). Show: alert severity (⛔ URGENT for CONSTRAINT supersession, ⚠️ WARNING for health score drop, ℹ️ INFO for review completed).

---

## SURPRISE TEST (CRITICAL — READ THIS)

After your 4 demos, we trigger a **NEW cascade from a different department:**

**Example:** "Dr. Vikram supersedes the DVT Prophylaxis Protocol in Ortho. It has 3 DERIVED_FROM children. One of those children is shared with Gen Medicine (multi-parent node). What happens?"

**What we're testing:**
- Cascade works for Ortho (not hardcoded to Medicine)
- The multi-parent node (shared between Ortho and Medicine) is visited ONCE (visited set)
- Notifications route to Ortho doctors (not Medicine doctors — unless the multi-parent node belongs to Medicine too)
- Health score recomputes for Ortho department, not Medicine
- Your system handles a new department cascade with zero code changes

**HOW WE DETECT HARDCODING:**
- If cascade only works for Sepsis nodes → hardcoded to specific node IDs
- If notifications always go to Medicine doctors → hardcoded routing
- If health score always shows the same numbers → not computing from live data
- If the multi-parent node is processed twice → no visited set

**The Architecture Question:**
"A hospital chain has 15 departments with 200 protocols. A compliance change affects a top-level CONSTRAINT that cascades through 4 depth levels touching 85 nodes. What's the performance impact?"

**Right answer:** "The cascade is bounded BFS — it visits exactly the nodes in the DERIVED_FROM subgraph up to max_depth. At 85 nodes, that's 85 status UPDATEs (column-level GRANT) and 85 audit_log INSERTs. Batch the UPDATEs in a single transaction. The cascade completes in under 2 seconds. Health score recomputation is deferred — it runs once, not per-node."

---

## WHAT 10/10 LOOKS LIKE

*"The cascade visualization was immediately clear — I could see the ripple from Sepsis v3 flowing down through 6 children and 3 grandchildren, stopping at depth 3. When it hit the LEGAL_HOLD node and skipped with a logged explanation, I knew the developer understood compliance. The health score dropping from 86% to 74% with specific dimension breakdowns (freshness and consistency, not coverage or balance) showed real understanding of what a protocol update means for graph quality. And the deferred recomputation was the insight — computing immediately shows a scary number that recovers in 24 hours as reviews complete. The pulse alerts went to exactly the right doctors — Medicine, not Ortho — because the routing read from the graph, not from hardcoded lists."*

---

## OPEN-ENDED THINKING GUIDE (Your 25-30%)

### Problem 1: "Cascade depth — why 3, not 5 or unlimited?"
The cascade walks DERIVED_FROM edges with max_depth = 3. But why 3? At depth 4, the derived knowledge is so far from the source that auto-flagging may be too aggressive — a depth-4 node might be only tangentially related. At depth 1, you miss important derivatives. Show your reasoning for the depth choice. Can admins configure it per organization?

### Problem 2: "What if cascade creates cascade?"
Dr. Meera's cascade sets 6 nodes to REVIEW_REQUIRED. Dr. Ananya reviews one and SUPERSEDES it (creates a new version). Does THAT supersession trigger its OWN cascade? If yes — unbounded recursion risk. If no — children of Dr. Ananya's node don't get flagged. Show your approach: recommend cascading only on CONSTRAINT supersession, not on DECISION review.

### Problem 3: "Health score deferred — but how long?"
You defer health score recomputation. But what if reviews take a week? The health score stays at 74% for a week — leadership thinks the department is struggling. Options: recompute immediately but show a "pending reviews" indicator. Recompute on schedule (every 6 hours). Recompute when any review completes (partial recovery visible). What's your approach?

### Problem 4: "Notification fatigue — 85 nodes cascaded"
A top-level CONSTRAINT affects 85 nodes across 4 departments. If each affected doctor gets a notification per node, that's hundreds of notifications. How do you aggregate? One notification per doctor: "15 of your nodes need review after Infection Control protocol update"? Or one per department: "Ortho: 12 nodes, Medicine: 8 nodes"? Show your aggregation strategy.

### Problem 5: "Health score consistency dimension — detecting contradictions"
Consistency is defined as "percentage of nodes NOT in REVIEW_REQUIRED status." But true consistency should also detect CONTRADICTS edges — if two CONSTRAINT nodes contradict each other, consistency should drop even if both are ACTIVE. Do you check for CONTRADICTS edges? How does this affect the score formula?

---

## EVALUATION CRITERIA

| Criteria | Weight | 10/10 looks like |
|----------|:------:|-----------------|
| **Cascade invalidation** | 30% | BFS walks DERIVED_FROM edges. Bounded at max_depth. Visited set prevents re-processing. LEGAL_HOLD skipped with logging. SUPERSEDED nodes skipped. Each status change has audit_log entry. |
| **Status transition enforcement** | 20% | State machine enforced: SUPERSEDED is terminal, LEGAL_HOLD is admin-only, invalid transitions rejected with clear errors. Cascade-triggered REVIEW_REQUIRED is valid. |
| **Health score (4 dimensions)** | 25% | Coverage, freshness, balance, consistency computed from live data. Scores change when graph state changes. Deferred recomputation explained. No LLM used — pure SQL aggregation. |
| **Pulse notifications** | 15% | Alerts route to correct department. Severity icons match event type. Alert links to affected node. Not sent to unrelated departments. |
| **Innovation** | 10% | Solves a real problem from thinking guide. Shows understanding of cascade depth, deferred scoring, notification aggregation, or contradiction detection. |

---

## COMMON PITFALLS

- ❌ Cascade with no depth bound → unbounded recursion on deep graphs
- ❌ No visited set → multi-parent node processed twice, or infinite loop
- ❌ Changing LEGAL_HOLD node status during cascade → compliance violation
- ❌ Not logging LEGAL_HOLD skip → audit gap (you skipped it, but why?)
- ❌ Computing health score immediately after cascade → misleading numbers before reviews
- ❌ Hard-deleting the old node during supersession → violates append-only
- ❌ Notifying ALL doctors instead of only affected department → notification noise
- ❌ SUPERSEDED node participating in cascade → already replaced, should be skipped
- ❌ Allowing SUPERSEDED → ACTIVE transition → terminal state violated
- ❌ Using LLM to compute health scores → must be deterministic SQL aggregation
- ❌ Cascade only works for pre-seeded nodes → surprise test reveals hardcoding

---

## PRE-DEMO CHECKLIST

```
□ 20 knowledge nodes loaded with DERIVED_FROM edges forming a cascade tree
□ 5 user profiles loaded (Dr. Meera, Dr. Ananya, Dr. Vikram, Nurse Priya, Admin Suresh)
□ Sepsis v2 ready to supersede → triggers cascade of 6+3 = 9 nodes
□ LEGAL_HOLD node present in cascade path
□ Cascade walks DERIVED_FROM edges only (not SUPPORTS, REQUIRES)
□ Max_depth = 3 enforced (depth-4 nodes not cascaded)
□ Visited set prevents re-processing
□ LEGAL_HOLD node skipped with CASCADE_SKIP audit entry
□ SUPERSEDED nodes skipped (no status change needed)
□ Each cascaded node has audit_log entry (STATUS_CHANGE, old=ACTIVE, new=REVIEW_REQUIRED)
□ Status transitions enforced: SUPERSEDED is terminal, LEGAL_HOLD is admin-only
□ Health score computes 4 dimensions from live data
□ Health score changes after cascade (freshness and consistency drop)
□ Health score recomputation is deferred (not immediate)
□ Pulse alerts route to Medicine doctors (not Ortho)
□ Alert severity: ⛔ URGENT for cascade, ⚠️ WARNING for health drop
□ Cascade visualization shows tree with status badges
□ A different department cascade works (surprise test ready)
□ docs/architecture.md explains cascade bounding + health score deferred logic
□ Clean git, README present
```

---

## FAQ

**Q: Do I need to build the full SUPERSEDE pattern (from Assessment 6)?**
A: A simplified version is sufficient. The seed data includes a pre-built supersession. Your focus is on what happens AFTER: the cascade, health score, and notifications. If you re-use the SUPERSEDE logic from Assessment 6, that's bonus points.

**Q: Do I need to build the append-only REVOKE architecture?**
A: No — that's Assessment 6. For cascade, use standard INSERT for audit entries and column-level UPDATE for status changes. If you add REVOKE on top, that's innovation.

**Q: How do I compute health scores without an LLM?**
A: Pure SQL aggregation. Coverage = `SELECT COUNT(DISTINCT hierarchy_level_id) FROM nodes WHERE status='ACTIVE'` / total configured levels. Freshness = `SELECT COUNT(*) FROM nodes WHERE status NOT IN ('EXPIRED','REVIEW_REQUIRED')` / total active. See Setup Guide for complete formulas.

**Q: Should I use DERIVED_FROM edges only, or all edge types?**
A: Cascade follows DERIVED_FROM edges ONLY. A node that SUPPORTS another isn't "derived" from it — updating a supporting node doesn't invalidate what it supports. SUPERSEDES edges are handled by the SUPERSEDE pattern itself, not cascade.

**Q: What if no edges exist — does cascade do nothing?**
A: Yes. If the superseded node has zero DERIVED_FROM children, cascade produces zero status changes. The audit entry records "cascade triggered, 0 nodes affected." Health score doesn't change.

---

## DAY-OF-DEMO

- **Format:** Video call. Screen share. App running before call starts.
- **Duration:** 20-25 minutes. Punctual.
- **Have ready:** Cascade tree pre-loaded. Sepsis v2 ready to supersede. LEGAL_HOLD node in place. Health score visible before cascade.
- **The money moment:** Triggering the cascade and watching 9 status badges change from green (ACTIVE) to yellow (REVIEW_REQUIRED) in the tree visualization — except the one LEGAL_HOLD node that stays locked. Then the health score dropping from 86% to 74% with specific dimension breakdowns. If the evaluator thinks "this is how enterprise knowledge stays alive," you've succeeded.
- **Surprise test:** We trigger a cascade in a different department. Your system must handle it with zero code changes.
- **Questions we'll ask:** "Why is max_depth 3, not unlimited?" "What if a review triggers another cascade?" "When does health score recompute?" "Show me the LEGAL_HOLD skip in the audit log."

---

## DEMO STRUCTURE (20-25 minutes)

1. **[2 min]** Architecture: SUPERSEDE → Cascade (BFS on DERIVED_FROM) → Health Score (4 dimensions) → Pulse (notifications). Show the data flow.
2. **[5 min]** Scenario 1: Cascade. Supersede Sepsis v2 → v3. Watch 9 nodes cascade. Show depth bounding. Show audit entries.
3. **[4 min]** Scenario 2: Legal hold. Show N-HELD skipped. Show CASCADE_SKIP audit entry. Show LEGAL_HOLD status preserved.
4. **[4 min]** Scenario 3: Health score. Before: 86%. After: 74%. Show 4 dimensions individually. Explain deferred recomputation.
5. **[3 min]** Scenario 4: Pulse. Show alerts for Medicine doctors. No alerts for Ortho. Show severity icons and review links.
6. **[2 min]** Your innovation — which problem from the thinking guide did you solve?
7. **[5 min]** Surprise cascade in different department + our questions

---

*Version: 1.0 | BRAHMO Core — Knowledge Infrastructure*
*Seed data, cascade tree, health score formulas, and setup instructions are in the separate Setup Guide document.*
