import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Building2,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Globe,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Navigation,
  ShieldCheck,
  TrendingUp,
  Truck,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { apiFetch, readSessionCache, setToken, writeSessionCache } from '../api';
import tnEmblemImg from '../assets/portal/tn-emblem.webp';
import roleCitizenImg from '../assets/portal/role-citizen.webp';
import roleEoImg from '../assets/portal/role-eo.webp';
import roleSiImg from '../assets/portal/role-si.webp';
import roleWorkerImg from '../assets/portal/role-worker.webp';
import roleDistrictImg from '../assets/portal/role-district.webp';
import roleStateImg from '../assets/portal/role-state.webp';

const PRIMARY_DEMO_ROLES = [
  {
    demoKey: 'citizen',
    title: 'Citizen (Public User)',
    subtitle: 'Capture photo with live GPS and track cleanup status',
    tier: 'Public Access',
    accentBorder: 'border-l-[#1f7a5c]',
    tierPill: 'bg-[#f6e8e3] text-[#9c4221]',
    iconColor: 'text-[#1f7a5c] bg-[#eaf5f0] border-[#cce6db]',
    avatar: roleCitizenImg,
    icon: Camera,
    desktopBadges: [MapPin, Camera],
  },
  {
    demoKey: 'eo_chinnalapatti',
    title: 'Executive Officer (EO)',
    subtitle: 'Town Panchayat ward queue, alerts, and worker dispatch',
    tier: 'Tier 3 • Town Panchayat',
    accentBorder: 'border-l-[#c85a32]',
    tierPill: 'bg-[#f6ece3] text-[#9c4221]',
    iconColor: 'text-[#c85a32] bg-[#fbf1ec] border-[#f0d8cc]',
    avatar: roleEoImg,
    icon: UserCheck,
    desktopBadges: [UserCheck, BarChart3],
  },
  {
    demoKey: 'si_dindigul_central',
    title: 'Sanitary Inspector (SI)',
    subtitle: 'Municipal Corporation zone queue and field oversight',
    tier: 'Tier 3 • Corporation',
    accentBorder: 'border-l-[#0369a1]',
    tierPill: 'bg-[#e8f2f8] text-[#075985]',
    iconColor: 'text-[#0369a1] bg-[#eff7fc] border-[#cce4f2]',
    avatar: roleSiImg,
    icon: ShieldCheck,
    desktopBadges: [ShieldCheck, ClipboardCheck],
  },
  {
    demoKey: 'worker_dindigul',
    title: 'Sanitation Worker',
    subtitle: 'Navigate to spot via map and upload cleaning photo proof',
    tier: 'Tier 4 • Field Staff',
    accentBorder: 'border-l-[#b45309]',
    tierPill: 'bg-[#f8efe3] text-[#92400e]',
    iconColor: 'text-[#b45309] bg-[#fdf6ec] border-[#f3dfc4]',
    avatar: roleWorkerImg,
    icon: Truck,
    desktopBadges: [Navigation, Wrench],
  },
  {
    demoKey: 'district_dindigul',
    title: 'District Admin',
    subtitle: 'District Collectorate oversight across EOs, SIs, and blocks',
    tier: 'Tier 2 • Collectorate',
    accentBorder: 'border-l-[#3f3f46]',
    tierPill: 'bg-[#f1efe9] text-[#3f3f46]',
    iconColor: 'text-[#3f3f46] bg-[#f4f3ef] border-[#e2dfd7]',
    avatar: roleDistrictImg,
    icon: Building2,
    desktopBadges: [Building2, TrendingUp],
  },
  {
    demoKey: 'state_admin',
    title: 'State Super Admin',
    subtitle: 'Tamil Nadu Commissionerate map, analytics, and escalation',
    tier: 'Tier 1 • State CMA',
    accentBorder: 'border-l-[#194532]',
    tierPill: 'bg-[#e7f1ec] text-[#194532]',
    iconColor: 'text-[#194532] bg-[#edf5f1] border-[#cde0d6]',
    avatar: roleStateImg,
    icon: Globe,
    desktopBadges: [Globe, ShieldCheck],
  },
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
    title: 'Auto Zone Routing',
    detail: 'Automatically detects the District, Taluk, and local body with 15m duplicate merge.',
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

function TamilNaduSanitationEmblem() {
  return (
    <svg
      viewBox="0 0 96 104"
      className="w-16 h-[72px] sm:w-20 sm:h-[88px] shrink-0"
      fill="none"
      aria-hidden="true"
    >
      {/* Simplified Tamil Nadu silhouette */}
      <path
        d="M52 8 L63 11 L74 19 L72 28 L76 37 L69 47 L67 56 L58 63 L52 72 L47 84 L41 95 L34 90 L30 79 L25 69 L19 60 L12 52 L17 42 L26 36 L30 27 L38 21 L44 13 Z"
        fill="#fdf8f3"
        stroke="#c85a32"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Location pin inside map */}
      <path
        d="M46 29 C39.9 29 35 33.9 35 40 C35 48.2 46 58 46 58 C46 58 57 48.2 57 40 C57 33.9 52.1 29 46 29 Z"
        fill="#f7e6de"
        stroke="#c85a32"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <circle cx="46" cy="40" r="3.8" fill="#c85a32" />
      {/* Clean broom accent */}
      <path
        d="M78 55 L64 70"
        stroke="#194532"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M61 68 L67 74 L59 86 L49 77 Z"
        fill="#eaf3ee"
        stroke="#194532"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <path
        d="M54 81 L57 77 M57 84 L60 80"
        stroke="#c85a32"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function AuthPortal({ onLogin, onGuestCitizen }) {
  const [authTab, setAuthTab] = useState('demo');
  const [loadingKey, setLoadingKey] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  // Pre-warm citizen demo session silently so clicking Citizen opens in 0ms
  useEffect(() => {
    const cached = readSessionCache('tn_clean_demo_auth_citizen');
    if (cached?.token && cached?.user) return;
    const t = setTimeout(() => {
      apiFetch('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ demoKey: 'citizen' }),
      })
        .then((data) => {
          if (data?.token && data?.user) {
            writeSessionCache('tn_clean_demo_auth_citizen', data);
          }
        })
        .catch(() => {});
    }, 150);
    return () => clearTimeout(t);
  }, []);

  async function handleDemoLogin(demoKey) {
    setError('');
    const cacheKey = `tn_clean_demo_auth_${demoKey}`;
    const cached = readSessionCache(cacheKey);
    if (cached?.token && cached?.user) {
      setToken(cached.token);
      onLogin(cached.user);
      return;
    }
    setLoadingKey(demoKey);
    try {
      const data = await apiFetch('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ demoKey }),
      });
      writeSessionCache(cacheKey, data);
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
    <div className="min-h-screen bg-[#f4efe6] text-[#1c1b18] flex flex-col">
      {/* Plain Top-Fixed Navbar */}
      <header className="sticky top-0 z-30 w-full bg-white border-b border-[#e6dfd3]">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-2.5 sm:py-3 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setAuthTab('demo');
              setError('');
              window.location.hash = '#/';
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            title="Main Page"
            className="flex items-center gap-3 min-w-0 text-left hover:opacity-85 transition cursor-pointer"
          >
            <img
              src={tnEmblemImg}
              alt="Tamil Nadu Civic Emblem"
              width={44}
              height={44}
              decoding="sync"
              fetchPriority="high"
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full object-cover border border-[#e6dfd3] bg-white shrink-0 shadow-sm"
            />
            <div className="min-w-0">
              <div className="font-display font-extrabold text-sm sm:text-base tracking-tight text-[#1a1917] truncate">
                TN CleanSmart Portal
              </div>
              <div className="text-[11px] text-[#666057] leading-tight line-clamp-2 sm:truncate">
                Tamil Nadu Municipal &amp; Panchayat Administration
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setAuthTab('credentials')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#ddd5c7] bg-[#faf7f2] hover:bg-[#f2ece1] text-[#2a2723] text-xs font-semibold transition"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#5c564e]" />
              Official Sign In
            </button>
            <button
              type="button"
              onClick={onGuestCitizen}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-xl bg-[#194532] hover:bg-[#133627] active:scale-[0.98] text-white text-xs sm:text-sm font-semibold shadow-sm transition"
            >
              <Camera className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>Report Garbage</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Portal Stage */}
      <main className="flex-1">
        <section className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8 lg:py-8">
          {/* Status Badge Pill (Mobile / Tablet) */}
          <div className="mb-3.5 sm:mb-5 lg:hidden portal-enter">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#e6dfd3] text-[11px] font-semibold text-[#3f3a33] shadow-sm">
              <span className="w-2 h-2 rounded-full bg-[#c85a32] shrink-0" />
              <span>Zero-Sensor Public Sanitation Platform • Tamil Nadu</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-7 items-start">
            {/* Left Column: Hero Card + Desktop Dispatch Pipeline */}
            <div className="lg:col-span-5 space-y-4 lg:space-y-5 portal-enter">
              {/* Mobile / Tablet Hero Card (unchanged) */}
              <div className="lg:hidden bg-white rounded-2xl border border-[#e6dfd3] p-5 sm:p-6 shadow-sm space-y-4">
                <h1 className="font-display text-[22px] sm:text-3xl font-extrabold text-[#181715] tracking-tight leading-[1.18]">
                  Report garbage anywhere in Tamil Nadu.
                </h1>

                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs sm:text-sm text-[#57524a] leading-relaxed flex-1">
                    Citizens capture live spot photos with device GPS. Complaints route
                    automatically to the exact Town Panchayat Executive Officer, Corporation
                    Sanitary Inspector, and Field Sanitation Worker.
                  </p>
                  <TamilNaduSanitationEmblem />
                </div>
              </div>

              {/* Desktop / Windows Hero Card with State of Tamil Nadu Illustration */}
              <div className="hidden lg:flex bg-white rounded-2xl border border-[#e6dfd3] shadow-sm overflow-hidden min-h-[350px] items-stretch">
                <div className="w-[47%] p-5 xl:p-6 pr-2 flex flex-col justify-center gap-5 min-w-0 z-10">
                  <h1 className="font-display text-[28px] xl:text-[32px] font-extrabold text-[#181715] tracking-tight leading-[1.12]">
                    Report garbage anywhere in Tamil Nadu.
                  </h1>

                  <div className="flex flex-col gap-2.5 max-w-[240px]">
                    <button
                      type="button"
                      onClick={onGuestCitizen}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#194532] hover:bg-[#133627] active:scale-[0.98] text-white text-sm font-semibold shadow-sm transition"
                    >
                      <Camera className="w-4 h-4 text-emerald-200 shrink-0" />
                      <span>Report Garbage as Citizen</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthTab('credentials')}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#faf7f2] hover:bg-[#f1ece2] border border-[#ddd5c7] text-[#2a2723] text-sm font-semibold transition"
                    >
                      <Lock className="w-4 h-4 text-[#666057] shrink-0" />
                      <span>Officer Email Login</span>
                    </button>
                  </div>
                </div>

                <div className="w-[53%] shrink-0 bg-white relative overflow-hidden flex items-center justify-center p-1">
                  <img
                    src="/portal/tn-hero-map.webp"
                    alt="State of Tamil Nadu Map Illustration"
                    width={661}
                    height={924}
                    decoding="sync"
                    fetchPriority="high"
                    className="w-full h-full max-h-[345px] object-contain select-none pointer-events-none"
                  />
                </div>
              </div>

              {/* Automated Dispatch Pipeline (Desktop only, hidden on mobile) */}
              <div className="hidden lg:block bg-white rounded-2xl border border-[#e6dfd3] p-5 space-y-3.5 shadow-sm">
                <div className="flex items-center justify-between border-b border-[#f0eae0] pb-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#3f3a33]">
                    Automated Dispatch Pipeline
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#194532]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#194532] animate-pulse" />
                    Live Location + Maps
                  </span>
                </div>

                <div className="space-y-3">
                  {PIPELINE_STEPS.map((item) => {
                    const StepIcon = item.icon;
                    return (
                      <div key={item.step} className="flex items-start gap-3">
                        <div className="w-7 h-7 rounded-lg bg-[#f6f2eb] border border-[#e6dfd3] flex items-center justify-center shrink-0 mt-0.5">
                          <StepIcon className="w-3.5 h-3.5 text-[#194532]" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[10px] font-bold text-[#9c9488]">
                              {item.step}
                            </span>
                            <span className="text-xs font-bold text-[#1a1917]">{item.title}</span>
                          </div>
                          <p className="text-[11px] text-[#666057] leading-relaxed mt-0.5">
                            {item.detail}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Column: Portal Access & Role Console */}
            <div className="lg:col-span-7 portal-enter">
              <div className="bg-white rounded-2xl border border-[#e6dfd3] shadow-sm overflow-hidden">
                {/* Console Header & Segmented Switcher */}
                <div className="px-4 sm:px-6 pt-5 pb-4 border-b border-[#efe9de] bg-[#fbf9f5] space-y-3.5">
                  <div>
                    <h2 className="font-display text-base sm:text-lg font-bold text-[#1a1917]">
                      Portal Access &amp; Role Console
                    </h2>
                    <p className="text-xs text-[#666057] mt-0.5">
                      Enter via one-click demonstration roles or official credentials.
                    </p>
                  </div>

                  <div className="inline-flex p-1 rounded-xl bg-[#f1ece2] border border-[#e6dfd3]">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('demo');
                        setError('');
                      }}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                        authTab === 'demo'
                          ? 'bg-white text-[#1a1917] shadow-sm'
                          : 'text-[#666057] hover:text-[#1a1917]'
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
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                        authTab === 'credentials'
                          ? 'bg-white text-[#1a1917] shadow-sm'
                          : 'text-[#666057] hover:text-[#1a1917]'
                      }`}
                    >
                      Email Sign In
                    </button>
                  </div>
                </div>

                <div className="p-4 sm:p-6">
                  {error && (
                    <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                      {error}
                    </div>
                  )}

                  {authTab === 'demo' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 lg:gap-4">
                      {PRIMARY_DEMO_ROLES.map((item) => {
                        const Icon = item.icon;
                        const [BadgeOne, BadgeTwo] = item.desktopBadges;
                        const isBusy = loadingKey === item.demoKey;
                        return (
                          <button
                            key={item.demoKey}
                            type="button"
                            disabled={Boolean(loadingKey)}
                            onClick={() => handleDemoLogin(item.demoKey)}
                            className={`group text-left p-4 rounded-xl bg-white border border-[#e6dfd3] border-l-4 ${item.accentBorder} hover:-translate-y-0.5 hover:border-[#d4cab8] hover:shadow-md active:translate-y-0 disabled:opacity-60 transition-all duration-150 flex flex-col justify-between gap-3`}
                          >
                            {/* Mobile / Tablet Role Card Header */}
                            <div className="flex lg:hidden items-start justify-between gap-2">
                              <div className={`p-2 rounded-lg border ${item.iconColor}`}>
                                <Icon className="w-4 h-4" />
                              </div>
                              <span
                                className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full ${item.tierPill}`}
                              >
                                {item.tier}
                              </span>
                            </div>

                            {/* Mobile / Tablet Role Card Body */}
                            <div className="lg:hidden">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-sm text-[#1a1917] group-hover:text-[#194532] transition-colors">
                                  {isBusy ? 'Signing in...' : item.title}
                                </span>
                                <ArrowRight className="w-3.5 h-3.5 text-[#9c9488] group-hover:text-[#194532] group-hover:translate-x-0.5 transition-all shrink-0" />
                              </div>
                              <p className="text-xs text-[#666057] mt-1 leading-relaxed">
                                {item.subtitle}
                              </p>
                            </div>

                            {/* Desktop / Windows Role Card Top Row (Avatar + Tier Pill) */}
                            <div className="hidden lg:flex items-start justify-between gap-2 w-full">
                              <img
                                src={item.avatar}
                                alt={item.title}
                                width={56}
                                height={56}
                                decoding="sync"
                                className="w-14 h-14 rounded-xl object-cover bg-white shrink-0"
                              />
                              <span
                                className={`text-[10px] font-semibold px-2.5 py-1 rounded-full shrink-0 ${item.tierPill}`}
                              >
                                {item.tier}
                              </span>
                            </div>

                            {/* Desktop / Windows Role Card Bottom Row (Title + Subtitle | Mini-Icons + Access Role Button) */}
                            <div className="hidden lg:flex items-end justify-between gap-3 w-full">
                              <div className="min-w-0 flex-1">
                                <div className="font-bold text-sm text-[#1a1917] group-hover:text-[#194532] transition-colors leading-snug">
                                  {isBusy ? 'Signing in...' : item.title}
                                </div>
                                <p className="text-[11px] text-[#666057] mt-1 leading-relaxed line-clamp-2">
                                  {item.subtitle}
                                </p>
                              </div>

                              <div className="flex flex-col items-end gap-2 shrink-0">
                                <div className="flex items-center gap-1.5">
                                  <span className={`w-7 h-7 rounded-lg border flex items-center justify-center ${item.iconColor}`}>
                                    <BadgeOne className="w-3.5 h-3.5" />
                                  </span>
                                  <span className="w-7 h-7 rounded-lg border border-[#e6dfd3] bg-[#faf7f2] text-[#4b3425] flex items-center justify-center">
                                    <BadgeTwo className="w-3.5 h-3.5" />
                                  </span>
                                </div>
                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#194532] group-hover:bg-[#133627] text-white text-[11px] font-semibold shadow-sm transition-colors whitespace-nowrap">
                                  <span>{isBusy ? 'Opening...' : 'Access Role'}</span>
                                  <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <form onSubmit={handleManualSubmit} className="space-y-4">
                      <div className="p-3.5 rounded-xl bg-[#fbf9f5] border border-[#e6dfd3] text-xs text-[#5c564e] leading-relaxed">
                        Sign in using official credentials issued by the State Commissionerate,
                        District Collectorate, or Panchayat Executive Officer (District Admins, EOs,
                        Sanitary Inspectors, and Sanitation Workers).
                      </div>

                      <div className="space-y-3">
                        <div>
                          <label className="block text-xs font-semibold text-[#3f3a33] mb-1.5">
                            Official Email Address
                          </label>
                          <div className="relative">
                            <Mail className="w-4 h-4 text-[#9c9488] absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="email"
                              required
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder="officer.zone@tn.gov.in"
                              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#d9d1c3] text-sm focus:outline-none focus:ring-2 focus:ring-[#194532] focus:border-[#194532]"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#3f3a33] mb-1.5">
                            Password
                          </label>
                          <div className="relative">
                            <Lock className="w-4 h-4 text-[#9c9488] absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="password"
                              required
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Enter your password"
                              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#d9d1c3] text-sm focus:outline-none focus:ring-2 focus:ring-[#194532] focus:border-[#194532]"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                        <button
                          type="submit"
                          disabled={Boolean(loadingKey)}
                          className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#4b3425] hover:bg-[#3a271b] active:scale-[0.98] disabled:opacity-60 text-white text-sm font-semibold transition"
                        >
                          <KeyRound className="w-4 h-4 text-[#f3dfc4]" />
                          {loadingKey === 'manual' ? 'Signing In...' : 'Sign In'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setAuthTab('demo')}
                          className="px-4 py-2.5 rounded-xl border border-[#ddd5c7] bg-[#faf7f2] hover:bg-[#f1ece2] text-xs font-semibold text-[#2a2723] transition"
                        >
                          Back to Demo Roles
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                <div className="px-4 sm:px-6 py-3 bg-[#fbf9f5] border-t border-[#efe9de] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#787166]">
                  <span>Tamil Nadu Live Sanitation Map (11.1271° N, 78.6569° E)</span>
                  <span>Auto Zone Routing • Hotspot Tracking • Smart Bin Planning</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4-Tier Administrative Structure Strip (Coffee + Sandal Contrast Band) */}
        <section className="bg-[#3c281c] text-white border-t border-[#543a29]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-widest text-[#e8cba8]">
                  Administrative Hierarchy
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold mt-1">
                  Four-tier Tamil Nadu local body governance
                </h2>
              </div>
              <p className="text-xs text-[#e8d5c0]/85 max-w-md">
                Every citizen report stays locked to its district collectorate, responsible panchayat or municipal zone, and assigned field crew.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {GOVERNANCE_TIERS.map((g) => (
                <div
                  key={g.tier}
                  className="rounded-xl bg-white/[0.08] border border-[#f3dfc4]/15 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono font-bold text-[#f3dfc4]">{g.tier}</span>
                    <span className="text-[#e8d5c0]/80">{g.scope}</span>
                  </div>
                  <div className="font-bold text-sm text-white">{g.role}</div>
                  <p className="text-xs text-[#efe4d6]/85 leading-relaxed">{g.summary}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Clean Architectural Footer */}
      <footer className="bg-white border-t border-[#e6dfd3] py-4 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-[#666057]">
          <span className="font-semibold text-[#1a1917]">
            TN CleanSmart — Location-Based Smart Sanitation System
          </span>
          <span>Tamil Nadu Municipal Administration • Dindigul, Madurai, Chennai, Coimbatore &amp; Trichy</span>
        </div>
      </footer>
    </div>
  );
}
