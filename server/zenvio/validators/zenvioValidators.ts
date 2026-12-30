import { z } from 'zod';

const STRONG_PW_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/;

export const zenvioLoginSchema = z.object({
  portalType: z.enum(['super-admin', 'agency', 'employee', 'client']),
  email: z.string().trim().email('Valid email address required.'),
  password: z.string().min(1, 'Password is required.'),
  rememberMe: z.boolean().optional().default(true),
});

export const zenvioFirstLoginChangeSchema = z.object({
  currentTempPassword: z.string().min(1, 'Current temporary password is required.'),
  newPassword: z
    .string()
    .regex(STRONG_PW_REGEX, 'New password must be 8+ chars with letters and numbers.'),
});

export const zenvioChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.'),
    newPassword: z
      .string()
      .regex(STRONG_PW_REGEX, 'New password must be 8+ chars with letters and numbers.'),
    confirmPassword: z.string().min(1, 'Password confirmation is required.'),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'New password and confirmation do not match.',
    path: ['confirmPassword'],
  });

export const zenvioResetRequestSchema = z.object({
  portalScope: z.enum(['super-admin', 'agency', 'employee', 'client']),
  email: z.string().trim().email('Valid email address required.'),
});

export const zenvioResetCompleteSchema = z.object({
  email: z.string().trim().email(),
  rawToken: z.string().trim().min(4, 'Verification token is required.'),
  newPassword: z
    .string()
    .regex(STRONG_PW_REGEX, 'New password must be 8+ chars with letters and numbers.'),
});

export const zenvioCreateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(150),
  role: z.string().trim().min(2),
  jobTitle: z.string().max(120).optional().default(''),
  avatarUrl: z.string().optional().default(''),
  assignedClientIds: z.array(z.string()).optional().default([]),
  assignedProjectIds: z.array(z.string()).optional().default([]),
  permissions: z.record(z.boolean()).optional().default({}),
  temporaryPassword: z
    .string()
    .regex(STRONG_PW_REGEX, 'Temporary password must be 8+ chars with letters and numbers.'),
  tempExpiryHours: z.number().int().min(1).max(720).optional().default(48),
  accountStatus: z
    .enum(['Active', 'Pending Activation', 'Suspended'])
    .optional()
    .default('Pending Activation'),
  agencyName: z.string().max(120).optional(),
});

export const zenvioClientSaveSchema = z.object({
  id: z.string().optional(),
  status: z.enum(['Active', 'Archived']).optional().default('Active'),
  crmStage: z
    .enum(['Onboarding', 'Active Retainer', 'Expansion', 'Paused', 'Archived'])
    .optional()
    .default('Onboarding'),
  monthlyRetainer: z.number().min(0).optional().default(35000),
  monthlyPostGoal: z.number().int().min(1).max(500).optional().default(20),
  businessName: z.string().trim().min(2).max(160),
  businessLogo: z.string().optional().default(''),
  industry: z.string().trim().min(1).max(120),
  businessWebsite: z.string().max(300).optional().default(''),
  contactPerson: z.string().max(120).optional().default(''),
  email: z.string().max(160).optional().default(''),
  phoneNumber: z.string().max(40).optional().default(''),
  businessAddress: z.string().max(300).optional().default(''),
  targetAudience: z.string().max(500).optional().default(''),
  targetLocation: z.string().max(200).optional().default(''),
  businessDescription: z.string().max(1000).optional().default(''),
  brandVoice: z.string().max(300).optional().default(''),
  primaryMarketingGoal: z.string().max(300).optional().default(''),
  competitors: z.string().max(400).optional().default(''),
  mainServices: z.string().max(500).optional().default(''),
  products: z.string().max(500).optional().default(''),
  primaryKeywords: z.string().max(400).optional().default(''),
  socialPlatforms: z.array(z.string()).optional().default(['Instagram']),
  brandColours: z.array(z.string()).optional().default(['#A98558', '#252525']),
  preferredFonts: z.string().max(150).optional().default('Inter, Manrope'),
  contentTone: z.string().max(120).optional().default('Professional'),
  wordsToAvoid: z.string().max(300).optional().default(''),
  brandInstructions: z.string().max(1000).optional().default(''),
  assignedMemberIds: z.array(z.string()).optional().default([]),
  subscriptionPlan: z
    .enum(['Free', 'Starter', 'Professional', 'Agency', 'Enterprise'])
    .optional()
    .default('Starter'),
  socialAccounts: z.array(z.record(z.unknown())).optional(),
});

export const zenvioPostUpsertSchema = z.object({
  id: z.string().optional(),
  clientId: z.string().min(1),
  title: z.string().trim().min(1).max(200),
  caption: z.string().trim().min(1).max(10000),
  hashtags: z.array(z.string()).optional().default([]),
  platform: z.enum([
    'Instagram',
    'Facebook',
    'LinkedIn',
    'YouTube',
    'Twitter/X',
    'Threads',
    'Pinterest',
    'TikTok',
  ]),
  contentType: z.string().min(1),
  category: z.string().default('Educational'),
  status: z.enum([
    'Draft',
    'Internal Review',
    'Pending Approval',
    'Changes Requested',
    'Approved',
    'Ready to Publish',
    'Scheduled',
    'Published',
    'Rejected',
  ]),
  scheduledDate: z.string().optional().default(''),
  scheduledTime: z.string().optional().default('10:00'),
  timezone: z.string().optional().default('Asia/Kolkata'),
  assignedMemberId: z.string().optional().default(''),
  mediaUrl: z.string().optional().default(''),
  notes: z.string().max(2000).optional().default(''),
  campaignId: z.string().optional().default(''),
});

export const zenvioPostReviewSchema = z.object({
  decision: z.enum([
    'Internal Review',
    'Pending Approval',
    'Approved',
    'Changes Requested',
    'Rejected',
    'Ready to Publish',
  ]),
  comment: z.string().max(1000).optional().default(''),
});
