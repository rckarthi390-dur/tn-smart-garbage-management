const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('../db');
const { authenticate, optionalAuth, requireRole } = require('../middleware/auth');
const {
  detectLocationAndZone,
  distanceMeters,
  computeSeverityScore,
  isDindigulExecutiveOfficer,
  buildZoneScopeSql,
} = require('../services/geoService');

const router = express.Router();

const uploadsDir = path.join(__dirname, '..', '..', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, uploadsDir),
  filename: (_, file, cb) => {
    const ext = path.extname(file.originalname || '.jpg') || '.jpg';
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, unique);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
});

const REPORT_SELECT = `
  SELECT r.*,
    off.name AS assignedOfficerName,
    off.officerSubRole AS assignedOfficerSubRole,
    distAdm.name AS assignedDistrictAdminName,
    distAdm.zoneName AS assignedDistrictCollectorate,
    wrk.name AS assignedWorkerName,
    wrk.phone AS assignedWorkerPhone
  FROM reports r
  LEFT JOIN users off ON r.assignedOfficerId = off.id
  LEFT JOIN users distAdm ON r.assignedDistrictAdminId = distAdm.id
  LEFT JOIN users wrk ON r.assignedWorkerId = wrk.id
`;

function generateTicketCode(district) {
  const codes = {
    Dindigul: 'DGL',
    Madurai: 'MDU',
    Chennai: 'CHN',
    Coimbatore: 'CBE',
    Tiruchirappalli: 'TRY',
  };
  const prefix = codes[district] || 'TN';
  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM reports').get();
  const nextNum = String((countRow?.cnt || 0) + 1).padStart(3, '0');
  const rand = String(Math.floor(10 + Math.random() * 89));
  return `TN-${prefix}-2026-${nextNum}${rand}`;
}

