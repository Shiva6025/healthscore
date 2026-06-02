/** UserManagementPanel — ADMIN-only panel for managing users and roles */
import { useState } from 'react';
import { api } from '../api.js';

const ROLES = ['HOD', 'EDITOR', 'VIEWER'];
const DEPARTMENTS = [
  'Medicine', 'Orthopaedics', 'Surgery',
  'Critical Care', 'Compliance', 'Radiology', 'Administration',
];

const ROLE_META = {
  HOD: { color: 'hsl(38 90% 55%)', bg: 'hsl(38 90% 55% / 0.12)', desc: 'Head of Dept — supersede, create nodes, review REVIEW_REQUIRED' },
  EDITOR: { color: 'hsl(185 65% 50%)', bg: 'hsl(185 65% 50% / 0.12)', desc: 'Create nodes, add relationships, view all' },
  VIEWER: { color: 'hsl(220 15% 50%)', bg: 'hsl(220 15% 50% / 0.12)', desc: 'Read-only — no modifications allowed' },
};

const DEPT_COLOR = {
  Medicine: 'hsl(185 65% 45%)', Orthopaedics: 'hsl(260 65% 65%)',
  Surgery: 'hsl(38 90% 55%)', 'Critical Care': 'hsl(0 80% 58%)',
  Compliance: 'hsl(145 65% 48%)', Radiology: 'hsl(215 60% 55%)',
  Administration: 'hsl(280 55% 60%)',
};

function RoleBadge({ role }) {
  const m = ROLE_META[role] || ROLE_META.VIEWER;
  return (
    <span style={{
      fontSize: 9, fontWeight: 700, padding: '2px 8px', borderRadius: 4,
      color: m.color, background: m.bg, border: `1px solid ${m.color}33`,
      textTransform: 'uppercase', letterSpacing: '0.06em',
    }}>{role}</span>
  );
}

