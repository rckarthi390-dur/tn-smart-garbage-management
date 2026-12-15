const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'tn_garbage.db');
const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    demoKey TEXT UNIQUE,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    passwordHash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('STATE_ADMIN', 'DISTRICT_ADMIN', 'ZONE_OFFICER', 'WORKER', 'CITIZEN')),
    officerSubRole TEXT,
    district TEXT,
    zoneId TEXT,
    zoneName TEXT,
    phone TEXT,
    createdAt TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticketCode TEXT UNIQUE NOT NULL,
    category TEXT NOT NULL,
    severityScore INTEGER NOT NULL DEFAULT 50,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Assigned', 'Resolved')),
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    address TEXT,
    areaName TEXT,
    district TEXT NOT NULL,
    zoneId TEXT,
    zoneName TEXT,
    localBodyType TEXT,
    routingMethod TEXT DEFAULT 'polygon-geofence',
    distanceToZoneHqMeters REAL,
    beforePhotoUrl TEXT NOT NULL,
    afterPhotoUrl TEXT,
    reportedByUserId INTEGER,
    reportedByName TEXT,
    guestToken TEXT,
    assignedOfficerId INTEGER,
    assignedDistrictAdminId INTEGER,
    assignedWorkerId INTEGER,
    assignedAt TEXT,
    escalatedAt TEXT,
    resolvedAt TEXT,
    resolvedLat REAL,
    resolvedLng REAL,
    resolvedDistanceMeters REAL,
    workerNotes TEXT,
    upvotes INTEGER NOT NULL DEFAULT 1,
    upvotedByTokens TEXT DEFAULT '[]',
    createdAt TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (reportedByUserId) REFERENCES users(id),
    FOREIGN KEY (assignedOfficerId) REFERENCES users(id),
    FOREIGN KEY (assignedDistrictAdminId) REFERENCES users(id),
    FOREIGN KEY (assignedWorkerId) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recipientUserId INTEGER NOT NULL,
    ticketCode TEXT,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    isRead INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (recipientUserId) REFERENCES users(id)
  );

  CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);
  CREATE INDEX IF NOT EXISTS idx_reports_district ON reports(district);
  CREATE INDEX IF NOT EXISTS idx_reports_zone ON reports(zoneId);
  CREATE INDEX IF NOT EXISTS idx_reports_coords ON reports(lat, lng);
  CREATE INDEX IF NOT EXISTS idx_reports_created ON reports(createdAt);
  CREATE INDEX IF NOT EXISTS idx_reports_reporter ON reports(reportedByUserId);
  CREATE INDEX IF NOT EXISTS idx_reports_guest ON reports(guestToken);
  CREATE INDEX IF NOT EXISTS idx_reports_worker ON reports(assignedWorkerId);
  CREATE INDEX IF NOT EXISTS idx_reports_officer ON reports(assignedOfficerId);
  CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(recipientUserId, isRead);
`);

// Safe column migrations if upgrading an existing SQLite DB file
try {
  db.exec('ALTER TABLE reports ADD COLUMN assignedDistrictAdminId INTEGER;');
} catch {}
try {
  db.exec('ALTER TABLE reports ADD COLUMN escalatedAt TEXT;');
} catch {}
try {
  db.exec('ALTER TABLE reports ADD COLUMN panchayatUnion TEXT;');
} catch {}
try {
  db.exec(`
    UPDATE reports
    SET zoneId = 'dgl-blk-batlagundu',
        zoneName = 'Batlagundu Panchayat Union (வத்தலகுண்டு)',
        localBodyType = 'Panchayat Union (ஊராட்சி ஒன்றியம்)',
        assignedOfficerId = NULL
    WHERE zoneId = 'dgl-corp-central'
      AND lower(COALESCE(panchayatUnion, '')) LIKE '%batlagundu%';
  `);
} catch {}

module.exports = db;
