import { useState, useCallback, useRef } from 'react';
import { useAppState } from './hooks/useAppState.js';
import { UserSelector } from './components/UserSelector.jsx';
import { NodeList } from './components/NodeList.jsx';
import { NodeDetail } from './components/NodeDetail.jsx';
import { CascadeTreePanel } from './components/CascadeTree.jsx';
import { HealthDashboard } from './components/HealthDashboard.jsx';
import { PulseAlerts } from './components/PulseAlerts.jsx';
import { AuditTimeline } from './components/AuditTimeline.jsx';
import { CreateNodeModal } from './components/CreateNodeModal.jsx';
import { UserManagementPanel } from './components/UserManagementPanel.jsx';
import './App.css';

// ── Tab definitions ─────────────────────────────────────────────
const LEFT_TABS = [
  { id: 'nodes', label: '📋 Nodes', title: 'Knowledge Nodes' },
  { id: 'health', label: '💊 Health', title: 'Knowledge Health Score' },
];
const RIGHT_TABS = [
  { id: 'detail', label: '🔍 Detail', title: 'Node Detail' },
  { id: 'pulse', label: '🔔 Pulse', title: 'Pulse Alerts' },
  { id: 'audit', label: '📋 Audit', title: 'Audit Timeline' },
];

function TabBar({ tabs, active, onSelect, badge }) {
  return (
    <div style={{ display: 'flex', gap: 4, marginBottom: 16, flexShrink: 0 }}>
      {tabs.map(t => (
        <button
          key={t.id}
          onClick={() => onSelect(t.id)}
          style={{
            padding: '6px 14px', borderRadius: 8,
            fontSize: 11, fontWeight: active === t.id ? 700 : 500,
            cursor: 'pointer',
            border: active === t.id ? '1px solid hsl(185 65% 45% / 0.5)' : '1px solid transparent',
            background: active === t.id ? 'hsl(185 65% 35% / 0.15)' : 'transparent',
            color: active === t.id ? 'hsl(185 65% 65%)' : 'hsl(220 15% 45%)',
            transition: 'all 0.18s ease',
            display: 'flex', alignItems: 'center', gap: 6,
          }}
        >
          {t.label}
          {badge?.[t.id] > 0 && (
            <span style={{
              fontSize: 9, padding: '1px 5px', borderRadius: 999,
              background: 'hsl(0 80% 58%)', color: 'white', fontWeight: 700,
            }}>{badge[t.id]}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export default function App() {
  const state = useAppState();
  const {
    users, setUsers, activeUser, setActiveUser,
    nodes, refreshNodes,
    health, refreshHealth,
    alerts, markRead, markAllRead, unreadCount,
    selectedNode, setSelectedNode,
    cascadeResult, setCascadeResult,
    supersede, reviewNode,
    loading, error, setError,
  } = state;

  const [leftTab, setLeftTab] = useState('nodes');
  const [rightTab, setRightTab] = useState('detail');
  const [showCreateNode, setShowCreateNode] = useState(false);
  const [showUserMgmt, setShowUserMgmt] = useState(false);

  // Track which node IDs were last affected by cascade (for animations)
  const [animateIds, setAnimateIds] = useState(new Set());
  const animTimerRef = useRef(null);

  // Incremented after every supersede so CascadeTreePanel and AuditTimeline re-fetch
  const [treeRefreshKey, setTreeRefreshKey] = useState(0);
  const [auditRefreshKey, setAuditRefreshKey] = useState(0);

  const handleSupersede = useCallback(async (result) => {
    setCascadeResult(result);
    const ids = new Set(result.cascade?.affected?.map(a => a.nodeId) || []);
    setAnimateIds(ids);
    clearTimeout(animTimerRef.current);
    animTimerRef.current = setTimeout(() => setAnimateIds(new Set()), 3000);
    setTreeRefreshKey(k => k + 1);  // force cascade tree re-fetch
    setAuditRefreshKey(k => k + 1); // force audit timeline re-fetch
    await refreshNodes();
    await refreshHealth(false); // just fetch the pending flag — don't recompute yet
  }, [setCascadeResult, refreshNodes, refreshHealth]);

  // Wrap reviewNode to also bump the cascade tree and audit timeline after any status change
  const handleReview = useCallback(async (nodeId, action, reason) => {
    await reviewNode(nodeId, action, reason);
    setTreeRefreshKey(k => k + 1);  // cascade tree re-fetch
    setAuditRefreshKey(k => k + 1); // audit timeline re-fetch
  }, [reviewNode]);

  // Called after a new node is successfully created
  const handleNodeCreated = useCallback(async (newNode) => {
    setShowCreateNode(false);
    await refreshNodes();
    setAuditRefreshKey(k => k + 1);
    // Select the new node and open detail tab
    setSelectedNode(newNode);
    setLeftTab('nodes');
    setRightTab('detail');
  }, [refreshNodes]);


  const handleNodeClick = useCallback((node) => {
    setSelectedNode(node);
    setRightTab('detail');
  }, [setSelectedNode]);

  const handleAlertNodeClick = useCallback((nodeId) => {
    const n = nodes.find(n => n.id === nodeId);
    if (n) { setSelectedNode(n); setRightTab('detail'); }
  }, [nodes, setSelectedNode]);

  const handleUserSwitch = useCallback((user) => {
    setActiveUser(user);
    setRightTab('pulse');
  }, [setActiveUser]);


  const unreadForPulseTab = unreadCount;

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Top bar */}
      <UserSelector
          users={users}
          activeUser={activeUser}
          onSelect={handleUserSwitch}
          unreadCount={unreadCount}
          onManageUsers={() => setShowUserMgmt(true)}
        />

      {/* Error toast */}
      {error && (
        <div style={{
          position: 'fixed', bottom: 20, right: 20, zIndex: 200,
          background: 'hsl(0 70% 48%)', color: 'white',
          borderRadius: 12, padding: '12px 16px', fontSize: 13,
          maxWidth: 320, boxShadow: '0 4px 24px hsl(0 0% 0% / 0.5)',
          display: 'flex', gap: 10, alignItems: 'flex-start',
          animation: 'slide-in-right 0.3s ease-out',
        }}>
          <span>⚠</span>
          <span style={{ flex: 1 }}>{error}</span>
          <button onClick={() => setError(null)} style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: 'rgba(255,255,255,0.7)', fontSize: 16, lineHeight: 1, flexShrink: 0,
          }}>✕</button>
        </div>
      )}

      {/* Main 2-panel layout */}
      <div style={{ flex: 1, display: 'flex', gap: 0, overflow: 'hidden', minHeight: 0 }}>

        {/* ── LEFT PANEL ── */}
        <div style={{
          width: 320, flexShrink: 0,
          borderRight: '1px solid hsl(220 14% 14%)',
          display: 'flex', flexDirection: 'column',
          padding: '16px 12px',
          background: 'hsl(220 18% 7%)',
          overflow: 'hidden',
        }}>
          <TabBar tabs={LEFT_TABS} active={leftTab} onSelect={setLeftTab} />

          <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            {leftTab === 'nodes' && (
              <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
                {/* Create node button — ADMIN / HOD / EDITOR only */}
                {['ADMIN', 'HOD', 'EDITOR'].includes(activeUser?.role) && (
                  <button
                    className="btn btn-primary"
                    onClick={() => setShowCreateNode(true)}
                    style={{ width: '100%', marginBottom: 10, fontSize: 12, flexShrink: 0 }}
                  >
                    ✦ New Node
                  </button>
                )}
                {/* NodeList fills all remaining space */}
                <div style={{ flex: 1, minHeight: 0 }}>
                  <NodeList
                    nodes={nodes}
                    selectedNode={selectedNode}
                    onSelect={handleNodeClick}
                    animateIds={animateIds}
                  />
                </div>
              </div>
            )}
            {leftTab === 'health' && (

              <HealthDashboard
                health={health}
                loading={loading.health}
                onRefresh={() => refreshHealth(true)}
              />
            )}
          </div>
        </div>

        {/* ── CENTER PANEL — Cascade Tree ── */}
        <div style={{
          flex: 1, minWidth: 0,
          display: 'flex', flexDirection: 'column',
          padding: '16px',
          borderRight: '1px solid hsl(220 14% 14%)',
          background: 'hsl(220 18% 6%)',
          overflow: 'hidden',
        }}>
          <CascadeTreePanel
            selectedNode={selectedNode}
            animateIds={animateIds}
            onNodeClick={handleNodeClick}
            refreshKey={treeRefreshKey}
          />
        </div>

        {/* ── RIGHT PANEL ── */}
        <div style={{
          width: 360, flexShrink: 0,
          display: 'flex', flexDirection: 'column',
          padding: '16px 12px',
          background: 'hsl(220 18% 7%)',
          overflow: 'hidden',
        }}>
          <TabBar
            tabs={RIGHT_TABS}
            active={rightTab}
            onSelect={setRightTab}
            badge={{ pulse: unreadForPulseTab }}
          />

          <div style={{ flex: 1, minHeight: 0 }}>
            {rightTab === 'detail' && selectedNode && (
              <NodeDetail
                node={selectedNode}
                activeUser={activeUser}
                onSupersede={handleSupersede}
                onReview={handleReview}
                cascadeResult={cascadeResult}
                onDismissCascade={() => setCascadeResult(null)}
              />
            )}
            {rightTab === 'detail' && !selectedNode && (
              <div style={{
                height: '100%', display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center', gap: 12,
              }}>
                <div style={{ fontSize: 40, opacity: 0.15 }}>🔍</div>
                <div style={{ fontSize: 13, color: 'hsl(220 15% 35%)', textAlign: 'center' }}>
                  Select a node from the left panel<br />to view details and actions
                </div>
              </div>
            )}
            {rightTab === 'pulse' && (
              <PulseAlerts
                alerts={alerts}
                loading={loading.alerts}
                onMarkRead={markRead}
                onMarkAllRead={markAllRead}
                onNodeClick={handleAlertNodeClick}
              />
            )}
            {rightTab === 'audit' && (
              <AuditTimeline
                orgId="supra"
                refreshKey={auditRefreshKey}
                nodeId={selectedNode?.id || null}
                nodeTitle={selectedNode?.title || null}
              />
            )}
          </div>
        </div>
      </div>

      {/* Create Node Modal */}
      {showCreateNode && (
        <CreateNodeModal
          activeUser={activeUser}
          nodes={nodes}
          onClose={() => setShowCreateNode(false)}
          onSuccess={handleNodeCreated}
        />
      )}

      {/* User Management Modal */}
      {showUserMgmt && (
        <UserManagementPanel
          users={users}
          activeUser={activeUser}
          onClose={() => setShowUserMgmt(false)}
          onUsersChange={setUsers}
        />
      )}
    </div>
  );
}

