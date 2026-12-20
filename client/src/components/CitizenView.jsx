import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  CalendarClock,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  Filter,
  History,
  Map as MapIcon,
  MapPin,
  RefreshCw,
  ShieldAlert,
  ThumbsUp,
  Truck,
  X,
} from 'lucide-react';
import { apiFetch, assetUrl, cachedGetOnce, getGuestToken, readSessionCache, writeSessionCache } from '../api';
import {
  formatDateTime,
  registerNotificationWorker,
  requestMobileNotificationPermission,
  sendMobileNotification,
} from '../utils/notify';
import {
  buildPeriodOptions,
  filterReportsByPeriod,
  getBeforeMonthsReports,
  getBeforeMonthsUnfinished,
  getCurrentMonthNum,
  getCurrentYearKey,
} from '../utils/dateFilter';
import { getHashModal, getHashTab, popModalHash, pushModalHash } from '../utils/history';
import TamilNaduMap from './TamilNaduMap';
import ReportModal from './ReportModal';
import TicketModal from './TicketModal';
import PeriodFilterBar from './PeriodFilterBar';

const STATUS_BADGE = {
  Pending: 'bg-red-100 text-red-800 border-red-200',
  Assigned: 'bg-amber-100 text-amber-800 border-amber-200',
  Resolved: 'bg-emerald-100 text-emerald-800 border-emerald-200',
};

const NOTIF_STORAGE_KEY = 'tn_clean_citizen_notifications';
const STATUS_CACHE_KEY = 'tn_clean_citizen_status_cache';

function getInitialCitizenFilter() {
  return getHashTab('All');
}

