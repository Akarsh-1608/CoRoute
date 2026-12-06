import { normalizeLandmarkText } from '@/models/Landmark.js';
import { resolveLandmarksWithGemini } from '@/lib/gemini.js';

export const DEFAULT_RANKING_WEIGHTS = {
  destination: 0.5,
  time: 0.3,
  pickup: 0.2,
};

/**
 * Normalizes a destination query for deterministic comparison.
 */
export function normalizeQuery(text) {
  return normalizeLandmarkText(text);
}

/**
 * Computes Levenshtein edit distance between two normalized strings.
 */
export function levenshteinDistance(a, b) {
  const s = String(a || '');
  const t = String(b || '');
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;

  const prev = Array.from({ length: t.length + 1 }, (_, i) => i);
  const curr = new Array(t.length + 1);

  for (let i = 1; i <= s.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= t.length; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= t.length; j += 1) {
      prev[j] = curr[j];
    }
  }
  return prev[t.length];
}

/**
 * Computes similarity score [0..1] combining substring, token overlap, and Levenshtein similarity.
 */
export function computeTextSimilarity(queryNorm, targetNorm) {
  if (!queryNorm || !targetNorm) return 0;
  if (queryNorm === targetNorm) return 1;

  const qTokens = new Set(queryNorm.split(' ').filter(Boolean));
  const tTokens = new Set(targetNorm.split(' ').filter(Boolean));
  let intersection = 0;
  for (const tok of qTokens) {
    if (tTokens.has(tok)) intersection += 1;
  }
  const union = new Set([...qTokens, ...tTokens]).size || 1;
  const jaccard = intersection / union;

  const containsBonus =
    targetNorm.includes(queryNorm) || queryNorm.includes(targetNorm) ? 0.25 : 0;

  const maxLen = Math.max(queryNorm.length, targetNorm.length);
  const levSim = maxLen > 0 ? 1 - levenshteinDistance(queryNorm, targetNorm) / maxLen : 0;

  return Math.min(0.95, Math.max(jaccard * 0.85 + containsBonus, levSim * 0.9));
}

/**
 * Stage 1: Retrieves candidate destination landmarks using:
 * 1) Normalization
 * 2) Exact landmark name match
 * 3) Stored alias match
 * 4) Fuzzy string matching
 * 5) Optional Gemini AI-assisted interpretation when exact/alias confidence is insufficient
 */
