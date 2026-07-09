import React from 'react';
import { History, RotateCcw } from 'lucide-react';

export default function VersionHistory({ versions, onRestore }) {
  const formatDate = (isoString) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    return date.toLocaleTimeString(undefined, { 
      hour: '2-digit', 
      minute: '2-digit',
      second: '2-digit'
    }) + ' - ' + date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric'
    });
  };

  return (
    <div className="sidebar-section">
      <div className="sidebar-section-title">
        <History size={16} />
        <span>Revision History</span>
      </div>
      
      <div className="version-list">
        {versions.map((v) => (
          <div key={v.id} className="version-item">
            <div className="version-item-header">
              <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                Version v{v.version}
              </span>
              <button 
                className="restore-btn" 
                onClick={() => onRestore(v.version)}
                title="Restore this version"
                style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
              >
                <RotateCcw size={10} />
                Restore
              </button>
            </div>
            
            <div style={{ color: 'var(--text-secondary)', fontSize: '11px' }}>
              By: <span style={{ color: 'var(--text-primary)' }}>{v.updatedBy || 'Auto-Save'}</span>
            </div>
            
            <div style={{ color: 'var(--text-muted)', fontSize: '10px' }}>
              {formatDate(v.created_at)}
            </div>
          </div>
        ))}

        {versions.length === 0 && (
          <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>No version snapshots saved yet.</p>
        )}
      </div>
    </div>
  );
}
