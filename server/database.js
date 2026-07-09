const fs = require('fs');
const path = require('path');

class JSONDatabase {
  constructor(filepath) {
    this.filepath = filepath;
    this.data = {
      users: [],
      documents: [],
      versions: []
    };
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.filepath)) {
        const fileContent = fs.readFileSync(this.filepath, 'utf8');
        this.data = JSON.parse(fileContent);
      } else {
        this.save();
      }
    } catch (e) {
      console.error('Error loading JSON DB, resetting to empty', e);
      this.save();
    }
  }

  save() {
    try {
      fs.writeFileSync(this.filepath, JSON.stringify(this.data, null, 2), 'utf8');
    } catch (e) {
      console.error('Error saving JSON DB', e);
    }
  }

  async createUser(username, email, passwordHash) {
    const user = {
      id: Date.now().toString() + Math.random().toString(36).substr(2, 5),
      username,
      email,
      password: passwordHash
    };
    this.data.users.push(user);
    this.save();
    return user;
  }

  async getUserByEmail(email) {
    return this.data.users.find(u => u.email.toLowerCase() === email.toLowerCase()) || null;
  }

  async getUserById(id) {
    return this.data.users.find(u => u.id === id) || null;
  }

  async getDocuments() {
    return this.data.documents;
  }

  async getDocument(id) {
    return this.data.documents.find(d => d.id === id) || null;
  }

  async createDocument(title, content, ownerId) {
    const doc = {
      id: Date.now().toString() + Math.random().toString(36).substr(2, 5),
      title,
      content,
      version: 0,
      ownerId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    this.data.documents.push(doc);
    this.save();
    return doc;
  }

  async updateDocument(id, content, version) {
    const doc = this.data.documents.find(d => d.id === id);
    if (doc) {
      doc.content = content;
      doc.version = version;
      doc.updated_at = new Date().toISOString();
      this.save();
      return doc;
    }
    return null;
  }

  async updateDocumentTitle(id, title) {
    const doc = this.data.documents.find(d => d.id === id);
    if (doc) {
      doc.title = title;
      doc.updated_at = new Date().toISOString();
      this.save();
      return doc;
    }
    return null;
  }

  async deleteDocument(id) {
    const index = this.data.documents.findIndex(d => d.id === id);
    if (index !== -1) {
      this.data.documents.splice(index, 1);
      // Clean up versions
      this.data.versions = this.data.versions.filter(v => v.documentId !== id);
      this.save();
      return true;
    }
    return false;
  }

  async createVersion(documentId, version, content, updatedBy) {
    const ver = {
      id: Date.now().toString() + Math.random().toString(36).substr(2, 5),
      documentId,
      version,
      content,
      updatedBy,
      created_at: new Date().toISOString()
    };
    this.data.versions.push(ver);
    this.save();
    return ver;
  }

  async getVersions(documentId) {
    return this.data.versions.filter(v => v.documentId === documentId);
  }

  async getVersion(documentId, version) {
    return this.data.versions.find(v => v.documentId === documentId && v.version === parseInt(version)) || null;
  }
}

class SQLiteDatabase {
  constructor(dbPath) {
    this.dbPath = dbPath;
    this.db = null;
  }

  init() {
    return new Promise((resolve, reject) => {
      const sqlite3 = require('sqlite3').verbose();
      this.db = new sqlite3.Database(this.dbPath, (err) => {
        if (err) return reject(err);
        
        // Create tables
        this.db.serialize(() => {
          this.db.run(`
            CREATE TABLE IF NOT EXISTS users (
              id TEXT PRIMARY KEY,
              username TEXT NOT NULL,
              email TEXT UNIQUE NOT NULL,
              password TEXT NOT NULL
            )
          `);

          this.db.run(`
            CREATE TABLE IF NOT EXISTS documents (
              id TEXT PRIMARY KEY,
              title TEXT NOT NULL,
              content TEXT NOT NULL,
              version INTEGER DEFAULT 0,
              ownerId TEXT,
              created_at TEXT,
              updated_at TEXT
            )
          `);

          this.db.run(`
            CREATE TABLE IF NOT EXISTS versions (
              id TEXT PRIMARY KEY,
              documentId TEXT NOT NULL,
              version INTEGER NOT NULL,
              content TEXT NOT NULL,
              updatedBy TEXT NOT NULL,
              created_at TEXT
            )
          `);
          
          resolve();
        });
      });
    });
  }

