// Tamil Nadu Districts & GeoJSON Administrative Zone Polygons
// Coordinates use GeoJSON standard [longitude, latitude]
const { DINDIGUL_BLOCKS, DINDIGUL_TOWN_PANCHAYATS } = require('./dindigulPanchayats');

const TN_DISTRICTS = [
  {
    id: 'Dindigul',
    name: 'Dindigul',
    center: { lat: 10.40, lng: 77.82 },
    zoom: 10,
    bbox: { minLat: 10.05, maxLat: 10.78, minLng: 77.25, maxLng: 78.36 },
  },
  {
    id: 'Madurai',
    name: 'Madurai',
    center: { lat: 9.9252, lng: 78.1198 },
    zoom: 12,
    bbox: { minLat: 9.72, maxLat: 10.18, minLng: 77.82, maxLng: 78.48 },
  },
  {
    id: 'Chennai',
    name: 'Chennai',
    center: { lat: 13.0627, lng: 80.2507 },
    zoom: 12,
    bbox: { minLat: 12.88, maxLat: 13.25, minLng: 80.12, maxLng: 80.35 },
  },
  {
    id: 'Coimbatore',
    name: 'Coimbatore',
    center: { lat: 11.0168, lng: 76.9558 },
    zoom: 12,
    bbox: { minLat: 10.65, maxLat: 11.35, minLng: 76.75, maxLng: 77.25 },
  },
  {
    id: 'Tiruchirappalli',
    name: 'Tiruchirappalli',
    center: { lat: 10.805, lng: 78.698 },
    zoom: 12,
    bbox: { minLat: 10.55, maxLat: 11.15, minLng: 78.42, maxLng: 79.02 },
  },
  {
    id: 'Salem',
    name: 'Salem',
    center: { lat: 11.6643, lng: 78.1460 },
    zoom: 11,
    bbox: { minLat: 11.35, maxLat: 11.98, minLng: 77.82, maxLng: 78.52 },
  },
  {
    id: 'Erode',
    name: 'Erode',
    center: { lat: 11.3422, lng: 77.7275 },
    zoom: 11,
    bbox: { minLat: 11.08, maxLat: 11.68, minLng: 77.38, maxLng: 77.96 },
  },
  {
    id: 'Tirunelveli',
    name: 'Tirunelveli',
    center: { lat: 8.7274, lng: 77.6838 },
    zoom: 11,
    bbox: { minLat: 8.42, maxLat: 9.02, minLng: 77.38, maxLng: 77.98 },
  },
  {
    id: 'Vellore',
    name: 'Vellore',
    center: { lat: 12.9215, lng: 79.1316 },
    zoom: 11,
    bbox: { minLat: 12.68, maxLat: 13.12, minLng: 78.82, maxLng: 79.42 },
  },
  {
    id: 'Thanjavur',
    name: 'Thanjavur',
    center: { lat: 10.7849, lng: 79.1404 },
    zoom: 11,
    bbox: { minLat: 10.48, maxLat: 11.05, minLng: 78.85, maxLng: 79.45 },
  },
];

