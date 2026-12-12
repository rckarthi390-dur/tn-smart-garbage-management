# TN CleanSmart — Tamil Nadu Location-Based Smart City Garbage Management System

A full-stack, mobile-responsive crowdsourced sanitation platform scoped for **Tamil Nadu State** (with zero IoT/hardware sensors), built for final-year college project demonstration and incorporating **CleanGreen-AI** spatial intelligence (DBSCAN hotspot clustering & MCLP optimal bin placement).

## Core Architecture
- **Frontend:** React.js (Vite) + Tailwind CSS + Leaflet.js (OpenStreetMap) + Lucide Icons
- **Geospatial Engine:** Turf.js Point-in-Polygon Geo-Fencing, Haversine 15-meter Duplicate Detection, DBSCAN Spatial Hotspot Clustering, MCLP Optimal Bin Placement Solver, and OpenStreetMap Nominatim Reverse Geocoding (with automatic fallback)
- **Backend:** Node.js + Express.js + Multer (`server/uploads/` for Before & After photos) + JWT RBAC
- **Database:** SQLite (`node:sqlite`, stored in `server/data/tn_garbage.db`) pre-seeded with Tamil Nadu districts, GeoJSON zones, officers, workers, and reports

## Quick Start
1. **Start Backend API** (port `5000`):
   ```powershell
   cd server
   npm run seed   # optional; server auto-seeds on first boot
   npm run dev
   ```
2. **Start Frontend App** (port `5173`):
   ```powershell
   cd client
   npm run dev
   ```
3. Open `http://localhost:5173` on desktop or mobile browser.
