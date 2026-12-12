import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  Filter,
  Map as MapIcon,
  MapPin,
  RefreshCw,
  ThumbsUp,
} from 'lucide-react';
import { apiFetch, assetUrl, getGuestToken } from '../api';
import TamilNaduMap from './TamilNaduMap';
import ReportModal from './ReportModal';
import TicketModal from './TicketModal';

const STATUS_BADGE = {
  Pending: 'bg-red-100 text-red-800 border-red-200',
  Assigned: 'bg-amber-100 text-amber-800 border-amber-200',
  Resolved: 'bg-emerald-100 text-emerald-800 border-emerald-200',
};

export default function CitizenView({ user }) {
  const [activeTab, setActiveTab] = useState('my-reports');
  const [myReports, setMyReports] = useState([]);
  const [publicReports, setPublicReports] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [selectedDistrict, setSelectedDistrict] = useState('All');
  const [zonesGeoJson, setZonesGeoJson] = useState(null);

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [loading, setLoading] = useState(true);

  async function loadData() {
    setLoading(true);
    try {
      const guestToken = getGuestToken();
      const distQuery = selectedDistrict !== 'All' ? `&district=${encodeURIComponent(selectedDistrict)}` : '';
      const [mineRes, pubRes, distRes, zoneRes] = await Promise.all([
        apiFetch(`/api/reports?scope=mine&guestToken=${encodeURIComponent(guestToken)}`),
        apiFetch(`/api/reports?scope=public${distQuery}`),
        apiFetch('/api/geo/districts'),
        apiFetch(`/api/geo/zones?district=${encodeURIComponent(selectedDistrict)}`),
      ]);
      setMyReports(mineRes.reports || []);
      setPublicReports(pubRes.reports || []);
      setDistricts(distRes.districts || []);
      setZonesGeoJson(zoneRes);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [selectedDistrict, user?.id]);

  const mapCenter = useMemo(() => {
    if (selectedDistrict !== 'All') {
      const d = districts.find((x) => x.name === selectedDistrict);
      if (d) return { lat: d.center.lat, lng: d.center.lng, zoom: d.zoom || 12 };
    }
    return { lat: 11.1271, lng: 78.6569, zoom: 7 };
  }, [selectedDistrict, districts]);

  return (
    <div className="max-w-6xl mx-auto px-4 py-5 space-y-5">
      <div className="rounded-2xl bg-gradient-to-r from-teal-700 via-emerald-700 to-teal-800 text-white p-5 sm:p-6 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-200">
            Tamil Nadu Citizen Sanitation Portal
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold mt-1">
            Spot Garbage? Snap &amp; Auto-Route in 10 Seconds
          </h1>
          <p className="text-xs sm:text-sm text-teal-100 mt-1 max-w-xl">
            Zero sensors required. Capture a live photo with your phone GPS — our geo-fencing engine
            routes it straight to your local Executive Officer or Sanitary Inspector.
          </p>
        </div>

        <button
          onClick={() => setReportModalOpen(true)}
          className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-white hover:bg-emerald-50 text-teal-900 font-extrabold text-sm shadow-lg transition active:scale-[0.98] shrink-0"
        >
          <Camera className="w-5 h-5 text-teal-700" />
          Report Garbage
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-slate-200/75">
          <button
            onClick={() => setActiveTab('my-reports')}
            className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
              activeTab === 'my-reports' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            My Reports ({myReports.length})
          </button>
          <button
            onClick={() => setActiveTab('map')}
            className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
              activeTab === 'map' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            Tamil Nadu Live Map ({publicReports.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'map' && (
            <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-3 py-2">
              <Filter className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={selectedDistrict}
                onChange={(e) => setSelectedDistrict(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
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
          <button
            onClick={loadData}
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {activeTab === 'my-reports' && (
        <div className="space-y-4">
          {myReports.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
              <p className="text-sm text-slate-600">
                You haven&apos;t submitted any reports in this session yet.
              </p>
              <button
                onClick={() => setReportModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white text-xs font-bold"
              >
                <Camera className="w-4 h-4" /> Submit Your First Garbage Report
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myReports.map((r) => (
                <div
                  key={r.id}
                  onClick={() => setSelectedTicket(r)}
                  className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden cursor-pointer hover:shadow-md transition flex flex-col justify-between"
                >
                  <div className="grid grid-cols-2 gap-0.5 bg-slate-100">
                    <div className="relative">
                      <img
                        src={assetUrl(r.beforePhotoUrl)}
                        alt="Before"
                        className={`w-full h-36 object-cover ${!r.afterPhotoUrl ? 'col-span-2' : ''}`}
                      />
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] font-semibold">
                        Before
                      </span>
                    </div>
                    {r.afterPhotoUrl ? (
                      <div className="relative">
                        <img src={assetUrl(r.afterPhotoUrl)} alt="After" className="w-full h-36 object-cover" />
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-emerald-700/90 text-white text-[10px] font-semibold">
                          After Cleaning
                        </span>
                      </div>
                    ) : (
                      <div className="h-36 flex flex-col items-center justify-center bg-slate-50 text-slate-400 text-xs px-3 text-center">
                        <Clock className="w-5 h-5 mb-1" />
                        {r.status === 'Assigned'
                          ? 'Worker Assigned — Cleaning In Progress'
                          : 'Awaiting Worker Assignment'}
                      </div>
                    )}
                  </div>

                  <div className="p-4 space-y-2">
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
                      <span className="truncate">{r.areaName} • {r.district}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center justify-between pt-1 border-t border-slate-100">
                      <span className="truncate">Routed to: {r.zoneName}</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-teal-700 shrink-0">
                        <ThumbsUp className="w-3 h-3" /> {r.upvotes}
                      </span>
                    </div>
                    {r.status === 'Resolved' && (
                      <div className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Verified cleaned with worker photo proof!
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'map' && (
        <TamilNaduMap
          reports={publicReports}
          zonesGeoJson={zonesGeoJson}
          center={mapCenter}
          selectedDistrict={selectedDistrict}
          onSelectReport={(r) => setSelectedTicket(r)}
        />
      )}

      <ReportModal
        isOpen={reportModalOpen}
        user={user}
        onClose={() => setReportModalOpen(false)}
        onSubmitted={() => {
          loadData();
        }}
      />

      <TicketModal
        report={selectedTicket}
        user={user}
        onClose={() => setSelectedTicket(null)}
        onUpdated={(updated) => {
          setSelectedTicket(updated);
          loadData();
        }}
      />
    </div>
  );
}
