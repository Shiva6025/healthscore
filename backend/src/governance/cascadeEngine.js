const prisma = require('../lib/prisma');

/**
 * BRAHMO Cascade Invalidation Engine
 *
 * Implements bounded BFS on DERIVED_FROM edges.
 * Guards: max_depth | visited set | LEGAL_HOLD skip | SUPERSEDED skip
 * Each status change is logged as a STATUS_CHANGE audit entry.
 * LEGAL_HOLD skips are logged as CASCADE_SKIP audit entries.
 */
async function runCascade(supersededNodeId, actorId, orgId) {
  // ── Load org config ────────────────────────────────────────
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  const config = org?.config || {};
  const maxDepth = config.cascade_max_depth || 3;

  const affected = [];
  const skipped  = [];
  const visited  = new Set(); // nodes fully processed (dequeued + explored)
  const queued   = new Set(); // nodes in or already added to queue

  // BFS queue: { nodeId, depth }
  const queue = [{ nodeId: supersededNodeId, depth: 0 }];
  queued.add(supersededNodeId);

  // ── Log cascade trigger ───────────────────────────────────
  await prisma.auditLog.create({
    data: {
      nodeId:   supersededNodeId,
      action:   'CASCADE_TRIGGER',
      actorId,
      orgId,
      reason:   `Cascade triggered from supersession of ${supersededNodeId}`,
      metadata: { maxDepth, startedAt: new Date().toISOString() }
    }
  });

  // ── BFS loop ──────────────────────────────────────────────
  while (queue.length > 0) {
    const { nodeId, depth } = queue.shift(); // FIFO = BFS

    if (visited.has(nodeId)) continue;
    visited.add(nodeId);

    // Depth guard — stop walking deeper than maxDepth
    if (depth >= maxDepth) continue;

    // Find all nodes that have a DERIVED_FROM edge pointing TO this node
    const childEdges = await prisma.edge.findMany({
      where:   { targetId: nodeId, edgeType: 'DERIVED_FROM' },
      include: { source: true }
    });

    for (const edge of childEdges) {
      const child = edge.source;

      if (visited.has(child.id)) continue; // already processed
      if (queued.has(child.id)) continue;  // already in queue (multi-parent guard)

      // ── Guard: LEGAL_HOLD — skip with full audit log ──────
      if (child.status === 'LEGAL_HOLD') {
        skipped.push({
          nodeId:     child.id,
          title:      child.title,
          reason:     'LEGAL_HOLD',
          depth:      depth + 1,
          department: child.department
        });
        await prisma.auditLog.create({
          data: {
            nodeId:   child.id,
            action:   'CASCADE_SKIP',
            actorId,
            orgId,
            reason:   `LEGAL_HOLD prevents status change during cascade from ${supersededNodeId} at depth ${depth + 1}`,
            metadata: { cascadeSource: supersededNodeId, depth: depth + 1, skippedStatus: 'LEGAL_HOLD' }
          }
        });
        queued.add(child.id); // prevent re-queuing
        visited.add(child.id);
        continue;
      }

      // ── Guard: SUPERSEDED — skip (already replaced) ───────
      if (child.status === 'SUPERSEDED') {
        queued.add(child.id);
        visited.add(child.id);
        continue;
      }

      // ── Guard: already REVIEW_REQUIRED (idempotent) ───────
      // Still enqueue to explore its children
      if (child.status === 'REVIEW_REQUIRED') {
        queued.add(child.id);
        queue.push({ nodeId: child.id, depth: depth + 1 });
        continue;
      }

      // ── Apply cascade: ACTIVE → REVIEW_REQUIRED ───────────
      const oldStatus = child.status;

      await prisma.knowledgeNode.update({
        where: { id: child.id },
        data:  { status: 'REVIEW_REQUIRED' }
      });

      await prisma.auditLog.create({
        data: {
          nodeId:   child.id,
          action:   'STATUS_CHANGE',
          oldValue: oldStatus,
          newValue: 'REVIEW_REQUIRED',
          actorId,
          orgId,
          reason:   `Cascade from ${supersededNodeId} at depth ${depth + 1}`,
          metadata: { cascadeSource: supersededNodeId, depth: depth + 1 }
        }
      });

      affected.push({
        nodeId:         child.id,
        title:          child.title,
        depth:          depth + 1,
        previousStatus: oldStatus,
        department:     child.department,
        type:           child.type
      });

      // Queue for further BFS traversal; mark as queued to prevent multi-parent duplicates
      queued.add(child.id);
      queue.push({ nodeId: child.id, depth: depth + 1 });
    }
  }


  return {
    supersededNodeId,
    affected,
    skipped,
    totalAffected:      affected.length,
    totalSkipped:       skipped.length,
    maxDepthConfigured: maxDepth,
    maxDepthReached:    affected.length > 0 ? Math.max(...affected.map(a => a.depth)) : 0
  };
}

module.exports = { runCascade };