function AddUserForm({ activeUser, onCreated }) {
  const [name, setName] = useState('');
  const [role, setRole] = useState('EDITOR');
  const [dept, setDept] = useState(DEPARTMENTS[0]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true); setErr(null);
    try {
      const user = await api.createUser({ name: name.trim(), role, department: dept, actorId: activeUser.id });
      setName(''); setRole('EDITOR');
      onCreated(user);
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const inputStyle = {
    padding: '7px 10px', borderRadius: 8, fontSize: 12,
    background: 'hsl(220 14% 12%)', border: '1px solid hsl(220 14% 22%)',
    color: 'hsl(220 15% 82%)', outline: 'none',
  };

  return (
    <form onSubmit={handleSubmit} style={{
      background: 'hsl(220 14% 10%)', border: '1px solid hsl(220 14% 20%)',
      borderRadius: 12, padding: '14px 16px', marginBottom: 16,
    }}>
      <div style={{ fontSize: 10, fontWeight: 700, color: 'hsl(145 65% 55%)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 10 }}>
        ✦ Add New User
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto auto', gap: 8, alignItems: 'center' }}>
        <input
          value={name} onChange={e => setName(e.target.value)}
          placeholder="Full name…" required
          style={{ ...inputStyle, width: '100%' }}
        />
        <select value={role} onChange={e => setRole(e.target.value)} style={inputStyle}>
          {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
        </select>
        <select value={dept} onChange={e => setDept(e.target.value)} style={inputStyle}>
          {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
        </select>
        <button type="submit" className="btn btn-primary" disabled={busy || !name.trim()} style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
          {busy ? '⟳' : '+ Add'}
        </button>
      </div>
      {err && <div style={{ fontSize: 11, color: 'hsl(0 70% 60%)', marginTop: 8 }}>⚠ {err}</div>}
    </form>
  );
}

function UserRow({ user, activeUser, onUpdate, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [role, setRole] = useState(user.role);
  const [dept, setDept] = useState(user.department);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const isSelf = user.id === activeUser.id;

  const handleSave = async () => {
    setBusy(true); setErr(null);
    try {
      const updated = await api.updateUser(user.id, { role, department: dept, actorId: activeUser.id });
      onUpdate(updated);
      setEditing(false);
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const handleDelete = async () => {
    if (!confirm(`Remove ${user.name}? This cannot be undone.`)) return;
    setBusy(true); setErr(null);
    try {
      await api.deleteUser(user.id, activeUser.id);
      onDelete(user.id);
    } catch (e) { setErr(e.message); setBusy(false); }
  };

  const deptColor = DEPT_COLOR[user.department] || 'hsl(220 15% 45%)';

  const inputStyle = {
    padding: '4px 8px', borderRadius: 6, fontSize: 11,
    background: 'hsl(220 14% 14%)', border: '1px solid hsl(220 14% 26%)',
    color: 'hsl(220 15% 82%)', outline: 'none',
  };

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10,
      padding: '10px 14px', borderRadius: 10,
      background: isSelf ? 'hsl(185 65% 30% / 0.07)' : 'hsl(220 14% 9%)',
      border: `1px solid ${isSelf ? 'hsl(185 65% 40% / 0.25)' : 'hsl(220 14% 16%)'}`,
      marginBottom: 6,
    }}>
      {/* Avatar */}
      <div style={{
        width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
        background: `${ROLE_META[user.role]?.color || 'hsl(220 15% 40%)'}22`,
        border: `1.5px solid ${ROLE_META[user.role]?.color || 'hsl(220 15% 40%)'}44`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 13, fontWeight: 700, color: ROLE_META[user.role]?.color,
      }}>
        {user.name.slice(0, 2).toUpperCase()}
      </div>

      {/* Info / Edit */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'hsl(220 15% 88%)', display: 'flex', alignItems: 'center', gap: 6 }}>
          {user.name}
          {isSelf && <span style={{ fontSize: 9, color: 'hsl(185 65% 55%)', background: 'hsl(185 65% 35% / 0.15)', padding: '1px 5px', borderRadius: 3 }}>YOU</span>}
        </div>
        <div style={{ fontSize: 10, color: 'hsl(220 15% 38%)', fontFamily: 'var(--font-mono)', marginTop: 1 }}>
          {user.id}
        </div>
        {editing ? (
          <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <select value={role} onChange={e => setRole(e.target.value)} style={inputStyle}>
              {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
            <select value={dept} onChange={e => setDept(e.target.value)} style={inputStyle}>
              {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
            <button className="btn btn-primary" onClick={handleSave} disabled={busy} style={{ fontSize: 10, padding: '3px 10px' }}>
              {busy ? '⟳' : '✓ Save'}
            </button>
            <button className="btn btn-ghost" onClick={() => { setEditing(false); setRole(user.role); setDept(user.department); }} style={{ fontSize: 10, padding: '3px 8px' }}>
              ✕
            </button>
            {err && <span style={{ fontSize: 10, color: 'hsl(0 70% 60%)' }}>⚠ {err}</span>}
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 6, marginTop: 5, alignItems: 'center' }}>
            <RoleBadge role={user.role} />
            <span style={{ fontSize: 10, color: deptColor, background: `${deptColor}18`, padding: '1px 6px', borderRadius: 4 }}>
              {user.department}
            </span>
          </div>
        )}
      </div>

      {/* Actions — ADMIN only, can't edit/delete self via same row (except role change) */}
      {!editing && !isSelf && (
        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
          <button
            onClick={() => setEditing(true)}
            style={{ background: 'hsl(220 14% 16%)', border: '1px solid hsl(220 14% 24%)', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', color: 'hsl(220 15% 60%)', fontSize: 11 }}
          >✎ Edit</button>
          <button
            onClick={handleDelete} disabled={busy}
            style={{ background: 'hsl(0 70% 48% / 0.1)', border: '1px solid hsl(0 70% 48% / 0.3)', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', color: 'hsl(0 70% 60%)', fontSize: 11 }}
          >🗑</button>
        </div>
      )}
      {!editing && isSelf && (
        <button
          onClick={() => setEditing(true)}
          style={{ background: 'hsl(220 14% 16%)', border: '1px solid hsl(220 14% 24%)', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', color: 'hsl(220 15% 60%)', fontSize: 11, flexShrink: 0 }}
        >✎ Edit Dept</button>
      )}
    </div>
  );
}

export function UserManagementPanel({ users: initialUsers, activeUser, onClose, onUsersChange }) {
  const [users, setUsers] = useState(initialUsers);

  const handleCreated = (newUser) => {
    const updated = [...users, newUser].sort((a, b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name));
    setUsers(updated);
    onUsersChange(updated);
  };

  const handleUpdate = (updatedUser) => {
    const updated = users.map(u => u.id === updatedUser.id ? updatedUser : u);
    setUsers(updated);
    onUsersChange(updated);
  };

  const handleDelete = (userId) => {
    const updated = users.filter(u => u.id !== userId);
    setUsers(updated);
    onUsersChange(updated);
  };

  const grouped = ROLES.reduce((acc, role) => {
    acc[role] = users.filter(u => u.role === role);
    return acc;
  }, {});

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 1000,
      background: 'hsl(220 20% 4% / 0.88)', backdropFilter: 'blur(8px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
    }} onClick={onClose}>
      <div
        className="glass-bright"
        style={{ width: '100%', maxWidth: 700, maxHeight: '85vh', display: 'flex', flexDirection: 'column', borderRadius: 16 }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ padding: '20px 24px 0', flexShrink: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
            <div>
              <div style={{ fontSize: 17, fontWeight: 700 }}>👥 User Management</div>
              <div style={{ fontSize: 12, color: 'hsl(220 15% 45%)', marginTop: 2 }}>
                ADMIN-only · {users.length} user{users.length !== 1 ? 's' : ''} in organisation
              </div>
            </div>
            <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'hsl(220 15% 50%)', fontSize: 18 }}>✕</button>
          </div>

          {/* Role legend */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 16 }}>
            {ROLES.map(r => {
              const m = ROLE_META[r];
              return (
                <div key={r} style={{ padding: '8px 10px', borderRadius: 8, background: m.bg, border: `1px solid ${m.color}25` }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: m.color, marginBottom: 3 }}>{r}</div>
                  <div style={{ fontSize: 9, color: 'hsl(220 15% 50%)', lineHeight: 1.35 }}>{m.desc}</div>
                </div>
              );
            })}
          </div>

          <AddUserForm activeUser={activeUser} onCreated={handleCreated} />
        </div>

        {/* User list — scrollable */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '0 24px 20px' }}>
          {ROLES.map(role => {
            const roleUsers = grouped[role];
            if (!roleUsers.length) return null;
            const m = ROLE_META[role];
            return (
              <div key={role} style={{ marginBottom: 16 }}>
                <div style={{
                  fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em',
                  color: m.color, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8,
                }}>
                  <div style={{ flex: 1, height: 1, background: `${m.color}30` }} />
                  {role} · {roleUsers.length}
                  <div style={{ flex: 1, height: 1, background: `${m.color}30` }} />
                </div>
                {roleUsers.map(u => (
                  <UserRow
                    key={u.id}
                    user={u}
                    activeUser={activeUser}
                    onUpdate={handleUpdate}
                    onDelete={handleDelete}
                  />
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
