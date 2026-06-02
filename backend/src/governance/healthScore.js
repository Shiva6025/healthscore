const prisma = require('../lib/prisma');

/**
 * BRAHMO Knowledge Health Score — 4 Dimensions
 *
 * All computed via Prisma queries — ZERO LLM, fully deterministic.
 *
 * Coverage    = populated_levels / total_levels           (weight: 0.25)
 * Freshness   = fresh_active / (active + review_required) (weight: 0.30)
 * Balance     = 1 - stddev(type_counts) / avg(counts)     (weight: 0.20)
 * Consistency = (active - 2*contradictions) / (active + review_required) (weight: 0.25)
 *
 * INNOVATION: Consistency also penalizes CONTRADICTS edges between ACTIVE nodes.
 */

async function computeHealthScore(orgId, department = null) {
  // ── Load org weights ───────────────────────────────────────
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  const weights = org?.config?.health_score_weights || {
    coverage: 0.25, freshness: 0.30, balance: 0.20, consistency: 0.25
  };

  const nodeFilter = {
    orgId,
    ...(department ? { department } : {})
  };

  // ── 1. COVERAGE ────────────────────────────────────────────
  // % of hierarchy levels that have at least one ACTIVE node
  const totalLevels = await prisma.hierarchyLevel.count({ where: { orgId } });
  const populatedLevelsRaw = await prisma.knowledgeNode.findMany({
    where: { ...nodeFilter, status: 'ACTIVE', hierarchyLevelId: { not: null } },
    select: { hierarchyLevelId: true },
    distinct: ['hierarchyLevelId']
  });
  const populatedLevels = populatedLevelsRaw.length;
  const coverage = totalLevels > 0 ? populatedLevels / totalLevels : 0;

  // ── 2. FRESHNESS ───────────────────────────────────────────
  // ACTIVE nodes not approaching expiry / (ACTIVE + REVIEW_REQUIRED)
  const totalActiveAndReview = await prisma.knowledgeNode.count({
    where: { ...nodeFilter, status: { in: ['ACTIVE', 'REVIEW_REQUIRED'] } }
  });
  const freshNodes = await prisma.knowledgeNode.count({
    where: {
      ...nodeFilter,
      status: 'ACTIVE',
      OR: [
        { validUntil: null },
        { validUntil: { gt: new Date() } }
      ]
    }
  });
  const freshness = totalActiveAndReview > 0 ? freshNodes / totalActiveAndReview : 1;

  // ── 3. BALANCE ─────────────────────────────────────────────
  // Penalizes homogeneous type distribution (all-DECISION graph scores low)
  const typeCounts = await prisma.knowledgeNode.groupBy({
    by: ['type'],
    where: { ...nodeFilter, status: { in: ['ACTIVE', 'REVIEW_REQUIRED'] } },
    _count: { id: true }
  });

  let balance = 0;
  if (typeCounts.length > 0) {
    const counts = typeCounts.map(t => t._count.id);
    const avg    = counts.reduce((a, b) => a + b, 0) / counts.length;
    const variance = counts.reduce((a, b) => a + Math.pow(b - avg, 2), 0) / counts.length;
    const stddev   = Math.sqrt(variance);
    balance = avg > 0 ? Math.max(0, 1 - stddev / avg) : 0;
  }

  // ── 4. CONSISTENCY ─────────────────────────────────────────
  // (ACTIVE - 2×contradicting_active_pairs) / (ACTIVE + REVIEW_REQUIRED)
  // Innovation: penalizes active CONTRADICTS edges between ACTIVE nodes
  const activeCount = await prisma.knowledgeNode.count({
    where: { ...nodeFilter, status: 'ACTIVE' }
  });
  const reviewCount = await prisma.knowledgeNode.count({
    where: { ...nodeFilter, status: 'REVIEW_REQUIRED' }
  });

  // Raw SQL for contradiction detection (Prisma doesn't support multi-join counts natively)
  let contradictions = 0;
  try {
    const rows = await prisma.$queryRaw`
      SELECT COUNT(*)::int AS count
      FROM   "Edge" e
      JOIN   "KnowledgeNode" n1 ON e."sourceId" = n1.id
      JOIN   "KnowledgeNode" n2 ON e."targetId" = n2.id
      WHERE  e."edgeType" = 'CONTRADICTS'
        AND  n1.status    = 'ACTIVE'
        AND  n2.status    = 'ACTIVE'
        AND  n1."orgId"   = ${orgId}
    `;
    contradictions = rows[0]?.count ?? 0;
  } catch (_) {
    // Fallback — skip contradiction check if raw query not supported
    contradictions = 0;
  }

  const penalizedActive = Math.max(0, activeCount - contradictions * 2);
  const consistency = (activeCount + reviewCount) > 0
    ? penalizedActive / (activeCount + reviewCount)
    : 1;

  // ── Overall (weighted) ─────────────────────────────────────
  const overall =
    coverage    * weights.coverage    +
    freshness   * weights.freshness   +
    balance     * weights.balance     +
    consistency * weights.consistency;

  const result = {
    coverage:    round(coverage),
    freshness:   round(freshness),
    balance:     round(balance),
    consistency: round(consistency),
    overall:     round(overall),
    details: {
      totalLevels,
      populatedLevels,
      freshNodes,
      totalActiveAndReview,
      activeCount,
      reviewCount,
      contradictions,
      typeCounts: typeCounts.map(t => ({ type: t.type, count: t._count.id })),
      weights
    }
  };

  // ── Cache result ───────────────────────────────────────────
  await prisma.healthScoreCache.create({
    data: {
      orgId,
      department:  department || null,
      coverage:    result.coverage,
      freshness:   result.freshness,
      balance:     result.balance,
      consistency: result.consistency,
      overall:     result.overall,
      isPending:   false,
      computedAt:  new Date()
    }
  });

  return result;
}

/** Mark score as pending after a cascade — shows deferred banner in UI. */
async function markScorePending(orgId) {
  await prisma.healthScoreCache.create({
    data: { orgId, isPending: true, computedAt: new Date() }
  });
}

/** Get the latest cached score (pending or real). */
async function getLatestScore(orgId, department = null) {
  return prisma.healthScoreCache.findFirst({
    where:   { orgId, ...(department ? { department } : {}) },
    orderBy: { computedAt: 'desc' }
  });
}

// ── Helpers ────────────────────────────────────────────────
function round(n) { return Math.round(n * 1000) / 1000; }

module.exports = { computeHealthScore, markScorePending, getLatestScore };
