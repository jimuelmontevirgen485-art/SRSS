// SRSS server: static pages + JSON API backed by SQLite (no npm packages needed).
// Requires Node.js 22.5 or newer (uses the built-in node:sqlite module).
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'srss.db'));
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    email    TEXT PRIMARY KEY,
    name     TEXT NOT NULL,
    role     TEXT NOT NULL CHECK (role IN ('student','admin')),
    salt     TEXT NOT NULL,
    hash     TEXT NOT NULL,
    created  TEXT NOT NULL DEFAULT (datetime('now'))
  );
  -- Students, events, grades and attendance proofs (same JSON the pages used in localStorage)
  CREATE TABLE IF NOT EXISTS store (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

// ---------- helpers ----------
const hashPassword = (password, salt) => crypto.scryptSync(password, salt, 64).toString('hex');
function makePassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: hashPassword(password, salt) };
}
function checkPassword(password, salt, hash) {
  const a = Buffer.from(hashPassword(password, salt), 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const getStore = (key) => {
  const row = db.prepare('SELECT value FROM store WHERE key = ?').get(key);
  return row ? row.value : null;
};
const setStore = (key, value) =>
  db.prepare('INSERT INTO store (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
const delStore = (key) => db.prepare('DELETE FROM store WHERE key = ?').run(key);

// keys the pages may sync (never the session or theme)
const validKey = (k) => /^srss_[a-z_]+$/.test(k) && !['srss_session', 'srss_theme', 'srss_users'].includes(k);

const COLLEGES = {
  CBM: 'College of Business Management (CBM)',
  CTE: 'College of Teacher Education (CTE)',
  CAS: 'College of Arts and Sciences (CAS)',
  CET: 'College of Engineering and Technology (CET)',
  CITE: 'College of Information Technology Education (CITE)',
  COA: 'College of Accountancy',
};

function calcAge(dob) {
  const b = new Date(dob);
  if (isNaN(b)) return 'N/A';
  const t = new Date();
  let age = t.getFullYear() - b.getFullYear();
  const m = t.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && t.getDate() < b.getDate())) age--;
  return age;
}

// ---------- seed admin account ----------
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@srss.com').toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'password123';
if (!db.prepare('SELECT 1 FROM users WHERE role = ?').get('admin')) {
  const { salt, hash } = makePassword(ADMIN_PASSWORD);
  db.prepare('INSERT INTO users (email, name, role, salt, hash) VALUES (?,?,?,?,?)')
    .run(ADMIN_EMAIL, 'Administrator', 'admin', salt, hash);
  console.log(`Created admin account: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}  (change it!)`);
}

// ---------- API ----------
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 60 * 1024 * 1024) { reject(new HttpError(413, 'Payload too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(new HttpError(400, 'Invalid JSON')); }
    });
    req.on('error', reject);
  });
}

const str = (v) => (typeof v === 'string' ? v.trim() : '');

