// Lightweight env loader to avoid external deps in constrained envs
import fs from 'fs';
import path from 'path';
const envPath = path.resolve(process.cwd(), '.env');
try {
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch {}
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import pg from 'pg';

const { Pool } = pg;
const app = express();
const port = process.env.PORT || 4000;
const jwtSecret = process.env.JWT_SECRET || 'devsecretchangeme';
const databaseUrl = process.env.DATABASE_URL || '';
const usePostgres = databaseUrl.startsWith('postgres');

let pool;
// File-based store fallback for environments without DB
const dataDir = path.resolve(process.cwd(), 'data');
const usersFilePath = path.join(dataDir, 'users.json');
function loadUsers() {
  try {
    const raw = fs.readFileSync(usersFilePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return [];
  }
}
function saveUsers(users) {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(usersFilePath, JSON.stringify(users, null, 2));
}
if (usePostgres) {
  pool = new Pool({ connectionString: databaseUrl });
}

async function ensureSchema() {
  if (usePostgres) {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  } else {
    // File store ensures file exists
    if (!fs.existsSync(usersFilePath)) saveUsers([]);
  }
}

function createToken(user) {
  return jwt.sign({ id: user.id, email: user.email, role: user.role }, jwtSecret, { expiresIn: '7d' });
}

function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing token' });
  try {
    req.user = jwt.verify(token, jwtSecret);
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

app.use(helmet());
app.use(cors({ origin: '*'}));
app.use(express.json());

app.get('/health', async (req, res) => {
  try {
    if (usePostgres) await pool.query('SELECT 1');
    res.json({ ok: true, storage: usePostgres ? 'postgres' : 'file' });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.post('/auth/register', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
  const hash = await bcrypt.hash(password, 10);
  try {
    if (usePostgres) {
      const { rows } = await pool.query(
        'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id, email, role',
        [email.toLowerCase(), hash, 'user']
      );
      const user = rows[0];
      return res.json({ token: createToken(user), user });
    }
    const users = loadUsers();
    if (users.find(u => u.email === email.toLowerCase())) return res.status(409).json({ error: 'Email already exists' });
    const user = { id: users.length ? users[users.length - 1].id + 1 : 1, email: email.toLowerCase(), password_hash: hash, role: 'user', created_at: new Date().toISOString() };
    users.push(user);
    saveUsers(users);
    res.json({ token: createToken(user), user: { id: user.id, email: user.email, role: user.role } });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
  let user;
  if (usePostgres) {
    const { rows } = await pool.query('SELECT * FROM users WHERE email=$1', [email.toLowerCase()]);
    user = rows[0];
  } else {
    user = loadUsers().find(u => u.email === email.toLowerCase());
  }
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });
  res.json({ token: createToken(user), user: { id: user.id, email: user.email, role: user.role } });
});

app.get('/me', authMiddleware, async (req, res) => {
  if (usePostgres) {
    const { rows } = await pool.query('SELECT id, email, role, created_at FROM users WHERE id=$1', [req.user.id]);
    return res.json({ user: rows[0] });
  }
  const user = loadUsers().find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'Not found' });
  res.json({ user: { id: user.id, email: user.email, role: user.role, created_at: user.created_at } });
});

(async () => {
  try {
    await ensureSchema();
    app.listen(port, () => console.log(`API running on :${port}`));
  } catch (e) {
    console.error('Startup failed', e);
    process.exit(1);
  }
})();
