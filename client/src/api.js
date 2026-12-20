const TOKEN_KEY = 'tn_clean_token';
const GUEST_KEY = 'tn_clean_guest_token';

export const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export function assetUrl(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('blob:')) {
    return url;
  }
  return `${API_BASE}${url}`;
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function getGuestToken() {
  let g = localStorage.getItem(GUEST_KEY);
  if (!g) {
    g = `guest-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    localStorage.setItem(GUEST_KEY, g);
  }
  return g;
}

export async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = { ...(options.headers || {}) };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${API_BASE}${path}`, {
    cache: 'no-store',
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

const memoryGetCache = new Map();

/**
 * Cache immutable/geo metadata in memory so switching filters or tabs never re-downloads it.
 */
export function cachedGetOnce(path) {
  if (memoryGetCache.has(path)) {
    return memoryGetCache.get(path);
  }
  const p = apiFetch(path, { cache: 'default' }).catch((err) => {
    memoryGetCache.delete(path);
    throw err;
  });
  memoryGetCache.set(path, p);
  return p;
}

let warmed = false;
export function warmBackend() {
  if (warmed) return;
  warmed = true;
  fetch(`${API_BASE}/api/health`).catch(() => {});
  cachedGetOnce('/api/geo/districts').catch(() => {});
}

export function readSessionCache(key, fallback = null) {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function writeSessionCache(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {}
}
