import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  MapPin,
  X,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Video,
  ShieldAlert,
  Sparkles,
  Edit3,
  RotateCcw,
} from 'lucide-react';
import { apiFetch, getGuestToken } from '../api';

const CATEGORIES = [
  { id: 'Overflowing Bin', icon: '🗑️', desc: 'Full municipal bin spilling over' },
  { id: 'Road Dumping', icon: '🚧', desc: 'Illegal roadside garbage pile' },
  { id: 'Animals Dead', icon: '🐾', desc: 'Urgent dead animal carcass removal' },
  { id: 'Plastic Waste', icon: '🧴', desc: 'Single-use plastics / drain clog' },
];

const DEFAULT_TN_FALLBACK = { lat: 10.3638, lng: 77.9702, label: 'Dindigul Corp Central (Auto Fallback)' };

export default function ReportModal({ isOpen, onClose, onSubmitted, user }) {
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [captureSource, setCaptureSource] = useState('');
  const [coords, setCoords] = useState(null);
  const [gpsStatus, setGpsStatus] = useState('idle');
  const [gpsError, setGpsError] = useState('');
  const [geoInfo, setGeoInfo] = useState(null);
  const [detectingZone, setDetectingZone] = useState(false);

  const [manualOpen, setManualOpen] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [appliedManualPanchayat, setAppliedManualPanchayat] = useState('');
  const [appliedManualZoneId, setAppliedManualZoneId] = useState('');
  const [panchayatChoices, setPanchayatChoices] = useState([]);

  const [category, setCategory] = useState('Overflowing Bin');
  const [description, setDescription] = useState('');
  const [reporterName, setReporterName] = useState(user?.name || '');
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState(null);
  const [error, setError] = useState('');

  const [webcamOpen, setWebcamOpen] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  useEffect(() => {
    if (!isOpen) {
      stopWebcam();
    } else {
      captureLiveGps();
      if (panchayatChoices.length === 0) {
        Promise.all([
          apiFetch('/api/geo/dindigul-panchayats').catch(() => ({ townPanchayats: [], blocks: [] })),
          apiFetch('/api/geo/zones').catch(() => ({ features: [] })),
        ]).then(([dglRes, zonesRes]) => {
          const items = [];
          const seen = new Set();
          for (const tp of dglRes.townPanchayats || []) {
            if (!seen.has(tp.zoneId)) {
              seen.add(tp.zoneId);
              items.push({
                zoneId: tp.zoneId,
                label: tp.name,
                subLabel: `${tp.wards || 15} Wards • ${tp.taluk} Taluk (${tp.talukTa || ''})`,
                searchText: `${tp.en} ${tp.shortEn || ''} ${tp.ta} ${tp.taluk} ${tp.talukTa || ''} ${(tp.aliases || []).join(' ')}`,
              });
            }
          }
          for (const f of zonesRes.features || []) {
            const p = f.properties;
            if (p && !seen.has(p.zoneId)) {
              seen.add(p.zoneId);
              items.push({
                zoneId: p.zoneId,
                label: p.name,
                subLabel: `${p.district} District • ${p.localBodyType}`,
                searchText: `${p.name} ${p.district} ${p.localBodyType} ${p.wardRange || ''}`,
              });
            }
          }
          for (const blk of dglRes.blocks || []) {
            const blkSlug = blk.en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
            for (const vp of blk.panchayats || []) {
              const vpSlug = vp.en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
              const zId = `dgl-vp-${blkSlug}-${vpSlug}`;
              if (!seen.has(zId)) {
                seen.add(zId);
                items.push({
                  zoneId: zId,
                  label: `${vp.en} Village Panchayat (${vp.ta})`,
                  subLabel: `${blk.en} Block (${blk.ta})`,
                  searchText: `${vp.en} ${vp.ta} ${blk.en} ${blk.ta} village panchayat`,
                });
              }
            }
          }
          setPanchayatChoices(items);
        });
      }
    }
  }, [isOpen]);

  const filteredManualChoices = useMemo(() => {
    const q = manualInput.trim().toLowerCase();
    if (!q) return panchayatChoices.slice(0, 6);
    return panchayatChoices
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.searchText.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [manualInput, panchayatChoices]);

  function stopWebcam() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setWebcamOpen(false);
  }

  async function openWebcam() {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setWebcamOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 60);
    } catch {
      setError('Webcam not accessible on this device. Please use "Open Mobile Camera" button.');
    }
  }

  function snapFromWebcam() {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 800;
    canvas.height = video.videoHeight || 600;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `live-capture-${Date.now()}.jpg`, { type: 'image/jpeg' });
        setPhotoFile(file);
        setPhotoPreview(URL.createObjectURL(file));
        setCaptureSource('Live Camera Snap');
        stopWebcam();
        if (!coords) captureLiveGps();
      },
      'image/jpeg',
      0.88
    );
  }

  function handleFileCapture(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');

    const ageMs = Date.now() - file.lastModified;
    const isOldGallery = ageMs > 15 * 60 * 1000;
    setCaptureSource(isOldGallery ? 'File Selected (Old Gallery Photo Warning)' : 'Camera Capture (Fresh)');

    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
    if (!coords) captureLiveGps();
  }

  function captureLiveGps() {
    if (!navigator.geolocation) {
      setCoords({
        lat: DEFAULT_TN_FALLBACK.lat,
        lng: DEFAULT_TN_FALLBACK.lng,
        accuracy: 25,
        mode: 'auto-fallback',
      });
      setGpsStatus('locked');
      setGpsError('Browser GPS unavailable — automatically using fallback coordinates. You can type your Panchayat below.');
      runZoneDetection(DEFAULT_TN_FALLBACK.lat, DEFAULT_TN_FALLBACK.lng);
      return;
    }
    setGpsStatus('locating');
    setGpsError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setCoords({ lat, lng, accuracy: Math.round(pos.coords.accuracy || 10), mode: 'device-gps' });
        setGpsStatus('locked');
        runZoneDetection(lat, lng);
      },
      () => {
        setCoords({
          lat: DEFAULT_TN_FALLBACK.lat,
          lng: DEFAULT_TN_FALLBACK.lng,
          accuracy: 25,
          mode: 'auto-fallback',
        });
        setGpsStatus('locked');
        setGpsError('Device GPS blocked/unavailable — please type your Panchayat below if auto-detect is not your area.');
        runZoneDetection(DEFAULT_TN_FALLBACK.lat, DEFAULT_TN_FALLBACK.lng);
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 30000 }
    );
  }

  async function runZoneDetection(lat, lng, manualPanchayatText = appliedManualPanchayat, manualZone = appliedManualZoneId) {
    setDetectingZone(true);
    try {
      const info = await apiFetch('/api/geo/detect', {
        method: 'POST',
        body: JSON.stringify({
          lat,
          lng,
          manualPanchayat: manualPanchayatText || '',
          manualZoneId: manualZone || '',
        }),
      });
      setGeoInfo(info);
    } catch (err) {
      setError(err.message);
    } finally {
      setDetectingZone(false);
    }
  }

  function applyManualPanchayat(text, zoneId = '') {
    const cleanText = String(text || '').trim();
    if (!cleanText && !zoneId) return;
    setAppliedManualPanchayat(cleanText);
    setAppliedManualZoneId(zoneId);
    setManualInput(cleanText);
    if (coords) {
      runZoneDetection(coords.lat, coords.lng, cleanText, zoneId);
    }
  }

  function clearManualPanchayat() {
    setAppliedManualPanchayat('');
    setAppliedManualZoneId('');
    setManualInput('');
    setManualOpen(false);
    if (coords) {
      runZoneDetection(coords.lat, coords.lng, '', '');
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!photoFile) {
      setError('Please capture a live photo of the garbage spot first.');
      return;
    }
    if (!coords) {
      setError('Live GPS coordinates are required.');
      return;
    }

    const effectiveManualPanchayat =
      appliedManualPanchayat || (manualOpen ? manualInput.trim() : '');
    const effectiveManualZoneId = appliedManualZoneId || '';

    setSubmitting(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('beforePhoto', photoFile);
      formData.append('lat', String(coords.lat));
      formData.append('lng', String(coords.lng));
      formData.append('category', category);
      formData.append('description', description);
      formData.append('reportedByName', reporterName || user?.name || 'Public Citizen');
      formData.append('guestToken', getGuestToken());
      if (effectiveManualPanchayat) {
        formData.append('manualPanchayat', effectiveManualPanchayat);
      }
      if (effectiveManualZoneId) {
        formData.append('manualZoneId', effectiveManualZoneId);
      }

      const res = await apiFetch('/api/reports', {
        method: 'POST',
        body: formData,
      });

      setSubmitResult(res);
      if (onSubmitted) onSubmitted(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function resetAndClose() {
    setPhotoFile(null);
    setPhotoPreview('');
    setCoords(null);
    setGeoInfo(null);
    setSubmitResult(null);
    setError('');
    setDescription('');
    setGpsStatus('idle');
    setManualOpen(false);
    setManualInput('');
    setAppliedManualPanchayat('');
    setAppliedManualZoneId('');
    stopWebcam();
    onClose();
  }

  if (!isOpen) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) resetAndClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4"
    >
      <div className="bg-white w-full sm:max-w-xl rounded-2xl shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden">
        <div className="shrink-0 bg-white px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <Camera className="w-5 h-5 text-teal-600 shrink-0" />
              <span className="truncate">Report Garbage (Live Photo + GPS)</span>
            </h2>
            <p className="text-xs text-slate-500">
              Auto-routed to your Tamil Nadu EO / Sanitary Inspector via Geo-Fencing
            </p>
          </div>
          <button
            onClick={resetAndClose}
            aria-label="Close modal"
            className="shrink-0 p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
        {submitResult ? (
          <div className="p-6 text-center space-y-4">
            <div
              className={`w-14 h-14 mx-auto rounded-full flex items-center justify-center ${
                submitResult.duplicate ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {submitResult.duplicate ? (
                <AlertTriangle className="w-7 h-7" />
              ) : (
                <CheckCircle2 className="w-7 h-7" />
              )}
            </div>

            <div>
              <h3 className="text-lg font-bold text-slate-900">
                {submitResult.duplicate
                  ? 'Duplicate Report Merged & Upvoted!'
                  : 'Complaint Auto-Routed Successfully!'}
              </h3>
              <p className="text-sm text-slate-600 mt-1">{submitResult.message}</p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-left text-xs space-y-1.5">
              <div>
                <span className="font-semibold">Ticket Code:</span>{' '}
                <span className="font-mono font-bold text-teal-700">
                  {submitResult.report.ticketCode}
                </span>
              </div>
              <div>
                <span className="font-semibold">District &amp; Panchayat / Zone:</span>{' '}
                {submitResult.report.district} • {submitResult.report.zoneName}
              </div>
              {submitResult.report.panchayatUnion && (
                <div>
                  <span className="font-semibold">Panchayat Union (Block):</span>{' '}
                  {submitResult.report.panchayatUnion}
                </div>
              )}
              {submitResult.report.address && (
                <div className="break-words">
                  <span className="font-semibold">Tracked Address:</span>{' '}
                  {submitResult.report.address}
                </div>
              )}
              <div>
                <span className="font-semibold">Notified &amp; Routed To:</span>{' '}
                {submitResult.report.assignedOfficerName || `${submitResult.report.zoneName} EO`}
                {submitResult.report.assignedWorkerName
                  ? `, Worker: ${submitResult.report.assignedWorkerName}`
                  : `, ${submitResult.report.zoneName} Sanitation Worker(s)`}{' '}
                &amp;{' '}
                {submitResult.report.assignedDistrictCollectorate ||
                  `${submitResult.report.district} District Admin`}
              </div>
            </div>

            <button
              onClick={resetAndClose}
              className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm"
            >
              Done &amp; View on Map
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                {error}
              </div>
            )}

            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-700">
                1. Capture Live Garbage Photo
              </label>

              {!webcamOpen ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="cursor-pointer flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold shadow-sm transition">
                    <Camera className="w-4 h-4" />
                    <span>Open Mobile Camera</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleFileCapture}
                      className="hidden"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={openWebcam}
                    className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold border border-slate-200 transition"
                  >
                    <Video className="w-4 h-4 text-teal-700" />
                    Live Webcam Snap
                  </button>
                </div>
              ) : (
                <div className="rounded-xl overflow-hidden border border-slate-300 bg-black space-y-2 p-2">
                  <video ref={videoRef} autoPlay playsInline className="w-full h-52 object-cover rounded-lg" />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={snapFromWebcam}
                      className="flex-1 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                    >
                      Snap Photo &amp; Lock GPS
                    </button>
                    <button
                      type="button"
                      onClick={stopWebcam}
                      className="px-4 py-2 rounded-lg bg-slate-700 text-white text-xs font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {photoPreview && (
                <div className="relative rounded-xl overflow-hidden border border-slate-200">
                  <img src={photoPreview} alt="Captured garbage" className="w-full h-44 object-cover" />
                  <span
                    className={`absolute bottom-2 left-2 px-2.5 py-1 rounded-full text-[11px] font-semibold backdrop-blur ${
                      captureSource.includes('Warning')
                        ? 'bg-amber-900/80 text-amber-100'
                        : 'bg-emerald-900/80 text-emerald-100'
                    }`}
                  >
                    {captureSource}
                  </span>
                </div>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-teal-600" />
                  2. Real-Time GPS &amp; Zone Auto-Routing
                </span>
                <button
                  type="button"
                  onClick={captureLiveGps}
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  {gpsStatus === 'locating' ? 'Locking GPS...' : 'Refresh Device GPS'}
                </button>
              </div>

              {gpsStatus === 'locating' && (
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                  Acquiring live device coordinates...
                </div>
              )}

              {gpsError && (
                <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">
                  {gpsError}
                </div>
              )}

              {coords && (
                <div className="text-xs font-mono text-slate-700 bg-white px-3 py-2 rounded-lg border border-slate-200 flex items-center justify-between">
                  <span>
                    {coords.lat.toFixed(5)}° N, {coords.lng.toFixed(5)}° E
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-teal-50 text-teal-700 font-sans font-semibold">
                    {coords.mode === 'device-gps' ? 'Live Device GPS' : 'Auto GPS Ready'}
                  </span>
                </div>
              )}

              {detectingZone && (
                <div className="flex items-center gap-2 text-xs text-teal-700">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Running Nominatim Reverse Geocoding + Turf.js Point-in-Polygon...
                </div>
              )}

              {geoInfo && (
                <div className="space-y-2">
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs space-y-1">
                    <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {appliedManualPanchayat ? 'Citizen Selected Panchayat:' : 'Auto-Detected:'}{' '}
                        {geoInfo.district} District • {geoInfo.zoneName}
                      </span>
                    </div>
                    {geoInfo.panchayatUnion && (
                      <div className="text-emerald-900 font-semibold">
                        Block / Union: {geoInfo.panchayatUnion}
                      </div>
                    )}
                    <div className="text-emerald-800 break-words">
                      Address: {geoInfo.address}
                    </div>
                    <div className="text-emerald-900 font-medium break-words">
                      Notifies &amp; Sends Report Directly To:{' '}
                      {geoInfo.assignedOfficer
                        ? `${geoInfo.assignedOfficer.name} (${geoInfo.zoneName})`
                        : `${geoInfo.zoneName} EO`}
                      {geoInfo.assignedWorkers?.length > 0
                        ? `, Worker: ${geoInfo.assignedWorkers.map((w) => w.name).join(', ')}`
                        : `, ${geoInfo.zoneName} Sanitation Worker(s)`}{' '}
                      &amp;{' '}
                      {geoInfo.assignedDistrictAdmin
                        ? geoInfo.assignedDistrictAdmin.zoneName
                        : `${geoInfo.district} District Admin`}
                    </div>
                  </div>

                  {geoInfo.nearbyDuplicate && (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <strong>Duplicate Detected ({geoInfo.nearbyDuplicate.distanceMeters}m away):</strong>{' '}
                        Active ticket <span className="font-mono font-bold">{geoInfo.nearbyDuplicate.ticketCode}</span>{' '}
                        already exists here. Submitting will upvote &amp; merge into that ticket instead of creating a duplicate!
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="pt-1 border-t border-slate-200/80 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setManualOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 hover:text-teal-900"
                  >
                    <Edit3 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {manualOpen || appliedManualPanchayat
                        ? 'Enter / Change Panchayat Manually'
                        : "Wrong Panchayat or Auto-Detect Failed? Type Your Panchayat"}
                    </span>
                  </button>
                  {appliedManualPanchayat && (
                    <button
                      type="button"
                      onClick={clearManualPanchayat}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 underline"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Use Auto-Detect
                    </button>
                  )}
                </div>

                {(manualOpen || appliedManualPanchayat) && (
                  <div className="bg-white rounded-xl border border-teal-200 p-3 space-y-2">
                    <label className="block text-[11px] font-bold text-slate-700">
                      Which Panchayat / Town Panchayat is this place under? (Type EN or தமிழ்)
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={manualInput}
                        onChange={(e) => {
                          setManualInput(e.target.value);
                          if (appliedManualZoneId) setAppliedManualZoneId('');
                          if (appliedManualPanchayat) setAppliedManualPanchayat('');
                        }}
                        placeholder="e.g., Batlagundu, Chinnalapatti, அல்லது பட்டிவீரன்பட்டி..."
                        className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                      <button
                        type="button"
                        onClick={() => applyManualPanchayat(manualInput, '')}
                        disabled={!manualInput.trim()}
                        className="px-3 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-bold shrink-0"
                      >
                        Apply Panchayat
                      </button>
                    </div>

                    {filteredManualChoices.length > 0 && (
                      <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50/70">
                        {filteredManualChoices.map((choice) => (
                          <button
                            key={choice.zoneId}
                            type="button"
                            onClick={() => applyManualPanchayat(choice.label, choice.zoneId)}
                            className={`w-full text-left px-3 py-2 text-xs hover:bg-teal-50 transition ${
                              appliedManualZoneId === choice.zoneId ? 'bg-teal-100/80 font-bold text-teal-950' : 'text-slate-800'
                            }`}
                          >
                            <div className="font-semibold truncate">{choice.label}</div>
                            <div className="text-[10px] text-slate-500 truncate">{choice.subLabel}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-700">
                3. Select Waste Category
              </label>
              <div className="grid grid-cols-2 gap-2">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategory(c.id)}
                    className={`p-2.5 rounded-xl border text-left transition ${
                      category === c.id
                        ? 'border-teal-600 bg-teal-50 ring-1 ring-teal-600'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-semibold text-xs text-slate-900">
                      {c.icon} {c.id}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{c.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {!user && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Your Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={reporterName}
                    onChange={(e) => setReporterName(e.target.value)}
                    placeholder="Public Citizen"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              )}
              <div className={!user ? '' : 'sm:col-span-2'}>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Landmark / Description (Optional)
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g., Opposite Govt Hospital gate, near street light"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !photoFile || !coords}
              className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold text-sm shadow-sm transition flex items-center justify-center gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {submitting
                ? 'Routing via Geo-Fence...'
                : geoInfo?.nearbyDuplicate
                ? 'Merge & Upvote Existing Report'
                : 'Submit & Auto-Route Report'}
            </button>
          </form>
        )}
        </div>
      </div>
    </div>
  );
}
