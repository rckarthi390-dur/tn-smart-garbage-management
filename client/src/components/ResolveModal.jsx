import React, { useRef, useState } from 'react';
import { Camera, CheckCircle2, Loader2, MapPin, Video, X } from 'lucide-react';
import { apiFetch } from '../api';

export default function ResolveModal({ report, onClose, onResolved }) {
  const [afterFile, setAfterFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [coords, setCoords] = useState(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [workerNotes, setWorkerNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [webcamOpen, setWebcamOpen] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  if (!report) return null;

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
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 60);
    } catch {
      setError('Webcam unavailable. Please use "Capture After Photo".');
    }
  }

  function snapWebcam() {
    const v = videoRef.current;
    if (!v) return;
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth || 800;
    canvas.height = v.videoHeight || 600;
    canvas.getContext('2d').drawImage(v, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const f = new File([blob], `after-clean-${Date.now()}.jpg`, { type: 'image/jpeg' });
        setAfterFile(f);
        setPreview(URL.createObjectURL(f));
        stopWebcam();
        grabGps();
      },
      'image/jpeg',
      0.88
    );
  }

  function handleFileChange(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    setAfterFile(f);
    setPreview(URL.createObjectURL(f));
    grabGps();
  }

  function grabGps() {
    if (!navigator.geolocation) {
      setCoords({ lat: report.lat + 0.00003, lng: report.lng + 0.00002, mode: 'simulated' });
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude, mode: 'device-gps' });
        setGpsLoading(false);
      },
      () => {
        setGpsLoading(false);
        setError('Could not lock device GPS. Click "Verify On-Site GPS (Demo)" below if indoors.');
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  }

  function simulateOnSiteGps() {
    setError('');
    setCoords({
      lat: Number((report.lat + 0.00003).toFixed(6)),
      lng: Number((report.lng + 0.00002).toFixed(6)),
      mode: 'viva-onsite',
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!afterFile) {
      setError('Mandatory "After Cleaning" photo proof is required.');
      return;
    }
    if (!coords) {
      setError('Live GPS verification coordinates are required.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('afterPhoto', afterFile);
      formData.append('resolvedLat', String(coords.lat));
      formData.append('resolvedLng', String(coords.lng));
      formData.append('workerNotes', workerNotes);

      const res = await apiFetch(`/api/reports/${report.id}/resolve`, {
        method: 'PATCH',
        body: formData,
      });

      stopWebcam();
      if (onResolved) onResolved(res.report, res.message);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopWebcam();
          onClose();
        }
      }}
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4"
    >
      <div className="bg-white w-full sm:max-w-lg rounded-2xl shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden">
        <div className="shrink-0 bg-white px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-bold text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span className="truncate">Complete Task: {report.ticketCode}</span>
            </h3>
            <p className="text-xs text-slate-500 truncate">{report.areaName} • {report.zoneName}</p>
          </div>
          <button
            onClick={() => {
              stopWebcam();
              onClose();
            }}
            aria-label="Close modal"
            className="shrink-0 p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
              {error}
            </div>
          )}

          {!webcamOpen ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="cursor-pointer flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold">
                <Camera className="w-4 h-4" />
                Capture After Photo
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={openWebcam}
                className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold border border-slate-200"
              >
                <Video className="w-4 h-4 text-emerald-700" />
                Webcam Snap
              </button>
            </div>
          ) : (
            <div className="rounded-xl overflow-hidden bg-black p-2 space-y-2">
              <video ref={videoRef} autoPlay playsInline className="w-full h-48 object-cover rounded-lg" />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={snapWebcam}
                  className="flex-1 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                >
                  Snap Clean Spot Photo
                </button>
                <button
                  type="button"
                  onClick={stopWebcam}
                  className="px-4 py-2 rounded-lg bg-slate-700 text-white text-xs"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {preview && (
            <img
              src={preview}
              alt="After cleaning preview"
              className="w-full h-44 object-cover rounded-xl border border-emerald-200"
            />
          )}

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-emerald-600" />
                Worker GPS Verification
              </span>
              <button
                type="button"
                onClick={simulateOnSiteGps}
                className="text-teal-700 font-semibold hover:underline"
              >
                Verify On-Site GPS (Demo)
              </button>
            </div>

            {gpsLoading && (
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Capturing worker coordinates...
              </div>
            )}

            {coords && (
              <div className="text-xs font-mono bg-white px-3 py-2 rounded-lg border border-slate-200 text-slate-700">
                Verified Coords: {coords.lat.toFixed(5)}° N, {coords.lng.toFixed(5)}° E
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Cleaning Completion Note
            </label>
            <input
              type="text"
              value={workerNotes}
              onChange={(e) => setWorkerNotes(e.target.value)}
              placeholder="e.g., Waste cleared, bin emptied & bleaching powder applied"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !afterFile || !coords}
            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {submitting ? 'Verifying & Resolving...' : 'Submit Proof & Mark Resolved (Green Pin)'}
          </button>
        </form>
      </div>
    </div>
  );
}
