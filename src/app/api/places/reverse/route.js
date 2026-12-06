import { ok, fail, handleApiError } from '@/lib/apiResponse.js';
import { enforceRateLimit } from '@/lib/rateLimit.js';
import { isValidCoordinatePair, reverseGeocodeCoordinates } from '@/lib/geocoding.js';

export async function GET(request) {
  try {
    enforceRateLimit(request, { key: 'places_reverse', limit: 60, windowMs: 60_000 });
    const { searchParams } = new URL(request.url);
    const lat = Number(searchParams.get('lat'));
    const lng = Number(searchParams.get('lng'));

    if (!isValidCoordinatePair(lat, lng)) {
      return fail(
        'Valid latitude (-90 to 90) and longitude (-180 to 180) are required.',
        400,
        'INVALID_COORDINATES'
      );
    }

    const place = await reverseGeocodeCoordinates(lat, lng);
    return ok({ place });
  } catch (err) {
    return handleApiError(err);
  }
}
