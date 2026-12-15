import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const STATUS_COLORS = {
  Pending: '#ef4444',
  Assigned: '#eab308',
  Resolved: '#10b981',
};

function createPinIcon(status, upvotes = 1) {
  const color = STATUS_COLORS[status] || '#ef4444';
  const showPulse = status === 'Pending';
  const badge =
    upvotes > 1
      ? `<span style="position:absolute;top:-5px;right:-6px;background:#0f172a;color:#fff;font-size:10px;font-weight:700;padding:1px 5px;border-radius:999px;border:1.5px solid #fff;">${upvotes}</span>`
      : '';

  const html = `
    <div style="position:relative;width:30px;height:38px;display:flex;align-items:center;justify-content:center;">
      ${
        showPulse
          ? `<div class="pin-pulse" style="position:absolute;top:2px;left:2px;width:26px;height:26px;border-radius:50%;background:${color};opacity:0.35;"></div>`
          : ''
      }
      <svg width="28" height="36" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 3px 4px rgba(0,0,0,0.35));">
        <path d="M14 0C6.268 0 0 6.268 0 14C0 24.5 14 36 14 36C14 36 28 24.5 28 14C28 6.268 21.732 0 14 0Z" fill="${color}"/>
        <circle cx="14" cy="13.5" r="5.5" fill="white"/>
      </svg>
      ${badge}
    </div>
  `;

  return L.divIcon({
    className: 'custom-pin-icon',
    html,
    iconSize: [30, 38],
    iconAnchor: [15, 36],
    popupAnchor: [0, -34],
  });
}

