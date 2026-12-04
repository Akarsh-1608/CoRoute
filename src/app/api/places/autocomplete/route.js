import { connectDB } from '@/lib/db.js';
import { ok, handleApiError } from '@/lib/apiResponse.js';
import { enforceRateLimit } from '@/lib/rateLimit.js';
import { fetchGooglePlaceSuggestions } from '@/lib/googlePlaces.js';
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

    const allLandmarks = await Landmark.find({ isActive: true })
      .sort({ isCampusPickup: -1, name: 1 })
      .lean();

    // When query is empty, return helpful local landmarks (campus pickups prioritized in pickup mode)
    if (!rawQuery) {
      const defaults =
        mode === 'pickup'
          ? [...allLandmarks].sort((a, b) => Number(b.isCampusPickup) - Number(a.isCampusPickup))
          : allLandmarks.filter((l) => l.isDestination);

      return ok({
        provider: 'mongodb',
        needsConfirmation: false,
        isAmbiguous: false,
        usedAi: false,
        suggestions: defaults.slice(0, 10).map((lm) => ({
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

    // Fetch live Google Places API (New) predictions when configured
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

    // In destination mode, also check Stage 1 ambiguity / AI fallback when query >= 3 chars
    // and Google Places didn't already yield clear live predictions (or local matches are ambiguous)
    let stage1Meta = { needsConfirmation: false, isAmbiguous: false, usedAi: false };
    let combined = [...localMatches.slice(0, 5), ...googleFiltered.slice(0, 6)];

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

    return ok({
      provider: googleRes.configured && !googleRes.error ? 'google_places_and_mongodb' : 'mongodb_fallback',
      placesConfigured: googleRes.configured,
      placesError: googleRes.error || null,
      ...stage1Meta,
      suggestions: combined.slice(0, 10),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