async function handleApi(req, res, url) {
  const route = `${req.method} ${url.pathname}`;

  if (route === 'POST /api/signup') {
    const b = await readBody(req);
    const email = str(b.email).toLowerCase();
    const name = str(b.name);
    const password = typeof b.password === 'string' ? b.password : '';
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, 'Enter a valid name and email.');
    if (password.length < 6) throw new HttpError(400, 'Password must be at least 6 characters.');
    for (const f of ['sex', 'dob', 'address', 'contact', 'guardian', 'college', 'course', 'year', 'section'])
      if (!str(b[f])) throw new HttpError(400, 'Please fill out all fields.');
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email))
      throw new HttpError(409, 'This email is already registered.');

    const { salt, hash } = makePassword(password);
    const students = JSON.parse(getStore('srss_database') || '[]');
    const id = students.reduce((m, s) => Math.max(m, Number(s.id) || 0), 0) + 1;
    const year = str(b.year);
    students.push({
      id,
      name, email,
      sex: str(b.sex),
      dob: str(b.dob),
      age: calcAge(b.dob),
      address: str(b.address),
      contact: str(b.contact),
      guardian: str(b.guardian),
      college: COLLEGES[str(b.college)] || str(b.college),
      course: str(b.course),
      year,
      section: str(b.section),
      docs: {},
      updatedAt: new Date().toISOString(),
    });
    db.exec('BEGIN');
    try {
      db.prepare('INSERT INTO users (email, name, role, salt, hash) VALUES (?,?,?,?,?)').run(email, name, 'student', salt, hash);
      setStore('srss_database', JSON.stringify(students));
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    return { email, name, role: 'student' };
  }

  if (route === 'POST /api/login') {
    const b = await readBody(req);
    const email = str(b.email).toLowerCase();
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user || !checkPassword(String(b.password || ''), user.salt, user.hash))
      throw new HttpError(401, 'Incorrect email or password.');
    let name = user.name;
    if (user.role === 'student') {
      const s = JSON.parse(getStore('srss_database') || '[]').find((x) => x.email === email);
      if (s) name = s.name;
    }
    return { email: user.email, name, role: user.role };
  }

  if (route === 'POST /api/forgot/check') {
    const b = await readBody(req);
    const exists = !!db.prepare('SELECT 1 FROM users WHERE email = ?').get(str(b.email).toLowerCase());
    return { exists };
  }

  if (route === 'POST /api/forgot/reset') {
    const b = await readBody(req);
    const email = str(b.email).toLowerCase();
    const pw = typeof b.newPassword === 'string' ? b.newPassword : '';
    if (!db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw new HttpError(404, 'Email not found.');
    if (pw.length < 6) throw new HttpError(400, 'Password must be at least 6 characters.');
    const { salt, hash } = makePassword(pw);
    db.prepare('UPDATE users SET salt = ?, hash = ? WHERE email = ?').run(salt, hash, email);
    return { ok: true };
  }

  // keep users in step when an admin deletes a student record
  if (route === 'GET /api/data') {
    const out = {};
    for (const r of db.prepare('SELECT key, value FROM store').all()) out[r.key] = r.value;
    return out;
  }

  const m = url.pathname.match(/^\/api\/data\/([^/]+)$/);
  if (m) {
    const key = decodeURIComponent(m[1]);
    if (!validKey(key)) throw new HttpError(400, 'Invalid key.');
    if (req.method === 'GET') return { value: getStore(key) };
    if (req.method === 'PUT') {
      const b = await readBody(req);
      if (typeof b.value !== 'string') throw new HttpError(400, 'value must be a string.');
      setStore(key, b.value);
      if (key === 'srss_database') syncUsersWithStudents(b.value);
      return { ok: true };
    }
    if (req.method === 'DELETE') { delStore(key); return { ok: true }; }
  }

  throw new HttpError(404, 'Not found');
}

// If a student record is deleted by the admin, remove that login too; keep names in sync.
function syncUsersWithStudents(json) {
  let list;
  try { list = JSON.parse(json); } catch { return; }
  if (!Array.isArray(list)) return;
  const emails = new Set(list.map((s) => String(s.email || '').toLowerCase()));
  for (const u of db.prepare("SELECT email FROM users WHERE role = 'student'").all())
    if (!emails.has(u.email)) db.prepare('DELETE FROM users WHERE email = ?').run(u.email);
}

// ---------- static files ----------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp', '.woff2': 'font/woff2',
};
const PAGES = { '/': 'index.html', '/login': 'login.html', '/admin': 'admin.html', '/student': 'student.html' };

function serveStatic(req, res, url) {
  const rel = PAGES[url.pathname] || decodeURIComponent(url.pathname).replace(/^\/+/, '');
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    try {
      const result = await handleApi(req, res, url);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));
    } catch (e) {
      const status = e.status || 500;
      if (status === 500) console.error(e);
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: status === 500 ? 'Server error' : e.message }));
    }
  } else serveStatic(req, res, url);
}).listen(PORT, '0.0.0.0', () => console.log(`SRSS running on http://localhost:${PORT}`));
