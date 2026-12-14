import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Globe,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Navigation,
  ShieldCheck,
  Truck,
  UserCheck,
} from 'lucide-react';
import { apiFetch, setToken } from '../api';

const PRIMARY_DEMO_ROLES = [
  {
    demoKey: 'citizen',
    title: 'Citizen (Public User)',
    subtitle: 'Capture photo with live GPS and track cleanup status',
    tier: 'Public Access',
    accentBorder: 'border-l-emerald-600',
    iconColor: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    icon: Camera,
  },
  {
    demoKey: 'eo_chinnalapatti',
    title: 'Executive Officer (EO)',
    subtitle: 'Town Panchayat ward queue, alerts, and worker dispatch',
    tier: 'Tier 3 • Town Panchayat',
    accentBorder: 'border-l-amber-600',
    iconColor: 'text-amber-700 bg-amber-50 border-amber-200',
    icon: UserCheck,
  },
  {
    demoKey: 'si_dindigul_central',
    title: 'Sanitary Inspector (SI)',
    subtitle: 'Municipal Corporation zone queue and field oversight',
    tier: 'Tier 3 • Corporation',
    accentBorder: 'border-l-sky-600',
    iconColor: 'text-sky-700 bg-sky-50 border-sky-200',
    icon: ShieldCheck,
  },
  {
    demoKey: 'worker_dindigul',
    title: 'Sanitation Worker',
    subtitle: 'Navigate to spot via map and upload cleaning photo proof',
    tier: 'Tier 4 • Field Staff',
    accentBorder: 'border-l-teal-600',
    iconColor: 'text-teal-700 bg-teal-50 border-teal-200',
    icon: Truck,
  },
  {
    demoKey: 'district_dindigul',
    title: 'District Admin',
    subtitle: 'District Collectorate oversight across EOs, SIs, and blocks',
    tier: 'Tier 2 • Collectorate',
    accentBorder: 'border-l-slate-700',
    iconColor: 'text-slate-700 bg-slate-100 border-slate-200',
    icon: Building2,
  },
  {
    demoKey: 'state_admin',
    title: 'State Super Admin',
    subtitle: 'Tamil Nadu Commissionerate map, analytics, and escalation',
    tier: 'Tier 1 • State CMA',
    accentBorder: 'border-l-emerald-800',
    iconColor: 'text-emerald-900 bg-emerald-50 border-emerald-200',
    icon: Globe,
  },
];

const EXTRA_DEMO_ROLES = [
  { demoKey: 'si_dindigul_north', label: 'SI — Dindigul Corp North' },
  { demoKey: 'eo_thadikombu', label: 'EO — Thadicombu Town Panchayat' },
  { demoKey: 'si_madurai_central', label: 'SI — Madurai Corp Central' },
  { demoKey: 'si_chennai_z5', label: 'SI — Chennai Zone 5 (Royapuram)' },
  { demoKey: 'district_madurai', label: 'District Admin — Madurai' },
  { demoKey: 'district_chennai', label: 'District Admin — Chennai' },
];

const PIPELINE_STEPS = [
  {
    step: '01',
    title: 'Live Photo + GPS Lock',
    detail: 'Citizen snaps waste on location with real-time coordinates or selects their Panchayat.',
    icon: Camera,
  },
  {
    step: '02',
    title: 'Geo-Fenced Auto-Routing',
    detail: 'Turf.js and Nominatim detect the District, Taluk, and local body with 15m duplicate merge.',
    icon: Navigation,
  },
  {
    step: '03',
    title: 'Instant Officer & Worker Alert',
    detail: 'Routes directly to the responsible Panchayat EO/SI, Sanitation Worker, and Collectorate.',
    icon: ShieldCheck,
  },
  {
    step: '04',
    title: 'Photo-Verified Resolution',
    detail: 'Worker uploads an After-Cleaning photo with live GPS to close the ticket.',
    icon: CheckCircle2,
  },
];

const GOVERNANCE_TIERS = [
  {
    tier: 'Tier 01',
    role: 'State Super Admin (CMA)',
    scope: 'All Tamil Nadu Districts',
    summary: 'Monitors state-wide complaint resolution rates, hotspot clusters, and Collectorate escalations.',
  },
  {
    tier: 'Tier 02',
    role: 'District Admin (Collectorate)',
    scope: 'District Collector / PO',
    summary: 'Supervises EOs and Sanitary Inspectors across every Corporation, Municipality, and Town Panchayat.',
  },
  {
    tier: 'Tier 03',
    role: 'Executive Officer / Sanitary Inspector',
    scope: 'Zone / Town Panchayat Boundary',
    summary: 'Receives live geo-fenced citizen complaints, inspects photos, and manages local field workers.',
  },
  {
    tier: 'Tier 04',
    role: 'Field Sanitation Worker',
    scope: 'Panchayat & Ward Spot Cleanup',
    summary: 'Receives instant mobile task alerts, navigates to exact spot coordinates, and uploads proof photos.',
  },
];

