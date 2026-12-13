export async function registerNotificationWorker() {
  if ('serviceWorker' in navigator) {
    try {
      return await navigator.serviceWorker.register('/sw.js');
    } catch {
      return null;
    }
  }
  return null;
}

export async function requestMobileNotificationPermission() {
  if (!('Notification' in window)) {
    return 'unsupported';
  }
  await registerNotificationWorker();
  if (Notification.permission === 'granted') return 'granted';
  return await Notification.requestPermission();
}

export async function sendMobileNotification(title, body, tag = 'tn-cleansmart') {
  if (navigator.vibrate) {
    try {
      navigator.vibrate([180, 80, 180]);
    } catch {}
  }

  if (!('Notification' in window) || Notification.permission !== 'granted') {
    return false;
  }

  const options = {
    body,
    tag,
    renotify: true,
    vibrate: [180, 80, 180],
  };

  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(title, options);
      return true;
    }
  } catch {}

  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

export function formatDateTime(isoString) {
  if (!isoString) return '—';
  // SQLite datetime('now') stores 'YYYY-MM-DD HH:MM:SS' in UTC without trailing 'Z'
  const normalized =
    typeof isoString === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(isoString.trim())
      ? `${isoString.trim().replace(' ', 'T')}Z`
      : isoString;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return isoString;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}
