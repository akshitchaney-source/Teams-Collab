import React from 'react';
import { Activity } from 'lucide-react';

export default function ActivityLog({ log }) {
  const formatTime = (isoString) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    return date.toLocaleTimeString(undefined, { 
      hour: '2-digit', 
      minute: '2-digit', 
      second: '2-digit' 
    });
  };

  return (
    <div className="sidebar-section">
      <div className="sidebar-section-title">
        <Activity size={16} />
        <span>Activity Log</span>
      </div>
      
      <div className="activity-list">
        {log.map((entry, idx) => (
          <div key={idx} className="activity-item">
            <span>
              <strong style={{ color: 'var(--text-primary)' }}>{entry.user}</strong>{' '}
              {entry.action}
            </span>
            <span className="activity-time">
              {formatTime(entry.timestamp)}
            </span>
          </div>
        ))}

        {log.length === 0 && (
          <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>No activities logged yet.</p>
        )}
      </div>
    </div>
  );
}