export default function AuthPortal({ onLogin, onGuestCitizen }) {
  const [authTab, setAuthTab] = useState('demo');
  const [loadingKey, setLoadingKey] = useState(null);
  const [showMoreDemo, setShowMoreDemo] = useState(false);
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
    <div className="min-h-screen bg-[#f6f8f7] text-slate-900 flex flex-col">
      {/* Top Civic Utility Header */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#0b2a24] text-white flex items-center justify-center shrink-0 shadow-sm">
              <MapPin className="w-4 h-4 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <div className="font-display font-extrabold text-sm sm:text-base tracking-tight text-slate-900 truncate">
                TN CleanSmart Portal
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                Tamil Nadu Municipal &amp; Panchayat Sanitation Grid
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setAuthTab('credentials')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition"
            >
              <KeyRound className="w-3.5 h-3.5 text-slate-600" />
              Official Sign In
            </button>
            <button
              type="button"
              onClick={onGuestCitizen}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl bg-[#0f766e] hover:bg-[#0d625b] active:scale-[0.98] text-white text-xs sm:text-sm font-semibold shadow-sm transition"
            >
              <Camera className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>Report Garbage</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Portal Stage */}
      <main className="flex-1">
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            {/* Left Column: Civic Value Proposition & Live Geo-Routing Flow */}
            <div className="lg:col-span-5 space-y-6 portal-enter">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-emerald-600" />
                  Zero-Sensor Public Sanitation Platform • Tamil Nadu
                </div>

                <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-extrabold text-slate-950 tracking-tight leading-[1.12]">
                  Geo-fenced garbage reporting for Tamil Nadu.
                </h1>

                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  Citizens capture live spot photos with device GPS. Complaints route automatically
                  to the exact Town Panchayat Executive Officer, Corporation Sanitary Inspector, and
                  Field Sanitation Worker.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onGuestCitizen}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0b2a24] hover:bg-[#123d35] active:scale-[0.98] text-white text-sm font-semibold shadow-sm transition"
                >
                  <Camera className="w-4 h-4 text-emerald-300" />
                  Report Garbage as Citizen
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setAuthTab('credentials')}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-sm font-semibold transition"
                >
                  <Lock className="w-4 h-4 text-slate-500" />
                  Officer Email Login
                </button>
              </div>

              {/* Compact Metrics Strip */}
              <div className="grid grid-cols-3 gap-3 pt-1">
                <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-3">
                  <div className="font-display text-lg sm:text-xl font-extrabold text-slate-900">
                    23 TP
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    9 Dindigul Taluks
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-3">
                  <div className="font-display text-lg sm:text-xl font-extrabold text-slate-900">
                    308 VP
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    14 Panchayat Unions
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-3">
                  <div className="font-display text-lg sm:text-xl font-extrabold text-emerald-700">
                    15m
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Duplicate Check
                  </div>
                </div>
              </div>

              {/* Live Workflow Diagram Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3.5 shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Automated Dispatch Pipeline
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                    Turf.js + OSM
                  </span>
                </div>

                <div className="space-y-3">
                  {PIPELINE_STEPS.map((item) => {
                    const StepIcon = item.icon;
                    return (
                      <div key={item.step} className="flex items-start gap-3">
                        <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 mt-0.5">
                          <StepIcon className="w-3.5 h-3.5 text-teal-700" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[10px] font-bold text-slate-400">
                              {item.step}
                            </span>
                            <span className="text-xs font-bold text-slate-900">{item.title}</span>
                          </div>
                          <p className="text-[11px] text-slate-500 leading-relaxed mt-0.5">
                            {item.detail}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Column: Role Access & Official Login Console */}
            <div className="lg:col-span-7 portal-enter">
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                {/* Console Header & Mode Switcher */}
                <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                      Portal Access &amp; Role Console
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Enter via one-click demonstration roles or official credentials.
                    </p>
                  </div>

                  <div className="inline-flex p-1 rounded-xl bg-slate-200/80 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('demo');
                        setError('');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                        authTab === 'demo'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Quick Role Access
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('credentials');
                        setError('');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                        authTab === 'credentials'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Email Sign In
                    </button>
                  </div>
                </div>

                <div className="p-5 sm:p-6">
                  {error && (
                    <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                      {error}
                    </div>
                  )}

                  {authTab === 'demo' ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {PRIMARY_DEMO_ROLES.map((item) => {
                          const Icon = item.icon;
                          const isBusy = loadingKey === item.demoKey;
                          return (
                            <button
                              key={item.demoKey}
                              type="button"
                              disabled={Boolean(loadingKey)}
                              onClick={() => handleDemoLogin(item.demoKey)}
                              className={`group text-left p-4 rounded-xl bg-white border border-slate-200 border-l-4 ${item.accentBorder} hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md active:translate-y-0 disabled:opacity-60 transition-all duration-150 flex flex-col justify-between gap-3`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className={`p-2 rounded-lg border ${item.iconColor}`}>
                                  <Icon className="w-4 h-4" />
                                </div>
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                                  {item.tier}
                                </span>
                              </div>

                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-sm text-slate-900 group-hover:text-teal-800 transition-colors">
                                    {isBusy ? 'Signing in...' : item.title}
                                  </span>
                                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-teal-700 group-hover:translate-x-0.5 transition-all shrink-0" />
                                </div>
                                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                  {item.subtitle}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      <div className="pt-3 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => setShowMoreDemo((s) => !s)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-teal-800 transition"
                        >
                          {showMoreDemo ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                          Additional Tamil Nadu Jurisdictions (Madurai, Chennai, Dindigul North, Thadicombu)
                        </button>

                        {showMoreDemo && (
                          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {EXTRA_DEMO_ROLES.map((r) => (
                              <button
                                key={r.demoKey}
                                type="button"
                                disabled={Boolean(loadingKey)}
                                onClick={() => handleDemoLogin(r.demoKey)}
                                className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium bg-slate-50 hover:bg-teal-50 hover:text-teal-900 border border-slate-200 transition text-left"
                              >
                                <span className="truncate">
                                  {loadingKey === r.demoKey ? 'Signing in...' : r.label}
                                </span>
                                <ArrowRight className="w-3 h-3 text-slate-400 shrink-0 ml-2" />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleManualSubmit} className="space-y-4">
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
                        Sign in using official credentials issued by the State Commissionerate,
                        District Collectorate, or Panchayat Executive Officer (District Admins, EOs,
                        Sanitary Inspectors, and Sanitation Workers).
                      </div>

                      <div className="space-y-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Official Email Address
                          </label>
                          <div className="relative">
                            <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="email"
                              required
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder="officer.zone@tn.gov.in"
                              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Password
                          </label>
                          <div className="relative">
                            <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="password"
                              required
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Enter your password"
                              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                        <button
                          type="submit"
                          disabled={Boolean(loadingKey)}
                          className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0b2a24] hover:bg-[#123d35] active:scale-[0.98] disabled:opacity-60 text-white text-sm font-semibold transition"
                        >
                          <KeyRound className="w-4 h-4 text-emerald-300" />
                          {loadingKey === 'manual' ? 'Signing In...' : 'Sign In to Console'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setAuthTab('demo')}
                          className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
                        >
                          Back to Demo Roles
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                <div className="px-5 sm:px-6 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>OpenStreetMap Leaflet (11.1271° N, 78.6569° E)</span>
                  <span>Turf.js Point-in-Polygon • DBSCAN Hotspots • MCLP Bins</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4-Tier Administrative Structure Strip */}
        <section className="bg-[#0b2a24] text-white border-t border-emerald-950">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-widest text-emerald-300">
                  Administrative Hierarchy
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold mt-1">
                  Four-tier Tamil Nadu local body governance
                </h2>
              </div>
              <p className="text-xs text-emerald-100/75 max-w-md">
                Every citizen report stays locked to its district collectorate, responsible panchayat or municipal zone, and assigned field crew.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {GOVERNANCE_TIERS.map((g) => (
                <div
                  key={g.tier}
                  className="rounded-xl bg-white/[0.06] border border-white/10 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono font-bold text-emerald-300">{g.tier}</span>
                    <span className="text-emerald-100/70">{g.scope}</span>
                  </div>
                  <div className="font-bold text-sm text-white">{g.role}</div>
                  <p className="text-xs text-emerald-100/80 leading-relaxed">{g.summary}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Clean Architectural Footer */}
      <footer className="bg-white border-t border-slate-200 py-4 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span className="font-medium text-slate-700">
            TN CleanSmart — Location-Based Smart Sanitation System
          </span>
          <span>Tamil Nadu Municipal Administration • Dindigul, Madurai, Chennai, Coimbatore &amp; Trichy</span>
        </div>
      </footer>
    </div>
  );
}
