require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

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

app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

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
