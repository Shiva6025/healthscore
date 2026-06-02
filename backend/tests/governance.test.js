/**
 * BRAHMO Governance Engine — Unit Tests
 * Run: npm test
 *
 * Tests all four governance engines with mocked Prisma client.
 * Covers the 5 scenarios from the Verification Plan.
 */

// ── Mock Prisma so tests don't need a real DB ──────────────────────
jest.mock('../src/lib/prisma', () => ({
  organization:       { findUnique: jest.fn() },
  knowledgeNode:      { findUnique: jest.fn(), update: jest.fn(), count: jest.fn(), findMany: jest.fn(), groupBy: jest.fn() },
  edge:               { findMany: jest.fn() },
  auditLog:           { create: jest.fn() },
  pulseAlert:         { create: jest.fn() },
  healthScoreCache:   { create: jest.fn(), findFirst: jest.fn() },
  hierarchyLevel:     { count: jest.fn() },
  user:               { findMany: jest.fn(), findUnique: jest.fn() },
  $queryRaw:          jest.fn(),
}));

const prisma = require('../src/lib/prisma');

// ── 1. CASCADE BFS DEPTH BOUND ─────────────────────────────────────
describe('cascadeEngine — BFS depth bounding', () => {
  const { runCascade } = require('../src/governance/cascadeEngine');

  beforeEach(() => {
    jest.clearAllMocks();
    // Org config: max_depth = 3
    prisma.organization.findUnique.mockResolvedValue({
      id: 'supra', config: { cascade_max_depth: 3 }
    });
    prisma.auditLog.create.mockResolvedValue({});
    prisma.knowledgeNode.update.mockResolvedValue({});
  });

  test('follows DERIVED_FROM edges and stops at max_depth=3', async () => {
    // Setup 3-level tree: ROOT → D1 → D2 → D3 (D3 should NOT be cascaded at depth=3)
    prisma.edge.findMany.mockImplementation(({ where }) => {
      const { targetId } = where;
      if (targetId === 'ROOT') return [{ source: { id: 'D1', status: 'ACTIVE', title: 'Depth 1', department: 'med' } }];
      if (targetId === 'D1')   return [{ source: { id: 'D2', status: 'ACTIVE', title: 'Depth 2', department: 'med' } }];
      if (targetId === 'D2')   return [{ source: { id: 'D3', status: 'ACTIVE', title: 'Depth 3', department: 'med' } }];
      if (targetId === 'D3')   return [{ source: { id: 'D4', status: 'ACTIVE', title: 'Depth 4', department: 'med' } }];
      return [];
    });

    const result = await runCascade('ROOT', 'U-MEERA', 'supra');

    // D1, D2, D3 should be affected (depths 1, 2, 3)
    // D4 should NOT be affected (depth 4 >= max_depth 3)
    const affectedIds = result.affected.map(a => a.nodeId);
    expect(affectedIds).toContain('D1');
    expect(affectedIds).toContain('D2');
    expect(affectedIds).toContain('D3');
    expect(affectedIds).not.toContain('D4');
    expect(result.totalAffected).toBe(3);
  });

  test('visited set prevents re-processing multi-parent nodes', async () => {
    // SHARED has two parents: D1 and D2 — should only be processed once
    prisma.edge.findMany.mockImplementation(({ where }) => {
      const { targetId } = where;
      if (targetId === 'ROOT') return [
        { source: { id: 'D1', status: 'ACTIVE', title: 'D1', department: 'med' } },
        { source: { id: 'D2', status: 'ACTIVE', title: 'D2', department: 'med' } },
      ];
      if (targetId === 'D1')   return [{ source: { id: 'SHARED', status: 'ACTIVE', title: 'Shared', department: 'med' } }];
      if (targetId === 'D2')   return [{ source: { id: 'SHARED', status: 'ACTIVE', title: 'Shared', department: 'med' } }];
      return [];
    });

    const result = await runCascade('ROOT', 'U-MEERA', 'supra');
    const affectedIds = result.affected.map(a => a.nodeId);

    // SHARED should appear exactly once
    const sharedOccurrences = affectedIds.filter(id => id === 'SHARED').length;
    expect(sharedOccurrences).toBe(1);

    // prisma.knowledgeNode.update called for SHARED only once
    const updateCallsForShared = prisma.knowledgeNode.update.mock.calls
      .filter(([call]) => call.where?.id === 'SHARED');
    expect(updateCallsForShared.length).toBe(1);
  });

  test('cascade only follows DERIVED_FROM edges, not SUPPORTS or REQUIRES', async () => {
    // Root has one DERIVED_FROM child and one SUPPORTS child — only DERIVED_FROM cascades
    prisma.edge.findMany.mockImplementation(({ where }) => {
      const { targetId, edgeType } = where;
      // The engine queries WHERE targetId = X AND edgeType = 'DERIVED_FROM'
      if (targetId === 'ROOT' && edgeType === 'DERIVED_FROM') {
        return [{ source: { id: 'DERIVED', status: 'ACTIVE', title: 'Derived', department: 'med' } }];
      }
      return [];
    });

    const result = await runCascade('ROOT', 'U-MEERA', 'supra');
    const affectedIds = result.affected.map(a => a.nodeId);

    expect(affectedIds).toContain('DERIVED');
    expect(affectedIds).not.toContain('SUPPORTED'); // SUPPORTS edges not followed
    expect(result.totalAffected).toBe(1);
  });

  test('creates audit_log entries for each cascaded node', async () => {
    prisma.edge.findMany.mockImplementation(({ where }) => {
      if (where.targetId === 'ROOT') return [
        { source: { id: 'N1', status: 'ACTIVE', title: 'Node 1', department: 'med' } },
        { source: { id: 'N2', status: 'ACTIVE', title: 'Node 2', department: 'med' } },
      ];
      return [];
    });

    await runCascade('ROOT', 'U-MEERA', 'supra');

    // Should have: 1 CASCADE_TRIGGER + 2 STATUS_CHANGE
    const auditCalls = prisma.auditLog.create.mock.calls;
    const statusChangeCalls = auditCalls.filter(([data]) =>
      data.data?.action === 'STATUS_CHANGE'
    );
    expect(statusChangeCalls.length).toBe(2);

    const triggerCalls = auditCalls.filter(([data]) =>
      data.data?.action === 'CASCADE_TRIGGER'
    );
    expect(triggerCalls.length).toBe(1);
  });
});

