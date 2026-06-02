// Centralised API client — all calls go through /api (proxied to :4000)
const BASE = '/api';

async function req(method, path, body) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  };
  const res = await fetch(`${BASE}${path}`, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export const api = {
  // Nodes — GET /api/nodes?orgId=supra&department=...
  getNodes: (orgId = 'supra', params = {}) => {
    const qs = new URLSearchParams({ orgId, ...params }).toString();
    return req('GET', `/nodes?${qs}`);
  },
  getNode: (id) => req('GET', `/nodes/${id}`),
  getTransitions: (id, actorId) => req('GET', `/nodes/${id}/transitions?actorId=${actorId}`),
  reviewNode: (id, body) => req('POST', `/nodes/${id}/review`, body),
  patchStatus: (id, body) => req('PATCH', `/nodes/${id}/status`, body),
  createNode: (body) => req('POST', '/nodes', body),
  addEdge: (nodeId, body) => req('POST', `/nodes/${nodeId}/edges`, body),


  // Cascade
  supersede: (body) => req('POST', '/cascade/supersede', body),
  getCascadeTree: (nodeId) => req('GET', `/cascade/tree/${nodeId}`),

  // Health — GET /api/health/:orgId?department=...
  getHealth: (orgId = 'supra', dept) => {
    const qs = dept ? `?department=${encodeURIComponent(dept)}` : '';
    return req('GET', `/health/${orgId}${qs}`);
  },
  // POST /api/health/:orgId/recompute
  refreshHealth: ({ orgId = 'supra', department } = {}) => {
    const qs = department ? `?department=${encodeURIComponent(department)}` : '';
    return req('POST', `/health/${orgId}/recompute${qs}`);
  },

  // Pulse — GET /api/pulse/:userId
  getAlerts: (userId, _orgId = 'supra') => req('GET', `/pulse/${userId}`),
  markRead: (id) => req('PATCH', `/pulse/${id}/read`, {}),
  markAllRead: (userId, _orgId = 'supra') => req('PATCH', `/pulse/user/${userId}/read-all`, {}),

  // Users — GET /api/users?orgId=supra
  getUsers: (orgId = 'supra') => req('GET', `/users?orgId=${orgId}`),
  createUser: (body) => req('POST', '/users', body),
  updateUser: (id, body) => req('PATCH', `/users/${id}`, body),
  deleteUser: (id, actorId) => req('DELETE', `/users/${id}?actorId=${actorId}`),


  // Audit — GET /api/audit/:orgId?nodeId=&limit=50
  getAuditLogs: (orgId = 'supra', limit = 50, nodeId = null) => {
    const qs = new URLSearchParams({ limit, ...(nodeId ? { nodeId } : {}) }).toString();
    return req('GET', `/audit/${orgId}?${qs}`);
  },

  // Ping
  ping: () => req('GET', '/ping'),
};
