const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');
const db = require('./db');
const { TN_ZONES } = require('./data/tnZones');
const { distanceMeters, computeSeverityScore } = require('./services/geoService');

function ensureSampleImages() {
  const uploadsDir = path.join(__dirname, '..', 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  const samples = [
    {
      file: 'sample-before-bin.svg',
      bg: '#7f1d1d',
      accent: '#ef4444',
      badge: 'BEFORE CLEANING • LIVE CAPTURE',
      title: 'Overflowing Municipal Bin',
      subtitle: 'Uncollected solid waste spilling onto roadside',
      icon: '🗑️',
    },
    {
      file: 'sample-before-road.svg',
      bg: '#78350f',
      accent: '#f59e0b',
      badge: 'BEFORE CLEANING • LIVE CAPTURE',
      title: 'Roadside Illegal Dumping',
      subtitle: 'Mixed garbage bags & debris dumped near junction',
      icon: '⚠️',
    },
    {
      file: 'sample-before-plastic.svg',
      bg: '#4c1d95',
      accent: '#a855f7',
      badge: 'BEFORE CLEANING • LIVE CAPTURE',
      title: 'Plastic Waste Accumulation',
      subtitle: 'Single-use plastics & packaging clogging drain edge',
      icon: '🧴',
    },
    {
      file: 'sample-after-clean.svg',
      bg: '#064e3b',
      accent: '#10b981',
      badge: 'AFTER CLEANING • GPS VERIFIED',
      title: 'Area Cleaned & Sanitized',
      subtitle: 'Waste cleared, street swept & disinfected with lime',
      icon: '✅',
    },
  ];

  for (const s of samples) {
    const filePath = path.join(uploadsDir, s.file);
    if (!fs.existsSync(filePath)) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520" viewBox="0 0 800 520">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${s.bg}"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
  </defs>
  <rect width="800" height="520" fill="url(#g)"/>
  <rect x="36" y="36" width="728" height="448" rx="22" fill="rgba(255,255,255,0.06)" stroke="${s.accent}" stroke-width="2.5"/>
  <rect x="60" y="64" width="320" height="36" rx="18" fill="${s.accent}" opacity="0.92"/>
  <text x="220" y="87" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#ffffff" text-anchor="middle">${s.badge}</text>
  <text x="400" y="215" font-family="Arial, sans-serif" font-size="78" text-anchor="middle">${s.icon}</text>
  <text x="400" y="295" font-family="Arial, sans-serif" font-size="30" font-weight="bold" fill="#ffffff" text-anchor="middle">${s.title}</text>
  <text x="400" y="335" font-family="Arial, sans-serif" font-size="18" fill="#cbd5e1" text-anchor="middle">${s.subtitle}</text>
  <text x="400" y="430" font-family="Arial, sans-serif" font-size="14" fill="#94a3b8" text-anchor="middle">Tamil Nadu Smart Sanitation Geo-Evidence Record</text>
</svg>`;
      fs.writeFileSync(filePath, svg, 'utf8');
    }
  }
}

function seedDatabase({ force = false } = {}) {
  ensureSampleImages();

  const existingCount = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
  if (existingCount > 0 && !force) {
    return { seeded: false, message: 'Database already populated' };
  }

  if (force) {
    db.exec('DELETE FROM reports; DELETE FROM users;');
  }

  const passwordHash = bcrypt.hashSync('demo123', 8);

  const users = [
    {
      demoKey: 'state_admin',
      name: 'Dr. R. Karthikeyan IAS (Commissioner, CMA)',
      email: 'state.admin@tncma.gov.in',
      role: 'STATE_ADMIN',
      officerSubRole: 'State Commissioner',
      district: 'All',
      zoneId: null,
      zoneName: 'Tamil Nadu State HQ (Chepauk, Chennai)',
      phone: '9444001001',
    },
    {
      demoKey: 'district_dindigul',
      name: 'S. Saravanan IAS (District Collectorate PO)',
      email: 'collector.dgl@tn.gov.in',
      role: 'DISTRICT_ADMIN',
      officerSubRole: 'District Collector / PO',
      district: 'Dindigul',
      zoneId: null,
      zoneName: 'Dindigul District Collectorate',
      phone: '9443002001',
    },
    {
      demoKey: 'district_madurai',
      name: 'M. Priyadharshini (District Project Officer)',
      email: 'collector.mdu@tn.gov.in',
      role: 'DISTRICT_ADMIN',
      officerSubRole: 'District Collector / PO',
      district: 'Madurai',
      zoneId: null,
      zoneName: 'Madurai District Collectorate',
      phone: '9443002002',
    },
    {
      demoKey: 'district_chennai',
      name: 'V. Aravind (Regional Deputy Commissioner)',
      email: 'rdc.chn@tn.gov.in',
      role: 'DISTRICT_ADMIN',
      officerSubRole: 'District Admin',
      district: 'Chennai',
      zoneId: null,
      zoneName: 'Greater Chennai HQ (Ripon Building)',
      phone: '9444002003',
    },
    {
      demoKey: 'si_dindigul_central',
      name: 'K. Muthukumar (Sanitary Inspector)',
      email: 'si.dgl.central@tn.gov.in',
      role: 'ZONE_OFFICER',
      officerSubRole: 'Sanitary Inspector (SI)',
      district: 'Dindigul',
      zoneId: 'dgl-corp-central',
      zoneName: 'Dindigul Corporation Central Zone',
      phone: '9842111001',
    },
    {
      demoKey: 'si_dindigul_north',
      name: 'P. Lakshmi Narayanan (Sanitary Inspector)',
      email: 'si.dgl.north@tn.gov.in',
      role: 'ZONE_OFFICER',
      officerSubRole: 'Sanitary Inspector (SI)',
      district: 'Dindigul',
      zoneId: 'dgl-corp-north',
      zoneName: 'Dindigul Corporation North Zone',
      phone: '9842111002',
    },
    {
      demoKey: 'eo_chinnalapatti',
      name: 'T. Senthilkumar (Executive Officer)',
      email: 'eo.chinnalapatti@tn.gov.in',
      role: 'ZONE_OFFICER',
      officerSubRole: 'Executive Officer (EO)',
      district: 'Dindigul',
      zoneId: 'dgl-tp-chinnalapatti',
      zoneName: 'Chinnalapatti Town Panchayat',
      phone: '9842111003',
    },
    {
      demoKey: 'eo_thadikombu',
      name: 'N. Revathi (Executive Officer)',
      email: 'eo.thadikombu@tn.gov.in',
      role: 'ZONE_OFFICER',
      officerSubRole: 'Executive Officer (EO)',
      district: 'Dindigul',
      zoneId: 'dgl-tp-thadikombu',
      zoneName: 'Thadikombu Town Panchayat',
      phone: '9842111004',
    },
    {
      demoKey: 'si_madurai_central',
      name: 'R. Balasubramanian (Sanitary Inspector)',
      email: 'si.mdu.central@tn.gov.in',
      role: 'ZONE_OFFICER',
      officerSubRole: 'Sanitary Inspector (SI)',
      district: 'Madurai',
      zoneId: 'mdu-corp-central',
      zoneName: 'Madurai Corporation Central Zone',
      phone: '9842222001',
    },
    {
      demoKey: 'si_madurai_east',
      name: 'D. Meenakshi (Sanitary Inspector)',
      email: 'si.mdu.east@tn.gov.in',
      role: 'ZONE_OFFICER',
      officerSubRole: 'Sanitary Inspector (SI)',
      district: 'Madurai',
      zoneId: 'mdu-corp-east',
      zoneName: 'Madurai Corporation East Zone',
      phone: '9842222002',
    },
    {
      demoKey: 'si_chennai_z5',
      name: 'A. Vigneshwaran (Sanitary Inspector)',
      email: 'si.chn.z5@tn.gov.in',
      role: 'ZONE_OFFICER',
      officerSubRole: 'Sanitary Inspector (SI)',
      district: 'Chennai',
      zoneId: 'chn-corp-zone5',
      zoneName: 'Chennai Corporation Zone 5 (Royapuram)',
      phone: '9840333001',
    },
    {
      demoKey: 'si_chennai_z13',
      name: 'S. Kavitha (Sanitary Inspector)',
      email: 'si.chn.z13@tn.gov.in',
      role: 'ZONE_OFFICER',
      officerSubRole: 'Sanitary Inspector (SI)',
      district: 'Chennai',
      zoneId: 'chn-corp-zone13',
      zoneName: 'Chennai Corporation Zone 13 (Adyar)',
      phone: '9840333002',
    },
    {
      demoKey: 'si_coimbatore',
      name: 'G. Prakash (Sanitary Inspector)',
      email: 'si.cbe.central@tn.gov.in',
      role: 'ZONE_OFFICER',
      officerSubRole: 'Sanitary Inspector (SI)',
      district: 'Coimbatore',
      zoneId: 'cbe-corp-central',
      zoneName: 'Coimbatore Corporation Central Zone',
      phone: '9842444001',
    },
    {
      demoKey: 'si_trichy',
      name: 'E. Natarajan (Sanitary Inspector)',
      email: 'si.try.central@tn.gov.in',
      role: 'ZONE_OFFICER',
      officerSubRole: 'Sanitary Inspector (SI)',
      district: 'Tiruchirappalli',
      zoneId: 'try-corp-central',
      zoneName: 'Tiruchirappalli Corporation Central Zone',
      phone: '9842555001',
    },
    {
      demoKey: 'worker_dindigul',
      name: 'M. Palanisamy (Sanitation Worker - DGL Central)',
      email: 'worker.dgl.central@tn.gov.in',
      role: 'WORKER',
      officerSubRole: 'Sanitation Worker',
      district: 'Dindigul',
      zoneId: 'dgl-corp-central',
      zoneName: 'Dindigul Corporation Central Zone',
      phone: '9789111001',
    },
    {
      demoKey: 'worker_dgl_central_2',
      name: 'K. Selvam (Sanitation Worker - DGL Central)',
      email: 'worker2.dgl.central@tn.gov.in',
      role: 'WORKER',
      officerSubRole: 'Sanitation Worker',
      district: 'Dindigul',
      zoneId: 'dgl-corp-central',
      zoneName: 'Dindigul Corporation Central Zone',
      phone: '9789111002',
    },
    {
      demoKey: 'worker_dgl_north',
      name: 'S. Murugan (Sanitation Worker - DGL North)',
      email: 'worker.dgl.north@tn.gov.in',
      role: 'WORKER',
      officerSubRole: 'Sanitation Worker',
      district: 'Dindigul',
      zoneId: 'dgl-corp-north',
      zoneName: 'Dindigul Corporation North Zone',
      phone: '9789111003',
    },
    {
      demoKey: 'worker_chinnalapatti',
      name: 'R. Veeramani (Sanitation Worker - Chinnalapatti)',
      email: 'worker.chinnalapatti@tn.gov.in',
      role: 'WORKER',
      officerSubRole: 'Sanitation Worker',
      district: 'Dindigul',
      zoneId: 'dgl-tp-chinnalapatti',
      zoneName: 'Chinnalapatti Town Panchayat',
      phone: '9789111004',
    },
    {
      demoKey: 'worker_thadikombu',
      name: 'V. Pandian (Sanitation Worker - Thadikombu)',
      email: 'worker.thadikombu@tn.gov.in',
      role: 'WORKER',
      officerSubRole: 'Sanitation Worker',
      district: 'Dindigul',
      zoneId: 'dgl-tp-thadikombu',
      zoneName: 'Thadikombu Town Panchayat',
      phone: '9789111005',
    },
    {
      demoKey: 'worker_madurai',
      name: 'A. Perumal (Sanitation Worker - Madurai)',
      email: 'worker.mdu@tn.gov.in',
      role: 'WORKER',
      officerSubRole: 'Sanitation Worker',
      district: 'Madurai',
      zoneId: 'mdu-corp-central',
      zoneName: 'Madurai Corporation Central Zone',
      phone: '9789222001',
    },
    {
      demoKey: 'worker_chennai',
      name: 'J. Dinesh (Sanitation Worker - Chennai)',
      email: 'worker.chn@tn.gov.in',
      role: 'WORKER',
      officerSubRole: 'Sanitation Worker',
      district: 'Chennai',
      zoneId: 'chn-corp-zone5',
      zoneName: 'Chennai Corporation Zone 5 (Royapuram)',
      phone: '9789333001',
    },
    {
      demoKey: 'worker_coimbatore',
      name: 'R. Karthik (Sanitation Worker - Coimbatore)',
      email: 'worker.cbe@tn.gov.in',
      role: 'WORKER',
      officerSubRole: 'Sanitation Worker',
      district: 'Coimbatore',
      zoneId: 'cbe-corp-central',
      zoneName: 'Coimbatore Corporation Central Zone',
      phone: '9789444001',
    },
    {
      demoKey: 'worker_trichy',
      name: 'S. Mani (Sanitation Worker - Trichy)',
      email: 'worker.try@tn.gov.in',
      role: 'WORKER',
      officerSubRole: 'Sanitation Worker',
      district: 'Tiruchirappalli',
      zoneId: 'try-corp-central',
      zoneName: 'Tiruchirappalli Corporation Central Zone',
      phone: '9789555001',
    },
    {
      demoKey: 'citizen',
      name: 'Anitha Krishnan (Citizen - Dindigul)',
      email: 'citizen@tn.gov.in',
      role: 'CITIZEN',
      officerSubRole: 'Public Citizen',
      district: 'Dindigul',
      zoneId: 'dgl-corp-central',
      zoneName: 'Dindigul Corporation Central Zone',
      phone: '9894012345',
    },
  ];

  const insertUser = db.prepare(`
    INSERT INTO users (demoKey, name, email, passwordHash, role, officerSubRole, district, zoneId, zoneName, phone)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const userByKey = {};
  for (const u of users) {
    const info = insertUser.run(
      u.demoKey,
      u.name,
      u.email,
      passwordHash,
      u.role,
      u.officerSubRole,
      u.district,
      u.zoneId,
      u.zoneName,
      u.phone
    );
    userByKey[u.demoKey] = Number(info.lastInsertRowid);
  }

  const zoneMap = Object.fromEntries(TN_ZONES.map((z) => [z.zoneId, z]));

  const sampleReports = [
    {
      ticketCode: 'TN-DGL-2026-001',
      category: 'Overflowing Bin',
      description: 'Municipal green bin overflowing near Dindigul Kamarajar Bus Stand east gate.',
      status: 'Pending',
      lat: 10.3652,
      lng: 77.9718,
      areaName: 'Kamarajar Bus Stand, Dindigul',
      address: 'Kamarajar Bus Stand Rd, Dindigul Corporation Central Zone, Dindigul, Tamil Nadu',
      district: 'Dindigul',
      zoneId: 'dgl-corp-central',
      beforePhotoUrl: '/uploads/sample-before-bin.svg',
      reportedByKey: 'citizen',
      reportedByName: 'Anitha Krishnan',
      officerKey: 'si_dindigul_central',
      upvotes: 4,
      hoursAgo: 3,
    },
    {
      ticketCode: 'TN-DGL-2026-002',
      category: 'Road Dumping',
      description: 'Vegetable market waste dumped on AMC Road corner near Rock Fort.',
      status: 'Assigned',
      lat: 10.3601,
      lng: 77.9645,
      areaName: 'Rock Fort / AMC Road, Dindigul',
      address: 'AMC Road, near Rock Fort, Dindigul, Tamil Nadu',
      district: 'Dindigul',
      zoneId: 'dgl-corp-central',
      beforePhotoUrl: '/uploads/sample-before-road.svg',
      reportedByKey: 'citizen',
      reportedByName: 'Anitha Krishnan',
      officerKey: 'si_dindigul_central',
      workerKey: 'worker_dindigul',
      upvotes: 2,
      hoursAgo: 7,
    },
    {
      ticketCode: 'TN-DGL-2026-003',
      category: 'Plastic Waste',
      description: 'Plastic wrappers and tea cups accumulated near Dindigul Railway Junction approach.',
      status: 'Resolved',
      lat: 10.3548,
      lng: 77.9815,
      areaName: 'Railway Station Road, Dindigul',
      address: 'Railway Station Rd, Dindigul, Tamil Nadu',
      district: 'Dindigul',
      zoneId: 'dgl-corp-central',
      beforePhotoUrl: '/uploads/sample-before-plastic.svg',
      afterPhotoUrl: '/uploads/sample-after-clean.svg',
      reportedByKey: 'citizen',
      reportedByName: 'Anitha Krishnan',
      officerKey: 'si_dindigul_central',
      workerKey: 'worker_dindigul',
      workerNotes: 'Cleared 2 tractor loads of plastic waste and sanitized drainage edge.',
      upvotes: 5,
      hoursAgo: 26,
    },
    {
      ticketCode: 'TN-DGL-2026-004',
      category: 'Overflowing Bin',
      description: 'Community compactor bin full at Nagal Nagar main junction.',
      status: 'Pending',
      lat: 10.3824,
      lng: 77.9721,
      areaName: 'Nagal Nagar, Dindigul',
      address: 'Nagal Nagar Main Rd, Dindigul North, Dindigul, Tamil Nadu',
      district: 'Dindigul',
      zoneId: 'dgl-corp-north',
      beforePhotoUrl: '/uploads/sample-before-bin.svg',
      reportedByKey: 'citizen',
      reportedByName: 'Karthik Raja',
      officerKey: 'si_dindigul_north',
      upvotes: 3,
      hoursAgo: 5,
    },
    {
      ticketCode: 'TN-DGL-2026-005',
      category: 'Road Dumping',
      description: 'Construction debris and household garbage near Siluvathur Road.',
      status: 'Resolved',
      lat: 10.3885,
      lng: 77.9794,
      areaName: 'Siluvathur Road, Dindigul',
      address: 'Siluvathur Rd, Dindigul North Zone, Dindigul, Tamil Nadu',
      district: 'Dindigul',
      zoneId: 'dgl-corp-north',
      beforePhotoUrl: '/uploads/sample-before-road.svg',
      afterPhotoUrl: '/uploads/sample-after-clean.svg',
      reportedByKey: 'citizen',
      reportedByName: 'Suresh Babu',
      officerKey: 'si_dindigul_north',
      workerKey: 'worker_dgl_north',
      workerNotes: 'Cleaned and placed warning signboard.',
      upvotes: 1,
      hoursAgo: 32,
    },
    {
      ticketCode: 'TN-DGL-2026-006',
      category: 'Plastic Waste',
      description: 'Dyeing unit packaging & plastic waste dumped near Chinnalapatti Bazaar Street.',
      status: 'Pending',
      lat: 10.2738,
      lng: 77.9254,
      areaName: 'Chinnalapatti Bazaar, Dindigul',
      address: 'Bazaar Street, Chinnalapatti Town Panchayat, Dindigul, Tamil Nadu',
      district: 'Dindigul',
      zoneId: 'dgl-tp-chinnalapatti',
      beforePhotoUrl: '/uploads/sample-before-plastic.svg',
      reportedByKey: 'citizen',
      reportedByName: 'Anitha Krishnan',
      officerKey: 'eo_chinnalapatti',
      upvotes: 6,
      hoursAgo: 2,
    },
    {
      ticketCode: 'TN-DGL-2026-007',
      category: 'Overflowing Bin',
      description: 'Overflowing bin outside Chinnalapatti Bus Stop on NH-44.',
      status: 'Assigned',
      lat: 10.2709,
      lng: 77.9212,
      areaName: 'Chinnalapatti NH-44 Bus Stop',
      address: 'Madurai-Dindigul NH44, Chinnalapatti, Dindigul, Tamil Nadu',
      district: 'Dindigul',
      zoneId: 'dgl-tp-chinnalapatti',
      beforePhotoUrl: '/uploads/sample-before-bin.svg',
      reportedByKey: 'citizen',
      reportedByName: 'Meena Sundaram',
      officerKey: 'eo_chinnalapatti',
      workerKey: 'worker_chinnalapatti',
      upvotes: 2,
      hoursAgo: 9,
    },
    {
      ticketCode: 'TN-DGL-2026-008',
      category: 'Dead Animal',
      description: 'Stray animal carcass near Thadikombu Weekly Shandy entrance; urgent sanitization needed.',
      status: 'Pending',
      lat: 10.4185,
      lng: 77.9438,
      areaName: 'Thadikombu Shandy Market',
      address: 'Vedasandur Main Rd, Thadikombu Town Panchayat, Dindigul, Tamil Nadu',
      district: 'Dindigul',
      zoneId: 'dgl-tp-thadikombu',
      beforePhotoUrl: '/uploads/sample-before-road.svg',
      reportedByKey: 'citizen',
      reportedByName: 'Muthuvel P',
      officerKey: 'eo_thadikombu',
      upvotes: 3,
      hoursAgo: 1,
    },
    {
      ticketCode: 'TN-DGL-2026-009',
      category: 'Overflowing Bin',
      description: 'Temple street dustbin cleared after festival crowd.',
      status: 'Resolved',
      lat: 10.4142,
      lng: 77.9401,
      areaName: 'Perumal Kovil St, Thadikombu',
      address: 'Perumal Kovil St, Thadikombu, Dindigul, Tamil Nadu',
      district: 'Dindigul',
      zoneId: 'dgl-tp-thadikombu',
      beforePhotoUrl: '/uploads/sample-before-bin.svg',
      afterPhotoUrl: '/uploads/sample-after-clean.svg',
      reportedByKey: 'citizen',
      reportedByName: 'Ramesh K',
      officerKey: 'eo_thadikombu',
      workerKey: 'worker_thadikombu',
      workerNotes: 'Cleared completely and sprayed disinfectant.',
      upvotes: 2,
      hoursAgo: 40,
    },
    {
      ticketCode: 'TN-MDU-2026-010',
      category: 'Overflowing Bin',
      description: 'Overflowing waste container near Periyar Bus Stand West Tower.',
      status: 'Pending',
      lat: 9.9175,
      lng: 78.1135,
      areaName: 'Periyar Bus Stand, Madurai',
      address: 'West Veli Street, Madurai Central Zone, Madurai, Tamil Nadu',
      district: 'Madurai',
      zoneId: 'mdu-corp-central',
      beforePhotoUrl: '/uploads/sample-before-bin.svg',
      reportedByKey: 'citizen',
      reportedByName: 'Arjun Pandian',
      officerKey: 'si_madurai_central',
      upvotes: 7,
      hoursAgo: 4,
    },
    {
      ticketCode: 'TN-MDU-2026-011',
      category: 'Road Dumping',
      description: 'Flower and food waste dumped beside Anna Nagar 80 Feet Road.',
      status: 'Assigned',
      lat: 9.9278,
      lng: 78.1495,
      areaName: 'Anna Nagar 80ft Rd, Madurai',
      address: 'Anna Nagar, Madurai East Zone, Madurai, Tamil Nadu',
      district: 'Madurai',
      zoneId: 'mdu-corp-east',
      beforePhotoUrl: '/uploads/sample-before-road.svg',
      reportedByKey: 'citizen',
      reportedByName: 'Divya Bharathi',
      officerKey: 'si_madurai_east',
      workerKey: 'worker_madurai',
      upvotes: 2,
      hoursAgo: 11,
    },
    {
      ticketCode: 'TN-MDU-2026-012',
      category: 'Plastic Waste',
      description: 'Simmakkal Vaigai causeway plastic waste cleaned before morning inspection.',
      status: 'Resolved',
      lat: 9.9261,
      lng: 78.1229,
      areaName: 'Simmakkal, Madurai',
      address: 'Simmakkal Main Rd, Madurai, Tamil Nadu',
      district: 'Madurai',
      zoneId: 'mdu-corp-central',
      beforePhotoUrl: '/uploads/sample-before-plastic.svg',
      afterPhotoUrl: '/uploads/sample-after-clean.svg',
      reportedByKey: 'citizen',
      reportedByName: 'Senthil Nathan',
      officerKey: 'si_madurai_central',
      workerKey: 'worker_madurai',
      workerNotes: 'Vaigai approach road cleaned.',
      upvotes: 4,
      hoursAgo: 30,
    },
    {
      ticketCode: 'TN-CHN-2026-013',
      category: 'Overflowing Bin',
      description: 'Compactor bin overflowing near Royapuram Kalmandapam Market.',
      status: 'Pending',
      lat: 13.1052,
      lng: 80.2895,
      areaName: 'Kalmandapam, Royapuram, Chennai',
      address: 'Kalmandapam Rd, Zone 5 Royapuram, Chennai, Tamil Nadu',
      district: 'Chennai',
      zoneId: 'chn-corp-zone5',
      beforePhotoUrl: '/uploads/sample-before-bin.svg',
      reportedByKey: 'citizen',
      reportedByName: 'Praveen Kumar',
      officerKey: 'si_chennai_z5',
      upvotes: 5,
      hoursAgo: 6,
    },
    {
      ticketCode: 'TN-CHN-2026-014',
      category: 'Plastic Waste',
      description: 'Stormwater drain edge plastic litter near Adyar LB Road.',
      status: 'Resolved',
      lat: 13.0018,
      lng: 80.2564,
      areaName: 'Adyar LB Road, Chennai',
      address: 'LB Road, Adyar Zone 13, Chennai, Tamil Nadu',
      district: 'Chennai',
      zoneId: 'chn-corp-zone13',
      beforePhotoUrl: '/uploads/sample-before-plastic.svg',
      afterPhotoUrl: '/uploads/sample-after-clean.svg',
      reportedByKey: 'citizen',
      reportedByName: 'Shruti Narayanan',
      officerKey: 'si_chennai_z13',
      workerKey: 'worker_chennai',
      workerNotes: 'Drain grill cleared and waste bagged.',
      upvotes: 3,
      hoursAgo: 24,
    },
    {
      ticketCode: 'TN-CBE-2026-015',
      category: 'Road Dumping',
      description: 'Unattended commercial waste bags behind Gandhipuram Town Bus Stand.',
      status: 'Assigned',
      lat: 11.0183,
      lng: 76.9665,
      areaName: 'Gandhipuram, Coimbatore',
      address: 'Crosscut Rd, Gandhipuram, Coimbatore, Tamil Nadu',
      district: 'Coimbatore',
      zoneId: 'cbe-corp-central',
      beforePhotoUrl: '/uploads/sample-before-road.svg',
      reportedByKey: 'citizen',
      reportedByName: 'Harishankar V',
      officerKey: 'si_coimbatore',
      workerKey: 'worker_coimbatore',
      upvotes: 4,
      hoursAgo: 8,
    },
    {
      ticketCode: 'TN-TRY-2026-016',
      category: 'Overflowing Bin',
      description: 'Thillai Nagar 11th Cross corner dustbin cleared and washed.',
      status: 'Resolved',
      lat: 10.8241,
      lng: 78.6865,
      areaName: 'Thillai Nagar, Tiruchirappalli',
      address: '11th Cross Rd, Thillai Nagar, Tiruchirappalli, Tamil Nadu',
      district: 'Tiruchirappalli',
      zoneId: 'try-corp-central',
      beforePhotoUrl: '/uploads/sample-before-bin.svg',
      afterPhotoUrl: '/uploads/sample-after-clean.svg',
      reportedByKey: 'citizen',
      reportedByName: 'Bala Murugan',
      officerKey: 'si_trichy',
      workerKey: 'worker_trichy',
      workerNotes: 'Cleared during morning shift.',
      upvotes: 2,
      hoursAgo: 18,
    },
  ];

  const insertReport = db.prepare(`
    INSERT INTO reports (
      ticketCode, category, severityScore, description, status, lat, lng, address, areaName,
      district, zoneId, zoneName, localBodyType, routingMethod, distanceToZoneHqMeters,
      beforePhotoUrl, afterPhotoUrl, reportedByUserId, reportedByName,
      assignedOfficerId, assignedWorkerId, assignedAt, resolvedAt,
      resolvedLat, resolvedLng, resolvedDistanceMeters, workerNotes, upvotes, createdAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const r of sampleReports) {
    const zone = zoneMap[r.zoneId];
    const distHq = distanceMeters(r.lat, r.lng, zone.hq.lat, zone.hq.lng);
    const createdDate = new Date(Date.now() - r.hoursAgo * 3600 * 1000);
    const createdAt = createdDate.toISOString();
    const assignedAt =
      r.status !== 'Pending'
        ? new Date(createdDate.getTime() + 45 * 60 * 1000).toISOString()
        : null;
    const resolvedAt =
      r.status === 'Resolved'
        ? new Date(createdDate.getTime() + 3.5 * 3600 * 1000).toISOString()
        : null;

    insertReport.run(
      r.ticketCode,
      r.category,
      computeSeverityScore(r.category, r.upvotes || 1),
      r.description,
      r.status,
      r.lat,
      r.lng,
      r.address,
      r.areaName,
      r.district,
      r.zoneId,
      zone.name,
      zone.localBodyType,
      'polygon-geofence',
      distHq,
      r.beforePhotoUrl,
      r.afterPhotoUrl || null,
      userByKey[r.reportedByKey],
      r.reportedByName,
      r.officerKey ? userByKey[r.officerKey] : null,
      r.workerKey ? userByKey[r.workerKey] : null,
      assignedAt,
      resolvedAt,
      r.status === 'Resolved' ? r.lat + 0.00003 : null,
      r.status === 'Resolved' ? r.lng + 0.00002 : null,
      r.status === 'Resolved' ? 4 : null,
      r.workerNotes || null,
      r.upvotes || 1,
      createdAt
    );
  }

  return { seeded: true, users: users.length, reports: sampleReports.length };
}

if (require.main === module) {
  const result = seedDatabase({ force: true });
  console.log('Seed complete:', result);
}

module.exports = { seedDatabase, ensureSampleImages };
