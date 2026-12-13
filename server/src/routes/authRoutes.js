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

function requireZoneOfficer(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const actor = db
    .prepare('SELECT id, role, officerSubRole, district, zoneId, zoneName FROM users WHERE id = ?')
    .get(req.user.id);
  if (!actor || actor.role !== 'ZONE_OFFICER') {
    return res.status(403).json({
      error: 'Access denied. Only Executive Officers (EO) and Sanitary Inspectors (SI) can manage Sanitation Worker logins',
    });
  }
  req.zoneActor = actor;
  next();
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

// District Admin (or State Admin): list Zone Officers (EO & Sanitary Inspectors)
router.get('/zone-officers', authenticate, requireRole('DISTRICT_ADMIN', 'STATE_ADMIN'), (req, res) => {
  const scopeDistrict =
    req.user.role === 'DISTRICT_ADMIN' && req.user.district && req.user.district !== 'All'
      ? req.user.district
      : req.query.district && req.query.district !== 'All'
      ? req.query.district
      : null;

  const officers = scopeDistrict
    ? db
        .prepare(
          `SELECT id, demoKey, name, email, officerSubRole, district, zoneId, zoneName, phone, createdAt
           FROM users WHERE role = 'ZONE_OFFICER' AND district = ?
           ORDER BY datetime(createdAt) DESC, id DESC`
        )
        .all(scopeDistrict)
    : db
        .prepare(
          `SELECT id, demoKey, name, email, officerSubRole, district, zoneId, zoneName, phone, createdAt
           FROM users WHERE role = 'ZONE_OFFICER'
           ORDER BY datetime(createdAt) DESC, id DESC`
        )
        .all();

  res.json({ zoneOfficers: officers });
});

// District Admin (or State Admin): create EO or Sanitary Inspector login access
router.post('/zone-officers', authenticate, requireRole('DISTRICT_ADMIN', 'STATE_ADMIN'), (req, res) => {
  const {
    name,
    email,
    password,
    officerSubRole = 'Executive Officer (EO)',
    zoneId,
    zoneName,
    district: bodyDistrict,
    phone = '',
  } = req.body || {};

  const targetDistrict =
    req.user.role === 'DISTRICT_ADMIN' && req.user.district && req.user.district !== 'All'
      ? req.user.district
      : String(bodyDistrict || '').trim();

  if (!name || !email || !password || !targetDistrict || !zoneName) {
    return res.status(400).json({
      error: 'Name, Officer Type (EO/SI), Zone/Town Panchayat, Email, and Password are required',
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

  const cleanZoneName = String(zoneName).trim();
  const cleanZoneId =
    zoneId && String(zoneId).trim()
      ? String(zoneId).trim()
      : `${targetDistrict.toLowerCase().slice(0, 3)}-${cleanZoneName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '')}`;

  const passwordHash = bcrypt.hashSync(String(password), 8);
  const info = db
    .prepare(
      `INSERT INTO users (name, email, passwordHash, role, officerSubRole, district, zoneId, zoneName, phone)
       VALUES (?, ?, ?, 'ZONE_OFFICER', ?, ?, ?, ?, ?)`
    )
    .run(
      String(name).trim(),
      String(email).trim().toLowerCase(),
      passwordHash,
      officerSubRole,
      targetDistrict,
      cleanZoneId,
      cleanZoneName,
      String(phone).trim()
    );

  const created = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({
    message: `${officerSubRole} login created for ${cleanZoneName}`,
    zoneOfficer: sanitizeUser(created),
  });
});

// District Admin (or State Admin): update EO or Sanitary Inspector account
router.patch('/zone-officers/:id', authenticate, requireRole('DISTRICT_ADMIN', 'STATE_ADMIN'), (req, res) => {
  const targetId = Number(req.params.id);
  const target = db
    .prepare(`SELECT * FROM users WHERE id = ? AND role = 'ZONE_OFFICER'`)
    .get(targetId);

  if (!target) {
    return res.status(404).json({ error: 'EO / Sanitary Inspector account not found' });
  }
  if (
    req.user.role === 'DISTRICT_ADMIN' &&
    req.user.district &&
    target.district !== req.user.district
  ) {
    return res.status(403).json({ error: 'Cannot edit officers outside your district' });
  }

  const { name, email, password, officerSubRole, zoneId, zoneName, phone } = req.body || {};
  const nextName = name !== undefined ? String(name).trim() : target.name;
  const nextEmail = email !== undefined ? String(email).trim().toLowerCase() : target.email;
  const nextSubRole = officerSubRole !== undefined ? String(officerSubRole).trim() : target.officerSubRole;
  const nextZoneName = zoneName !== undefined ? String(zoneName).trim() : target.zoneName;
  const nextZoneId = zoneId !== undefined && String(zoneId).trim() ? String(zoneId).trim() : target.zoneId;
  const nextPhone = phone !== undefined ? String(phone).trim() : target.phone || '';

  if (!nextName || !nextEmail || !nextZoneName) {
    return res.status(400).json({ error: 'Name, Email, and Zone Name are required' });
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
       SET name = ?, email = ?, passwordHash = ?, officerSubRole = ?, zoneId = ?, zoneName = ?, phone = ?
       WHERE id = ?`
    ).run(nextName, nextEmail, nextHash, nextSubRole, nextZoneId, nextZoneName, nextPhone, targetId);
  } else {
    db.prepare(
      `UPDATE users
       SET name = ?, email = ?, officerSubRole = ?, zoneId = ?, zoneName = ?, phone = ?
       WHERE id = ?`
    ).run(nextName, nextEmail, nextSubRole, nextZoneId, nextZoneName, nextPhone, targetId);
  }

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
  res.json({
    message: `Updated ${updated.officerSubRole} ${updated.name}`,
    zoneOfficer: sanitizeUser(updated),
  });
});

// District Admin (or State Admin): remove custom-created EO or Sanitary Inspector account
router.delete('/zone-officers/:id', authenticate, requireRole('DISTRICT_ADMIN', 'STATE_ADMIN'), (req, res) => {
  const targetId = Number(req.params.id);
  const target = db
    .prepare(`SELECT * FROM users WHERE id = ? AND role = 'ZONE_OFFICER'`)
    .get(targetId);

  if (!target) {
    return res.status(404).json({ error: 'EO / Sanitary Inspector account not found' });
  }
  if (
    req.user.role === 'DISTRICT_ADMIN' &&
    req.user.district &&
    target.district !== req.user.district
  ) {
    return res.status(403).json({ error: 'Cannot remove officers outside your district' });
  }
  if (target.demoKey) {
    return res.status(400).json({ error: 'Default demo officer accounts cannot be removed' });
  }

  db.prepare(`UPDATE reports SET assignedOfficerId = NULL WHERE assignedOfficerId = ?`).run(targetId);
  db.prepare(`DELETE FROM notifications WHERE recipientUserId = ?`).run(targetId);
  db.prepare(`DELETE FROM users WHERE id = ?`).run(targetId);

  res.json({ message: `Removed ${target.officerSubRole} access for ${target.email}` });
});

// Zone Officer (EO or SI): list Sanitation Workers in their Town Panchayat / Corporation Zone
router.get('/workers', authenticate, requireZoneOfficer, (req, res) => {
  const actor = req.zoneActor;
  const isDglActor = String(actor.district || '').toLowerCase() === 'dindigul';
  const targetZoneId =
    isDglActor && req.query.zoneId && req.query.zoneId !== 'All'
      ? String(req.query.zoneId).trim()
      : actor.zoneId;

  let workers = [];
  if (targetZoneId && isDglActor && targetZoneId.startsWith('dgl-blk-')) {
    const blkSlug = targetZoneId.replace(/^dgl-blk-/, '');
    workers = db
      .prepare(
        `SELECT id, demoKey, name, email, officerSubRole, district, zoneId, zoneName, phone, createdAt
         FROM users WHERE role = 'WORKER' AND lower(district) = 'dindigul'
           AND (zoneId = ? OR zoneId LIKE ?${targetZoneId === 'dgl-blk-batlagundu' ? " OR zoneId = 'dgl-tp-batlagundu'" : ''})
         ORDER BY datetime(createdAt) DESC, id DESC`
      )
      .all(targetZoneId, `dgl-vp-${blkSlug}-%`);
  } else if (targetZoneId && isDglActor && targetZoneId === 'dgl-tp-batlagundu') {
    workers = db
      .prepare(
        `SELECT id, demoKey, name, email, officerSubRole, district, zoneId, zoneName, phone, createdAt
         FROM users WHERE role = 'WORKER' AND lower(district) = 'dindigul'
           AND zoneId IN ('dgl-tp-batlagundu', 'dgl-blk-batlagundu')
         ORDER BY datetime(createdAt) DESC, id DESC`
      )
      .all();
  } else if (targetZoneId) {
    workers = db
      .prepare(
        `SELECT id, demoKey, name, email, officerSubRole, district, zoneId, zoneName, phone, createdAt
         FROM users WHERE role = 'WORKER' AND zoneId = ?
         ORDER BY datetime(createdAt) DESC, id DESC`
      )
      .all(targetZoneId);
  } else {
    workers = db
      .prepare(
        `SELECT id, demoKey, name, email, officerSubRole, district, zoneId, zoneName, phone, createdAt
         FROM users WHERE role = 'WORKER' AND district = ?
         ORDER BY datetime(createdAt) DESC, id DESC`
      )
      .all(actor.district);
  }

  const countStmt = db.prepare(
    `SELECT COUNT(*) AS activeTasks FROM reports WHERE assignedWorkerId = ? AND status = 'Assigned'`
  );
  const enriched = workers.map((w) => ({
    ...w,
    activeTasks: countStmt.get(w.id)?.activeTasks || 0,
  }));

  res.json({ workers: enriched });
});

// Zone Officer (EO or SI): create Sanitation Worker login access in their Zone / selected Dindigul Panchayat
router.post('/workers', authenticate, requireZoneOfficer, (req, res) => {
  const actor = req.zoneActor;
  const isDglActor = String(actor.district || '').toLowerCase() === 'dindigul';
  const { name, email, password, phone = '', zoneId: bodyZoneId, zoneName: bodyZoneName } = req.body || {};

  if (!name || !email || !password) {
    return res.status(400).json({
      error: 'Worker Name, Login Email, and Password are required',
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

  const assignedZoneId =
    isDglActor && bodyZoneId && String(bodyZoneId).trim()
      ? String(bodyZoneId).trim()
      : actor.zoneId || null;
  const assignedZoneName =
    isDglActor && bodyZoneName && String(bodyZoneName).trim()
      ? String(bodyZoneName).trim()
      : actor.zoneName || `${actor.district || 'TN'} Zone`;

  const passwordHash = bcrypt.hashSync(String(password), 8);
  const info = db
    .prepare(
      `INSERT INTO users (name, email, passwordHash, role, officerSubRole, district, zoneId, zoneName, phone)
       VALUES (?, ?, ?, 'WORKER', 'Sanitation Worker', ?, ?, ?, ?)`
    )
    .run(
      String(name).trim(),
      String(email).trim().toLowerCase(),
      passwordHash,
      actor.district || 'Dindigul',
      assignedZoneId,
      assignedZoneName,
      String(phone).trim()
    );

  const created = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({
    message: `Sanitation Worker login created for ${assignedZoneName}`,
    worker: { ...sanitizeUser(created), activeTasks: 0 },
  });
});

// Zone Officer (EO or SI): update Sanitation Worker account in their Zone
router.patch('/workers/:id', authenticate, requireZoneOfficer, (req, res) => {
  const actor = req.zoneActor;
  const isDglActor = String(actor.district || '').toLowerCase() === 'dindigul';
  const targetId = Number(req.params.id);
  const target = db
    .prepare(`SELECT * FROM users WHERE id = ? AND role = 'WORKER'`)
    .get(targetId);

  if (!target) {
    return res.status(404).json({ error: 'Sanitation Worker account not found' });
  }
  if (isDglActor) {
    if (String(target.district || '').toLowerCase() !== 'dindigul') {
      return res.status(403).json({ error: 'Cannot edit sanitation workers outside Dindigul district' });
    }
  } else if (
    (actor.zoneId && target.zoneId !== actor.zoneId) ||
    (!actor.zoneId && actor.district && target.district !== actor.district)
  ) {
    return res.status(403).json({ error: 'Cannot edit sanitation workers outside your zone' });
  }

  const { name, email, password, phone } = req.body || {};
  const nextName = name !== undefined ? String(name).trim() : target.name;
  const nextEmail = email !== undefined ? String(email).trim().toLowerCase() : target.email;
  const nextPhone = phone !== undefined ? String(phone).trim() : target.phone || '';

  if (!nextName || !nextEmail) {
    return res.status(400).json({ error: 'Worker Name and Login Email are required' });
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
       SET name = ?, email = ?, passwordHash = ?, phone = ?
       WHERE id = ?`
    ).run(nextName, nextEmail, nextHash, nextPhone, targetId);
  } else {
    db.prepare(
      `UPDATE users
       SET name = ?, email = ?, phone = ?
       WHERE id = ?`
    ).run(nextName, nextEmail, nextPhone, targetId);
  }

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
  const activeTasks =
    db
      .prepare(`SELECT COUNT(*) AS activeTasks FROM reports WHERE assignedWorkerId = ? AND status = 'Assigned'`)
      .get(targetId)?.activeTasks || 0;

  res.json({
    message: `Updated Sanitation Worker ${updated.name}`,
    worker: { ...sanitizeUser(updated), activeTasks },
  });
});

// Zone Officer (EO or SI): remove custom-created Sanitation Worker account
router.delete('/workers/:id', authenticate, requireZoneOfficer, (req, res) => {
  const actor = req.zoneActor;
  const isDglActor = String(actor.district || '').toLowerCase() === 'dindigul';
  const targetId = Number(req.params.id);
  const target = db
    .prepare(`SELECT * FROM users WHERE id = ? AND role = 'WORKER'`)
    .get(targetId);

  if (!target) {
    return res.status(404).json({ error: 'Sanitation Worker account not found' });
  }
  if (isDglActor) {
    if (String(target.district || '').toLowerCase() !== 'dindigul') {
      return res.status(403).json({ error: 'Cannot remove sanitation workers outside Dindigul district' });
    }
  } else if (
    (actor.zoneId && target.zoneId !== actor.zoneId) ||
    (!actor.zoneId && actor.district && target.district !== actor.district)
  ) {
    return res.status(403).json({ error: 'Cannot remove sanitation workers outside your zone' });
  }
  if (target.demoKey) {
    return res.status(400).json({ error: 'Default demo sanitation worker accounts cannot be removed' });
  }

  db.prepare(`UPDATE reports SET assignedWorkerId = NULL WHERE assignedWorkerId = ?`).run(targetId);
  db.prepare(`DELETE FROM notifications WHERE recipientUserId = ?`).run(targetId);
  db.prepare(`DELETE FROM users WHERE id = ?`).run(targetId);

  res.json({ message: `Removed Sanitation Worker access for ${target.email}` });
});

module.exports = router;
