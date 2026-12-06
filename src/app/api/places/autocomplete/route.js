import { connectDB } from '@/lib/db.js';
import { ok, handleApiError } from '@/lib/apiResponse.js';
import { enforceRateLimit } from '@/lib/rateLimit.js';
import { fetchGooglePlaceSuggestions } from '@/lib/googlePlaces.js';
import { searchGeocodedLocations } from '@/lib/geocoding.js';
import {
  computeTextSimilarity,
  normalizeQuery,
  resolveDestinationCandidates,
} from '@/services/matchingEngine.js';
import Landmark from '@/models/Landmark.js';

function scoreLocalLandmark(lm, qNorm) {
  const nameNorm = lm.normalizedName || normalizeQuery(lm.name);
  const aliasNorms = (lm.normalizedAliases?.length
    ? lm.normalizedAliases
    : (lm.aliases || []).map(normalizeQuery)
  ).filter(Boolean);
  const descNorm = normalizeQuery(`${lm.address || ''} ${lm.description || ''} ${lm.category || ''}`);

  if (nameNorm === qNorm) return { score: 1.0, matchType: 'exact' };
  if (aliasNorms.includes(qNorm)) return { score: 0.95, matchType: 'alias' };
  if (nameNorm.startsWith(qNorm) || aliasNorms.some((a) => a.startsWith(qNorm))) {
    return { score: 0.9, matchType: 'prefix' };
  }
  if (nameNorm.includes(qNorm) || aliasNorms.some((a) => a.includes(qNorm))) {
    return { score: 0.82, matchType: 'substring' };
  }

  let bestSim = computeTextSimilarity(qNorm, nameNorm);
  for (const a of aliasNorms) {
    bestSim = Math.max(bestSim, computeTextSimilarity(qNorm, a));
  }
  if (descNorm.includes(qNorm)) {
    bestSim = Math.max(bestSim, 0.55);
  }
  return { score: bestSim, matchType: 'fuzzy' };
}

