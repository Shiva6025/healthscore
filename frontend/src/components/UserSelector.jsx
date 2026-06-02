import { useState, useRef, useEffect } from 'react';

/** UserSelector — header bar with user avatar switcher */
export function UserSelector({ users, activeUser, onSelect, unreadCount, onManageUsers }) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const roleColors = {
    ADMIN: 'hsl(0 80% 58%)',
    HOD: 'hsl(185 65% 45%)',
    EDITOR: 'hsl(145 65% 48%)',
    VIEWER: 'hsl(215 40% 55%)',
  };

  const roleLabels = {
    ADMIN: 'Administrator',
    HOD: 'Head of Department',
    EDITOR: 'Editor',
    VIEWER: 'Viewer',
  };

  const renderUser = (user, isActive = false) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <span style={{
        width: 24, height: 24, borderRadius: '50%',
        background: `${roleColors[user.role] || 'hsl(185 65% 45%)'}33`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 10, fontWeight: 700,
        color: roleColors[user.role] || 'hsl(185 65% 65%)',
        flexShrink: 0,
      }}>
        {user.name.split(' ').map(p => p[0]).join('').slice(0, 2)}
      </span>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
        <span style={{ fontSize: 13, fontWeight: isActive ? 600 : 500, color: isActive ? (roleColors[user.role] || 'hsl(185 65% 65%)') : 'hsl(220 15% 80%)' }}>
          {user.name}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 1 }}>
          <span style={{
            fontSize: 9, padding: '1px 5px', borderRadius: 4,
            background: 'hsl(220 14% 22%)',
            color: 'hsl(220 15% 50%)',
          }}>{user.role}</span>
          <span style={{ fontSize: 10, color: 'hsl(220 15% 40%)' }}>{user.department}</span>
        </div>
      </div>
    </div>
  );

  return (
    <header className="glass-bright" style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '12px 24px',
      borderRadius: '0',
      borderLeft: 'none',
      borderRight: 'none',
      borderTop: 'none',
      borderBottom: '1px solid hsl(220 20% 22% / 0.6)',
      position: 'sticky',
      top: 0,
      zIndex: 50,
      backdropFilter: 'blur(24px)',
      background: 'hsl(220 20% 7% / 0.92)',
    }}>
      {/* Brand */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{
          width: 32, height: 32, borderRadius: 10,
          background: 'linear-gradient(135deg, hsl(185 65% 38%), hsl(185 65% 25%))',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 14, fontWeight: 800, color: 'white', flexShrink: 0,
          boxShadow: '0 2px 12px hsl(185 65% 35% / 0.4)',
        }}>B</div>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'hsl(185 65% 65%)' }}>BRAHMO</div>
          <div style={{ fontSize: 10, color: 'hsl(220 15% 50%)', marginTop: -1 }}>Governance Engine</div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>

        {/* Manage Users — visible only to ADMIN */}
        {activeUser?.role === 'ADMIN' && onManageUsers && (
          <button
            onClick={onManageUsers}
            title="Manage users and roles"
            style={{
              padding: '8px 14px', borderRadius: 10, cursor: 'pointer',
              border: '1px solid hsl(260 65% 50% / 0.4)',
              background: 'hsl(260 65% 40% / 0.1)',
              color: 'hsl(260 65% 70%)', fontSize: 12, fontWeight: 600,
              display: 'flex', alignItems: 'center', gap: 6,
              transition: 'all 0.18s ease',
            }}
          >
            👥 Manage Users
          </button>
        )}
        {/* User selector Dropdown */}
        <div ref={dropdownRef} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          {/* <span style={{ fontSize: 11, color: 'hsl(220 15% 45%)', marginRight: 10 }}>Active User:</span> */}

          <button
            onClick={() => setIsOpen(!isOpen)}
            style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '6px 12px', borderRadius: 12,
              background: 'hsl(220 14% 14% / 0.7)',
              border: `1.5px solid ${activeUser ? (roleColors[activeUser.role] || 'hsl(185 65% 45%)') : 'hsl(220 14% 22%)'}`,
              cursor: 'pointer', transition: 'all 0.18s ease',
            }}
          >
            {activeUser ? renderUser(activeUser, true) : <span style={{ color: 'hsl(220 15% 50%)' }}>Select User</span>}
            <span style={{ fontSize: 10, color: 'hsl(220 15% 40%)', marginLeft: 4 }}>▼</span>
          </button>

          {isOpen && (
            <div style={{
              position: 'absolute', top: '100%', right: 0, marginTop: 8,
              background: 'hsl(220 18% 10%)', border: '1px solid hsl(220 14% 22%)',
              borderRadius: 12, padding: '8px 0', minWidth: 220,
              boxShadow: '0 8px 32px hsl(0 0% 0% / 0.6)',
              zIndex: 100, maxHeight: '70vh', overflowY: 'auto'
            }}>
              <div style={{ padding: '4px 16px 8px', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: 'hsl(220 15% 40%)', letterSpacing: '0.05em' }}>
                Switch User
              </div>
              {users.map(user => (
                <button
                  key={user.id}
                  onClick={() => { onSelect(user); setIsOpen(false); }}
                  style={{
                    display: 'flex', width: '100%', padding: '8px 16px',
                    background: activeUser?.id === user.id ? 'hsl(185 65% 45% / 0.1)' : 'transparent',
                    border: 'none', cursor: 'pointer', textAlign: 'left',
                    transition: 'background 0.1s'
                  }}
                  onMouseOver={(e) => {
                    if (activeUser?.id !== user.id) e.currentTarget.style.background = 'hsl(220 14% 16%)';
                  }}
                  onMouseOut={(e) => {
                    if (activeUser?.id !== user.id) e.currentTarget.style.background = 'transparent';
                  }}
                >
                  {renderUser(user, activeUser?.id === user.id)}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Alert badge */}
        {unreadCount > 0 && (
          <div style={{
            background: 'hsl(0 80% 58%)', color: 'white',
            borderRadius: 999, fontSize: 11, fontWeight: 700,
            padding: '2px 8px', minWidth: 22, textAlign: 'center',
            animation: 'pulse-glow 2s ease-in-out infinite',
          }}>
            {unreadCount}
          </div>
        )}
      </div>
    </header>
  );
}
