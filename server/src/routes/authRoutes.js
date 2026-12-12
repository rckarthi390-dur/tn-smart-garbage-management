const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { signToken, authenticate } = require('../middleware/auth');

const router = express.Router();

function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}

router.get('/demo-accounts', (req, res) => {
  const featuredKeys = [
    'citizen',
    'eo_chinnalapatti',
    'si_dindigul_central',
    'worker_dindigul',
    'district_dindigul',
    'state_admin',
    'si_dindigul_north',
    'eo_thadikombu',
    'si_madurai_central',
    'si_chennai_z5',
  ];

  const rows = db
    .prepare(
      `SELECT id, demoKey, name, email, role, officerSubRole, district, zoneId, zoneName, phone
       FROM users WHERE demoKey IS NOT NULL`
    )
    .all();

  const orderMap = Object.fromEntries(featuredKeys.map((k, i) => [k, i]));
  rows.sort((a, b) => (orderMap[a.demoKey] ?? 99) - (orderMap[b.demoKey] ?? 99));
  res.json({ accounts: rows });
});

router.post('/demo-login', (req, res) => {
  const { demoKey } = req.body || {};
  if (!demoKey) {
    return res.status(400).json({ error: 'demoKey is required' });
  }
  const user = db.prepare('SELECT * FROM users WHERE demoKey = ?').get(demoKey);
  if (!user) {
    return res.status(404).json({ error: 'Demo user not found' });
  }
  const token = signToken(user);
  res.json({ token, user: sanitizeUser(user) });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const user = db
    .prepare('SELECT * FROM users WHERE lower(email) = lower(?)')
    .get(email.trim());

  if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const token = signToken(user);
  res.json({ token, user: sanitizeUser(user) });
});

router.post('/register', (req, res) => {
  const { name, email, password, district = 'Dindigul', phone = '' } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and password are required' });
  }

  const existing = db
    .prepare('SELECT id FROM users WHERE lower(email) = lower(?)')
    .get(email.trim());
  if (existing) {
    return res.status(409).json({ error: 'Email is already registered' });
  }

  const passwordHash = bcrypt.hashSync(password, 8);
  const info = db
    .prepare(
      `INSERT INTO users (name, email, passwordHash, role, officerSubRole, district, phone)
       VALUES (?, ?, ?, 'CITIZEN', 'Public Citizen', ?, ?)`
    )
    .run(name.trim(), email.trim().toLowerCase(), passwordHash, district, phone);

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  const token = signToken(user);
  res.status(201).json({ token, user: sanitizeUser(user) });
});

router.get('/me', authenticate, (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user: sanitizeUser(user) });
});

module.exports = router;
