import React, { Suspense, lazy, useEffect, useState } from 'react';
import { LogOut, ShieldCheck, UserCircle2 } from 'lucide-react';
import { apiFetch, getToken, setToken, warmBackend } from './api';
import AuthPortal from './components/AuthPortal';
import tnEmblemImg from './assets/portal/tn-emblem.webp';

const OfficerDashboard = lazy(() => import('./components/OfficerDashboard'));
const WorkerView = lazy(() => import('./components/WorkerView'));
const CitizenView = lazy(() => import('./components/CitizenView'));

const USER_CACHE_KEY = 'tn_clean_user_cache';

function getHashRoute() {
  const h = window.location.hash || '#/';
  if (h === '' || h === '#' || h === '#/' || h === '#login') return 'login';
  if (h.startsWith('#/guest')) return 'guest';
  if (h.startsWith('#/app')) return 'app';
  return 'login';
}

export default function App() {
  const [route, setRoute] = useState(getHashRoute);
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(USER_CACHE_KEY) || 'null');
    } catch {
      return null;
    }
  });
  const [booting, setBooting] = useState(() => {
    const initialRoute = getHashRoute();
    if (initialRoute !== 'app') return false;
    return !user && Boolean(getToken());
  });

  useEffect(() => {
    const warmTimer = setTimeout(() => warmBackend(), 400);
    const token = getToken();
    if (!token) {
      sessionStorage.removeItem(USER_CACHE_KEY);
      setUser(null);
      if (getHashRoute() === 'app') {
        window.location.hash = '#/';
      }
      setBooting(false);
      return () => clearTimeout(warmTimer);
    }

    if (getHashRoute() !== 'app') {
      setBooting(false);
      return () => clearTimeout(warmTimer);
    }

    apiFetch('/api/auth/me')
      .then((data) => {
        setUser(data.user);
        sessionStorage.setItem(USER_CACHE_KEY, JSON.stringify(data.user));
      })
      .catch(() => {
        setToken(null);
        sessionStorage.removeItem(USER_CACHE_KEY);
        setUser(null);
      })
      .finally(() => setBooting(false));
    return () => clearTimeout(warmTimer);
  }, []);

  // Sync Chrome Back (←) and Forward (→) buttons cleanly across Login, Guest, and App
  useEffect(() => {
    function syncRoute() {
      const nextRoute = getHashRoute();
      setRoute(nextRoute);
      if (nextRoute === 'app' && !user) {
        try {
          const cached = JSON.parse(sessionStorage.getItem(USER_CACHE_KEY) || 'null');
          if (cached) setUser(cached);
        } catch {}
      }
    }
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, [user]);

  function handleLoginSuccess(loggedInUser) {
    setUser(loggedInUser);
    sessionStorage.setItem(USER_CACHE_KEY, JSON.stringify(loggedInUser));
    window.location.hash = '#/app';
    setRoute('app');
  }

  function handleGuestCitizen() {
    window.location.hash = '#/guest';
    setRoute('guest');
  }

  function handleLogout() {
    setToken(null);
    sessionStorage.removeItem(USER_CACHE_KEY);
    setUser(null);
    window.location.hash = '#/';
    setRoute('login');
  }

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f4efe6] text-[#4b3425] text-sm font-medium">
        Loading TN CleanSmart Portal...
      </div>
    );
  }

  if (route === 'login' || (route === 'app' && !user)) {
    return (
      <AuthPortal
        onLogin={handleLoginSuccess}
        onGuestCitizen={handleGuestCitizen}
      />
    );
  }

  const isGuest = route === 'guest' || !user;
  const isOfficer =
    !isGuest && user && ['STATE_ADMIN', 'DISTRICT_ADMIN', 'ZONE_OFFICER'].includes(user.role);
  const isWorker = !isGuest && user && user.role === 'WORKER';

  return (
    <div className="min-h-screen bg-[#f4efe6] text-[#1c1b18] flex flex-col overflow-x-clip">
      <header className="sticky top-0 z-30 w-full bg-white border-b border-[#e6dfd3]">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleLogout}
            title="Go to Main Page"
            className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-85 transition cursor-pointer"
          >
            <img
              src={tnEmblemImg}
              alt="Tamil Nadu Civic Emblem"
              width={40}
              height={40}
              decoding="sync"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover border border-[#e6dfd3] bg-white shrink-0 shadow-sm"
            />
            <div className="min-w-0">
              <div className="font-display font-extrabold text-sm sm:text-base text-[#1a1917] leading-none truncate">
                TN CleanSmart
              </div>
              <div className="text-[11px] text-[#6b5c4d] mt-0.5 truncate">
                Tamil Nadu Municipal &amp; Panchayat Sanitation
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#faf7f2] border border-[#e6dfd3] text-xs">
              {isOfficer ? (
                <ShieldCheck className="w-4 h-4 text-[#4b3425]" />
              ) : (
                <UserCircle2 className="w-4 h-4 text-[#6b5c4d]" />
              )}
              <div className="leading-tight">
                <div className="font-bold text-[#1a1917]">
                  {!isGuest && user ? user.name : 'Guest Citizen'}
                </div>
                <div className="text-[10px] text-[#6b5c4d]">
                  {!isGuest && user
                    ? `${user.officerSubRole || user.role} • ${user.district || 'TN'}`
                    : 'Public Reporting Mode'}
                </div>
              </div>
            </div>

            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4b3425] hover:bg-[#3a271b] text-white text-xs font-semibold shadow-sm transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Switch Role</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Suspense
          fallback={
            <div className="max-w-7xl mx-auto px-4 py-10 text-center text-xs font-medium text-[#666057]">
              Loading dashboard...
            </div>
          }
        >
          {isOfficer ? (
            <OfficerDashboard user={user} />
          ) : isWorker ? (
            <WorkerView user={user} />
          ) : (
            <CitizenView user={isGuest ? null : user} />
          )}
        </Suspense>
      </main>
    </div>
  );
}
