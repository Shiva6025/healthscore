const prisma = require('../lib/prisma');

/**
 * BRAHMO Pulse Notification Router
 *
 * Routes alerts to users in affected departments.
 * Only notifies HOD and EDITOR roles (not VIEWER, ADMIN).
 * Aggregates multiple affected nodes into a single alert per user.
 */

// ── CASCADE alert ─────────────────────────────────────────────
async function routeCascadeAlerts(affectedNodes, supersededNodeTitle, orgId) {
  if (affectedNodes.length === 0) return [];

  // Unique departments from affected nodes
  const departments = [...new Set(affectedNodes.map(n => n.department).filter(Boolean))];

  // Find users in those departments with HOD or EDITOR roles
  const usersToNotify = await prisma.user.findMany({
    where: {
      orgId,
      department: { in: departments },
      role:       { in: ['HOD', 'EDITOR'] }
    }
  });

  // One aggregated alert per user
  const alerts = [];
  for (const user of usersToNotify) {
    const userNodes = affectedNodes.filter(n => n.department === user.department);
    if (userNodes.length === 0) continue;

    const nodeList = userNodes.slice(0, 3).map(n => n.title).join(', ');
    const extra    = userNodes.length > 3 ? ` and ${userNodes.length - 3} more` : '';

    const alert = await prisma.pulseAlert.create({
      data: {
        orgId,
        userId:    user.id,
        alertType: 'CASCADE',
        severity:  'URGENT',
        title:     `Protocol Update: "${supersededNodeTitle}" Superseded`,
        body:      `${userNodes.length} decision${userNodes.length > 1 ? 's' : ''} in ${user.department} may need review: ${nodeList}${extra}.`,
        link:      `/nodes/${userNodes[0]?.nodeId}`,
        metadata:  { affectedNodeIds: userNodes.map(n => n.nodeId) }
      }
    });
    alerts.push(alert);
  }

  return alerts;
}

// ── HEALTH_DROP alert ─────────────────────────────────────────
async function routeHealthDropAlert(orgId, overall, previousOverall) {
  const hods = await prisma.user.findMany({
    where: { orgId, role: 'HOD' }
  });

  const alerts = [];
  for (const hod of hods) {
    const alert = await prisma.pulseAlert.create({
      data: {
        orgId,
        userId:    hod.id,
        alertType: 'HEALTH_DROP',
        severity:  'WARNING',
        title:     'Knowledge Health Score Dropped',
        body:      `Health score dropped from ${pct(previousOverall)} to ${pct(overall)}. Freshness and consistency affected. Reviews pending.`,
        link:      '/health'
      }
    });
    alerts.push(alert);
  }
  return alerts;
}

// ── REVIEW_COMPLETED alert ────────────────────────────────────
async function routeReviewCompletedAlert(nodeId, nodeTitle, reviewedBy, orgId) {
  const actor = await prisma.user.findUnique({ where: { id: reviewedBy } });
  const node  = await prisma.knowledgeNode.findUnique({ where: { id: nodeId } });
  if (!node) return [];

  // Notify HODs in same department (not the reviewer themselves)
  const hods = await prisma.user.findMany({
    where: {
      orgId,
      department: node.department,
      role:       'HOD',
      NOT:        { id: reviewedBy }
    }
  });

  const alerts = [];
  for (const hod of hods) {
    const alert = await prisma.pulseAlert.create({
      data: {
        orgId,
        userId:    hod.id,
        alertType: 'REVIEW_COMPLETED',
        severity:  'INFO',
        title:     'Node Review Completed',
        body:      `${actor?.name || reviewedBy} reviewed "${nodeTitle}" and confirmed its status.`,
        link:      `/nodes/${nodeId}`
      }
    });
    alerts.push(alert);
  }
  return alerts;
}

// ── Helpers ───────────────────────────────────────────────────
function pct(v) { return `${Math.round((v || 0) * 100)}%`; }

module.exports = { routeCascadeAlerts, routeHealthDropAlert, routeReviewCompletedAlert };
