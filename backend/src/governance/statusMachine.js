/**
 * BRAHMO Status Transition State Machine
 *
 * Enforces valid status transitions before any DB write.
 * SUPERSEDED is terminal — no transitions out.
 * LEGAL_HOLD transitions require ADMIN role.
 */

// Valid transitions map: fromStatus → allowedToStatuses
const VALID_TRANSITIONS = new Map([
  ['ACTIVE', ['SUPERSEDED', 'REVIEW_REQUIRED', 'EXPIRED', 'LEGAL_HOLD']],
  ['REVIEW_REQUIRED', ['ACTIVE', 'SUPERSEDED', 'EXPIRED']],
  ['LEGAL_HOLD', ['ACTIVE', 'REVIEW_REQUIRED', 'EXPIRED']], // ADMIN only
  ['EXPIRED', ['ACTIVE']],
  ['SUPERSEDED', []]   // terminal — no transitions allowed
]);

// Transitions that require ADMIN role
const ADMIN_ONLY_TO = ['LEGAL_HOLD'];
const ADMIN_ONLY_FROM = ['LEGAL_HOLD'];

/**
 * Validate a status transition.
 * Throws an error with a descriptive message if invalid.
 * @param {string} fromStatus - Current node status
 * @param {string} toStatus   - Desired new status
 * @param {string} userRole   - Role of the requesting user
 */
function validateTransition(fromStatus, toStatus, userRole) {
  const allowed = VALID_TRANSITIONS.get(fromStatus);

  if (allowed === undefined) {
    throw new Error(`Unknown status: "${fromStatus}"`);
  }

  // Terminal state check
  if (fromStatus === 'SUPERSEDED') {
    throw new Error(
      `Invalid transition: SUPERSEDED → ${toStatus}. ` +
      `SUPERSEDED is a terminal state — no status change is allowed.`
    );
  }

  // General validity check
  if (!allowed.includes(toStatus)) {
    throw new Error(
      `Invalid transition: ${fromStatus} → ${toStatus}. ` +
      `Allowed from ${fromStatus}: [${allowed.join(', ') || 'none'}]`
    );
  }

  // ADMIN-only check for LEGAL_HOLD
  if (ADMIN_ONLY_TO.includes(toStatus) || ADMIN_ONLY_FROM.includes(fromStatus)) {
    if (userRole !== 'ADMIN') {
      throw new Error(
        `Transition involving LEGAL_HOLD requires ADMIN role. ` +
        `Current role: ${userRole}`
      );
    }
  }

  return true;
}

/**
 * Check if a status is terminal (no further transitions allowed).
 */
function isTerminal(status) {
  return VALID_TRANSITIONS.get(status)?.length === 0;
}

/**
 * Get allowed next statuses for a given role.
 */
function getAllowedTransitions(fromStatus, userRole) {
  const all = VALID_TRANSITIONS.get(fromStatus) || [];
  if (userRole === 'ADMIN') return all;
  // Non-admin: filter out LEGAL_HOLD
  return all.filter(s => !ADMIN_ONLY_TO.includes(s));
}

// Convert Map back to plain object for export backward compatibility if needed,
// but actually the only place VALID_TRANSITIONS is exported and used directly
// is presumably inside other files or tests. Let's export it as a Map to prevent
// object injection warnings there too.
module.exports = { validateTransition, isTerminal, getAllowedTransitions, VALID_TRANSITIONS };
