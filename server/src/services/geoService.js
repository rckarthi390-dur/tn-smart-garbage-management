const turf = require('@turf/turf');
const db = require('../db');
const { TN_DISTRICTS, TN_ZONES } = require('../data/tnZones');
const { DINDIGUL_BLOCKS, DINDIGUL_TOWN_PANCHAYATS } = require('../data/dindigulPanchayats');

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
    const offDistLower = String(off.district || '').toLowerCase();
    const distLower = String(district || '').toLowerCase();
    // Exclude the district name itself (e.g. "dindigul") so "Dindigul Corporation Central Zone" never steals rural blocks like Batlagundu
    const keywords = extractZoneKeywords(off.zoneName).filter(
      (kw) => kw !== distLower && kw !== offDistLower && kw !== 'trichy'
    );
    if (keywords.length === 0) continue;
    const allMatched = keywords.every((kw) => new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(combinedText));
    if (allMatched) {
      return off;
    }
  }
  return null;
}

function normalizeVillageName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/\./g, ' ')
    .replace(/-/g, ' ')
    .replace(/patty\b/g, 'patti')
    .replace(/vattalkundu/g, 'batlagundu')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchDindigulTownPanchayat(panchayatHint, addressTokens, lat, lng) {
  const hintNorm = normalizeVillageName(panchayatHint);
  const combinedNorm = normalizeVillageName((addressTokens || []).join(' | '));
  const pt = turf.point([lng, lat]);

  const matchesTp = (tp, text) => {
    if (!text) return false;
    const names = [tp.en, tp.shortEn, ...(tp.aliases || [])]
      .filter(Boolean)
      .map((n) => normalizeVillageName(n));
    return (
      names.some((n) => new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text)) ||
      (tp.ta && text.includes(tp.ta))
    );
  };

  // 1. Exact match on Nominatim's primary town/village hint (e.g. "Pattiveeranpatti" before county "Nilakkottai")
  if (hintNorm) {
    const exactHint = DINDIGUL_TOWN_PANCHAYATS.find((tp) => matchesTp(tp, hintNorm));
    if (exactHint) return { tp: exactHint, method: 'dindigul-town-panchayat' };
  }

  // 2. Match within Nominatim full address tokens (prefer specific towns over county-ambiguous names)
  if (combinedNorm) {
    const matches = DINDIGUL_TOWN_PANCHAYATS.filter((tp) => matchesTp(tp, combinedNorm)).map((tp) => ({
      tp,
      dist: turf.distance(pt, turf.point([tp.hq.lng, tp.hq.lat]), { units: 'meters' }),
    }));
    if (matches.length > 0) {
      matches.sort((a, b) => a.dist - b.dist);
      // Only take if within reasonable range or exact street-level address
      if (matches[0].dist <= 15000) {
        return { tp: matches[0].tp, method: 'dindigul-town-panchayat' };
      }
    }
  }

  // 3. Turf Point-in-Polygon inside any of the 23 Dindigul Town Panchayat town boxes
  for (const tp of DINDIGUL_TOWN_PANCHAYATS) {
    const poly = turf.polygon(tp.geometry.coordinates);
    if (turf.booleanPointInPolygon(pt, poly)) {
      return { tp, method: 'dindigul-tp-geofence' };
    }
  }

  return null;
}

function matchExactDindigulVillagePanchayatHint(panchayatHint, lat, lng) {
  const hintNorm = normalizeVillageName(panchayatHint);
  if (!hintNorm) return null;
  const pt = turf.point([lng, lat]);
  const matches = [];
  for (const block of DINDIGUL_BLOCKS) {
    for (const vp of block.panchayats) {
      const vpNorm = normalizeVillageName(vp.en);
      if (hintNorm === vpNorm || (vp.ta && String(panchayatHint).includes(vp.ta))) {
        const dist = turf.distance(pt, turf.point([block.hq.lng, block.hq.lat]), { units: 'meters' });
        matches.push({ block, panchayat: vp, dist });
      }
    }
  }
  if (matches.length === 0) return null;
  matches.sort((a, b) => a.dist - b.dist);
  return { block: matches[0].block, panchayat: matches[0].panchayat, matchType: 'village-panchayat' };
}

