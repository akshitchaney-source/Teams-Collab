import React, { useState, useEffect, useRef } from 'react';
import { 
  ArrowLeft, 
  Users, 
  History, 
  Activity, 
  Loader2, 
  AlertCircle,
  CheckCircle,
  FileText
} from 'lucide-react';
import { initSocket } from '../socket';
import CollaborativeEditor from './CollaborativeEditor';
import ActiveUsers from './ActiveUsers';
import VersionHistory from './VersionHistory';
import ActivityLog from './ActivityLog';

export default function EditorSpace({ user, token, docId, onCloseDoc }) {
  const [docState, setDocState] = useState(null);
  const [activeUsers, setActiveUsers] = useState([]);
  const [activityLog, setActivityLog] = useState([]);
  const [versions, setVersions] = useState([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  
  const [sidebarTab, setSidebarTab] = useState('details'); // 'details' | 'history' | 'activity'
  
  const socketRef = useRef(null);

  useEffect(() => {
    // 1. Fetch versions history via REST
    fetchVersionHistory();

    // 2. Initialize socket
    const socket = initSocket();
    socketRef.current = socket;

    socket.connect();

    socket.on('connect', () => {
      socket.emit('join-document', { documentId: docId, token });
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('init-state', ({ content, version, title, users }) => {
      setDocState({ content, version, title });
      setActiveUsers(users);
      setConnected(true);
      setError('');
    });

    socket.on('title-updated', ({ title }) => {
      setDocState(prev => prev ? { ...prev, title } : null);
    });

    socket.on('room-users', (users) => {
      setActiveUsers(users);
    });

    socket.on('activity-log', (logEntry) => {
      setActivityLog(prev => [logEntry, ...prev].slice(0, 50)); // Keep last 50
    });

    socket.on('version-created', (newVersion) => {
      setVersions(prev => [newVersion, ...prev]);
    });

    socket.on('error', (errMsg) => {
      setError(errMsg);
    });

    return () => {
      if (socketRef.current) {
        socketRef.current.emit('leave-document');
        socketRef.current.disconnect();
      }
    };
  }, [docId, token]);

  const fetchVersionHistory = async () => {
    try {
      const response = await fetch(`/api/documents/${docId}/versions`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (response.ok) {
        const data = await response.json();
        setVersions(data);
      }
    } catch (err) {
      console.error('Error fetching versions:', err);
    }
  };

  const handleTitleChange = (e) => {
    const newTitle = e.target.value;
    setDocState(prev => prev ? { ...prev, title: newTitle } : null);

    if (socketRef.current) {
      socketRef.current.emit('update-title', { 
        documentId: docId, 
        title: newTitle 
      });
    }
  };

  const handleRestoreVersion = async (versionNumber) => {
    if (!window.confirm(`Are you sure you want to restore the document content to version v${versionNumber}?`)) {
      return;
    }

    try {
      const response = await fetch(`/api/documents/${docId}/restore/${versionNumber}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      const data = await response.json();

      if (response.ok && data.document) {
        // Direct socket reload command or state update can be handled
        // For simplicity, force page reload of initial content, or notify room to sync-pull
        // Let's reload docState and notify database. We can tell others to refresh:
        alert('Document restored successfully! Reloading...');
        window.location.reload(); // Quick reset
      } else {
        alert(data.error || 'Failed to restore version');
      }
    } catch (err) {
      console.error(err);
      alert('Error restoring version');
    }
  };

  if (error) {
    return (
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100vh',
        gap: '16px',
        backgroundColor: '#0a0e17',
        color: '#f3f4f6',
        padding: '24px',
        textAlign: 'center'
      }}>
        <AlertCircle size={40} color="#f43f5e" />
        <h2>Error Loading Document</h2>
        <p style={{ color: '#9ca3af', maxWidth: '400px' }}>{error}</p>
        <button className="cancel-btn" onClick={onCloseDoc} style={{ marginTop: '12px' }}>
          Back to Dashboard
        </button>
      </div>
    );
  }

  if (!docState) {
    return (
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100vh',
        gap: '16px',
        backgroundColor: '#0a0e17',
        color: '#f3f4f6'
      }}>
        <Loader2 className="animate-spin" size={40} color="#8b5cf6" />
        <p style={{ fontSize: '15px', color: '#9ca3af' }}>Connecting to document server...</p>
      </div>
    );
  }

  return (
    <div className="workspace-container">
      {/* Workspace Header */}
      <header className="workspace-header">
        <div className="header-left">
          <button className="back-btn" onClick={onCloseDoc} title="Back to Dashboard">
            <ArrowLeft size={16} />
          </button>
          
          <div className="title-input-wrapper">
            <input
              type="text"
              value={docState.title}
              onChange={handleTitleChange}
              className="doc-title-input"
              maxLength={50}
              placeholder="Untitled Document"
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {connected ? (
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: '#10b981' }}>
                <CheckCircle size={12} />
                Live Sync Active
              </span>
            ) : (
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: '#f59e0b' }}>
                <Loader2 size={12} className="animate-spin" />
                Connecting...
              </span>
            )}
          </div>
        </div>

        <div className="header-right">
          {/* Render circular avatar pills of other editors */}
          <div style={{ display: 'flex', alignItems: 'center', marginRight: '12px' }}>
            {activeUsers.slice(0, 4).map((u, i) => (
              <div
                key={u.id}
                title={`${u.username} (${u.status})`}
                className="avatar"
                style={{
                  backgroundColor: u.color,
                  border: '2px solid #101626',
                  marginLeft: i === 0 ? 0 : '-10px',
                  width: '26px',
                  height: '26px',
                  fontSize: '10px',
                  zIndex: 10 - i
                }}
              >
                {u.username.substring(0, 2)}
              </div>
            ))}
            {activeUsers.length > 4 && (
              <div 
                className="avatar"
                style={{
                  backgroundColor: '#374151',
                  border: '2px solid #101626',
                  marginLeft: '-10px',
                  width: '26px',
                  height: '26px',
                  fontSize: '10px',
                  zIndex: 5
                }}
              >
                +{activeUsers.length - 4}
              </div>
            )}
          </div>
          <span className="theme-badge">Workspace</span>
        </div>
      </header>

      {/* Editor Space */}
      <main className="editor-main">
        <CollaborativeEditor 
          socket={socketRef.current} 
          docId={docId} 
          initialContent={docState.content} 
          initialVersion={docState.version} 
          user={user} 
        />
      </main>

      {/* Right Sidebar */}
      <aside className="workspace-sidebar">
        {/* Navigation Tabs */}
        <div style={{ 
          display: 'flex', 
          borderBottom: '1px solid var(--border-color)', 
          background: 'rgba(0,0,0,0.1)'
        }}>
          <button 
            style={{
              flex: 1,
              padding: '12px',
              background: sidebarTab === 'details' ? 'transparent' : 'rgba(0,0,0,0.2)',
              border: 'none',
              borderBottom: sidebarTab === 'details' ? '2px solid var(--primary)' : 'none',
              color: sidebarTab === 'details' ? 'var(--text-primary)' : 'var(--text-secondary)',
              fontWeight: sidebarTab === 'details' ? '600' : '400',
              cursor: 'pointer',
              fontSize: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
            onClick={() => setSidebarTab('details')}
          >
            <Users size={14} />
            Users ({activeUsers.length})
          </button>
          
          <button 
            style={{
              flex: 1,
              padding: '12px',
              background: sidebarTab === 'history' ? 'transparent' : 'rgba(0,0,0,0.2)',
              border: 'none',
              borderBottom: sidebarTab === 'history' ? '2px solid var(--primary)' : 'none',
              color: sidebarTab === 'history' ? 'var(--text-primary)' : 'var(--text-secondary)',
              fontWeight: sidebarTab === 'history' ? '600' : '400',
              cursor: 'pointer',
              fontSize: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
            onClick={() => setSidebarTab('history')}
          >
            <History size={14} />
            History ({versions.length})
          </button>

          <button 
            style={{
              flex: 1,
              padding: '12px',
              background: sidebarTab === 'activity' ? 'transparent' : 'rgba(0,0,0,0.2)',
              border: 'none',
              borderBottom: sidebarTab === 'activity' ? '2px solid var(--primary)' : 'none',
              color: sidebarTab === 'activity' ? 'var(--text-primary)' : 'var(--text-secondary)',
              fontWeight: sidebarTab === 'activity' ? '600' : '400',
              cursor: 'pointer',
              fontSize: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
            onClick={() => setSidebarTab('activity')}
          >
            <Activity size={14} />
            Log
          </button>
        </div>

        {/* Tab Panel */}
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {sidebarTab === 'details' && (
            <ActiveUsers users={activeUsers} currentUserId={user.id} />
          )}

          {sidebarTab === 'history' && (
            <VersionHistory versions={versions} onRestore={handleRestoreVersion} />
          )}

          {sidebarTab === 'activity' && (
            <ActivityLog log={activityLog} />
          )}
        </div>
      </aside>
    </div>
  );
}
