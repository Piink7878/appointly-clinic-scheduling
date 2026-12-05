// ==============================================================================
// Appointly Server — Auth Module Request Schemas
// ==============================================================================
// Reference: System-Level SDS Section 5.2 & Sprint 1 Contracts (F-001)
// ==============================================================================

import { z } from 'zod';
import { isValidPastDate, isValidPhoneNumber, parseDob } from '../patients/validation';

export const loginSchema = z.object({
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .email('Invalid email address format'),
  password: z
    .string({ required_error: 'Password is required' })
    .min(1, 'Password must not be empty'),
});

export type LoginInput = z.infer<typeof loginSchema>;

/** Sprint 2 password policy (FR-001, FR-005): 8-128 chars with at least one letter and one digit. */
export const passwordSchema = z
  .string({ required_error: 'Password is required' })
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must not exceed 128 characters')
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'Password must contain at least one letter and one digit');

/** POST /api/v1/auth/register: patient self-registration (FR-001). The role is never taken from the client. */
export const registerSchema = z.object({
  email: z.string({ required_error: 'Email is required' }).trim().toLowerCase().email('Invalid email address format').max(255),
  password: passwordSchema,
  fullName: z.string({ required_error: 'fullName is required' }).trim().min(1, 'fullName must not be empty').max(150),
  phoneNumber: z.string({ required_error: 'phoneNumber is required' }).trim().refine(isValidPhoneNumber, 'phoneNumber must be a valid Thai mobile or E.164 number'),
  dateOfBirth: z
    .string()
    .optional()
    .refine((v) => v === undefined || isValidPastDate(v), 'dateOfBirth must be a past date')
    .transform((v) => (v === undefined ? undefined : parseDob(v))),
});
export type RegisterInput = z.infer<typeof registerSchema>;

/** PATCH /api/v1/auth/password (FR-005). */
export const changePasswordSchema = z.object({
  currentPassword: z.string({ required_error: 'currentPassword is required' }).min(1, 'currentPassword must not be empty'),
  newPassword: passwordSchema,
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