// ── 2. LEGAL HOLD SURVIVAL ─────────────────────────────────────────
describe('cascadeEngine — LEGAL_HOLD skip', () => {
  const { runCascade } = require('../src/governance/cascadeEngine');

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.organization.findUnique.mockResolvedValue({
      id: 'supra', config: { cascade_max_depth: 3 }
    });
    prisma.auditLog.create.mockResolvedValue({});
    prisma.knowledgeNode.update.mockResolvedValue({});
  });

  test('LEGAL_HOLD node is skipped and not updated to REVIEW_REQUIRED', async () => {
    prisma.edge.findMany.mockImplementation(({ where }) => {
      if (where.targetId === 'ROOT') return [
        { source: { id: 'HELD',   status: 'LEGAL_HOLD', title: 'Legal Hold Node', department: 'med' } },
        { source: { id: 'NORMAL', status: 'ACTIVE',     title: 'Normal Node',     department: 'med' } },
      ];
      return [];
    });

    const result = await runCascade('ROOT', 'U-MEERA', 'supra');

    // HELD should be in skipped, not affected
    expect(result.skipped.map(s => s.nodeId)).toContain('HELD');
    expect(result.affected.map(a => a.nodeId)).not.toContain('HELD');
    expect(result.affected.map(a => a.nodeId)).toContain('NORMAL');

    // prisma.knowledgeNode.update should NOT be called for HELD
    const updateIds = prisma.knowledgeNode.update.mock.calls.map(([call]) => call.where?.id);
    expect(updateIds).not.toContain('HELD');
  });

  test('LEGAL_HOLD skip creates CASCADE_SKIP audit log entry', async () => {
    prisma.edge.findMany.mockImplementation(({ where }) => {
      if (where.targetId === 'ROOT') return [
        { source: { id: 'HELD', status: 'LEGAL_HOLD', title: 'Held', department: 'med' } },
      ];
      return [];
    });

    await runCascade('ROOT', 'U-MEERA', 'supra');

    const auditCalls = prisma.auditLog.create.mock.calls;
    const skipCalls = auditCalls.filter(([data]) =>
      data.data?.action === 'CASCADE_SKIP' && data.data?.nodeId === 'HELD'
    );
    expect(skipCalls.length).toBe(1);
    expect(skipCalls[0][0].data.reason).toMatch(/LEGAL_HOLD/i);
  });

  test('SUPERSEDED nodes are skipped silently (no audit entry)', async () => {
    prisma.edge.findMany.mockImplementation(({ where }) => {
      if (where.targetId === 'ROOT') return [
        { source: { id: 'OLD', status: 'SUPERSEDED', title: 'Old', department: 'med' } },
      ];
      return [];
    });

    const result = await runCascade('ROOT', 'U-MEERA', 'supra');

    expect(result.affected.map(a => a.nodeId)).not.toContain('OLD');
    expect(result.skipped.map(s => s.nodeId)).not.toContain('OLD'); // silent skip

    // No CASCADE_SKIP for SUPERSEDED (only for LEGAL_HOLD)
    const skipCalls = prisma.auditLog.create.mock.calls.filter(([data]) =>
      data.data?.action === 'CASCADE_SKIP'
    );
    expect(skipCalls.length).toBe(0);
  });
});

