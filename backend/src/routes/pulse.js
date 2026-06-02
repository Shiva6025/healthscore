const express = require('express');
const router  = express.Router();
const prisma  = require('../lib/prisma');

/** GET /api/pulse/:userId — get alerts for a user */
router.get('/:userId', async (req, res) => {
  const { unreadOnly } = req.query;
  try {
    const alerts = await prisma.pulseAlert.findMany({
      where: {
        userId: req.params.userId,
        ...(unreadOnly === 'true' ? { isRead: false } : {})
      },
      orderBy: [
        { severity: 'asc' }, // URGENT first (alphabetical: INFO < URGENT < WARNING... use custom sort below)
        { createdAt: 'desc' }
      ]
    });

    // Sort by severity priority: URGENT → WARNING → INFO
    const priority = { URGENT: 0, WARNING: 1, INFO: 2 };
    alerts.sort((a, b) => (priority[a.severity] ?? 3) - (priority[b.severity] ?? 3));

    res.json(alerts);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** PATCH /api/pulse/:alertId/read — mark alert as read */
router.patch('/:alertId/read', async (req, res) => {
  try {
    const alert = await prisma.pulseAlert.update({
      where: { id: req.params.alertId },
      data:  { isRead: true }
    });
    res.json(alert);
  } catch (err) {
    res.status(404).json({ error: 'Alert not found' });
  }
});

/** PATCH /api/pulse/user/:userId/read-all — mark all alerts as read */
router.patch('/user/:userId/read-all', async (req, res) => {
  try {
    const result = await prisma.pulseAlert.updateMany({
      where: { userId: req.params.userId, isRead: false },
      data:  { isRead: true }
    });
    res.json({ markedRead: result.count });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** GET /api/pulse/audit/:nodeId — audit log for a node */
router.get('/audit/:nodeId', async (req, res) => {
  try {
    const logs = await prisma.auditLog.findMany({
      where:   { nodeId: req.params.nodeId },
      orderBy: { timestamp: 'desc' }
    });
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** GET /api/pulse/audit-all/:orgId — full org audit log */
router.get('/audit-all/:orgId', async (req, res) => {
  try {
    const logs = await prisma.auditLog.findMany({
      where:   { orgId: req.params.orgId },
      orderBy: { timestamp: 'desc' },
      take:    100
    });
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
