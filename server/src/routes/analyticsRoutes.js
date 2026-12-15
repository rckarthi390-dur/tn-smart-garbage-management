const express = require('express');
const db = require('../db');
const { optionalAuth } = require('../middleware/auth');
const { TN_DISTRICTS, TN_ZONES } = require('../data/tnZones');
const {
  computeDbscanHotspots,
  computeOptimalBinPlacements,
  buildZoneScopeSql,
} = require('../services/geoService');

const router = express.Router();

function toUtcDateStr(val) {
  if (!val) return '';
  const norm = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(String(val).trim())
    ? `${String(val).trim().replace(' ', 'T')}Z`
    : String(val);
  const d = new Date(norm);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

router.get('/summary', optionalAuth, (req, res) => {
  const districtParam = req.query.district;
  const zoneDistrictParam = req.query.zoneDistrict;
  const yearParam = req.query.year; // e.g. '2026'
  const monthParam = req.query.month; // e.g. '2026-11'
  const dateParam = req.query.date; // e.g. '2026-11-14'

  let scopeDistrict = null;

  if (req.user?.role === 'DISTRICT_ADMIN') {
    if (districtParam && districtParam !== 'All') {
      scopeDistrict = districtParam;
    } else if (req.user.district && req.user.district !== 'All') {
      scopeDistrict = req.user.district;
    }
  } else if (districtParam && districtParam !== 'All') {
    scopeDistrict = districtParam;
  }

  const zoneParam = req.query.zoneId;
  let where = '';
  const params = [];
  if (req.user?.role === 'ZONE_OFFICER') {
    const scopeSql = buildZoneScopeSql(req.user, zoneParam);
    where = `WHERE ${scopeSql.clause}`;
    params.push(...scopeSql.params);
  } else if (scopeDistrict) {
    where = 'WHERE lower(r.district) = lower(?)';
    params.push(scopeDistrict);
  }

  const baseReports = db
    .prepare(
      `SELECT r.*,
        off.name AS assignedOfficerName,
        wrk.name AS assignedWorkerName
       FROM reports r
       LEFT JOIN users off ON r.assignedOfficerId = off.id
       LEFT JOIN users wrk ON r.assignedWorkerId = wrk.id
       ${where}
       ORDER BY datetime(r.createdAt) DESC, r.id DESC`
    )
    .all(...params);
  const allDbReports =
    scopeDistrict || req.user?.role === 'ZONE_OFFICER'
      ? db
          .prepare(
            `SELECT r.*,
              off.name AS assignedOfficerName,
              wrk.name AS assignedWorkerName
             FROM reports r
             LEFT JOIN users off ON r.assignedOfficerId = off.id
             LEFT JOIN users wrk ON r.assignedWorkerId = wrk.id
             ORDER BY datetime(r.createdAt) DESC, r.id DESC`
          )
          .all()
      : baseReports;

  // Collect available YYYY-MM months for easy UI filtering
  const monthSet = new Set();
  for (const r of allDbReports) {
    const ds = toUtcDateStr(r.createdAt);
    if (ds) monthSet.add(ds.slice(0, 7));
  }
  const availableMonths = Array.from(monthSet).sort((a, b) => b.localeCompare(a));

  const matchesDateFilter = (r) => {
    const ds = toUtcDateStr(r.createdAt);
    if (!ds) return false;
    if (dateParam) return ds === dateParam;
    if (monthParam && monthParam !== 'All') {
      if (/^\d{4}-\d{2}$/.test(monthParam)) {
        return ds.startsWith(monthParam);
      }
      if (/^\d{2}$/.test(monthParam)) {
        if (yearParam && yearParam !== 'All') {
          return ds.startsWith(`${yearParam}-${monthParam}`);
        }
        return ds.slice(5, 7) === monthParam;
      }
    }
    if (yearParam && yearParam !== 'All') return ds.startsWith(`${yearParam}-`);
    return true;
  };

  const reports = baseReports.filter(matchesDateFilter);
  const allReports = allDbReports.filter(matchesDateFilter);

  const total = reports.length;
  const pending = reports.filter((r) => r.status === 'Pending').length;
  const assigned = reports.filter((r) => r.status === 'Assigned').length;
  const resolved = reports.filter((r) => r.status === 'Resolved').length;
  const resolutionRate = total > 0 ? Math.round((resolved / total) * 100) : 0;

  const resolvedWithTimes = reports.filter((r) => r.status === 'Resolved' && r.resolvedAt && r.createdAt);
  let avgResolutionHours = 0;
  if (resolvedWithTimes.length > 0) {
    const totalHrs = resolvedWithTimes.reduce((sum, r) => {
      const diff = (new Date(r.resolvedAt).getTime() - new Date(r.createdAt).getTime()) / (1000 * 3600);
      return sum + Math.max(0.1, diff);
    }, 0);
    avgResolutionHours = Number((totalHrs / resolvedWithTimes.length).toFixed(1));
  }

  const districtPool =
    req.user?.role === 'ZONE_OFFICER' &&
    req.user.district &&
    req.user.district !== 'All'
      ? TN_DISTRICTS.filter((d) => d.name.toLowerCase() === req.user.district.toLowerCase())
      : scopeDistrict
      ? TN_DISTRICTS.filter((d) => d.name.toLowerCase() === scopeDistrict.toLowerCase())
      : TN_DISTRICTS;

  const byDistrict = districtPool.map((d) => {
    const dr = allReports.filter((r) => (r.district || '').toLowerCase() === d.name.toLowerCase());
    const dTotal = dr.length;
    const dPending = dr.filter((r) => r.status === 'Pending').length;
    const dAssigned = dr.filter((r) => r.status === 'Assigned').length;
    const dResolved = dr.filter((r) => r.status === 'Resolved').length;
    const dRate = dTotal > 0 ? Math.round((dResolved / dTotal) * 100) : 0;
    return {
      district: d.name,
      total: dTotal,
      pending: dPending,
      assigned: dAssigned,
      resolved: dResolved,
      resolutionRate: dRate,
    };
  }).sort((a, b) => b.resolutionRate - a.resolutionRate || b.total - a.total);

  const officers = db
    .prepare(`SELECT id, name, officerSubRole, district, zoneId, zoneName FROM users WHERE role = 'ZONE_OFFICER'`)
    .all();
  const officerByZone = Object.fromEntries(officers.map((o) => [o.zoneId, o]));

  const effectiveZoneDistrict =
    zoneDistrictParam && zoneDistrictParam !== 'All'
      ? zoneDistrictParam
      : scopeDistrict;

  const customOfficerZones = officers
    .filter((o) => o.zoneId && !TN_ZONES.some((z) => z.zoneId === o.zoneId))
    .map((o) => ({
      zoneId: o.zoneId,
      name: o.zoneName,
      shortName: o.zoneName,
      district: o.district,
      localBodyType: (o.officerSubRole || '').includes('EO') ? 'Town Panchayat' : 'Municipal Corporation',
      officerTitle: o.officerSubRole || 'Executive Officer (EO)',
    }));
  const allKnownZones = [...TN_ZONES, ...customOfficerZones];

  const zonesPool =
    req.user?.role === 'ZONE_OFFICER' && req.user.zoneId
      ? allKnownZones.filter((z) => z.zoneId === req.user.zoneId)
      : effectiveZoneDistrict
      ? allKnownZones.filter((z) => (z.district || '').toLowerCase() === effectiveZoneDistrict.toLowerCase())
      : allKnownZones;

  const byZone = zonesPool
    .map((z) => {
      const zr = allReports.filter((r) => r.zoneId === z.zoneId);
      const zTotal = zr.length;
      const zPending = zr.filter((r) => r.status === 'Pending').length;
      const zAssigned = zr.filter((r) => r.status === 'Assigned').length;
      const zResolved = zr.filter((r) => r.status === 'Resolved').length;
      const zRate = zTotal > 0 ? Math.round((zResolved / zTotal) * 100) : 0;
      const off = officerByZone[z.zoneId];
      const latestDate = zr.length
        ? zr
            .map((r) => toUtcDateStr(r.createdAt))
            .sort((a, b) => b.localeCompare(a))[0]
        : null;
      return {
        zoneId: z.zoneId,
        zoneName: z.name,
        shortName: z.shortName,
        district: z.district,
        localBodyType: z.localBodyType,
        officerName: off ? off.name : 'Unassigned',
        officerSubRole: off ? off.officerSubRole : z.officerTitle,
        total: zTotal,
        pending: zPending,
        assigned: zAssigned,
        resolved: zResolved,
        resolutionRate: zRate,
        latestDate,
      };
    })
    .sort((a, b) => b.total - a.total || b.resolutionRate - a.resolutionRate);

  const categories = ['Overflowing Bin', 'Road Dumping', 'Animals Dead', 'Plastic Waste'];
  const byCategory = categories.map((cat) => ({
    category: cat,
    count: reports.filter((r) =>
      cat === 'Animals Dead' ? r.category === 'Animals Dead' || r.category === 'Dead Animal' : r.category === cat
    ).length,
  }));

  // CleanGreen-AI spatial engines
  const hotspots = computeDbscanHotspots(reports, 1500, 2);
  const binPlacements = computeOptimalBinPlacements(reports, 800, 3);

  const matchingReports = allReports.filter((r) => {
    if (req.user?.role === 'ZONE_OFFICER') {
      return (
        (req.user.zoneId && r.zoneId === req.user.zoneId) ||
        r.assignedOfficerId === req.user.id ||
        (req.user.zoneName &&
          req.user.district &&
          String(r.zoneName || '').toLowerCase() === String(req.user.zoneName).toLowerCase() &&
          String(r.district || '').toLowerCase() === String(req.user.district).toLowerCase())
      );
    }
    if (effectiveZoneDistrict) {
      return String(r.district || '').toLowerCase() === effectiveZoneDistrict.toLowerCase();
    }
    return true;
  });

  res.json({
    totals: {
      total,
      pending,
      assigned,
      resolved,
      resolutionRate,
      avgResolutionHours,
    },
    availableMonths,
    byDistrict,
    byZone,
    byCategory,
    hotspots,
    binPlacements,
    matchingReports,
  });
});

module.exports = router;