// Detailed GeoJSON FeatureCollection for Dindigul & Major TN Districts
const TN_ZONES = [
  {
    zoneId: 'dgl-corp-central',
    name: 'Dindigul Corporation Central Zone',
    shortName: 'Dindigul Corp Central',
    district: 'Dindigul',
    localBodyType: 'Municipal Corporation',
    officerTitle: 'Sanitary Inspector (SI)',
    wardRange: 'Wards 12 - 28 (Rock Fort, Bus Stand, Main Road)',
    color: '#0ea5e9',
    hq: { lat: 10.3624, lng: 77.9695 },
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [77.952, 10.346],
        [77.992, 10.346],
        [77.992, 10.373],
        [77.952, 10.373],
        [77.952, 10.346],
      ]],
    },
  },
  {
    zoneId: 'dgl-corp-north',
    name: 'Dindigul Corporation North Zone',
    shortName: 'Dindigul Corp North',
    district: 'Dindigul',
    localBodyType: 'Municipal Corporation',
    officerTitle: 'Sanitary Inspector (SI)',
    wardRange: 'Wards 1 - 11 (Nagal Nagar, Begambur, Siluvathur Rd)',
    color: '#8b5cf6',
    hq: { lat: 10.386, lng: 77.973 },
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [77.948, 10.373],
        [77.996, 10.373],
        [77.996, 10.402],
        [77.948, 10.402],
        [77.948, 10.373],
      ]],
    },
  },
  {
    zoneId: 'dgl-tp-chinnalapatti',
    name: 'Chinnalapatti Town Panchayat (சின்னாளபட்டி)',
    shortName: 'Chinnalapatti TP',
    district: 'Dindigul',
    localBodyType: 'Town Panchayat (பேரூராட்சி)',
    officerTitle: 'Executive Officer (EO)',
    taluk: 'Athoor',
    talukTa: 'ஆத்தூர் வட்டம்',
    wards: 18,
    wardRange: 'Wards 1 - 18 (18 Wards) • Athoor Taluk (ஆத்தூர் வட்டம்)',
    color: '#f97316',
    hq: { lat: 10.273, lng: 77.924 },
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [77.898, 10.252],
        [77.952, 10.252],
        [77.952, 10.296],
        [77.898, 10.296],
        [77.898, 10.252],
      ]],
    },
  },
  {
    zoneId: 'dgl-tp-thadikombu',
    name: 'Thadicombu Town Panchayat (தாடிக்கொம்பு)',
    shortName: 'Thadicombu TP',
    district: 'Dindigul',
    localBodyType: 'Town Panchayat (பேரூராட்சி)',
    officerTitle: 'Executive Officer (EO)',
    taluk: 'Dindigul West',
    talukTa: 'திண்டுக்கல் மேற்கு வட்டம்',
    wards: 15,
    wardRange: 'Wards 1 - 15 (15 Wards) • Dindigul West Taluk (திண்டுக்கல் மேற்கு வட்டம்)',
    color: '#14b8a6',
    hq: { lat: 10.418, lng: 77.943 },
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [77.916, 10.402],
        [77.970, 10.402],
        [77.970, 10.442],
        [77.916, 10.442],
        [77.916, 10.402],
      ]],
    },
  },
  {
    zoneId: 'mdu-corp-central',
    name: 'Madurai Corporation Central Zone',
    shortName: 'Madurai Central',
    district: 'Madurai',
    localBodyType: 'Municipal Corporation',
    officerTitle: 'Sanitary Inspector (SI)',
    wardRange: 'Wards 42 - 64 (Periyar, Simmakkal, Town Hall Rd)',
    color: '#ec4899',
    hq: { lat: 9.921, lng: 78.118 },
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [78.095, 9.904],
        [78.140, 9.904],
        [78.140, 9.940],
        [78.095, 9.940],
        [78.095, 9.904],
      ]],
    },
  },
  {
    zoneId: 'mdu-corp-east',
    name: 'Madurai Corporation East Zone',
    shortName: 'Madurai East',
    district: 'Madurai',
    localBodyType: 'Municipal Corporation',
    officerTitle: 'Sanitary Inspector (SI)',
    wardRange: 'Wards 25 - 41 (Anna Nagar, Mattuthavani, KK Nagar)',
    color: '#6366f1',
    hq: { lat: 9.934, lng: 78.155 },
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [78.140, 9.914],
        [78.178, 9.914],
        [78.178, 9.956],
        [78.140, 9.956],
        [78.140, 9.914],
      ]],
    },
  },
  {
    zoneId: 'chn-corp-zone5',
    name: 'Chennai Corporation Zone 5 (Royapuram)',
    shortName: 'Chennai Zone 5',
    district: 'Chennai',
    localBodyType: 'Greater Chennai Corporation',
    officerTitle: 'Sanitary Inspector (SI)',
    wardRange: 'Wards 49 - 63 (Royapuram, Broadway, Park Town)',
    color: '#2563eb',
    hq: { lat: 13.095, lng: 80.282 },
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [80.258, 13.068],
        [80.302, 13.068],
        [80.302, 13.118],
        [80.258, 13.118],
        [80.258, 13.068],
      ]],
    },
  },
  {
    zoneId: 'chn-corp-zone13',
    name: 'Chennai Corporation Zone 13 (Adyar)',
    shortName: 'Chennai Zone 13',
    district: 'Chennai',
    localBodyType: 'Greater Chennai Corporation',
    officerTitle: 'Sanitary Inspector (SI)',
    wardRange: 'Wards 170 - 182 (Adyar, Guindy, Velachery North)',
    color: '#0d9488',
    hq: { lat: 13.001, lng: 80.252 },
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [80.218, 12.974],
        [80.268, 12.974],
        [80.268, 13.024],
        [80.218, 13.024],
        [80.218, 12.974],
      ]],
    },
  },
  {
    zoneId: 'cbe-corp-central',
    name: 'Coimbatore Corporation Central Zone',
    shortName: 'Coimbatore Central',
    district: 'Coimbatore',
    localBodyType: 'Municipal Corporation',
    officerTitle: 'Sanitary Inspector (SI)',
    wardRange: 'Wards 62 - 80 (Gandhipuram, RS Puram, Town Hall)',
    color: '#d97706',
    hq: { lat: 11.0168, lng: 76.9558 },
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [76.932, 10.992],
        [76.988, 10.992],
        [76.988, 11.042],
        [76.932, 11.042],
        [76.932, 10.992],
      ]],
    },
  },
  {
    zoneId: 'try-corp-central',
    name: 'Tiruchirappalli Corporation Central Zone',
    shortName: 'Trichy Central',
    district: 'Tiruchirappalli',
    localBodyType: 'Municipal Corporation',
    officerTitle: 'Sanitary Inspector (SI)',
    wardRange: 'Wards 18 - 35 (Thillai Nagar, Chathiram, Woraiyur)',
    color: '#7c3aed',
    hq: { lat: 10.815, lng: 78.693 },
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [78.670, 10.785],
        [78.722, 10.785],
        [78.722, 10.840],
        [78.670, 10.840],
        [78.670, 10.785],
      ]],
    },
  },
];