router.get('/', optionalAuth, (req, res) => {
  const { district, status, category, zoneId, scope, guestToken } = req.query;
  const conditions = [];
  const params = [];

  let zoneScopeHandled = false;
  if (scope === 'mine') {
    if (req.user && req.user.role === 'CITIZEN') {
      if (guestToken) {
        conditions.push('(r.reportedByUserId = ? OR r.guestToken = ?)');
        params.push(req.user.id, guestToken);
      } else {
        conditions.push('r.reportedByUserId = ?');
        params.push(req.user.id);
      }
    } else if (guestToken) {
      conditions.push('r.guestToken = ?');
      params.push(guestToken);
    } else if (req.user) {
      conditions.push('r.reportedByUserId = ?');
      params.push(req.user.id);
    } else {
      return res.json({ reports: [] });
    }
  } else if (req.user && ['DISTRICT_ADMIN', 'ZONE_OFFICER', 'WORKER'].includes(req.user.role)) {
    // Strictly lock District Admins to their District, Panchayat/Zone Officers to their Panchayat/Zone, and Workers to their tasks
    if (req.user.role === 'DISTRICT_ADMIN' && req.user.district && req.user.district !== 'All') {
      conditions.push('lower(r.district) = lower(?)');
      params.push(req.user.district);
    } else if (req.user.role === 'ZONE_OFFICER') {
      const scopeSql = buildZoneScopeSql(req.user, zoneId);
      conditions.push(scopeSql.clause);
      params.push(...scopeSql.params);
      zoneScopeHandled = true;
    } else if (req.user.role === 'WORKER') {
      if (
        String(req.user.district || '').toLowerCase() === 'dindigul' &&
        zoneId &&
        zoneId !== 'All' &&
        zoneId !== '__assigned__'
      ) {
        const scopeSql = buildZoneScopeSql(req.user, zoneId);
        conditions.push(scopeSql.clause);
        params.push(...scopeSql.params);
        zoneScopeHandled = true;
      } else if (req.user.zoneId) {
        const scopeSql = buildZoneScopeSql(req.user, req.user.zoneId);
        conditions.push(`(r.assignedWorkerId = ? OR (${scopeSql.clause}))`);
        params.push(req.user.id, ...scopeSql.params);
        zoneScopeHandled = true;
      } else {
        conditions.push('r.assignedWorkerId = ?');
        params.push(req.user.id);
      }
    }
  }

  if (district && district !== 'All') {
    conditions.push('r.district = ?');
    params.push(district);
  }
  if (status && status !== 'All') {
    conditions.push('r.status = ?');
    params.push(status);
  }
  if (category && category !== 'All') {
    conditions.push('r.category = ?');
    params.push(category);
  }
  if (!zoneScopeHandled && zoneId && zoneId !== 'All') {
    conditions.push('r.zoneId = ?');
    params.push(zoneId);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `${REPORT_SELECT} ${where} ORDER BY datetime(r.createdAt) DESC, r.id DESC`;
  const reports = db.prepare(sql).all(...params);
  res.json({ reports });
});

router.get('/workers', authenticate, requireRole('ZONE_OFFICER', 'DISTRICT_ADMIN', 'STATE_ADMIN'), (req, res) => {
  let sql = `SELECT id, name, email, district, zoneId, zoneName, phone FROM users WHERE role = 'WORKER'`;
  const params = [];

  if (isDindigulExecutiveOfficer(req.user)) {
    const requestedZone = req.query.zoneId && req.query.zoneId !== 'All' ? req.query.zoneId : req.user.zoneId;
    const zoneWorkers = requestedZone
      ? db.prepare(`${sql} AND zoneId = ?`).all(requestedZone)
      : [];
    if (zoneWorkers.length > 0) {
      sql += ' AND zoneId = ?';
      params.push(requestedZone);
    } else {
      sql += ` AND lower(district) = 'dindigul'`;
    }
  } else if (req.user.role === 'ZONE_OFFICER' && req.user.zoneId) {
    sql += ' AND zoneId = ?';
    params.push(req.user.zoneId);
  } else if (req.user.role === 'DISTRICT_ADMIN' && req.user.district && req.user.district !== 'All') {
    sql += ' AND district = ?';
    params.push(req.user.district);
  } else if (req.query.zoneId) {
    sql += ' AND zoneId = ?';
    params.push(req.query.zoneId);
  }

  const workers = db.prepare(sql).all(...params);

  const countStmt = db.prepare(
    `SELECT COUNT(*) AS activeTasks FROM reports WHERE assignedWorkerId = ? AND status = 'Assigned'`
  );
  const enriched = workers.map((w) => ({
    ...w,
    activeTasks: countStmt.get(w.id)?.activeTasks || 0,
  }));

  res.json({ workers: enriched });
});

// List District Collectorate Admins (used by State Super Admin to assign & notify district collectorates)
router.get('/district-admins', authenticate, requireRole('STATE_ADMIN', 'DISTRICT_ADMIN'), (req, res) => {
  const admins = db
    .prepare(
      `SELECT id, demoKey, name, email, officerSubRole, district, zoneName, phone
       FROM users WHERE role = 'DISTRICT_ADMIN' ORDER BY district ASC, id DESC`
    )
    .all();
  res.json({ districtAdmins: admins });
});

// Get notifications for logged-in officer / District Collectorate
router.get('/notifications', authenticate, (req, res) => {
  const items = db
    .prepare(
      `SELECT * FROM notifications WHERE recipientUserId = ? ORDER BY datetime(createdAt) DESC, id DESC LIMIT 30`
    )
    .all(req.user.id);
  res.json({ notifications: items });
});

router.patch('/notifications/read-all', authenticate, (req, res) => {
  db.prepare(`UPDATE notifications SET isRead = 1 WHERE recipientUserId = ?`).run(req.user.id);
  res.json({ ok: true });
});

router.post('/', optionalAuth, upload.single('beforePhoto'), async (req, res) => {
  try {
    const {
      lat,
      lng,
      category,
      description = '',
      reportedByName = 'Public Citizen',
      guestToken = null,
      manualPanchayat = '',
      manualZoneId = '',
    } = req.body || {};

    const numLat = Number(lat);
    const numLng = Number(lng);

    if (Number.isNaN(numLat) || Number.isNaN(numLng)) {
      return res.status(400).json({ error: 'Live GPS coordinates (lat, lng) are required' });
    }
    if (!category) {
      return res.status(400).json({ error: 'Garbage category is required' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Live garbage photo capture is required' });
    }

    const activeReports = db
      .prepare(`SELECT * FROM reports WHERE status IN ('Pending', 'Assigned')`)
      .all();

    for (const existing of activeReports) {
      const dist = distanceMeters(numLat, numLng, existing.lat, existing.lng);
      if (dist <= 15) {
        try {
          fs.unlinkSync(req.file.path);
        } catch {}

        const newUpvotes = (existing.upvotes || 1) + 1;
        const newSeverity = computeSeverityScore(existing.category, newUpvotes);
        let tokens = [];
        try {
          tokens = JSON.parse(existing.upvotedByTokens || '[]');
        } catch {}
        if (guestToken && !tokens.includes(guestToken)) {
          tokens.push(guestToken);
        }

        db.prepare(`UPDATE reports SET upvotes = ?, severityScore = ?, upvotedByTokens = ? WHERE id = ?`).run(
          newUpvotes,
          newSeverity,
          JSON.stringify(tokens),
          existing.id
        );

        const nowIso = new Date().toISOString();
        const notifyRecipients = new Set();
        if (existing.assignedOfficerId) notifyRecipients.add(existing.assignedOfficerId);
        if (existing.assignedWorkerId) notifyRecipients.add(existing.assignedWorkerId);
        if (existing.assignedDistrictAdminId) notifyRecipients.add(existing.assignedDistrictAdminId);
        const dupWorkers = db
          .prepare(
            `SELECT id FROM users WHERE role = 'WORKER' AND (zoneId = ? OR (lower(zoneName) = lower(?) AND lower(district) = lower(?)))`
          )
          .all(existing.zoneId, existing.zoneName, existing.district);
        for (const w of dupWorkers) notifyRecipients.add(w.id);
        for (const recipientId of notifyRecipients) {
          db.prepare(
            `INSERT INTO notifications (recipientUserId, ticketCode, title, message, isRead, createdAt)
             VALUES (?, ?, ?, ?, 0, ?)`
          ).run(
            recipientId,
            existing.ticketCode,
            `Repeated Citizen Report • ${existing.ticketCode}`,
            `Another citizen reported ${existing.category} (${dist}m away) at ${existing.areaName || existing.zoneName}. Priority raised to ${newSeverity}/100.`,
            nowIso
          );
        }

        const merged = db.prepare(`${REPORT_SELECT} WHERE r.id = ?`).get(existing.id);
        return res.status(200).json({
          duplicate: true,
          distanceMeters: dist,
          message: `Duplicate detected within ${dist}m! Your report was merged & upvoted on existing ticket ${existing.ticketCode}.`,
          report: merged,
        });
      }
    }

    const geo = await detectLocationAndZone(numLat, numLng, {
      manualPanchayat,
      manualZoneId,
    });

    // Route strictly to the detected Panchayat / Zone EO or SI + Panchayat Sanitation Workers + District Admin
    const zoneOfficers = db
      .prepare(
        `SELECT id, name, officerSubRole, district, zoneId, zoneName
         FROM users
         WHERE role = 'ZONE_OFFICER'
           AND (zoneId = ? OR (lower(zoneName) = lower(?) AND lower(district) = lower(?)))`
      )
      .all(geo.zoneId, geo.zoneName, geo.district);
    const primaryOfficer = zoneOfficers[0] || null;

    const zoneWorkers = db
      .prepare(
        `SELECT id, name, district, zoneId, zoneName
         FROM users
         WHERE role = 'WORKER'
           AND (zoneId = ? OR (lower(zoneName) = lower(?) AND lower(district) = lower(?)))`
      )
      .all(geo.zoneId, geo.zoneName, geo.district);

    const districtAdmins = db
      .prepare(
        `SELECT id, name, district, zoneName
         FROM users
         WHERE role = 'DISTRICT_ADMIN' AND lower(district) = lower(?)`
      )
      .all(geo.district);
    const primaryDistrictAdmin = districtAdmins[0] || null;

    const ticketCode = generateTicketCode(geo.district);
    const beforePhotoUrl = `/uploads/${req.file.filename}`;
    const userId = req.user ? req.user.id : null;
    const reporterDisplay = req.user ? req.user.name : reportedByName || 'Public Citizen';
    const severityScore = computeSeverityScore(category, 1);

    const createdAt = new Date().toISOString();
    const info = db
      .prepare(
        `INSERT INTO reports (
          ticketCode, category, severityScore, description, status, lat, lng, address, areaName,
          district, zoneId, zoneName, panchayatUnion, localBodyType, routingMethod, distanceToZoneHqMeters,
          beforePhotoUrl, reportedByUserId, reportedByName, guestToken,
          assignedOfficerId, assignedDistrictAdminId, upvotes, createdAt
        ) VALUES (?, ?, ?, ?, 'Pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      )
      .run(
        ticketCode,
        category,
        severityScore,
        description.trim(),
        numLat,
        numLng,
        geo.address,
        geo.areaName,
        geo.district,
        geo.zoneId,
        geo.zoneName,
        geo.panchayatUnion || null,
        geo.localBodyType,
        geo.routingMethod,
        geo.distanceToZoneHqMeters,
        beforePhotoUrl,
        userId,
        reporterDisplay,
        guestToken,
        primaryOfficer ? primaryOfficer.id : null,
        primaryDistrictAdmin ? primaryDistrictAdmin.id : null,
        createdAt
      );

    // Notify ONLY the target Panchayat/Zone Officer(s) and District Admin(s)
    const insertNotif = db.prepare(
      `INSERT INTO notifications (recipientUserId, ticketCode, title, message, isRead, createdAt)
       VALUES (?, ?, ?, ?, 0, ?)`
    );

    for (const off of zoneOfficers) {
      insertNotif.run(
        off.id,
        ticketCode,
        `New Garbage Alert • ${geo.zoneName}`,
        `${category} reported at ${geo.areaName}. Address: ${geo.address}`,
        createdAt
      );
    }

    for (const wrk of zoneWorkers) {
      insertNotif.run(
        wrk.id,
        ticketCode,
        `New Panchayat Task • ${geo.zoneName}`,
        `${category} reported at ${geo.areaName}. Address: ${geo.address}`,
        createdAt
      );
    }

    for (const da of districtAdmins) {
      insertNotif.run(
        da.id,
        ticketCode,
        `New ${geo.district} Report • ${geo.zoneName}`,
        `${category} reported at ${geo.areaName} (${geo.zoneName}). Routed to Panchayat EO & Sanitation Worker(s).`,
        createdAt
      );
    }

    const created = db.prepare(`${REPORT_SELECT} WHERE r.id = ?`).get(info.lastInsertRowid);
    res.status(201).json({
      duplicate: false,
      message: `Ticket ${ticketCode} routed & notified to ${geo.zoneName} EO, Sanitation Worker(s) & ${geo.district} District Admin.`,
      report: created,
    });
  } catch (err) {
    console.error('Create report error:', err);
    res.status(500).json({ error: 'Failed to submit garbage report' });
  }
});

router.patch('/:id/assign', authenticate, requireRole('ZONE_OFFICER', 'DISTRICT_ADMIN', 'STATE_ADMIN'), (req, res) => {
  const reportId = Number(req.params.id);
  const { workerId, districtAdminId, zoneOfficerId } = req.body || {};

  const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(reportId);
  if (!report) return res.status(404).json({ error: 'Report not found' });

  if (req.user.role === 'DISTRICT_ADMIN' && req.user.district && req.user.district !== 'All') {
    if (String(report.district || '').toLowerCase() !== String(req.user.district).toLowerCase()) {
      return res.status(403).json({ error: 'Report is outside your district jurisdiction' });
    }
  }
  if (req.user.role === 'ZONE_OFFICER') {
    if (isDindigulExecutiveOfficer(req.user)) {
      if (String(report.district || '').toLowerCase() !== 'dindigul') {
        return res.status(403).json({ error: 'Report is outside Dindigul district' });
      }
    } else {
      const matchesZoneId = req.user.zoneId && report.zoneId === req.user.zoneId;
      const matchesOfficer = report.assignedOfficerId === req.user.id;
      const matchesZoneName =
        req.user.zoneName &&
        req.user.district &&
        String(report.zoneName || '').toLowerCase() === String(req.user.zoneName).toLowerCase() &&
        String(report.district || '').toLowerCase() === String(req.user.district).toLowerCase();
      if (!matchesZoneId && !matchesOfficer && !matchesZoneName) {
        return res.status(403).json({ error: 'Report is outside your geo-fenced zone' });
      }
    }
  }

  // State Super Admin assigns & notifies the District Collectorate
  if (districtAdminId) {
    const distAdmin = db
      .prepare(`SELECT * FROM users WHERE id = ? AND role = 'DISTRICT_ADMIN'`)
      .get(Number(districtAdminId));
    if (!distAdmin) {
      return res.status(400).json({ error: 'Valid District Collectorate is required' });
    }

    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE reports
       SET status = CASE WHEN status = 'Pending' THEN 'Assigned' ELSE status END,
           assignedDistrictAdminId = ?,
           escalatedAt = ?,
           assignedAt = COALESCE(assignedAt, ?)
       WHERE id = ?`
    ).run(distAdmin.id, nowIso, nowIso, reportId);

    db.prepare(
      `INSERT INTO notifications (recipientUserId, ticketCode, title, message, isRead, createdAt)
       VALUES (?, ?, ?, ?, 0, ?)`
    ).run(
      distAdmin.id,
      report.ticketCode,
      `Assigned by State Super Admin • ${report.ticketCode}`,
      `${report.category} at ${report.areaName} (${report.zoneName}) assigned to ${distAdmin.zoneName}.`,
      nowIso
    );

    const updated = db.prepare(`${REPORT_SELECT} WHERE r.id = ?`).get(reportId);
    return res.json({
      message: `Assigned & notification sent to ${distAdmin.zoneName} (${distAdmin.name})`,
      report: updated,
    });
  }

  // District Admin (or State Admin) assigns & notifies the Panchayat EO / Sanitary Inspector
  if (zoneOfficerId) {
    if (req.user.role === 'ZONE_OFFICER') {
      return res.status(403).json({ error: 'Zone Officers assign tasks to Sanitation Workers' });
    }
    const zoneOfficer = db
      .prepare(`SELECT * FROM users WHERE id = ? AND role = 'ZONE_OFFICER'`)
      .get(Number(zoneOfficerId));
    if (!zoneOfficer) {
      return res.status(400).json({ error: 'Valid Panchayat EO / Sanitary Inspector is required' });
    }
    if (
      req.user.role === 'DISTRICT_ADMIN' &&
      req.user.district &&
      req.user.district !== 'All' &&
      String(zoneOfficer.district || '').toLowerCase() !== String(req.user.district).toLowerCase()
    ) {
      return res.status(403).json({ error: 'Cannot assign to an officer outside your district' });
    }

    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE reports
       SET status = CASE WHEN status = 'Pending' THEN 'Assigned' ELSE status END,
           assignedOfficerId = ?,
           assignedDistrictAdminId = COALESCE(assignedDistrictAdminId, ?),
           assignedAt = COALESCE(assignedAt, ?)
       WHERE id = ?`
    ).run(
      zoneOfficer.id,
      req.user.role === 'DISTRICT_ADMIN' ? req.user.id : null,
      nowIso,
      reportId
    );

    db.prepare(
      `INSERT INTO notifications (recipientUserId, ticketCode, title, message, isRead, createdAt)
       VALUES (?, ?, ?, ?, 0, ?)`
    ).run(
      zoneOfficer.id,
      report.ticketCode,
      `Assigned by District Admin • ${report.ticketCode}`,
      `${report.category} at ${report.areaName} (${report.address || report.zoneName}) assigned to ${zoneOfficer.name} (${zoneOfficer.officerSubRole}).`,
      nowIso
    );

    const updated = db.prepare(`${REPORT_SELECT} WHERE r.id = ?`).get(reportId);
    return res.json({
      message: `Assigned & notification sent to ${zoneOfficer.name} (${zoneOfficer.zoneName})`,
      report: updated,
    });
  }

  const worker = db.prepare(`SELECT * FROM users WHERE id = ? AND role = 'WORKER'`).get(Number(workerId));
  if (!worker) {
    return res.status(400).json({ error: 'Valid Sanitation Worker is required' });
  }

  const nowIso = new Date().toISOString();
  db.prepare(
    `UPDATE reports
     SET status = 'Assigned',
         assignedWorkerId = ?,
         assignedOfficerId = COALESCE(assignedOfficerId, ?),
         assignedAt = ?
     WHERE id = ?`
  ).run(worker.id, req.user.id, nowIso, reportId);

  db.prepare(
    `INSERT INTO notifications (recipientUserId, ticketCode, title, message, isRead, createdAt)
     VALUES (?, ?, ?, ?, 0, ?)`
  ).run(
    worker.id,
    report.ticketCode,
    `Assigned Task • ${report.ticketCode}`,
    `${report.category} at ${report.areaName} (${report.zoneName}) assigned to you by ${req.user.name}.`,
    nowIso
  );

  const updated = db.prepare(`${REPORT_SELECT} WHERE r.id = ?`).get(reportId);
  res.json({ message: `Assigned to ${worker.name}`, report: updated });
});

router.patch(
  '/:id/resolve',
  authenticate,
  requireRole('WORKER', 'ZONE_OFFICER', 'STATE_ADMIN'),
  upload.single('afterPhoto'),
  (req, res) => {
    const reportId = Number(req.params.id);
    const { resolvedLat, resolvedLng, workerNotes = '' } = req.body || {};

    const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(reportId);
    if (!report) return res.status(404).json({ error: 'Report not found' });

    if (req.user.role === 'WORKER' && report.assignedWorkerId && report.assignedWorkerId !== req.user.id) {
      const bothDindigul =
        String(req.user.district || '').toLowerCase() === 'dindigul' &&
        String(report.district || '').toLowerCase() === 'dindigul';
      if (!bothDindigul) {
        return res.status(403).json({ error: 'Task is not assigned to you' });
      }
    }

    if (!req.file) {
      return res.status(400).json({ error: '"After Cleaning" photo proof is mandatory' });
    }

    const rLat = resolvedLat !== undefined ? Number(resolvedLat) : report.lat;
    const rLng = resolvedLng !== undefined ? Number(resolvedLng) : report.lng;
    const resolvedDistanceMeters =
      !Number.isNaN(rLat) && !Number.isNaN(rLng)
        ? distanceMeters(report.lat, report.lng, rLat, rLng)
        : 0;

    const afterPhotoUrl = `/uploads/${req.file.filename}`;

    db.prepare(
      `UPDATE reports
       SET status = 'Resolved',
           assignedWorkerId = COALESCE(assignedWorkerId, ?),
           afterPhotoUrl = ?,
           resolvedAt = ?,
           resolvedLat = ?,
           resolvedLng = ?,
           resolvedDistanceMeters = ?,
           workerNotes = ?
       WHERE id = ?`
    ).run(
      req.user.role === 'WORKER' ? req.user.id : null,
      afterPhotoUrl,
      new Date().toISOString(),
      rLat,
      rLng,
      resolvedDistanceMeters,
      workerNotes.trim(),
      reportId
    );

    const updated = db.prepare(`${REPORT_SELECT} WHERE r.id = ?`).get(reportId);
    res.json({
      message: `Ticket ${report.ticketCode} marked as Resolved with GPS proof (${resolvedDistanceMeters}m from spot).`,
      report: updated,
    });
  }
);

router.post('/:id/upvote', optionalAuth, (req, res) => {
  const reportId = Number(req.params.id);
  const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(reportId);
  if (!report) return res.status(404).json({ error: 'Report not found' });

  const nextUpvotes = (report.upvotes || 1) + 1;
  const nextSeverity = computeSeverityScore(report.category, nextUpvotes);
  db.prepare('UPDATE reports SET upvotes = ?, severityScore = ? WHERE id = ?').run(
    nextUpvotes,
    nextSeverity,
    reportId
  );
  const updated = db.prepare(`${REPORT_SELECT} WHERE r.id = ?`).get(reportId);
  res.json({ report: updated });
});

module.exports = router;
