import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Camera,
  CheckCircle2,
  Eye,
  List,
  Map as MapIcon,
  MapPin,
  Navigation,
  RefreshCw,
} from 'lucide-react';
import { apiFetch, assetUrl } from '../api';
import { getHashModal, getHashTab, popModalHash, pushModalHash } from '../utils/history';
import TamilNaduMap from './TamilNaduMap';
import TicketModal from './TicketModal';
import ResolveModal from './ResolveModal';

function getInitialWorkerMode() {
  const t = getHashTab('map');
  if (t === 'list' || t === 'panchayats') return t;
  return 'map';
}

export default function WorkerView({ user }) {
  const isDindigulWorker = String(user.district || '').toLowerCase() === 'dindigul';
  const [selectedZoneId, setSelectedZoneId] = useState('__assigned__');
  const [dindigulBlocks, setDindigulBlocks] = useState([]);
  const [panchayatSearch, setPanchayatSearch] = useState('');
  const [selectedBlockFilter, setSelectedBlockFilter] = useState('All');

  const [reports, setReports] = useState([]);
  const [zonesGeoJson, setZonesGeoJson] = useState(null);
  const [showZones, setShowZones] = useState(true);
  const [statusFilter, setStatusFilter] = useState('All');
  const [viewMode, setViewModeState] = useState(getInitialWorkerMode);
  const lastReportRef = useRef(null);
  const lastResolveRef = useRef(null);

  function setViewMode(nextMode) {
    setViewModeState(nextMode);
    const target = `#/app?tab=${encodeURIComponent(nextMode)}`;
    if (window.location.hash !== target) {
      window.location.hash = target;
    }
  }

  function openInspect(r) {
    lastReportRef.current = r;
    setSelectedReport(r);
    pushModalHash('inspect');
  }

  function closeInspect() {
    setSelectedReport(null);
    popModalHash('inspect');
  }

  function openResolve(r) {
    lastResolveRef.current = r;
    setSelectedReport(null);
    setResolveTarget(r);
    pushModalHash('resolve');
  }

  function closeResolve() {
    setResolveTarget(null);
    popModalHash('resolve');
  }

  useEffect(() => {
    function syncMode() {
      setViewModeState(getInitialWorkerMode());
      const m = getHashModal();
      if (m === 'inspect' && lastReportRef.current) {
        setSelectedReport(lastReportRef.current);
        setResolveTarget(null);
      } else if (m === 'resolve' && lastResolveRef.current) {
        setResolveTarget(lastResolveRef.current);
        setSelectedReport(null);
      } else {
        setSelectedReport(null);
        setResolveTarget(null);
      }
    }
    window.addEventListener('popstate', syncMode);
    window.addEventListener('hashchange', syncMode);
    return () => {
      window.removeEventListener('popstate', syncMode);
      window.removeEventListener('hashchange', syncMode);
    };
  }, []);
  const [selectedReport, setSelectedReport] = useState(null);
  const [resolveTarget, setResolveTarget] = useState(null);
  const [toast, setToast] = useState('');
  const [loading, setLoading] = useState(true);

  async function loadTasks() {
    setLoading(true);
    try {
      const effectiveZone =
        isDindigulWorker && selectedZoneId !== '__assigned__'
          ? selectedZoneId
          : user.zoneId;
      const repQuery =
        isDindigulWorker && selectedZoneId !== '__assigned__'
          ? `/api/reports?zoneId=${encodeURIComponent(selectedZoneId)}`
          : '/api/reports';
      const zoneQuery = `/api/geo/zones?district=${encodeURIComponent(user.district || 'Dindigul')}${
        effectiveZone ? `&zoneId=${encodeURIComponent(effectiveZone)}` : ''
      }`;

      const [repRes, zoneRes, dglPanRes] = await Promise.all([
        apiFetch(repQuery),
        apiFetch(zoneQuery),
        isDindigulWorker
          ? apiFetch('/api/geo/dindigul-panchayats').catch(() => ({ blocks: [] }))
          : Promise.resolve({ blocks: [] }),
      ]);
      setReports(repRes.reports || []);
      setZonesGeoJson(zoneRes);
      setDindigulBlocks(dglPanRes.blocks || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setSelectedZoneId('__assigned__');
  }, [user.id]);

  useEffect(() => {
    loadTasks();
  }, [user.id, selectedZoneId]);

  const dindigulVillageOptions = useMemo(() => {
    const items = [];
    for (const blk of dindigulBlocks) {
      const blkSlug = blk.en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      for (const vp of blk.panchayats || []) {
        const vpSlug = vp.en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        items.push({
          zoneId: `dgl-vp-${blkSlug}-${vpSlug}`,
          name: `${vp.en} Village Panchayat (${vp.ta})`,
          blockName: `${blk.en} (${blk.ta})`,
        });
      }
    }
    return items;
  }, [dindigulBlocks]);

  const activeWorkerZoneLabel = useMemo(() => {
    if (!isDindigulWorker || selectedZoneId === '__assigned__') {
      return `My Assigned Zone (${user.zoneName})`;
    }
    if (selectedZoneId === 'dgl-corp-central') return 'Dindigul Corporation Central Zone';
    if (selectedZoneId === 'dgl-corp-north') return 'Dindigul Corporation North Zone';
    if (selectedZoneId === 'dgl-tp-chinnalapatti') return 'Chinnalapatti Town Panchayat';
    if (selectedZoneId === 'dgl-tp-thadikombu') return 'Thadikombu Town Panchayat';
    const blk = dindigulBlocks.find((b) => b.blockId === selectedZoneId);
    if (blk) return `${blk.en} Panchayat Union (${blk.ta})`;
    const vp = dindigulVillageOptions.find((v) => v.zoneId === selectedZoneId);
    if (vp) return vp.name;
    return zonesGeoJson?.features?.[0]?.properties?.name || user.zoneName;
  }, [isDindigulWorker, selectedZoneId, dindigulBlocks, dindigulVillageOptions, zonesGeoJson, user.zoneName]);

  function selectWorkerPanchayat(zoneId, label, switchToMode = null) {
    setSelectedZoneId(zoneId);
    if (switchToMode) setViewMode(switchToMode);
    setToast(`Showing ${label} — area & tasks only`);
  }

  const mapCenter = useMemo(() => {
    const targetFeature = zonesGeoJson?.features?.[0];
    if (targetFeature?.properties?.hq) {
      return { lat: targetFeature.properties.hq.lat, lng: targetFeature.properties.hq.lng, zoom: 12 };
    }
    if (reports.length > 0) {
      return { lat: reports[0].lat, lng: reports[0].lng, zoom: 13 };
    }
    return { lat: 10.3624, lng: 77.9695, zoom: 12 };
  }, [reports, zonesGeoJson]);

  const lockedZoneBounds = useMemo(() => {
    const ring = zonesGeoJson?.features?.[0]?.geometry?.coordinates?.[0];
    if (Array.isArray(ring) && ring.length > 0) {
      let minLat = Infinity;
      let maxLat = -Infinity;
      let minLng = Infinity;
      let maxLng = -Infinity;
      for (const [lng, lat] of ring) {
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
      }
      if (Number.isFinite(minLat)) {
        return [
          [minLat, minLng],
          [maxLat, maxLng],
        ];
      }
    }
    return null;
  }, [zonesGeoJson]);

  const pendingCount = reports.filter((r) => r.status === 'Pending').length;
  const assignedCount = reports.filter((r) => r.status === 'Assigned').length;
  const resolvedCount = reports.filter((r) => r.status === 'Resolved').length;
  const activeTasks = reports.filter((r) => r.status !== 'Resolved');
  const completedTasks = reports.filter((r) => r.status === 'Resolved');
  const filteredReports = useMemo(() => {
    if (statusFilter === 'All') return reports;
    return reports.filter((r) => r.status === statusFilter);
  }, [reports, statusFilter]);

  return (
    <div className="max-w-5xl mx-auto px-4 py-5 space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900">
            Field Sanitation Worker
          </span>
          <h1 className="text-xl font-extrabold text-slate-900 mt-1">{user.name}</h1>
          <p className="text-xs text-slate-500">
            Area: {activeWorkerZoneLabel} ({activeTasks.length} active • {completedTasks.length} completed)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isDindigulWorker && (
            <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5 max-w-full">
              <Building2 className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <select
                value={selectedZoneId}
                onChange={(e) => {
                  const val = e.target.value;
                  const lbl = e.target.options[e.target.selectedIndex]?.text || val;
                  selectWorkerPanchayat(val, lbl);
                }}
                className="bg-transparent text-xs font-semibold text-amber-950 focus:outline-none max-w-[200px]"
              >
                <option value="__assigned__">My Assigned Tasks ({user.zoneName})</option>
                <optgroup label="Corporation &amp; Town Panchayats">
                  <option value="dgl-corp-central">Dindigul Corporation Central Zone</option>
                  <option value="dgl-corp-north">Dindigul Corporation North Zone</option>
                  <option value="dgl-tp-chinnalapatti">Chinnalapatti Town Panchayat</option>
                  <option value="dgl-tp-thadikombu">Thadikombu Town Panchayat</option>
                </optgroup>
                {dindigulBlocks.length > 0 && (
                  <optgroup label="Dindigul 14 Panchayat Unions (Blocks)">
                    {dindigulBlocks.map((b) => (
                      <option key={b.blockId} value={b.blockId}>
                        {b.en} ({b.ta}) — {b.panchayats.length} Panchayats
                      </option>
                    ))}
                  </optgroup>
                )}
                {dindigulVillageOptions.length > 0 && (
                  <optgroup label="All 308 Village Panchayats">
                    {dindigulVillageOptions.map((vp) => (
                      <option key={vp.zoneId} value={vp.zoneId}>
                        {vp.name} ({vp.blockName})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>
          )}

          <div className="inline-flex p-1 rounded-xl bg-slate-100">
            <button
              onClick={() => setViewMode('map')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                viewMode === 'map' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" /> Map
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                viewMode === 'list' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'
              }`}
            >
              <List className="w-3.5 h-3.5" /> Tasks ({filteredReports.length})
            </button>
            {isDindigulWorker && (
              <button
                onClick={() => setViewMode('panchayats')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                  viewMode === 'panchayats' ? 'bg-white shadow-sm text-emerald-800' : 'text-slate-600'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" /> Panchayats ({dindigulVillageOptions.length || 308})
              </button>
            )}
          </div>
          <button
            onClick={loadTasks}
            className="p-2 rounded-xl bg-slate-900 text-white"
            title="Refresh tasks"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Status Filter & Summary Cards (Total Complaints / Pending / Assigned / Resolved) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {
            key: 'All',
            label: 'Total Complaints',
            count: reports.length,
            activeClass: 'border-slate-800 bg-slate-900 text-white shadow-sm',
            idleClass: 'border-slate-200 bg-white text-slate-900 hover:border-slate-300',
            subClass: statusFilter === 'All' ? 'text-slate-300' : 'text-slate-500',
          },
          {
            key: 'Pending',
            label: 'Pending',
            count: pendingCount,
            activeClass: 'border-red-600 bg-red-600 text-white shadow-sm',
            idleClass: 'border-red-200 bg-white text-red-700 hover:bg-red-50/40',
            subClass: statusFilter === 'Pending' ? 'text-red-100' : 'text-red-600',
          },
          {
            key: 'Assigned',
            label: 'Assigned',
            count: assignedCount,
            activeClass: 'border-amber-500 bg-amber-500 text-white shadow-sm',
            idleClass: 'border-amber-200 bg-white text-amber-700 hover:bg-amber-50/40',
            subClass: statusFilter === 'Assigned' ? 'text-amber-100' : 'text-amber-600',
          },
          {
            key: 'Resolved',
            label: 'Resolved',
            count: resolvedCount,
            activeClass: 'border-emerald-600 bg-emerald-600 text-white shadow-sm',
            idleClass: 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50/40',
            subClass: statusFilter === 'Resolved' ? 'text-emerald-100' : 'text-emerald-600',
          },
        ].map((card) => (
          <button
            key={card.key}
            type="button"
            onClick={() => {
              setStatusFilter(card.key);
              if (viewMode === 'panchayats') setViewMode('list');
            }}
            className={`text-left rounded-2xl border p-3.5 shadow-sm transition ${
              statusFilter === card.key ? card.activeClass : card.idleClass
            }`}
          >
            <div className={`text-xs font-semibold ${card.subClass}`}>{card.label}</div>
            <div className="text-2xl font-extrabold mt-0.5">{card.count}</div>
          </button>
        ))}
      </div>

      {toast && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between">
          <span>{toast}</span>
          <button onClick={() => setToast('')} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {viewMode === 'map' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-2xl border border-slate-200 px-3.5 py-2.5 shadow-sm text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-800">
                Showing Map &amp; Reports Only For:{' '}
                <span className="text-amber-800">{activeWorkerZoneLabel}</span>
              </span>
              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                {filteredReports.length} {statusFilter === 'All' ? 'report(s)' : `${statusFilter} report(s)`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowZones((s) => !s)}
              className={`px-3 py-1 rounded-xl font-semibold border transition ${
                showZones
                  ? 'bg-sky-50 border-sky-300 text-sky-800'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              GeoJSON Boundary: {showZones ? 'On' : 'Off'}
            </button>
          </div>
          <TamilNaduMap
            reports={filteredReports}
            zonesGeoJson={zonesGeoJson}
            showZones={showZones}
            center={mapCenter}
            lockedBounds={lockedZoneBounds}
            lockedMinZoom={11}
            onSelectReport={(r) => openInspect(r)}
          />
        </div>
      ) : viewMode === 'panchayats' && isDindigulWorker ? (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Dindigul 14 Blocks &amp; {dindigulVillageOptions.length || 308} Village Panchayats</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Click any Panchayat or Block to see only its area on the Map and its spot tasks.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={panchayatSearch}
                onChange={(e) => setPanchayatSearch(e.target.value)}
                placeholder="Search Village / Block (EN or தமிழ்)..."
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs w-full sm:w-52"
              />
              <select
                value={selectedBlockFilter}
                onChange={(e) => setSelectedBlockFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white w-full sm:w-auto"
              >
                <option value="All">All 14 Blocks</option>
                {dindigulBlocks.map((b) => (
                  <option key={b.blockId} value={b.blockId}>
                    {b.en} ({b.ta}) — {b.panchayats.length}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {dindigulBlocks
              .filter((b) => selectedBlockFilter === 'All' || b.blockId === selectedBlockFilter)
              .map((blk) => {
                const q = panchayatSearch.trim().toLowerCase();
                const blockMatches =
                  !q || blk.en.toLowerCase().includes(q) || blk.ta.includes(panchayatSearch.trim());
                const matchingVps = blockMatches
                  ? blk.panchayats
                  : blk.panchayats.filter(
                      (vp) =>
                        vp.en.toLowerCase().includes(q) || vp.ta.includes(panchayatSearch.trim())
                    );
                if (matchingVps.length === 0) return null;

                const blkSlug = blk.en
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, '-')
                  .replace(/(^-|-$)/g, '');

                return (
                  <div
                    key={blk.blockId}
                    className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3 min-w-0"
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-900">
                          {blk.en} Block ({blk.ta})
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {blk.panchayats.length} Village Panchayats
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          selectWorkerPanchayat(
                            blk.blockId,
                            `${blk.en} Panchayat Union (${blk.ta})`,
                            'map'
                          )
                        }
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 shrink-0"
                      >
                        View {blk.en} Map &amp; Tasks
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-60 overflow-y-auto pr-1">
                      {matchingVps.map((vp) => {
                        const vpSlug = vp.en
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, '-')
                          .replace(/(^-|-$)/g, '');
                        const vpZoneId = `dgl-vp-${blkSlug}-${vpSlug}`;
                        return (
                          <button
                            key={vpZoneId}
                            type="button"
                            onClick={() =>
                              selectWorkerPanchayat(
                                vpZoneId,
                                `${vp.en} Village Panchayat (${vp.ta})`,
                                'map'
                              )
                            }
                            className={`text-left px-2.5 py-2 rounded-xl border text-xs transition ${
                              selectedZoneId === vpZoneId
                                ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-300'
                                : 'bg-slate-50 border-slate-200 hover:border-amber-300'
                            }`}
                          >
                            <div className="font-semibold text-slate-900 break-words">
                              {vp.en} <span className="text-slate-500 font-normal">({vp.ta})</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredReports.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              {statusFilter === 'All'
                ? 'No complaints or tasks found in this area.'
                : `No ${statusFilter} complaints in this area.`}
            </div>
          ) : (
            filteredReports.map((r) => (
              <div
                key={r.id}
                className={`bg-white rounded-2xl border shadow-sm overflow-hidden flex flex-col sm:flex-row ${
                  r.status === 'Resolved'
                    ? 'border-emerald-200'
                    : r.status === 'Pending'
                    ? 'border-red-200'
                    : 'border-amber-200'
                }`}
              >
                <img
                  src={assetUrl(r.status === 'Resolved' && r.afterPhotoUrl ? r.afterPhotoUrl : r.beforePhotoUrl)}
                  alt={r.category}
                  onClick={() => openInspect(r)}
                  className="w-full sm:w-48 h-44 sm:h-auto object-cover cursor-pointer"
                />
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {r.ticketCode}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          r.status === 'Resolved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : r.status === 'Pending'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {r.status}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-1">{r.category}</h3>
                    <p className="text-xs text-slate-600 flex items-center gap-1 mt-1">
                      <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      {r.address || r.areaName}
                    </p>
                    <p className="text-[11px] text-teal-800 font-medium mt-0.5">
                      {r.zoneName}
                      {r.panchayatUnion ? ` • ${r.panchayatUnion}` : ''}
                    </p>
                    {r.description && (
                      <p className="text-xs text-slate-500 mt-1">{r.description}</p>
                    )}
                    {r.status === 'Resolved' && r.resolvedDistanceMeters != null && (
                      <p className="text-[11px] text-emerald-700 font-semibold mt-1 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        GPS verified {r.resolvedDistanceMeters}m from spot
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      Get Directions
                    </a>
                    <a
                      href={`https://www.openstreetmap.org/directions?to=${r.lat},${r.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
                    >
                      OSM Map
                    </a>
                    <button
                      onClick={() => openInspect(r)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Inspect
                    </button>
                    {r.status !== 'Resolved' && (
                      <button
                        onClick={() => openResolve(r)}
                        className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        Upload After-Cleaning Proof
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      <TicketModal
        report={selectedReport}
        user={user}
        onClose={closeInspect}
        onOpenResolve={(r) => openResolve(r)}
      />

      <ResolveModal
        report={resolveTarget}
        onClose={closeResolve}
        onResolved={(_, msg) => {
          setToast(msg);
          loadTasks();
        }}
      />
    </div>
  );
}
