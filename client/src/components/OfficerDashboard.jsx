import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  BellRing,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Filter,
  Flame,
  KeyRound,
  Layers,
  MapPin,
  Navigation,
  Pencil,
  RefreshCw,
  ShieldAlert,
  Target,
  Trash2,
  TrendingUp,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { apiFetch, assetUrl } from '../api';
import { formatDateTime, registerNotificationWorker, sendMobileNotification } from '../utils/notify';
import { getHashModal, getHashTab, popModalHash, pushModalHash } from '../utils/history';
import TamilNaduMap from './TamilNaduMap';
import TicketModal from './TicketModal';
import ResolveModal from './ResolveModal';
import SearchableZoneSelect from './SearchableZoneSelect';

const STATUS_BADGE = {
  Pending: 'bg-red-100 text-red-800 border-red-200',
  Assigned: 'bg-amber-100 text-amber-800 border-amber-200',
  Resolved: 'bg-emerald-100 text-emerald-800 border-emerald-200',
};

function getInitialOfficerTab() {
  return getHashTab('map');
}

export default function OfficerDashboard({ user }) {
  const isStateAdmin = user.role === 'STATE_ADMIN';
  const isDistrictAdmin = user.role === 'DISTRICT_ADMIN';
  const isZoneOfficer = user.role === 'ZONE_OFFICER';
  const isDindigulZoneOfficer =
    isZoneOfficer && String(user.district || '').toLowerCase() === 'dindigul';

  const [eoSelectedZoneId, setEoSelectedZoneId] = useState(
    user.zoneId || 'dgl-tp-chinnalapatti'
  );
  const [districts, setDistricts] = useState([]);
  const [selectedDistrict, setSelectedDistrict] = useState(
    isStateAdmin ? 'All' : user.district || 'Dindigul'
  );
  const [stateZoneFilter, setStateZoneFilter] = useState('All');
  const [zoneAccountabilityDistrict, setZoneAccountabilityDistrict] = useState(
    isStateAdmin ? 'All' : user.district || 'Dindigul'
  );
  const [analyticsMonth, setAnalyticsMonth] = useState('All');
  const [analyticsDate, setAnalyticsDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [activeTab, setActiveTabState] = useState(getInitialOfficerTab);

  function setActiveTab(nextTab) {
    setActiveTabState(nextTab);
    const targetHash = `#/app?tab=${encodeURIComponent(nextTab)}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
  }

  const lastReportRef = useRef(null);
  const lastResolveRef = useRef(null);

  function openInspectModal(r) {
    lastReportRef.current = r;
    setSelectedReport(r);
    pushModalHash('inspect');
  }

  function closeInspectModal() {
    setSelectedReport(null);
    popModalHash('inspect');
  }

  function openResolveModal(r) {
    lastResolveRef.current = r;
    setSelectedReport(null);
    setResolveTarget(r);
    pushModalHash('resolve');
  }

  function closeResolveModal() {
    setResolveTarget(null);
    popModalHash('resolve');
  }

  useEffect(() => {
    function syncTabFromHash() {
      const t = getHashTab('map');
      setActiveTabState(t);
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
    window.addEventListener('popstate', syncTabFromHash);
    window.addEventListener('hashchange', syncTabFromHash);
    return () => {
      window.removeEventListener('popstate', syncTabFromHash);
      window.removeEventListener('hashchange', syncTabFromHash);
    };
  }, []);
  const [showZones, setShowZones] = useState(true);
  const [showHotspots, setShowHotspots] = useState(isStateAdmin);
  const [showBins, setShowBins] = useState(false);

  const [reports, setReports] = useState([]);
  const [zonesGeoJson, setZonesGeoJson] = useState(null);
  const [workers, setWorkers] = useState([]);
  const [districtAdmins, setDistrictAdmins] = useState([]);
  const [zoneOfficers, setZoneOfficers] = useState([]);
  const [dindigulBlocks, setDindigulBlocks] = useState([]);
  const [dindigulTownPanchayats, setDindigulTownPanchayats] = useState([]);
  const [dindigulTaluks, setDindigulTaluks] = useState([]);
  const [panchayatSearch, setPanchayatSearch] = useState('');
  const [selectedBlockFilter, setSelectedBlockFilter] = useState('All');
  const [selectedTalukFilter, setSelectedTalukFilter] = useState('All');
  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [liveNotifBanner, setLiveNotifBanner] = useState(null);
  const knownNotifIdsRef = useRef(new Set());
  const firstNotifPollRef = useRef(true);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');

  const [selectedReport, setSelectedReport] = useState(null);
  const [resolveTarget, setResolveTarget] = useState(null);
  const [inlineAssignWorker, setInlineAssignWorker] = useState({});

  // State Super Admin: Create District Admin login access
  const [newAdminForm, setNewAdminForm] = useState({
    name: '',
    district: 'Dindigul',
    collectorateName: '',
    email: '',
    password: '',
    phone: '',
  });
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [adminFormError, setAdminFormError] = useState('');
  const [createdCreds, setCreatedCreds] = useState(null);
  const [editingAdminId, setEditingAdminId] = useState(null);
  const [editAdminForm, setEditAdminForm] = useState({
    name: '',
    district: 'Dindigul',
    collectorateName: '',
    email: '',
    password: '',
    phone: '',
  });
  const [savingEditAdmin, setSavingEditAdmin] = useState(false);

  // District Admin: Create / Edit / Remove EO & Sanitary Inspector login access
  const [newOfficerForm, setNewOfficerForm] = useState({
    name: '',
    officerSubRole: 'Executive Officer (EO)',
    zoneId: '',
    zoneName: '',
    customZoneName: '',
    email: '',
    password: '',
    phone: '',
  });
  const [creatingOfficer, setCreatingOfficer] = useState(false);
  const [officerFormError, setOfficerFormError] = useState('');
  const [createdOfficerCreds, setCreatedOfficerCreds] = useState(null);
  const [editingOfficerId, setEditingOfficerId] = useState(null);
  const [editOfficerForm, setEditOfficerForm] = useState({
    name: '',
    officerSubRole: 'Executive Officer (EO)',
    zoneId: '',
    zoneName: '',
    email: '',
    password: '',
    phone: '',
  });
  const [savingEditOfficer, setSavingEditOfficer] = useState(false);

  // Executive Officer (EO) ONLY: Create / Edit / Remove Sanitation Worker login access
  const [zoneWorkers, setZoneWorkers] = useState([]);
  const [newWorkerForm, setNewWorkerForm] = useState({
    name: '',
    zoneId: user.zoneId || 'dgl-tp-chinnalapatti',
    email: '',
    password: '',
    phone: '',
  });
  const [creatingWorker, setCreatingWorker] = useState(false);
  const [workerFormError, setWorkerFormError] = useState('');
  const [createdWorkerCreds, setCreatedWorkerCreds] = useState(null);
  const [editingWorkerId, setEditingWorkerId] = useState(null);
  const [editWorkerForm, setEditWorkerForm] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
  });
  const [savingEditWorker, setSavingEditWorker] = useState(false);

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
            sendMobileNotification(n.title, n.message, n.ticketCode || 'tn-officer');
            hasNew = true;
          }
        }
        if (hasNew) {
          loadAll();
        }
      }
    } catch {}
  }

  async function loadAll() {
    setLoading(true);
    try {
      const distQuery = selectedDistrict !== 'All' ? `&district=${encodeURIComponent(selectedDistrict)}` : '';
      const statusQuery = statusFilter !== 'All' ? `&status=${encodeURIComponent(statusFilter)}` : '';
      const activeStateDglZone =
        isStateAdmin && selectedDistrict === 'Dindigul' && stateZoneFilter && stateZoneFilter !== 'All'
          ? stateZoneFilter
          : '';
      const eoZoneQuery =
        isDindigulZoneOfficer && eoSelectedZoneId
          ? `&zoneId=${encodeURIComponent(eoSelectedZoneId)}`
          : activeStateDglZone
          ? `&zoneId=${encodeURIComponent(activeStateDglZone)}`
          : '';
      const mapZoneQuery = isDindigulZoneOfficer && eoSelectedZoneId
        ? `&zoneId=${encodeURIComponent(eoSelectedZoneId)}`
        : activeStateDglZone
        ? `&zoneId=${encodeURIComponent(activeStateDglZone)}`
        : isZoneOfficer && user.zoneId
        ? `&zoneId=${encodeURIComponent(user.zoneId)}`
        : '';
      const monthQuery = analyticsMonth && analyticsMonth !== 'All' ? `&month=${encodeURIComponent(analyticsMonth)}` : '';
      const dateQuery = analyticsDate ? `&date=${encodeURIComponent(analyticsDate)}` : '';
      const zoneDistQuery =
        zoneAccountabilityDistrict && zoneAccountabilityDistrict !== 'All'
          ? `&zoneDistrict=${encodeURIComponent(zoneAccountabilityDistrict)}`
          : '';

      const calls = [
        apiFetch('/api/geo/districts'),
        apiFetch(
          `/api/geo/zones?district=${encodeURIComponent(isZoneOfficer ? user.district : selectedDistrict)}${mapZoneQuery}`
        ),
        apiFetch(`/api/reports?x=1${distQuery}${statusQuery}${eoZoneQuery}`),
        apiFetch(`/api/reports/workers${isDindigulZoneOfficer && eoSelectedZoneId ? `?zoneId=${encodeURIComponent(eoSelectedZoneId)}` : ''}`),
        apiFetch(
          `/api/analytics/summary?district=${encodeURIComponent(selectedDistrict)}${zoneDistQuery}${monthQuery}${dateQuery}${eoZoneQuery}`
        ),
        isStateAdmin || isDistrictAdmin
          ? apiFetch('/api/reports/district-admins').catch(() => ({ districtAdmins: [] }))
          : Promise.resolve({ districtAdmins: [] }),
        isDistrictAdmin || isStateAdmin
          ? apiFetch('/api/auth/zone-officers').catch(() => ({ zoneOfficers: [] }))
          : Promise.resolve({ zoneOfficers: [] }),
        isZoneOfficer
          ? apiFetch(
              `/api/auth/workers${
                isDindigulZoneOfficer && eoSelectedZoneId
                  ? `?zoneId=${encodeURIComponent(eoSelectedZoneId)}`
                  : ''
              }`
            ).catch(() => ({ workers: [] }))
          : Promise.resolve({ workers: [] }),
        (isDistrictAdmin && String(user.district || '').toLowerCase() === 'dindigul') ||
        (isStateAdmin && selectedDistrict === 'Dindigul') ||
        isDindigulZoneOfficer
          ? apiFetch('/api/geo/dindigul-panchayats').catch(() => ({ blocks: [], taluks: [] }))
          : Promise.resolve({ blocks: [], taluks: [] }),
      ];

      const [distRes, zoneRes, repRes, wrkRes, anaRes, daRes, zoRes, eoWrkRes, dglPanRes] =
        await Promise.all(calls);

      setDistricts(distRes.districts || []);
      setZonesGeoJson(zoneRes);
      setReports(repRes.reports || []);
      setWorkers(wrkRes.workers || []);
      setAnalytics(anaRes);
      setDistrictAdmins(daRes.districtAdmins || []);
      setZoneOfficers(zoRes.zoneOfficers || []);
      setZoneWorkers(eoWrkRes.workers || []);
      setDindigulBlocks(dglPanRes.blocks || []);
      setDindigulTownPanchayats(dglPanRes.townPanchayats || []);
      setDindigulTaluks(dglPanRes.taluks || []);
    } catch (err) {
      console.error(err);
      setTimeout(() => {
        apiFetch(`/api/reports`).then((r) => setReports(r.reports || [])).catch(() => {});
      }, 3000);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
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
    const nextZone = user.zoneId || 'dgl-tp-chinnalapatti';
    setEoSelectedZoneId(nextZone);
    setNewWorkerForm((p) => ({ ...p, zoneId: nextZone }));
  }, [user.id, user.zoneId]);

  useEffect(() => {
    if (isDindigulZoneOfficer && eoSelectedZoneId) {
      setNewWorkerForm((p) => ({ ...p, zoneId: eoSelectedZoneId }));
    }
  }, [isDindigulZoneOfficer, eoSelectedZoneId]);

  useEffect(() => {
    if (selectedDistrict !== 'Dindigul') {
      setStateZoneFilter('All');
    }
  }, [selectedDistrict]);

  useEffect(() => {
    loadAll();
  }, [selectedDistrict, stateZoneFilter, statusFilter, user.id, analyticsMonth, analyticsDate, zoneAccountabilityDistrict, eoSelectedZoneId]);

  useEffect(() => {
    if (activeTab === 'zone-officers' && (isDistrictAdmin || isStateAdmin)) {
      apiFetch('/api/auth/zone-officers')
        .then((res) => setZoneOfficers(res.zoneOfficers || []))
        .catch((err) => setOfficerFormError(err.message));
    }
    if (activeTab === 'district-admins' && isStateAdmin) {
      apiFetch('/api/auth/district-admins')
        .then((res) => setDistrictAdmins(res.districtAdmins || []))
        .catch((err) => setAdminFormError(err.message));
    }
    if (activeTab === 'sanitation-workers' && isZoneOfficer) {
      apiFetch(
        `/api/auth/workers${
          isDindigulZoneOfficer && eoSelectedZoneId
            ? `?zoneId=${encodeURIComponent(eoSelectedZoneId)}`
            : ''
        }`
      )
        .then((res) => {
          setWorkerFormError('');
          setZoneWorkers(res.workers || []);
        })
        .catch((err) => setWorkerFormError(err.message));
    }
  }, [activeTab, isDistrictAdmin, isStateAdmin, isZoneOfficer, isDindigulZoneOfficer, eoSelectedZoneId]);

  const mapCenter = useMemo(() => {
    const activeStateDglZone =
      isStateAdmin && selectedDistrict === 'Dindigul' && stateZoneFilter && stateZoneFilter !== 'All'
        ? stateZoneFilter
        : null;
    if ((isZoneOfficer || activeStateDglZone) && zonesGeoJson?.features?.length) {
      const targetId = isDindigulZoneOfficer
        ? eoSelectedZoneId
        : activeStateDglZone || user.zoneId;
      const myZone =
        zonesGeoJson.features.find((f) => f.properties.zoneId === targetId) ||
        zonesGeoJson.features[0];
      if (myZone?.properties?.hq) {
        return { lat: myZone.properties.hq.lat, lng: myZone.properties.hq.lng, zoom: 12 };
      }
    }
    if (selectedDistrict !== 'All') {
      const d = districts.find((item) => item.name.toLowerCase() === selectedDistrict.toLowerCase());
      if (d) return { lat: d.center.lat, lng: d.center.lng, zoom: d.zoom || 10 };
      if (selectedDistrict.toLowerCase() === 'dindigul') {
        return { lat: 10.40, lng: 77.82, zoom: 10 };
      }
    }
    return { lat: 11.1271, lng: 78.6569, zoom: 7 };
  }, [selectedDistrict, stateZoneFilter, isStateAdmin, districts, isZoneOfficer, zonesGeoJson, user.zoneId, isDindigulZoneOfficer, eoSelectedZoneId]);

  const lockedDistrictBounds = useMemo(() => {
    const activeStateDglZone =
      isStateAdmin && selectedDistrict === 'Dindigul' && stateZoneFilter && stateZoneFilter !== 'All'
        ? stateZoneFilter
        : null;
    if (isZoneOfficer || activeStateDglZone) {
      const targetId = isDindigulZoneOfficer
        ? eoSelectedZoneId
        : activeStateDglZone || user.zoneId;
      const targetFeature =
        zonesGeoJson?.features?.find((f) => f.properties.zoneId === targetId) ||
        zonesGeoJson?.features?.[0];
      const ring = targetFeature?.geometry?.coordinates?.[0];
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
    }

    const activeDistrict = isZoneOfficer
      ? user.district
      : selectedDistrict !== 'All'
      ? selectedDistrict
      : null;
    if (!activeDistrict) return null;
    const matched = districts.find(
      (item) => item.name.toLowerCase() === activeDistrict.toLowerCase()
    );
    if (matched?.bbox) {
      return [
        [matched.bbox.minLat, matched.bbox.minLng],
        [matched.bbox.maxLat, matched.bbox.maxLng],
      ];
    }
    if (activeDistrict.toLowerCase() === 'dindigul') {
      return [
        [10.05, 77.25],
        [10.78, 78.36],
      ];
    }
    return null;
  }, [isZoneOfficer, isDindigulZoneOfficer, isStateAdmin, stateZoneFilter, eoSelectedZoneId, zonesGeoJson, user.district, user.zoneId, selectedDistrict, districts]);

  const isDindigulScope =
    (isDistrictAdmin && String(user.district || '').toLowerCase() === 'dindigul') ||
    (isStateAdmin && selectedDistrict === 'Dindigul') ||
    isDindigulZoneOfficer;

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

  const dindigulSelectorGroups = useMemo(() => {
    return [
      {
        label: 'Dindigul Corporation',
        options: [
          {
            zoneId: 'dgl-corp-central',
            name: 'Dindigul Corporation Central Zone',
            subLabel: 'Sanitary Inspector (SI)',
          },
          {
            zoneId: 'dgl-corp-north',
            name: 'Dindigul Corporation North Zone',
            subLabel: 'Sanitary Inspector (SI)',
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
                searchText: `${b.en} ${b.ta} block union`,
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
  }, [dindigulTownPanchayats, dindigulBlocks, dindigulVillageOptions]);

  const stateDindigulSelectorGroups = useMemo(() => {
    return [
      {
        label: 'Dindigul District Overview',
        options: [
          {
            zoneId: 'All',
            name: 'All Dindigul Zones (23 TP • 9 Taluks)',
            subLabel: 'View entire Dindigul district map & reports',
            searchText: 'all dindigul zones town panchayats taluks',
          },
        ],
      },
      ...dindigulSelectorGroups,
    ];
  }, [dindigulSelectorGroups]);

  const districtZonesList = useMemo(() => {
    return (zonesGeoJson?.features || []).map((f) => f.properties);
  }, [zonesGeoJson]);

  const officerFormSelectorGroups = useMemo(() => {
    const groups = [
      {
        label: `${user.district} Zones & Town Panchayats`,
        options: districtZonesList.map((z) => ({
          zoneId: z.zoneId,
          name: z.name,
          subLabel: z.wards
            ? `${z.wards} Wards • ${z.taluk} Taluk (${z.talukTa || ''})`
            : z.localBodyType,
          searchText: `${z.name} ${z.localBodyType} ${z.taluk || ''} ${z.talukTa || ''} ${z.wards || ''} ${z.wardRange || ''}`,
        })),
      },
    ];
    if (dindigulVillageOptions.length > 0) {
      groups.push({
        label: `Dindigul Village Panchayats (${dindigulVillageOptions.length})`,
        options: dindigulVillageOptions.map((vp) => ({
          zoneId: vp.zoneId,
          name: vp.name,
          subLabel: vp.blockName,
          searchText: `${vp.name} ${vp.blockName}`,
        })),
      });
    }
    groups.push({
      label: 'Custom Jurisdiction',
      options: [
        {
          zoneId: '__custom__',
          name: '+ Custom Town Panchayat / Ward',
          subLabel: 'Enter a custom panchayat or ward name',
        },
      ],
    });
    return groups;
  }, [user.district, districtZonesList, dindigulVillageOptions]);

  const activeEoZoneLabel = useMemo(() => {
    if (!isDindigulZoneOfficer) return user.zoneName;
    if (eoSelectedZoneId === 'dgl-corp-central') return 'Dindigul Corporation Central Zone';
    if (eoSelectedZoneId === 'dgl-corp-north') return 'Dindigul Corporation North Zone';
    const tp = dindigulTownPanchayats.find((t) => t.zoneId === eoSelectedZoneId);
    if (tp) return tp.name;
    const blk = dindigulBlocks.find((b) => b.blockId === eoSelectedZoneId);
    if (blk) return `${blk.en} Panchayat Union (${blk.ta})`;
    const vp = dindigulVillageOptions.find((v) => v.zoneId === eoSelectedZoneId);
    if (vp) return vp.name;
    return zonesGeoJson?.features?.[0]?.properties?.name || user.zoneName;
  }, [isDindigulZoneOfficer, eoSelectedZoneId, dindigulTownPanchayats, dindigulBlocks, dindigulVillageOptions, zonesGeoJson, user.zoneName]);

  function selectEoPanchayat(zoneId, label, switchToTab = null) {
    setEoSelectedZoneId(zoneId);
    if (switchToTab) setActiveTab(switchToTab);
    setToast(`Showing ${label} — area & reports only`);
  }

  async function handleQuickAssign(report) {
    const selectedId = inlineAssignWorker[report.id];
    if (isStateAdmin) {
      const targetId =
        selectedId ||
        report.assignedDistrictAdminId ||
        districtAdmins.find((d) => d.district === report.district)?.id;
      if (!targetId) return;
      try {
        const res = await apiFetch(`/api/reports/${report.id}/assign`, {
          method: 'PATCH',
          body: JSON.stringify({ districtAdminId: Number(targetId) }),
        });
        setToast(res.message);
        loadAll();
      } catch (err) {
        setToast(err.message);
      }
      return;
    }

    if (isDistrictAdmin) {
      const matchedZoneOff = zoneOfficers.find(
        (zo) =>
          zo.zoneId === report.zoneId ||
          (zo.zoneName &&
            report.zoneName &&
            zo.zoneName.toLowerCase() === report.zoneName.toLowerCase() &&
            String(zo.district || '').toLowerCase() === String(report.district || '').toLowerCase())
      );
      const targetId = selectedId || report.assignedOfficerId || matchedZoneOff?.id;
      if (!targetId) return;
      try {
        const res = await apiFetch(`/api/reports/${report.id}/assign`, {
          method: 'PATCH',
          body: JSON.stringify({ zoneOfficerId: Number(targetId) }),
        });
        setToast(res.message);
        loadAll();
      } catch (err) {
        setToast(err.message);
      }
      return;
    }

    if (!selectedId) return;
    try {
      const res = await apiFetch(`/api/reports/${report.id}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ workerId: Number(selectedId) }),
      });
      setToast(res.message);
      loadAll();
    } catch (err) {
      setToast(err.message);
    }
  }

  async function markNotificationsRead() {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: 1 })));
    try {
      await apiFetch('/api/reports/notifications/read-all', { method: 'PATCH' });
    } catch {}
  }

  async function handleCreateDistrictAdmin(e) {
    e.preventDefault();
    setAdminFormError('');
    setCreatedCreds(null);
    setCreatingAdmin(true);
    try {
      const payload = {
        ...newAdminForm,
        collectorateName:
          newAdminForm.collectorateName.trim() || `${newAdminForm.district} District Collectorate`,
      };
      const res = await apiFetch('/api/auth/district-admins', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setCreatedCreds({
        name: res.districtAdmin.name,
        district: res.districtAdmin.district,
        collectorate: res.districtAdmin.zoneName,
        email: res.districtAdmin.email,
        password: newAdminForm.password,
      });
      setDistrictAdmins((prev) => [res.districtAdmin, ...prev]);
      setToast(res.message);
      setNewAdminForm({
        name: '',
        district: newAdminForm.district,
        collectorateName: '',
        email: '',
        password: '',
        phone: '',
      });
      loadAll();
    } catch (err) {
      setAdminFormError(err.message);
    } finally {
      setCreatingAdmin(false);
    }
  }

  async function handleRevokeDistrictAdmin(id) {
    try {
      const res = await apiFetch(`/api/auth/district-admins/${id}`, { method: 'DELETE' });
      setToast(res.message);
      setDistrictAdmins((prev) => prev.filter((d) => d.id !== id));
      if (editingAdminId === id) setEditingAdminId(null);
      loadAll();
    } catch (err) {
      setToast(err.message);
    }
  }

  function startEditAdmin(da) {
    setAdminFormError('');
    setEditingAdminId(da.id);
    setEditAdminForm({
      name: da.name || '',
      district: da.district || 'Dindigul',
      collectorateName: da.zoneName || '',
      email: da.email || '',
      password: '',
      phone: da.phone || '',
    });
  }

  async function handleSaveEditAdmin(e) {
    e.preventDefault();
    if (!editingAdminId) return;
    setSavingEditAdmin(true);
    setAdminFormError('');
    try {
      const res = await apiFetch(`/api/auth/district-admins/${editingAdminId}`, {
        method: 'PATCH',
        body: JSON.stringify(editAdminForm),
      });
      setToast(res.message);
      setDistrictAdmins((prev) =>
        prev.map((d) => (d.id === editingAdminId ? { ...d, ...res.districtAdmin } : d))
      );
      setEditingAdminId(null);
      loadAll();
    } catch (err) {
      setAdminFormError(err.message);
    } finally {
      setSavingEditAdmin(false);
    }
  }

  async function handleCreateZoneOfficer(e) {
    e.preventDefault();
    setOfficerFormError('');
    setCreatedOfficerCreds(null);
    setCreatingOfficer(true);
    try {
      const isCustom = newOfficerForm.zoneId === '__custom__';
      const chosenZone = districtZonesList.find((z) => z.zoneId === newOfficerForm.zoneId);
      const chosenTp = dindigulTownPanchayats.find((t) => t.zoneId === newOfficerForm.zoneId);
      const chosenVillage = dindigulVillageOptions.find((v) => v.zoneId === newOfficerForm.zoneId);
      const finalZoneName = isCustom
        ? newOfficerForm.customZoneName.trim()
        : chosenZone?.name || chosenTp?.name || chosenVillage?.name || newOfficerForm.zoneName.trim();

      if (!finalZoneName) {
        setOfficerFormError('Please select a Zone or enter a Town Panchayat / Ward name');
        setCreatingOfficer(false);
        return;
      }

      const res = await apiFetch('/api/auth/zone-officers', {
        method: 'POST',
        body: JSON.stringify({
          name: newOfficerForm.name,
          officerSubRole: newOfficerForm.officerSubRole,
          zoneId: isCustom ? '' : chosenZone?.zoneId || newOfficerForm.zoneId,
          zoneName: finalZoneName,
          district: user.district || 'Dindigul',
          email: newOfficerForm.email,
          password: newOfficerForm.password,
          phone: newOfficerForm.phone,
        }),
      });

      setCreatedOfficerCreds({
        name: res.zoneOfficer.name,
        role: res.zoneOfficer.officerSubRole,
        zone: res.zoneOfficer.zoneName,
        email: res.zoneOfficer.email,
        password: newOfficerForm.password,
      });
      setZoneOfficers((prev) => [res.zoneOfficer, ...prev]);
      setToast(res.message);
      setNewOfficerForm({
        name: '',
        officerSubRole: newOfficerForm.officerSubRole,
        zoneId: '',
        zoneName: '',
        customZoneName: '',
        email: '',
        password: '',
        phone: '',
      });
      loadAll();
    } catch (err) {
      setOfficerFormError(err.message);
    } finally {
      setCreatingOfficer(false);
    }
  }

  function startEditOfficer(zo) {
    setOfficerFormError('');
    setEditingOfficerId(zo.id);
    setEditOfficerForm({
      name: zo.name || '',
      officerSubRole: zo.officerSubRole || 'Executive Officer (EO)',
      zoneId: zo.zoneId || '',
      zoneName: zo.zoneName || '',
      email: zo.email || '',
      password: '',
      phone: zo.phone || '',
    });
  }

  async function handleSaveEditOfficer(e) {
    e.preventDefault();
    if (!editingOfficerId) return;
    setSavingEditOfficer(true);
    setOfficerFormError('');
    try {
      const matched = districtZonesList.find((z) => z.zoneId === editOfficerForm.zoneId);
      const res = await apiFetch(`/api/auth/zone-officers/${editingOfficerId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...editOfficerForm,
          zoneName: matched ? matched.name : editOfficerForm.zoneName,
        }),
      });
      setToast(res.message);
      setZoneOfficers((prev) =>
        prev.map((o) => (o.id === editingOfficerId ? { ...o, ...res.zoneOfficer } : o))
      );
      setEditingOfficerId(null);
      loadAll();
    } catch (err) {
      setOfficerFormError(err.message);
    } finally {
      setSavingEditOfficer(false);
    }
  }

  async function handleRemoveZoneOfficer(id) {
    try {
      const res = await apiFetch(`/api/auth/zone-officers/${id}`, { method: 'DELETE' });
      setToast(res.message);
      setZoneOfficers((prev) => prev.filter((o) => o.id !== id));
      if (editingOfficerId === id) setEditingOfficerId(null);
      loadAll();
    } catch (err) {
      setToast(err.message);
    }
  }

  function resolveWorkerZoneLabel(zId) {
    if (!zId) return user.zoneName || user.district;
    if (zId === 'dgl-corp-central') return 'Dindigul Corporation Central Zone';
    if (zId === 'dgl-corp-north') return 'Dindigul Corporation North Zone';
    const tp = dindigulTownPanchayats.find((t) => t.zoneId === zId);
    if (tp) return tp.name;
    const blk = dindigulBlocks.find((b) => b.blockId === zId);
    if (blk) return `${blk.en} Panchayat Union (${blk.ta})`;
    const vp = dindigulVillageOptions.find((v) => v.zoneId === zId);
    if (vp) return vp.name;
    if (zId === user.zoneId && user.zoneName) return user.zoneName;
    return activeEoZoneLabel || user.zoneName || user.district;
  }

  async function handleCreateWorker(e) {
    e.preventDefault();
    setWorkerFormError('');
    setCreatedWorkerCreds(null);
    setCreatingWorker(true);
    try {
      const targetZoneId = newWorkerForm.zoneId || eoSelectedZoneId || user.zoneId || '';
      const targetZoneName = resolveWorkerZoneLabel(targetZoneId);
      const res = await apiFetch('/api/auth/workers', {
        method: 'POST',
        body: JSON.stringify({
          name: newWorkerForm.name,
          email: newWorkerForm.email,
          password: newWorkerForm.password,
          phone: newWorkerForm.phone,
          zoneId: targetZoneId,
          zoneName: targetZoneName,
        }),
      });

      setCreatedWorkerCreds({
        name: res.worker.name,
        zone: res.worker.zoneName || targetZoneName,
        email: res.worker.email,
        password: newWorkerForm.password,
      });
      if (!isDindigulZoneOfficer || targetZoneId === eoSelectedZoneId) {
        setZoneWorkers((prev) => [res.worker, ...prev]);
      } else {
        setEoSelectedZoneId(targetZoneId);
      }
      setToast(res.message);
      setNewWorkerForm({
        name: '',
        zoneId: targetZoneId,
        email: '',
        password: '',
        phone: '',
      });
      loadAll();
    } catch (err) {
      setWorkerFormError(err.message);
    } finally {
      setCreatingWorker(false);
    }
  }

  function startEditWorker(w) {
    setWorkerFormError('');
    setEditingWorkerId(w.id);
    setEditWorkerForm({
      name: w.name || '',
      email: w.email || '',
      password: '',
      phone: w.phone || '',
    });
  }

  async function handleSaveEditWorker(e) {
    e.preventDefault();
    if (!editingWorkerId) return;
    setSavingEditWorker(true);
    setWorkerFormError('');
    try {
      const res = await apiFetch(`/api/auth/workers/${editingWorkerId}`, {
        method: 'PATCH',
        body: JSON.stringify(editWorkerForm),
      });
      setToast(res.message);
      setZoneWorkers((prev) =>
        prev.map((w) => (w.id === editingWorkerId ? { ...w, ...res.worker } : w))
      );
      setEditingWorkerId(null);
      loadAll();
    } catch (err) {
      setWorkerFormError(err.message);
    } finally {
      setSavingEditWorker(false);
    }
  }

  async function handleRemoveWorker(id) {
    try {
      const res = await apiFetch(`/api/auth/workers/${id}`, { method: 'DELETE' });
      setToast(res.message);
      setZoneWorkers((prev) => prev.filter((w) => w.id !== id));
      if (editingWorkerId === id) setEditingWorkerId(null);
      loadAll();
    } catch (err) {
      setToast(err.message);
    }
  }

  const unreadNotifCount = notifications.filter((n) => !n.isRead).length;

  const activeReports = useMemo(
    () => reports.filter((r) => r.status !== 'Resolved'),
    [reports]
  );
  const resolvedReports = useMemo(
    () => reports.filter((r) => r.status === 'Resolved'),
    [reports]
  );

  const fallbackResolvedCount = reports.filter((r) => r.status === 'Resolved').length;
  const totals = analytics?.totals || {
    total: reports.length,
    pending: reports.filter((r) => r.status === 'Pending').length,
    assigned: reports.filter((r) => r.status === 'Assigned').length,
    resolved: fallbackResolvedCount,
    resolutionRate:
      reports.length > 0 ? Math.round((fallbackResolvedCount / reports.length) * 100) : 0,
    avgResolutionHours: 0,
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-5 space-y-4 sm:space-y-5 overflow-x-clip">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-100 text-teal-800">
              {user.officerSubRole || user.role}
            </span>
            <span className="text-xs font-medium text-slate-500">
              {isStateAdmin
                ? 'All Tamil Nadu Districts (State CMA View)'
                : isDistrictAdmin
                ? `${user.district} District Jurisdiction`
                : `Geo-Fenced Boundary: ${isDindigulZoneOfficer ? activeEoZoneLabel : user.zoneName}`}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1">
            {isStateAdmin
              ? 'Tamil Nadu State Sanitation Command Center'
              : isDistrictAdmin
              ? `${user.district} District Monitoring Dashboard`
              : `${isDindigulZoneOfficer ? activeEoZoneLabel : user.zoneName} — Officer Console`}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isDindigulZoneOfficer && (
            <SearchableZoneSelect
              value={eoSelectedZoneId}
              onChange={(val, lbl) => selectEoPanchayat(val, lbl)}
              groups={dindigulSelectorGroups}
              fallbackLabel={activeEoZoneLabel}
              placeholder="Search Panchayat / Town / Block (EN or தமிழ்)..."
              variant="orange-pill"
            />
          )}
          {isStateAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                <Filter className="w-3.5 h-3.5 text-slate-500" />
                <select
                  value={selectedDistrict}
                  onChange={(e) => setSelectedDistrict(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
                >
                  <option value="All">All Tamil Nadu</option>
                  {districts.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name} District
                    </option>
                  ))}
                </select>
              </div>
              {selectedDistrict === 'Dindigul' && (
                <SearchableZoneSelect
                  value={stateZoneFilter}
                  onChange={(val, lbl) => {
                    setStateZoneFilter(val);
                    setToast(`Showing ${lbl}`);
                  }}
                  groups={stateDindigulSelectorGroups}
                  fallbackLabel="All Dindigul Zones"
                  placeholder="Filter 9 Taluks / 23 Town Panchayats..."
                  variant="amber-pill"
                />
              )}
            </div>
          )}

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800"
          >
            <option value="All">All Statuses</option>
            <option value="Pending">Pending (Red)</option>
            <option value="Assigned">Assigned (Yellow)</option>
            <option value="Resolved">Resolved (Green)</option>
          </select>

          {/* Officer / District Collectorate Notification Bell */}
          <div className="relative">
            <button
              onClick={() => {
                setNotifOpen((o) => !o);
                if (!notifOpen) markNotificationsRead();
              }}
              className="relative p-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-1 -right-1 px-1.5 py-0.5 min-w-[18px] text-[10px] font-bold rounded-full bg-red-600 text-white text-center leading-none">
                  {unreadNotifCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="fixed inset-x-3 top-20 z-50 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">
                    Collectorate &amp; Task Notifications
                  </span>
                  <button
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
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {liveNotifBanner && (
        <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-950 text-xs flex items-start justify-between gap-3 shadow-sm">
          <div className="flex items-start gap-2.5">
            <BellRing className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">{liveNotifBanner.title}</div>
              <div className="text-indigo-800 mt-0.5">{liveNotifBanner.message}</div>
            </div>
          </div>
          <button
            onClick={() => setLiveNotifBanner(null)}
            className="p-1 rounded-lg hover:bg-indigo-100 text-indigo-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {toast && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between">
          <span>{toast}</span>
          <button onClick={() => setToast('')} className="text-emerald-700 underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Total Complaints</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{totals.total}</div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-red-200 shadow-sm">
          <div className="text-xs font-medium text-red-600 flex items-center gap-1">
            <ShieldAlert className="w-3.5 h-3.5" /> Pending
          </div>
          <div className="text-2xl font-extrabold text-red-700 mt-1">{totals.pending}</div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-amber-200 shadow-sm">
          <div className="text-xs font-medium text-amber-700 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" /> Assigned
          </div>
          <div className="text-2xl font-extrabold text-amber-700 mt-1">{totals.assigned}</div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-emerald-200 shadow-sm">
          <div className="text-xs font-medium text-emerald-700 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> Resolved
          </div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">{totals.resolved}</div>
        </div>
        <div className="col-span-2 sm:col-span-1 bg-gradient-to-br from-teal-700 to-emerald-700 text-white rounded-2xl p-4 shadow-sm">
          <div className="text-xs font-medium text-teal-100 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5" /> Resolution Rate
          </div>
          <div className="text-2xl font-extrabold mt-1">{totals.resolutionRate}%</div>
          <div className="text-[11px] text-teal-100">Avg {totals.avgResolutionHours} hrs</div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-slate-200/70 w-full sm:w-auto">
          <button
            onClick={() => setActiveTab('map')}
            className={`flex-1 sm:flex-initial text-center px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition ${
              activeTab === 'map' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Map
          </button>
          <button
            onClick={() => setActiveTab('queue')}
            className={`flex-1 sm:flex-initial text-center px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition ${
              activeTab === 'queue' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Complaints ({activeReports.length})
          </button>
          <button
            onClick={() => setActiveTab('resolved')}
            className={`flex-1 sm:flex-initial justify-center px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-1.5 ${
              activeTab === 'resolved' ? 'bg-white text-emerald-800 shadow-sm' : 'text-slate-600'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            Resolved ({resolvedReports.length})
          </button>
          <button
            onClick={() => setActiveTab('analytics')}
            className={`flex-1 sm:flex-initial justify-center px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-1.5 ${
              activeTab === 'analytics' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5 shrink-0" />
            Analytics &amp; AI
          </button>
          {isStateAdmin && (
            <button
              onClick={() => setActiveTab('district-admins')}
              className={`flex-1 sm:flex-initial justify-center px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-1.5 ${
                activeTab === 'district-admins'
                  ? 'bg-white text-indigo-800 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              District Admins ({districtAdmins.length})
            </button>
          )}
          {isDistrictAdmin && (
            <button
              onClick={() => setActiveTab('zone-officers')}
              className={`flex-1 sm:flex-initial justify-center px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-1.5 ${
                activeTab === 'zone-officers'
                  ? 'bg-white text-teal-800 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              EO &amp; SI ({zoneOfficers.length})
            </button>
          )}
          {isDindigulScope && (
            <button
              onClick={() => setActiveTab('panchayats')}
              className={`flex-1 sm:flex-initial justify-center px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-1.5 ${
                activeTab === 'panchayats'
                  ? 'bg-white text-emerald-800 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 shrink-0" />
              Panchayats ({dindigulTownPanchayats.length || 23} TP + {dindigulVillageOptions.length || 308} VP)
            </button>
          )}
          {isZoneOfficer && (
            <button
              onClick={() => setActiveTab('sanitation-workers')}
              className={`flex-1 sm:flex-initial justify-center px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-1.5 ${
                activeTab === 'sanitation-workers'
                  ? 'bg-white text-amber-800 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              Workers ({zoneWorkers.length})
            </button>
          )}
        </div>

        {activeTab === 'map' && (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              onClick={() => setShowZones((s) => !s)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                showZones
                  ? 'bg-sky-50 border-sky-300 text-sky-800'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              GeoJSON Zones
            </button>
            <button
              onClick={() => setShowHotspots((s) => !s)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                showHotspots
                  ? 'bg-red-50 border-red-300 text-red-800'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              DBSCAN Hotspots
            </button>
            <button
              onClick={() => setShowBins((s) => !s)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                showBins
                  ? 'bg-sky-50 border-sky-300 text-sky-800'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <Target className="w-3.5 h-3.5" />
              MCLP Optimal Bins
            </button>
          </div>
        )}
      </div>

      {activeTab === 'map' && (
        <TamilNaduMap
          reports={reports}
          zonesGeoJson={zonesGeoJson}
          hotspots={analytics?.hotspots || []}
          binPlacements={analytics?.binPlacements || []}
          showZones={showZones}
          showHotspots={showHotspots}
          showBins={showBins}
          center={mapCenter}
          selectedDistrict={selectedDistrict}
          lockedBounds={lockedDistrictBounds}
          lockedMinZoom={
            isZoneOfficer || (isStateAdmin && selectedDistrict === 'Dindigul' && stateZoneFilter !== 'All')
              ? 11
              : 9
          }
          onSelectReport={(r) => openInspectModal(r)}
        />
      )}

      {activeTab === 'queue' && (
        <div className="space-y-4">
          {activeReports.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              No Pending or Assigned complaints right now.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeReports.map((r) => (
                <div
                  key={r.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between gap-3"
                >
                  <div className="flex gap-3">
                    <img
                      src={assetUrl(r.beforePhotoUrl)}
                      alt={r.category}
                      onClick={() => openInspectModal(r)}
                      className="w-24 h-24 rounded-xl object-cover border border-slate-200 cursor-pointer shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {r.ticketCode}
                        </span>
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${STATUS_BADGE[r.status]}`}
                        >
                          {r.status}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-slate-900">{r.category}</div>
                      <div className="text-xs text-slate-600 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                        <span className="truncate">{r.areaName}</span>
                      </div>
                      <div className="text-[11px] text-slate-600">
                        <span className="font-semibold text-teal-800">Responsible Panchayat:</span>{' '}
                        {r.zoneName}
                        {r.panchayatUnion ? ` • ${r.panchayatUnion}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                    {isStateAdmin ? (
                      <select
                        value={
                          inlineAssignWorker[r.id] ??
                          r.assignedDistrictAdminId ??
                          districtAdmins.find((d) => d.district === r.district)?.id ??
                          ''
                        }
                        onChange={(e) =>
                          setInlineAssignWorker((prev) => ({ ...prev, [r.id]: e.target.value }))
                        }
                        className="flex-1 min-w-[170px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-slate-50"
                      >
                        <option value="">-- Select {r.district} District Collectorate --</option>
                        {(() => {
                          const matches = districtAdmins.filter((d) => d.district === r.district);
                          const list = matches.length > 0 ? matches : districtAdmins;
                          return list.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.zoneName} — {d.name}
                            </option>
                          ));
                        })()}
                      </select>
                    ) : isDistrictAdmin ? (
                      <select
                        value={
                          inlineAssignWorker[r.id] ??
                          r.assignedOfficerId ??
                          zoneOfficers.find(
                            (zo) =>
                              zo.zoneId === r.zoneId ||
                              (zo.zoneName &&
                                r.zoneName &&
                                zo.zoneName.toLowerCase() === r.zoneName.toLowerCase() &&
                                String(zo.district || '').toLowerCase() === String(r.district || '').toLowerCase())
                          )?.id ??
                          ''
                        }
                        onChange={(e) =>
                          setInlineAssignWorker((prev) => ({ ...prev, [r.id]: e.target.value }))
                        }
                        className="flex-1 min-w-[170px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-slate-50"
                      >
                        <option value="">-- Select Panchayat EO / SI ({r.zoneName || r.district}) --</option>
                        {(() => {
                          const exact = zoneOfficers.filter(
                            (zo) =>
                              zo.zoneId === r.zoneId ||
                              (zo.zoneName &&
                                r.zoneName &&
                                zo.zoneName.toLowerCase() === r.zoneName.toLowerCase() &&
                                String(zo.district || '').toLowerCase() === String(r.district || '').toLowerCase())
                          );
                          const list =
                            exact.length > 0
                              ? exact
                              : zoneOfficers.filter(
                                  (zo) =>
                                    String(zo.district || '').toLowerCase() ===
                                    String(r.district || '').toLowerCase()
                                );
                          return list.map((zo) => (
                            <option key={zo.id} value={zo.id}>
                              {zo.name} — {zo.officerSubRole} ({zo.zoneName})
                            </option>
                          ));
                        })()}
                      </select>
                    ) : (
                      <select
                        value={inlineAssignWorker[r.id] ?? r.assignedWorkerId ?? ''}
                        onChange={(e) =>
                          setInlineAssignWorker((prev) => ({ ...prev, [r.id]: e.target.value }))
                        }
                        className="flex-1 min-w-[170px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-slate-50"
                      >
                        <option value="">-- Select Zone Sanitation Worker --</option>
                        {(() => {
                          const zoneMatches = workers.filter((w) => w.zoneId === r.zoneId);
                          const list =
                            zoneMatches.length > 0
                              ? zoneMatches
                              : workers.filter((w) => w.district === r.district);
                          return list.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name} ({w.activeTasks} active)
                            </option>
                          ));
                        })()}
                      </select>
                    )}
                    <button
                      onClick={() => handleQuickAssign(r)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      {isStateAdmin
                        ? 'Assign Collectorate'
                        : isDistrictAdmin
                        ? 'Assign EO / SI'
                        : 'Assign'}
                    </button>
                    {isZoneOfficer && r.lat != null && r.lng != null && (
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        Track Location
                      </a>
                    )}
                    <button
                      onClick={() => openInspectModal(r)}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
                    >
                      Inspect
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'resolved' && (
        <div className="space-y-4">
          {resolvedReports.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              No resolved complaints match the current filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {resolvedReports.map((r) => (
                <div
                  key={r.id}
                  className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-sm flex flex-col justify-between gap-3"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <div className="relative rounded-xl overflow-hidden border border-slate-200 h-28">
                      <img
                        src={assetUrl(r.beforePhotoUrl)}
                        alt="Before cleaning"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-black/70 text-white text-[10px] font-semibold">
                        Before
                      </span>
                    </div>
                    <div className="relative rounded-xl overflow-hidden border border-emerald-200 h-28">
                      <img
                        src={assetUrl(r.afterPhotoUrl || r.beforePhotoUrl)}
                        alt="After cleaning"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-emerald-700 text-white text-[10px] font-semibold">
                        After Cleaning
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {r.ticketCode}
                      </span>
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full border bg-emerald-100 text-emerald-800 border-emerald-200">
                        Resolved
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">{r.category}</div>
                    <div className="text-xs text-slate-600 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      <span className="truncate">{r.areaName} • {r.district}</span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-emerald-700">
                    <span className="font-semibold truncate">
                      Cleaned by {r.assignedWorkerName || 'Worker'} ({r.resolvedDistanceMeters ?? 0}m GPS proof)
                    </span>
                    <button
                      onClick={() => openInspectModal(r)}
                      className="text-teal-700 font-semibold hover:underline shrink-0 ml-2"
                    >
                      View Before/After
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'analytics' && analytics && (
        <div className="space-y-5">
          {analytics.byDistrict.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="font-bold text-base text-slate-900 mb-3">
                {isStateAdmin
                  ? 'Tamil Nadu District Performance & Top-Performing Leaderboard'
                  : `${user.district} District Summary`}
              </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-4">Rank &amp; District</th>
                    <th className="py-2 px-3">Total</th>
                    <th className="py-2 px-3 text-red-600">Pending</th>
                    <th className="py-2 px-3 text-amber-600">Assigned</th>
                    <th className="py-2 px-3 text-emerald-600">Resolved</th>
                    <th className="py-2 pl-3 w-48">Resolution Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.byDistrict.map((d, idx) => (
                    <tr key={d.district} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-4 font-semibold text-slate-900">
                        #{idx + 1} {d.district}
                      </td>
                      <td className="py-2.5 px-3 font-bold">{d.total}</td>
                      <td className="py-2.5 px-3 text-red-700 font-semibold">{d.pending}</td>
                      <td className="py-2.5 px-3 text-amber-700 font-semibold">{d.assigned}</td>
                      <td className="py-2.5 px-3 text-emerald-700 font-semibold">{d.resolved}</td>
                      <td className="py-2.5 pl-3">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full"
                              style={{ width: `${d.resolutionRate}%` }}
                            />
                          </div>
                          <span className="font-bold text-slate-800 w-9 text-right">
                            {d.resolutionRate}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  Zone-Wise EO &amp; Sanitary Inspector Accountability
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Filter by Month, Date, or District to inspect complaints and resolved records per EO / SI.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Month Picker Dropdown */}
                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                  <Calendar className="w-3.5 h-3.5 text-teal-600" />
                  <select
                    value={analyticsMonth}
                    onChange={(e) => {
                      setAnalyticsMonth(e.target.value);
                      setAnalyticsDate('');
                    }}
                    className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
                  >
                    <option value="All">All Months</option>
                    {(analytics.availableMonths || []).map((ym) => {
                      const [y, m] = ym.split('-');
                      const label = new Date(Number(y), Number(m) - 1, 1).toLocaleString('en-IN', {
                        month: 'long',
                        year: 'numeric',
                      });
                      return (
                        <option key={ym} value={ym}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Exact Date Picker */}
                <input
                  type="date"
                  value={analyticsDate}
                  onChange={(e) => setAnalyticsDate(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-800"
                  title="Filter by exact date"
                />

                {/* District Filter Dropdown */}
                {isStateAdmin && (
                  <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                    <Filter className="w-3.5 h-3.5 text-slate-500" />
                    <select
                      value={zoneAccountabilityDistrict}
                      onChange={(e) => setZoneAccountabilityDistrict(e.target.value)}
                      className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
                    >
                      <option value="All">All Districts</option>
                      {districts.map((d) => (
                        <option key={d.id} value={d.name}>
                          {d.name} District
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {(analyticsMonth !== 'All' || analyticsDate || (isStateAdmin && zoneAccountabilityDistrict !== 'All')) && (
                  <button
                    onClick={() => {
                      setAnalyticsMonth('All');
                      setAnalyticsDate('');
                      if (isStateAdmin) setZoneAccountabilityDistrict('All');
                    }}
                    className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-4">Local Body / Zone</th>
                    <th className="py-2 px-3">Responsible Officer (EO / SI)</th>
                    <th className="py-2 px-3">Latest Date</th>
                    <th className="py-2 px-3">Total</th>
                    <th className="py-2 px-3 text-red-600">Pending</th>
                    <th className="py-2 px-3 text-amber-600">Assigned</th>
                    <th className="py-2 px-3 text-emerald-600">Resolved</th>
                    <th className="py-2 pl-3">Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.byZone.map((z) => (
                    <tr key={z.zoneId} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-4">
                        <div className="font-semibold text-slate-900">{z.zoneName}</div>
                        <div className="text-[11px] text-slate-500">
                          {z.district} • {z.localBodyType}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-800">{z.officerName}</div>
                        <div className="text-[11px] text-slate-500">{z.officerSubRole}</div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 font-mono text-[11px]">
                        {z.latestDate || '—'}
                      </td>
                      <td className="py-2.5 px-3 font-bold">{z.total}</td>
                      <td className="py-2.5 px-3 text-red-700 font-semibold">{z.pending}</td>
                      <td className="py-2.5 px-3 text-amber-700 font-semibold">{z.assigned}</td>
                      <td className="py-2.5 px-3 text-emerald-700 font-semibold">{z.resolved}</td>
                      <td className="py-2.5 pl-3 font-bold text-teal-700">{z.resolutionRate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Matching Complaints & Resolved Records for Selected Month/Date & District */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800">
                  Matching Complaints &amp; Resolved Tickets ({analytics.matchingReports?.length || 0})
                </span>
                <span className="text-slate-500">
                  {analyticsDate
                    ? `Date: ${analyticsDate}`
                    : analyticsMonth !== 'All'
                    ? `Month: ${analyticsMonth}`
                    : 'All Dates'}{' '}
                  • {zoneAccountabilityDistrict === 'All' ? 'All Districts' : `${zoneAccountabilityDistrict} District`}
                </span>
              </div>

              {!analytics.matchingReports?.length ? (
                <div className="p-4 rounded-xl bg-slate-50 text-center text-xs text-slate-500">
                  No complaints or resolved reports recorded for this selected date/month and district.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto pr-1">
                  {analytics.matchingReports.map((r) => (
                    <div
                      key={r.id}
                      onClick={() => openInspectModal(r)}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-slate-100/80 cursor-pointer flex items-center justify-between gap-3 text-xs transition"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900">{r.ticketCode}</span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${STATUS_BADGE[r.status]}`}
                          >
                            {r.status}
                          </span>
                        </div>
                        <div className="font-semibold text-slate-800 truncate">
                          {r.category} • {r.areaName}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {r.zoneName} • {formatDateTime(r.createdAt)}
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-teal-700 shrink-0">
                        Inspect
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2 mb-3">
                <Flame className="w-4 h-4 text-red-600" />
                DBSCAN Spatial Garbage Hotspots (CleanGreen-AI)
              </h3>
              {analytics.hotspots.length === 0 ? (
                <p className="text-xs text-slate-500">No dense spatial clusters detected yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {analytics.hotspots.map((h) => (
                    <div
                      key={h.clusterId}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900">Cluster #{h.clusterId}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            h.severity === 'High'
                              ? 'bg-red-100 text-red-800'
                              : h.severity === 'Medium'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {h.severity} Priority
                        </span>
                      </div>
                      <div className="text-slate-700 font-medium">{h.zoneName || h.district}</div>
                      <div className="text-slate-500">
                        {h.reportCount} total reports ({h.unresolvedCount} active) within {h.radiusMeters}m
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2 mb-3">
                <Target className="w-4 h-4 text-sky-600" />
                MCLP Optimal New Bin Placements (CleanGreen-AI)
              </h3>
              {!analytics.binPlacements?.length ? (
                <p className="text-xs text-slate-500">No active waste clusters require new bins.</p>
              ) : (
                <div className="space-y-2.5">
                  {analytics.binPlacements.map((b) => (
                    <div
                      key={b.binRank}
                      className="p-3 rounded-xl border border-sky-200 bg-sky-50/50 space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sky-950">Recommended Bin #{b.binRank}</span>
                        <span className="px-2 py-0.5 rounded-full bg-sky-600 text-white text-[10px] font-bold">
                          Covers {b.coveredReports} spot(s)
                        </span>
                      </div>
                      <div className="text-slate-700 font-medium">
                        Near {b.areaHint} • {b.zoneName}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        Optimal Coords: {b.lat}° N, {b.lng}° E (Demand weight: {b.demandWeight})
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'district-admins' && isStateAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          {/* Create District Admin Access Form */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div>
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-indigo-600" />
                Create District Admin Login Access
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Issue login credentials for a District Collector / Project Officer. They can sign in using
                District Admin / Officer Email Login.
              </p>
            </div>

            {adminFormError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                {adminFormError}
              </div>
            )}

            {createdCreds && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1.5">
                <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" />
                  Login Access Created ({createdCreds.district})
                </div>
                <div className="text-emerald-800">{createdCreds.collectorate}</div>
                <div className="font-mono text-[11px] bg-white px-2.5 py-1.5 rounded-lg border border-emerald-200 text-slate-800">
                  Email: {createdCreds.email}
                  <br />
                  Password: {createdCreds.password}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(
                      `TN CleanSmart District Admin Login\nDistrict: ${createdCreds.district}\nEmail: ${createdCreds.email}\nPassword: ${createdCreds.password}`
                    );
                    setToast('District Admin credentials copied to clipboard!');
                  }}
                  className="inline-flex items-center gap-1 text-emerald-800 font-semibold hover:underline"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy Login Credentials
                </button>
              </div>
            )}

            <form onSubmit={handleCreateDistrictAdmin} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Officer Name *
                </label>
                <input
                  type="text"
                  required
                  value={newAdminForm.name}
                  onChange={(e) => setNewAdminForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g., R. Subramanian IAS"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tamil Nadu District *
                </label>
                <select
                  value={newAdminForm.district}
                  onChange={(e) => setNewAdminForm((p) => ({ ...p, district: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  {[
                    'Dindigul',
                    'Madurai',
                    'Chennai',
                    'Coimbatore',
                    'Tiruchirappalli',
                    'Salem',
                    'Erode',
                    'Tirunelveli',
                    'Vellore',
                    'Thanjavur',
                  ].map((dist) => (
                    <option key={dist} value={dist}>
                      {dist}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Collectorate Office Name
                </label>
                <input
                  type="text"
                  value={newAdminForm.collectorateName}
                  onChange={(e) =>
                    setNewAdminForm((p) => ({ ...p, collectorateName: e.target.value }))
                  }
                  placeholder={`${newAdminForm.district} District Collectorate`}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Login Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={newAdminForm.email}
                    onChange={(e) => setNewAdminForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="collector.salem@tn.gov.in"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Password *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    value={newAdminForm.password}
                    onChange={(e) => setNewAdminForm((p) => ({ ...p, password: e.target.value }))}
                    placeholder="Min 4 chars"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Official Phone (Optional)
                </label>
                <input
                  type="tel"
                  value={newAdminForm.phone}
                  onChange={(e) => setNewAdminForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="9443001122"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={creatingAdmin}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-bold shadow-sm transition"
              >
                {creatingAdmin ? 'Creating Access...' : 'Create District Admin Access'}
              </button>
            </form>
          </div>

          {/* Active District Admins Directory */}
          <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-indigo-600" />
                Active District Collectorate Logins ({districtAdmins.length})
              </h3>
            </div>

            <div className="divide-y divide-slate-100">
              {districtAdmins.map((da) => (
                <div key={da.id} className="py-3 text-xs space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 text-sm">{da.name}</span>
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 font-semibold text-[11px]">
                          {da.district} District
                        </span>
                      </div>
                      <div className="text-slate-600">{da.zoneName}</div>
                      <div className="font-mono text-[11px] text-slate-500 break-all">
                        Login: {da.email || 'Demo account'}
                        {da.phone ? ` • 📞 ${da.phone}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                      <button
                        type="button"
                        onClick={() => startEditAdmin(da)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-semibold"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>

                      {!da.demoKey && da.email && (
                        <button
                          type="button"
                          onClick={() => handleRevokeDistrictAdmin(da.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-semibold"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      )}
                    </div>
                  </div>

                  {editingAdminId === da.id && (
                    <form
                      onSubmit={handleSaveEditAdmin}
                      className="p-3.5 rounded-xl bg-slate-50 border border-indigo-200 space-y-3"
                    >
                      <div className="text-xs font-bold text-indigo-900">
                        Edit District Admin Account
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          required
                          value={editAdminForm.name}
                          onChange={(e) =>
                            setEditAdminForm((p) => ({ ...p, name: e.target.value }))
                          }
                          placeholder="Officer Name"
                          className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                        <select
                          value={editAdminForm.district}
                          onChange={(e) =>
                            setEditAdminForm((p) => ({ ...p, district: e.target.value }))
                          }
                          className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                        >
                          {[
                            'Dindigul',
                            'Madurai',
                            'Chennai',
                            'Coimbatore',
                            'Tiruchirappalli',
                            'Salem',
                            'Erode',
                            'Tirunelveli',
                            'Vellore',
                            'Thanjavur',
                          ].map((dist) => (
                            <option key={dist} value={dist}>
                              {dist}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={editAdminForm.collectorateName}
                          onChange={(e) =>
                            setEditAdminForm((p) => ({ ...p, collectorateName: e.target.value }))
                          }
                          placeholder="Collectorate Office Name"
                          className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                        <input
                          type="email"
                          required
                          value={editAdminForm.email}
                          onChange={(e) =>
                            setEditAdminForm((p) => ({ ...p, email: e.target.value }))
                          }
                          placeholder="Login Email"
                          className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                        <input
                          type="text"
                          value={editAdminForm.password}
                          onChange={(e) =>
                            setEditAdminForm((p) => ({ ...p, password: e.target.value }))
                          }
                          placeholder="New Password (optional)"
                          className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                        <input
                          type="tel"
                          value={editAdminForm.phone}
                          onChange={(e) =>
                            setEditAdminForm((p) => ({ ...p, phone: e.target.value }))
                          }
                          placeholder="Phone"
                          className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={savingEditAdmin}
                          className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold"
                        >
                          {savingEditAdmin ? 'Saving...' : 'Save Changes'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingAdminId(null)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'zone-officers' && isDistrictAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 sm:gap-5">
          {/* Create EO / SI Access Form */}
          <div className="lg:col-span-2 min-w-0 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
            <div>
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-teal-600 shrink-0" />
                <span>Add EO / Sanitary Inspector ({user.district})</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Create login access for a Town Panchayat Executive Officer (EO) or Corporation Sanitary
                Inspector (SI) in {user.district} District.
              </p>
            </div>

            {officerFormError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                {officerFormError}
              </div>
            )}

            {createdOfficerCreds && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1.5">
                <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                  <span>{createdOfficerCreds.role} Access Created</span>
                </div>
                <div className="text-emerald-800">{createdOfficerCreds.zone}</div>
                <div className="font-mono text-[11px] bg-white px-2.5 py-1.5 rounded-lg border border-emerald-200 text-slate-800 break-all">
                  Email: {createdOfficerCreds.email}
                  <br />
                  Password: {createdOfficerCreds.password}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(
                      `TN CleanSmart ${createdOfficerCreds.role} Login\nZone: ${createdOfficerCreds.zone}\nEmail: ${createdOfficerCreds.email}\nPassword: ${createdOfficerCreds.password}`
                    );
                    setToast('EO / SI login credentials copied!');
                  }}
                  className="inline-flex items-center gap-1 text-emerald-800 font-semibold hover:underline"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy Login Credentials
                </button>
              </div>
            )}

            <form onSubmit={handleCreateZoneOfficer} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Officer Role Type *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {['Executive Officer (EO)', 'Sanitary Inspector (SI)'].map((roleOption) => (
                    <button
                      key={roleOption}
                      type="button"
                      onClick={() =>
                        setNewOfficerForm((p) => ({ ...p, officerSubRole: roleOption }))
                      }
                      className={`px-2.5 py-2 rounded-xl border text-xs font-bold text-center transition ${
                        newOfficerForm.officerSubRole === roleOption
                          ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {roleOption.includes('EO') ? 'EO (Town Panchayat)' : 'SI (Sanitary Inspector)'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Officer Name *
                </label>
                <input
                  type="text"
                  required
                  value={newOfficerForm.name}
                  onChange={(e) => setNewOfficerForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g., S. Murugesan"
                  className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Assigned Zone / Town Panchayat *
                </label>
                <SearchableZoneSelect
                  value={newOfficerForm.zoneId}
                  onChange={(zId) => setNewOfficerForm((p) => ({ ...p, zoneId: zId }))}
                  groups={officerFormSelectorGroups}
                  fallbackLabel={`-- Select ${user.district} Zone / Panchayat --`}
                  placeholder="Search Town / Village Panchayat (EN or தமிழ்)..."
                  variant="form"
                />
              </div>

              {newOfficerForm.zoneId === '__custom__' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Custom Town Panchayat / Ward Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newOfficerForm.customZoneName}
                    onChange={(e) =>
                      setNewOfficerForm((p) => ({ ...p, customZoneName: e.target.value }))
                    }
                    placeholder={`e.g., Nilakottai Town Panchayat`}
                    className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Login Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={newOfficerForm.email}
                    onChange={(e) => setNewOfficerForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="eo.zone@tn.gov.in"
                    className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Password *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    value={newOfficerForm.password}
                    onChange={(e) => setNewOfficerForm((p) => ({ ...p, password: e.target.value }))}
                    placeholder="Min 4 chars"
                    className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Official Phone (Optional)
                </label>
                <input
                  type="tel"
                  value={newOfficerForm.phone}
                  onChange={(e) => setNewOfficerForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="9842111222"
                  className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={creatingOfficer}
                className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-bold shadow-sm transition"
              >
                {creatingOfficer ? 'Creating Officer Access...' : 'Create EO / SI Access'}
              </button>
            </form>
          </div>

          {/* Active EOs & SIs Directory */}
          <div className="lg:col-span-3 min-w-0 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-3">
            <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-teal-600 shrink-0" />
              <span>{user.district} District EOs &amp; Sanitary Inspectors ({zoneOfficers.length})</span>
            </h3>

            <div className="divide-y divide-slate-100">
              {zoneOfficers.map((zo) => (
                <div key={zo.id} className="py-3 text-xs space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 text-sm break-words">{zo.name}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full border font-semibold text-[11px] ${
                            (zo.officerSubRole || '').includes('EO')
                              ? 'bg-orange-50 text-orange-800 border-orange-200'
                              : 'bg-sky-50 text-sky-800 border-sky-200'
                          }`}
                        >
                          {zo.officerSubRole}
                        </span>
                      </div>
                      <div className="text-slate-600 break-words">{zo.zoneName}</div>
                      <div className="font-mono text-[11px] text-slate-500 break-all">
                        Login: {zo.email}
                        {zo.phone ? ` • 📞 ${zo.phone}` : ''}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditOfficer(zo)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-semibold"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>

                      {!zo.demoKey && (
                        <button
                          type="button"
                          onClick={() => handleRemoveZoneOfficer(zo.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-semibold"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      )}
                    </div>
                  </div>

                  {editingOfficerId === zo.id && (
                    <form
                      onSubmit={handleSaveEditOfficer}
                      className="p-3.5 rounded-xl bg-slate-50 border border-teal-200 space-y-3"
                    >
                      <div className="text-xs font-bold text-teal-900">
                        Edit EO / Sanitary Inspector Account
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          required
                          value={editOfficerForm.name}
                          onChange={(e) =>
                            setEditOfficerForm((p) => ({ ...p, name: e.target.value }))
                          }
                          placeholder="Officer Name"
                          className="w-full min-w-0 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                        <select
                          value={editOfficerForm.officerSubRole}
                          onChange={(e) =>
                            setEditOfficerForm((p) => ({ ...p, officerSubRole: e.target.value }))
                          }
                          className="w-full min-w-0 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                        >
                          <option value="Executive Officer (EO)">Executive Officer (EO)</option>
                          <option value="Sanitary Inspector (SI)">Sanitary Inspector (SI)</option>
                        </select>
                        <select
                          value={editOfficerForm.zoneId}
                          onChange={(e) =>
                            setEditOfficerForm((p) => ({ ...p, zoneId: e.target.value }))
                          }
                          className="w-full min-w-0 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                        >
                          {!districtZonesList.some((z) => z.zoneId === editOfficerForm.zoneId) && (
                            <option value={editOfficerForm.zoneId}>
                              {editOfficerForm.zoneName}
                            </option>
                          )}
                          {districtZonesList.map((z) => (
                            <option key={z.zoneId} value={z.zoneId}>
                              {z.name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="email"
                          required
                          value={editOfficerForm.email}
                          onChange={(e) =>
                            setEditOfficerForm((p) => ({ ...p, email: e.target.value }))
                          }
                          placeholder="Login Email"
                          className="w-full min-w-0 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                        <input
                          type="text"
                          value={editOfficerForm.password}
                          onChange={(e) =>
                            setEditOfficerForm((p) => ({ ...p, password: e.target.value }))
                          }
                          placeholder="New Password (optional)"
                          className="w-full min-w-0 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                        <input
                          type="tel"
                          value={editOfficerForm.phone}
                          onChange={(e) =>
                            setEditOfficerForm((p) => ({ ...p, phone: e.target.value }))
                          }
                          placeholder="Phone"
                          className="w-full min-w-0 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          disabled={savingEditOfficer}
                          className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-bold"
                        >
                          {savingEditOfficer ? 'Saving...' : 'Save Changes'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingOfficerId(null)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'sanitation-workers' && isZoneOfficer && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 sm:gap-5">
          {/* Create Sanitation Worker Login Access (EO & SI) */}
          <div className="lg:col-span-2 min-w-0 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
            <div>
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Add Sanitation Worker</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Create mobile login access for field Sanitation Workers under{' '}
                <span className="font-semibold text-slate-700">
                  {resolveWorkerZoneLabel(newWorkerForm.zoneId || eoSelectedZoneId)}
                </span>
                .
              </p>
            </div>

            {workerFormError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                {workerFormError}
              </div>
            )}

            {createdWorkerCreds && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1.5">
                <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                  <span>Sanitation Worker Access Created</span>
                </div>
                <div className="text-emerald-800">
                  {createdWorkerCreds.name} • {createdWorkerCreds.zone}
                </div>
                <div className="font-mono text-[11px] bg-white px-2.5 py-1.5 rounded-lg border border-emerald-200 text-slate-800 break-all">
                  Email: {createdWorkerCreds.email}
                  <br />
                  Password: {createdWorkerCreds.password}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(
                      `TN CleanSmart Sanitation Worker Login\nZone: ${createdWorkerCreds.zone}\nEmail: ${createdWorkerCreds.email}\nPassword: ${createdWorkerCreds.password}`
                    );
                    setToast('Sanitation Worker login credentials copied!');
                  }}
                  className="inline-flex items-center gap-1 text-emerald-800 font-semibold hover:underline"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy Login Credentials
                </button>
              </div>
            )}

            <form onSubmit={handleCreateWorker} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Assigned Town Panchayat / Zone *
                </label>
                {isDindigulZoneOfficer ? (
                  <SearchableZoneSelect
                    value={newWorkerForm.zoneId || eoSelectedZoneId}
                    onChange={(zId) => {
                      setNewWorkerForm((p) => ({ ...p, zoneId: zId }));
                      setEoSelectedZoneId(zId);
                    }}
                    groups={dindigulSelectorGroups}
                    fallbackLabel={resolveWorkerZoneLabel(newWorkerForm.zoneId || eoSelectedZoneId)}
                    placeholder="Search Panchayat / Town / Block (EN or தமிழ்)..."
                    variant="form"
                  />
                ) : (
                  <div className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 break-words">
                    {user.zoneName || user.district} ({user.district})
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Sanitation Worker Name *
                </label>
                <input
                  type="text"
                  required
                  value={newWorkerForm.name}
                  onChange={(e) => setNewWorkerForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g., M. Selvam"
                  className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Login Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={newWorkerForm.email}
                    onChange={(e) => setNewWorkerForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="worker.zone@tn.gov.in"
                    className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Password *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    value={newWorkerForm.password}
                    onChange={(e) => setNewWorkerForm((p) => ({ ...p, password: e.target.value }))}
                    placeholder="Min 4 chars"
                    className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mobile Phone (Optional)
                </label>
                <input
                  type="tel"
                  value={newWorkerForm.phone}
                  onChange={(e) => setNewWorkerForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="9842111222"
                  className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={creatingWorker}
                className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-sm font-bold shadow-sm transition"
              >
                {creatingWorker ? 'Creating Worker Access...' : 'Create Worker Access'}
              </button>
            </form>
          </div>

          {/* Zone Sanitation Workers Directory */}
          <div className="lg:col-span-3 min-w-0 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-3">
            <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                {isDindigulZoneOfficer ? activeEoZoneLabel : user.zoneName || user.district} Sanitation Workers ({zoneWorkers.length})
              </span>
            </h3>

            {zoneWorkers.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No sanitation workers registered in this zone yet. Use the form to create worker login access.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {zoneWorkers.map((w) => (
                  <div key={w.id} className="py-3 text-xs space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900 text-sm break-words">{w.name}</span>
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-semibold text-[11px]">
                            Sanitation Worker
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-semibold text-[11px]">
                            {w.activeTasks || 0} active
                          </span>
                        </div>
                        <div className="text-slate-600 break-words">{w.zoneName}</div>
                        <div className="font-mono text-[11px] text-slate-500 break-all">
                          Login: {w.email}
                          {w.phone ? ` • 📞 ${w.phone}` : ''}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditWorker(w)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-semibold"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>

                        {!w.demoKey && (
                          <button
                            type="button"
                            onClick={() => handleRemoveWorker(w.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-semibold"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        )}
                      </div>
                    </div>

                    {editingWorkerId === w.id && (
                      <form
                        onSubmit={handleSaveEditWorker}
                        className="p-3.5 rounded-xl bg-slate-50 border border-amber-200 space-y-3"
                      >
                        <div className="text-xs font-bold text-amber-900">
                          Edit Sanitation Worker Account
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            required
                            value={editWorkerForm.name}
                            onChange={(e) =>
                              setEditWorkerForm((p) => ({ ...p, name: e.target.value }))
                            }
                            placeholder="Worker Name"
                            className="w-full min-w-0 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                          />
                          <input
                            type="email"
                            required
                            value={editWorkerForm.email}
                            onChange={(e) =>
                              setEditWorkerForm((p) => ({ ...p, email: e.target.value }))
                            }
                            placeholder="Login Email"
                            className="w-full min-w-0 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                          />
                          <input
                            type="text"
                            value={editWorkerForm.password}
                            onChange={(e) =>
                              setEditWorkerForm((p) => ({ ...p, password: e.target.value }))
                            }
                            placeholder="New Password (optional)"
                            className="w-full min-w-0 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                          />
                          <input
                            type="tel"
                            value={editWorkerForm.phone}
                            onChange={(e) =>
                              setEditWorkerForm((p) => ({ ...p, phone: e.target.value }))
                            }
                            placeholder="Mobile Phone"
                            className="w-full min-w-0 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="submit"
                            disabled={savingEditWorker}
                            className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold"
                          >
                            {savingEditWorker ? 'Saving...' : 'Save Changes'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingWorkerId(null)}
                            className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'panchayats' && isDindigulScope && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Dindigul District — {dindigulTownPanchayats.length || 23} Town Panchayats (பேரூராட்சிகள்), 14 Blocks &amp; {dindigulVillageOptions.length || 308} Village Panchayats
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Shows all {dindigulTownPanchayats.length || 23} Town Panchayats (EO), 14 Panchayat Unions (Blocks), and {dindigulVillageOptions.length || 308} Village Panchayats with responsible authority.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={panchayatSearch}
                  onChange={(e) => setPanchayatSearch(e.target.value)}
                  placeholder="Search Town / Village Panchayat (EN or தமிழ்)..."
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs w-full sm:w-64"
                />
                <select
                  value={selectedTalukFilter}
                  onChange={(e) => setSelectedTalukFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-orange-200 text-xs bg-orange-50/50 text-orange-900 font-semibold w-full sm:w-auto"
                >
                  <option value="All">All 9 Taluks (23 TP)</option>
                  {(dindigulTaluks.length > 0
                    ? dindigulTaluks
                    : Array.from(new Set(dindigulTownPanchayats.map((tp) => tp.taluk))).map((t) => ({
                        en: `${t} Taluk`,
                        ta: '',
                        key: t,
                      }))
                  ).map((tlk, idx) => {
                    const key = tlk.en.replace(/\s+Taluk$/i, '');
                    const count = dindigulTownPanchayats.filter((tp) => tp.taluk === key).length;
                    return (
                      <option key={tlk.id || idx} value={key}>
                        {tlk.en} {tlk.ta ? `(${tlk.ta})` : ''} — {count} TP
                      </option>
                    );
                  })}
                </select>
                <select
                  value={selectedBlockFilter}
                  onChange={(e) => setSelectedBlockFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white w-full sm:w-auto"
                >
                  <option value="All">All Town Panchayats &amp; 14 Blocks</option>
                  {dindigulBlocks.map((b) => (
                    <option key={b.blockId} value={b.blockId}>
                      {b.en} ({b.ta}) — {b.panchayats.length}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {dindigulTownPanchayats.length > 0 && selectedBlockFilter === 'All' && (
            <div className="bg-white rounded-2xl border border-orange-200 p-4 sm:p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-orange-100 pb-2.5">
                <div>
                  <h4 className="font-bold text-sm text-slate-900">
                    Town Panchayats / பேரூராட்சிகள் ({dindigulTownPanchayats.length} across 9 Taluks) — Executive Officer (EO)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Official Dindigul 9 Taluks &amp; 23 Town Panchayats with Ward counts (15 / 18 Wards).
                  </p>
                </div>
                <span className="text-[11px] font-bold text-orange-800 bg-orange-50 border border-orange-200 px-2.5 py-1 rounded-full self-start">
                  Total: {dindigulTownPanchayats.reduce((sum, tp) => sum + (tp.wards || 15), 0)} Wards
                </span>
              </div>

              {(dindigulTaluks.length > 0
                ? dindigulTaluks.map((tlk) => ({
                    key: tlk.en.replace(/\s+Taluk$/i, ''),
                    en: tlk.en,
                    ta: tlk.ta,
                  }))
                : Array.from(new Set(dindigulTownPanchayats.map((tp) => tp.taluk))).map((t) => ({
                    key: t,
                    en: `${t} Taluk`,
                    ta: '',
                  }))
              )
                .filter((tlk) => selectedTalukFilter === 'All' || tlk.key === selectedTalukFilter)
                .map((tlk) => {
                  const q = panchayatSearch.trim().toLowerCase();
                  const talukTps = dindigulTownPanchayats.filter((tp) => {
                    if (tp.taluk !== tlk.key) return false;
                    if (!q) return true;
                    return (
                      tp.en.toLowerCase().includes(q) ||
                      (tp.shortEn || '').toLowerCase().includes(q) ||
                      tp.ta.includes(panchayatSearch.trim()) ||
                      (tp.taluk || '').toLowerCase().includes(q) ||
                      (tp.talukTa || '').includes(panchayatSearch.trim())
                    );
                  });
                  if (talukTps.length === 0) return null;

                  return (
                    <div key={tlk.key} className="space-y-2">
                      <div className="flex items-center justify-between gap-2 px-1">
                        <div className="text-xs font-extrabold text-slate-800">
                          {tlk.en}{' '}
                          {tlk.ta && (
                            <span className="font-semibold text-slate-500">({tlk.ta})</span>
                          )}
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {talukTps.length} Town {talukTps.length === 1 ? 'Panchayat' : 'Panchayats'}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {talukTps.map((tp) => {
                          const assignedOfficer = zoneOfficers.find(
                            (zo) =>
                              zo.zoneId === tp.zoneId ||
                              (zo.zoneName || '').toLowerCase().includes((tp.shortEn || tp.en).toLowerCase())
                          );
                          const tpReportCount = reports.filter(
                            (r) =>
                              r.zoneId === tp.zoneId ||
                              ((r.zoneName || '').toLowerCase().includes((tp.shortEn || tp.en).toLowerCase()) &&
                                !(r.zoneName || '').toLowerCase().includes('old '))
                          ).length;

                          return (
                            <div
                              key={tp.zoneId}
                              onClick={() => {
                                if (isDindigulZoneOfficer) {
                                  selectEoPanchayat(tp.zoneId, tp.name, 'map');
                                } else if (isStateAdmin) {
                                  setStateZoneFilter(tp.zoneId);
                                  setActiveTab('map');
                                  setToast(`Showing ${tp.name} — area & reports only`);
                                }
                              }}
                              className={`p-3 rounded-xl border text-xs flex flex-col justify-between gap-1.5 ${
                                isDindigulZoneOfficer || isStateAdmin
                                  ? 'cursor-pointer hover:border-orange-400 transition'
                                  : ''
                              } ${
                                eoSelectedZoneId === tp.zoneId ||
                                (isStateAdmin && stateZoneFilter === tp.zoneId)
                                  ? 'bg-orange-50 border-orange-400 ring-1 ring-orange-300'
                                  : tpReportCount > 0
                                  ? 'bg-red-50/70 border-red-200'
                                  : assignedOfficer
                                  ? 'bg-teal-50/60 border-teal-200'
                                  : 'bg-slate-50 border-slate-200'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="font-bold text-slate-900 break-words">
                                  {tp.en} <span className="font-normal text-slate-600">({tp.ta})</span>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <span className="px-1.5 py-0.5 rounded-full bg-orange-100 text-orange-800 font-bold text-[10px]">
                                    {tp.wards || 15} Wards
                                  </span>
                                  {tpReportCount > 0 && (
                                    <span className="px-1.5 py-0.5 rounded-full bg-red-600 text-white font-bold text-[10px]">
                                      {tpReportCount}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {tp.taluk} Taluk {tp.talukTa ? `(${tp.talukTa})` : ''}
                              </div>
                              <div className="text-[11px] font-medium text-teal-800 truncate">
                                {assignedOfficer
                                  ? `EO: ${assignedOfficer.name}`
                                  : `Responsible: ${tp.shortEn || tp.en} Town Panchayat (EO)`}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {dindigulBlocks
              .filter((b) => selectedBlockFilter === 'All' || b.blockId === selectedBlockFilter)
              .map((blk) => {
                const q = panchayatSearch.trim().toLowerCase();
                const blockMatches =
                  !q ||
                  blk.en.toLowerCase().includes(q) ||
                  blk.ta.includes(panchayatSearch.trim());
                const matchingVps = blockMatches
                  ? blk.panchayats
                  : blk.panchayats.filter(
                      (vp) =>
                        vp.en.toLowerCase().includes(q) ||
                        vp.ta.includes(panchayatSearch.trim())
                    );
                if (matchingVps.length === 0) return null;

                const blkSlug = blk.en
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, '-')
                  .replace(/(^-|-$)/g, '');

                const blockReports = reports.filter(
                  (r) =>
                    (r.panchayatUnion || '').toLowerCase().includes(blk.en.toLowerCase()) ||
                    r.zoneId === blk.blockId
                );

                return (
                  <div
                    key={blk.blockId}
                    className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3 min-w-0"
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-900 flex items-center gap-2 flex-wrap">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: blk.color }}
                          />
                          <span>
                            {blk.en} Block ({blk.ta})
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {blk.panchayats.length} Village Panchayats • Active/Total Complaints:{' '}
                          <span className="font-bold text-slate-800">{blockReports.length}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isDindigulZoneOfficer && (
                          <button
                            type="button"
                            onClick={() =>
                              selectEoPanchayat(
                                blk.blockId,
                                `${blk.en} Panchayat Union (${blk.ta})`,
                                'map'
                              )
                            }
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                              eoSelectedZoneId === blk.blockId
                                ? 'bg-orange-600 text-white border-orange-600'
                                : 'bg-orange-50 hover:bg-orange-100 text-orange-800 border-orange-200'
                            }`}
                          >
                            View {blk.en} Map &amp; Reports
                          </button>
                        )}
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold shrink-0">
                          {matchingVps.length} Panchayats
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-64 overflow-y-auto pr-1">
                      {matchingVps.map((vp) => {
                        const vpSlug = vp.en
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, '-')
                          .replace(/(^-|-$)/g, '');
                        const vpZoneId = `dgl-vp-${blkSlug}-${vpSlug}`;
                        const assignedOfficer = zoneOfficers.find(
                          (zo) =>
                            zo.zoneId === vpZoneId ||
                            (zo.zoneName || '').toLowerCase().includes(vp.en.toLowerCase())
                        );
                        const vpReportCount = reports.filter(
                          (r) =>
                            r.zoneId === vpZoneId ||
                            (r.zoneName || '').toLowerCase().includes(vp.en.toLowerCase())
                        ).length;

                        return (
                          <div
                            key={vpZoneId}
                            onClick={() => {
                              if (isDindigulZoneOfficer) {
                                selectEoPanchayat(
                                  vpZoneId,
                                  `${vp.en} Village Panchayat (${vp.ta})`,
                                  'queue'
                                );
                              }
                            }}
                            className={`px-2.5 py-2 rounded-xl border text-xs flex flex-col justify-between gap-1 ${
                              isDindigulZoneOfficer ? 'cursor-pointer hover:border-orange-400 transition' : ''
                            } ${
                              eoSelectedZoneId === vpZoneId
                                ? 'bg-orange-50 border-orange-400 ring-1 ring-orange-300'
                                : vpReportCount > 0
                                ? 'bg-red-50/70 border-red-200'
                                : assignedOfficer
                                ? 'bg-teal-50/60 border-teal-200'
                                : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <div className="font-semibold text-slate-900 break-words">
                              {vp.en}{' '}
                              <span className="text-slate-500 font-normal">({vp.ta})</span>
                            </div>
                            <div className="flex items-center justify-between gap-1 text-[10px]">
                              <span className="text-teal-800 font-medium truncate">
                                {assignedOfficer
                                  ? `EO: ${assignedOfficer.name}`
                                  : `Responsible: ${vp.en} Panchayat`}
                              </span>
                              {vpReportCount > 0 && (
                                <span className="px-1.5 py-0.5 rounded-full bg-red-600 text-white font-bold shrink-0">
                                  {vpReportCount}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      <TicketModal
        report={selectedReport}
        user={user}
        workers={workers}
        districtAdmins={districtAdmins}
        zoneOfficers={zoneOfficers}
        onClose={closeInspectModal}
        onUpdated={(updated) => {
          lastReportRef.current = updated;
          setSelectedReport(updated);
          loadAll();
        }}
        onOpenResolve={(r) => openResolveModal(r)}
      />

      <ResolveModal
        report={resolveTarget}
        onClose={closeResolveModal}
        onResolved={(_, msg) => {
          setToast(msg);
          loadAll();
        }}
      />
    </div>
  );
}