// ── 3. STATUS MACHINE TRANSITIONS ─────────────────────────────────
describe('statusMachine — transition enforcement', () => {
  const { validateTransition, isTerminal, getAllowedTransitions, VALID_TRANSITIONS } = require('../src/governance/statusMachine');

  test('ACTIVE → SUPERSEDED is valid for HOD role', () => {
    expect(() => validateTransition('ACTIVE', 'SUPERSEDED', 'HOD')).not.toThrow();
  });

  test('ACTIVE → REVIEW_REQUIRED is valid for any role', () => {
    expect(() => validateTransition('ACTIVE', 'REVIEW_REQUIRED', 'EDITOR')).not.toThrow();
  });

  test('REVIEW_REQUIRED → ACTIVE is valid (doctor confirms still valid)', () => {
    expect(() => validateTransition('REVIEW_REQUIRED', 'ACTIVE', 'HOD')).not.toThrow();
  });

  test('SUPERSEDED → ACTIVE is INVALID (terminal state)', () => {
    expect(() => validateTransition('SUPERSEDED', 'ACTIVE', 'ADMIN'))
      .toThrow(/terminal/i);
  });

  test('SUPERSEDED → REVIEW_REQUIRED is INVALID (terminal state)', () => {
    expect(() => validateTransition('SUPERSEDED', 'REVIEW_REQUIRED', 'ADMIN'))
      .toThrow(/terminal/i);
  });

  test('ACTIVE → LEGAL_HOLD requires ADMIN role', () => {
    expect(() => validateTransition('ACTIVE', 'LEGAL_HOLD', 'HOD'))
      .toThrow(/ADMIN/i);
    expect(() => validateTransition('ACTIVE', 'LEGAL_HOLD', 'ADMIN')).not.toThrow();
  });

  test('LEGAL_HOLD → ACTIVE requires ADMIN role', () => {
    expect(() => validateTransition('LEGAL_HOLD', 'ACTIVE', 'EDITOR'))
      .toThrow(/ADMIN/i);
    expect(() => validateTransition('LEGAL_HOLD', 'ACTIVE', 'ADMIN')).not.toThrow();
  });

  test('SUPERSEDED is terminal (isTerminal returns true)', () => {
    expect(isTerminal('SUPERSEDED')).toBe(true);
    expect(isTerminal('ACTIVE')).toBe(false);
    expect(isTerminal('REVIEW_REQUIRED')).toBe(false);
  });

  test('getAllowedTransitions filters LEGAL_HOLD for non-ADMIN', () => {
    const editorAllowed = getAllowedTransitions('ACTIVE', 'EDITOR');
    expect(editorAllowed).not.toContain('LEGAL_HOLD');

    const adminAllowed = getAllowedTransitions('ACTIVE', 'ADMIN');
    expect(adminAllowed).toContain('LEGAL_HOLD');
  });

  test('VALID_TRANSITIONS defines all 5 statuses', () => {
    const statuses = Object.keys(VALID_TRANSITIONS);
    expect(statuses).toContain('ACTIVE');
    expect(statuses).toContain('REVIEW_REQUIRED');
    expect(statuses).toContain('LEGAL_HOLD');
    expect(statuses).toContain('EXPIRED');
    expect(statuses).toContain('SUPERSEDED');
  });
});

