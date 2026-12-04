import { connectDB } from '@/lib/db.js';
import { ok, handleApiError } from '@/lib/apiResponse.js';
import { enforceRateLimit } from '@/lib/rateLimit.js';
import { getOptionalUser } from '@/lib/auth.js';
import { resolveLandmarkSchema } from '@/lib/validators/landmark.js';
import { resolveDestinationCandidates } from '@/services/matchingEngine.js';
import Landmark from '@/models/Landmark.js';
import MatchingLog from '@/models/MatchingLog.js';

export async function POST(request) {
  try {
    enforceRateLimit(request, { key: 'landmark_resolve', limit: 60, windowMs: 60_000 });
    const body = await request.json();
    const input = resolveLandmarkSchema.parse(body);

    await connectDB();
    const user = await getOptionalUser(request);
    const landmarks = await Landmark.find({ isActive: true, isDestination: true }).lean();

    const resolution = await resolveDestinationCandidates(input.query, landmarks, {
      useAi: input.useAi,
    });

    await MatchingLog.create({
      userId: user?._id || null,
      query: input.query,
      normalizedQuery: resolution.normalizedQuery,
      usedAi: resolution.usedAi,
      needsConfirmation: resolution.needsConfirmation,
      exactCandidates: resolution.candidates
        .filter((c) => c.matchType !== 'ai_assisted')
        .map((c) => ({ landmarkId: c.landmarkId, name: c.name, confidence: c.confidence, matchType: c.matchType })),
      aiCandidates: resolution.aiCandidates || [],
      acceptedLandmarkId: !resolution.needsConfirmation && resolution.candidates[0]
        ? resolution.candidates[0].landmarkId
        : null,
      executionTimeMs: resolution.executionTimeMs,
    });

    return ok(resolution);
  } catch (err) {
    return handleApiError(err);
  }
}
