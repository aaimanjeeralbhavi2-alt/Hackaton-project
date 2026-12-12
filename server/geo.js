/**
 * Geographic distance and ETA helpers.
 * All ETAs are straight-line estimates and must be labelled "estimate" in UI.
 */

const EARTH_RADIUS_M = 6371000;

export function toRad(deg) {
  return (deg * Math.PI) / 180;
}

export function haversineMeters(lat1, lon1, lat2, lon2) {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lon1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lon2)
  ) {
    return Infinity;
  }
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

/**
 * Straight-line ETA estimate in seconds at assumed speed (default 30 km/h ~ 8.33 m/s urban).
 */
export function estimateEtaSeconds(distanceMeters, speedMetersPerSec = 8.33) {
  if (!Number.isFinite(distanceMeters) || distanceMeters < 0) return null;
  return Math.max(10, Math.round(distanceMeters / speedMetersPerSec));
}

export function isValidCoord(loc) {
  if (!loc || typeof loc !== 'object') return false;
  const { lat, lng } = loc;
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}
