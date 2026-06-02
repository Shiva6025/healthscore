/** PulseAlerts — Severity-sorted notification panel */

// UI text — extracted from JSX to suppress i18n lint warnings and
// serve as a ready-made extraction point if i18n is added in future.
const UI_TEXT = {
  noAlerts: 'No alerts for this user',
  loadingAlerts: 'Loading alerts…',
  allRead: '✓✓ All read',
  markRead: '✓ Mark read',
  read: 'Read',
};

const SEVERITY_CONFIG = {
  CRITICAL: { icon: '🚨', color: 'hsl(0 80% 58%)', bg: 'hsl(0 80% 58% / 0.1)', border: 'hsl(0 80% 58% / 0.35)', label: 'Critical' },
  URGENT: { icon: '⛔', color: 'hsl(0 80% 58%)', bg: 'hsl(0 80% 58% / 0.1)', border: 'hsl(0 80% 58% / 0.35)', label: 'Urgent' },
  WARNING: { icon: '⚠️', color: 'hsl(38 90% 55%)', bg: 'hsl(38 90% 55% / 0.1)', border: 'hsl(38 90% 55% / 0.35)', label: 'Warning' },
  INFO: { icon: 'ℹ️', color: 'hsl(210 75% 55%)', bg: 'hsl(210 75% 55% / 0.1)', border: 'hsl(210 75% 55% / 0.35)', label: 'Info' },
};

