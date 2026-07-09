const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');
const jwt = require('jsonwebtoken');
const DiffMatchPatch = require('diff-match-patch');

const db = require('./database');
const { router: authRouter, JWT_SECRET } = require('./auth');
const documentsRouter = require('./documents');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*', // In development, allow all origins
    methods: ['GET', 'POST', 'DELETE']
  }
});

const dmp = new DiffMatchPatch();

app.use(cors());
app.use(express.json());

// API Routes
app.use('/api/auth', authRouter);
app.use('/api/documents', documentsRouter);

// Basic health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'healthy', database: db.constructor.name });
});

// Socket.io Real-Time Namespace
const activeUsers = {}; // documentId -> array of user objects
const activeDocVersions = {}; // documentId -> { lastSavedContent, timer }

// Assign a random color for each user cursor
const COLORS = [
  '#f43f5e', // Rose
  '#ec4899', // Pink
  '#d946ef', // Fuchsia
  '#a855f7', // Purple
  '#6366f1', // Indigo
  '#3b82f6', // Blue
  '#0ea5e9', // Sky
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#f97316'  // Orange
];

io.on('connection', (socket) => {
  let currentDocId = null;
  let currentUser = null;

  socket.on('join-document', async ({ documentId, token }) => {
    try {
      // Verify token
      const decoded = jwt.verify(token, JWT_SECRET);
      const user = await db.getUserById(decoded.id);
      if (!user) {
        return socket.emit('error', 'User not found');
      }

      currentDocId = documentId;
      currentUser = {
        id: user.id,
        username: user.username,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        cursor: 0,
        status: 'Active'
      };

      socket.join(documentId);

      // Track active users
      if (!activeUsers[documentId]) {
        activeUsers[documentId] = [];
      }
      // Remove any existing sessions for this user in this document
      activeUsers[documentId] = activeUsers[documentId].filter(u => u.id !== user.id);
      activeUsers[documentId].push(currentUser);

      // Get latest document state
      const doc = await db.getDocument(documentId);
      if (!doc) {
        return socket.emit('error', 'Document not found');
      }

      // Send initial document state and room details to user
      socket.emit('init-state', {
        content: doc.content,
        version: doc.version,
        title: doc.title,
        color: currentUser.color,
        users: activeUsers[documentId]
      });

      // Broadcast to other users in document that a new user joined
      socket.to(documentId).emit('user-joined', currentUser);
      io.to(documentId).emit('room-users', activeUsers[documentId]);

      // Activity log broadcast
      io.to(documentId).emit('activity-log', {
        user: user.username,
        action: 'joined',
        timestamp: new Date().toISOString()
      });

      // Initialize periodic snapshots for this document if not already running
      initDocSnapshotTimer(documentId, doc.content);

    } catch (err) {
      console.error('Socket join-document error:', err);
      socket.emit('error', 'Authentication failed');
    }
  });

  // Handle character edits (patching)
  socket.on('edit-document', async ({ documentId, patches, version }) => {
    if (!currentDocId || currentDocId !== documentId || !currentUser) return;

    try {
      const doc = await db.getDocument(documentId);
      if (!doc) return;

      // Apply patches using Diff-Match-Patch
      // dmp.patch_apply returns [newText, resultsArray]
      const [newContent, results] = dmp.patch_apply(patches, doc.content);
      
      const success = results.every(res => res === true);
      const nextVersion = doc.version + 1;

      // Update the DB
      await db.updateDocument(documentId, newContent, nextVersion);

      // Send Ack to editor with server-decided version
      socket.emit('edit-ack', { version: nextVersion });

      // Broadcast update to all other editors
      socket.to(documentId).emit('document-updated', {
        patches,
        version: nextVersion,
        user: { id: currentUser.id, username: currentUser.username }
      });

    } catch (err) {
      console.error('Error applying patches:', err);
      socket.emit('sync-error', 'State out of sync. Reloading document.');
    }
  });

  // Handle title updates
  socket.on('update-title', async ({ documentId, title }) => {
    if (!currentDocId || currentDocId !== documentId || !currentUser) return;

    try {
      await db.updateDocumentTitle(documentId, title);
      socket.to(documentId).emit('title-updated', { title });
      io.to(documentId).emit('activity-log', {
        user: currentUser.username,
        action: `changed title to "${title}"`,
        timestamp: new Date().toISOString()
      });
    } catch (err) {
      console.error('Error updating title:', err);
    }
  });

  // Handle live cursor tracking
  socket.on('cursor-move', ({ documentId, cursor }) => {
    if (!currentDocId || currentDocId !== documentId || !currentUser) return;

    currentUser.cursor = cursor;
    currentUser.status = 'Active';

    // Broadcast cursor update to everyone else
    socket.to(documentId).emit('cursor-updated', {
      userId: currentUser.id,
      username: currentUser.username,
      color: currentUser.color,
      cursor
    });
  });

  // Handle status tracking (typing, idle)
  socket.on('status-change', ({ documentId, status }) => {
    if (!currentDocId || currentDocId !== documentId || !currentUser) return;

    currentUser.status = status;
    socket.to(documentId).emit('status-updated', {
      userId: currentUser.id,
      status
    });
  });

  // Handle document level leave
  socket.on('leave-document', () => {
    handleLeave();
  });

  socket.on('disconnect', () => {
    handleLeave();
  });

  function handleLeave() {
    if (currentDocId && currentUser) {
      socket.leave(currentDocId);

      // Remove from active users list
      if (activeUsers[currentDocId]) {
        activeUsers[currentDocId] = activeUsers[currentDocId].filter(u => u.id !== currentUser.id);
        
        io.to(currentDocId).emit('room-users', activeUsers[currentDocId]);
        socket.to(currentDocId).emit('user-left', currentUser.id);

        io.to(currentDocId).emit('activity-log', {
          user: currentUser.username,
          action: 'left',
          timestamp: new Date().toISOString()
        });

        // Clean up activeUsers key if empty
        if (activeUsers[currentDocId].length === 0) {
          delete activeUsers[currentDocId];
          clearDocSnapshotTimer(currentDocId);
        }
      }

      currentDocId = null;
      currentUser = null;
    }
  }
});

// Periodic Version Snapshot Controller
function initDocSnapshotTimer(documentId, initialContent) {
  if (activeDocVersions[documentId]) return;

  activeDocVersions[documentId] = {
    lastSavedContent: initialContent,
    timer: setInterval(async () => {
      try {
        const doc = await db.getDocument(documentId);
        if (!doc) {
          clearDocSnapshotTimer(documentId);
          return;
        }

        // Only save snapshot if content actually changed since last snapshot
        if (doc.content !== activeDocVersions[documentId].lastSavedContent) {
          // Find who edited it last (take first user in list for simplicity or label as Auto-Save)
          const editors = activeUsers[documentId] || [];
          const editorNames = editors.map(e => e.username).join(', ') || 'Auto-Save';

          await db.createVersion(documentId, doc.version, doc.content, editorNames);
          activeDocVersions[documentId].lastSavedContent = doc.content;

          // Notify clients that a new version snapshot is available
          io.to(documentId).emit('version-created', {
            version: doc.version,
            updatedBy: editorNames,
            created_at: new Date().toISOString()
          });
        }
      } catch (err) {
        console.error('Error auto-saving version snapshot:', err);
      }
    }, 30000) // Every 30 seconds
  };
}

function clearDocSnapshotTimer(documentId) {
  if (activeDocVersions[documentId]) {
    clearInterval(activeDocVersions[documentId].timer);
    delete activeDocVersions[documentId];
  }
}

// Start Server
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Teams Collab Server running on port ${PORT}`);
});
