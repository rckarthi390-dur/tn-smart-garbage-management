const turf = require('@turf/turf');
const db = require('../db');
const { TN_DISTRICTS, TN_ZONES } = require('../data/tnZones');

function toTitleCase(str) {
  return String(str || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function slugifyZone(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

const ZONE_STOP_WORDS = new Set([
  'town',
  'panchayat',
  'panchayathu',
  'panchayath',
  'tp',
  'village',
  'gram',
  'municipal',
  'municipality',
  'corporation',
  'corp',
  'greater',
  'zone',
  'ward',
  'wards',
  'central',
  'north',
  'south',
  'east',
  'west',
  'district',
  'collectorate',
  'admin',
  'tamil',
  'nadu',
  'india',
  'local',
  'body',
]);

function extractZoneKeywords(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !ZONE_STOP_WORDS.has(w));
}

/**
 * Reverse geocode coordinates using OpenStreetMap Nominatim API
 * with an automatic offline/timeout fallback to Tamil Nadu district & zone geometry.
 */
async function reverseGeocodeNominatim(lat, lng) {
  const userAgent =
    process.env.NOMINATIM_USER_AGENT ||
    'TN-SmartGarbage-CollegeProject/1.0';

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3000);

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&zoom=16&addressdetails=1`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': userAgent,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!res.ok) {
      throw new Error(`Nominatim HTTP ${res.status}`);
    }

    const data = await res.json();
    const addr = data.address || {};

    const rawDistrict =
      addr.state_district || addr.county || addr.city || addr.town || '';
    const areaName =
      addr.suburb ||
      addr.neighbourhood ||
      addr.village ||
      addr.town ||
      addr.road ||
      addr.city_district ||
      'Local Street';
    const panchayatHint =
      addr.village ||
      addr.town ||
      addr.municipality ||
      addr.suburb ||
      addr.city_district ||
      addr.neighbourhood ||
      '';

    const addressTokens = [
      addr.village,
      addr.town,
      addr.municipality,
      addr.suburb,
      addr.neighbourhood,
      addr.city_district,
      addr.city,
      addr.county,
      addr.road,
      data.display_name,
    ]
      .filter(Boolean)
      .map((v) => String(v).trim().toLowerCase());

    return {
      source: 'nominatim',
      displayName: data.display_name || `${areaName}, Tamil Nadu`,
      areaName,
      panchayatHint: panchayatHint ? String(panchayatHint).trim() : '',
      addressTokens,
      rawDistrict: rawDistrict.replace(/\s*District$/i, '').trim(),
      state: addr.state || 'Tamil Nadu',
    };
  } catch {
    clearTimeout(timeoutId);
    return {
      source: 'turf-fallback',
      displayName: null,
      areaName: null,
      panchayatHint: '',
      addressTokens: [],
      rawDistrict: null,
      state: 'Tamil Nadu',
    };
  }
}

function normalizeDistrict(rawDistrict, lat, lng) {
  if (rawDistrict) {
    const cleaned = String(rawDistrict).replace(/\s*District$/i, '').trim();
    const lower = cleaned.toLowerCase();
    if (lower.includes('dindigul')) return 'Dindigul';
    if (lower.includes('madurai')) return 'Madurai';
    if (lower.includes('chennai')) return 'Chennai';
    if (lower.includes('coimbatore')) return 'Coimbatore';
    if (lower.includes('tiruchirappalli') || lower.includes('trichy')) {
      return 'Tiruchirappalli';
    }
    if (cleaned.length >= 3) {
      return toTitleCase(cleaned);
    }
  }

  for (const d of TN_DISTRICTS) {
    const { minLat, maxLat, minLng, maxLng } = d.bbox;
    if (lat >= minLat && lat <= maxLat && lng >= minLng && lng <= maxLng) {
      return d.name;
    }
  }

  const pt = turf.point([lng, lat]);
  let nearest = TN_DISTRICTS[0];
  let minDist = Infinity;
  for (const d of TN_DISTRICTS) {
    const dist = turf.distance(pt, turf.point([d.center.lng, d.center.lat]), {
      units: 'kilometers',
    });
    if (dist < minDist) {
      minDist = dist;
      nearest = d;
    }
  }
  return nearest.name;
}

function matchRegisteredZoneOfficer(district, addressTokens) {
  if (!addressTokens || addressTokens.length === 0) return null;
  let officers = [];
  try {
    officers = db
      .prepare(
        `SELECT id, name, officerSubRole, district, zoneId, zoneName
         FROM users WHERE role = 'ZONE_OFFICER' AND zoneName IS NOT NULL`
      )
      .all();
  } catch {
    return null;
  }

  const combinedText = addressTokens.join(' | ');
  const sorted = [...officers].sort((a, b) => {
    const aSame = (a.district || '').toLowerCase() === (district || '').toLowerCase() ? 0 : 1;
    const bSame = (b.district || '').toLowerCase() === (district || '').toLowerCase() ? 0 : 1;
    return aSame - bSame;
  });

  for (const off of sorted) {
    const keywords = extractZoneKeywords(off.zoneName);
    if (keywords.length === 0) continue;
    // Match when all meaningful words (usually the town/panchayat name like "nilakottai" or "chinnalapatti") appear in Nominatim address
    const allMatched = keywords.every((kw) => combinedText.includes(kw));
    if (allMatched) {
      return off;
    }
  }
  return null;
}

/**
 * Detect District & Panchayat/Zone via Turf.js Point-in-Polygon + Nominatim Reverse Geocoding
 */
async function detectLocationAndZone(lat, lng) {
  const numLat = Number(lat);
  const numLng = Number(lng);
  const point = turf.point([numLng, numLat]);

  let matchedZone = null;
  let routingMethod = 'polygon-geofence';

  for (const zone of TN_ZONES) {
    const poly = turf.polygon(zone.geometry.coordinates);
    if (turf.booleanPointInPolygon(point, poly)) {
      matchedZone = zone;
      break;
    }
  }

  const geo = await reverseGeocodeNominatim(numLat, numLng);

  let district = matchedZone
    ? matchedZone.district
    : normalizeDistrict(geo.rawDistrict, numLat, numLng);

  // If outside hardcoded GeoJSON polygons, match the Nominatim address against registered EOs/SIs in DB
  if (!matchedZone) {
    const matchedOfficer = matchRegisteredZoneOfficer(district, geo.addressTokens);
    if (matchedOfficer) {
      routingMethod = 'nominatim-panchayat-match';
      district = matchedOfficer.district || district;
      const isTP =
        (matchedOfficer.officerSubRole || '').includes('EO') ||
        (matchedOfficer.zoneName || '').toLowerCase().includes('panchayat');
      matchedZone = {
        zoneId: matchedOfficer.zoneId,
        name: matchedOfficer.zoneName,
        shortName: matchedOfficer.zoneName,
        district,
        localBodyType: isTP ? 'Town Panchayat' : 'Municipal Corporation',
        officerTitle: matchedOfficer.officerSubRole || 'Executive Officer (EO)',
        wardRange: matchedOfficer.zoneName,
        hq: { lat: numLat, lng: numLng },
      };
    } else if (
      geo.panchayatHint &&
      geo.panchayatHint.toLowerCase() !== district.toLowerCase()
    ) {
      routingMethod = 'nominatim-localbody';
      const cleanPanchayat = toTitleCase(geo.panchayatHint);
      const zoneSlug = `${district.toLowerCase().slice(0, 3)}-${slugifyZone(cleanPanchayat)}`;
      const looksUrban = /city|corporation|metro|chennai|madurai|coimbatore/i.test(cleanPanchayat);
      matchedZone = {
        zoneId: zoneSlug,
        name: looksUrban ? `${cleanPanchayat} Municipal Zone` : `${cleanPanchayat} Town Panchayat`,
        shortName: cleanPanchayat,
        district,
        localBodyType: looksUrban ? 'Municipality / Corporation' : 'Town Panchayat',
        officerTitle: looksUrban ? 'Sanitary Inspector (SI)' : 'Executive Officer (EO)',
        wardRange: cleanPanchayat,
        hq: { lat: numLat, lng: numLng },
      };
    } else {
      routingMethod = 'nearest-zone-fallback';
      const districtZones = TN_ZONES.filter(
        (z) => z.district.toLowerCase() === district.toLowerCase()
      );
      const pool = districtZones.length > 0 ? districtZones : TN_ZONES;

      let minDist = Infinity;
      for (const z of pool) {
        const dist = turf.distance(point, turf.point([z.hq.lng, z.hq.lat]), {
          units: 'meters',
        });
        if (dist < minDist) {
          minDist = dist;
          matchedZone = z;
        }
      }
    }
  }

  const distanceToZoneHqMeters = Math.round(
    turf.distance(
      point,
      turf.point([matchedZone.hq.lng, matchedZone.hq.lat]),
      { units: 'meters' }
    )
  );

  const areaName =
    geo.areaName ||
    matchedZone.shortName ||
    `${district} Municipal Area`;

  const address =
    geo.displayName ||
    `${areaName}, ${matchedZone.name}, ${district} District, Tamil Nadu`;

  return {
    lat: numLat,
    lng: numLng,
    district,
    zoneId: matchedZone.zoneId,
    zoneName: matchedZone.name,
    shortName: matchedZone.shortName,
    localBodyType: matchedZone.localBodyType,
    officerTitle: matchedZone.officerTitle,
    wardRange: matchedZone.wardRange,
    routingMethod,
    distanceToZoneHqMeters,
    areaName,
    address,
    geocoderSource: geo.source,
  };
}

function distanceMeters(lat1, lng1, lat2, lng2) {
  return Math.round(
    turf.distance(
      turf.point([Number(lng1), Number(lat1)]),
      turf.point([Number(lng2), Number(lat2)]),
      { units: 'meters' }
    )
  );
}

/**
 * CleanGreen-AI inspired waste severity score (0-100)
 */
function computeSeverityScore(category, upvotes = 1) {
  const baseMap = {
    'Animals Dead': 92,
    'Dead Animal': 92,
    'Overflowing Bin': 74,
    'Road Dumping': 68,
    'Plastic Waste': 58,
  };
  const base = baseMap[category] || 60;
  return Math.min(100, base + Math.max(0, upvotes - 1) * 4);
}

/**
 * CleanGreen-AI inspired DBSCAN Hotspot Clustering
 */
function computeDbscanHotspots(reports, epsMeters = 1500, minPts = 2) {
  const n = reports.length;
  const visited = new Array(n).fill(false);
  const clusterId = new Array(n).fill(-1);
  let currentCluster = 0;

  function regionQuery(idx) {
    const neighbors = [];
    for (let i = 0; i < n; i++) {
      const d = distanceMeters(
        reports[idx].lat,
        reports[idx].lng,
        reports[i].lat,
        reports[i].lng
      );
      if (d <= epsMeters) neighbors.push(i);
    }
    return neighbors;
  }

  for (let i = 0; i < n; i++) {
    if (visited[i]) continue;
    visited[i] = true;
    const neighbors = regionQuery(i);
    if (neighbors.length < minPts) continue;

    clusterId[i] = currentCluster;
    const queue = [...neighbors];
    while (queue.length > 0) {
      const j = queue.shift();
      if (!visited[j]) {
        visited[j] = true;
        const jNeighbors = regionQuery(j);
        if (jNeighbors.length >= minPts) {
          for (const k of jNeighbors) {
            if (!queue.includes(k)) queue.push(k);
          }
        }
      }
      if (clusterId[j] === -1) {
        clusterId[j] = currentCluster;
      }
    }
    currentCluster++;
  }

  const clusters = [];
  for (let c = 0; c < currentCluster; c++) {
    const members = reports.filter((_, idx) => clusterId[idx] === c);
    const avgLat = members.reduce((s, r) => s + r.lat, 0) / members.length;
    const avgLng = members.reduce((s, r) => s + r.lng, 0) / members.length;
    const unresolvedCount = members.filter((r) => r.status !== 'Resolved').length;
    clusters.push({
      clusterId: c + 1,
      centerLat: Number(avgLat.toFixed(6)),
      centerLng: Number(avgLng.toFixed(6)),
      reportCount: members.length,
      unresolvedCount,
      district: members[0].district,
      zoneName: members[0].zoneName,
      radiusMeters: epsMeters,
      severity: unresolvedCount >= 3 ? 'High' : unresolvedCount >= 1 ? 'Medium' : 'Cleared',
    });
  }

  return clusters;
}

/**
 * CleanGreen-AI inspired MCLP (Maximal Covering Location Problem) greedy bin placement solver.
 * Recommends up to `maxBins` optimal new smart bin centroids covering the highest demand weight.
 */
function computeOptimalBinPlacements(reports, coverageRadiusMeters = 800, maxBins = 3) {
  const active = reports.filter((r) => r.status !== 'Resolved');
  if (active.length === 0) return [];

  const uncovered = new Set(active.map((_, idx) => idx));
  const placements = [];

  for (let k = 0; k < maxBins && uncovered.size > 0; k++) {
    let bestIdx = -1;
    let bestCovered = [];
    let bestScore = -1;

    for (const candidateIdx of uncovered) {
      const cand = active[candidateIdx];
      const covered = [];
      let score = 0;
      for (const targetIdx of uncovered) {
        const tgt = active[targetIdx];
        const d = distanceMeters(cand.lat, cand.lng, tgt.lat, tgt.lng);
        if (d <= coverageRadiusMeters) {
          covered.push(targetIdx);
          score += tgt.upvotes || 1;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestIdx = candidateIdx;
        bestCovered = covered;
      }
    }

    if (bestIdx === -1 || bestCovered.length === 0) break;

    const group = bestCovered.map((idx) => active[idx]);
    const optLat = group.reduce((s, r) => s + r.lat, 0) / group.length;
    const optLng = group.reduce((s, r) => s + r.lng, 0) / group.length;

    placements.push({
      binRank: k + 1,
      lat: Number(optLat.toFixed(6)),
      lng: Number(optLng.toFixed(6)),
      district: group[0].district,
      zoneName: group[0].zoneName,
      areaHint: group[0].areaName,
      coveredReports: group.length,
      demandWeight: bestScore,
      coverageRadiusMeters,
    });

    for (const idx of bestCovered) {
      uncovered.delete(idx);
    }
  }

  return placements;
}

module.exports = {
  detectLocationAndZone,
  distanceMeters,
  computeSeverityScore,
  computeDbscanHotspots,
  computeOptimalBinPlacements,
};
