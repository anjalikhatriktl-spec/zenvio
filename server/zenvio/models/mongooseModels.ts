import mongoose, { Schema, type Model } from 'mongoose';

const POST_STATUS_ENUM = [
  'Draft',
  'Internal Review',
  'Pending Approval',
  'Changes Requested',
  'Approved',
  'Ready to Publish',
  'Scheduled',
  'Published',
  'Rejected',
] as const;

const ACCOUNT_STATUS_ENUM = ['Active', 'Pending Activation', 'Suspended', 'Deactivated'] as const;

const userSchema = new Schema(
  {
    _id: { type: String, required: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    avatarUrl: { type: String, default: '' },
    role: { type: String, required: true },
    jobTitle: { type: String, default: '' },
    isPermanentOwner: { type: Boolean, default: false },
    invitationStatus: {
      type: String,
      enum: ['Pending', 'Accepted', 'Expired', 'Revoked'],
      default: 'Accepted',
    },
    accountStatus: { type: String, enum: ACCOUNT_STATUS_ENUM, default: 'Pending Activation' },
    assignedClientIds: [{ type: String, ref: 'Client' }],
    assignedProjectIds: [{ type: String, ref: 'Project' }],
    permissions: { type: Schema.Types.Mixed, default: {} },
    joinedAt: { type: String, default: '' },
    lastLoginAt: { type: String, default: 'Never' },
    mustChangePassword: { type: Boolean, default: false },
    tempPasswordExpiresAt: { type: String, default: '' },
    inviteSentAt: { type: String, default: '' },
    createdByEmail: { type: String, default: '' },
  },
  { collection: 'users', timestamps: true }
);
userSchema.index({ role: 1, accountStatus: 1 });

const platformAdminSchema = new Schema(
  {
    _id: { type: String, required: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, required: true },
    isPermanentPlatformOwner: { type: Boolean, default: false },
    status: { type: String, enum: ACCOUNT_STATUS_ENUM, default: 'Active' },
    lastLoginAt: { type: String, default: 'Never' },
    mustChangePassword: { type: Boolean, default: false },
    tempPasswordExpiresAt: { type: String, default: '' },
    inviteSentAt: { type: String, default: '' },
  },
  { collection: 'platform_admins', timestamps: true }
);

const platformAgencySchema = new Schema(
  {
    _id: { type: String, required: true },
    name: { type: String, required: true },
    ownerName: { type: String, required: true },
    ownerEmail: { type: String, required: true, lowercase: true },
    plan: { type: String, enum: ['Starter', 'Growth', 'Enterprise'], default: 'Starter' },
    status: { type: String, enum: ['Active', 'Suspended', 'Trial', 'Cancelled'], default: 'Active' },
    monthlyPrice: { type: Number, default: 3999 },
    clientsCount: { type: Number, default: 1 },
    teamCount: { type: Number, default: 1 },
    registeredAt: { type: String, required: true },
  },
  { collection: 'platform_agencies', timestamps: true }
);

const clientSchema = new Schema(
  {
    _id: { type: String, required: true },
    status: { type: String, enum: ['Active', 'Archived'], default: 'Active' },
    crmStage: {
      type: String,
      enum: ['Onboarding', 'Active Retainer', 'Expansion', 'Paused', 'Archived'],
      default: 'Active Retainer',
    },
    monthlyRetainer: { type: Number, default: 0 },
    monthlyPostGoal: { type: Number, default: 20 },
    businessName: { type: String, required: true, trim: true },
    businessLogo: { type: String, default: '' },
    industry: { type: String, required: true },
    businessWebsite: { type: String, default: '' },
    contactPerson: { type: String, default: '' },
    email: { type: String, default: '' },
    phoneNumber: { type: String, default: '' },
    businessAddress: { type: String, default: '' },
    targetAudience: { type: String, default: '' },
    targetLocation: { type: String, default: '' },
    businessDescription: { type: String, default: '' },
    brandVoice: { type: String, default: '' },
    primaryMarketingGoal: { type: String, default: '' },
    competitors: { type: String, default: '' },
    mainServices: { type: String, default: '' },
    products: { type: String, default: '' },
    primaryKeywords: { type: String, default: '' },
    socialPlatforms: [{ type: String }],
    brandColours: [{ type: String }],
    preferredFonts: { type: String, default: '' },
    contentTone: { type: String, default: '' },
    wordsToAvoid: { type: String, default: '' },
    brandInstructions: { type: String, default: '' },
    assignedMemberIds: [{ type: String, ref: 'User' }],
    subscriptionPlan: { type: String, default: 'Starter' },
    createdAtDate: { type: String, default: '' },
  },
  { collection: 'clients', timestamps: true }
);
clientSchema.index({ businessName: 1, status: 1 });

const teamAssignmentSchema = new Schema(
  {
    _id: { type: String, required: true },
    userId: { type: String, ref: 'User', required: true },
    clientId: { type: String, ref: 'Client', required: true },
    projectId: { type: String, ref: 'Project' },
    roleScope: { type: String, default: '' },
  },
  { collection: 'team_assignments', timestamps: true }
);
teamAssignmentSchema.index({ userId: 1, clientId: 1 }, { unique: true });

const socialAccountSchema = new Schema(
  {
    _id: { type: String, required: true },
    clientId: { type: String, ref: 'Client', required: true },
    platform: { type: String, required: true },
    accountName: { type: String, required: true },
    handle: { type: String, required: true },
    status: { type: String, default: 'Planning Profile' },
    followersCount: { type: Number, default: 0 },
    profileUrl: { type: String, default: '' },
    connectionMode: {
      type: String,
      enum: ['planning_profile', 'oauth_connected'],
      default: 'planning_profile',
    },
    oauthTokenEnc: { type: String, default: '' },
    refreshTokenEnc: { type: String, default: '' },
    tokenExpiresAt: { type: String, default: '' },
    lastError: { type: String, default: '' },
  },
  { collection: 'social_accounts', timestamps: true }
);
socialAccountSchema.index({ clientId: 1, platform: 1 });

const projectSchema = new Schema(
  {
    _id: { type: String, required: true },
    clientId: { type: String, ref: 'Client', required: true },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    leadMemberId: { type: String, ref: 'User', required: true },
    assignedMemberIds: [{ type: String, ref: 'User' }],
    status: { type: String, default: 'Active' },
    startDate: { type: String, required: true },
    dueDate: { type: String, required: true },
    milestones: { type: Schema.Types.Mixed, default: [] },
    createdAtDate: { type: String, default: '' },
  },
  { collection: 'projects', timestamps: true }
);
projectSchema.index({ clientId: 1, status: 1 });

const campaignSchema = new Schema(
  {
    _id: { type: String, required: true },
    clientId: { type: String, ref: 'Client', required: true },
    name: { type: String, required: true },
    objective: { type: String, required: true },
    status: { type: String, default: 'Active' },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    platforms: [{ type: String }],
    budgetLabel: { type: String, default: '' },
  },
  { collection: 'campaigns', timestamps: true }
);
campaignSchema.index({ clientId: 1 });

const contentPostSchema = new Schema(
  {
    _id: { type: String, required: true },
    clientId: { type: String, ref: 'Client', required: true },
    title: { type: String, required: true },
    caption: { type: String, required: true },
    hashtags: [{ type: String }],
    platform: { type: String, required: true },
    contentType: { type: String, required: true },
    category: { type: String, default: 'Educational' },
    status: { type: String, enum: POST_STATUS_ENUM, default: 'Draft' },
    scheduledDate: { type: String, default: '' },
    scheduledTime: { type: String, default: '10:00' },
    timezone: { type: String, default: 'Asia/Kolkata' },
    assignedMemberId: { type: String, ref: 'User', default: '' },
    mediaUrl: { type: String, default: '' },
    notes: { type: String, default: '' },
    campaignId: { type: String, default: '' },
    comments: { type: Schema.Types.Mixed, default: [] },
    updatedAtLabel: { type: String, default: '' },
  },
  { collection: 'content_posts', timestamps: true }
);
contentPostSchema.index({ clientId: 1, scheduledDate: 1 });
contentPostSchema.index({ status: 1 });

const contentCalendarJobSchema = new Schema(
  {
    _id: { type: String, required: true },
    postId: { type: String, ref: 'ContentPost', required: true },
    clientId: { type: String, ref: 'Client', required: true },
    platform: { type: String, required: true },
    runAt: { type: String, required: true },
    status: {
      type: String,
      enum: ['queued', 'processing', 'blocked_oauth', 'completed', 'failed', 'cancelled'],
      default: 'queued',
    },
    attempts: { type: Number, default: 0 },
    lastMessage: { type: String, default: '' },
    updatedAtLabel: { type: String, default: '' },
  },
  { collection: 'content_calendar_jobs', timestamps: true }
);
contentCalendarJobSchema.index({ status: 1, runAt: 1 });

const mediaAssetSchema = new Schema(
  {
    _id: { type: String, required: true },
    clientId: { type: String, ref: 'Client', required: true },
    name: { type: String, required: true },
    kind: { type: String, enum: ['image', 'video', 'pdf'], required: true },
    mimeType: { type: String, default: 'application/octet-stream' },
    sizeBytes: { type: Number, default: 0 },
    folder: { type: String, default: 'Campaigns' },
    url: { type: String, default: '' },
    cloudinaryPublicId: { type: String, default: '' },
    sizeLabel: { type: String, required: true },
    uploadedBy: { type: String, required: true },
    createdAtDate: { type: String, default: '' },
  },
  { collection: 'media_assets', timestamps: true }
);
mediaAssetSchema.index({ clientId: 1, folder: 1 });

const approvalSchema = new Schema(
  {
    _id: { type: String, required: true },
    postId: { type: String, ref: 'ContentPost', required: true },
    clientId: { type: String, ref: 'Client', required: true },
    actorName: { type: String, required: true },
    actorRole: { type: String, required: true },
    decision: { type: String, enum: POST_STATUS_ENUM, required: true },
    comment: { type: String, default: '' },
  },
  { collection: 'approvals', timestamps: true }
);
approvalSchema.index({ postId: 1, createdAt: -1 });

const taskSchema = new Schema(
  {
    _id: { type: String, required: true },
    title: { type: String, required: true },
    clientId: { type: String, ref: 'Client', required: true },
    projectId: { type: String, default: '' },
    assignedMemberId: { type: String, ref: 'User', required: true },
    priority: { type: String, enum: ['Low', 'Medium', 'High', 'Urgent'], default: 'Medium' },
    dueDate: { type: String, required: true },
    description: { type: String, default: '' },
    status: {
      type: String,
      enum: ['To Do', 'In Progress', 'Under Review', 'Completed'],
      default: 'To Do',
    },
    attachments: { type: Schema.Types.Mixed, default: [] },
    comments: { type: Schema.Types.Mixed, default: [] },
    history: { type: Schema.Types.Mixed, default: [] },
    createdAtDate: { type: String, default: '' },
  },
  { collection: 'tasks', timestamps: true }
);
taskSchema.index({ clientId: 1, assignedMemberId: 1 });

const savedAiSchema = new Schema(
  {
    _id: { type: String, required: true },
    clientId: { type: String, ref: 'Client', required: true },
    workflow: { type: String, required: true },
    platform: { type: String, required: true },
    language: { type: String, required: true },
    tone: { type: String, required: true },
    title: { type: String, required: true },
    content: { type: String, required: true },
    createdAtLabel: { type: String, default: '' },
  },
  { collection: 'saved_ai', timestamps: true }
);
savedAiSchema.index({ clientId: 1 });

const threadSchema = new Schema(
  {
    _id: { type: String, required: true },
    clientId: { type: String, ref: 'Client', required: true },
    title: { type: String, required: true },
    channelType: { type: String, enum: ['Client Thread', 'Internal Team'], default: 'Client Thread' },
    projectId: { type: String, default: '' },
    participantIds: [{ type: String, ref: 'User' }],
    messages: { type: Schema.Types.Mixed, default: [] },
    updatedAtLabel: { type: String, default: '' },
  },
  { collection: 'threads', timestamps: true }
);
threadSchema.index({ clientId: 1 });

const invoiceSchema = new Schema(
  {
    _id: { type: String, required: true },
    invoiceNumber: { type: String, required: true, unique: true },
    clientId: { type: String, ref: 'Client', required: true },
    retainerLabel: { type: String, required: true },
    issueDate: { type: String, required: true },
    dueDate: { type: String, required: true },
    status: { type: String, required: true },
    items: { type: Schema.Types.Mixed, default: [] },
    taxPct: { type: Number, default: 18 },
    totalAmount: { type: Number, required: true },
    notes: { type: String, default: '' },
  },
  { collection: 'invoices', timestamps: true }
);
invoiceSchema.index({ clientId: 1, dueDate: -1 });

const paymentSchema = new Schema(
  {
    _id: { type: String, required: true },
    invoiceId: { type: String, ref: 'Invoice', required: true },
    clientId: { type: String, ref: 'Client', required: true },
    amount: { type: Number, required: true },
    method: { type: String, required: true },
    paidAt: { type: String, required: true },
    reference: { type: String, required: true },
  },
  { collection: 'payments', timestamps: true }
);

const expenseSchema = new Schema(
  {
    _id: { type: String, required: true },
    clientId: { type: String, default: '' },
    category: { type: String, required: true },
    description: { type: String, required: true },
    amount: { type: Number, required: true },
    date: { type: String, required: true },
    billable: { type: Boolean, default: true },
  },
  { collection: 'expenses', timestamps: true }
);

const notificationSchema = new Schema(
  {
    _id: { type: String, required: true },
    clientId: { type: String, default: '' },
    title: { type: String, required: true },
    body: { type: String, required: true },
    category: { type: String, required: true },
    targetNav: { type: String, required: true },
    read: { type: Boolean, default: false },
    createdAtLabel: { type: String, default: '' },
  },
  { collection: 'notifications', timestamps: true }
);
notificationSchema.index({ clientId: 1, read: 1 });

const activityLogSchema = new Schema(
  {
    _id: { type: String, required: true },
    clientId: { type: String, default: '' },
    actorName: { type: String, required: true },
    actorRole: { type: String, required: true },
    action: { type: String, required: true },
    target: { type: String, required: true },
    createdAtLabel: { type: String, default: '' },
  },
  { collection: 'activity_logs', timestamps: true }
);

const accountAuditLogSchema = new Schema(
  {
    _id: { type: String, required: true },
    scope: { type: String, required: true },
    actorEmail: { type: String, required: true },
    actorRole: { type: String, required: true },
    action: { type: String, required: true },
    targetEmail: { type: String, required: true },
    targetRole: { type: String, default: '' },
    detail: { type: String, required: true },
    timestamp: { type: String, required: true },
  },
  { collection: 'account_audit_logs', timestamps: true }
);

const passwordResetTokenSchema = new Schema(
  {
    _id: { type: String, required: true },
    email: { type: String, required: true, lowercase: true },
    portalScope: { type: String, required: true },
    tokenHash: { type: String, required: true },
    expiresAt: { type: String, required: true },
    used: { type: Boolean, default: false },
  },
  { collection: 'password_reset_tokens', timestamps: true }
);

const supportTicketSchema = new Schema(
  {
    _id: { type: String, required: true },
    agencyId: { type: String, required: true },
    agencyName: { type: String, required: true },
    subject: { type: String, required: true },
    requesterEmail: { type: String, required: true },
    priority: { type: String, default: 'Medium' },
    status: { type: String, default: 'Open' },
    lastReply: { type: String, default: '' },
  },
  { collection: 'support_tickets', timestamps: true }
);

function getOrCreateModel<T>(name: string, schema: Schema<T>): Model<T> {
  return (mongoose.models[name] as Model<T>) || mongoose.model<T>(name, schema);
}

export const ZenvioMongoModels = {
  User: getOrCreateModel('User', userSchema),
  PlatformAdmin: getOrCreateModel('PlatformAdmin', platformAdminSchema),
  PlatformAgency: getOrCreateModel('PlatformAgency', platformAgencySchema),
  Client: getOrCreateModel('Client', clientSchema),
  TeamAssignment: getOrCreateModel('TeamAssignment', teamAssignmentSchema),
  SocialAccount: getOrCreateModel('SocialAccount', socialAccountSchema),
  Project: getOrCreateModel('Project', projectSchema),
  Campaign: getOrCreateModel('Campaign', campaignSchema),
  ContentPost: getOrCreateModel('ContentPost', contentPostSchema),
  ContentCalendarJob: getOrCreateModel('ContentCalendarJob', contentCalendarJobSchema),
  MediaAsset: getOrCreateModel('MediaAsset', mediaAssetSchema),
  Approval: getOrCreateModel('Approval', approvalSchema),
  Task: getOrCreateModel('Task', taskSchema),
  SavedAI: getOrCreateModel('SavedAI', savedAiSchema),
  Thread: getOrCreateModel('Thread', threadSchema),
  Invoice: getOrCreateModel('Invoice', invoiceSchema),
  Payment: getOrCreateModel('Payment', paymentSchema),
  Expense: getOrCreateModel('Expense', expenseSchema),
  Notification: getOrCreateModel('Notification', notificationSchema),
  ActivityLog: getOrCreateModel('ActivityLog', activityLogSchema),
  AccountAuditLog: getOrCreateModel('AccountAuditLog', accountAuditLogSchema),
  PasswordResetToken: getOrCreateModel('PasswordResetToken', passwordResetTokenSchema),
  SupportTicket: getOrCreateModel('SupportTicket', supportTicketSchema),
};
