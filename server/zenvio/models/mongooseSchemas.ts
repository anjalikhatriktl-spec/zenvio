/**
 * ZENVIO MongoDB / Mongoose Reference Schema Blueprints
 * Prepared for plug-and-play cutover once MONGODB_URI is configured and mongoose is installed.
 * Runtime currently executes identically structured tables via SQLite (server/zenvio/db/zenvioSchema.ts).
 */

export interface MongoCollectionSchemaDefinition {
  collection: string;
  fields: Record<string, { type: string; required?: boolean; unique?: boolean; ref?: string; enum?: string[]; default?: unknown }>;
  indexes: Array<Record<string, 1 | -1>>;
}

export const ZENVIO_MONGOOSE_BLUEPRINTS: Record<string, MongoCollectionSchemaDefinition> = {
  User: {
    collection: 'users',
    fields: {
      fullName: { type: 'String', required: true },
      email: { type: 'String', required: true, unique: true },
      passwordHash: { type: 'String', required: true },
      role: { type: 'String', required: true },
      accountStatus: { type: 'String', enum: ['Active', 'Pending Activation', 'Suspended', 'Deactivated'], default: 'Pending Activation' },
      isPermanentOwner: { type: 'Boolean', default: false },
      mustChangePassword: { type: 'Boolean', default: false },
      tempPasswordExpiresAt: { type: 'Date' },
      permissions: { type: 'Mixed' },
      assignedClientIds: { type: '[ObjectId]', ref: 'Client' },
      lastLoginAt: { type: 'Date' },
    },
    indexes: [{ email: 1 }, { role: 1, accountStatus: 1 }],
  },
  Client: {
    collection: 'clients',
    fields: {
      businessName: { type: 'String', required: true },
      industry: { type: 'String', required: true },
      status: { type: 'String', enum: ['Active', 'Archived'], default: 'Active' },
      crmStage: { type: 'String', enum: ['Onboarding', 'Active Retainer', 'Expansion', 'Paused', 'Archived'] },
      monthlyRetainer: { type: 'Number', default: 0 },
      contactPerson: { type: 'String' },
      email: { type: 'String' },
      brandVoice: { type: 'String' },
      brandColours: { type: '[String]' },
      socialPlatforms: { type: '[String]' },
    },
    indexes: [{ businessName: 1 }, { status: 1, crmStage: 1 }],
  },
  TeamAssignment: {
    collection: 'team_assignments',
    fields: {
      userId: { type: 'ObjectId', ref: 'User', required: true },
      clientId: { type: 'ObjectId', ref: 'Client', required: true },
      projectId: { type: 'ObjectId', ref: 'Project' },
      roleScope: { type: 'String' },
    },
    indexes: [{ userId: 1, clientId: 1 }],
  },
  SocialAccount: {
    collection: 'social_accounts',
    fields: {
      clientId: { type: 'ObjectId', ref: 'Client', required: true },
      platform: { type: 'String', required: true },
      accountName: { type: 'String', required: true },
      handle: { type: 'String', required: true },
      connectionMode: { type: 'String', enum: ['planning_profile', 'oauth_connected'], default: 'planning_profile' },
      encryptedAccessToken: { type: 'String' },
      tokenExpiresAt: { type: 'Date' },
    },
    indexes: [{ clientId: 1, platform: 1 }],
  },
  ContentPost: {
    collection: 'content_posts',
    fields: {
      clientId: { type: 'ObjectId', ref: 'Client', required: true },
      campaignId: { type: 'ObjectId', ref: 'Campaign' },
      title: { type: 'String', required: true },
      caption: { type: 'String', required: true },
      platform: { type: 'String', required: true },
      contentType: { type: 'String', required: true },
      status: {
        type: 'String',
        enum: ['Draft', 'Internal Review', 'Pending Approval', 'Changes Requested', 'Approved', 'Ready to Publish', 'Scheduled', 'Published', 'Rejected'],
        default: 'Draft',
      },
      scheduledDate: { type: 'String' },
      scheduledTime: { type: 'String' },
      timezone: { type: 'String', default: 'Asia/Kolkata' },
      assignedMemberId: { type: 'ObjectId', ref: 'User' },
      mediaUrl: { type: 'String' },
    },
    indexes: [{ clientId: 1, scheduledDate: 1 }, { status: 1 }],
  },
  ContentCalendar: {
    collection: 'content_calendar_jobs',
    fields: {
      postId: { type: 'ObjectId', ref: 'ContentPost', required: true },
      clientId: { type: 'ObjectId', ref: 'Client', required: true },
      runAt: { type: 'Date', required: true },
      jobStatus: { type: 'String', enum: ['queued', 'processing', 'blocked_oauth', 'published', 'failed', 'cancelled'], default: 'queued' },
      attempts: { type: 'Number', default: 0 },
      lastError: { type: 'String' },
    },
    indexes: [{ jobStatus: 1, runAt: 1 }, { postId: 1 }],
  },
  MediaAsset: {
    collection: 'media_assets',
    fields: {
      clientId: { type: 'ObjectId', ref: 'Client', required: true },
      uploadedById: { type: 'ObjectId', ref: 'User', required: true },
      name: { type: 'String', required: true },
      kind: { type: 'String', enum: ['image', 'video', 'pdf'], required: true },
      mimeType: { type: 'String', required: true },
      sizeBytes: { type: 'Number', required: true },
      folder: { type: 'String', default: 'Campaigns' },
      storagePath: { type: 'String', required: true },
    },
    indexes: [{ clientId: 1, folder: 1 }],
  },
  Approval: {
    collection: 'approvals',
    fields: {
      postId: { type: 'ObjectId', ref: 'ContentPost', required: true },
      clientId: { type: 'ObjectId', ref: 'Client', required: true },
      actorId: { type: 'ObjectId', ref: 'User', required: true },
      decision: { type: 'String', required: true },
      comment: { type: 'String' },
      createdAt: { type: 'Date', default: 'Date.now' },
    },
    indexes: [{ postId: 1, createdAt: -1 }],
  },
  Comment: {
    collection: 'comments',
    fields: {
      clientId: { type: 'ObjectId', ref: 'Client', required: true },
      threadId: { type: 'String' },
      taskId: { type: 'String' },
      authorId: { type: 'ObjectId', ref: 'User', required: true },
      visibility: { type: 'String', enum: ['Client Visible', 'Internal Only'], default: 'Client Visible' },
      body: { type: 'String', required: true },
    },
    indexes: [{ clientId: 1, threadId: 1 }],
  },
  Task: {
    collection: 'tasks',
    fields: {
      clientId: { type: 'ObjectId', ref: 'Client', required: true },
      projectId: { type: 'ObjectId', ref: 'Project' },
      assignedMemberId: { type: 'ObjectId', ref: 'User' },
      title: { type: 'String', required: true },
      priority: { type: 'String', enum: ['Low', 'Medium', 'High', 'Urgent'] },
      status: { type: 'String', enum: ['To Do', 'In Progress', 'Under Review', 'Completed'] },
      dueDate: { type: 'String' },
    },
    indexes: [{ clientId: 1, assignedMemberId: 1, status: 1 }],
  },
  Notification: {
    collection: 'notifications',
    fields: {
      clientId: { type: 'ObjectId', ref: 'Client' },
      userId: { type: 'ObjectId', ref: 'User' },
      title: { type: 'String', required: true },
      body: { type: 'String', required: true },
      category: { type: 'String' },
      read: { type: 'Boolean', default: false },
    },
    indexes: [{ userId: 1, read: 1 }],
  },
  Analytics: {
    collection: 'analytics_snapshots',
    fields: {
      clientId: { type: 'ObjectId', ref: 'Client', required: true },
      platform: { type: 'String', required: true },
      isConnectedSource: { type: 'Boolean', default: false },
      metrics: { type: 'Mixed' },
      recordedAt: { type: 'Date' },
    },
    indexes: [{ clientId: 1, recordedAt: -1 }],
  },
  Report: {
    collection: 'reports',
    fields: {
      clientId: { type: 'ObjectId', ref: 'Client', required: true },
      periodLabel: { type: 'String', required: true },
      format: { type: 'String', enum: ['csv', 'pdf'] },
      generatedById: { type: 'ObjectId', ref: 'User' },
    },
    indexes: [{ clientId: 1 }],
  },
  Invoice: {
    collection: 'invoices',
    fields: {
      clientId: { type: 'ObjectId', ref: 'Client', required: true },
      invoiceNumber: { type: 'String', required: true, unique: true },
      totalAmount: { type: 'Number', required: true },
      dueDate: { type: 'String', required: true },
      status: { type: 'String', enum: ['Draft', 'Pending', 'Paid', 'Overdue'] },
      items: { type: '[Mixed]' },
    },
    indexes: [{ clientId: 1, status: 1 }],
  },
  ActivityLog: {
    collection: 'activity_logs',
    fields: {
      clientId: { type: 'ObjectId', ref: 'Client' },
      actorEmail: { type: 'String', required: true },
      action: { type: 'String', required: true },
      target: { type: 'String' },
      timestamp: { type: 'Date', default: 'Date.now' },
    },
    indexes: [{ clientId: 1, timestamp: -1 }],
  },
};
