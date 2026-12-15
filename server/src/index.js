require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const zlib = require('zlib');

const { seedDatabase } = require('./seed');
const authRoutes = require('./routes/authRoutes');
const geoRoutes = require('./routes/geoRoutes');
const reportRoutes = require('./routes/reportRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Built-in gzip compression for API JSON payloads (> 1KB) to speed up mobile loading
app.use((req, res, next) => {
  const accept = String(req.headers['accept-encoding'] || '');
  if (!accept.includes('gzip')) return next();
  const origJson = res.json.bind(res);
  res.json = (body) => {
    const raw = JSON.stringify(body);
    if (raw.length < 1024) return origJson(body);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    zlib.gzip(Buffer.from(raw, 'utf8'), (err, compressed) => {
      if (err) {
        res.removeHeader('Content-Encoding');
        return origJson(body);
      }
      res.end(compressed);
    });
  };
  next();
});

app.use(
  '/uploads',
  express.static(path.join(__dirname, '..', 'uploads'), {
    maxAge: '7d',
    etag: true,
  })
);

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Tamil Nadu Smart Garbage Management API',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/geo', geoRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/analytics', analyticsRoutes);

const seedResult = seedDatabase({ force: false });
if (seedResult.seeded) {
  console.log('Auto-seeded Tamil Nadu demo data:', seedResult);
}

app.listen(PORT, () => {
  console.log(`TN Smart Garbage API running on http://localhost:${PORT}`);
});
