/** AuditTimeline — chronological governance event log */
import { useEffect, useState } from 'react';
import { api } from '../api.js';

const ACTION_CONFIG = {
  SUPERSEDE:         { icon: '⚡', color: 'hsl(0 80% 58%)',   label: 'Superseded' },
  STATUS_CHANGE:     { icon: '🔄', color: 'hsl(185 65% 50%)', label: 'Status Change' },
  CASCADE_TRIGGER:   { icon: '🌊', color: 'hsl(38 90% 55%)',  label: 'Cascade Triggered' },
  CASCADE_SKIP:      { icon: '🔒', color: 'hsl(260 65% 60%)', label: 'Cascade Skipped (Legal Hold)' },
  REVIEW_CONFIRMED:  { icon: '✓',  color: 'hsl(145 65% 48%)', label: 'Review Confirmed' },
  LEGAL_HOLD:        { icon: '🔒', color: 'hsl(260 65% 60%)', label: 'Legal Hold Applied' },
  LEGAL_RELEASE:     { icon: '🔓', color: 'hsl(260 65% 60%)', label: 'Legal Hold Released' },
};

function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  const h = Math.floor(m / 60);
  const d = Math.floor(h / 24);
  if (d > 0) return `${d}d ago`;
  if (h > 0) return `${h}h ago`;
  if (m > 0) return `${m}m ago`;
  return 'just now';
}

function TimelineEntry({ log }) {
  const cfg = ACTION_CONFIG[log.action] || { icon: '•', color: 'hsl(220 15% 45%)', label: log.action };

  return (
    <div style={{ display: 'flex', gap: 12, marginBottom: 14 }}>
      {/* Timeline connector */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0 }}>
        <div style={{
          width: 28, height: 28, borderRadius: '50%',
          background: `${cfg.color}1a`, border: `1.5px solid ${cfg.color}55`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 12, flexShrink: 0,
        }}>{cfg.icon}</div>
        <div style={{ width: 1, flex: 1, background: 'hsl(220 14% 18%)', marginTop: 4, minHeight: 12 }} />
      </div>

      {/* Content */}
      <div style={{ flex: 1, paddingBottom: 4 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
          <div>
            <span style={{
              fontSize: 9, fontWeight: 700, textTransform: 'uppercase',
              color: cfg.color, background: `${cfg.color}18`,
              padding: '1px 6px', borderRadius: 4,
            }}>{cfg.label}</span>
            {log.actorId && (
              <span style={{ fontSize: 10, color: 'hsl(220 15% 40%)', marginLeft: 6 }}>
                by {log.actorId}
              </span>
            )}
          </div>
          <span style={{ fontSize: 10, color: 'hsl(220 15% 32%)', flexShrink: 0 }}>
            {timeAgo(log.timestamp)}
          </span>
        </div>

        {log.nodeTitle && (
          <div style={{ fontSize: 12, fontWeight: 600, color: 'hsl(220 15% 75%)', marginTop: 4 }}>
            {log.nodeTitle}
          </div>
        )}

        {log.nodeId && (
          <div style={{ fontSize: 10, color: 'hsl(220 15% 36%)', fontFamily: 'var(--font-mono)', marginTop: 2 }}>
            {log.nodeId}
            {log.nodeDepartment && (
              <span style={{ color: 'hsl(220 15% 28%)', marginLeft: 6 }}>· {log.nodeDepartment}</span>
            )}
          </div>
        )}

        {(log.oldValue || log.newValue) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 5 }}>
            {log.oldValue && (
              <span style={{
                fontSize: 9, padding: '1px 6px', borderRadius: 4,
                background: 'hsl(220 14% 16%)', color: 'hsl(220 15% 40%)',
              }}>{log.oldValue}</span>
            )}
            {log.oldValue && log.newValue && <span style={{ fontSize: 10, color: 'hsl(220 15% 30%)' }}>→</span>}
            {log.newValue && (
              <span style={{
                fontSize: 9, padding: '1px 6px', borderRadius: 4,
                background: 'hsl(145 65% 45% / 0.15)', color: 'hsl(145 65% 60%)',
              }}>{log.newValue}</span>
            )}
          </div>
        )}

        {log.reason && (
          <div style={{
            marginTop: 5, fontSize: 11, color: 'hsl(220 15% 45%)',
            fontStyle: 'italic', lineHeight: 1.4,
          }}>{log.reason}</div>
        )}
      </div>
    </div>
  );
}

/**
 * AuditTimeline — fetches org-wide audit logs directly from /api/audit/:orgId.
 * refreshKey increments after each supersede/review to trigger a re-fetch.
 */
/**
 * AuditTimeline — fetches audit logs filtered to a specific node (when nodeId is given)
 * or org-wide (when no nodeId). refreshKey triggers a re-fetch after mutations.
 */
export function AuditTimeline({ orgId = 'supra', refreshKey = 0, nodeId = null, nodeTitle = null }) {
  const [logs, setLogs]       = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    setLogs([]);
    api.getAuditLogs(orgId, 50, nodeId)
      .then(setLogs)
      .catch(() => setLogs([]))
      .finally(() => setLoading(false));
  }, [orgId, refreshKey, nodeId]); // re-fetch whenever node or key changes

  const headerLabel = nodeId
    ? (nodeTitle || nodeId)
    : 'All Nodes';

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{
        fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
        color: 'hsl(220 15% 40%)', letterSpacing: '0.08em', marginBottom: 14,
        display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, flexWrap: 'wrap',
      }}>
        📋 Audit
        <span style={{
          color: 'hsl(185 65% 55%)', fontWeight: 600,
          maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>{headerLabel}</span>
        <span style={{ color: 'hsl(220 15% 30%)', fontWeight: 400 }}>
          — {logs.length} event{logs.length !== 1 ? 's' : ''}
        </span>
        {loading && <span style={{ color: 'hsl(220 15% 28%)', fontWeight: 400 }}>loading…</span>}
      </div>

      {!loading && logs.length === 0 && (
        <div style={{
          flex: 1, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', gap: 12,
        }}>
          <div style={{ fontSize: 36, opacity: 0.15 }}>📋</div>
          <div style={{ fontSize: 12, color: 'hsl(220 15% 35%)' }}>
            {nodeId ? 'No governance events for this node yet' : 'No governance events yet'}
          </div>
        </div>
      )}

      <div style={{ flex: 1, overflowY: 'auto', paddingRight: 4 }}>
        {logs.map(log => <TimelineEntry key={log.id} log={log} />)}
      </div>
    </div>
  );
}

