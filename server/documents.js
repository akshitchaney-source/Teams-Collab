const express = require('express');
const db = require('./database');
const { authenticateToken } = require('./auth');

const router = express.Router();

// Get all documents
router.get('/', authenticateToken, async (req, res) => {
  try {
    const docs = await db.getDocuments();
    res.json(docs);
  } catch (err) {
    console.error('Error fetching documents:', err);
    res.status(500).json({ error: 'Failed to fetch documents' });
  }
});

// Create a new document
router.post('/', authenticateToken, async (req, res) => {
  const { title } = req.body;
  if (!title) {
    return res.status(400).json({ error: 'Document title is required' });
  }

  try {
    const doc = await db.createDocument(title, '', req.user.id);
    // Create initial version 0 snapshot
    await db.createVersion(doc.id, 0, '', req.user.username);
    res.status(201).json(doc);
  } catch (err) {
    console.error('Error creating document:', err);
    res.status(500).json({ error: 'Failed to create document' });
  }
});

// Get a single document
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const doc = await db.getDocument(req.params.id);
    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }
    res.json(doc);
  } catch (err) {
    console.error('Error fetching document:', err);
    res.status(500).json({ error: 'Failed to fetch document' });
  }
});

// Delete a document
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const doc = await db.getDocument(req.params.id);
    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }
    
    // Only owner can delete (or any user in basic mode, let's enforce ownership if ownerId matches)
    if (doc.ownerId && doc.ownerId !== req.user.id) {
      return res.status(403).json({ error: 'You are not the owner of this document' });
    }

    await db.deleteDocument(req.params.id);
    res.json({ message: 'Document deleted successfully' });
  } catch (err) {
    console.error('Error deleting document:', err);
    res.status(500).json({ error: 'Failed to delete document' });
  }
});

// Get version history for a document
router.get('/:id/versions', authenticateToken, async (req, res) => {
  try {
    const versions = await db.getVersions(req.params.id);
    res.json(versions);
  } catch (err) {
    console.error('Error fetching versions:', err);
    res.status(500).json({ error: 'Failed to fetch version history' });
  }
});

// Restore a document to a specific version
router.post('/:id/restore/:version', authenticateToken, async (req, res) => {
  const { id, version } = req.params;
  try {
    const doc = await db.getDocument(id);
    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const versionData = await db.getVersion(id, version);
    if (!versionData) {
      return res.status(404).json({ error: 'Version not found' });
    }

    // Update document to that version's content and increment version count
    const newVersion = doc.version + 1;
    await db.updateDocument(id, versionData.content, newVersion);
    
    // Save a new revision snapshot showing this restore action
    await db.createVersion(id, newVersion, versionData.content, `${req.user.username} (Restored v${version})`);

    const updatedDoc = await db.getDocument(id);
    res.json({ message: 'Document restored successfully', document: updatedDoc });
  } catch (err) {
    console.error('Error restoring document:', err);
    res.status(500).json({ error: 'Failed to restore document' });
  }
});

module.exports = router;
