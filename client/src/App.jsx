import React, { useEffect, useState } from 'react';
import { LogOut, MapPin, ShieldCheck, UserCircle2 } from 'lucide-react';
import { apiFetch, getToken, setToken } from './api';
import AuthPortal from './components/AuthPortal';
import OfficerDashboard from './components/OfficerDashboard';
import WorkerView from './components/WorkerView';
import CitizenView from './components/CitizenView';

function isLoginHash() {
  return window.location.hash === '' || window.location.hash === '#/' || window.location.hash === '#login';
}

export default function App() {
  const [user, setUser] = useState(null);
  const [guestMode, setGuestMode] = useState(false);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      if (window.location.hash.startsWith('#/guest')) {
        setGuestMode(true);
      }
      setBooting(false);
      return;
    }
    apiFetch('/api/auth/me')
      .then((data) => {
        setUser(data.user);
        if (isLoginHash()) {
          window.history.replaceState({ view: 'app' }, '', '#/app');
        }
      })
      .catch(() => {
        setToken(null);
      })
      .finally(() => setBooting(false));
  }, []);

  // Support Chrome Back / Forward buttons cleanly between Dashboard and Role Login screen
  useEffect(() => {
    function handlePopOrHash() {
      if (isLoginHash() && (user || guestMode)) {
        setToken(null);
        setUser(null);
        setGuestMode(false);
      }
    }
    window.addEventListener('popstate', handlePopOrHash);
    window.addEventListener('hashchange', handlePopOrHash);
    return () => {
      window.removeEventListener('popstate', handlePopOrHash);
      window.removeEventListener('hashchange', handlePopOrHash);
    };
  }, [user, guestMode]);

  function handleLoginSuccess(loggedInUser) {
    if (isLoginHash()) {
      window.history.pushState({ view: 'app' }, '', '#/app');
    }
    setUser(loggedInUser);
    setGuestMode(false);
  }

  function handleGuestCitizen() {
    window.history.pushState({ view: 'guest' }, '', '#/guest');
    setGuestMode(true);
  }

  function handleLogout() {
    setToken(null);
    setUser(null);
    setGuestMode(false);
    window.history.pushState({ view: 'login' }, '', '#/');
  }

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm font-medium">
        Loading TN CleanSmart Portal...
      </div>
    );
  }

  if (!user && !guestMode) {
    return (
      <AuthPortal
        onLogin={handleLoginSuccess}
        onGuestCitizen={handleGuestCitizen}
      />
    );
  }

  const isOfficer =
    user && ['STATE_ADMIN', 'DISTRICT_ADMIN', 'ZONE_OFFICER'].includes(user.role);
  const isWorker = user && user.role === 'WORKER';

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
                  {user ? user.name : 'Guest Citizen'}
                </div>
                <div className="text-[10px] text-slate-500">
                  {user ? `${user.officerSubRole || user.role} • ${user.district || 'TN'}` : 'Public Reporting Mode'}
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
          <CitizenView user={user} />
        )}
      </main>
    </div>
  );
}
