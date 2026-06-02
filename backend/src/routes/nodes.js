const express  = require('express');
const router   = express.Router();
const prisma   = require('../lib/prisma');
const { validateTransition, getAllowedTransitions } = require('../governance/statusMachine');
const { routeReviewCompletedAlert } = require('../governance/pulseRouter');
const { computeHealthScore }        = require('../governance/healthScore');
const { v4: uuidv4 } = require('uuid');

/** GET /api/nodes — list all nodes (with optional dept filter) */
router.get('/', async (req, res) => {
  const { orgId = 'supra', department, status } = req.query;
  try {
    const nodes = await prisma.knowledgeNode.findMany({
      where: {
        orgId,
        ...(department ? { department } : {}),
        ...(status     ? { status }     : {})
      },
      include: {
        sourceEdges: { include: { target: { select: { id: true, title: true, status: true } } } },
        targetEdges: { include: { source: { select: { id: true, title: true, status: true } } } }
      },
      orderBy: [{ department: 'asc' }, { createdAt: 'desc' }]
    });
    res.json(nodes);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** GET /api/nodes/:id — single node with edges and audit log */
router.get('/:id', async (req, res) => {
  try {
    const node = await prisma.knowledgeNode.findUnique({
      where:   { id: req.params.id },
      include: {
        sourceEdges: { include: { target: true } },
        targetEdges: { include: { source: true } },
        auditLogs:   { orderBy: { timestamp: 'desc' }, take: 50 }
      }
    });
    if (!node) return res.status(404).json({ error: 'Node not found' });
    res.json(node);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/nodes/:id/review
 * Doctor reviews a REVIEW_REQUIRED node.
 * action: 'confirm' → ACTIVE | 'expire' → EXPIRED
 * (supersede is handled by /cascade/supersede)
 */
router.post('/:id/review', async (req, res) => {
  const { actorId, action, reason } = req.body; // action: 'confirm' | 'expire'
  const nodeId = req.params.id;

  try {
    const node  = await prisma.knowledgeNode.findUnique({ where: { id: nodeId } });
    const actor = await prisma.user.findUnique({ where: { id: actorId } });
    if (!node) return res.status(404).json({ error: 'Node not found' });

    const toStatus = action === 'expire' ? 'EXPIRED' : 'ACTIVE';
    validateTransition(node.status, toStatus, actor?.role || 'EDITOR');

    const updated = await prisma.knowledgeNode.update({
      where: { id: nodeId },
      data:  { status: toStatus }
    });

    await prisma.auditLog.create({
      data: {
        nodeId,
        action:   'REVIEW_CONFIRMED',
        oldValue: node.status,
        newValue: toStatus,
        actorId,
        orgId:    node.orgId,
        reason:   reason || `Review action: ${action}`,
        metadata: { action }
      }
    });

    // Trigger pulse for HODs
    await routeReviewCompletedAlert(nodeId, node.title, actorId, node.orgId);

    // Recompute health score now that a review is complete (partial recovery)
    const newScore = await computeHealthScore(node.orgId);

    res.json({ success: true, node: updated, newScore });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/**
 * PATCH /api/nodes/:id/status
 * Manual status transitions (for admin operations like LEGAL_HOLD)
 */
router.patch('/:id/status', async (req, res) => {
  const { status: toStatus, actorId, reason } = req.body;
  const nodeId = req.params.id;

  try {
    const node  = await prisma.knowledgeNode.findUnique({ where: { id: nodeId } });
    const actor = await prisma.user.findUnique({ where: { id: actorId } });
    if (!node) return res.status(404).json({ error: 'Node not found' });

    validateTransition(node.status, toStatus, actor?.role || 'VIEWER');

    const auditAction = toStatus === 'LEGAL_HOLD' ? 'LEGAL_HOLD'
      : node.status === 'LEGAL_HOLD'              ? 'LEGAL_RELEASE'
      : 'STATUS_CHANGE';

    const updated = await prisma.knowledgeNode.update({
      where: { id: nodeId },
      data:  { status: toStatus }
    });

    await prisma.auditLog.create({
      data: {
        nodeId,
        action:   auditAction,
        oldValue: node.status,
        newValue: toStatus,
        actorId,
        orgId:    node.orgId,
        reason:   reason || `Manual status change by ${actorId}`
      }
    });

    res.json({ success: true, node: updated });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/** GET /api/nodes/:id/transitions — get allowed next statuses for a user */
router.get('/:id/transitions', async (req, res) => {
  const { actorId } = req.query;
  try {
    const node  = await prisma.knowledgeNode.findUnique({ where: { id: req.params.id } });
    const actor = await prisma.user.findUnique({ where: { id: actorId } });
    if (!node) return res.status(404).json({ error: 'Node not found' });

    const allowed = getAllowedTransitions(node.status, actor?.role || 'VIEWER');
    res.json({ currentStatus: node.status, allowedTransitions: allowed });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/nodes
 * Create a new knowledge node. ADMIN, HOD, EDITOR only.
 * Body: { orgId, type, title, content, department, importance?, actorId }
 */
router.post('/', async (req, res) => {
  const { orgId = 'supra', type, title, content = '', department, importance = 1.0, actorId } = req.body;

  if (!type || !title || !department || !actorId) {
    return res.status(400).json({ error: 'type, title, department, actorId are required' });
  }

  try {
    const actor = await prisma.user.findUnique({ where: { id: actorId } });
    if (!actor) return res.status(404).json({ error: 'Actor not found' });
    if (!['ADMIN', 'HOD', 'EDITOR'].includes(actor.role)) {
      return res.status(403).json({ error: 'Only ADMIN, HOD, or EDITOR can create nodes' });
    }

    const newId = `N-${uuidv4().slice(0, 8).toUpperCase()}`;

    const node = await prisma.knowledgeNode.create({
      data: {
        id:         newId,
        orgId,
        type,
        title,
        content,
        department,
        importance: parseFloat(importance),
        status:     'ACTIVE',
        createdBy:  actorId,
      }
    });

    await prisma.auditLog.create({
      data: {
        nodeId:   newId,
        action:   'CREATE',
        newValue: 'ACTIVE',
        actorId,
        orgId,
        reason:   `Node created by ${actor.name}`,
        metadata: { type, department }
      }
    });

    res.status(201).json(node);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/**
 * POST /api/nodes/:id/edges
 * Add a relationship edge FROM this node TO another node (or vice-versa).
 * Body: { targetNodeId, edgeType, actorId, direction? }
 *   direction 'from' (default) = this node is the source
 *   direction 'to'             = this node is the target
 */
router.post('/:id/edges', async (req, res) => {
  const { targetNodeId, edgeType, actorId, direction = 'from' } = req.body;
  const nodeId = req.params.id;

  if (!targetNodeId || !edgeType || !actorId) {
    return res.status(400).json({ error: 'targetNodeId, edgeType, actorId are required' });
  }

  const VALID_EDGE_TYPES = ['SUPPORTS', 'CONTRADICTS', 'SUPERSEDES', 'DERIVED_FROM', 'REQUIRES'];
  if (!VALID_EDGE_TYPES.includes(edgeType)) {
    return res.status(400).json({ error: `edgeType must be one of: ${VALID_EDGE_TYPES.join(', ')}` });
  }

  try {
    const actor = await prisma.user.findUnique({ where: { id: actorId } });
    if (!actor) return res.status(404).json({ error: 'Actor not found' });
    if (!['ADMIN', 'HOD', 'EDITOR'].includes(actor.role)) {
      return res.status(403).json({ error: 'Only ADMIN, HOD, or EDITOR can add relationships' });
    }

    const sourceId = direction === 'to' ? targetNodeId : nodeId;
    const targetId = direction === 'to' ? nodeId       : targetNodeId;

    // Check both nodes exist
    const [src, tgt] = await Promise.all([
      prisma.knowledgeNode.findUnique({ where: { id: sourceId } }),
      prisma.knowledgeNode.findUnique({ where: { id: targetId } }),
    ]);
    if (!src) return res.status(404).json({ error: `Source node ${sourceId} not found` });
    if (!tgt) return res.status(404).json({ error: `Target node ${targetId} not found` });

    // Prevent duplicate edges
    const existing = await prisma.edge.findFirst({
      where: { sourceId, targetId, edgeType }
    });
    if (existing) return res.status(409).json({ error: 'This relationship already exists' });

    const edge = await prisma.edge.create({
      data: { sourceId, targetId, edgeType }
    });

    res.status(201).json({ edge, sourceNode: src, targetNode: tgt });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;

