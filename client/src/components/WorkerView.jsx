import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  Building2,
  Camera,
  CheckCircle2,
  Eye,
  List,
  Map as MapIcon,
  MapPin,
  Navigation,
  RefreshCw,
  X,
} from 'lucide-react';
import { apiFetch, assetUrl, cachedGetOnce } from '../api';
import { formatDateTime, registerNotificationWorker, sendMobileNotification } from '../utils/notify';
import {
  buildPeriodOptions,
  filterReportsByPeriod,
  getBeforeMonthsReports,
  getBeforeMonthsUnfinished,
  getCurrentMonthKey,
  getCurrentYearKey,
} from '../utils/dateFilter';
import { getHashModal, getHashTab, popModalHash, pushModalHash } from '../utils/history';
import TamilNaduMap from './TamilNaduMap';
import TicketModal from './TicketModal';
import ResolveModal from './ResolveModal';
import SearchableZoneSelect from './SearchableZoneSelect';
import PeriodFilterBar from './PeriodFilterBar';

function getInitialWorkerMode() {
  return getHashTab('map') === 'list' ? 'list' : 'map';
}

export default function WorkerView({ user }) {
  const isDindigulWorker = String(user.district || '').toLowerCase() === 'dindigul';
  const [selectedZoneId, setSelectedZoneId] = useState('__assigned__');
  const [dindigulBlocks, setDindigulBlocks] = useState([]);
  const [dindigulTownPanchayats, setDindigulTownPanchayats] = useState([]);

  const [reports, setReports] = useState([]);
  const [zonesGeoJson, setZonesGeoJson] = useState(null);
  const [showZones, setShowZones] = useState(true);
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedYear, setSelectedYear] = useState(getCurrentYearKey);
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthKey);
  const [selectedDate, setSelectedDate] = useState('');
  const [backlogMode, setBacklogMode] = useState('unfinished'); // 'unfinished' | 'all'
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
  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [liveNotifBanner, setLiveNotifBanner] = useState(null);
  const knownNotifIdsRef = useRef(new Set());
  const firstNotifPollRef = useRef(true);

  async function loadNotifications({ silent = false } = {}) {
    try {
      const res = await apiFetch('/api/reports/notifications');
      const list = res.notifications || [];
      setNotifications(list);

      if (firstNotifPollRef.current) {
        list.forEach((n) => knownNotifIdsRef.current.add(n.id));
        const latestUnread = list.find((n) => !n.isRead);
        if (latestUnread && !silent) {
          setLiveNotifBanner(latestUnread);
        }
        firstNotifPollRef.current = false;
      } else {
        let hasNew = false;
        for (const n of list) {
          if (!knownNotifIdsRef.current.has(n.id)) {
            knownNotifIdsRef.current.add(n.id);
            setLiveNotifBanner(n);
            sendMobileNotification(n.title, n.message, n.ticketCode || 'tn-worker');
            hasNew = true;
          }
        }
        if (hasNew) {
          loadTasks();
        }
      }
    } catch {}
  }

  async function markNotificationsRead() {
    try {
      await apiFetch('/api/reports/notifications/read-all', { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: 1 })));
    } catch {}
  }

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
        cachedGetOnce(zoneQuery),
        isDindigulWorker
          ? cachedGetOnce('/api/geo/dindigul-panchayats').catch(() => ({ blocks: [] }))
          : Promise.resolve({ blocks: [] }),
      ]);
      setReports(repRes.reports || []);
      setZonesGeoJson(zoneRes);
      setDindigulBlocks(dglPanRes.blocks || []);
      setDindigulTownPanchayats(dglPanRes.townPanchayats || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setSelectedZoneId('__assigned__');
    registerNotificationWorker();
    knownNotifIdsRef.current = new Set();
    firstNotifPollRef.current = true;
    loadNotifications();
  }, [user.id]);

  useEffect(() => {
    const timer = setInterval(() => loadNotifications({ silent: true }), 10000);
    return () => clearInterval(timer);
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
    const tp = dindigulTownPanchayats.find((t) => t.zoneId === selectedZoneId);
    if (tp) return tp.name;
    const blk = dindigulBlocks.find((b) => b.blockId === selectedZoneId);
    if (blk) return `${blk.en} Panchayat Union (${blk.ta})`;
    const vp = dindigulVillageOptions.find((v) => v.zoneId === selectedZoneId);
    if (vp) return vp.name;
    return zonesGeoJson?.features?.[0]?.properties?.name || user.zoneName;
  }, [isDindigulWorker, selectedZoneId, dindigulTownPanchayats, dindigulBlocks, dindigulVillageOptions, zonesGeoJson, user.zoneName]);

  const workerSelectorGroups = useMemo(() => {
    return [
      {
        label: 'Assigned Zone',
        options: [
          {
            zoneId: '__assigned__',
            name: `My Assigned Tasks (${user.zoneName})`,
            subLabel: 'Default assigned tasks in your zone',
          },
        ],
      },
      {
        label: 'Dindigul Corporation',
        options: [
          {
            zoneId: 'dgl-corp-central',
            name: 'Dindigul Corporation Central Zone',
            subLabel: 'Corporation Zone',
          },
          {
            zoneId: 'dgl-corp-north',
            name: 'Dindigul Corporation North Zone',
            subLabel: 'Corporation Zone',
          },
        ],
      },
      ...(dindigulTownPanchayats.length > 0
        ? [
            {
              label: `Dindigul ${dindigulTownPanchayats.length} Town Panchayats (9 Taluks • பேரூராட்சிகள்)`,
              options: dindigulTownPanchayats.map((tp) => ({
                zoneId: tp.zoneId,
                name: tp.name,
                subLabel: `${tp.wards || 15} Wards • ${tp.taluk} Taluk (${tp.talukTa || ''})`,
                searchText: `${tp.en} ${tp.shortEn || ''} ${tp.ta} ${tp.taluk} ${tp.talukTa || ''} ${tp.wards || 15} wards town panchayat`,
              })),
            },
          ]
        : []),
      ...(dindigulBlocks.length > 0
        ? [
            {
              label: `Dindigul ${dindigulBlocks.length} Panchayat Unions (Blocks)`,
              options: dindigulBlocks.map((b) => ({
                zoneId: b.blockId,
                name: `${b.en} Panchayat Union (${b.ta})`,
                subLabel: `${b.panchayats.length} Village Panchayats`,
                searchText: `${b.en} ${b.ta}`,
              })),
            },
          ]
        : []),
      ...(dindigulVillageOptions.length > 0
        ? [
            {
              label: `All ${dindigulVillageOptions.length} Village Panchayats`,
              options: dindigulVillageOptions.map((vp) => ({
                zoneId: vp.zoneId,
                name: vp.name,
                subLabel: vp.blockName,
                searchText: `${vp.name} ${vp.blockName}`,
              })),
            },
          ]
        : []),
    ];
  }, [user.zoneName, dindigulTownPanchayats, dindigulBlocks, dindigulVillageOptions]);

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

  const periodOptions = useMemo(() => buildPeriodOptions(reports), [reports]);

  const periodReports = useMemo(
    () =>
      filterReportsByPeriod(reports, {
        year: selectedYear,
        month: selectedMonth,
        date: selectedDate,
      }),
    [reports, selectedYear, selectedMonth, selectedDate]
  );

  const beforeMonthsAll = useMemo(() => getBeforeMonthsReports(reports), [reports]);
  const beforeMonthsUnfinished = useMemo(() => getBeforeMonthsUnfinished(reports), [reports]);

  const pendingCount = periodReports.filter((r) => r.status === 'Pending').length;
  const assignedCount = periodReports.filter((r) => r.status === 'Assigned').length;
  const resolvedCount = periodReports.filter((r) => r.status === 'Resolved').length;
  const activeTasks = periodReports.filter((r) => r.status !== 'Resolved');
  const completedTasks = periodReports.filter((r) => r.status === 'Resolved');

  const filteredReports = useMemo(() => {
    if (statusFilter === 'Backlog') {
      return backlogMode === 'all' ? beforeMonthsAll : beforeMonthsUnfinished;
    }
    if (statusFilter === 'All') return periodReports;
    return periodReports.filter((r) => r.status === statusFilter);
  }, [periodReports, beforeMonthsAll, beforeMonthsUnfinished, statusFilter, backlogMode]);

  function handleYearChange(y) {
    setSelectedYear(y);
    setSelectedDate('');
    if (y === 'All') {
      setSelectedMonth('All');
    } else if (selectedMonth !== 'All' && !selectedMonth.startsWith(`${y}-`)) {
      setSelectedMonth('All');
    }
    if (statusFilter === 'Backlog') setStatusFilter('All');
  }

  function handleMonthChange(m) {
    setSelectedMonth(m);
    setSelectedDate('');
    if (m !== 'All') setSelectedYear(m.slice(0, 4));
    if (statusFilter === 'Backlog') setStatusFilter('All');
  }

  function handleDateChange(d) {
    setSelectedDate(d);
    if (d) {
      setSelectedYear(d.slice(0, 4));
      setSelectedMonth(d.slice(0, 7));
    }
    if (statusFilter === 'Backlog') setStatusFilter('All');
  }

  function resetCurrentMonth() {
    setSelectedYear(getCurrentYearKey());
    setSelectedMonth(getCurrentMonthKey());
    setSelectedDate('');
    if (statusFilter === 'Backlog') setStatusFilter('All');
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-5 space-y-4">
      <div className="bg-white rounded-2xl border border-[#e6dfd3] p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#f6ece3] text-[#6b442a] border border-[#ead6c3]">
            Field Sanitation Worker
          </span>
          <h1 className="font-display text-xl font-extrabold text-[#1a1917] mt-1">{user.name}</h1>
          <p className="text-xs text-[#666057]">
            Area: {activeWorkerZoneLabel} ({activeTasks.length} active • {completedTasks.length} completed)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isDindigulWorker && (
            <SearchableZoneSelect
              value={selectedZoneId}
              onChange={(val, lbl) => selectWorkerPanchayat(val, lbl)}
              groups={workerSelectorGroups}
              fallbackLabel={activeWorkerZoneLabel}
              placeholder="Search Panchayat / Town / Block (EN or தமிழ்)..."
              variant="amber-pill"
            />
          )}

          <div className="inline-flex p-1 rounded-xl bg-[#f1ece2] border border-[#e6dfd3]">
            <button
              onClick={() => setViewMode('map')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                viewMode === 'map' ? 'bg-white shadow-sm text-[#1a1917]' : 'text-[#666057]'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" /> Map
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                viewMode === 'list' ? 'bg-white shadow-sm text-[#1a1917]' : 'text-[#666057]'
              }`}
            >
              <List className="w-3.5 h-3.5" /> Tasks ({filteredReports.length})
            </button>
          </div>
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((o) => !o);
                if (!notifOpen) markNotificationsRead();
              }}
              className="relative p-2 rounded-xl bg-[#faf7f2] hover:bg-[#f1ece2] border border-[#e6dfd3] text-[#4b3425]"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {notifications.filter((n) => !n.isRead).length > 0 && (
                <span className="absolute -top-1 -right-1 px-1.5 py-0.5 min-w-[18px] text-[10px] font-bold rounded-full bg-red-600 text-white text-center leading-none">
                  {notifications.filter((n) => !n.isRead).length}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="fixed inset-x-3 top-20 z-50 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">
                    Panchayat &amp; Assigned Task Alerts
                  </span>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="text-xs text-slate-500 hover:text-slate-800"
                  >
                    Close
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {notifications.length === 0 ? (
                    <div className="p-5 text-center text-xs text-slate-500">
                      No new notifications yet.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <div key={n.id} className="p-3.5 text-xs space-y-1 hover:bg-slate-50">
                        <div className="font-bold text-slate-900">{n.title}</div>
                        <p className="text-slate-600 leading-relaxed">{n.message}</p>
                        <p className="text-[10px] text-slate-400">{formatDateTime(n.createdAt)}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            onClick={loadTasks}
            className="p-2 rounded-xl bg-[#4b3425] hover:bg-[#3a271b] text-white"
            title="Refresh tasks"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {liveNotifBanner && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs flex items-start justify-between gap-3 shadow-sm">
          <div className="flex items-start gap-2.5">
            <BellRing className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">{liveNotifBanner.title}</div>
              <div className="text-amber-800 mt-0.5">{liveNotifBanner.message}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLiveNotifBanner(null)}
            className="p-1 rounded-lg hover:bg-amber-100 text-amber-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <PeriodFilterBar
        years={periodOptions.years}
        months={periodOptions.months}
        selectedYear={selectedYear}
        selectedMonth={selectedMonth}
        selectedDate={selectedDate}
        onChangeYear={handleYearChange}
        onChangeMonth={handleMonthChange}
        onChangeDate={handleDateChange}
        onResetCurrentMonth={resetCurrentMonth}
        summary={{
          total: periodReports.length,
          pending: pendingCount,
          assigned: assignedCount,
          resolved: resolvedCount,
        }}
      />

      {/* Status Filter & Summary Cards (Total Complaints / Pending / Assigned / Resolved / Before Months) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          {
            key: 'All',
            label: 'Total Complaints',
            count: periodReports.length,
            activeClass: 'border-[#4b3425] bg-[#4b3425] text-white shadow-sm',
            idleClass: 'border-[#e6dfd3] bg-white text-[#1a1917] hover:border-[#c9bda8]',
            subClass: statusFilter === 'All' ? 'text-[#efe4d6]' : 'text-[#666057]',
          },
          {
            key: 'Pending',
            label: 'Pending List',
            count: pendingCount,
            activeClass: 'border-red-600 bg-red-600 text-white shadow-sm',
            idleClass: 'border-red-200 bg-white text-red-700 hover:bg-red-50/40',
            subClass: statusFilter === 'Pending' ? 'text-red-100' : 'text-red-600',
          },
          {
            key: 'Assigned',
            label: 'Assigned List',
            count: assignedCount,
            activeClass: 'border-amber-500 bg-amber-500 text-white shadow-sm',
            idleClass: 'border-amber-200 bg-white text-amber-700 hover:bg-amber-50/40',
            subClass: statusFilter === 'Assigned' ? 'text-amber-100' : 'text-amber-600',
          },
          {
            key: 'Resolved',
            label: 'Resolved List',
            count: resolvedCount,
            activeClass: 'border-emerald-600 bg-emerald-600 text-white shadow-sm',
            idleClass: 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50/40',
            subClass: statusFilter === 'Resolved' ? 'text-emerald-100' : 'text-emerald-600',
          },
          {
            key: 'Backlog',
            label: 'Before Months Unfinished',
            count: beforeMonthsUnfinished.length,
            activeClass: 'border-[#c85a32] bg-[#c85a32] text-white shadow-sm',
            idleClass: 'border-[#f0d8cc] bg-[#fbf1ec] text-[#9c4221] hover:bg-[#f6e4da]',
            subClass: statusFilter === 'Backlog' ? 'text-orange-100' : 'text-[#9c4221]',
          },
        ].map((card) => (
          <button
            key={card.key}
            type="button"
            onClick={() => setStatusFilter(card.key)}
            className={`text-left rounded-2xl border p-3.5 shadow-sm transition ${
              card.key === 'Backlog' ? 'col-span-2 sm:col-span-1' : ''
            } ${statusFilter === card.key ? card.activeClass : card.idleClass}`}
          >
            <div className={`text-xs font-semibold ${card.subClass}`}>{card.label}</div>
            <div className="text-2xl font-extrabold mt-0.5">{card.count}</div>
          </button>
        ))}
      </div>

      {statusFilter === 'Backlog' && (
        <div className="bg-white rounded-2xl border border-[#f0d8cc] p-3.5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
          <div>
            <div className="font-bold text-[#9c4221]">
              Before Months Carry-Over &amp; Work Verification
            </div>
            <div className="text-[#666057] mt-0.5">
              Check reports from earlier months left unfinished at month-end or verify past completed work.
            </div>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-[#f4efe6] border border-[#e6dfd3] shrink-0">
            <button
              type="button"
              onClick={() => setBacklogMode('unfinished')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${
                backlogMode === 'unfinished'
                  ? 'bg-[#c85a32] text-white shadow-sm'
                  : 'text-[#4b3425]'
              }`}
            >
              Unfinished ({beforeMonthsUnfinished.length})
            </button>
            <button
              type="button"
              onClick={() => setBacklogMode('all')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${
                backlogMode === 'all'
                  ? 'bg-[#4b3425] text-white shadow-sm'
                  : 'text-[#4b3425]'
              }`}
            >
              All Previous Work ({beforeMonthsAll.length})
            </button>
          </div>
        </div>
      )}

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
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-2xl border border-[#e6dfd3] px-3.5 py-2.5 shadow-sm text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-[#1a1917]">
                Showing Map &amp; Reports Only For:{' '}
                <span className="text-[#9c4221]">{activeWorkerZoneLabel}</span>
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#faf7f2] border border-[#e6dfd3] text-[#4b3425] font-semibold">
                {filteredReports.length} {statusFilter === 'All' ? 'report(s)' : `${statusFilter} report(s)`}
              </span>
            </div>
          </div>
          <TamilNaduMap
            reports={filteredReports}
            zonesGeoJson={zonesGeoJson}
            showZones={false}
            center={mapCenter}
            lockedBounds={lockedZoneBounds}
            lockedMinZoom={11}
            onSelectReport={(r) => openInspect(r)}
          />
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
                  loading="lazy"
                  decoding="async"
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