function matchDindigulBlockAndPanchayat(addressTokens, lat, lng) {
  const combinedNorm = normalizeVillageName((addressTokens || []).join(' | '));
  const pt = turf.point([lng, lat]);

  // 1. Try matching one of the 308 official Dindigul Village Panchayats in Nominatim address
  const vpMatches = [];
  if (combinedNorm) {
    for (const block of DINDIGUL_BLOCKS) {
      for (const vp of block.panchayats) {
        const vpNorm = normalizeVillageName(vp.en);
        const vpNoInitial = vpNorm.replace(/^[a-z]{1,2}\s+[a-z]{0,2}\s*/i, '').trim();
        const escapedFull = vpNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const fullHit = new RegExp(`\\b${escapedFull}\\b`, 'i').test(combinedNorm);
        let coreHit = false;
        if (!fullHit && vpNoInitial.length >= 5) {
          const escapedCore = vpNoInitial.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          coreHit = new RegExp(`\\b${escapedCore}\\b`, 'i').test(combinedNorm);
        }
        const tamilHit = vp.ta && combinedNorm.includes(vp.ta);
        if (fullHit || coreHit || tamilHit) {
          const dist = turf.distance(pt, turf.point([block.hq.lng, block.hq.lat]), {
            units: 'meters',
          });
          vpMatches.push({ block, panchayat: vp, exact: fullHit, dist });
        }
      }
    }
  }

  if (vpMatches.length > 0) {
    vpMatches.sort((a, b) => (a.exact !== b.exact ? (a.exact ? -1 : 1) : a.dist - b.dist));
    return { block: vpMatches[0].block, panchayat: vpMatches[0].panchayat, matchType: 'village-panchayat' };
  }

  // 2. Try matching Block name in Nominatim address
  if (combinedNorm) {
    for (const block of DINDIGUL_BLOCKS) {
      const names = [block.en, ...(block.aliases || [])].map((n) => normalizeVillageName(n));
      if (names.some((n) => new RegExp(`\\b${n}\\b`, 'i').test(combinedNorm)) || combinedNorm.includes(block.ta)) {
        return { block, panchayat: null, matchType: 'block-address' };
      }
    }
  }

  // 3. Fallback to Turf Point-in-Polygon across Dindigul's 14 Panchayat Union Blocks
  for (const block of DINDIGUL_BLOCKS) {
    const poly = turf.polygon(block.geometry.coordinates);
    if (turf.booleanPointInPolygon(pt, poly)) {
      return { block, panchayat: null, matchType: 'block-geofence' };
    }
  }

  // 4. Nearest Block HQ in Dindigul
  let nearestBlock = DINDIGUL_BLOCKS[0];
  let minDist = Infinity;
  for (const block of DINDIGUL_BLOCKS) {
    const dist = turf.distance(pt, turf.point([block.hq.lng, block.hq.lat]), { units: 'meters' });
    if (dist < minDist) {
      minDist = dist;
      nearestBlock = block;
    }
  }
  return { block: nearestBlock, panchayat: null, matchType: 'block-nearest' };
}

