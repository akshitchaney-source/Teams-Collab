import React, { useState, useEffect } from 'react';
import { 
  Plus, 
  Search, 
  FileText, 
  Trash2, 
  LogOut, 
  User, 
  Clock, 
  Loader2, 
  AlertCircle 
} from 'lucide-react';

export default function Dashboard({ user, onOpenDoc, onLogout, token }) {
  const [documents, setDocuments] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchDocuments();
  }, []);

  const fetchDocuments = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/documents', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await response.json();
      if (response.ok) {
        setDocuments(data);
      } else {
        setError('Failed to load documents');
      }
    } catch (err) {
      console.error(err);
      setError('Connection error loading documents');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateDocument = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    setSubmitting(true);
    try {
      const response = await fetch('/api/documents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ title: newTitle })
      });

      const data = await response.json();

      if (response.ok && data.id) {
        setShowModal(false);
        setNewTitle('');
        onOpenDoc(data.id);
      } else {
        setError(data.error || 'Failed to create document');
      }
    } catch (err) {
      console.error(err);
      setError('Connection error while creating document');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteDocument = async (docId, e) => {
    e.stopPropagation(); // Avoid triggering open document
    if (!window.confirm('Are you sure you want to delete this document and all its version history?')) {
      return;
    }

    try {
      const response = await fetch(`/api/documents/${docId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      const data = await response.json();

      if (response.ok) {
        setDocuments(documents.filter(doc => doc.id !== docId));
      } else {
        alert(data.error || 'Failed to delete document');
      }
    } catch (err) {
      console.error(err);
      alert('Connection error deleting document');
    }
  };

  const filteredDocs = documents.filter(doc => 
    doc.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const formatDate = (isoString) => {
    if (!isoString) return 'Never';
    const date = new Date(isoString);
    return date.toLocaleDateString(undefined, { 
      month: 'short', 
      day: 'numeric', 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  return (
    <div className="dashboard-wrapper">
      {/* Navbar */}
      <nav className="navbar">
        <div className="nav-brand">
          <FileText size={24} color="#8b5cf6" />
          <span>Teams Collab</span>
        </div>
        <div className="nav-user">
          <div className="user-badge">
            <User size={14} />
            <span>{user.username}</span>
          </div>
          <button className="logout-btn" onClick={onLogout}>
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      </nav>

      {/* Hero Welcome banner */}
      <div className="dashboard-hero">
        <div className="hero-content">
          <h1>Welcome, {user.username}!</h1>
          <p>Create a document or pick an existing one to collaborate in real-time.</p>
        </div>
        <button className="create-btn" onClick={() => setShowModal(true)}>
          <Plus size={18} />
          <span>New Document</span>
        </button>
      </div>

      {error && (
        <div className="error-message" style={{ maxWidth: '100%' }}>
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* Toolbar */}
      <div className="dashboard-actions">
        <div className="search-wrapper">
          <Search className="search-icon" size={16} />
          <input
            type="text"
            className="search-input"
            placeholder="Search documents..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Documents list */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '60px' }}>
          <Loader2 className="animate-spin" size={32} color="#8b5cf6" />
        </div>
      ) : filteredDocs.length > 0 ? (
        <div className="doc-grid">
          {filteredDocs.map(doc => {
            const isOwner = doc.ownerId === user.id;
            return (
              <div 
                key={doc.id} 
                className="doc-card" 
                onClick={() => onOpenDoc(doc.id)}
              >
                <div className="doc-info">
                  <div className="doc-title" title={doc.title}>{doc.title}</div>
                  <div className="doc-meta">
                    <Clock size={12} />
                    <span>Edited {formatDate(doc.updated_at)}</span>
                  </div>
                </div>

                <div className="doc-actions">
                  <span className="user-badge" style={{ fontSize: '10px', padding: '3px 8px' }}>
                    {isOwner ? 'Owner' : 'Collaborator'}
                  </span>
                  {isOwner && (
                    <button 
                      className="delete-doc-btn" 
                      onClick={(e) => handleDeleteDocument(doc.id, e)}
                      title="Delete document"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="empty-state">
          <FileText className="empty-icon" size={48} />
          <h3>No documents found</h3>
          <p style={{ marginTop: '8px', fontSize: '14px' }}>
            {searchQuery ? 'Try a different search query' : 'Create your first document to get started'}
          </p>
        </div>
      )}

      {/* Create Modal */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h3 className="modal-title">Create New Document</h3>
            <form onSubmit={handleCreateDocument}>
              <div className="form-group">
                <label className="form-label" htmlFor="doc-title-input">Document Title</label>
                <input
                  id="doc-title-input"
                  type="text"
                  className="form-input"
                  placeholder="e.g. Project Notes, API Specification"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  disabled={submitting}
                  autoFocus
                  required
                />
              </div>

              <div className="modal-actions">
                <button 
                  type="button" 
                  className="cancel-btn" 
                  onClick={() => { setShowModal(false); setNewTitle(''); }}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="auth-btn" 
                  style={{ width: 'auto', marginTop: 0, paddingLeft: '24px', paddingRight: '24px' }}
                  disabled={submitting || !newTitle.trim()}
                >
                  {submitting ? 'Creating...' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
