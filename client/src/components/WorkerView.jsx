import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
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
  return getHashTab('list') === 'map' ? 'map' : 'list';
}

export default function WorkerView({ user }) {
  const [reports, setReports] = useState([]);
  const [zonesGeoJson, setZonesGeoJson] = useState(null);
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
      const [repRes, zoneRes] = await Promise.all([
        apiFetch('/api/reports'),
        apiFetch(`/api/geo/zones?district=${encodeURIComponent(user.district || 'Dindigul')}`),
      ]);
      setReports(repRes.reports || []);
      setZonesGeoJson(zoneRes);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTasks();
  }, [user.id]);

  const mapCenter = useMemo(() => {
    if (reports.length > 0) {
      return { lat: reports[0].lat, lng: reports[0].lng, zoom: 13 };
    }
    return { lat: 10.3624, lng: 77.9695, zoom: 12 };
  }, [reports]);

  const activeTasks = reports.filter((r) => r.status !== 'Resolved');
  const completedTasks = reports.filter((r) => r.status === 'Resolved');

  return (
    <div className="max-w-5xl mx-auto px-4 py-5 space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900">
            Field Sanitation Worker
          </span>
          <h1 className="text-xl font-extrabold text-slate-900 mt-1">{user.name}</h1>
          <p className="text-xs text-slate-500">
            Assigned Zone: {user.zoneName} ({activeTasks.length} active • {completedTasks.length} completed)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-slate-100">
            <button
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                viewMode === 'list' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'
              }`}
            >
              <List className="w-3.5 h-3.5" /> Tasks ({reports.length})
            </button>
            <button
              onClick={() => setViewMode('map')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                viewMode === 'map' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" /> Map
            </button>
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

      {toast && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between">
          <span>{toast}</span>
          <button onClick={() => setToast('')} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {viewMode === 'map' ? (
        <TamilNaduMap
          reports={reports}
          zonesGeoJson={zonesGeoJson}
          center={mapCenter}
          onSelectReport={(r) => openInspect(r)}
        />
      ) : (
        <div className="space-y-4">
          {activeTasks.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              All assigned tasks in your queue are resolved!
            </div>
          ) : (
            activeTasks.map((r) => (
              <div
                key={r.id}
                className="bg-white rounded-2xl border border-amber-200 shadow-sm overflow-hidden flex flex-col sm:flex-row"
              >
                <img
                  src={assetUrl(r.beforePhotoUrl)}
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
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                        {r.status}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-1">{r.category}</h3>
                    <p className="text-xs text-slate-600 flex items-center gap-1 mt-1">
                      <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      {r.address || r.areaName}
                    </p>
                    {r.description && (
                      <p className="text-xs text-slate-500 mt-1">{r.description}</p>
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
                      onClick={() => openResolve(r)}
                      className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Upload After-Cleaning Proof
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}

          {completedTasks.length > 0 && (
            <div className="space-y-2 pt-2">
              <h2 className="text-sm font-bold text-slate-700 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Completed Tasks ({completedTasks.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {completedTasks.map((r) => (
                  <div
                    key={r.id}
                    onClick={() => openInspect(r)}
                    className="bg-white rounded-xl border border-emerald-200 p-3 flex items-center gap-3 cursor-pointer hover:bg-emerald-50/40"
                  >
                    <img
                      src={assetUrl(r.afterPhotoUrl || r.beforePhotoUrl)}
                      alt="Cleaned"
                      className="w-16 h-16 rounded-lg object-cover border border-emerald-200"
                    />
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-bold text-emerald-800">
                        {r.ticketCode} • Resolved
                      </div>
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {r.areaName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        GPS verified {r.resolvedDistanceMeters ?? 0}m from spot
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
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
