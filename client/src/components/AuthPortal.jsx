import React, { useState } from 'react';
import {
  MapPin,
  ShieldCheck,
  UserCheck,
  Truck,
  Building2,
  Globe,
  Camera,
  ChevronDown,
  ChevronUp,
  LogIn,
  Sparkles,
} from 'lucide-react';
import { apiFetch, setToken } from '../api';

const PRIMARY_DEMO_ROLES = [
  {
    demoKey: 'citizen',
    title: 'Citizen (Public User)',
    subtitle: 'Report garbage with camera + live GPS & track status',
    badge: 'Tier 5 • Public',
    color: 'border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/80 text-emerald-900',
    iconBg: 'bg-emerald-600 text-white',
    icon: Camera,
  },
  {
    demoKey: 'eo_chinnalapatti',
    title: 'Executive Officer (EO)',
    subtitle: 'Executive Officer • Town Panchayat Jurisdiction',
    badge: 'Tier 3 • Zone EO',
    color: 'border-orange-200 bg-orange-50/70 hover:bg-orange-100/80 text-orange-950',
    iconBg: 'bg-orange-600 text-white',
    icon: UserCheck,
  },
  {
    demoKey: 'si_dindigul_central',
    title: 'Sanitary Inspector',
    subtitle: 'Municipal Corporation Zone • Assign Workers',
    badge: 'Tier 3 • Zone SI',
    color: 'border-sky-200 bg-sky-50/70 hover:bg-sky-100/80 text-sky-950',
    iconBg: 'bg-sky-600 text-white',
    icon: ShieldCheck,
  },
  {
    demoKey: 'worker_dindigul',
    title: 'Sanitation Worker',
    subtitle: 'View tasks, get map directions & upload After photo',
    badge: 'Tier 4 • Field Staff',
    color: 'border-amber-200 bg-amber-50/70 hover:bg-amber-100/80 text-amber-950',
    iconBg: 'bg-amber-600 text-white',
    icon: Truck,
  },
  {
    demoKey: 'district_dindigul',
    title: 'District Admin',
    subtitle: 'District Collectorate • Monitor all District EOs & SIs',
    badge: 'Tier 2 • District',
    color: 'border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100/80 text-indigo-950',
    iconBg: 'bg-indigo-600 text-white',
    icon: Building2,
  },
  {
    demoKey: 'state_admin',
    title: 'State Super Admin (Tamil Nadu)',
    subtitle: 'Commissionerate of Municipal Admin • State Analytics',
    badge: 'Tier 1 • State HQ',
    color: 'border-teal-200 bg-teal-50/70 hover:bg-teal-100/80 text-teal-950',
    iconBg: 'bg-teal-700 text-white',
    icon: Globe,
  },
];

const EXTRA_DEMO_ROLES = [
  { demoKey: 'si_dindigul_north', label: 'SI — Dindigul Corp North' },
  { demoKey: 'eo_thadikombu', label: 'EO — Thadikombu Town Panchayat' },
  { demoKey: 'si_madurai_central', label: 'SI — Madurai Corp Central' },
  { demoKey: 'si_chennai_z5', label: 'SI — Chennai Zone 5 (Royapuram)' },
  { demoKey: 'district_madurai', label: 'District Admin — Madurai' },
  { demoKey: 'district_chennai', label: 'District Admin — Chennai' },
];

