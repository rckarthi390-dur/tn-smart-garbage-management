const express = require('express');
const db = require('../db');
const { TN_DISTRICTS, getZonesFeatureCollection } = require('../data/tnZones');
const { detectLocationAndZone, distanceMeters } = require('../services/geoService');

const router = express.Router();

router.get('/districts', (req, res) => {
  res.json({
    stateCenter: { lat: 11.1271, lng: 78.6569, zoom: 7 },
    districts: TN_DISTRICTS,
  });
});

router.get('/zones', (req, res) => {
  const { district } = req.query;
  res.json(getZonesFeatureCollection(district));
});

router.post('/detect', async (req, res) => {
  const { lat, lng } = req.body || {};
  if (lat === undefined || lng === undefined || Number.isNaN(Number(lat)) || Number.isNaN(Number(lng))) {
    return res.status(400).json({ error: 'Valid numeric lat and lng are required' });
  }

  try {
    const detected = await detectLocationAndZone(Number(lat), Number(lng));

    const activeReports = db
      .prepare(
        `SELECT id, ticketCode, category, status, lat, lng, areaName, zoneName, upvotes, beforePhotoUrl, createdAt
         FROM reports WHERE status IN ('Pending', 'Assigned')`
      )
      .all();

    let nearbyDuplicate = null;
    for (const r of activeReports) {
      const dist = distanceMeters(Number(lat), Number(lng), r.lat, r.lng);
      if (dist <= 15) {
        nearbyDuplicate = { ...r, distanceMeters: dist };
        break;
      }
    }

    const officer = db
      .prepare(
        `SELECT id, name, officerSubRole, zoneName, phone
         FROM users WHERE role = 'ZONE_OFFICER' AND zoneId = ? LIMIT 1`
      )
      .get(detected.zoneId);

    res.json({
      ...detected,
      assignedOfficer: officer || null,
      nearbyDuplicate,
    });
  } catch (err) {
    console.error('Geo detect error:', err);
    res.status(500).json({ error: 'Failed to detect Tamil Nadu administrative zone' });
  }
});

module.exports = router;
