import React, { useEffect, useState } from 'react';
import {
  X,
  MapPin,
  Navigation,
  UserCheck,
  CheckCircle2,
  Clock,
  Shield,
  Sparkles,
} from 'lucide-react';
import { apiFetch, assetUrl } from '../api';
import { formatDateTime } from '../utils/notify';

const STATUS_BADGE = {
  Pending: 'bg-red-100 text-red-800 border-red-200',
  Assigned: 'bg-amber-100 text-amber-800 border-amber-200',
  Resolved: 'bg-emerald-100 text-emerald-800 border-emerald-200',
};

export default function TicketModal({
  report,
  user,
  workers = [],
  districtAdmins = [],
  zoneOfficers = [],
  onClose,
  onUpdated,
  onOpenResolve,
}) {
  const isStateAdmin = user?.role === 'STATE_ADMIN';
  const isDistrictAdmin = user?.role === 'DISTRICT_ADMIN';
  const isExecutiveOfficer =
    user?.role === 'ZONE_OFFICER' &&
    ((user.officerSubRole || '').toLowerCase().includes('executive officer') ||
      /\beo\b/i.test(user.officerSubRole || ''));
  const canTrackLocation = user?.role === 'WORKER' || isExecutiveOfficer;
  const [selectedWorkerId, setSelectedWorkerId] = useState(report?.assignedWorkerId || '');
  const [selectedCollectorateId, setSelectedCollectorateId] = useState(
    report?.assignedDistrictAdminId || ''
  );
  const [selectedZoneOfficerId, setSelectedZoneOfficerId] = useState(
    report?.assignedOfficerId || ''
  );
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  const matchingCollectorates = report
    ? districtAdmins.filter((d) => d.district === report.district)
    : [];

  const exactZoneOfficers = report
    ? zoneOfficers.filter(
        (zo) =>
          zo.zoneId === report.zoneId ||
          (zo.zoneName &&
            report.zoneName &&
            zo.zoneName.toLowerCase() === report.zoneName.toLowerCase() &&
            String(zo.district || '').toLowerCase() === String(report.district || '').toLowerCase())
      )
    : [];
  const districtZoneOfficers = report
    ? zoneOfficers.filter(
        (zo) => String(zo.district || '').toLowerCase() === String(report.district || '').toLowerCase()
      )
    : [];
  const availableZoneOfficers =
    exactZoneOfficers.length > 0 ? exactZoneOfficers : districtZoneOfficers;

  useEffect(() => {
    setSelectedWorkerId(report?.assignedWorkerId || '');
    const defaultDistAdmin =
      report?.assignedDistrictAdminId ||
      (report ? districtAdmins.find((d) => d.district === report.district)?.id || '' : '');
    setSelectedCollectorateId(defaultDistAdmin);
    const defaultZoneOfficer =
      report?.assignedOfficerId || exactZoneOfficers[0]?.id || '';
    setSelectedZoneOfficerId(defaultZoneOfficer);
    setFeedback('');
  }, [
    report?.id,
    report?.assignedWorkerId,
    report?.assignedDistrictAdminId,
    report?.assignedOfficerId,
    report?.district,
    report?.zoneId,
    districtAdmins,
    zoneOfficers,
  ]);

  if (!report) return null;

  const zoneWorkers = workers.filter((w) => w.zoneId === report.zoneId);
  const availableWorkers =
    zoneWorkers.length > 0
      ? zoneWorkers
      : workers.filter((w) => w.district === report.district);

  const canAssign =
    user &&
    ['ZONE_OFFICER', 'DISTRICT_ADMIN', 'STATE_ADMIN'].includes(user.role) &&
    report.status !== 'Resolved';

  const canResolve =
    user &&
    user.role === 'WORKER' &&
    report.status !== 'Resolved';

  async function handleAssign() {
    if (isStateAdmin) {
      if (!selectedCollectorateId) return;
      setBusy(true);
      setFeedback('');
      try {
        const res = await apiFetch(`/api/reports/${report.id}/assign`, {
          method: 'PATCH',
          body: JSON.stringify({ districtAdminId: Number(selectedCollectorateId) }),
        });
        setFeedback(res.message);
        if (onUpdated) onUpdated(res.report);
      } catch (err) {
        setFeedback(err.message);
      } finally {
        setBusy(false);
      }
      return;
    }

    if (isDistrictAdmin) {
      if (!selectedZoneOfficerId) return;
      setBusy(true);
      setFeedback('');
      try {
        const res = await apiFetch(`/api/reports/${report.id}/assign`, {
          method: 'PATCH',
          body: JSON.stringify({ zoneOfficerId: Number(selectedZoneOfficerId) }),
        });
        setFeedback(res.message);
        if (onUpdated) onUpdated(res.report);
      } catch (err) {
        setFeedback(err.message);
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!selectedWorkerId) return;
    setBusy(true);
    setFeedback('');
    try {
      const res = await apiFetch(`/api/reports/${report.id}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ workerId: Number(selectedWorkerId) }),
      });
      setFeedback(res.message);
      if (onUpdated) onUpdated(res.report);
    } catch (err) {
      setFeedback(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4"
    >
      <div className="bg-white w-full sm:max-w-2xl rounded-2xl shadow-2xl max-h-[86dvh] flex flex-col overflow-hidden">
        <div className="shrink-0 bg-white px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono font-bold text-sm text-slate-900">
                {report.ticketCode}
              </span>
              <span
                className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${STATUS_BADGE[report.status]}`}
              >
                {report.status}
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">
                {report.category}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1 truncate">
              {report.zoneName} • {report.district} District
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="shrink-0 p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          <div className={`grid gap-3 ${report.afterPhotoUrl ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
              <div className="px-3 py-1.5 bg-red-50 border-b border-red-100 text-xs font-semibold text-red-800">
                Before Cleaning (Citizen Capture)
              </div>
              <img
                src={assetUrl(report.beforePhotoUrl)}
                alt="Garbage report before cleaning"
                className="w-full h-52 object-cover"
              />
            </div>

            {report.afterPhotoUrl && (
              <div className="rounded-xl overflow-hidden border border-emerald-200 bg-emerald-50/40">
                <div className="px-3 py-1.5 bg-emerald-50 border-b border-emerald-100 text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  After Cleaning (GPS Verified Proof)
                </div>
                <img
                  src={assetUrl(report.afterPhotoUrl)}
                  alt="Area after cleaning"
                  className="w-full h-52 object-cover"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-teal-600" />
                Location Details
              </div>
              <p className="text-slate-600 leading-relaxed">{report.address || report.areaName}</p>
              <p className="text-[11px] text-slate-600">
                Responsible Panchayat:{' '}
                <span className="font-semibold text-teal-800">{report.zoneName}</span> •{' '}
                {report.district} District
              </p>
              {report.panchayatUnion && (
                <p className="text-[11px] text-slate-500">
                  Block / Union: <span className="font-medium text-slate-700">{report.panchayatUnion}</span>
                </p>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-indigo-600" />
                Administrative Ownership
              </div>
              <p className="text-slate-600">
                Local Body: <span className="font-medium text-slate-900">{report.localBodyType}</span>
              </p>
              <p className="text-slate-600">
                Responsible Officer:{' '}
                <span className="font-medium text-slate-900">
                  {report.assignedOfficerName || 'Auto-Routed Officer'}
                </span>
              </p>
              {report.assignedDistrictCollectorate && (
                <p className="text-indigo-800 font-medium">
                  District Collectorate: {report.assignedDistrictCollectorate} ({report.assignedDistrictAdminName})
                </p>
              )}
              <p className="text-slate-600">
                Assigned Worker:{' '}
                <span className="font-medium text-slate-900">
                  {report.assignedWorkerName || 'Pending Assignment'}
                </span>
              </p>
              <p className="text-slate-500 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                Reported: {formatDateTime(report.createdAt)}
              </p>
              {report.assignedAt && (
                <p className="text-amber-700 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  Assigned: {formatDateTime(report.assignedAt)}
                </p>
              )}
              {report.resolvedAt && (
                <p className="text-emerald-700 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  Solved: {formatDateTime(report.resolvedAt)}
                </p>
              )}
            </div>
          </div>

          {report.description && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700">
              <span className="font-semibold text-slate-900">Citizen Note: </span>
              {report.description}
            </div>
          )}

          {report.workerNotes && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
              <span className="font-semibold">Sanitation Worker Note: </span>
              {report.workerNotes}
              {report.resolvedDistanceMeters != null && (
                <span className="block text-xs text-emerald-700 mt-1">
                  GPS Verification Distance from Spot: {report.resolvedDistanceMeters} meters
                </span>
              )}
            </div>
          )}

          {feedback && (
            <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-xs font-medium">
              {feedback}
            </div>
          )}

          {canAssign && (
            <div className="p-4 rounded-xl bg-sky-50 border border-sky-200 space-y-2.5">
              <div className="text-xs font-bold text-sky-900 uppercase tracking-wide flex items-center gap-1.5">
                <UserCheck className="w-4 h-4" />
                {isStateAdmin
                  ? 'Assign Task District Collectorate'
                  : isDistrictAdmin
                  ? 'Assign Task to Panchayat EO / Sanitary Inspector'
                  : 'Assign Task to Zone Sanitation Worker'}
              </div>
              {isStateAdmin ? (
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={selectedCollectorateId}
                    onChange={(e) => setSelectedCollectorateId(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-lg border border-sky-300 bg-white text-sm"
                  >
                    <option value="">
                      -- Select {report.district} District Collectorate --
                    </option>
                    {(matchingCollectorates.length > 0 ? matchingCollectorates : districtAdmins).map(
                      (d) => (
                        <option key={d.id} value={d.id}>
                          {d.zoneName} — {d.name}
                        </option>
                      )
                    )}
                  </select>
                  <button
                    onClick={handleAssign}
                    disabled={!selectedCollectorateId || busy}
                    className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-sm font-semibold"
                  >
                    {busy
                      ? 'Assigning & Notifying...'
                      : report.assignedDistrictAdminId
                      ? 'Re-Assign Collectorate'
                      : 'Assign District Collectorate'}
                  </button>
                </div>
              ) : isDistrictAdmin ? (
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={selectedZoneOfficerId}
                    onChange={(e) => setSelectedZoneOfficerId(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-sky-300 bg-white text-sm"
                  >
                    <option value="">
                      -- Select Panchayat EO / SI in {report.zoneName || report.district} --
                    </option>
                    {availableZoneOfficers.map((zo) => (
                      <option key={zo.id} value={zo.id}>
                        {zo.name} — {zo.officerSubRole} ({zo.zoneName})
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={handleAssign}
                    disabled={!selectedZoneOfficerId || busy}
                    className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-sm font-semibold"
                  >
                    {busy
                      ? 'Assigning & Notifying...'
                      : report.assignedOfficerId
                      ? 'Re-Assign EO / SI'
                      : 'Assign EO / SI'}
                  </button>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={selectedWorkerId}
                    onChange={(e) => setSelectedWorkerId(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-lg border border-sky-300 bg-white text-sm"
                  >
                    <option value="">
                      -- Select Sanitation Worker in {report.zoneName || report.district} --
                    </option>
                    {availableWorkers.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.activeTasks || 0} active)
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={handleAssign}
                    disabled={!selectedWorkerId || busy}
                    className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-sm font-semibold"
                  >
                    {busy ? 'Assigning...' : report.assignedWorkerId ? 'Re-Assign' : 'Assign Worker'}
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              {canTrackLocation && report.lat != null && report.lng != null && (
                <>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${report.lat},${report.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-sm"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    Track / Get Directions
                  </a>
                  <a
                    href={`https://www.openstreetmap.org/directions?to=${report.lat},${report.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold"
                  >
                    OSM Map
                  </a>
                </>
              )}
            </div>
            <div className="flex items-center gap-2 ml-auto">
              {canResolve && onOpenResolve && (
                <button
                  onClick={() => onOpenResolve(report)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Upload After-Cleaning Proof
                </button>
              )}
              <button
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
