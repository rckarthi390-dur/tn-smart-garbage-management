import React, { useEffect, useState } from 'react';
import { LogOut, MapPin, ShieldCheck, UserCircle2 } from 'lucide-react';
import { apiFetch, getToken, setToken } from './api';
import AuthPortal from './components/AuthPortal';
import OfficerDashboard from './components/OfficerDashboard';
import WorkerView from './components/WorkerView';
import CitizenView from './components/CitizenView';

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
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      sessionStorage.removeItem(USER_CACHE_KEY);
      setUser(null);
      if (getHashRoute() === 'app') {
        window.location.hash = '#/';
      }
      setBooting(false);
      return;
    }

    apiFetch('/api/auth/me')
      .then((data) => {
        setUser(data.user);
        sessionStorage.setItem(USER_CACHE_KEY, JSON.stringify(data.user));
        if (getHashRoute() === 'login') {
          window.location.hash = '#/app';
          setRoute('app');
        }
      })
      .catch(() => {
        setToken(null);
        sessionStorage.removeItem(USER_CACHE_KEY);
        setUser(null);
      })
      .finally(() => setBooting(false));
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
    window.location.hash = '#/';
    setRoute('login');
  }

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm font-medium">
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
    <div className="min-h-screen bg-slate-50 flex flex-col overflow-x-hidden">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-600 to-emerald-600 flex items-center justify-center text-white shadow-sm">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <div className="font-extrabold text-sm sm:text-base text-slate-900 leading-none">
                TN CleanSmart
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Tamil Nadu Geo-Fenced Sanitation
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-xs">
              {isOfficer ? (
                <ShieldCheck className="w-4 h-4 text-teal-700" />
              ) : (
                <UserCircle2 className="w-4 h-4 text-slate-600" />
              )}
              <div className="leading-tight">
                <div className="font-bold text-slate-900">
                  {!isGuest && user ? user.name : 'Guest Citizen'}
                </div>
                <div className="text-[10px] text-slate-500">
                  {!isGuest && user
                    ? `${user.officerSubRole || user.role} • ${user.district || 'TN'}`
                    : 'Public Reporting Mode'}
                </div>
              </div>
            </div>

            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Switch Role</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {isOfficer ? (
          <OfficerDashboard user={user} />
        ) : isWorker ? (
          <WorkerView user={user} />
        ) : (
          <CitizenView user={isGuest ? null : user} />
        )}
      </main>
    </div>
  );
}
