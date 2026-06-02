const express = require('express');
const router = express.Router();
const prisma = require('../lib/prisma');
const { computeHealthScore, getLatestScore } = require('../governance/healthScore');

/** GET /api/health/:orgId — get latest cached score (or compute if none) */
router.get('/:orgId', async (req, res) => {
  const { orgId } = req.params;
  const { department } = req.query;
  try {
    const latest = await getLatestScore(orgId, department || null);
    if (latest && !latest.isPending) {
      return res.json({ ...latest, cached: true });
    }
    // Either no cache or pending — compute now
    const score = await computeHealthScore(orgId, department || null);
    res.json({ ...score, cached: false, wasPending: !!latest?.isPending });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** POST /api/health/:orgId/recompute — force recomputation */
router.post('/:orgId/recompute', async (req, res) => {
  const { department } = req.query;
  try {
    const score = await computeHealthScore(req.params.orgId, department || null);
    res.json({ ...score, recomputed: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** GET /api/health/:orgId/history — score history */
router.get('/:orgId/history', async (req, res) => {
  try {
    const history = await prisma.healthScoreCache.findMany({
      where: { orgId: req.params.orgId },
      orderBy: { computedAt: 'desc' },
      take: 20
    });
    res.json(history);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
