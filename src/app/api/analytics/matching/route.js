import { connectDB } from '@/lib/db.js';
import { ok, handleApiError } from '@/lib/apiResponse.js';
import {
  resolveDestinationCandidates,
  rankRideCandidate,
} from '@/services/matchingEngine.js';
import Landmark from '@/models/Landmark.js';
import Ride from '@/models/Ride.js';
import MatchingLog from '@/models/MatchingLog.js';

export async function GET() {
  try {
    await connectDB();
    const recentLogs = await MatchingLog.find({})
      .sort({ createdAt: -1 })
      .limit(20)
      .populate('acceptedLandmarkId', 'name category')
      .lean();

    return ok({ logs: recentLogs.map((l) => ({ ...l, id: String(l._id) })) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST() {
  try {
    await connectDB();
    const landmarks = await Landmark.find({ isActive: true }).lean();
    const destinations = landmarks.filter((l) => l.isDestination);
    const rides = await Ride.find({ status: { $in: ['open', 'full'] } })
      .populate('pickupLandmarkId')
      .populate('destinationLandmarkId')
      .lean();

    // Seeded benchmark fixtures covering:
    // 1. Ambiguous station name ("Station" or "City Station")
    // 2. Unseen alias ("Netaji Subhas Terminal" or "Dum Dum flight hub")
    // 3. Exact alias ("CCU")
    const fixtures = [
      {
        label: 'Ambiguous Station Name',
        query: 'Station',
        notes: 'Tests ambiguity detection so multiple plausible stations trigger student confirmation.',
      },
      {
        label: 'Unseen Alias / Informal Phrase',
        query: 'Dum Dum flight terminal',
        notes: 'Tests fuzzy + Gemini AI-assisted interpretation for an unseen destination phrasing.',
      },
      {
        label: 'Stored Airport Code Alias',
        query: 'CCU',
        notes: 'Tests exact stored alias lookup without needing AI fallback.',
      },
    ];

    const comparisons = [];
    for (const fx of fixtures) {
      const exactOnly = await resolveDestinationCandidates(fx.query, destinations, { useAi: false });
      const aiAssisted = await resolveDestinationCandidates(fx.query, destinations, { useAi: true });

      comparisons.push({
        label: fx.label,
        query: fx.query,
        notes: fx.notes,
        exactLookup: {
          candidates: exactOnly.candidates,
          needsConfirmation: exactOnly.needsConfirmation,
          isAmbiguous: exactOnly.isAmbiguous,
          executionTimeMs: exactOnly.executionTimeMs,
        },
        aiAssistedLookup: {
          candidates: aiAssisted.candidates,
          needsConfirmation: aiAssisted.needsConfirmation,
          isAmbiguous: aiAssisted.isAmbiguous,
          usedAi: aiAssisted.usedAi,
          executionTimeMs: aiAssisted.executionTimeMs,
        },
      });
    }

    // Also demonstrate Stage 2 deterministic ranking including an incompatible time window
    let rankingDemo = null;
    if (rides.length > 0 && destinations.length > 0) {
      const targetDest = rides[0].destinationLandmarkId ||
        (rides[0].destinationName
          ? {
              name: rides[0].destinationName,
              aliases: rides[0].destinationAliasesSnapshot || [],
              latitude: rides[0].destinationCoordinates?.latitude ?? null,
              longitude: rides[0].destinationCoordinates?.longitude ?? null,
            }
          : destinations[0]);
      const preferredPickup = landmarks.find((l) => l.isCampusPickup) || rides[0].pickupLandmarkId;

      const compatibleReqStart = new Date(rides[0].departureWindowStart);
      const compatibleReqEnd = new Date(rides[0].departureWindowEnd);
      const incompatibleReqStart = new Date(compatibleReqEnd.getTime() + 5 * 60 * 60 * 1000);
      const incompatibleReqEnd = new Date(incompatibleReqStart.getTime() + 60 * 60 * 1000);

      const sampleRide = rides[0];
      const compatibleScore = rankRideCandidate(sampleRide, {
        targetDestination: targetDest,
        reqStart: compatibleReqStart,
        reqEnd: compatibleReqEnd,
        preferredPickup,
      });
      const incompatibleScore = rankRideCandidate(sampleRide, {
        targetDestination: targetDest,
        reqStart: incompatibleReqStart,
        reqEnd: incompatibleReqEnd,
        preferredPickup,
      });

      rankingDemo = {
        rideSummary: `${sampleRide.pickupLandmarkId?.name || 'Pickup'} -> ${
          sampleRide.destinationName || sampleRide.destinationLandmarkId?.name || 'Destination'
        } (${sampleRide.departureDate} ${sampleRide.departureTime})`,
        targetDestination: targetDest.name,
        preferredPickup: preferredPickup?.name || 'Any',
        compatibleWindowResult: compatibleScore,
        incompatibleWindowResult: incompatibleScore,
      };
    }

    return ok({ comparisons, rankingDemo });
  } catch (err) {
    return handleApiError(err);
  }
}