function resolveManualPanchayatOverride(manualPanchayat = '', manualZoneId = '', currentDistrict = 'Dindigul', numLat, numLng) {
  const rawText = String(manualPanchayat || '').trim();
  const rawZoneId = String(manualZoneId || '').trim();
  if (!rawText && !rawZoneId) return null;

  // 1. Exact Zone ID match (from Citizen autocomplete selection)
  if (rawZoneId) {
    const tnZone = TN_ZONES.find((z) => z.zoneId === rawZoneId);
    if (tnZone) {
      let union = tnZone.wardRange;
      if (tnZone.zoneId === 'dgl-tp-chinnalapatti') union = 'Athoor Taluk (ஆத்தூர் வட்டம்) • 18 Wards';
      else if (tnZone.zoneId === 'dgl-tp-thadikombu') union = 'Dindigul West Taluk (திண்டுக்கல் மேற்கு வட்டம்) • 15 Wards';
      return {
        district: tnZone.district,
        zoneId: tnZone.zoneId,
        zoneName: tnZone.name,
        shortName: tnZone.shortName,
        panchayatUnion: union,
        localBodyType: tnZone.localBodyType,
        officerTitle: tnZone.officerTitle,
        wardRange: tnZone.wardRange,
        hq: tnZone.hq,
        routingMethod: 'citizen-manual-selection',
      };
    }

    const tpById = DINDIGUL_TOWN_PANCHAYATS.find((t) => t.zoneId === rawZoneId);
    if (tpById) {
      return {
        district: 'Dindigul',
        zoneId: tpById.zoneId,
        zoneName: tpById.name,
        shortName: tpById.shortName,
        panchayatUnion: `${tpById.taluk} Taluk (${tpById.talukTa || ''}) • ${tpById.wards || 15} Wards`,
        localBodyType: tpById.localBodyType,
        officerTitle: tpById.officerTitle,
        wardRange: tpById.wardRange,
        hq: tpById.hq,
        routingMethod: 'citizen-manual-selection',
      };
    }

    const blkById = DINDIGUL_BLOCKS.find((b) => b.blockId === rawZoneId);
    if (blkById) {
      return {
        district: 'Dindigul',
        zoneId: blkById.blockId,
        zoneName: `${blkById.en} Panchayat Union (${blkById.ta})`,
        shortName: `${blkById.en} Block`,
        panchayatUnion: `${blkById.en} Panchayat Union (${blkById.ta})`,
        localBodyType: 'Panchayat Union (ஊராட்சி ஒன்றியம்)',
        officerTitle: 'Block Development Officer / EO',
        wardRange: `${blkById.en} Block (${blkById.panchayats.length} Village Panchayats)`,
        hq: blkById.hq,
        routingMethod: 'citizen-manual-selection',
      };
    }

    if (rawZoneId.startsWith('dgl-vp-')) {
      for (const blk of DINDIGUL_BLOCKS) {
        const blkSlug = slugifyZone(blk.en);
        if (rawZoneId.startsWith(`dgl-vp-${blkSlug}-`)) {
          const vp = blk.panchayats.find((p) => `dgl-vp-${blkSlug}-${slugifyZone(p.en)}` === rawZoneId);
          if (vp) {
            return {
              district: 'Dindigul',
              zoneId: rawZoneId,
              zoneName: `${vp.en} Village Panchayat (${vp.ta})`,
              shortName: `${vp.en} VP`,
              panchayatUnion: `${blk.en} Panchayat Union (${blk.ta})`,
              villagePanchayat: `${vp.en} (${vp.ta})`,
              localBodyType: 'Village Panchayat (கிராம ஊராட்சி)',
              officerTitle: 'Executive Officer / Panchayat Secretary',
              wardRange: `${blk.en} Block (${blk.ta}) • ${vp.en}`,
              hq: blk.hq,
              routingMethod: 'citizen-manual-selection',
            };
          }
        }
      }
    }
  }

  // 2. Free-text matching by Citizen typed Panchayat name (EN or தமிழ்)
  const norm = normalizeVillageName(rawText);
  if (norm || rawText) {
    // Check registered officers first
    const matchedOff = matchRegisteredZoneOfficer(currentDistrict, [rawText]);
    if (matchedOff) {
      return {
        district: matchedOff.district || currentDistrict,
        zoneId: matchedOff.zoneId,
        zoneName: matchedOff.zoneName,
        shortName: matchedOff.zoneName,
        panchayatUnion: matchedOff.zoneName,
        localBodyType: (matchedOff.officerSubRole || '').includes('EO')
          ? 'Town / Village Panchayat'
          : 'Municipal Zone',
        officerTitle: matchedOff.officerSubRole || 'Executive Officer (EO)',
        wardRange: matchedOff.zoneName,
        hq: { lat: numLat, lng: numLng },
        routingMethod: 'citizen-manual-panchayat',
      };
    }

    // Check Dindigul 23 Town Panchayats
    const tpHit = DINDIGUL_TOWN_PANCHAYATS.find((tp) => {
      const candidates = [tp.en, tp.shortEn, ...(tp.aliases || [])].filter(Boolean).map(normalizeVillageName);
      return (
        (norm && candidates.some((c) => c === norm || c.includes(norm) || norm.includes(c))) ||
        (tp.ta && rawText.includes(tp.ta))
      );
    });
    if (tpHit) {
      return {
        district: 'Dindigul',
        zoneId: tpHit.zoneId,
        zoneName: tpHit.name,
        shortName: tpHit.shortName,
        panchayatUnion: `${tpHit.taluk} Taluk (${tpHit.talukTa || ''}) • ${tpHit.wards || 15} Wards`,
        localBodyType: tpHit.localBodyType,
        officerTitle: tpHit.officerTitle,
        wardRange: tpHit.wardRange,
        hq: tpHit.hq,
        routingMethod: 'citizen-manual-panchayat',
      };
    }

    // Check Dindigul 308 Village Panchayats
    for (const blk of DINDIGUL_BLOCKS) {
      for (const vp of blk.panchayats) {
        const vpNorm = normalizeVillageName(vp.en);
        if ((norm && (vpNorm === norm || vpNorm.includes(norm) || (norm.length >= 4 && norm.includes(vpNorm)))) || (vp.ta && rawText.includes(vp.ta))) {
          return {
            district: 'Dindigul',
            zoneId: `dgl-vp-${slugifyZone(blk.en)}-${slugifyZone(vp.en)}`,
            zoneName: `${vp.en} Village Panchayat (${vp.ta})`,
            shortName: `${vp.en} VP`,
            panchayatUnion: `${blk.en} Panchayat Union (${blk.ta})`,
            villagePanchayat: `${vp.en} (${vp.ta})`,
            localBodyType: 'Village Panchayat (கிராம ஊராட்சி)',
            officerTitle: 'Executive Officer / Panchayat Secretary',
            wardRange: `${blk.en} Block (${blk.ta}) • ${vp.en}`,
            hq: blk.hq,
            routingMethod: 'citizen-manual-panchayat',
          };
        }
      }
    }

    // Check TN Zones across other districts
    const tnHit = TN_ZONES.find(
      (z) =>
        (norm && normalizeVillageName(z.name).includes(norm)) ||
        (norm && normalizeVillageName(z.shortName).includes(norm))
    );
    if (tnHit) {
      return {
        district: tnHit.district,
        zoneId: tnHit.zoneId,
        zoneName: tnHit.name,
        shortName: tnHit.shortName,
        panchayatUnion: tnHit.wardRange,
        localBodyType: tnHit.localBodyType,
        officerTitle: tnHit.officerTitle,
        wardRange: tnHit.wardRange,
        hq: tnHit.hq,
        routingMethod: 'citizen-manual-panchayat',
      };
    }

    // Custom Citizen-entered Panchayat name (preserve user text even if not in predefined list)
    const cleanLabel = toTitleCase(rawText);
    const hasSuffix = /panchayat|panchayath|panchayathu|ward|zone|municipality|corporation|ஊராட்சி|பேரூராட்சி/i.test(rawText);
    const zoneName = hasSuffix ? cleanLabel : `${cleanLabel} Panchayat`;
    const distPrefix = slugifyZone(currentDistrict || 'tn').slice(0, 3) || 'tn';
    const customSlug = slugifyZone(rawText) || `custom-${Date.now()}`;
    return {
      district: currentDistrict || 'Tamil Nadu',
      zoneId: `${distPrefix}-manual-${customSlug}`,
      zoneName,
      shortName: cleanLabel,
      panchayatUnion: `${cleanLabel} (Citizen Specified)`,
      localBodyType: 'Panchayat / Local Body (Citizen Specified)',
      officerTitle: 'Executive Officer (EO)',
      wardRange: zoneName,
      hq: { lat: numLat, lng: numLng },
      routingMethod: 'citizen-manual-panchayat',
    };
  }

  return null;
}

