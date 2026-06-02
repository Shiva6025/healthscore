import { useState, useCallback, useEffect } from 'react';

import { api } from '../api.js';
import { StatusBadge, TYPE_ICON, DEPT_COLOR, STATUS_CONFIG } from './NodeList.jsx';

/** Modal for superseding a node */
function SupersedeModal({ node, activeUser, onClose, onSuccess }) {
  const [title, setTitle] = useState(`${node.title} (Revised)`);
  const [content, setContent] = useState(node.content || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  // Live validation: title must differ from the original
  const isSameName = title.trim() === node.title.trim();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSameName) return; // guard — button is disabled but safety check
    setBusy(true);
    setErr(null);
    try {
      const result = await api.supersede({
        supersededNodeId: node.id,
        newTitle: title,
        newContent: content,
        actorId: activeUser.id,
        orgId: node.orgId,
      });
      onSuccess(result);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 1000,
      background: 'hsl(220 20% 4% / 0.85)',
      backdropFilter: 'blur(6px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 24,
    }} onClick={onClose}>
      <div
        className="glass-bright animate-fade-up"
        style={{ width: '100%', maxWidth: 520, padding: 28 }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'hsl(220 15% 90%)' }}>⚡ Supersede Node</div>
            <div style={{ fontSize: 12, color: 'hsl(220 15% 50%)', marginTop: 2 }}>
              Creates a new replacement node and cascades invalidation to all derived nodes (max depth 3)
            </div>
          </div>
          <button onClick={onClose} style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: 'hsl(220 15% 50%)', fontSize: 18, lineHeight: 1,
          }}>✕</button>
        </div>

        {/* Node being superseded */}
        <div style={{
          background: 'hsl(0 70% 48% / 0.1)', border: '1px solid hsl(0 70% 48% / 0.3)',
          borderRadius: 10, padding: '10px 14px', marginBottom: 16,
        }}>
          <div style={{ fontSize: 10, color: 'hsl(0 70% 65%)', fontWeight: 600, marginBottom: 4 }}>WILL BE SUPERSEDED</div>
          <div style={{ fontSize: 13, fontWeight: 600 }}>{node.title}</div>
          <div style={{ fontSize: 11, color: 'hsl(220 15% 45%)', marginTop: 2 }}>{node.id} · {node.department}</div>
        </div>

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: 14 }}>
            <label style={{ fontSize: 11, fontWeight: 600, color: 'hsl(220 15% 55%)', display: 'block', marginBottom: 6 }}>
              NEW NODE TITLE
            </label>
            <input
              value={title}
              onChange={e => setTitle(e.target.value)}
              required
              style={{
                width: '100%', padding: '9px 12px', borderRadius: 10,
                background: 'hsl(220 14% 12%)',
                border: `1px solid ${isSameName ? 'hsl(38 90% 55% / 0.6)' : 'hsl(220 14% 24%)'}`,
                color: 'hsl(220 15% 88%)', fontSize: 13, outline: 'none', boxSizing: 'border-box',
                transition: 'border-color 0.2s ease',
              }}
            />
          </div>
          <div style={{ marginBottom: 16 }}>
            <label style={{ fontSize: 11, fontWeight: 600, color: 'hsl(220 15% 55%)', display: 'block', marginBottom: 6 }}>
              NEW CONTENT <span style={{ color: 'hsl(220 15% 35%)' }}>(optional)</span>
            </label>
            <textarea
              value={content}
              onChange={e => setContent(e.target.value)}
              rows={3}
              style={{
                width: '100%', padding: '9px 12px', borderRadius: 10,
                background: 'hsl(220 14% 12%)', border: '1px solid hsl(220 14% 24%)',
                color: 'hsl(220 15% 88%)', fontSize: 13, outline: 'none',
                resize: 'vertical', boxSizing: 'border-box', fontFamily: 'inherit',
              }}
            />
          </div>

          {/* Same-name warning — blocks submission */}
          {isSameName && (
            <div style={{
              background: 'hsl(38 90% 55% / 0.12)', border: '1px solid hsl(38 90% 55% / 0.45)',
              borderRadius: 8, padding: '10px 14px', marginBottom: 14,
              fontSize: 12, color: 'hsl(38 90% 72%)',
              display: 'flex', gap: 8, alignItems: 'flex-start',
            }}>
              <span style={{ fontSize: 14, flexShrink: 0 }}>⚠</span>
              <span>
                Title is identical to the original node.
                A replacement node requires a different name — please update the title above.
              </span>
            </div>
          )}

          {err && (
            <div style={{
              background: 'hsl(0 70% 48% / 0.15)', border: '1px solid hsl(0 70% 48% / 0.4)',
              borderRadius: 8, padding: '8px 12px', marginBottom: 12,
              fontSize: 12, color: 'hsl(0 70% 65%)',
            }}>⚠ {err}</div>
          )}

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button
              type="submit"
              className="btn btn-danger"
              disabled={busy || isSameName}
              title={isSameName ? 'Change the title to proceed' : undefined}
            >
              {busy ? '⟳ Processing…' : '⚡ Supersede & Cascade'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
/** Cascade result banner */

function CascadeResultBanner({ result, onDismiss }) {
  if (!result) return null;
  return (
    <div className="animate-fade-up" style={{
      background: 'hsl(38 90% 55% / 0.12)',
      border: '1px solid hsl(38 90% 55% / 0.4)',
      borderRadius: 12, padding: '14px 18px', marginBottom: 16,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'hsl(38 90% 65%)' }}>
            ⚡ Cascade Completed — {result.cascade?.totalAffected ?? 0} nodes invalidated
          </div>
          <div style={{ fontSize: 11, color: 'hsl(220 15% 55%)', marginTop: 4 }}>
            Score: {(result.scoreBefore?.overall * 100).toFixed(0)}% → {(result.scoreAfter?.overall * 100).toFixed(0)}%
            {result.cascade?.totalSkipped > 0 && ` · ${result.cascade.totalSkipped} Legal Hold node(s) skipped`}
            {' · '}{result.alertsSent} alert(s) sent
          </div>
          {result.cascade?.affected?.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 8 }}>
              {result.cascade.affected.map(a => (
                <span key={a.nodeId} style={{
                  fontSize: 10, padding: '2px 7px', borderRadius: 5,
                  background: 'hsl(38 90% 55% / 0.15)',
                  color: 'hsl(38 90% 65%)',
                  border: '1px solid hsl(38 90% 55% / 0.3)',
                }}>
                  D{a.depth} · {a.nodeId}
                </span>
              ))}
            </div>
          )}
        </div>
        <button onClick={onDismiss} style={{
          background: 'none', border: 'none', cursor: 'pointer',
          color: 'hsl(220 15% 45%)', fontSize: 16,
        }}>✕</button>
      </div>
    </div>
  );
}