export async function resolveDestinationCandidates(query, landmarks, options = {}) {
  const start = Date.now();
  const useAi = options.useAi !== false;
  const normalizedQuery = normalizeQuery(query);

  if (!normalizedQuery) {
    return {
      query,
      normalizedQuery,
      candidates: [],
      needsConfirmation: true,
      isAmbiguous: false,
      usedAi: false,
      executionTimeMs: Date.now() - start,
    };
  }

  const candidateMap = new Map();

  for (const landmark of landmarks) {
    if (landmark.isActive === false) continue;
    const id = String(landmark._id || landmark.id);
    const nameNorm = landmark.normalizedName || normalizeQuery(landmark.name);
    const aliasNorms = (landmark.normalizedAliases?.length
      ? landmark.normalizedAliases
      : (landmark.aliases || []).map(normalizeQuery)
    ).filter(Boolean);

    if (nameNorm === normalizedQuery) {
      candidateMap.set(id, {
        landmark,
        landmarkId: id,
        name: landmark.name,
        category: landmark.category,
        confidence: 0.99,
        matchType: 'exact',
        reason: `Exact landmark name match for "${landmark.name}".`,
      });
      continue;
    }

    if (aliasNorms.includes(normalizedQuery)) {
      candidateMap.set(id, {
        landmark,
        landmarkId: id,
        name: landmark.name,
        category: landmark.category,
        confidence: 0.94,
        matchType: 'alias',
        reason: `Matched stored alias "${query}" for ${landmark.name}.`,
      });
      continue;
    }

    let bestFuzzy = computeTextSimilarity(normalizedQuery, nameNorm);
    let matchedAgainst = landmark.name;
    for (const alias of aliasNorms) {
      const sim = computeTextSimilarity(normalizedQuery, alias);
      if (sim > bestFuzzy) {
        bestFuzzy = sim;
        matchedAgainst = alias;
      }
    }

    if (bestFuzzy >= 0.42) {
      candidateMap.set(id, {
        landmark,
        landmarkId: id,
        name: landmark.name,
        category: landmark.category,
        confidence: Math.round(bestFuzzy * 0.88 * 100) / 100,
        matchType: 'fuzzy',
        reason: `Fuzzy match against "${matchedAgainst}" (${Math.round(bestFuzzy * 100)}% text similarity).`,
      });
    }
  }

  const preAiCandidates = Array.from(candidateMap.values()).sort(
    (a, b) => b.confidence - a.confidence
  );

  const hasHighConfidenceUnique =
    preAiCandidates.length === 1 && preAiCandidates[0].confidence >= 0.92;
  const hasClearWinner =
    preAiCandidates.length > 1 &&
    preAiCandidates[0].confidence >= 0.94 &&
    preAiCandidates[0].confidence - preAiCandidates[1].confidence >= 0.15;

  let usedAi = false;
  let aiCandidates = [];

  if (useAi && !hasHighConfidenceUnique && !hasClearWinner) {
    const aiResult = await resolveLandmarksWithGemini(query, landmarks);
    usedAi = aiResult.usedAi;
    aiCandidates = aiResult.candidates || [];

    for (const aiItem of aiCandidates) {
      const lm = landmarks.find((l) => String(l._id || l.id) === aiItem.landmarkId);
      if (!lm) continue;
      const existing = candidateMap.get(aiItem.landmarkId);
      const aiConf = Math.round(aiItem.confidence * 100) / 100;
      if (!existing || aiConf > existing.confidence) {
        candidateMap.set(aiItem.landmarkId, {
          landmark: lm,
          landmarkId: aiItem.landmarkId,
          name: lm.name,
          category: lm.category,
          confidence: aiConf,
          matchType: 'ai_assisted',
          reason: aiItem.reason || `AI-assisted semantic match to ${lm.name}.`,
        });
      }
    }
  }

  const finalCandidates = Array.from(candidateMap.values())
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 5);

  // Ambiguity & confirmation check: never silently choose an ambiguous destination
  const top = finalCandidates[0];
  const second = finalCandidates[1];
  const isAmbiguous = Boolean(
    finalCandidates.length > 1 && top && second && top.confidence - second.confidence < 0.18
  );
  const needsConfirmation =
    finalCandidates.length === 0 ||
    isAmbiguous ||
    !top ||
    top.confidence < 0.9 ||
    top.matchType === 'ai_assisted' ||
    top.matchType === 'fuzzy';

  return {
    query,
    normalizedQuery,
    candidates: finalCandidates.map(({ landmark, ...rest }) => ({
      ...rest,
      latitude: landmark.latitude,
      longitude: landmark.longitude,
      aliases: landmark.aliases || [],
      address: landmark.address || landmark.description || '',
      description: landmark.description || '',
    })),
    needsConfirmation,
    isAmbiguous,
    usedAi,
    aiCandidates,
    executionTimeMs: Date.now() - start,
  };
}

/**
 * Computes great-circle distance in kilometers using the Haversine formula.
 */
