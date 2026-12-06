import { z } from 'zod';

export const landmarkCategories = [
  'campus_gate',
  'campus_building',
  'hostel',
  'airport',
  'railway_station',
  'bus_terminal',
  'city_hub',
  'other',
];

export const createLandmarkSchema = z.object({
  name: z.string().trim().min(2).max(140),
  category: z.enum(landmarkCategories),
  isCampusPickup: z.boolean().default(false),
  approvalStatus: z.enum(['approved', 'pending', 'rejected']).default('approved'),
  isDestination: z.boolean().default(true),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  aliases: z.array(z.string().trim().min(1).max(100)).max(25).default([]),
  address: z.string().trim().max(240).default(''),
  description: z.string().trim().max(400).default(''),
  isActive: z.boolean().default(true),
});

export const updateLandmarkSchema = createLandmarkSchema.partial();

export const adminPickupActionSchema = z.object({
  action: z.enum(['approve', 'reject', 'activate', 'deactivate']).optional(),
  name: z.string().trim().min(2).max(140).optional(),
  category: z.enum(landmarkCategories).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  aliases: z.array(z.string().trim().min(1).max(100)).max(25).optional(),
  address: z.string().trim().max(240).optional(),
  description: z.string().trim().max(400).optional(),
});

export const resolveLandmarkSchema = z.object({
  query: z.string().trim().min(1, 'Destination query is required').max(160),
  useAi: z.boolean().default(true),
});

export const selectPlaceSchema = z
  .object({
    landmarkId: z.string().trim().min(1).optional(),
    googlePlaceId: z.string().trim().min(2).max(200).optional(),
    sessionToken: z.string().trim().max(128).optional(),
  })
  .refine((data) => Boolean(data.landmarkId || data.googlePlaceId), {
    message: 'Either landmarkId or googlePlaceId is required.',
  });
