import { getEnv } from './env.js';

const PLACES_API_BASE = 'https://places.googleapis.com/v1';

/**
 * Maps Google Places (New) place types to CoRoute landmark categories.
 */
export function mapGoogleTypesToCategory(types = []) {
  const set = new Set((types || []).map((t) => String(t).toLowerCase()));
  if (set.has('airport')) return 'airport';
  if (set.has('train_station') || set.has('subway_station') || set.has('light_rail_station')) {
    return 'railway_station';
  }
  if (set.has('bus_station') || set.has('transit_station')) return 'bus_terminal';
  if (set.has('university') || set.has('school')) return 'campus_building';
  if (set.has('locality') || set.has('administrative_area_level_2')) return 'city_hub';
  return 'other';
}

export function isGooglePlacesConfigured() {
  const env = getEnv();
  return Boolean(env.GOOGLE_MAPS_API_KEY && env.GOOGLE_MAPS_API_KEY.trim().length > 0);
}

/**
 * Fetches live location suggestions from Google Places API (New): places:autocomplete.
 */
export async function fetchGooglePlaceSuggestions(input, { sessionToken } = {}) {
  const env = getEnv();
  const apiKey = env.GOOGLE_MAPS_API_KEY?.trim();
  if (!apiKey || !input || String(input).trim().length < 2) {
    return { configured: Boolean(apiKey), suggestions: [], error: null };
  }

  try {
    const body = {
      input: String(input).trim(),
      ...(sessionToken ? { sessionToken } : {}),
    };

    const res = await fetch(`${PLACES_API_BASE}/places:autocomplete`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask':
          'suggestions.placePrediction.placeId,suggestions.placePrediction.text,suggestions.placePrediction.structuredFormat,suggestions.placePrediction.types',
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        configured: true,
        suggestions: [],
        error: `Places API error (${res.status}): ${errText.slice(0, 120)}`,
      };
    }

    const data = await res.json();
    const predictions = (data.suggestions || [])
      .map((s) => s.placePrediction)
      .filter((p) => p && p.placeId)
      .map((p) => ({
        googlePlaceId: p.placeId,
        name: p.structuredFormat?.mainText?.text || p.text?.text || 'Selected Place',
        address: p.structuredFormat?.secondaryText?.text || p.text?.text || '',
        category: mapGoogleTypesToCategory(p.types),
        types: p.types || [],
        source: 'google_places',
        needsDetails: true,
      }));

    return { configured: true, suggestions: predictions, error: null };
  } catch (err) {
    return {
      configured: true,
      suggestions: [],
      error: err?.message || 'Google Places request failed',
    };
  }
}

/**
 * Fetches authoritative place details (name, formattedAddress, coordinates) from Google Places API (New).
 */
export async function fetchGooglePlaceDetails(placeId, { sessionToken } = {}) {
  const env = getEnv();
  const apiKey = env.GOOGLE_MAPS_API_KEY?.trim();
  if (!apiKey) {
    return { configured: false, place: null, error: 'GOOGLE_MAPS_API_KEY is not configured.' };
  }

  try {
    const qs = sessionToken ? `?sessionToken=${encodeURIComponent(sessionToken)}` : '';
    const res = await fetch(
      `${PLACES_API_BASE}/places/${encodeURIComponent(placeId)}${qs}`,
      {
        method: 'GET',
        headers: {
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'id,displayName,formattedAddress,location,types',
        },
      }
    );

    if (!res.ok) {
      return {
        configured: true,
        place: null,
        error: `Google Place Details lookup failed (${res.status}).`,
      };
    }

    const data = await res.json();
    const lat = Number(data?.location?.latitude);
    const lng = Number(data?.location?.longitude);
    if (!data?.id || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      return {
        configured: true,
        place: null,
        error: 'Google Place Details response missing valid coordinates.',
      };
    }

    return {
      configured: true,
      place: {
        googlePlaceId: data.id,
        name: data.displayName?.text || data.formattedAddress || 'Selected Location',
        address: data.formattedAddress || '',
        latitude: lat,
        longitude: lng,
        category: mapGoogleTypesToCategory(data.types),
      },
      error: null,
    };
  } catch (err) {
    return {
      configured: true,
      place: null,
      error: err?.message || 'Failed to fetch Google Place details',
    };
  }
}
