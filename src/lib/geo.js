/**
 * Computes great-circle distance in kilometers using the Haversine formula.
 */
export function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  const aLat = Number(lat1);
  const aLon = Number(lon1);
  const bLat = Number(lat2);
  const bLon = Number(lon2);

  if (
    !Number.isFinite(aLat) ||
    !Number.isFinite(aLon) ||
    !Number.isFinite(bLat) ||
    !Number.isFinite(bLon)
  ) {
    return null;
  }

  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/**
 * Estimates road travel duration from straight-line distance (1.28x road factor at ~42 km/h avg).
 * Clearly intended as a rough route planning estimate when a live routing API is not used.
 */
export function estimateTravelDuration(distanceKm) {
  if (!Number.isFinite(distanceKm) || distanceKm <= 0) return null;
  const roadKm = distanceKm * 1.28;
  const totalMinutes = Math.max(5, Math.round((roadKm / 42) * 60));

  if (totalMinutes < 60) {
    return { minutes: totalMinutes, label: `~${totalMinutes} min` };
  }
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return {
    minutes: totalMinutes,
    label: mins > 0 ? `~${hrs}h ${mins}m` : `~${hrs}h`,
  };
}
