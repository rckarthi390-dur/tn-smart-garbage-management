const express = require('express');
const db = require('../db');
const { optionalAuth } = require('../middleware/auth');
const { TN_DISTRICTS, TN_ZONES } = require('../data/tnZones');
const { computeDbscanHotspots, computeOptimalBinPlacements } = require('../services/geoService');

const router = express.Router();

router.get('/summary', optionalAuth, (req, res) => {
  const districtParam = req.query.district;
  let scopeDistrict = null;

  if (req.user?.role === 'DISTRICT_ADMIN' && req.user.district && req.user.district !== 'All') {
    scopeDistrict = req.user.district;
  } else if (districtParam && districtParam !== 'All') {
    scopeDistrict = districtParam;
  }

  let where = '';
  const params = [];
  if (scopeDistrict) {
    where = 'WHERE district = ?';
    params.push(scopeDistrict);
  } else if (req.user?.role === 'ZONE_OFFICER' && req.user.zoneId) {
    where = 'WHERE zoneId = ?';
    params.push(req.user.zoneId);
  }

  const reports = db.prepare(`SELECT * FROM reports ${where}`).all(...params);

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

  const allReports = scopeDistrict ? db.prepare('SELECT * FROM reports').all() : reports;
  const byDistrict = TN_DISTRICTS.map((d) => {
    const dr = allReports.filter((r) => r.district === d.name);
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

  const zonesPool = scopeDistrict
    ? TN_ZONES.filter((z) => z.district === scopeDistrict)
    : TN_ZONES;

  const byZone = zonesPool
    .map((z) => {
      const zr = reports.filter((r) => r.zoneId === z.zoneId);
      const zTotal = zr.length;
      const zPending = zr.filter((r) => r.status === 'Pending').length;
      const zAssigned = zr.filter((r) => r.status === 'Assigned').length;
      const zResolved = zr.filter((r) => r.status === 'Resolved').length;
      const zRate = zTotal > 0 ? Math.round((zResolved / zTotal) * 100) : 0;
      const off = officerByZone[z.zoneId];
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

  res.json({
    totals: {
      total,
      pending,
      assigned,
      resolved,
      resolutionRate,
      avgResolutionHours,
    },
    byDistrict,
    byZone,
    byCategory,
    hotspots,
    binPlacements,
  });
});

module.exports = router;