  run(query, params = []) {
    return new Promise((resolve, reject) => {
      this.db.run(query, params, function(err) {
        if (err) reject(err);
        else resolve({ lastID: this.lastID, changes: this.changes });
      });
    });
  }

  get(query, params = []) {
    return new Promise((resolve, reject) => {
      this.db.get(query, params, (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }

  all(query, params = []) {
    return new Promise((resolve, reject) => {
      this.db.all(query, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  async createUser(username, email, passwordHash) {
    const id = Date.now().toString() + Math.random().toString(36).substr(2, 5);
    await this.run(
      `INSERT INTO users (id, username, email, password) VALUES (?, ?, ?, ?)`,
      [id, username, email, passwordHash]
    );
    return { id, username, email };
  }

  async getUserByEmail(email) {
    return await this.get(`SELECT * FROM users WHERE LOWER(email) = LOWER(?)`, [email]);
  }

  async getUserById(id) {
    return await this.get(`SELECT * FROM users WHERE id = ?`, [id]);
  }

  async getDocuments() {
    return await this.all(`SELECT * FROM documents ORDER BY updated_at DESC`);
  }

  async getDocument(id) {
    return await this.get(`SELECT * FROM documents WHERE id = ?`, [id]);
  }

  async createDocument(title, content, ownerId) {
    const id = Date.now().toString() + Math.random().toString(36).substr(2, 5);
    const now = new Date().toISOString();
    await this.run(
      `INSERT INTO documents (id, title, content, version, ownerId, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, title, content, 0, ownerId, now, now]
    );
    return { id, title, content, version: 0, ownerId, created_at: now, updated_at: now };
  }

  async updateDocument(id, content, version) {
    const now = new Date().toISOString();
    await this.run(
      `UPDATE documents SET content = ?, version = ?, updated_at = ? WHERE id = ?`,
      [content, version, now, id]
    );
    return { id, content, version, updated_at: now };
  }

  async updateDocumentTitle(id, title) {
    const now = new Date().toISOString();
    await this.run(
      `UPDATE documents SET title = ?, updated_at = ? WHERE id = ?`,
      [title, now, id]
    );
    return { id, title, updated_at: now };
  }

  async deleteDocument(id) {
    await this.run(`DELETE FROM documents WHERE id = ?`, [id]);
    await this.run(`DELETE FROM versions WHERE documentId = ?`, [id]);
    return true;
  }

  async createVersion(documentId, version, content, updatedBy) {
    const id = Date.now().toString() + Math.random().toString(36).substr(2, 5);
    const now = new Date().toISOString();
    await this.run(
      `INSERT INTO versions (id, documentId, version, content, updatedBy, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
      [id, documentId, version, content, updatedBy, now]
    );
    return { id, documentId, version, content, updatedBy, created_at: now };
  }

  async getVersions(documentId) {
    return await this.all(`SELECT * FROM versions WHERE documentId = ? ORDER BY version DESC`, [documentId]);
  }

  async getVersion(documentId, version) {
    return await this.get(`SELECT * FROM versions WHERE documentId = ? AND version = ?`, [documentId, version]);
  }
}

// Database factory
let databaseInstance = null;

function getDatabase() {
  if (databaseInstance) return databaseInstance;

  const dbDir = path.join(__dirname, 'data');
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  const dbPath = path.join(dbDir, 'collab.sqlite');
  const jsonPath = path.join(dbDir, 'db.json');

  try {
    // Attempt to load sqlite3. Will fail if node-gyp or compilation failed.
    require('sqlite3');
    console.log('Successfully loaded sqlite3. Using SQLite database.');
    const sqliteDB = new SQLiteDatabase(dbPath);
    sqliteDB.init().catch(err => {
      console.error('Failed to initialize SQLite, falling back to JSON file database:', err);
      databaseInstance = new JSONDatabase(jsonPath);
    });
    databaseInstance = sqliteDB;
  } catch (e) {
    console.warn('sqlite3 is not available (native compile issue on Windows). Falling back to JSON database.');
    databaseInstance = new JSONDatabase(jsonPath);
  }

  return databaseInstance;
}

module.exports = getDatabase();