/** Main NodeDetail panel */
export function NodeDetail({ node, activeUser, onSupersede, onReview, cascadeResult, onDismissCascade }) {
  const [showSupersede, setShowSupersede] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  // Controlled value for admin status dropdown — resets on node change
  const [adminStatus, setAdminStatus] = useState('');

  // Reset admin dropdown whenever the selected node or its status changes
  useEffect(() => { setAdminStatus(''); setErr(null); }, [node.id, node.status]);


  const handleReview = async (action) => {
    setBusy(true);
    setErr(null);
    try {
      await onReview(node.id, action, `${action} review by ${activeUser?.name}`);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const deptColor = DEPT_COLOR[node.department] || 'hsl(220 15% 50%)';
  const sc = STATUS_CONFIG[node.status] || {};

  const canSupersede = ['HOD', 'EDITOR'].includes(activeUser?.role) &&
    ['ACTIVE'].includes(node.status);
  const canReview = ['HOD', 'EDITOR'].includes(activeUser?.role) &&
    node.status === 'REVIEW_REQUIRED';

  // ADMIN status-change dropdown (includes LEGAL_HOLD)
  const isAdmin = activeUser?.role === 'ADMIN';
  const adminTransitions = {
    ACTIVE:          ['REVIEW_REQUIRED', 'EXPIRED', 'LEGAL_HOLD', 'SUPERSEDED'],
    REVIEW_REQUIRED: ['ACTIVE', 'EXPIRED', 'LEGAL_HOLD', 'SUPERSEDED'],
    LEGAL_HOLD:      ['ACTIVE', 'REVIEW_REQUIRED', 'EXPIRED'],
    EXPIRED:         ['ACTIVE'],
    SUPERSEDED:      [],
  };
  const allowedAdminTransitions = (isAdmin ? adminTransitions[node.status] : []) || [];

  const handleStatusChange = async (toStatus) => {
    if (!toStatus) return;
    setBusy(true);
    setErr(null);
    try {
      await api.patchStatus(node.id, {
        status:  toStatus,
        actorId: activeUser.id,
        reason:  `Manual status change to ${toStatus} by ${activeUser.name}`,
      });
      setAdminStatus(''); // reset dropdown to placeholder
      await onReview(node.id, '__reload__'); // trigger node refresh in parent
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const edges = [
    ...(node.sourceEdges || []).map(e => ({ dir: 'OUT', edge: e, relNode: e.target })),
    ...(node.targetEdges || []).map(e => ({ dir: 'IN', edge: e, relNode: e.source })),
  ];

  return (
    <div style={{ height: '100%', overflowY: 'auto', paddingRight: 4 }}>
      {/* Cascade result banner */}
      <CascadeResultBanner result={cascadeResult} onDismiss={onDismissCascade} />

      {/* Node header */}
      <div className="glass-bright" style={{ padding: '18px 20px', marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <span style={{ fontSize: 18 }}>{TYPE_ICON[node.type] || '📄'}</span>
              <span style={{
                fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
                color: deptColor, background: `${deptColor}18`,
                padding: '2px 8px', borderRadius: 5, border: `1px solid ${deptColor}33`,
              }}>{node.department}</span>
              <span style={{
                fontSize: 10, fontWeight: 600, color: 'hsl(220 15% 45%)',
                background: 'hsl(220 14% 18%)', padding: '2px 8px', borderRadius: 5,
              }}>{node.type.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}</span>
            </div>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'hsl(220 15% 92%)', lineHeight: 1.3 }}>
              {node.title}
            </h2>
            <div style={{ fontSize: 11, color: 'hsl(220 15% 40%)', marginTop: 4, fontFamily: 'var(--font-mono)' }}>
              {node.id}
            </div>
          </div>
          <StatusBadge status={node.status} />
        </div>

        {node.content && (
          <div style={{
            marginTop: 14, padding: '10px 14px',
            background: 'hsl(220 14% 10%)', borderRadius: 10,
            fontSize: 12, color: 'hsl(220 15% 60%)', lineHeight: 1.6,
          }}>
            {node.content}
          </div>
        )}

        {node.validUntil && (
          <div style={{ marginTop: 10, fontSize: 11, color: 'hsl(38 90% 55%)' }}>
            ⚠ Expires: {new Date(node.validUntil).toLocaleDateString()}
          </div>
        )}
      </div>

      {/* Error */}
      {err && (
        <div style={{
          background: 'hsl(0 70% 48% / 0.15)', border: '1px solid hsl(0 70% 48% / 0.4)',
          borderRadius: 8, padding: '8px 12px', marginBottom: 12, fontSize: 12, color: 'hsl(0 70% 65%)',
        }}>⚠ {err}</div>
      )}

      {/* Action buttons */}
      {(canSupersede || canReview) && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
          {canSupersede && (
            <button className="btn btn-danger" onClick={() => setShowSupersede(true)} disabled={busy}>
              ⚡ Supersede
            </button>
          )}
          {canReview && (
            <>
              <button className="btn btn-primary" onClick={() => handleReview('confirm')} disabled={busy}>
                ✓ Confirm ACTIVE
              </button>
              <button className="btn btn-ghost" onClick={() => handleReview('expire')} disabled={busy}>
                ✗ Mark Expired
              </button>
            </>
          )}
        </div>
      )}

      {/* ADMIN status-change section */}
      {isAdmin && allowedAdminTransitions.length > 0 && (
        <div className="glass" style={{ padding: '12px 14px', marginBottom: 12 }}>
          <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: 'hsl(260 65% 65%)', letterSpacing: '0.08em', marginBottom: 8 }}>
            🔑 Admin Status Control
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <select
              value={adminStatus}
              disabled={busy}
              onChange={e => { setAdminStatus(e.target.value); handleStatusChange(e.target.value); }}
              style={{
                flex: 1, padding: '7px 10px', borderRadius: 8,
                background: 'hsl(220 14% 12%)', border: '1px solid hsl(260 65% 50% / 0.4)',
                color: adminStatus ? 'hsl(220 15% 82%)' : 'hsl(220 15% 45%)',
                fontSize: 12, outline: 'none', cursor: 'pointer',
              }}
            >
              <option value="" disabled>Apply status transition…</option>
              {allowedAdminTransitions.map(s => (
                <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
              ))}
            </select>
          </div>
          <div style={{ fontSize: 10, color: 'hsl(220 15% 35%)', marginTop: 6 }}>
            Current: <span style={{ color: 'hsl(260 65% 65%)' }}>{node.status}</span>
            {node.status === 'LEGAL_HOLD' && ' · Release requires ADMIN role'}
          </div>
        </div>
      )}

      {/* Edges */}
      {edges.length > 0 && (
        <div className="glass" style={{ padding: '14px 16px', marginBottom: 12 }}>
          <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: 'hsl(220 15% 40%)', marginBottom: 10, letterSpacing: '0.08em' }}>
            Relationships ({edges.length})
          </div>
          {edges.map((e, i) => (
            <div key={i} style={{
              display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6,
              padding: '6px 10px', borderRadius: 8, background: 'hsl(220 14% 12%)',
            }}>
              <span style={{
                fontSize: 9, fontWeight: 700,
                color: e.dir === 'OUT' ? 'hsl(185 65% 55%)' : 'hsl(260 65% 70%)',
                background: e.dir === 'OUT' ? 'hsl(185 65% 35% / 0.2)' : 'hsl(260 65% 45% / 0.2)',
                padding: '1px 6px', borderRadius: 4,
              }}>{e.dir === 'OUT' ? '→' : '←'} {e.edge.edgeType}</span>
              {e.relNode && (
                <span style={{ fontSize: 12, color: 'hsl(220 15% 70%)' }}>{e.relNode.title}</span>
              )}
              {e.relNode?.status && <StatusBadge status={e.relNode.status} />}
            </div>
          ))}
        </div>
      )}

      {/* Audit log */}
      {node.auditLogs?.length > 0 && (
        <div className="glass" style={{ padding: '14px 16px' }}>
          <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: 'hsl(220 15% 40%)', marginBottom: 10, letterSpacing: '0.08em' }}>
            Audit Log
          </div>
          {node.auditLogs.slice(0, 10).map(log => (
            <div key={log.id} style={{
              borderLeft: '2px solid hsl(220 14% 22%)', paddingLeft: 12, marginBottom: 10,
            }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span style={{
                  fontSize: 9, fontWeight: 700, color: 'hsl(185 65% 55%)',
                  background: 'hsl(185 65% 35% / 0.15)', padding: '1px 6px', borderRadius: 4,
                }}>{log.action}</span>
                <span style={{ fontSize: 10, color: 'hsl(220 15% 38%)' }}>
                  {new Date(log.timestamp).toLocaleString()}
                </span>
              </div>
              {log.reason && (
                <div style={{ fontSize: 11, color: 'hsl(220 15% 55%)', marginTop: 3 }}>{log.reason}</div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Supersede modal */}
      {showSupersede && (
        <SupersedeModal
          node={node}
          activeUser={activeUser}
          onClose={() => setShowSupersede(false)}
          onSuccess={(result) => { setShowSupersede(false); onSupersede(result); }}
        />
      )}
    </div>
  );
}
