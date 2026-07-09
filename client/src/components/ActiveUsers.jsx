import React from 'react';

export default function ActiveUsers({ users, currentUserId }) {
  return (
    <div className="sidebar-section">
      <div className="sidebar-section-title">Active Editors</div>
      <div className="user-list">
        {users.map(u => {
          const isSelf = u.id === currentUserId;
          const isTyping = u.status === 'Typing...';
          return (
            <div key={u.id} className="user-item">
              <div className="user-item-left">
                <div 
                  className="avatar" 
                  style={{ backgroundColor: u.color }}
                >
                  {u.username.substring(0, 2)}
                </div>
                <div>
                  <span style={{ fontWeight: 500 }}>
                    {u.username} {isSelf && <span style={{ color: 'var(--text-muted)', fontSize: '12px' }}>(you)</span>}
                  </span>
                </div>
              </div>

              <span className={`user-status ${isTyping ? 'typing' : ''}`}>
                {u.status || 'Active'}
              </span>
            </div>
          );
        })}

        {users.length === 0 && (
          <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>No other users connected.</p>
        )}
      </div>
    </div>
  );
}
