const express = require('express');
const router = express.Router();
const prisma = require('../lib/prisma');
const { runCascade } = require('../governance/cascadeEngine');
const { validateTransition } = require('../governance/statusMachine');
const { computeHealthScore, markScorePending } = require('../governance/healthScore');
const { routeCascadeAlerts, routeHealthDropAlert } = require('../governance/pulseRouter');
const { v4: uuidv4 } = require('uuid');

/**
 * POST /api/cascade/supersede
 * Supersede a node → create replacement → run cascade → send pulse alerts
 *
 * Body: { supersededNodeId, newTitle, newContent, actorId, orgId }
 */
router.post('/supersede', async (req, res) => {
  const { supersededNodeId, newTitle, newContent, actorId, orgId } = req.body;

  if (!supersededNodeId || !actorId || !orgId) {
    return res.status(400).json({ error: 'supersededNodeId, actorId, orgId are required' });
  }

  try {
    // ── 1. Load the node being superseded ────────────────────
    const oldNode = await prisma.knowledgeNode.findUnique({
      where: { id: supersededNodeId }
    });
    if (!oldNode) return res.status(404).json({ error: 'Node not found' });

    // ── 2. Validate transition: ACTIVE → SUPERSEDED ──────────
    const actor = await prisma.user.findUnique({ where: { id: actorId } });
    validateTransition(oldNode.status, 'SUPERSEDED', actor?.role || 'EDITOR');

    // ── 3. Fetch health score BEFORE cascade for comparison ──
    const scoreBefore = await computeHealthScore(orgId);

    // ── 4. Create new node (the replacement) ─────────────────
    const newNodeId = `N-${uuidv4().slice(0, 8).toUpperCase()}`;
    const newNode = await prisma.knowledgeNode.create({
      data: {
        id: newNodeId,
        orgId,
        hierarchyLevelId: oldNode.hierarchyLevelId,
        type: oldNode.type,
        title: newTitle || `${oldNode.title} (v${Date.now()})`,
        content: newContent || oldNode.content,
        importance: oldNode.importance,
        status: 'ACTIVE',
        department: oldNode.department,
        createdBy: actorId
      }
    });

    // ── 5. Mark old node as SUPERSEDED ───────────────────────
    await prisma.knowledgeNode.update({
      where: { id: supersededNodeId },
      data: { status: 'SUPERSEDED', supersededById: newNodeId }
    });

    // ── 6. Add SUPERSEDES edge ────────────────────────────────
    await prisma.edge.create({
      data: { sourceId: newNodeId, targetId: supersededNodeId, edgeType: 'SUPERSEDES' }
    });

    // ── 7. Log supersession ───────────────────────────────────
    await prisma.auditLog.create({
      data: {
        nodeId: supersededNodeId,
        action: 'SUPERSEDE',
        oldValue: oldNode.status,
        newValue: 'SUPERSEDED',
        actorId,
        orgId,
        reason: `Superseded by ${newNodeId} — ${newNode.title}`,
        metadata: { newNodeId }
      }
    });

    // ── 8. Run cascade on the superseded node ─────────────────
    const cascadeResult = await runCascade(supersededNodeId, actorId, orgId);

    // ── 9. Mark health score as pending (deferred recompute) ──
    await markScorePending(orgId);

    // ── 10. Route pulse alerts ─────────────────────────────────
    const cascadeAlerts = await routeCascadeAlerts(
      cascadeResult.affected, oldNode.title, orgId
    );

    // Health drop alert (if score drops > 5%)
    const scoreAfter = await computeHealthScore(orgId);
    if (scoreBefore.overall - scoreAfter.overall > 0.05) {
      await routeHealthDropAlert(orgId, scoreAfter.overall, scoreBefore.overall);
    }

    res.json({
      success: true,
      newNode,
      supersededNode: { id: supersededNodeId, newStatus: 'SUPERSEDED' },
      cascade: cascadeResult,
      scoreBefore,
      scoreAfter,
      alertsSent: cascadeAlerts.length
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/**
 * GET /api/cascade/tree/:nodeId

 * Get the full DERIVED_FROM tree rooted at a node (for visualization)
 */
router.get('/tree/:nodeId', async (req, res) => {
  const { nodeId } = req.params;

  async function buildTree(id, depth = 0, maxDepth = 4, visited = new Set()) {
    if (visited.has(id) || depth > maxDepth) return null;
    visited.add(id);

    const node = await prisma.knowledgeNode.findUnique({ where: { id } });
    if (!node) return null;

    const childEdges = await prisma.edge.findMany({
      where: { targetId: id, edgeType: 'DERIVED_FROM' },
      include: { source: true }
    });

    const children = [];
    for (const edge of childEdges) {
      const child = await buildTree(edge.sourceId, depth + 1, maxDepth, visited);
      if (child) children.push(child);
    }

    return { ...node, depth, children };
  }

  try {
    const tree = await buildTree(nodeId);
    res.json(tree);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
