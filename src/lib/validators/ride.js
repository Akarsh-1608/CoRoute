import { z } from 'zod';

const destinationCoordinatesSchema = z
  .object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  })
  .nullable()
  .optional();

function hasValidCoordinates(data) {
  const lat = data.destinationLatitude ?? data.destinationCoordinates?.latitude;
  const lng = data.destinationLongitude ?? data.destinationCoordinates?.longitude;
  return (
    lat !== null &&
    lat !== undefined &&
    lng !== null &&
    lng !== undefined &&
    Number.isFinite(Number(lat)) &&
    Number.isFinite(Number(lng)) &&
    Number(lat) >= -90 &&
    Number(lat) <= 90 &&
    Number(lng) >= -180 &&
    Number(lng) <= 180
  );
}

export const createRideSchema = z
  .object({
    pickupLandmarkId: z.string().trim().min(1, 'Approved campus pickup point is required'),
    destinationLandmarkId: z.string().trim().min(1).nullable().optional(),
    destinationName: z.string().trim().min(2, 'Destination must be at least 2 characters').max(160).optional(),
    destinationAddress: z.string().trim().max(240).optional(),
    destinationLatitude: z.number().min(-90).max(90).nullable().optional(),
    destinationLongitude: z.number().min(-180).max(180).nullable().optional(),
    destinationPlaceId: z.string().trim().max(240).nullable().optional(),
    destinationSource: z.string().trim().max(40).optional(),
    destinationCoordinates: destinationCoordinatesSchema,
    departureDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Departure date must be YYYY-MM-DD'),
    departureTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Departure time must be HH:MM (24-hour)'),
    windowMinutesBefore: z.number().int().min(0).max(180).default(30),
    windowMinutesAfter: z.number().int().min(0).max(180).default(30),
    totalSeats: z.number().int().min(1, 'At least 1 seat required').max(8, 'Maximum 8 seats allowed'),
    totalEstimatedFare: z.number().min(0, 'Fare cannot be negative').max(100000),
    currency: z.string().trim().min(3).max(8).default('INR'),
    vehicleInfo: z
      .object({
        makeModel: z.string().trim().max(80).default(''),
        color: z.string().trim().max(40).default(''),
        plateMasked: z.string().trim().max(24).default(''),
        vehicleType: z.enum(['sedan', 'hatchback', 'suv', 'cab', 'auto', 'other']).default('cab'),
      })
      .default({}),
    notes: z.string().trim().max(500).default(''),
  })
  .refine(
    (data) =>
      Boolean(data.destinationLandmarkId) ||
      Boolean(data.destinationName && hasValidCoordinates(data)),
    {
      message: 'Destination must be selected from geocoded suggestions or resolved to valid coordinates.',
      path: ['destinationName'],
    }
  );

export const updateRideSchema = z
  .object({
    pickupLandmarkId: z.string().trim().min(1).optional(),
    destinationLandmarkId: z.string().trim().min(1).nullable().optional(),
    destinationName: z.string().trim().min(2).max(160).optional(),
    destinationAddress: z.string().trim().max(240).optional(),
    destinationLatitude: z.number().min(-90).max(90).nullable().optional(),
    destinationLongitude: z.number().min(-180).max(180).nullable().optional(),
    destinationPlaceId: z.string().trim().max(240).nullable().optional(),
    destinationSource: z.string().trim().max(40).optional(),
    destinationCoordinates: destinationCoordinatesSchema,
    departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    departureTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
    windowMinutesBefore: z.number().int().min(0).max(180).optional(),
    windowMinutesAfter: z.number().int().min(0).max(180).optional(),
    totalSeats: z.number().int().min(1).max(8).optional(),
    totalEstimatedFare: z.number().min(0).max(100000).optional(),
    vehicleInfo: z
      .object({
        makeModel: z.string().trim().max(80).optional(),
        color: z.string().trim().max(40).optional(),
        plateMasked: z.string().trim().max(24).optional(),
        vehicleType: z.enum(['sedan', 'hatchback', 'suv', 'cab', 'auto', 'other']).optional(),
      })
      .optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .refine(
    (data) => {
      const updatingTextOnly =
        (data.destinationName || data.destinationAddress || data.destinationPlaceId) &&
        !data.destinationLandmarkId;
      return !updatingTextOnly || hasValidCoordinates(data);
    },
    {
      message: 'Destination must be resolved to valid latitude (-90..90) and longitude (-180..180).',
      path: ['destinationName'],
    }
  );

export const cancelRideSchema = z.object({
  reason: z.string().trim().min(3, 'Please provide a brief cancellation reason').max(300),
});

export const matchRidesSchema = z
  .object({
    destinationLandmarkId: z.string().trim().min(1).nullable().optional(),
    destinationQuery: z.string().trim().min(1).max(160).optional(),
    destinationLatitude: z.number().min(-90).max(90).nullable().optional(),
    destinationLongitude: z.number().min(-180).max(180).nullable().optional(),
    destinationPlaceId: z.string().trim().max(240).nullable().optional(),
    destinationCoordinates: destinationCoordinatesSchema,
    departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    desiredTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
    windowMinutes: z.number().int().min(15).max(360).default(90),
    preferredPickupLandmarkId: z.string().trim().optional(),
    minSeats: z.number().int().min(1).max(6).default(1),
    maxFarePerPerson: z.number().min(0).optional(),
    sortBy: z.enum(['score', 'departure', 'fare', 'seats']).default('score'),
    page: z.number().int().min(1).default(1),
    limit: z.number().int().min(1).max(50).default(12),
  })
  .refine((data) => Boolean(data.destinationLandmarkId || data.destinationQuery), {
    message: 'Confirmed destination landmark or destination query is required',
  });