export default function CitizenView({ user }) {
  // 'All' | 'Pending' | 'Assigned' | 'Resolved' | 'map'
  const [activeFilter, setActiveFilterState] = useState(getInitialCitizenFilter);
  const lastTicketRef = useRef(null);

  function setActiveFilter(nextTab) {
    setActiveFilterState(nextTab);
    const base = window.location.hash.startsWith('#/guest') ? '#/guest' : '#/app';
    const targetHash = `${base}?tab=${encodeURIComponent(nextTab)}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
  }

  function openReportModal() {
    setReportModalOpen(true);
    pushModalHash('report');
  }

  function closeReportModal() {
    setReportModalOpen(false);
    popModalHash('report');
  }

  function openTicketInspect(r) {
    lastTicketRef.current = r;
    setSelectedTicket(r);
    pushModalHash('inspect');
  }

  function closeTicketInspect() {
    setSelectedTicket(null);
    popModalHash('inspect');
  }

  useEffect(() => {
    function syncFromHash() {
      setActiveFilterState(getHashTab('All'));
      const m = getHashModal();
      if (m === 'report') {
        setReportModalOpen(true);
        setSelectedTicket(null);
      } else if (m === 'inspect' && lastTicketRef.current) {
        setSelectedTicket(lastTicketRef.current);
        setReportModalOpen(false);
      } else {
        setReportModalOpen(false);
        setSelectedTicket(null);
      }
    }
    window.addEventListener('popstate', syncFromHash);
    window.addEventListener('hashchange', syncFromHash);
    return () => {
      window.removeEventListener('popstate', syncFromHash);
      window.removeEventListener('hashchange', syncFromHash);
    };
  }, []);
  const citizenCacheKey = `tn_clean_citizen_cache_${user?.id || 'guest'}`;
  const initialCache = readSessionCache(citizenCacheKey);
  const [myReports, setMyReports] = useState(() => initialCache?.myReports || []);
  const [publicReports, setPublicReports] = useState(() => initialCache?.publicReports || []);
  const [districts, setDistricts] = useState(() => initialCache?.districts || []);
  const [selectedDistrict, setSelectedDistrict] = useState('All');
  const [selectedYear, setSelectedYear] = useState(getCurrentYearKey);
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthNum);
  const [zonesGeoJson, setZonesGeoJson] = useState(null);

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [loading, setLoading] = useState(() => !initialCache?.myReports);

  // Mobile & In-app Notifications
  const [notifPermission, setNotifPermission] = useState(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [notifications, setNotifications] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(NOTIF_STORAGE_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [liveBanner, setLiveBanner] = useState(null);
  const firstLoadRef = useRef(true);

  const pushNotification = useCallback((entry) => {
    const item = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      read: false,
      time: new Date().toISOString(),
      ...entry,
    };
    setNotifications((prev) => {
      const next = [item, ...prev].slice(0, 25);
      localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
    setLiveBanner(item);
    sendMobileNotification(item.title, item.body, item.ticketCode || 'tn-cleansmart');
  }, []);

  const detectStatusUpdates = useCallback(
    (latestReports) => {
      let prevMap = {};
      try {
        prevMap = JSON.parse(localStorage.getItem(STATUS_CACHE_KEY) || '{}');
      } catch {
        prevMap = {};
      }

      const hasPrev = Object.keys(prevMap).length > 0;
      const nextMap = {};

      for (const r of latestReports) {
        nextMap[r.ticketCode] = r.status;
        if (hasPrev && !firstLoadRef.current && prevMap[r.ticketCode] && prevMap[r.ticketCode] !== r.status) {
          if (r.status === 'Assigned') {
            pushNotification({
              ticketCode: r.ticketCode,
              status: 'Assigned',
              title: `Worker Assigned • ${r.ticketCode}`,
              body: `${r.assignedWorkerName || 'Sanitation Worker'} is assigned to clean ${r.areaName}.`,
            });
          } else if (r.status === 'Resolved') {
            pushNotification({
              ticketCode: r.ticketCode,
              status: 'Resolved',
              title: `Report Solved! • ${r.ticketCode}`,
              body: `${r.areaName} has been cleaned & verified with After-Cleaning photo proof.`,
            });
          }
        }
      }

      // Seed initial solved history notification once if user has resolved reports and zero notifications yet
      if (firstLoadRef.current && notifications.length === 0) {
        const solvedSample = latestReports.find((r) => r.status === 'Resolved');
        if (solvedSample) {
          const seedItem = {
            id: `seed-${solvedSample.ticketCode}`,
            ticketCode: solvedSample.ticketCode,
            status: 'Resolved',
            title: `Report Solved • ${solvedSample.ticketCode}`,
            body: `${solvedSample.areaName} cleaned by ${solvedSample.assignedWorkerName || 'Sanitation Worker'}. Check Solved History for photo proof.`,
            time: solvedSample.resolvedAt || solvedSample.createdAt,
            read: false,
          };
          const seeded = [seedItem];
          setNotifications(seeded);
          localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(seeded));
        }
      }

      firstLoadRef.current = false;
      localStorage.setItem(STATUS_CACHE_KEY, JSON.stringify(nextMap));
    },
    [notifications.length, pushNotification]
  );

  const loadData = useCallback(
    async ({ silent = false, force = false } = {}) => {
      if (force || (!silent && myReports.length === 0)) setLoading(true);
      try {
        const guestToken = getGuestToken();
        const distQuery =
          selectedDistrict !== 'All' ? `&district=${encodeURIComponent(selectedDistrict)}` : '';
        const [mineRes, distRes] = await Promise.all([
          apiFetch(`/api/reports?scope=mine&guestToken=${encodeURIComponent(guestToken)}`),
          cachedGetOnce('/api/geo/districts'),
        ]);
        const mine = mineRes.reports || [];
        const dists = distRes.districts || [];
        setMyReports(mine);
        setDistricts(dists);
        detectStatusUpdates(mine);
        if (!silent && !force) setLoading(false);

        const prevCache = readSessionCache(citizenCacheKey, {});
        writeSessionCache(citizenCacheKey, {
          myReports: mine,
          districts: dists,
          publicReports: prevCache.publicReports || [],
        });

        if (activeFilter === 'map' || !silent || force) {
          const pubPromise = apiFetch(`/api/reports?scope=public${distQuery}`)
            .then((pubRes) => {
              const pubs = pubRes.reports || [];
              setPublicReports(pubs);
              writeSessionCache(citizenCacheKey, {
                myReports: mine,
                districts: dists,
                publicReports: pubs,
              });
            })
            .catch(() => {});
          if (force) await pubPromise;
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [selectedDistrict, activeFilter, citizenCacheKey, detectStatusUpdates, myReports.length]
  );

  useEffect(() => {
    registerNotificationWorker();
    loadData();
  }, [user?.id, selectedDistrict]);

  // Poll every 10 seconds so mobile/browser notifications fire automatically when an Officer assigns or Worker resolves
  useEffect(() => {
    const timer = setInterval(() => {
      loadData({ silent: true });
    }, 10000);
    return () => clearInterval(timer);
  }, [loadData]);

  async function handleEnableNotifications() {
    const perm = await requestMobileNotificationPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      await sendMobileNotification(
        'TN CleanSmart Alerts Enabled',
        'You will receive instant mobile notifications when your garbage reports are assigned or solved.',
        'tn-perm-ok'
      );
      setLiveBanner({
        title: 'Mobile Notifications Enabled',
        body: 'You will get instant alerts whenever an officer assigns a worker or your report is solved.',
        status: 'Resolved',
      });
    }
  }

  function markAllRead() {
    setNotifications((prev) => {
      const next = prev.map((n) => ({ ...n, read: true }));
      localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  const periodOptions = useMemo(() => buildPeriodOptions(myReports), [myReports]);

  const periodReports = useMemo(
    () =>
      filterReportsByPeriod(myReports, {
        year: selectedYear,
        month: selectedMonth,
      }),
    [myReports, selectedYear, selectedMonth]
  );

  const beforeMonthsAll = useMemo(() => getBeforeMonthsReports(myReports), [myReports]);
  const beforeMonthsUnfinished = useMemo(() => getBeforeMonthsUnfinished(myReports), [myReports]);

  const counts = useMemo(() => {
    return {
      All: periodReports.length,
      Pending: periodReports.filter((r) => r.status === 'Pending').length,
      Assigned: periodReports.filter((r) => r.status === 'Assigned').length,
      Resolved: periodReports.filter((r) => r.status === 'Resolved').length,
    };
  }, [periodReports]);

  const filteredReports = useMemo(() => {
    if (activeFilter === 'All' || activeFilter === 'map') return periodReports;
    return periodReports.filter((r) => r.status === activeFilter);
  }, [periodReports, activeFilter]);

  const mapPublicReports = useMemo(
    () =>
      filterReportsByPeriod(publicReports, {
        year: selectedYear,
        month: selectedMonth,
      }),
    [publicReports, selectedYear, selectedMonth]
  );

  function handleYearChange(y) {
    setSelectedYear(y);
    if (y === 'All' && !selectedMonth.startsWith('__')) {
      setSelectedMonth('All');
    } else if (selectedMonth.startsWith('__')) {
      setSelectedMonth(getCurrentMonthNum());
    }
  }

  function handleMonthChange(m) {
    setSelectedMonth(m);
    if (m.startsWith('__')) {
      setSelectedYear('All');
    } else if (selectedYear === 'All' && m !== 'All') {
      setSelectedYear(getCurrentYearKey());
    }
  }

  const mapCenter = useMemo(() => {
    if (selectedDistrict !== 'All') {
      const d = districts.find((x) => x.name === selectedDistrict);
      if (d) return { lat: d.center.lat, lng: d.center.lng, zoom: d.zoom || 12 };
    }
    return { lat: 11.1271, lng: 78.6569, zoom: 7 };
  }, [selectedDistrict, districts]);

  return (
    <div className="max-w-6xl mx-auto px-4 py-5 space-y-5">
      {/* Citizen Hero CTA */}
      <div className="rounded-2xl bg-gradient-to-r from-[#4b3425] via-[#5c402e] to-[#3a271b] text-white p-4 sm:p-6 shadow-md border border-[#3a271b] space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#e8d5c0]">
              Tamil Nadu Citizen Sanitation Portal
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold mt-1">
              Spot Garbage? Snap &amp; Auto-Route in 10 Seconds
            </h1>
            <p className="text-xs sm:text-sm text-[#efe4d6] mt-1 max-w-xl">
              Track Pending, Assigned, and Solved report history with exact timestamps &amp; get instant
              mobile alerts when your area is cleaned.
            </p>
          </div>

          {/* Right-side Top Corner: Notification Bell + Refresh */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative">
              <button
                onClick={() => {
                  setNotifDrawerOpen((o) => !o);
                  markAllRead();
                }}
                className="relative p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/20 transition"
                title="Status Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 px-1.5 py-0.5 min-w-[18px] text-[10px] font-bold rounded-full bg-red-600 text-white text-center leading-none">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifDrawerOpen && (
                <div className="fixed inset-x-3 top-20 z-50 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-slate-900">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      Mobile &amp; Status Alerts
                    </span>
                    <button
                      onClick={() => setNotifDrawerOpen(false)}
                      className="text-xs text-slate-500 hover:text-slate-800"
                    >
                      Close
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="p-5 text-center text-xs text-slate-500">
                        No alerts yet. You will get notified automatically when a report is assigned or solved.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className="p-3.5 text-xs space-y-1 hover:bg-slate-50">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">{n.title}</span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                STATUS_BADGE[n.status] || 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {n.status || 'Update'}
                            </span>
                          </div>
                          <p className="text-slate-600 leading-relaxed">{n.body}</p>
                          <p className="text-[10px] text-slate-400">{formatDateTime(n.time)}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => loadData({ force: true })}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-70 text-white border border-white/20 text-xs font-semibold transition cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-white/15">
          {notifPermission !== 'granted' ? (
            <button
              onClick={handleEnableNotifications}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-black/25 hover:bg-black/35 text-white border border-white/20 font-semibold text-xs sm:text-sm transition"
            >
              <BellRing className="w-4 h-4 text-[#f3dfc4]" />
              Enable Mobile Alerts
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 border border-white/20 text-[#f3dfc4] text-xs font-semibold">
              <BellRing className="w-4 h-4 text-[#f3dfc4]" />
              Mobile Alerts On
            </span>
          )}

          <button
            onClick={openReportModal}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-[#faf7f2] text-[#4b3425] font-extrabold text-sm shadow-lg transition active:scale-[0.98]"
          >
            <Camera className="w-4 h-4 text-[#194532]" />
            Report Garbage
          </button>
        </div>
      </div>

      {/* Live Status Change Alert Banner */}
      {liveBanner && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-300 px-4 py-3 shadow-sm flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <BellRing className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div className="text-xs">
              <div className="font-bold text-emerald-950">{liveBanner.title}</div>
              <div className="text-emerald-800 mt-0.5">{liveBanner.body}</div>
            </div>
          </div>
          <button
            onClick={() => setLiveBanner(null)}
            className="p-1 rounded-lg hover:bg-emerald-100 text-emerald-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Uniform Filter Bar */}
      <div className="bg-white rounded-2xl border border-[#e6dfd3] p-3 shadow-sm flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <button
            onClick={() => setActiveFilter('All')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
              activeFilter === 'All'
                ? 'bg-[#4b3425] text-white border-[#4b3425] shadow-sm'
                : 'bg-[#faf7f2] text-[#3f3a33] border-[#e6dfd3] hover:bg-[#f1ece2]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            All ({counts.All})
          </button>

          <button
            onClick={() => setActiveFilter('Pending')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
              activeFilter === 'Pending'
                ? 'bg-red-600 text-white border-red-600 shadow-sm'
                : 'bg-red-50 text-red-800 border-red-200 hover:bg-red-100'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Pending ({counts.Pending})
          </button>

          <button
            onClick={() => setActiveFilter('Assigned')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
              activeFilter === 'Assigned'
                ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            Assigned ({counts.Assigned})
          </button>

          <button
            onClick={() => setActiveFilter('Resolved')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
              activeFilter === 'Resolved'
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Solved History ({counts.Resolved})
          </button>

          <button
            onClick={() => setActiveFilter('map')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
              activeFilter === 'map'
                ? 'bg-[#194532] text-white border-[#194532] shadow-sm'
                : 'bg-[#faf7f2] text-[#3f3a33] border-[#e6dfd3] hover:bg-[#f1ece2]'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            Tamil Nadu Map ({mapPublicReports.length})
          </button>
        </div>

        {activeFilter === 'map' && (
          <div className="flex items-center gap-1.5 bg-[#faf7f2] border border-[#e6dfd3] rounded-xl px-3 py-2 w-full sm:w-auto ml-auto">
            <Filter className="w-3.5 h-3.5 text-[#666057] shrink-0" />
            <select
              value={selectedDistrict}
              onChange={(e) => setSelectedDistrict(e.target.value)}
              className="bg-transparent text-xs font-semibold text-[#1a1917] focus:outline-none w-full sm:w-auto"
            >
              <option value="All">All Tamil Nadu</option>
              {districts.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <PeriodFilterBar
        years={periodOptions.years}
        selectedYear={selectedYear}
        selectedMonth={selectedMonth}
        onChangeYear={handleYearChange}
        onChangeMonth={handleMonthChange}
        beforeUnfinishedCount={beforeMonthsUnfinished.length}
        beforeAllCount={beforeMonthsAll.length}
        summary={{
          total: counts.All,
          pending: counts.Pending,
          assigned: counts.Assigned,
          resolved: counts.Resolved,
        }}
      />

      {/* Solved History Info Banner */}
      {activeFilter === 'Resolved' && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-900">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              <strong>Solved Reports History:</strong> Showing cleaned reports for the selected Year &amp; Month with Before &amp; After photo proof.
            </span>
          </div>
          <span className="font-bold shrink-0">{counts.Resolved} Solved</span>
        </div>
      )}

      {/* Filtered Reports Grid or Tamil Nadu Live Map */}
      {activeFilter === 'map' ? (
        <TamilNaduMap
          reports={mapPublicReports}
          zonesGeoJson={null}
          showZones={false}
          center={mapCenter}
          selectedDistrict={selectedDistrict}
          onSelectReport={(r) => openTicketInspect(r)}
        />
      ) : filteredReports.length === 0 && loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((n) => (
            <div key={n} className="bg-white rounded-2xl border border-[#e6dfd3] p-4 animate-pulse space-y-3">
              <div className="h-36 rounded-xl bg-[#f4efe6]" />
              <div className="h-4 w-2/3 rounded bg-[#f4efe6]" />
              <div className="h-3 w-1/2 rounded bg-[#f4efe6]" />
            </div>
          ))}
        </div>
      ) : filteredReports.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
          <p className="text-sm text-slate-600">
            No {activeFilter === 'All' ? '' : activeFilter.toLowerCase()} reports found right now.
          </p>
          <button
            onClick={openReportModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white text-xs font-bold"
          >
            <Camera className="w-4 h-4" /> Submit a Garbage Report
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          {filteredReports.map((r) => (
            <div
              key={r.id}
              onClick={() => openTicketInspect(r)}
              className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden cursor-pointer hover:shadow-md transition flex flex-col h-full"
            >
              {/* Uniform 2-Column Photo Header */}
              <div className="grid grid-cols-2 gap-0.5 bg-slate-100 shrink-0">
                <div className="relative h-40">
                  <img
                    src={assetUrl(r.beforePhotoUrl)}
                    alt="Before"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/70 text-white text-[10px] font-semibold">
                    Before
                  </span>
                </div>
                {r.afterPhotoUrl ? (
                  <div className="relative h-40">
                    <img
                      src={assetUrl(r.afterPhotoUrl)}
                      alt="After"
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-emerald-700/95 text-white text-[10px] font-semibold">
                      Solved / After
                    </span>
                  </div>
                ) : (
                  <div className="h-40 flex flex-col items-center justify-center bg-slate-50 text-slate-400 text-xs px-3 text-center">
                    <Clock className="w-5 h-5 mb-1.5" />
                    <span className="font-medium text-slate-500">
                      {r.status === 'Assigned'
                        ? 'Worker Assigned — Cleaning In Progress'
                        : 'Pending Officer Assignment'}
                    </span>
                  </div>
                )}
              </div>

              {/* Uniform Card Body */}
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {r.ticketCode}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${STATUS_BADGE[r.status]}`}
                    >
                      {r.status === 'Resolved' ? 'Solved ✅' : r.status}
                    </span>
                  </div>

                  <div className="text-sm font-bold text-slate-900">{r.category}</div>

                  <div className="text-xs text-slate-600 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span className="truncate">{r.areaName} • {r.district}</span>
                  </div>

                  {/* Exact Date & Time Timeline */}
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-[11px] space-y-1">
                    <div className="flex items-center justify-between text-slate-700">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <CalendarClock className="w-3.5 h-3.5 text-slate-500" />
                        Reported:
                      </span>
                      <span className="font-medium">{formatDateTime(r.createdAt)}</span>
                    </div>

                    {r.assignedAt && (
                      <div className="flex items-center justify-between text-amber-800">
                        <span className="font-semibold">Assigned:</span>
                        <span>{formatDateTime(r.assignedAt)}</span>
                      </div>
                    )}

                    {r.resolvedAt && (
                      <div className="flex items-center justify-between text-emerald-800 font-semibold">
                        <span>Report Solved:</span>
                        <span>{formatDateTime(r.resolvedAt)}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Uniform Card Footer */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="text-[11px] text-slate-500 flex items-center justify-between gap-2">
                    <span className="truncate">Routed to: {r.zoneName}</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-teal-700 shrink-0">
                      <ThumbsUp className="w-3 h-3" /> {r.upvotes}
                    </span>
                  </div>

                  {r.status === 'Resolved' && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        Report Solved by {r.assignedWorkerName || 'Sanitation Worker'}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ReportModal
        isOpen={reportModalOpen}
        user={user}
        onClose={closeReportModal}
        onSubmitted={(res) => {
          if (res?.report) {
            pushNotification({
              ticketCode: res.report.ticketCode,
              status: res.report.status,
              title: res.duplicate
                ? `Merged with Existing Ticket • ${res.report.ticketCode}`
                : `Report Submitted • ${res.report.ticketCode}`,
              body: res.duplicate
                ? `Duplicate merged (+1 upvote) for ${res.report.areaName}.`
                : `Auto-routed to ${res.report.zoneName} at ${formatDateTime(res.report.createdAt)}.`,
            });
          }
          loadData();
        }}
      />

      <TicketModal
        report={selectedTicket}
        user={user}
        onClose={closeTicketInspect}
        onUpdated={(updated) => {
          lastTicketRef.current = updated;
          setSelectedTicket(updated);
          loadData();
        }}
      />
    </div>
  );
}