export async function GET(request) {
  try {
    enforceRateLimit(request, { key: 'places_autocomplete', limit: 90, windowMs: 60_000 });
    await connectDB();

    const { searchParams } = new URL(request.url);
    const rawQuery = (searchParams.get('q') || '').trim();
    const mode = searchParams.get('mode') === 'pickup' ? 'pickup' : 'destination';
    const sessionToken = searchParams.get('sessionToken') || '';

    const baseFilter =
      mode === 'pickup'
        ? { isActive: true, isCampusPickup: true, approvalStatus: 'approved' }
        : { isActive: true };

    const allLandmarks = await Landmark.find(baseFilter)
      .sort({ isCampusPickup: -1, name: 1 })
      .lean();

    // When query is empty, return helpful local landmarks (strictly approved campus pickups in pickup mode)
    if (!rawQuery) {
      const defaults =
        mode === 'pickup'
          ? allLandmarks
          : allLandmarks.filter((l) => l.isDestination);

      return ok({
        provider: 'mongodb',
        needsConfirmation: false,
        isAmbiguous: false,
        usedAi: false,
        suggestions: defaults.slice(0, 15).map((lm) => ({
          id: String(lm._id),
          landmarkId: String(lm._id),
          googlePlaceId: lm.googlePlaceId || null,
          name: lm.name,
          address: lm.address || lm.description || '',
          category: lm.category,
          latitude: lm.latitude,
          longitude: lm.longitude,
          isCampusPickup: Boolean(lm.isCampusPickup),
          source: lm.source || 'seeded',
          needsDetails: false,
        })),
      });
    }

    const qNorm = normalizeQuery(rawQuery);
    const localMatches = [];
    for (const lm of allLandmarks) {
      const { score, matchType } = scoreLocalLandmark(lm, qNorm);
      if (score >= 0.4) {
        localMatches.push({
          id: String(lm._id),
          landmarkId: String(lm._id),
          googlePlaceId: lm.googlePlaceId || null,
          name: lm.name,
          address: lm.address || lm.description || '',
          category: lm.category,
          latitude: lm.latitude,
          longitude: lm.longitude,
          isCampusPickup: Boolean(lm.isCampusPickup),
          source: lm.source || 'seeded',
          matchType,
          confidence: Math.round(score * 100) / 100,
          needsDetails: false,
        });
      }
    }
    localMatches.sort((a, b) => b.confidence - a.confidence);

    // Pickup mode strictly allows approved campus pickup points (never Google Places or arbitrary locations)
    if (mode === 'pickup') {
      return ok({
        provider: 'mongodb_fallback',
        placesConfigured: false,
        placesError: null,
        needsConfirmation: false,
        isAmbiguous: false,
        usedAi: false,
        suggestions: localMatches.slice(0, 10),
      });
    }

    // Fetch live Google Places API (New) predictions for destinations when configured
    const googleRes = await fetchGooglePlaceSuggestions(rawQuery, { sessionToken });

    // Merge local MongoDB matches + Google Places (deduplicated by googlePlaceId)
    const seenPlaceIds = new Set(
      localMatches.map((m) => m.googlePlaceId).filter(Boolean)
    );
    const googleFiltered = (googleRes.suggestions || [])
      .filter((g) => !seenPlaceIds.has(g.googlePlaceId))
      .map((g) => ({
        id: `gp:${g.googlePlaceId}`,
        landmarkId: null,
        placeId: g.googlePlaceId,
        googlePlaceId: g.googlePlaceId,
        name: g.name,
        address: g.address,
        category: g.category,
        latitude: null,
        longitude: null,
        isCampusPickup: false,
        source: 'google_places',
        matchType: 'google_places',
        confidence: null,
        needsDetails: true,
      }));

    // Real-world geocoding fallback (OpenStreetMap Nominatim) when Google Places is unconfigured or empty
    let osmFiltered = [];
    if ((!googleRes.configured || googleFiltered.length === 0) && rawQuery.length >= 2) {
      const osmRes = await searchGeocodedLocations(rawQuery, { limit: 6 });
      const existingNameNorms = new Set(localMatches.map((m) => normalizeQuery(m.name)));
      osmFiltered = (osmRes.suggestions || [])
        .filter((o) => !existingNameNorms.has(normalizeQuery(o.name)) || o.address)
        .map((o, idx) => ({
          id: o.placeId || `osm:${idx}:${o.latitude.toFixed(4)},${o.longitude.toFixed(4)}`,
          landmarkId: null,
          placeId: o.placeId || null,
          googlePlaceId: null,
          name: o.name,
          address: o.address,
          category: o.category,
          latitude: o.latitude,
          longitude: o.longitude,
          isCampusPickup: false,
          source: 'osm_nominatim',
          matchType: 'geocoded',
          confidence: null,
          needsDetails: false,
        }));
    }

    // In destination mode, also check Stage 1 ambiguity / AI fallback when query >= 3 chars
    let stage1Meta = { needsConfirmation: false, isAmbiguous: false, usedAi: false };
    let combined = [
      ...localMatches.slice(0, 5),
      ...googleFiltered.slice(0, 6),
      ...osmFiltered.slice(0, 6),
    ];

    if (mode === 'destination' && rawQuery.length >= 3) {
      const destLandmarks = allLandmarks.filter((l) => l.isDestination);
      const runAi = !googleRes.configured || googleFiltered.length === 0;
      const stage1 = await resolveDestinationCandidates(rawQuery, destLandmarks, { useAi: runAi });
      stage1Meta = {
        needsConfirmation: stage1.needsConfirmation,
        isAmbiguous: stage1.isAmbiguous,
        usedAi: stage1.usedAi,
      };

      // Merge any AI-assisted candidates that weren't in localMatches
      const seenIds = new Set(combined.map((c) => c.landmarkId).filter(Boolean));
      for (const c of stage1.candidates || []) {
        if (!seenIds.has(c.landmarkId)) {
          combined.push({
            id: c.landmarkId,
            landmarkId: c.landmarkId,
            placeId: null,
            googlePlaceId: null,
            name: c.name,
            address: c.address || c.description || '',
            category: c.category,
            latitude: c.latitude,
            longitude: c.longitude,
            isCampusPickup: false,
            source: 'seeded',
            matchType: c.matchType,
            confidence: c.confidence,
            reason: c.reason,
            needsDetails: false,
          });
        }
      }
    }

    // Surface ambiguity banner when multiple real-world geocoded places match without an exact local match
    if (
      combined.length > 1 &&
      !localMatches.some((m) => m.confidence >= 0.95) &&
      (osmFiltered.length > 1 || googleFiltered.length > 1)
    ) {
      stage1Meta.isAmbiguous = true;
      stage1Meta.needsConfirmation = true;
    }

    const providerName =
      googleRes.configured && !googleRes.error
        ? 'google_places_and_mongodb'
        : osmFiltered.length > 0
        ? 'osm_nominatim_and_mongodb'
        : 'mongodb_fallback';

    return ok({
      provider: providerName,
      placesConfigured: googleRes.configured,
      placesError: googleRes.error || null,
      ...stage1Meta,
      suggestions: combined.slice(0, 10),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
