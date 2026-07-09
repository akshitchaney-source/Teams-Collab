import React, { useState, useEffect, useRef } from 'react';
import { Download, FileDown, Copy, Check } from 'lucide-react';
import DiffMatchPatch from 'diff-match-patch';
import { getCaretCoordinates } from '../utils/cursorPosition';

const dmp = new DiffMatchPatch();

export default function CollaborativeEditor({ socket, docId, initialContent, initialVersion, user }) {
  const [localText, setLocalText] = useState(initialContent);
  const [copied, setCopied] = useState(false);
  
  // Remote cursor rendering coordinates
  const [remoteCursors, setRemoteCursors] = useState({}); // userId -> { username, color, cursor, x, y }
  
  const textareaRef = useRef(null);
  
  // Differential Sync refs
  const versionRef = useRef(initialVersion);
  const shadowTextRef = useRef(initialContent);
  const waitingForAckRef = useRef(false);
  const typingTimeoutRef = useRef(null);

  // Stats
  const charCount = localText.length;
  const wordCount = localText.trim() === '' ? 0 : localText.trim().split(/\s+/).length;

  useEffect(() => {
    // Reset local state if document changes
    setLocalText(initialContent);
    versionRef.current = initialVersion;
    shadowTextRef.current = initialContent;
    waitingForAckRef.current = false;
    setRemoteCursors({});
  }, [docId, initialContent, initialVersion]);

  // Listen to socket sync events
  useEffect(() => {
    if (!socket) return;

    // Server has acknowledged our patch
    socket.on('edit-ack', ({ version }) => {
      versionRef.current = version;
      waitingForAckRef.current = false;
      
      // If client made changes while waiting for ACK, sync them now
      triggerSync();
    });

    // Another client edited the document
    socket.on('document-updated', ({ patches, version }) => {
      const textarea = textareaRef.current;
      if (!textarea) return;

      const caretStart = textarea.selectionStart;
      const caretEnd = textarea.selectionEnd;

      // Apply patches to shadowText
      const [newShadow] = dmp.patch_apply(patches, shadowTextRef.current);
      shadowTextRef.current = newShadow;

      // Apply patches to local text
      const [newLocal, results] = dmp.patch_apply(patches, textarea.value);

      // Adjust caret position if patches were inserted/deleted before our cursor
      let newCaretStart = caretStart;
      let newCaretEnd = caretEnd;

      patches.forEach(patch => {
        const start = patch.start1;
        const oldLen = patch.length1;
        const newLen = patch.length2;
        const diff = newLen - oldLen;

        if (caretStart >= start) {
          newCaretStart += diff;
        }
        if (caretEnd >= start) {
          newCaretEnd += diff;
        }
      });

      // Clamp coordinates
      newCaretStart = Math.max(0, Math.min(newLocal.length, newCaretStart));
      newCaretEnd = Math.max(0, Math.min(newLocal.length, newCaretEnd));

      // Update state and restore caret position in next tick
      setLocalText(newLocal);
      versionRef.current = version;

      setTimeout(() => {
        textarea.selectionStart = newCaretStart;
        textarea.selectionEnd = newCaretEnd;
        // Re-draw remote cursors since characters shifted
        recalculateRemoteCursors();
      }, 0);
    });

    // Remote cursor moves
    socket.on('cursor-updated', ({ userId, username, color, cursor }) => {
      setRemoteCursors(prev => {
        const updated = { ...prev };
        if (cursor === -1) {
          delete updated[userId];
        } else {
          updated[userId] = { userId, username, color, cursor };
        }
        return updated;
      });
    });

    // Remote user disconnected
    socket.on('user-left', (userId) => {
      setRemoteCursors(prev => {
        const updated = { ...prev };
        delete updated[userId];
        return updated;
      });
    });

    return () => {
      socket.off('edit-ack');
      socket.off('document-updated');
      socket.off('cursor-updated');
      socket.off('user-left');
    };
  }, [socket]);

  // Recalculate pixel positions for remote cursors whenever text/scroll/cursors change
  const recalculateRemoteCursors = () => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    setRemoteCursors(prev => {
      const updated = {};
      Object.keys(prev).forEach(userId => {
        const c = prev[userId];
        if (c.cursor >= 0 && c.cursor <= textarea.value.length) {
          try {
            const coords = getCaretCoordinates(textarea, c.cursor);
            updated[userId] = {
              ...c,
              x: coords.left,
              y: coords.top,
              height: coords.height
            };
          } catch (e) {
            // Caret out of range
            updated[userId] = c;
          }
        } else {
          updated[userId] = c;
        }
      });
      return updated;
    });
  };

  // Recalculate on scroll/resize/cursor shifts
  useEffect(() => {
    recalculateRemoteCursors();
  }, [remoteCursors]);

  const triggerSync = () => {
    const textarea = textareaRef.current;
    if (!textarea || !socket) return;

    const currentText = textarea.value;
    const shadowText = shadowTextRef.current;

    // Only sync if there is a difference and we aren't waiting for an ACK
    if (currentText !== shadowText && !waitingForAckRef.current) {
      waitingForAckRef.current = true;

      // Make patches: diff from shadow to current local state
      const patches = dmp.patch_make(shadowText, currentText);

      // Send patches based on current version we held
      socket.emit('edit-document', {
        documentId: docId,
        patches,
        version: versionRef.current
      });

      // Update shadowText to match what we just sent
      shadowTextRef.current = currentText;
    }
  };

  const handleChange = (e) => {
    const text = e.target.value;
    setLocalText(text);

    // Trigger typing state emit
    if (socket) {
      socket.emit('status-change', { documentId: docId, status: 'Typing...' });
      
      // Debounce typing status back to active
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        socket.emit('status-change', { documentId: docId, status: 'Active' });
      }, 1500);

      // Broadcast our cursor position
      socket.emit('cursor-move', {
        documentId: docId,
        cursor: e.target.selectionStart
      });
    }

    // Try to sync changes
    triggerSync();
  };

  const handleSelectOrScroll = (e) => {
    // Notify cursor movements
    if (socket) {
      socket.emit('cursor-move', {
        documentId: docId,
        cursor: e.target.selectionStart
      });
    }
    recalculateRemoteCursors();
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(localText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExport = () => {
    const blob = new Blob([localText], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `document_${docId}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, height: '100%' }}>
      {/* Editor toolbar */}
      <div className="editor-toolbar">
        <div className="toolbar-group">
          <button className="toolbar-btn" onClick={handleCopy} title="Copy contents">
            {copied ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button className="toolbar-btn" onClick={handleExport} title="Download Markdown (.md)">
            <Download size={14} />
            <span>Export MD</span>
          </button>
        </div>

        <div className="toolbar-group" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
          <span style={{ marginRight: '12px' }}>{charCount} characters</span>
          <span>{wordCount} words</span>
        </div>
      </div>

      {/* Editor workspace wrapper */}
      <div className="editor-wrapper">
        <div className="textarea-container">
          <textarea
            ref={textareaRef}
            className="editor-textarea"
            placeholder="Type your notes here... changes are saved in real-time."
            value={localText}
            onChange={handleChange}
            onSelect={handleSelectOrScroll}
            onScroll={handleSelectOrScroll}
          />
          
          {/* Overlay layers for rendering floating remote cursors */}
          <div className="cursor-overlay-layer">
            {Object.values(remoteCursors).map((c) => {
              // Ensure coordinates are calculated
              if (c.x === undefined || c.y === undefined) return null;
              return (
                <div
                  key={c.userId}
                  className="remote-cursor"
                  style={{
                    left: `${c.x}px`,
                    top: `${c.y}px`,
                    height: `${c.height || 20}px`,
                    backgroundColor: c.color
                  }}
                >
                  <div
                    className="remote-cursor-flag"
                    style={{ backgroundColor: c.color }}
                  >
                    {c.username}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
