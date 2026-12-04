import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Enter a valid college email address').toLowerCase(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(10, 'Invalid verification token').optional(),
  email: z.string().trim().email().toLowerCase().optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(10, 'Invalid reset token'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  profilePicture: z.string().trim().max(500).optional(),
  preferredPickups: z.array(z.string().trim().min(1)).max(10).optional(),
  preferredDestinations: z.array(z.string().trim().min(1)).max(10).optional(),
  travelPreferences: z
    .object({
      quietRide: z.boolean().optional(),
      luggageFlexible: z.boolean().optional(),
      genderPreference: z.enum(['any', 'same_gender']).optional(),
      notes: z.string().trim().max(250).optional(),
    })
    .optional(),
});

export const blockUserSchema = z.object({
  targetUserId: z.string().trim().min(1, 'Target user is required'),
  action: z.enum(['block', 'unblock']).default('block'),
});
