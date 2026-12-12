export const HUBBALLI_ROUTES = {
  asha: [
    { lat: 15.3647, lng: 75.1240, accuracy: 14, label: 'Vidyanagar Circle, Hubballi' },
    { lat: 15.3635, lng: 75.1252, accuracy: 12, label: 'PB Road North, Hubballi' },
    { lat: 15.3621, lng: 75.1266, accuracy: 15, label: 'KIMS Gate, Hubballi' },
    { lat: 15.3608, lng: 75.1281, accuracy: 11, label: 'Shirur Park Junction, Hubballi' },
    { lat: 15.3594, lng: 75.1297, accuracy: 13, label: 'Unkal Cross Approach, Hubballi' },
  ],
  ravi: [
    { lat: 15.3651, lng: 75.1244, accuracy: 15, label: 'Near Vidyanagar Circle, Hubballi' },
    { lat: 15.3642, lng: 75.1255, accuracy: 14, label: 'Gokul Road Link, Hubballi' },
    { lat: 15.3633, lng: 75.1267, accuracy: 16, label: 'KIMS Perimeter, Hubballi' },
  ],
};

export function triggerHaptic(pattern = [40]) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {}
}

export async function readBatteryStatus(simulateFallback = true) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.getBattery === 'function') {
      const bat = await navigator.getBattery();
      return {
        level: Math.round(bat.level * 100),
        charging: Boolean(bat.charging),
        source: 'device',
      };
    }
  } catch {}
  if (simulateFallback) {
    return { level: 78, charging: false, source: 'simulated' };
  }
  return { level: null, charging: false, source: 'unavailable' };
}

export function haversineMeters(lat1, lng1, lat2, lng2) {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    return Infinity;
  }
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatTimeAgo(ts, now = Date.now()) {
  if (!ts) return 'Never';
  const sec = Math.max(0, Math.round((now - ts) / 1000));
  if (sec < 5) return 'just now';
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  return `${hr}h ago`;
}

export function formatEta(seconds) {
  if (!Number.isFinite(seconds)) return '—';
  if (seconds < 60) return `~${seconds}s (estimate)`;
  const min = Math.round(seconds / 60);
  return `~${min} min (estimate)`;
}

export function buildSmsPayload(userName, location, timestamp) {
  const lat = location?.lat?.toFixed(5) ?? 'Unknown';
  const lng = location?.lng?.toFixed(5) ?? 'Unknown';
  const timeStr = timestamp ? new Date(timestamp).toLocaleTimeString() : 'Unknown time';
  const mapLink =
    location?.lat && location?.lng
      ? `https://maps.google.com/?q=${location.lat.toFixed(5)},${location.lng.toFixed(5)}`
      : 'Unavailable';
  const body = `SOS (SIMULATED): ${userName || 'SAFEguard User'} needs help. Last known location: ${lat}, ${lng} at ${timeStr}. Map: ${mapLink}`;
  return { lat, lng, timeStr, mapLink, body };
}