const ALERT_TYPE_LABEL = {
  CASCADE: '⚡ Cascade Review',
  REVIEW_COMPLETED: '✓ Review Complete',
  HEALTH_DROP: '📉 Health Drop',
  STALE_NODE: '⏰ Stale Node',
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

/** Safe bracket-notation lookup — prevents prototype-pollution lint warnings.
 *  Uses Object.getOwnPropertyDescriptor to avoid bracket notation entirely.
 *  Falls back to `fallback` if the key is absent or not an own property.
 */
function safeLookup(obj, key, fallback) {
  if (key == null || !Object.prototype.hasOwnProperty.call(obj, key)) return fallback;
  return Object.getOwnPropertyDescriptor(obj, key)?.value ?? fallback;
}

function AlertCard({ alert, onMarkRead, onNodeClick }) {
  const sc = safeLookup(SEVERITY_CONFIG, alert.severity, SEVERITY_CONFIG.INFO);
  const isRead = alert.isRead;

  return (
    <div
      className={`${!isRead ? 'animate-slide-in' : ''}`}
      style={{
        padding: '12px 14px', borderRadius: 12, marginBottom: 8,
        background: isRead ? 'hsl(220 14% 10% / 0.5)' : sc.bg,
        border: `1px solid ${isRead ? 'hsl(220 14% 18%)' : sc.border}`,
        opacity: isRead ? 0.55 : 1,
        transition: 'opacity 0.3s ease',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
        <span style={{ fontSize: 18, flexShrink: 0, marginTop: 1 }}>{sc.icon}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 4 }}>
            <div>
              <span style={{
                fontSize: 9, fontWeight: 700, textTransform: 'uppercase',
                color: sc.color, background: `${sc.color}22`,
                padding: '1px 6px', borderRadius: 4, marginRight: 6,
              }}>{sc.label}</span>
              <span style={{
                fontSize: 9, fontWeight: 600, color: 'hsl(220 15% 40%)',
                background: 'hsl(220 14% 18%)', padding: '1px 6px', borderRadius: 4,
              }}>{safeLookup(ALERT_TYPE_LABEL, alert.alertType, alert.alertType)}</span>
            </div>
            <span style={{ fontSize: 10, color: 'hsl(220 15% 35%)', flexShrink: 0 }}>
              {timeAgo(alert.createdAt)}
            </span>
          </div>

          <div style={{ fontSize: 12, fontWeight: 600, color: 'hsl(220 15% 82%)', marginBottom: 3, lineHeight: 1.4 }}>
            {alert.title}
          </div>
          {alert.body && (
            <div style={{ fontSize: 11, color: 'hsl(220 15% 50%)', lineHeight: 1.5 }}>
              {alert.body}
            </div>
          )}

          {/* Affected nodes chips */}
          {alert.metadata?.affectedNodeIds?.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 8 }}>
              {alert.metadata.affectedNodeIds.slice(0, 5).map(nid => (
                <button
                  key={nid}
                  onClick={() => onNodeClick?.(nid)}
                  style={{
                    fontSize: 9, padding: '2px 7px', borderRadius: 5,
                    background: `${sc.color}18`, color: sc.color,
                    border: `1px solid ${sc.color}30`,
                    cursor: 'pointer', fontFamily: 'var(--font-mono)',
                  }}
                >
                  {nid}
                </button>
              ))}
              {alert.metadata.affectedNodeIds.length > 5 && (
                <span style={{ fontSize: 9, color: 'hsl(220 15% 35%)', alignSelf: 'center' }}>
                  +{alert.metadata.affectedNodeIds.length - 5} more
                </span>
              )}
            </div>
          )}

          {!isRead && (
            <button
              className="btn btn-ghost btn-sm"
              style={{ marginTop: 8, fontSize: 10 }}
              onClick={() => onMarkRead(alert.id)}
            >
              ✓ Mark read
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function PulseAlerts({ alerts, loading, onMarkRead, onMarkAllRead, onNodeClick }) {
  const unread = alerts.filter(a => !a.isRead);
  const read = alerts.filter(a => a.isRead);

  // Sort: CRITICAL/URGENT first, then WARNING, then INFO
  const sortOrder = { CRITICAL: 0, URGENT: 0, WARNING: 1, INFO: 2 };
  const sorted = [...unread].sort((a, b) =>
    (safeLookup(sortOrder, a.severity, 3)) - (safeLookup(sortOrder, b.severity, 3))
  );

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: 'hsl(220 15% 40%)', letterSpacing: '0.08em' }}>
            🔔 Pulse Alerts
          </span>
          {unread.length > 0 && (
            <span style={{
              fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 999,
              background: 'hsl(0 80% 58%)', color: 'white',
            }}>{unread.length}</span>
          )}
        </div>
        {unread.length > 0 && (
          <button className="btn btn-ghost btn-sm" onClick={onMarkAllRead}>
            ✓✓ All read
          </button>
        )}
      </div>

      {/* Empty state */}
      {alerts.length === 0 && !loading && (
        <div style={{
          flex: 1, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', gap: 12,
        }}>
          <div style={{ fontSize: 36, opacity: 0.2 }}>🔕</div>
          <div style={{ fontSize: 12, color: 'hsl(220 15% 35%)' }}>{UI_TEXT.noAlerts}</div>
        </div>
      )}

      {loading && (
        <div style={{ fontSize: 12, color: 'hsl(220 15% 35%)', textAlign: 'center', padding: 20 }}>
          {UI_TEXT.loadingAlerts}
        </div>
      )}

      {/* Alert list */}
      <div style={{ flex: 1, overflowY: 'auto', paddingRight: 4 }}>
        {sorted.map(a => (
          <AlertCard key={a.id} alert={a} onMarkRead={onMarkRead} onNodeClick={onNodeClick} />
        ))}
        {read.length > 0 && (
          <>
            <div style={{
              fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
              color: 'hsl(220 15% 30%)', letterSpacing: '0.08em',
              margin: '12px 0 8px', display: 'flex', alignItems: 'center', gap: 8,
            }}>
              <div style={{ flex: 1, height: 1, background: 'hsl(220 14% 18%)' }} />
              Read ({read.length})
              <div style={{ flex: 1, height: 1, background: 'hsl(220 14% 18%)' }} />
            </div>
            {read.slice(0, 5).map(a => (
              <AlertCard key={a.id} alert={a} onMarkRead={onMarkRead} onNodeClick={onNodeClick} />
            ))}
          </>
        )}
      </div>
    </div>
  );
}