/**
 * Detect District & Panchayat/Zone via Turf.js Point-in-Polygon + Nominatim Reverse Geocoding
 * with optional Citizen manual Panchayat override.
 */
async function detectLocationAndZone(lat, lng, options = {}) {
  const numLat = Number(lat);
  const numLng = Number(lng);
  const point = turf.point([numLng, numLat]);

  let matchedZone = null;
  let routingMethod = 'polygon-geofence';
  let panchayatUnion = null;
  let villagePanchayat = null;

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

  if (matchedZone && district === 'Dindigul') {
    if (matchedZone.zoneId === 'dgl-tp-chinnalapatti') {
      panchayatUnion = 'Athoor Taluk (ஆத்தூர் வட்டம்) • 18 Wards';
    } else if (matchedZone.zoneId === 'dgl-tp-thadikombu') {
      panchayatUnion = 'Dindigul West Taluk (திண்டுக்கல் மேற்கு வட்டம்) • 15 Wards';
    } else {
      panchayatUnion = 'Dindigul Corporation Urban';
    }
  }

  // If outside hardcoded urban GeoJSON polygons, match against registered EOs/SIs, 23 Dindigul Town Panchayats, & 308 Village Panchayats
  if (!matchedZone) {
    const matchedOfficer = matchRegisteredZoneOfficer(district, geo.addressTokens);
    const isDgl = district.toLowerCase() === 'dindigul';
    const exactVpHint = isDgl ? matchExactDindigulVillagePanchayatHint(geo.panchayatHint, numLat, numLng) : null;
    const tpMatch = isDgl ? matchDindigulTownPanchayat(geo.panchayatHint, geo.addressTokens, numLat, numLng) : null;
    const dglMatch = isDgl ? exactVpHint || matchDindigulBlockAndPanchayat(geo.addressTokens, numLat, numLng) : null;

    if (matchedOfficer) {
      routingMethod = 'nominatim-panchayat-match';
      district = matchedOfficer.district || district;
      if (tpMatch?.tp) {
        panchayatUnion = `${tpMatch.tp.taluk} Taluk (${tpMatch.tp.talukTa || ''}) • ${tpMatch.tp.wards || 15} Wards`;
      } else if (dglMatch?.block) {
        panchayatUnion = `${dglMatch.block.en} Panchayat Union (${dglMatch.block.ta})`;
      }
      if (dglMatch?.panchayat) {
        villagePanchayat = `${dglMatch.panchayat.en} (${dglMatch.panchayat.ta})`;
      }
      const isTP =
        (matchedOfficer.officerSubRole || '').includes('EO') ||
        (matchedOfficer.zoneName || '').toLowerCase().includes('panchayat');
      matchedZone = {
        zoneId: matchedOfficer.zoneId,
        name: matchedOfficer.zoneName,
        shortName: matchedOfficer.zoneName,
        district,
        localBodyType: isTP ? 'Town / Village Panchayat' : 'Municipal Corporation',
        officerTitle: matchedOfficer.officerSubRole || 'Executive Officer (EO)',
        wardRange: matchedOfficer.zoneName,
        hq: tpMatch?.tp?.hq || dglMatch?.block?.hq || { lat: numLat, lng: numLng },
      };
    } else if (
      exactVpHint &&
      !(
        tpMatch &&
        [tpMatch.tp.en, tpMatch.tp.shortEn, ...(tpMatch.tp.aliases || [])]
          .filter(Boolean)
          .some((n) => normalizeVillageName(geo.panchayatHint) === normalizeVillageName(n))
      )
    ) {
      routingMethod = 'dindigul-panchayat-directory';
      const blk = exactVpHint.block;
      const vp = exactVpHint.panchayat;
      panchayatUnion = `${blk.en} Panchayat Union (${blk.ta})`;
      villagePanchayat = `${vp.en} (${vp.ta})`;
      matchedZone = {
        zoneId: `dgl-vp-${slugifyZone(blk.en)}-${slugifyZone(vp.en)}`,
        name: `${vp.en} Village Panchayat (${vp.ta})`,
        shortName: `${vp.en} VP`,
        district: 'Dindigul',
        localBodyType: 'Village Panchayat (கிராம ஊராட்சி)',
        officerTitle: 'Executive Officer / Panchayat Secretary',
        wardRange: `${blk.en} Block (${blk.ta}) • ${vp.en}`,
        hq: blk.hq,
      };
    } else if (tpMatch) {
      const tp = tpMatch.tp;
      routingMethod = tpMatch.method;
      panchayatUnion = `${tp.taluk} Taluk (${tp.talukTa || ''}) • ${tp.wards || 15} Wards`;
      matchedZone = {
        zoneId: tp.zoneId,
        name: tp.name,
        shortName: tp.shortName,
        district: 'Dindigul',
        localBodyType: tp.localBodyType,
        officerTitle: tp.officerTitle,
        wardRange: tp.wardRange,
        hq: tp.hq,
      };
    } else if (dglMatch && dglMatch.panchayat) {
      routingMethod = 'dindigul-panchayat-directory';
      const blk = dglMatch.block;
      const vp = dglMatch.panchayat;
      panchayatUnion = `${blk.en} Panchayat Union (${blk.ta})`;
      villagePanchayat = `${vp.en} (${vp.ta})`;
      matchedZone = {
        zoneId: `dgl-vp-${slugifyZone(blk.en)}-${slugifyZone(vp.en)}`,
        name: `${vp.en} Village Panchayat (${vp.ta})`,
        shortName: `${vp.en} VP`,
        district: 'Dindigul',
        localBodyType: 'Village Panchayat (கிராம ஊராட்சி)',
        officerTitle: 'Executive Officer / Panchayat Secretary',
        wardRange: `${blk.en} Block (${blk.ta}) • ${vp.en}`,
        hq: blk.hq,
      };
    } else if (dglMatch && dglMatch.block) {
      routingMethod = dglMatch.matchType;
      const blk = dglMatch.block;
      panchayatUnion = `${blk.en} Panchayat Union (${blk.ta})`;
      matchedZone = {
        zoneId: blk.blockId,
        name: `${blk.en} Panchayat Union (${blk.ta})`,
        shortName: `${blk.en} Block`,
        district: 'Dindigul',
        localBodyType: 'Panchayat Union (ஊராட்சி ஒன்றியம்)',
        officerTitle: 'Block Development Officer / EO',
        wardRange: `${blk.en} Block (${blk.panchayats.length} Village Panchayats)`,
        hq: blk.hq,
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

  const manualOverride = resolveManualPanchayatOverride(
    options?.manualPanchayat,
    options?.manualZoneId,
    district,
    numLat,
    numLng
  );
  if (manualOverride) {
    district = manualOverride.district || district;
    panchayatUnion = manualOverride.panchayatUnion || panchayatUnion;
    villagePanchayat = manualOverride.villagePanchayat || villagePanchayat;
    routingMethod = manualOverride.routingMethod;
    matchedZone = {
      zoneId: manualOverride.zoneId,
      name: manualOverride.zoneName,
      shortName: manualOverride.shortName,
      district,
      localBodyType: manualOverride.localBodyType,
      officerTitle: manualOverride.officerTitle,
      wardRange: manualOverride.wardRange,
      hq: manualOverride.hq || { lat: numLat, lng: numLng },
    };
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
    panchayatUnion,
    villagePanchayat,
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

function isDindigulZoneOfficer(user) {
  if (!user || user.role !== 'ZONE_OFFICER') return false;
  return String(user.district || '').toLowerCase() === 'dindigul';
}

function isDindigulExecutiveOfficer(user) {
  return isDindigulZoneOfficer(user);
}

function buildZoneScopeSql(reqUser, requestedZoneId) {
  const isDglWorkerOverride =
    reqUser?.role === 'WORKER' &&
    String(reqUser.district || '').toLowerCase() === 'dindigul' &&
    requestedZoneId &&
    requestedZoneId !== 'All' &&
    requestedZoneId !== '__assigned__';
  const targetZoneId =
    (isDindigulZoneOfficer(reqUser) || isDglWorkerOverride) &&
    requestedZoneId &&
    requestedZoneId !== 'All'
      ? String(requestedZoneId).trim()
      : reqUser.zoneId;

  if (targetZoneId && targetZoneId.startsWith('dgl-blk-')) {
    const blkSlug = targetZoneId.replace(/^dgl-blk-/, '');
    const blk = DINDIGUL_BLOCKS.find((b) => b.blockId === targetZoneId);
    const blkNameLower = blk ? blk.en.toLowerCase() : blkSlug;
    if (targetZoneId === 'dgl-blk-batlagundu') {
      return {
        effectiveZoneId: targetZoneId,
        clause: `(lower(r.district) = 'dindigul' AND (r.zoneId = ? OR r.zoneId = 'dgl-tp-batlagundu' OR r.zoneId LIKE ? OR lower(COALESCE(r.panchayatUnion, '')) LIKE ?))`,
        params: [targetZoneId, `dgl-vp-${blkSlug}-%`, `%${blkNameLower}%`],
      };
    }
    return {
      effectiveZoneId: targetZoneId,
      clause: `(lower(r.district) = 'dindigul' AND (r.zoneId = ? OR r.zoneId LIKE ? OR lower(COALESCE(r.panchayatUnion, '')) LIKE ?))`,
      params: [targetZoneId, `dgl-vp-${blkSlug}-%`, `%${blkNameLower}%`],
    };
  }

  if (targetZoneId && targetZoneId.startsWith('dgl-tp-')) {
    const tp = DINDIGUL_TOWN_PANCHAYATS.find((t) => t.zoneId === targetZoneId);
    if (targetZoneId === 'dgl-tp-batlagundu') {
      return {
        effectiveZoneId: targetZoneId,
        clause: `(lower(r.district) = 'dindigul' AND (r.zoneId = 'dgl-tp-batlagundu' OR r.zoneId = 'dgl-blk-batlagundu' OR (lower(r.zoneName) LIKE '%batlagundu%' AND lower(r.zoneName) NOT LIKE '%old batlagundu%')))`,
        params: [],
      };
    }
    if (tp && tp.zoneId !== 'dgl-tp-chinnalapatti' && tp.zoneId !== 'dgl-tp-thadikombu') {
      return {
        effectiveZoneId: targetZoneId,
        clause: `(lower(r.district) = 'dindigul' AND (r.zoneId = ? OR lower(r.zoneName) LIKE ?))`,
        params: [targetZoneId, `%${tp.en.toLowerCase()}%`],
      };
    }
  }

  if (targetZoneId && targetZoneId.startsWith('dgl-vp-')) {
    let vpName = null;
    for (const blk of DINDIGUL_BLOCKS) {
      const blkSlug = blk.en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      if (targetZoneId.startsWith(`dgl-vp-${blkSlug}-`)) {
        const vp = blk.panchayats.find((p) => {
          const vpSlug = p.en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
          return `dgl-vp-${blkSlug}-${vpSlug}` === targetZoneId;
        });
        if (vp) {
          vpName = vp.en.toLowerCase();
          break;
        }
      }
    }
    if (vpName) {
      return {
        effectiveZoneId: targetZoneId,
        clause: `(lower(r.district) = 'dindigul' AND (r.zoneId = ? OR lower(r.zoneName) LIKE ?))`,
        params: [targetZoneId, `%${vpName}%`],
      };
    }
  }

  if (targetZoneId && requestedZoneId && requestedZoneId !== 'All' && targetZoneId !== reqUser.zoneId) {
    return {
      effectiveZoneId: targetZoneId,
      clause: 'r.zoneId = ?',
      params: [targetZoneId],
    };
  }

  if (reqUser.zoneId && reqUser.zoneName && reqUser.district) {
    return {
      effectiveZoneId: reqUser.zoneId,
      clause:
        '(r.zoneId = ? OR r.assignedOfficerId = ? OR (lower(r.zoneName) = lower(?) AND lower(r.district) = lower(?)))',
      params: [reqUser.zoneId, reqUser.id, reqUser.zoneName, reqUser.district],
    };
  }
  if (reqUser.zoneId) {
    return {
      effectiveZoneId: reqUser.zoneId,
      clause: '(r.zoneId = ? OR r.assignedOfficerId = ?)',
      params: [reqUser.zoneId, reqUser.id],
    };
  }
  return {
    effectiveZoneId: null,
    clause: 'r.assignedOfficerId = ?',
    params: [reqUser.id],
  };
}

module.exports = {
  detectLocationAndZone,
  distanceMeters,
  computeSeverityScore,
  computeDbscanHotspots,
  computeOptimalBinPlacements,
  isDindigulExecutiveOfficer,
  buildZoneScopeSql,
};