function getZonesFeatureCollection(districtFilter = null, zoneIdFilter = null) {
  const filtered = districtFilter && districtFilter !== 'All'
    ? TN_ZONES.filter((z) => z.district.toLowerCase() === districtFilter.toLowerCase())
    : TN_ZONES;

  const features = filtered.map((z) => ({
    type: 'Feature',
    properties: {
      zoneId: z.zoneId,
      name: z.name,
      shortName: z.shortName,
      district: z.district,
      localBodyType: z.localBodyType,
      officerTitle: z.officerTitle,
      wardRange: z.wardRange,
      taluk: z.taluk || null,
      talukTa: z.talukTa || null,
      wards: z.wards || null,
      color: z.color,
      hq: z.hq,
    },
    geometry: z.geometry,
  }));

  if (districtFilter && districtFilter.toLowerCase() === 'dindigul') {
    const existingIds = new Set(features.map((f) => f.properties.zoneId));
    for (const tp of DINDIGUL_TOWN_PANCHAYATS) {
      if (existingIds.has(tp.zoneId)) continue;
      features.push({
        type: 'Feature',
        properties: {
          zoneId: tp.zoneId,
          name: tp.name,
          shortName: tp.shortName,
          district: 'Dindigul',
          localBodyType: tp.localBodyType,
          officerTitle: tp.officerTitle,
          wardRange: tp.wardRange,
          taluk: tp.taluk,
          talukTa: tp.talukTa,
          wards: tp.wards,
          color: tp.color,
          hq: tp.hq,
          isTownPanchayat: true,
        },
        geometry: tp.geometry,
      });
    }
    for (const blk of DINDIGUL_BLOCKS) {
      features.push({
        type: 'Feature',
        properties: {
          zoneId: blk.blockId,
          name: `${blk.en} Panchayat Union (${blk.ta})`,
          shortName: blk.en,
          district: 'Dindigul',
          localBodyType: 'Panchayat Union (Block)',
          officerTitle: 'Executive Officer / Block Officer',
          wardRange: `${blk.panchayats.length} Village Panchayats: ${blk.panchayats
            .slice(0, 6)
            .map((p) => p.en)
            .join(', ')}${blk.panchayats.length > 6 ? '...' : ''}`,
          color: blk.color,
          hq: blk.hq,
          isBlock: true,
          panchayatCount: blk.panchayats.length,
        },
        geometry: blk.geometry,
      });
    }
  }

  if (zoneIdFilter && zoneIdFilter !== 'All') {
    const exactMatches = features.filter((f) => f.properties.zoneId === zoneIdFilter);
    if (exactMatches.length > 0) {
      return { type: 'FeatureCollection', features: exactMatches };
    }

    // If a specific Village Panchayat (dgl-vp-<block>-<vp>) was selected, focus on its Block polygon with the Village Panchayat label
    if (String(zoneIdFilter).startsWith('dgl-vp-')) {
      for (const blk of DINDIGUL_BLOCKS) {
        const blkSlug = blk.en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        if (zoneIdFilter.startsWith(`dgl-vp-${blkSlug}-`)) {
          const vp = blk.panchayats.find((p) => {
            const vpSlug = p.en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
            return `dgl-vp-${blkSlug}-${vpSlug}` === zoneIdFilter;
          });
          return {
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                properties: {
                  zoneId: zoneIdFilter,
                  name: vp ? `${vp.en} Village Panchayat (${vp.ta})` : `${blk.en} Panchayat Union`,
                  shortName: vp ? vp.en : blk.en,
                  district: 'Dindigul',
                  localBodyType: 'Village Panchayat (கிராம ஊராட்சி)',
                  officerTitle: 'Executive Officer (EO)',
                  wardRange: `${blk.en} Block (${blk.ta})`,
                  color: blk.color,
                  hq: blk.hq,
                  isBlock: false,
                },
                geometry: blk.geometry,
              },
            ],
          };
        }
      }
    }
  }

  return {
    type: 'FeatureCollection',
    features,
  };
}

module.exports = {
  TN_DISTRICTS,
  TN_ZONES,
  getZonesFeatureCollection,
};