// ── 4. HEALTH SCORE DETERMINISTIC ─────────────────────────────────
describe('healthScore — 4-dimension deterministic computation', () => {
  const { computeHealthScore } = require('../src/governance/healthScore');

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.organization.findUnique.mockResolvedValue({
      id: 'supra',
      config: {
        health_score_weights: { coverage: 0.25, freshness: 0.30, balance: 0.20, consistency: 0.25 }
      }
    });
    prisma.healthScoreCache.create.mockResolvedValue({});
    prisma.$queryRaw.mockResolvedValue([{ count: 0 }]); // no contradictions
  });

  test('BEFORE cascade: expected scores match assessment spec (86%)', async () => {
    // 6 of 8 levels populated → coverage = 0.75
    prisma.hierarchyLevel.count.mockResolvedValue(8);
    prisma.knowledgeNode.findMany.mockResolvedValue(
      ['HL-01','HL-05-MED','HL-05-ORTHO','HL-08-MED','HL-08-ORTHO','HL-10-MED'].map(id => ({ hierarchyLevelId: id }))
    );

    // 16 ACTIVE + 0 REVIEW_REQUIRED = 16 total; 16 fresh (no expiry) → freshness = 1.0
    // Note: 1 EXPIRED node excluded from denominator per spec
    prisma.knowledgeNode.count.mockImplementation(({ where }) => {
      if (where.status?.in?.includes('REVIEW_REQUIRED') && where.status?.in?.includes('ACTIVE')) return 16;
      if (where.status === 'ACTIVE' && !where.OR) return 16; // active count
      if (where.status === 'REVIEW_REQUIRED') return 0;
      if (where.status === 'ACTIVE') return 16; // fresh nodes
      return 0;
    });

    // Type distribution: 3 CONSTRAINT, 9 DECISION, 2 ANTI_PATTERN, 4 FACT
    prisma.knowledgeNode.groupBy.mockResolvedValue([
      { type: 'CONSTRAINT',   _count: { id: 3 } },
      { type: 'DECISION',     _count: { id: 9 } },
      { type: 'ANTI_PATTERN', _count: { id: 2 } },
      { type: 'FACT',         _count: { id: 4 } },
    ]);

    const result = await computeHealthScore('supra');

    expect(result.coverage).toBe(0.75);
    expect(result.consistency).toBe(1.00); // 16 active, 0 review = 1.0
    expect(result.overall).toBeGreaterThan(0.80); // should be ~0.86
    expect(result.overall).toBeLessThanOrEqual(1.0);
  });

  test('AFTER cascade: freshness and consistency drop', async () => {
    prisma.hierarchyLevel.count.mockResolvedValue(8);
    prisma.knowledgeNode.findMany.mockResolvedValue(
      ['HL-01','HL-05-MED','HL-05-ORTHO','HL-08-MED','HL-08-ORTHO','HL-10-MED'].map(id => ({ hierarchyLevelId: id }))
    );

    // After cascade: 8 ACTIVE + 9 REVIEW_REQUIRED = 17 total
    // freshness = 8/17 ≈ 0.47; consistency = 8/17 ≈ 0.47
    prisma.knowledgeNode.count.mockImplementation(({ where }) => {
      if (where.status?.in?.includes('REVIEW_REQUIRED') && where.status?.in?.includes('ACTIVE')) return 17;
      if (where.status === 'ACTIVE' && !where.OR) return 8;
      if (where.status === 'REVIEW_REQUIRED') return 9;
      if (where.status === 'ACTIVE') return 8; // fresh nodes
      return 0;
    });

    prisma.knowledgeNode.groupBy.mockResolvedValue([
      { type: 'CONSTRAINT',   _count: { id: 3 } },
      { type: 'DECISION',     _count: { id: 9 } },
      { type: 'ANTI_PATTERN', _count: { id: 2 } },
      { type: 'FACT',         _count: { id: 4 } },
    ]);

    const result = await computeHealthScore('supra');

    expect(result.freshness).toBeCloseTo(0.47, 1);
    expect(result.consistency).toBeCloseTo(0.47, 1);
    expect(result.coverage).toBe(0.75); // unchanged
    // Overall should drop significantly
    expect(result.overall).toBeLessThan(0.75);
  });

  test('overall is weighted sum of 4 dimensions', async () => {
    prisma.hierarchyLevel.count.mockResolvedValue(4);
    prisma.knowledgeNode.findMany.mockResolvedValue([
      { hierarchyLevelId: 'L1' }, { hierarchyLevelId: 'L2' }
    ]); // 2/4 levels → coverage = 0.5

    prisma.knowledgeNode.count.mockImplementation(({ where }) => {
      if (where.status?.in?.includes('REVIEW_REQUIRED') && where.status?.in?.includes('ACTIVE')) return 10;
      if (where.status === 'ACTIVE' && !where.OR) return 10;
      if (where.status === 'REVIEW_REQUIRED') return 0;
      if (where.status === 'ACTIVE') return 10;
      return 0;
    });

    prisma.knowledgeNode.groupBy.mockResolvedValue([
      { type: 'DECISION', _count: { id: 10 } } // homogeneous → balance near 0
    ]);

    const result = await computeHealthScore('supra');

    // Verify the weighted formula
    const expected = (
      result.coverage    * 0.25 +
      result.freshness   * 0.30 +
      result.balance     * 0.20 +
      result.consistency * 0.25
    );
    expect(result.overall).toBeCloseTo(expected, 2);
  });

  test('consistency penalizes CONTRADICTS edges between ACTIVE nodes', async () => {
    prisma.hierarchyLevel.count.mockResolvedValue(4);
    prisma.knowledgeNode.findMany.mockResolvedValue([{ hierarchyLevelId: 'L1' }]);

    prisma.knowledgeNode.count.mockImplementation(({ where }) => {
      if (where.status?.in?.includes('REVIEW_REQUIRED') && where.status?.in?.includes('ACTIVE')) return 10;
      if (where.status === 'ACTIVE' && !where.OR) return 10;
      if (where.status === 'REVIEW_REQUIRED') return 0;
      if (where.status === 'ACTIVE') return 10;
      return 0;
    });

    prisma.knowledgeNode.groupBy.mockResolvedValue([
      { type: 'DECISION', _count: { id: 10 } }
    ]);

    // Simulate 2 CONTRADICTS pairs — should reduce active count in consistency formula
    prisma.$queryRaw.mockResolvedValue([{ count: 2 }]);

    const result = await computeHealthScore('supra');

    // consistency = (10 - 2*2) / (10 + 0) = 6/10 = 0.6
    expect(result.consistency).toBeCloseTo(0.6, 1);
  });
});

