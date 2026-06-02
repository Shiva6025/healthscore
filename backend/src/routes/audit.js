const express = require('express');
const router = require('express').Router();
const prisma = require('../lib/prisma');

/**
 * GET /api/audit/:orgId
 * Returns recent audit log entries for an org.
 *
 * Query params:
 *   nodeId — (optional) filter to a single node's logs
 *   limit  — max results (default 50, max 200)
 */
router.get('/:orgId', async (req, res) => {
  const { orgId } = req.params;
  const { nodeId } = req.query;
  const limit = Math.min(parseInt(req.query.limit) || 50, 200);

  try {
    const logs = await prisma.auditLog.findMany({
      where: {
        orgId,
        ...(nodeId ? { nodeId } : {}), // filter to one node when provided
      },
      orderBy: { timestamp: 'desc' },
      take: limit,
      include: {
        node: { select: { id: true, title: true, department: true, type: true } }
      }
    });

    const flat = logs.map(log => ({
      ...log,
      nodeTitle: log.node?.title || null,
      nodeDepartment: log.node?.department || null,
      nodeType: log.node?.type || null,
    }));

    res.json(flat);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

