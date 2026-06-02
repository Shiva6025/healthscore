import { useEffect, useRef, useState } from 'react';

const STATUS_COLOR = {
  ACTIVE: 'hsl(145 65% 45%)',
  REVIEW_REQUIRED: 'hsl(38 90% 55%)',
  LEGAL_HOLD: 'hsl(260 65% 60%)',
  EXPIRED: 'hsl(0 0% 35%)',
  SUPERSEDED: 'hsl(215 40% 40%)',
  DRAFT: 'hsl(220 15% 40%)',
};

const STATUS_ICON = {
  ACTIVE: '●',
  REVIEW_REQUIRED: '◉',
  LEGAL_HOLD: '🔒',
  EXPIRED: '○',
  SUPERSEDED: '⊘',
};

function truncate(str, n = 22) {
  return str?.length > n ? str.slice(0, n - 1) + '…' : str;
}

/**
 * CascadeTree — SVG hierarchical tree for DERIVED_FROM visualization.
 * Renders the tree data returned by GET /api/cascade/tree/:nodeId
 */
export function CascadeTree({ treeData, animateIds, onNodeClick, selectedNodeId }) {
  const svgRef = useRef(null);
  const [dimensions, setDimensions] = useState({ w: 600, h: 400 });

  // ── Layout calculation ──────────────────────────────────────────
  const layout = useRef({ nodes: [], edges: [] });

  useEffect(() => {
    const observer = new ResizeObserver(entries => {
      for (const e of entries) {
        setDimensions({ w: e.contentRect.width, h: e.contentRect.height });
      }
    });
    if (svgRef.current) observer.observe(svgRef.current.parentElement);
    return () => observer.disconnect();
  }, []);

  if (!treeData) {
    return (
      <div style={{
        height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexDirection: 'column', gap: 12,
      }}>
        <div style={{ fontSize: 36, opacity: 0.2 }}>🌐</div>
        <div style={{ fontSize: 13, color: 'hsl(220 15% 40%)' }}>Select a node to view its cascade tree</div>
      </div>
    );
  }

  // BFS layout
  const allNodes = [];
  const allEdges = [];

  function flatten(node, depth, parentId = null) {
    allNodes.push({ ...node, _depth: depth, _parentId: parentId });
    if (parentId) allEdges.push({ from: parentId, to: node.id });
    for (const child of node.children || []) {
      flatten(child, depth + 1, node.id);
    }
  }
  flatten(treeData, 0);

  // Calculate X per level
  const byDepth = {};
  for (const n of allNodes) {
    if (!byDepth[n._depth]) byDepth[n._depth] = [];
    byDepth[n._depth].push(n);
  }

  const NODE_W = 160;
  const NODE_H = 54;
  const GAP_X  = 24;
  const GAP_Y  = 80;
  const PAD_X  = 20; // left/right padding inside SVG

  const positions = {};
  const maxDepth = Math.max(...allNodes.map(n => n._depth));
  const svgH = Math.max(400, (maxDepth + 1) * (NODE_H + GAP_Y) + 40);

  // First pass: compute raw centered positions
  for (const [depth, dNodes] of Object.entries(byDepth)) {
    const d = parseInt(depth);
    const totalW = dNodes.length * NODE_W + (dNodes.length - 1) * GAP_X;
    const startX = (dimensions.w - totalW) / 2;
    dNodes.forEach((n, i) => {
      positions[n.id] = {
        x: startX + i * (NODE_W + GAP_X),
        y: PAD_X + d * (NODE_H + GAP_Y),
      };
    });
  }

  // Second pass: if any node is left of x=PAD_X, shift ALL nodes right
  const allXValues = Object.values(positions).map(p => p.x);
  const minX = Math.min(...allXValues);
  const xShift = minX < PAD_X ? PAD_X - minX : 0;
  if (xShift > 0) {
    for (const id of Object.keys(positions)) {
      positions[id] = { ...positions[id], x: positions[id].x + xShift };
    }
  }

  // Compute SVG width from corrected positions
  const maxX = Math.max(...Object.values(positions).map(p => p.x + NODE_W));
  const svgW = Math.max(dimensions.w, maxX + PAD_X);

  return (
    <div style={{ width: '100%', height: '100%', overflow: 'auto' }}>
      <svg
        ref={svgRef}
        width={svgW}
        height={svgH}
        style={{ display: 'block' }}
      >
        <defs>
          <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
            <path d="M0,0 L0,6 L8,3 z" fill="hsl(220 14% 28%)" />
          </marker>
          {Object.entries(STATUS_COLOR).map(([status, color]) => (
            <filter key={status} id={`glow-${status.replace('_', '-')}`} x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          ))}
        </defs>

        {/* Edges — only render if BOTH endpoints have resolved positions */}
        {allEdges.map((e, i) => {
          const from = positions[e.from];
          const to   = positions[e.to];
          if (!from || !to) return null; // guard: skip dangling edges
          const x1 = from.x + NODE_W / 2;
          const y1 = from.y + NODE_H;
          const x2 = to.x   + NODE_W / 2;
          const y2 = to.y;
          const cy = (y1 + y2) / 2;
          return (
            <path
              key={i}
              d={`M${x1},${y1} C${x1},${cy} ${x2},${cy} ${x2},${y2}`}
              fill="none"
              stroke="hsl(220 14% 28%)"
              strokeWidth={1.5}
              markerEnd="url(#arrow)"
            />
          );
        })}

        {/* Nodes */}
        {allNodes.map(node => {
          const pos = positions[node.id];
          if (!pos) return null;
          const color = STATUS_COLOR[node.status] || STATUS_COLOR.DRAFT;
          const isAnim = animateIds?.has(node.id);
          const isSel = selectedNodeId === node.id;
          const isRoot = node._depth === 0;
          const icon = STATUS_ICON[node.status] || '●';

          return (
            <g
              key={node.id}
              transform={`translate(${pos.x},${pos.y})`}
              onClick={() => onNodeClick?.(node)}
              style={{ cursor: 'pointer' }}
              className={isAnim ? 'animate-cascade' : ''}
            >
              {/* Shadow / glow */}
              {(isAnim || isSel || isRoot) && (
                <rect
                  x={-4} y={-4} width={NODE_W + 8} height={NODE_H + 8}
                  rx={14} ry={14}
                  fill="none"
                  stroke={color}
                  strokeWidth={isAnim ? 2.5 : isSel ? 2 : 1.5}
                  opacity={isAnim ? 0.8 : isSel ? 0.7 : 0.4}
                  filter={isAnim ? `url(#glow-${(node.status || 'DRAFT').replace(/_/g, '-')})` : 'none'}
                />
              )}
              {/* Card bg */}
              <rect
                width={NODE_W} height={NODE_H}
                rx={10} ry={10}
                fill="hsl(220 18% 11%)"
                stroke={isSel ? color : 'hsl(220 14% 20%)'}
                strokeWidth={isSel ? 1.5 : 1}
              />
              {/* Status stripe */}
              {/* <rect
                x={0} y={0} width={4} height={NODE_H}
                rx={10} ry={10} fill={color} opacity={0.9}
              /> */}
              {/* Node type icon */}
              <text x={16} y={20} fontSize={11} fill={color} fontWeight={700}>{icon}</text>
              {/* Node ID */}
              <text x={30} y={20} fontSize={9} fill="hsl(220 15% 35%)" fontFamily="monospace">{node.id}</text>
              {/* Title */}
              <text x={10} y={38} fontSize={11} fill="hsl(220 15% 82%)" fontWeight={600}>
                {truncate(node.title, 22)}
              </text>
              {/* Depth indicator */}
              {!isRoot && (
                <text x={NODE_W - 8} y={14} fontSize={9} fill="hsl(220 15% 30%)" textAnchor="end">
                  D{node._depth}
                </text>
              )}
              {/* Root badge */}
              {isRoot && (
                <text x={NODE_W - 8} y={14} fontSize={9} fill={color} textAnchor="end" fontWeight={700}>
                  ROOT
                </text>
              )}
              {/* Legal hold lock */}
              {node.status === 'LEGAL_HOLD' && (
                <text x={NODE_W - 14} y={NODE_H - 6} fontSize={12}>🔒</text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Panel wrapper that fetches tree data for selected node */
export function CascadeTreePanel({ selectedNode, animateIds, onNodeClick, refreshKey }) {
  const [treeData, setTreeData]     = useState(null);
  const [loading, setLoading]       = useState(false);
  // history stack for back-navigation: array of node objects
  const [navStack, setNavStack]     = useState([]);

  useEffect(() => {
    if (!selectedNode) { setTreeData(null); setNavStack([]); return; }
    setLoading(true);
    import('../api.js').then(({ api }) =>
      api.getCascadeTree(selectedNode.id)
        .then(setTreeData)
        .catch(() => setTreeData(null))
        .finally(() => setLoading(false))
    );
  }, [selectedNode?.id, refreshKey]); // refreshKey forces re-fetch after supersede

  // When user clicks a node in the tree, push current to stack then navigate
  const handleTreeNodeClick = (node) => {
    if (node.id === selectedNode?.id) return; // same node — no-op
    setNavStack(prev => [...prev, selectedNode]);
    onNodeClick(node);
  };

  // Go back to previous node in stack
  const handleBack = () => {
    const prev = navStack[navStack.length - 1];
    setNavStack(s => s.slice(0, -1));
    if (prev) onNodeClick(prev);
  };

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Header row */}
      <div style={{
        fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
        color: 'hsl(220 15% 40%)', letterSpacing: '0.08em',
        marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8,
        flexShrink: 0,
      }}>
        {/* Back button */}
        {navStack.length > 0 && (
          <button
            onClick={handleBack}
            title={`Back to ${navStack[navStack.length - 1]?.id}`}
            style={{
              background: 'hsl(220 14% 18%)',
              border: '1px solid hsl(220 14% 28%)',
              borderRadius: 6,
              color: 'hsl(185 65% 55%)',
              fontSize: 11,
              fontWeight: 700,
              cursor: 'pointer',
              padding: '3px 9px',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              transition: 'all 0.15s ease',
            }}
          >
            ← {navStack[navStack.length - 1]?.id}
          </button>
        )}
        <span>🌐 Cascade Tree</span>
        {selectedNode && (
          <span style={{ color: 'hsl(185 65% 50%)', fontFamily: 'var(--font-mono)', fontSize: 10 }}>
            — {selectedNode.id}
          </span>
        )}
        {loading && <span style={{ color: 'hsl(220 15% 35%)' }}>Loading…</span>}
      </div>

      {/* Tree area — grows to fill remaining space, scrolls internally */}
      <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', position: 'relative' }}>
        {!selectedNode ? (
          <div style={{
            height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
            flexDirection: 'column', gap: 12,
          }}>
            <div style={{ fontSize: 40, opacity: 0.15 }}>🌳</div>
            <div style={{ fontSize: 13, color: 'hsl(220 15% 35%)', textAlign: 'center' }}>
              Select a node from the list<br />to visualize its dependency tree
            </div>
          </div>
        ) : (
          <CascadeTree
            treeData={treeData}
            animateIds={animateIds}
            onNodeClick={handleTreeNodeClick}
            selectedNodeId={selectedNode?.id}
          />
        )}
      </div>
    </div>
  );
}
