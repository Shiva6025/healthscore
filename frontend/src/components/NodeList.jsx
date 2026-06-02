import { useState, useMemo } from 'react';

const STATUS_CONFIG = {
  ACTIVE: { label: 'Active', cls: 'badge-active', icon: '●', glow: 'hsl(145 65% 45%)' },
  REVIEW_REQUIRED: { label: 'Review Required', cls: 'badge-review', icon: '◉', glow: 'hsl(38 90% 55%)' },
  LEGAL_HOLD: { label: 'Legal Hold', cls: 'badge-legal', icon: '🔒', glow: 'hsl(260 65% 60%)' },
  EXPIRED: { label: 'Expired', cls: 'badge-expired', icon: '○', glow: 'hsl(0 0% 45%)' },
  SUPERSEDED: { label: 'Superseded', cls: 'badge-superseded', icon: '⊘', glow: null },
  DRAFT: { label: 'Draft', cls: 'badge-expired', icon: '◌', glow: null },
};

const TYPE_ICON = {
  PROTOCOL: '📋', GUIDELINE: '📖', POLICY: '🏛️',
  STANDARD: '📐', DECISION: '⚖️', REFERENCE: '🔗',
  CONSTRAINT: '🚫', FACT: '📌', PROCEDURE: '🔬',
  ANTI_PATTERN: '⚠️', RULE: '📏', TEMPLATE: '🗂️',
};

/** Convert DB enum value to readable label: ANTI_PATTERN → "Anti Pattern" */
function formatType(type) {
  if (!type) return '';
  return type.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

const DEPT_COLOR = {
  Medicine: 'hsl(185 65% 45%)',
  Orthopaedics: 'hsl(260 65% 65%)',
  Surgery: 'hsl(38 90% 55%)',
  'Critical Care': 'hsl(0 80% 58%)',
  Compliance: 'hsl(145 65% 48%)',
  Radiology: 'hsl(215 60% 55%)',
  Administration: 'hsl(280 55% 60%)',
};

function StatusBadge({ status, animate }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.DRAFT;
  return (
    <span
      className={`${cfg.cls} ${animate ? 'animate-cascade' : ''}`}
      style={{
        fontSize: 10, fontWeight: 600, padding: '2px 8px', borderRadius: 6,
        display: 'inline-flex', alignItems: 'center', gap: 4,
        boxShadow: cfg.glow && animate ? `0 0 12px ${cfg.glow}66` : 'none',
      }}
    >
      {cfg.icon} {cfg.label}
    </span>
  );
}

function NodeCard({ node, isSelected, onClick, animateIds }) {
  const sc = STATUS_CONFIG[node.status] || STATUS_CONFIG.DRAFT;
  const deptColor = DEPT_COLOR[node.department] || 'hsl(220 15% 50%)';
  const isAnimating = animateIds?.has(node.id);

  return (
    <div
      onClick={() => onClick(node)}
      className={`glass ${isSelected ? 'glass-bright' : ''} ${isAnimating ? 'animate-cascade' : ''}`}
      style={{
        padding: '10px 12px',
        cursor: 'pointer',
        transition: 'all 0.2s ease',
        borderLeft: `3px solid ${sc.glow || 'transparent'}`,
        borderRadius: 12,
        marginBottom: 6,
        boxShadow: isSelected ? `0 0 0 2px ${sc.glow || 'hsl(185 65% 45%)'}44, 0 4px 24px hsl(0 0% 0% / 0.4)` : 'none',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <span style={{ fontSize: 12 }}>{TYPE_ICON[node.type] || '📄'}</span>
            <span style={{
              fontSize: 11, fontWeight: 500, color: 'hsl(220 15% 60%)',
              background: 'hsl(220 14% 18%)',
              padding: '1px 6px', borderRadius: 4,
            }}>{formatType(node.type)}</span>
            <span style={{
              fontSize: 10, color: deptColor,
              background: `${deptColor}18`, padding: '1px 6px', borderRadius: 4,
              border: `1px solid ${deptColor}33`,
            }}>{node.department}</span>
          </div>
          <div style={{
            fontSize: 13, fontWeight: 600, color: 'hsl(220 15% 88%)',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>{node.title}</div>
          <div style={{ fontSize: 10, color: 'hsl(220 15% 40%)', marginTop: 2 }}>{node.id}</div>
        </div>
        <StatusBadge status={node.status} animate={isAnimating} />
      </div>
    </div>
  );
}

/** Flat node list with department grouping and search */
export function NodeList({ nodes, selectedNode, onSelect, animateIds }) {
  const [search, setSearch] = useState('');

  const grouped = useMemo(() => {
    const g = {};
    const q = search.toLowerCase();
    for (const n of nodes) {
      if (q && !n.title.toLowerCase().includes(q) && !n.id.toLowerCase().includes(q) && !n.department?.toLowerCase().includes(q)) continue;
      const dept = n.department || 'Unknown';
      if (!g[dept]) g[dept] = [];
      g[dept].push(n);
    }
    return g;
  }, [nodes, search]);

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ padding: '0 0 8px' }}>
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="🔍  Search nodes…"
          style={{
            width: '100%', padding: '8px 12px', borderRadius: 10,
            background: 'hsl(220 14% 14%)', border: '1px solid hsl(220 14% 22%)',
            color: 'hsl(220 15% 80%)', fontSize: 12,
            outline: 'none', boxSizing: 'border-box',
          }}
        />
      </div>
      <div style={{ flex: 1, overflowY: 'auto', paddingRight: 4 }}>
        {Object.entries(grouped).map(([dept, deptNodes]) => (
          <div key={dept} style={{ marginBottom: 16 }}>
            <div style={{
              fontSize: 10, fontWeight: 700, letterSpacing: '0.08em',
              color: DEPT_COLOR[dept] || 'hsl(220 15% 45%)',
              textTransform: 'uppercase', marginBottom: 6,
              display: 'flex', alignItems: 'center', gap: 6,
            }}>
              <div style={{ flex: 1, height: 1, background: `${DEPT_COLOR[dept] || 'hsl(220 14% 22%)'}44` }} />
              {dept}
              <div style={{ flex: 1, height: 1, background: `${DEPT_COLOR[dept] || 'hsl(220 14% 22%)'}44` }} />
            </div>
            {deptNodes.map(n => (
              <NodeCard
                key={n.id}
                node={n}
                isSelected={selectedNode?.id === n.id}
                onClick={onSelect}
                animateIds={animateIds}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export { StatusBadge, TYPE_ICON, DEPT_COLOR, STATUS_CONFIG };
