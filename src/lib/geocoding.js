const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org';
const GEOCODER_HEADERS = {
  'User-Agent': 'CoRoute-Campus-Rideshare/1.0',
  Accept: 'application/json',
  'Accept-Language': 'en',
};

export function isValidCoordinatePair(lat, lng) {
  const numLat = Number(lat);
  const numLng = Number(lng);
  return (
    lat !== null &&
    lat !== undefined &&
    lat !== '' &&
    lng !== null &&
    lng !== undefined &&
    lng !== '' &&
    Number.isFinite(numLat) &&
    Number.isFinite(numLng) &&
    numLat >= -90 &&
    numLat <= 90 &&
    numLng >= -180 &&
    numLng <= 180
  );
}

/**
 * Maps OpenStreetMap Nominatim class/type values to CoRoute landmark categories.
 */
export function mapOsmCategory(osmClass = '', osmType = '') {
  const cls = String(osmClass || '').toLowerCase();
  const typ = String(osmType || '').toLowerCase();

  if (cls === 'aeroway' || typ === 'aerodrome' || typ === 'airport') return 'airport';
  if (cls === 'railway' || typ === 'station' || typ === 'halt' || typ === 'train_station') {
    return 'railway_station';
  }
  if (typ === 'bus_station' || typ === 'bus_stop' || typ === 'ferry_terminal') {
    return 'bus_terminal';
  }
  if (cls === 'amenity' && (typ === 'university' || typ === 'college')) {
    return 'campus_building';
  }
  if (
    cls === 'place' ||
    cls === 'boundary' ||
    ['city', 'town', 'village', 'administrative', 'suburb'].includes(typ)
  ) {
    return 'city_hub';
  }
  return 'other';
}

function buildDisplayName(item) {
  if (item?.name && String(item.name).trim()) {
    return String(item.name).trim();
  }
  const full = String(item?.display_name || '').trim();
  if (full) {
    return full.split(',')[0].trim();
  }
  return 'Selected Location';
}

/**
 * Forward geocoding via OpenStreetMap Nominatim.
 * Always resolves queries to real geographic coordinates or returns an empty list on error.
 */
export async function searchGeocodedLocations(query, { limit = 6 } = {}) {
  const trimmed = String(query || '').trim();
  if (trimmed.length < 2) {
    return { provider: 'osm_nominatim', suggestions: [], error: null };
  }

  try {
    const params = new URLSearchParams({
      q: trimmed,
      format: 'jsonv2',
      addressdetails: '1',
      namedetails: '1',
      limit: String(Math.min(10, Math.max(1, limit))),
    });

    const res = await fetch(`${NOMINATIM_BASE}/search?${params.toString()}`, {
      method: 'GET',
      headers: GEOCODER_HEADERS,
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return {
        provider: 'osm_nominatim',
        suggestions: [],
        error: `Geocoding service returned status ${res.status}`,
      };
    }

    const data = await res.json();
    if (!Array.isArray(data)) {
      return { provider: 'osm_nominatim', suggestions: [], error: null };
    }

    const suggestions = [];
    for (const item of data) {
      if (!isValidCoordinatePair(item?.lat, item?.lon)) continue;
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      const placeId =
        item.osm_type && item.osm_id
          ? `osm:${item.osm_type}:${item.osm_id}`
          : item.place_id
          ? `osm:${item.place_id}`
          : null;

      suggestions.push({
        placeId,
        googlePlaceId: null,
        name: buildDisplayName(item),
        address: String(item.display_name || '').trim(),
        category: mapOsmCategory(item.class, item.type),
        latitude: lat,
        longitude: lng,
        source: 'osm_nominatim',
        matchType: 'geocoded',
        needsDetails: false,
      });
    }

    return { provider: 'osm_nominatim', suggestions, error: null };
  } catch (err) {
    return {
      provider: 'osm_nominatim',
      suggestions: [],
      error: err?.message || 'Geocoding lookup failed',
    };
  }
}

/**
 * Reverse geocodes a latitude/longitude pair into a readable place name and address.
 * Always falls back gracefully with formatted coordinates if offline or unavailable.
 */
export async function reverseGeocodeCoordinates(latitude, longitude) {
  if (!isValidCoordinatePair(latitude, longitude)) {
    return null;
  }

  const lat = Number(latitude);
  const lng = Number(longitude);
  const coordLabel = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

  try {
    const params = new URLSearchParams({
      lat: String(lat),
      lon: String(lng),
      format: 'jsonv2',
      addressdetails: '1',
    });

    const res = await fetch(`${NOMINATIM_BASE}/reverse?${params.toString()}`, {
      method: 'GET',
      headers: GEOCODER_HEADERS,
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return {
        placeId: null,
        name: `Pinned Location (${coordLabel})`,
        address: coordLabel,
        category: 'other',
        latitude: lat,
        longitude: lng,
        source: 'map_pin',
      };
    }

    const data = await res.json();
    if (!data || data.error) {
      return {
        placeId: null,
        name: `Pinned Location (${coordLabel})`,
        address: coordLabel,
        category: 'other',
        latitude: lat,
        longitude: lng,
        source: 'map_pin',
      };
    }

    const addr = data.address || {};
    const fallbackName =
      data.name ||
      addr.aerodrome ||
      addr.railway ||
      addr.station ||
      addr.road ||
      addr.suburb ||
      addr.city ||
      addr.town ||
      addr.village ||
      data.display_name?.split(',')[0]?.trim() ||
      `Pinned Location (${coordLabel})`;

    const placeId =
      data.osm_type && data.osm_id
        ? `osm:${data.osm_type}:${data.osm_id}`
        : data.place_id
        ? `osm:${data.place_id}`
        : null;

    return {
      placeId,
      name: String(fallbackName).trim().slice(0, 140),
      address: String(data.display_name || coordLabel).trim().slice(0, 240),
      category: mapOsmCategory(data.class, data.type),
      latitude: lat,
      longitude: lng,
      source: 'osm_nominatim',
    };
  } catch {
    return {
      placeId: null,
      name: `Pinned Location (${coordLabel})`,
      address: coordLabel,
      category: 'other',
      latitude: lat,
      longitude: lng,
      source: 'map_pin',
    };
  }
}
