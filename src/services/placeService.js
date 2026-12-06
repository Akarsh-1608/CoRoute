import Landmark, { normalizeLandmarkText } from '@/models/Landmark.js';
import { AppError } from '@/lib/apiResponse.js';
import { fetchGooglePlaceDetails } from '@/lib/googlePlaces.js';

/**
 * Finds an existing MongoDB landmark by googlePlaceId or inserts a new one atomically.
 * Prevents duplicate landmarks for the same Google Place ID even under concurrent requests.
 */
export async function upsertGooglePlaceLandmark(place) {
  const googlePlaceId = String(place.googlePlaceId || '').trim();
  if (!googlePlaceId) {
    throw new AppError('Google Place ID is required.', 400, 'MISSING_PLACE_ID');
  }

  const lat = Number(place.latitude);
  const lng = Number(place.longitude);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new AppError('Invalid place coordinates.', 400, 'INVALID_COORDINATES');
  }

  const existing = await Landmark.findOne({ googlePlaceId }).lean();
  if (existing) {
    return existing;
  }

  const name = String(place.name || '').trim().slice(0, 140);
  const address = String(place.address || '').trim().slice(0, 240);
  const doc = {
    name,
    normalizedName: normalizeLandmarkText(name),
    category: place.category || 'other',
    isCampusPickup: false,
    approvalStatus: 'approved',
    isDestination: true,
    latitude: lat,
    longitude: lng,
    location: {
      type: 'Point',
      coordinates: [lng, lat],
    },
    aliases: [],
    normalizedAliases: [],
    googlePlaceId,
    source: 'google_places',
    address,
    description: address,
    isActive: true,
  };

  try {
    const saved = await Landmark.findOneAndUpdate(
      { googlePlaceId },
      { $setOnInsert: doc },
      { upsert: true, new: true, runValidators: true }
    ).lean();
    return saved;
  } catch (err) {
    if (err?.code === 11000) {
      const raced = await Landmark.findOne({ googlePlaceId }).lean();
      if (raced) return raced;
    }
    throw err;
  }
}

/**
 * Validates and resolves a selected place (either existing MongoDB landmarkId or googlePlaceId).
 * Never accepts arbitrary unvalidated text or unverified client coordinates.
 */
export async function resolveAndPersistSelectedPlace({ landmarkId, googlePlaceId, sessionToken }) {
  if (landmarkId) {
    const lm = await Landmark.findOne({ _id: landmarkId, isActive: true }).lean();
    if (!lm) {
      throw new AppError('Selected landmark was not found or is inactive.', 404, 'LANDMARK_NOT_FOUND');
    }
    return lm;
  }

  if (!googlePlaceId) {
    throw new AppError('A valid landmarkId or googlePlaceId must be provided.', 400, 'MISSING_PLACE');
  }

  // Reuse cached MongoDB landmark if this Google Place was already saved
  const cached = await Landmark.findOne({ googlePlaceId, isActive: true }).lean();
  if (cached) {
    return cached;
  }

  // Fetch authoritative place details from Google Places API (New)
  const { configured, place, error } = await fetchGooglePlaceDetails(googlePlaceId, {
    sessionToken,
  });

  if (!configured) {
    throw new AppError(
      'Google Maps Places API key is not configured to resolve new places.',
      400,
      'PLACES_API_UNCONFIGURED'
    );
  }
  if (!place) {
    throw new AppError(error || 'Could not validate selected Google Place.', 400, 'INVALID_GOOGLE_PLACE');
  }

  return upsertGooglePlaceLandmark(place);
}
