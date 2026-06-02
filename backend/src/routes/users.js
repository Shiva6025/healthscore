const express = require('express');
const router  = express.Router();
const prisma  = require('../lib/prisma');
const { v4: uuidv4 } = require('uuid');

const VALID_ROLES = ['ADMIN', 'HOD', 'EDITOR', 'VIEWER'];
const DEPARTMENTS = ['Medicine', 'Orthopaedics', 'Surgery', 'Critical Care', 'Compliance', 'Radiology', 'Administration'];

/** Middleware — require ADMIN actor for write operations */
async function requireAdmin(req, res, next) {
  const actorId = req.body?.actorId || req.query?.actorId;
  if (!actorId) return res.status(401).json({ error: 'actorId is required' });
  const actor = await prisma.user.findUnique({ where: { id: actorId } });
  if (!actor || actor.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Only ADMIN can manage users' });
  }
  req.actor = actor;
  next();
}

/** GET /api/users — list all users */
router.get('/', async (req, res) => {
  const { orgId = 'supra' } = req.query;
  try {
    const users = await prisma.user.findMany({
      where: { orgId },
      orderBy: [{ role: 'asc' }, { name: 'asc' }]
    });
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** GET /api/users/:id — single user */
router.get('/:id', async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/users — create a new user (ADMIN only)
 * Body: { name, role, department, orgId?, actorId }
 */
router.post('/', requireAdmin, async (req, res) => {
  const { name, role, department, orgId = 'supra' } = req.body;

  if (!name || !role || !department) {
    return res.status(400).json({ error: 'name, role, department are required' });
  }
  if (!VALID_ROLES.includes(role)) {
    return res.status(400).json({ error: `role must be one of: ${VALID_ROLES.join(', ')}` });
  }

  try {
    // Generate a readable ID from name
    const slug = name.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8);
    const uid  = `U-${slug || uuidv4().slice(0, 6).toUpperCase()}`;

    // Check ID uniqueness — append random suffix if needed
    const existing = await prisma.user.findUnique({ where: { id: uid } });
    const finalId  = existing ? `${uid}-${uuidv4().slice(0, 4).toUpperCase()}` : uid;

    const user = await prisma.user.create({
      data: { id: finalId, orgId, name, role, department }
    });
    res.status(201).json(user);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/**
 * PATCH /api/users/:id — update role and/or department (ADMIN only)
 * Body: { role?, department?, actorId }
 */
router.patch('/:id', requireAdmin, async (req, res) => {
  const { role, department } = req.body;

  if (role && !VALID_ROLES.includes(role)) {
    return res.status(400).json({ error: `role must be one of: ${VALID_ROLES.join(', ')}` });
  }

  try {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) return res.status(404).json({ error: 'User not found' });

    // Prevent removing the last ADMIN
    if (role && role !== 'ADMIN' && target.role === 'ADMIN') {
      const adminCount = await prisma.user.count({ where: { orgId: target.orgId, role: 'ADMIN' } });
      if (adminCount <= 1) {
        return res.status(400).json({ error: 'Cannot demote the last ADMIN in the organisation' });
      }
    }

    const updated = await prisma.user.update({
      where: { id: req.params.id },
      data: {
        ...(role       ? { role }       : {}),
        ...(department ? { department } : {}),
      }
    });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/**
 * DELETE /api/users/:id — remove a user (ADMIN only)
 * Query: actorId
 */
router.delete('/:id', async (req, res) => {
  const { actorId } = req.query;
  if (!actorId) return res.status(401).json({ error: 'actorId is required' });
  const actor = await prisma.user.findUnique({ where: { id: actorId } });
  if (!actor || actor.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Only ADMIN can delete users' });
  }
  if (req.params.id === actorId) {
    return res.status(400).json({ error: 'You cannot delete your own account' });
  }
  try {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) return res.status(404).json({ error: 'User not found' });

    if (target.role === 'ADMIN') {
      const adminCount = await prisma.user.count({ where: { orgId: target.orgId, role: 'ADMIN' } });
      if (adminCount <= 1) {
        return res.status(400).json({ error: 'Cannot delete the last ADMIN in the organisation' });
      }
    }

    await prisma.user.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;

