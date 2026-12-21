import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your full name.').max(100),
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  phone: z.string().trim().max(32).optional().default(''),
  password: z.string().min(8, 'Password must be at least 8 characters long.').max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(160),
  password: z.string().min(1, 'Enter your password.').max(128),
});

export const claimAdminSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  phone: z.string().trim().max(32).optional(),
  password: z.string().min(10, 'Admin password must be at least 10 characters.').max(128),
  setupCode: z.string().trim().max(128).optional().default(''),
});

export const mfaVerifySchema = z.object({
  code: z.string().trim().min(6).max(16),
});

export const mfaChallengeSchema = z.object({
  challengeToken: z.string().trim().min(16).max(200),
  code: z.string().trim().min(6).max(16),
});

export const mfaDisableSchema = z.object({
  password: z.string().min(1).max(128),
  code: z.string().trim().min(6).max(16),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email().max(160),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16).max(200),
  newPassword: z.string().min(8, 'New password must be at least 8 characters.').max(128),
});

export const verifyEmailConfirmSchema = z.object({
  token: z.string().trim().min(16).max(200),
});

export const createOrderSchema = z.object({
  serviceId: z.string().trim().min(1).max(80),
  details: z.record(z.string().max(60), z.string().max(2000)).optional().default({}),
  aiOutput: z.string().max(10000).optional(),
  attachments: z
    .array(
      z.object({
        fileId: z.string().trim().max(80).optional(),
        name: z.string().trim().max(120),
        mimeType: z.string().trim().max(120).optional(),
        sizeBytes: z.number().finite().min(0).max(25_000_000).optional(),
      })
    )
    .max(8)
    .optional()
    .default([]),
});

export const contactInquirySchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name.').max(100),
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  phone: z.string().trim().max(32).optional().default(''),
  subject: z.string().trim().min(2, 'Please enter a subject.').max(160),
  message: z.string().trim().min(10, 'Please share a bit more detail.').max(2500),
});

export const travelQuoteSchema = z.object({
  options: z
    .array(
      z.object({
        airline: z.string().trim().min(1).max(100),
        route: z.string().trim().min(3).max(80),
        departureTime: z.string().trim().min(1).max(80),
        arrivalTime: z.string().trim().max(80).default(''),
        stops: z.string().trim().max(60).default('Non-stop'),
        baggage: z.string().trim().max(80).default('23kg checked'),
        fareNgn: z.number().finite().positive().max(100_000_000),
      })
    )
    .min(1)
    .max(5),
  validUntil: z.string().trim().min(1).max(80),
  supplierNote: z.string().trim().max(600).optional(),
  verifiedBookingRef: z.string().trim().max(40).optional(),
});

export const flightSearchSchema = z.object({
  origin: z.string().trim().min(3).max(40),
  destination: z.string().trim().min(3).max(40),
  departureDate: z.string().trim().min(8).max(20),
  returnDate: z.string().trim().max(20).optional(),
  adults: z.number().int().min(1).max(9).default(1),
  cabinClass: z.string().trim().max(40).default('Economy'),
});

const signupPassword = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(128)
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), 'Password must include at least one letter and one number.');

const puzzleSelection = z.array(z.number().int().min(0).max(8)).min(1).max(9);

export const signupStartSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your full name.').max(100),
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  phone: z.string().trim().max(32).optional().default(''),
  password: signupPassword,
  challengeId: z.string().min(8).max(64),
  selected: puzzleSelection,
});

export const signupVerifySchema = z.object({
  pendingId: z.string().min(6).max(64),
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.'),
});

export const signupResendSchema = z.object({
  pendingId: z.string().min(6).max(64),
  challengeId: z.string().min(8).max(64),
  selected: puzzleSelection,
});
