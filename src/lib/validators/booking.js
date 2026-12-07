import { z } from 'zod';

export const createRequestSchema = z.object({
  seatsRequested: z.number().int().min(1).max(6).default(1),
  pickupLandmarkId: z.string().trim().optional(),
  message: z.string().trim().max(300).default(''),
  joinWaitlistIfFull: z.boolean().default(true),
  matchSnapshot: z
    .object({
      destinationScore: z.number().optional(),
      timeScore: z.number().optional(),
      pickupScore: z.number().optional(),
      finalScore: z.number().optional(),
      explanation: z.string().optional(),
    })
    .optional(),
});

export const coordinationDetailsSchema = z.object({
  meetingSpotNotes: z.string().trim().max(400).optional(),
  contactNote: z.string().trim().max(200).optional(),
  departureNotes: z.string().trim().max(400).optional(),
});

export const createInviteSchema = z.object({
  label: z.string().trim().min(2).max(80).default('Ride Group Invite'),
  expiresInHours: z.number().int().min(1).max(168).default(24),
  maxUses: z.number().int().min(1).max(20).default(5),
  requireApproval: z.boolean().default(true),
});

export const sendMessageSchema = z.object({
  content: z.string().trim().min(1, 'Message cannot be empty').max(1000),
});

export const createRatingSchema = z.object({
  rideId: z.string().trim().min(1),
  rateeId: z.string().trim().min(1),
  roleRated: z.enum(['host', 'passenger']),
  score: z.number().int().min(1).max(5),
  comment: z.string().trim().max(400).default(''),
});

export const createReportSchema = z.object({
  targetType: z.enum(['user', 'ride', 'message']),
  targetUserId: z.string().trim().optional(),
  targetRideId: z.string().trim().optional(),
  reasonCategory: z.enum(['safety', 'harassment', 'spam', 'no_show', 'misleading_info', 'other']),
  description: z.string().trim().min(10, 'Please provide at least 10 characters of detail').max(800),
});

export const reviewReportSchema = z.object({
  status: z.enum(['under_review', 'resolved', 'dismissed']),
  resolutionNotes: z.string().trim().max(500).default(''),
});

export const adminUserActionSchema = z.object({
  action: z.enum(['suspend', 'activate', 'verify', 'unverify']),
  reason: z.string().trim().max(300).optional(),
});
