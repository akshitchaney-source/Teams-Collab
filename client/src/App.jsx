import React, { useState, useEffect } from 'react';
import Login from './components/Login';
import Register from './components/Register';
import Dashboard from './components/Dashboard';
import EditorSpace from './components/EditorSpace';
import { Loader2 } from 'lucide-react';

export default function App() {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [screen, setScreen] = useState('login'); // 'login' | 'register' | 'dashboard' | 'editor'
  const [currentDocId, setCurrentDocId] = useState(null);
  const [loading, setLoading] = useState(true);

  // Check for stored token on mount
  useEffect(() => {
    const storedToken = localStorage.getItem('collab_token');
    if (storedToken) {
      verifyToken(storedToken);
    } else {
      setLoading(false);
    }
  }, []);

  const verifyToken = async (storedToken) => {
    try {
      const response = await fetch('/api/auth/me', {
        headers: {
          'Authorization': `Bearer ${storedToken}`
        }
      });
      const data = await response.json();
      
      if (response.ok && data.user) {
        setUser(data.user);
        setToken(storedToken);
        setScreen('dashboard');
      } else {
        localStorage.removeItem('collab_token');
      }
    } catch (err) {
      console.error('Session validation error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = (userData, tokenVal) => {
    localStorage.setItem('collab_token', tokenVal);
    setUser(userData);
    setToken(tokenVal);
    setScreen('dashboard');
  };

  const handleRegister = (userData, tokenVal) => {
    localStorage.setItem('collab_token', tokenVal);
    setUser(userData);
    setToken(tokenVal);
    setScreen('dashboard');
  };

  const handleLogout = () => {
    localStorage.removeItem('collab_token');
    setUser(null);
    setToken(null);
    setScreen('login');
    setCurrentDocId(null);
  };

  const openDocument = (docId) => {
    setCurrentDocId(docId);
    setScreen('editor');
  };

  const closeDocument = () => {
    setCurrentDocId(null);
    setScreen('dashboard');
  };

  if (loading) {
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
        <p style={{ fontSize: '15px', color: '#9ca3af', fontFamily: 'sans-serif' }}>Initializing workspace...</p>
      </div>
    );
  }

  return (
    <div className="app-container">
      {screen === 'login' && (
        <Login onLogin={handleLogin} onToggle={() => setScreen('register')} />
      )}
      {screen === 'register' && (
        <Register onRegister={handleRegister} onToggle={() => setScreen('login')} />
      )}
      {screen === 'dashboard' && (
        <Dashboard 
          user={user} 
          onOpenDoc={openDocument} 
          onLogout={handleLogout} 
          token={token} 
        />
      )}
      {screen === 'editor' && (
        <EditorSpace 
          user={user} 
          token={token} 
          docId={currentDocId} 
          onCloseDoc={closeDocument} 
        />
      )}
    </div>
  );
}
