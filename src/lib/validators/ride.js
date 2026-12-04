import { z } from 'zod';

export const createRideSchema = z.object({
  pickupLandmarkId: z.string().trim().min(1, 'Approved campus pickup point is required'),
  destinationLandmarkId: z.string().trim().min(1, 'Destination landmark is required'),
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
});

export const updateRideSchema = z.object({
  pickupLandmarkId: z.string().trim().min(1).optional(),
  destinationLandmarkId: z.string().trim().min(1).optional(),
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
});

export const cancelRideSchema = z.object({
  reason: z.string().trim().min(3, 'Please provide a brief cancellation reason').max(300),
});

export const matchRidesSchema = z.object({
  destinationLandmarkId: z.string().trim().min(1, 'Confirmed destination landmark is required'),
  departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  desiredTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  windowMinutes: z.number().int().min(15).max(360).default(90),
  preferredPickupLandmarkId: z.string().trim().optional(),
  minSeats: z.number().int().min(1).max(6).default(1),
  maxFarePerPerson: z.number().min(0).optional(),
  sortBy: z.enum(['score', 'departure', 'fare', 'seats']).default('score'),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(50).default(12),
});
