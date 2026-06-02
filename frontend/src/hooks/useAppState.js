import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../api.js';

const ORG_ID = 'supra';

export function useAppState() {
  const [users, setUsers] = useState([]);
  const [activeUser, setActiveUser] = useState(null);
  const [nodes, setNodes] = useState([]);
  const [health, setHealth] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [selectedNode, setSelectedNode] = useState(null);
  const [cascadeResult, setCascadeResult] = useState(null);
  const [loading, setLoading] = useState({ nodes: false, health: false, alerts: false });
  const [error, setError] = useState(null);
  const pollRef = useRef(null);

  // ── Load users once ─────────────────────────────────────────
  useEffect(() => {
    api.getUsers(ORG_ID).then(data => {
      setUsers(data);
      setActiveUser(data[0] || null);
    }).catch(e => setError(e.message));
  }, []);

  // ── Load nodes ──────────────────────────────────────────────
  const refreshNodes = useCallback(async () => {
    setLoading(l => ({ ...l, nodes: true }));
    try {
      const data = await api.getNodes(ORG_ID);
      setNodes(data);
    } catch (e) { setError(e.message); }
    finally { setLoading(l => ({ ...l, nodes: false })); }
  }, []);

  // ── Load health score (just fetch latest — may be pending) ───
  const refreshHealth = useCallback(async (forceRecompute = false) => {
    setLoading(l => ({ ...l, health: true }));
    try {
      let data;
      if (forceRecompute) {
        // Explicit recompute requested (Refresh button or post-review)
        data = await api.refreshHealth({ orgId: ORG_ID });
      } else {
        // Just fetch latest cached score — may show isPending = true
        data = await api.getHealth(ORG_ID);
      }
      setHealth(data);
    } catch (e) { setError(e.message); }
    finally { setLoading(l => ({ ...l, health: false })); }
  }, []);

  // ── Load alerts for active user ──────────────────────────────
  const refreshAlerts = useCallback(async () => {
    if (!activeUser) return;
    setLoading(l => ({ ...l, alerts: true }));
    try {
      const data = await api.getAlerts(activeUser.id, ORG_ID);
      setAlerts(data);
    } catch (e) { setError(e.message); }
    finally { setLoading(l => ({ ...l, alerts: false })); }
  }, [activeUser]);

  // ── Load audit logs (from node audit logs combined) ──────────
  const refreshAuditLogs = useCallback(async () => {
    try {
      const all = await api.getNodes(ORG_ID);
      const logs = [];
      for (const n of all) {
        if (n.auditLogs) logs.push(...n.auditLogs.map(l => ({ ...l, nodeTitle: n.title })));
      }
      setAuditLogs(logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)).slice(0, 100));
    } catch (_) { }
  }, []);

  // ── Supersede a node ─────────────────────────────────────────
  const supersede = useCallback(async (supersededNodeId, newTitle, newContent) => {
    if (!activeUser) throw new Error('No active user');
    const result = await api.supersede({ supersededNodeId, newTitle, newContent, actorId: activeUser.id, orgId: ORG_ID });
    setCascadeResult(result);
    await refreshNodes();
    await refreshHealth();
    await refreshAlerts();
    return result;
  }, [activeUser, refreshNodes, refreshHealth, refreshAlerts]);

  // ── Review a node ────────────────────────────────────────────
  const reviewNode = useCallback(async (nodeId, action, reason) => {
    if (!activeUser) throw new Error('No active user');

    // '__reload__' is a signal from admin status changes: just refresh state
    if (action === '__reload__') {
      await refreshNodes();
      await refreshHealth(false);
      await refreshAlerts();
      return;
    }

    const result = await api.reviewNode(nodeId, { actorId: activeUser.id, action, reason });
    await refreshNodes();
    // Reviewing triggers deferred score recomputation (partial recovery)
    await refreshHealth(true);
    await refreshAlerts();
    if (selectedNode?.id === nodeId) setSelectedNode(prev => ({ ...prev, status: result.node?.status }));
    return result;
  }, [activeUser, refreshNodes, refreshHealth, refreshAlerts, selectedNode]);

  // ── Mark alert read ──────────────────────────────────────────
  const markRead = useCallback(async (alertId) => {
    await api.markRead(alertId);
    setAlerts(prev => prev.map(a => a.id === alertId ? { ...a, isRead: true } : a));
  }, []);

  const markAllRead = useCallback(async () => {
    if (!activeUser) return;
    await api.markAllRead(activeUser.id, ORG_ID);
    setAlerts(prev => prev.map(a => ({ ...a, isRead: true })));
  }, [activeUser]);

  // ── Initial load ─────────────────────────────────────────────
  useEffect(() => {
    refreshNodes();
    refreshHealth();
  }, [refreshNodes, refreshHealth]);

  useEffect(() => {
    refreshAlerts();
  }, [refreshAlerts]);

  // ── Poll alerts every 10s ────────────────────────────────────
  useEffect(() => {
    pollRef.current = setInterval(refreshAlerts, 10000);
    return () => clearInterval(pollRef.current);
  }, [refreshAlerts]);

  const unreadCount = alerts.filter(a => !a.isRead).length;

  return {
    users, setUsers, activeUser, setActiveUser,
    nodes, refreshNodes,
    health, refreshHealth,
    alerts, markRead, markAllRead, unreadCount,
    selectedNode, setSelectedNode,
    cascadeResult, setCascadeResult,
    supersede, reviewNode,
    loading, error, setError,
    orgId: ORG_ID,
  };
}
