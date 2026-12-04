import { connectDB } from '@/lib/db.js';
import { ok, handleApiError } from '@/lib/apiResponse.js';
import { enforceRateLimit } from '@/lib/rateLimit.js';
import { selectPlaceSchema } from '@/lib/validators/landmark.js';
import { resolveAndPersistSelectedPlace } from '@/services/placeService.js';

export async function POST(request) {
  try {
    enforceRateLimit(request, { key: 'places_select', limit: 60, windowMs: 60_000 });
    const body = await request.json();
    const input = selectPlaceSchema.parse(body);

    await connectDB();
    const landmark = await resolveAndPersistSelectedPlace(input);

    return ok({
      place: {
        id: String(landmark._id),
        landmarkId: String(landmark._id),
        googlePlaceId: landmark.googlePlaceId || null,
        name: landmark.name,
        address: landmark.address || landmark.description || '',
        description: landmark.description || '',
        category: landmark.category,
        latitude: landmark.latitude,
        longitude: landmark.longitude,
        isCampusPickup: Boolean(landmark.isCampusPickup),
        source: landmark.source || 'admin',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
