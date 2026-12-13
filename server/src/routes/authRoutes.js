const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { signToken, authenticate, requireRole } = require('../middleware/auth');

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

// State Super Admin: list all District Admins
router.get('/district-admins', authenticate, requireRole('STATE_ADMIN'), (req, res) => {
  const admins = db
    .prepare(
      `SELECT id, demoKey, name, email, officerSubRole, district, zoneName, phone, createdAt
       FROM users WHERE role = 'DISTRICT_ADMIN' ORDER BY datetime(createdAt) DESC, id DESC`
    )
    .all();
  res.json({ districtAdmins: admins });
});

// State Super Admin: create a new District Admin login access account
router.post('/district-admins', authenticate, requireRole('STATE_ADMIN'), (req, res) => {
  const { name, email, password, district, collectorateName, phone = '' } = req.body || {};

  if (!name || !email || !password || !district) {
    return res.status(400).json({
      error: 'Name, District, Login Email, and Password are required',
    });
  }
  if (String(password).length < 4) {
    return res.status(400).json({ error: 'Password must be at least 4 characters' });
  }

  const existing = db
    .prepare('SELECT id FROM users WHERE lower(email) = lower(?)')
    .get(String(email).trim());
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists' });
  }

  const passwordHash = bcrypt.hashSync(String(password), 8);
  const cleanDistrict = String(district).trim();
  const officeName = collectorateName?.trim() || `${cleanDistrict} District Collectorate`;

  const info = db
    .prepare(
      `INSERT INTO users (name, email, passwordHash, role, officerSubRole, district, zoneName, phone)
       VALUES (?, ?, ?, 'DISTRICT_ADMIN', 'District Collector / PO', ?, ?, ?)`
    )
    .run(
      String(name).trim(),
      String(email).trim().toLowerCase(),
      passwordHash,
      cleanDistrict,
      officeName,
      String(phone).trim()
    );

  const created = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({
    message: `District Admin login created for ${cleanDistrict} (${created.email})`,
    districtAdmin: sanitizeUser(created),
  });
});

// State Super Admin: update an existing District Admin account
router.patch('/district-admins/:id', authenticate, requireRole('STATE_ADMIN'), (req, res) => {
  const targetId = Number(req.params.id);
  const target = db
    .prepare(`SELECT * FROM users WHERE id = ? AND role = 'DISTRICT_ADMIN'`)
    .get(targetId);

  if (!target) {
    return res.status(404).json({ error: 'District Admin account not found' });
  }

  const { name, email, password, district, collectorateName, phone } = req.body || {};
  const nextName = name !== undefined ? String(name).trim() : target.name;
  const nextEmail = email !== undefined ? String(email).trim().toLowerCase() : target.email;
  const nextDistrict = district !== undefined ? String(district).trim() : target.district;
  const nextOffice =
    collectorateName !== undefined
      ? String(collectorateName).trim() || `${nextDistrict} District Collectorate`
      : target.zoneName;
  const nextPhone = phone !== undefined ? String(phone).trim() : target.phone || '';

  if (!nextName || !nextEmail || !nextDistrict) {
    return res.status(400).json({ error: 'Name, District, and Email are required' });
  }

  const duplicate = db
    .prepare('SELECT id FROM users WHERE lower(email) = lower(?) AND id != ?')
    .get(nextEmail, targetId);
  if (duplicate) {
    return res.status(409).json({ error: 'Another account already uses this email' });
  }

  if (password && String(password).trim().length > 0) {
    if (String(password).trim().length < 4) {
      return res.status(400).json({ error: 'Password must be at least 4 characters' });
    }
    const nextHash = bcrypt.hashSync(String(password).trim(), 8);
    db.prepare(
      `UPDATE users
       SET name = ?, email = ?, passwordHash = ?, district = ?, zoneName = ?, phone = ?
       WHERE id = ?`
    ).run(nextName, nextEmail, nextHash, nextDistrict, nextOffice, nextPhone, targetId);
  } else {
    db.prepare(
      `UPDATE users
       SET name = ?, email = ?, district = ?, zoneName = ?, phone = ?
       WHERE id = ?`
    ).run(nextName, nextEmail, nextDistrict, nextOffice, nextPhone, targetId);
  }

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
  res.json({
    message: `Updated District Admin ${updated.name}`,
    districtAdmin: sanitizeUser(updated),
  });
});

// State Super Admin: remove a custom-created District Admin account
router.delete('/district-admins/:id', authenticate, requireRole('STATE_ADMIN'), (req, res) => {
  const targetId = Number(req.params.id);
  const target = db
    .prepare(`SELECT * FROM users WHERE id = ? AND role = 'DISTRICT_ADMIN'`)
    .get(targetId);

  if (!target) {
    return res.status(404).json({ error: 'District Admin account not found' });
  }
  if (target.demoKey) {
    return res.status(400).json({ error: 'Default demo District Admin accounts cannot be deleted' });
  }

  db.prepare(`UPDATE reports SET assignedDistrictAdminId = NULL WHERE assignedDistrictAdminId = ?`).run(
    targetId
  );
  db.prepare(`DELETE FROM notifications WHERE recipientUserId = ?`).run(targetId);
  db.prepare(`DELETE FROM users WHERE id = ?`).run(targetId);

  res.json({ message: `Revoked District Admin access for ${target.email}` });
});

module.exports = router;