export function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lon1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lon2)
  ) {
    return null;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

/**
 * Builds a unified destination descriptor from a populated Landmark or inline ride destination fields.
 */
export function buildEffectiveRideDestination(ride) {
  const populated =
    ride?.destinationLandmarkId &&
    typeof ride.destinationLandmarkId === 'object' &&
    ride.destinationLandmarkId.name
      ? ride.destinationLandmarkId
      : null;

  if (populated) {
    return {
      ...populated,
      latitude: ride.destinationLatitude ?? ride.destinationCoordinates?.latitude ?? populated.latitude,
      longitude: ride.destinationLongitude ?? ride.destinationCoordinates?.longitude ?? populated.longitude,
      destinationPlaceId: ride.destinationPlaceId || populated.googlePlaceId || null,
    };
  }

  if (ride?.destinationName) {
    return {
      _id: ride.destinationLandmarkId || null,
      name: ride.destinationName,
      aliases: ride.destinationAliasesSnapshot || [],
      latitude: ride.destinationLatitude ?? ride.destinationCoordinates?.latitude ?? null,
      longitude: ride.destinationLongitude ?? ride.destinationCoordinates?.longitude ?? null,
      destinationPlaceId: ride.destinationPlaceId || null,
    };
  }

  return ride?.destinationLandmarkId || null;
}

/**
 * Calculates destination compatibility score (0..100) using Place IDs, Haversine coordinates,
 * and destination name/alias matching.
 */
export function scoreDestinationCompatibility(rideDestination, targetDestination) {
  if (!rideDestination || !targetDestination) {
    return { score: 0, matchType: 'incompatible', distanceKm: null };
  }
  const rideId = rideDestination._id || rideDestination.id ? String(rideDestination._id || rideDestination.id) : null;
  const targetId = targetDestination._id || targetDestination.id ? String(targetDestination._id || targetDestination.id) : null;

  if (rideId && targetId && rideId === targetId) {
    return { score: 100, matchType: 'exact_landmark', distanceKm: 0 };
  }

  if (
    rideDestination.googlePlaceId &&
    targetDestination.googlePlaceId &&
    rideDestination.googlePlaceId === targetDestination.googlePlaceId
  ) {
    return { score: 100, matchType: 'exact_place_id', distanceKm: 0 };
  }

  if (
    rideDestination.destinationPlaceId &&
    targetDestination.destinationPlaceId &&
    rideDestination.destinationPlaceId === targetDestination.destinationPlaceId
  ) {
    return { score: 100, matchType: 'exact_place_id', distanceKm: 0 };
  }

  const distKm = haversineDistanceKm(
    rideDestination.latitude,
    rideDestination.longitude,
    targetDestination.latitude,
    targetDestination.longitude
  );

  if (distKm !== null) {
    if (distKm <= 0.3) {
      return { score: 98, matchType: 'same_coordinates', distanceKm: distKm };
    }
    if (distKm <= 1.5) {
      return { score: 90, matchType: 'very_close_destination', distanceKm: distKm };
    }
    if (distKm <= 3.5) {
      return { score: 78, matchType: 'nearby_travel_hub', distanceKm: distKm };
    }
    if (distKm <= 8.0) {
      return { score: 60, matchType: 'related_destination', distanceKm: distKm };
    }
    if (distKm <= 15.0) {
      return { score: 42, matchType: 'regional_destination', distanceKm: distKm };
    }
  }

  // Fallback / coordinate-less destination matching using normalized names and aliases
  const rideTerms = new Set(
    [rideDestination.normalizedName || normalizeQuery(rideDestination.name)]
      .concat((rideDestination.normalizedAliases || rideDestination.aliases || []).map(normalizeQuery))
      .filter(Boolean)
  );
  const targetTerms = new Set(
    [targetDestination.normalizedName || normalizeQuery(targetDestination.name)]
      .concat((targetDestination.normalizedAliases || targetDestination.aliases || []).map(normalizeQuery))
      .filter(Boolean)
  );

  for (const rTerm of rideTerms) {
    if (targetTerms.has(rTerm)) {
      return { score: 96, matchType: 'exact_destination_alias', distanceKm: distKm };
    }
  }

  let bestSim = 0;
  for (const rTerm of rideTerms) {
    for (const tTerm of targetTerms) {
      const sim = computeTextSimilarity(rTerm, tTerm);
      if (sim > bestSim) bestSim = sim;
    }
  }

  if (bestSim >= 0.72) {
    return {
      score: Math.round(bestSim * 85),
      matchType: 'similar_destination_name',
      distanceKm: distKm,
    };
  }

  return { score: 0, matchType: 'incompatible', distanceKm: distKm };
}

/**
 * Calculates time window overlap between passenger request and ride departure window.
 */
export function scoreTimeOverlap(rideStart, rideEnd, reqStart, reqEnd) {
  if (!reqStart || !reqEnd) {
    return {
      score: 75,
      overlapMinutes: null,
      overlapPercent: null,
      compatible: true,
      note: 'No specific departure time filter provided.',
    };
  }

  const rStart = new Date(rideStart).getTime();
  const rEnd = new Date(rideEnd).getTime();
  const qStart = new Date(reqStart).getTime();
  const qEnd = new Date(reqEnd).getTime();

  const overlapMs = Math.max(0, Math.min(rEnd, qEnd) - Math.max(rStart, qStart));
  const overlapMinutes = Math.round(overlapMs / 60000);
  const reqDurationMinutes = Math.max(1, Math.round((qEnd - qStart) / 60000));
  const rideDurationMinutes = Math.max(1, Math.round((rEnd - rStart) / 60000));
  const denom = Math.min(reqDurationMinutes, rideDurationMinutes);
  const overlapPercent = Math.min(100, Math.round((overlapMinutes / denom) * 100));

  if (overlapMinutes > 0) {
    const rideMid = (rStart + rEnd) / 2;
    const reqMid = (qStart + qEnd) / 2;
    const midDiffMin = Math.abs(rideMid - reqMid) / 60000;
    const alignmentBonus = Math.max(0, 25 - midDiffMin * 0.25);
    const score = Math.min(100, Math.round(55 + overlapPercent * 0.2 + alignmentBonus));
    return {
      score,
      overlapMinutes,
      overlapPercent,
      compatible: true,
      note: `${overlapMinutes} min window overlap (${overlapPercent}%).`,
    };
  }

  const gapMs = Math.max(qStart - rEnd, rStart - qEnd);
  const gapMinutes = Math.round(gapMs / 60000);
  if (gapMinutes <= 45) {
    const score = Math.max(15, Math.round(45 - gapMinutes * 0.65));
    return {
      score,
      overlapMinutes: 0,
      overlapPercent: 0,
      compatible: true,
      note: `Adjacent departure (${gapMinutes} min outside requested window).`,
    };
  }

  return {
    score: 0,
    overlapMinutes: 0,
    overlapPercent: 0,
    compatible: false,
    note: `Incompatible departure window (${gapMinutes} min apart).`,
  };
}

/**
 * Calculates pickup proximity score (0..100) from Haversine distance in km.
 */
export function scorePickupProximity(ridePickup, preferredPickup) {
  if (!preferredPickup || !ridePickup) {
    return {
      score: 80,
      distanceKm: null,
      note: 'Standard approved campus pickup point.',
    };
  }

  const rId = String(ridePickup._id || ridePickup.id);
  const pId = String(preferredPickup._id || preferredPickup.id);
  if (rId === pId) {
    return {
      score: 100,
      distanceKm: 0,
      note: `Exact preferred pickup (${ridePickup.name}).`,
    };
  }

  const distanceKm = haversineDistanceKm(
    ridePickup.latitude,
    ridePickup.longitude,
    preferredPickup.latitude,
    preferredPickup.longitude
  );

  if (distanceKm === null) {
    return { score: 75, distanceKm: null, note: 'Coordinates unavailable.' };
  }

  let score;
  if (distanceKm <= 0.3) score = 96;
  else if (distanceKm <= 1.0) score = 88;
  else if (distanceKm <= 2.5) score = 74;
  else if (distanceKm <= 5.0) score = 55;
  else score = Math.max(10, Math.round(55 - (distanceKm - 5) * 6));

  return {
    score,
    distanceKm,
    note: `${distanceKm} km from preferred pickup (${preferredPickup.name}).`,
  };
}

/**
 * Stage 2: Deterministic weighted ride ranking engine.
 * Formula: finalScore = (destinationScore * 0.50) + (timeScore * 0.30) + (pickupScore * 0.20)
 */
export function rankRideCandidate(
  ride,
  { targetDestination, reqStart, reqEnd, preferredPickup, weights = DEFAULT_RANKING_WEIGHTS }
) {
  const effectiveRideDestination = buildEffectiveRideDestination(ride);
  const dest = scoreDestinationCompatibility(effectiveRideDestination, targetDestination);
  const time = scoreTimeOverlap(ride.departureWindowStart, ride.departureWindowEnd, reqStart, reqEnd);
  const pickup = scorePickupProximity(ride.pickupLandmarkId, preferredPickup);

  const rawFinal =
    dest.score * weights.destination + time.score * weights.time + pickup.score * weights.pickup;
  const finalScore = Math.round(rawFinal * 100) / 100;

  const compatible = dest.score > 0 && (time.compatible || !reqStart);
  const destDistText =
    dest.distanceKm !== null && dest.distanceKm > 0 ? `, ${dest.distanceKm} km away` : '';
  const explanationParts = [
    `Destination: ${dest.matchType.replace(/_/g, ' ')}${destDistText} (${dest.score}/100)`,
    `Time: ${time.note} (${time.score}/100)`,
    `Pickup: ${pickup.note} (${pickup.score}/100)`,
  ];

  return {
    compatible,
    destinationMatchType: dest.matchType,
    destinationDistanceKm: dest.distanceKm,
    timeOverlapMinutes: time.overlapMinutes,
    timeOverlapPercent: time.overlapPercent,
    pickupDistanceKm: pickup.distanceKm,
    componentScores: {
      destinationScore: dest.score,
      timeScore: time.score,
      pickupScore: pickup.score,
    },
    weights,
    finalScore,
    explanation: explanationParts.join(' • '),
  };
}
