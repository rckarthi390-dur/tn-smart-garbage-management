export function getHashTab(fallback = 'map') {
  const q = window.location.hash.split('?')[1] || '';
  return new URLSearchParams(q).get('tab') || fallback;
}

export function getHashModal() {
  const q = window.location.hash.split('?')[1] || '';
  return new URLSearchParams(q).get('modal') || null;
}

export function pushModalHash(modalKey) {
  const clean = (window.location.hash || '#/app').replace(/[?&]modal=[^&]*/g, '');
  const sep = clean.includes('?') ? '&' : '?';
  const next = `${clean}${sep}modal=${encodeURIComponent(modalKey)}`;
  if (window.location.hash !== next) {
    window.location.hash = next;
  }
}

export function popModalHash(modalKey) {
  if (window.location.hash.includes(`modal=${modalKey}`)) {
    window.history.back();
  }
}