export default function AuthPortal({ onLogin, onGuestCitizen }) {
  const [loadingKey, setLoadingKey] = useState(null);
  const [showMoreDemo, setShowMoreDemo] = useState(false);
  const [showManualLogin, setShowManualLogin] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  async function handleDemoLogin(demoKey) {
    setError('');
    setLoadingKey(demoKey);
    try {
      const data = await apiFetch('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ demoKey }),
      });
      setToken(data.token);
      onLogin(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingKey(null);
    }
  }

  async function handleManualSubmit(e) {
    e.preventDefault();
    setError('');
    setLoadingKey('manual');
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setToken(data.token);
      onLogin(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingKey(null);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl w-full mx-auto">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-semibold tracking-wide uppercase mb-4">
            <Sparkles className="w-3.5 h-3.5" />
            Zero-Sensor Crowdsourced Smart Sanitation • Tamil Nadu
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            TN CleanSmart Portal
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-300 max-w-2xl mx-auto">
            Location-Based Smart City Garbage Management powered by Live Citizen Photo Capture,
            OpenStreetMap Nominatim Geocoding, Turf.js Geo-Fencing &amp; CleanGreen-AI Spatial Hotspots.
          </p>
        </div>

        <div className="bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200/80">
          <div className="p-5 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-teal-600" />
                  One-Click Viva Demo Login
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Select any Tamil Nadu administrative tier or citizen role to explore the live workflow.
                </p>
              </div>
              <button
                onClick={onGuestCitizen}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold shadow-sm transition active:scale-[0.98]"
              >
                <Camera className="w-4 h-4" />
                Quick Guest Citizen Report
              </button>
            </div>

            {error && (
              <div className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 mt-6">
              {PRIMARY_DEMO_ROLES.map((item) => {
                const Icon = item.icon;
                const isBusy = loadingKey === item.demoKey;
                return (
                  <button
                    key={item.demoKey}
                    disabled={Boolean(loadingKey)}
                    onClick={() => handleDemoLogin(item.demoKey)}
                    className={`text-left p-4 rounded-xl border transition-all duration-150 flex flex-col justify-between gap-3 shadow-sm hover:shadow-md active:scale-[0.99] disabled:opacity-60 ${item.color}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className={`p-2.5 rounded-xl shadow-sm ${item.iconBg}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white/80 border border-black/5">
                        {item.badge}
                      </span>
                    </div>
                    <div>
                      <div className="font-bold text-sm sm:text-base leading-snug">
                        {isBusy ? 'Signing in...' : item.title}
                      </div>
                      <div className="text-xs opacity-80 mt-1 leading-relaxed">{item.subtitle}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowMoreDemo((s) => !s)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-teal-700"
              >
                {showMoreDemo ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                More Tamil Nadu District &amp; Zone Officers (Madurai, Chennai, Dindigul North, Thadikombu)
              </button>

              <button
                type="button"
                onClick={() => setShowManualLogin((s) => !s)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline"
              >
                <LogIn className="w-3.5 h-3.5" />
                {showManualLogin ? 'Hide Login Form' : 'District Admin / Officer Email Login'}
              </button>
            </div>

            {showMoreDemo && (
              <div className="mt-3 flex flex-wrap gap-2">
                {EXTRA_DEMO_ROLES.map((r) => (
                  <button
                    key={r.demoKey}
                    disabled={Boolean(loadingKey)}
                    onClick={() => handleDemoLogin(r.demoKey)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-teal-50 hover:text-teal-800 border border-slate-200 transition"
                  >
                    {loadingKey === r.demoKey ? 'Loading...' : r.label}
                  </button>
                ))}
              </div>
            )}

            {showManualLogin && (
              <form
                onSubmit={handleManualSubmit}
                className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
              >
                <div className="text-xs text-slate-600">
                  District Admins, EOs, Sanitary Inspectors &amp; Sanitation Workers created by higher officials can sign in here with their Email &amp; Password.
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="collector.salem@tn.gov.in"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Password
                    </label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={Boolean(loadingKey)}
                    className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition"
                  >
                    {loadingKey === 'manual' ? 'Authenticating...' : 'Sign In'}
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="bg-slate-50 px-5 py-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>Map: Leaflet + OpenStreetMap (11.1271° N, 78.6569° E)</span>
            <span>Geo-Fencing: Turf.js Point-in-Polygon + 15m Duplicate Check + DBSCAN &amp; MCLP</span>
          </div>
        </div>
      </div>
    </div>
  );
}