function createBinPlacementIcon(rank) {
  const html = `
    <div style="width:28px;height:28px;border-radius:8px;background:#0284c7;color:#fff;border:2px solid #fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:11px;box-shadow:0 3px 6px rgba(0,0,0,0.3);">
      B${rank}
    </div>
  `;
  return L.divIcon({
    className: 'custom-pin-icon',
    html,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

export default function TamilNaduMap({
  reports = [],
  zonesGeoJson = null,
  hotspots = [],
  binPlacements = [],
  showHotspots = false,
  showBins = false,
  showZones = false,
  center = { lat: 11.1271, lng: 78.6569, zoom: 7 },
  selectedDistrict = 'All',
  lockedBounds = null,
  lockedMinZoom = 9,
  onSelectReport,
  heightClass = 'h-[440px] sm:h-[520px]',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [mobilePanActive, setMobilePanActive] = useState(false);
  const layersRef = useRef({
    zones: null,
    markers: null,
    hotspots: null,
    bins: null,
  });

  useEffect(() => {
    const coarse =
      typeof window !== 'undefined' &&
      (L.Browser.mobile || window.matchMedia?.('(pointer: coarse)')?.matches);
    setIsTouchDevice(Boolean(coarse));

    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [center?.lat || 11.1271, center?.lng || 78.6569],
      zoom: center?.zoom || 7,
      zoomControl: true,
      dragging: !coarse,
      scrollWheelZoom: !coarse,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    if (lockedBounds) {
      const bounds = L.latLngBounds(lockedBounds);
      map.fitBounds(bounds, { padding: [14, 14] });
      map.setMaxBounds(bounds.pad(0.04));
      map.setMinZoom(lockedMinZoom || 9);
    }

    layersRef.current.zones = L.layerGroup().addTo(map);
    layersRef.current.hotspots = L.layerGroup().addTo(map);
    layersRef.current.bins = L.layerGroup().addTo(map);
    layersRef.current.markers = L.layerGroup().addTo(map);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Allow smooth 1-finger page scrolling on mobile while supporting 2-finger map pan or explicit Move Map toggle
  useEffect(() => {
    const map = mapRef.current;
    const el = containerRef.current;
    if (!map || !el) return;

    if (!isTouchDevice) {
      map.dragging.enable();
      el.style.touchAction = 'auto';
      return;
    }

    if (mobilePanActive) {
      map.dragging.enable();
      el.style.touchAction = 'none';
    } else {
      map.dragging.disable();
      el.style.touchAction = 'pan-y';
    }

    function onTouchStart(e) {
      if (e.touches && e.touches.length >= 2) {
        map.dragging.enable();
      }
    }
    function onTouchEnd(e) {
      if (!mobilePanActive && (!e.touches || e.touches.length < 2)) {
        map.dragging.disable();
      }
    }

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchend', onTouchEnd);
    };
  }, [isTouchDevice, mobilePanActive]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (lockedBounds) {
      const bounds = L.latLngBounds(lockedBounds);
      map.setMaxBounds(bounds.pad(0.04));
      map.setMinZoom(lockedMinZoom || 9);
      map.fitBounds(bounds, { padding: [14, 14], duration: 0.7 });
    } else if (center) {
      map.setMaxBounds(null);
      map.setMinZoom(6);
      map.flyTo([center.lat, center.lng], center.zoom || 7, { duration: 0.9 });
    }
  }, [center?.lat, center?.lng, center?.zoom, selectedDistrict, lockedBounds, lockedMinZoom]);

  useEffect(() => {
    const map = mapRef.current;
    const zoneLayerGroup = layersRef.current.zones;
    if (!map || !zoneLayerGroup) return;

    zoneLayerGroup.clearLayers();
  }, [zonesGeoJson, showZones]);

  useEffect(() => {
    const hotspotGroup = layersRef.current.hotspots;
    if (!hotspotGroup) return;
    hotspotGroup.clearLayers();
    if (!showHotspots || !hotspots?.length) return;

    hotspots.forEach((h) => {
      const circleColor =
        h.severity === 'High' ? '#dc2626' : h.severity === 'Medium' ? '#f59e0b' : '#10b981';
      const circle = L.circle([h.centerLat, h.centerLng], {
        radius: h.radiusMeters || 1200,
        color: circleColor,
        weight: 2,
        fillColor: circleColor,
        fillOpacity: 0.18,
      });
      circle.bindTooltip(
        `<div style="font-size:12px;">
          <strong>Priority Hotspot #${h.clusterId} (${h.severity})</strong><br/>
          ${h.zoneName || h.district}<br/>
          Reports in cluster: <b>${h.reportCount}</b> (${h.unresolvedCount} active)
        </div>`
      );
      circle.addTo(hotspotGroup);
    });
  }, [hotspots, showHotspots]);

  useEffect(() => {
    const binsGroup = layersRef.current.bins;
    if (!binsGroup) return;
    binsGroup.clearLayers();
    if (!showBins || !binPlacements?.length) return;

    binPlacements.forEach((b) => {
      L.circle([b.lat, b.lng], {
        radius: b.coverageRadiusMeters || 800,
        color: '#0284c7',
        weight: 1.5,
        dashArray: '4, 4',
        fillColor: '#0284c7',
        fillOpacity: 0.08,
      }).addTo(binsGroup);

      const m = L.marker([b.lat, b.lng], {
        icon: createBinPlacementIcon(b.binRank),
      });
      m.bindTooltip(
        `<div style="font-size:12px;">
          <strong>Recommended Smart Bin #${b.binRank}</strong><br/>
          ${b.zoneName || b.district}<br/>
          Covers <b>${b.coveredReports}</b> active spot(s) (Demand weight: ${b.demandWeight})
        </div>`
      );
      m.addTo(binsGroup);
    });
  }, [binPlacements, showBins]);

  useEffect(() => {
    const markerGroup = layersRef.current.markers;
    if (!markerGroup) return;
    markerGroup.clearLayers();

    reports.forEach((r) => {
      const marker = L.marker([r.lat, r.lng], {
        icon: createPinIcon(r.status, r.upvotes),
      });

      marker.on('click', () => {
        if (onSelectReport) onSelectReport(r);
      });

      marker.bindTooltip(
        `<div style="font-size:12px;min-width:160px;">
          <div style="font-weight:700;color:#0f172a;">${r.ticketCode}</div>
          <div style="color:#334155;">${r.category} • <b>${r.status}</b></div>
          <div style="color:#64748b;font-size:11px;">${r.areaName || r.district}</div>
          <div style="color:#0f766e;font-size:11px;margin-top:2px;">Click pin to inspect</div>
        </div>`,
        { direction: 'top', offset: [0, -28] }
      );

      marker.addTo(markerGroup);
    });
  }, [reports, onSelectReport]);

  return (
    <div className="relative isolate z-0 rounded-2xl overflow-hidden border border-[#e6dfd3] shadow-sm bg-[#faf7f2]">
      <div ref={containerRef} className={`w-full ${heightClass}`} />

      {isTouchDevice && (
        <button
          type="button"
          onClick={() => setMobilePanActive((v) => !v)}
          className={`absolute top-2.5 right-2.5 z-10 px-3 py-1.5 rounded-full text-[11px] font-bold shadow-md border transition ${
            mobilePanActive
              ? 'bg-[#4b3425] text-white border-[#3b281c]'
              : 'bg-white/95 text-[#3b281c] border-[#d9cfc0]'
          }`}
        >
          {mobilePanActive ? 'Move Map: On (Lock Scroll)' : 'Scroll Page Mode • Tap to Move Map'}
        </button>
      )}

      <div className="bg-[#fbf9f5] backdrop-blur px-3.5 py-2.5 border-t border-[#e6dfd3] flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#3b2e24]">
            <span className="w-3 h-3 rounded-full bg-red-500 inline-block" /> Pending
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-[#3b2e24]">
            <span className="w-3 h-3 rounded-full bg-yellow-500 inline-block" /> Assigned / In-Progress
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-[#3b2e24]">
            <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" /> Resolved (Photo Proof)
          </span>
          {showBins && (
            <span className="inline-flex items-center gap-1.5 font-medium text-sky-800">
              <span className="px-1.5 py-0.5 rounded bg-sky-700 text-white text-[10px] font-bold">B1</span> Suggested Bin
            </span>
          )}
        </div>
        <span className="text-[11px] text-[#6b5c4d] font-medium">
          {reports.length} pin{reports.length === 1 ? '' : 's'} shown
          {showHotspots ? ` • ${hotspots.length} priority hotspots` : ''}
        </span>
      </div>
    </div>
  );
}