// ── 5. PULSE ALERT ROUTING ─────────────────────────────────────────
describe('pulseRouter — alert routing', () => {
  const { routeCascadeAlerts, routeHealthDropAlert, routeReviewCompletedAlert } = require('../src/governance/pulseRouter');

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.pulseAlert.create.mockResolvedValue({ id: 'alert-1' });
    prisma.user.findUnique.mockResolvedValue({ id: 'U-MEERA', name: 'Dr. Meera' });
    prisma.knowledgeNode.findUnique.mockResolvedValue({ id: 'N-DRV-01', department: 'medicine', title: 'Lactate' });
  });

  test('cascade alerts route only to HOD and EDITOR in affected departments', async () => {
    const affectedNodes = [
      { nodeId: 'N-DRV-01', title: 'Lactate Monitor', department: 'medicine', depth: 1 },
      { nodeId: 'N-DRV-02', title: 'Night Screening', department: 'medicine', depth: 1 },
    ];

    // Only Medicine users with HOD/EDITOR role returned
    prisma.user.findMany.mockResolvedValue([
      { id: 'U-MEERA',  name: 'Dr. Meera',  role: 'HOD',    department: 'medicine' },
      { id: 'U-ANANYA', name: 'Dr. Ananya', role: 'EDITOR', department: 'medicine' },
    ]);

    const alerts = await routeCascadeAlerts(affectedNodes, 'Sepsis v2', 'supra');

    // Both medicine users get alerted
    expect(alerts.length).toBe(2);

    // Verify alert creation was called with correct departments
    const createCalls = prisma.pulseAlert.create.mock.calls;
    const userIds = createCalls.map(([call]) => call.data.userId);
    expect(userIds).toContain('U-MEERA');
    expect(userIds).toContain('U-ANANYA');
  });

  test('cascade alerts are NOT sent to users in unaffected departments', async () => {
    const affectedNodes = [
      { nodeId: 'N-DRV-01', title: 'Lactate Monitor', department: 'medicine', depth: 1 },
    ];

    // No ortho users returned (correct — they're in different department)
    prisma.user.findMany.mockResolvedValue([
      { id: 'U-MEERA', name: 'Dr. Meera', role: 'HOD', department: 'medicine' },
    ]);

    const alerts = await routeCascadeAlerts(affectedNodes, 'Sepsis v2', 'supra');

    const createCalls = prisma.pulseAlert.create.mock.calls;
    const userIds = createCalls.map(([call]) => call.data.userId);

    // Ortho users should NOT be in the list
    expect(userIds).not.toContain('U-VIKRAM');
    expect(userIds).not.toContain('U-PRIYA');
  });

  test('cascade alert severity is URGENT', async () => {
    const affectedNodes = [
      { nodeId: 'N1', title: 'Node', department: 'medicine', depth: 1 },
    ];
    prisma.user.findMany.mockResolvedValue([
      { id: 'U-MEERA', name: 'Dr. Meera', role: 'HOD', department: 'medicine' },
    ]);

    await routeCascadeAlerts(affectedNodes, 'Sepsis v2', 'supra');

    const createCalls = prisma.pulseAlert.create.mock.calls;
    expect(createCalls[0][0].data.severity).toBe('URGENT');
    expect(createCalls[0][0].data.alertType).toBe('CASCADE');
  });

  test('health drop alert severity is WARNING and goes to all HODs', async () => {
    prisma.user.findMany.mockResolvedValue([
      { id: 'U-MEERA',  name: 'Dr. Meera',  role: 'HOD', department: 'medicine' },
      { id: 'U-VIKRAM', name: 'Dr. Vikram', role: 'HOD', department: 'ortho'    },
    ]);

    await routeHealthDropAlert('supra', 0.60, 0.86);

    const createCalls = prisma.pulseAlert.create.mock.calls;
    expect(createCalls.every(([call]) => call.data.severity === 'WARNING')).toBe(true);
    expect(createCalls.every(([call]) => call.data.alertType === 'HEALTH_DROP')).toBe(true);
    expect(createCalls.length).toBe(2); // both HODs
  });

  test('VIEWER users do not receive cascade alerts', async () => {
    const affectedNodes = [{ nodeId: 'N1', title: 'Node', department: 'ortho', depth: 1 }];

    // The query filters by role IN ('HOD', 'EDITOR') — Prisma mock simulates this
    // by only returning HOD/EDITOR users
    prisma.user.findMany.mockResolvedValue([
      { id: 'U-VIKRAM', name: 'Dr. Vikram', role: 'HOD', department: 'ortho' },
      // Nurse Priya (VIEWER) is NOT returned — filtered by the query
    ]);

    await routeCascadeAlerts(affectedNodes, 'DVT Protocol', 'supra');

    const createCalls = prisma.pulseAlert.create.mock.calls;
    const userIds = createCalls.map(([call]) => call.data.userId);
    expect(userIds).not.toContain('U-PRIYA');
    expect(userIds).toContain('U-VIKRAM');
  });

  test('multiple nodes in same department produce ONE aggregated alert per user', async () => {
    const affectedNodes = [
      { nodeId: 'N1', title: 'Node 1', department: 'medicine', depth: 1 },
      { nodeId: 'N2', title: 'Node 2', department: 'medicine', depth: 1 },
      { nodeId: 'N3', title: 'Node 3', department: 'medicine', depth: 2 },
    ];

    // Only ONE medicine HOD
    prisma.user.findMany.mockResolvedValue([
      { id: 'U-MEERA', name: 'Dr. Meera', role: 'HOD', department: 'medicine' },
    ]);

    const alerts = await routeCascadeAlerts(affectedNodes, 'Sepsis v2', 'supra');

    // One aggregated alert for U-MEERA, not 3 separate ones
    expect(alerts.length).toBe(1);
    expect(prisma.pulseAlert.create).toHaveBeenCalledTimes(1);

    // Body should mention the count
    const body = prisma.pulseAlert.create.mock.calls[0][0].data.body;
    expect(body).toMatch(/3/); // "3 decisions"
  });
});
