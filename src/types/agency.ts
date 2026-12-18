export type AgencyRole =
  | 'Platform Super Admin'
  | 'Platform Support Admin'
  | 'Super Admin'
  | 'Agency Owner'
  | 'Agency Admin'
  | 'Admin'
  | 'Account Manager'
  | 'Social Media Manager'
  | 'Content Creator'
  | 'Graphic Designer'
  | 'Video Editor'
  | 'Finance Manager'
  | 'Social Media Executive'
  | 'Client'
  | 'Client Viewer';

export type UserExperienceMode = 'super-admin' | 'owner-admin' | 'employee' | 'client';
export type PortalLoginKind = 'super-admin' | 'agency' | 'employee' | 'client';

export type AgencyPermissionKey =
  | 'viewClients'
  | 'addClients'
  | 'editClients'
  | 'deleteClients'
  | 'createPosts'
  | 'editPosts'
  | 'approvePosts'
  | 'schedulePosts'
  | 'manageCampaigns'
  | 'viewAnalytics'
  | 'manageMedia'
  | 'generateAIContent'
  | 'manageTeamMembers'
  | 'manageProjects'
  | 'manageFinance'
  | 'manageAutomations'
  | 'useCommunicationHub';

export type AgencyPermissions = Record<AgencyPermissionKey, boolean>;

export type InvitationStatus = 'Pending' | 'Accepted' | 'Expired' | 'Revoked';
export type UserAccountStatus = 'Active' | 'Pending Activation' | 'Suspended' | 'Deactivated';

export type SocialChannel =
  | 'Instagram'
  | 'Facebook'
  | 'LinkedIn'
  | 'YouTube'
  | 'Twitter/X'
  | 'Threads'
  | 'Pinterest'
  | 'TikTok';

export type AgencyPostStatus =
  | 'Draft'
  | 'Internal Review'
  | 'Pending Approval'
  | 'Changes Requested'
  | 'Approved'
  | 'Ready to Publish'
  | 'Scheduled'
  | 'Published'
  | 'Rejected';

export type AgencyContentType =
  | 'Reels'
  | 'Stories'
  | 'Carousels'
  | 'Single Images'
  | 'Videos'
  | 'Promotional Posts'
  | 'Educational Posts';

export type TaskStatus = 'To Do' | 'In Progress' | 'Under Review' | 'Completed';
export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export interface ClientSocialAccount {
  id: string;
  clientId: string;
  platform: SocialChannel;
  accountName: string;
  handle: string;
  status: 'Planning Profile' | 'Connected (Simulated)' | 'Connected' | 'Token Expired (Reconnect)';
  followersCount: number;
  profileUrl?: string;
  connectionMode?: 'planning_profile' | 'oauth_connected';
  tokenExpiresAt?: string;
  tokenExpired?: boolean;
  lastError?: string;
}

export type ClientCrmStage = 'Onboarding' | 'Active Retainer' | 'Expansion' | 'Paused' | 'Archived';

export interface ClientAccount {
  id: string;
  status: 'Active' | 'Archived';
  crmStage?: ClientCrmStage;
  monthlyRetainer?: number;
  monthlyPostGoal: number;
  socialAccounts?: ClientSocialAccount[];
  // Business Information
  businessName: string;
  businessLogo: string;
  industry: string;
  businessWebsite: string;
  contactPerson: string;
  email: string;
  phoneNumber: string;
  businessAddress: string;
  // Marketing Information
  targetAudience: string;
  targetLocation: string;
  businessDescription: string;
  brandVoice: string;
  primaryMarketingGoal: string;
  competitors: string;
  mainServices: string;
  products: string;
  primaryKeywords: string;
  socialPlatforms: SocialChannel[];
  // Brand Guidelines
  brandColours: string[];
  preferredFonts: string;
  contentTone: string;
  wordsToAvoid: string;
  brandInstructions: string;
  // Assignments & Subscription
  assignedMemberIds: string[];
  subscriptionPlan: 'Free' | 'Starter' | 'Professional' | 'Agency' | 'Enterprise';
  createdAt: string;
}

export interface TeamMemberProfile {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string;
  role: AgencyRole;
  jobTitle: string;
  isPermanentOwner: boolean;
  invitationStatus: InvitationStatus;
  accountStatus?: UserAccountStatus;
  assignedClientIds: string[];
  assignedProjectIds?: string[];
  permissions: AgencyPermissions;
  joinedAt: string;
  lastLoginAt?: string;
  mustChangePassword?: boolean;
  tempPasswordExpiresAt?: string;
  /** Salted mock hash only (frontend prototype). Never stores or exposes plain-text passwords. */
  passwordHash?: string;
  inviteSentAt?: string;
  createdByEmail?: string;
}

export interface PostRevisionComment {
  id: string;
  authorName: string;
  authorRole: string;
  decision?: 'Approved' | 'Changes Requested' | 'Rejected' | 'Comment';
  comment: string;
  createdAt: string;
}

export interface AgencyPost {
  id: string;
  clientId: string;
  title: string;
  caption: string;
  hashtags: string[];
  platform: SocialChannel;
  contentType: AgencyContentType;
  category: 'Promotional' | 'Educational' | 'Behind the Scenes' | 'Festival' | 'Testimonial';
  status: AgencyPostStatus;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm
  assignedMemberId: string;
  mediaUrl: string;
  notes: string;
  campaignId: string;
  comments: PostRevisionComment[];
  updatedAt: string;
}

export interface TaskComment {
  id: string;
  authorName: string;
  authorRole: string;
  body: string;
  createdAt: string;
}

export interface TaskHistoryEntry {
  id: string;
  summary: string;
  timestamp: string;
}

export interface AgencyTask {
  id: string;
  title: string;
  clientId: string;
  projectId?: string;
  milestoneId?: string;
  assignedMemberId: string;
  priority: TaskPriority;
  dueDate: string;
  description: string;
  status: TaskStatus;
  attachments: Array<{ id: string; name: string; sizeLabel: string }>;
  comments?: TaskComment[];
  history?: TaskHistoryEntry[];
  createdAt: string;
}

export type ProjectStatus = 'Planning' | 'Active' | 'On Hold' | 'Completed';

export interface ProjectMilestone {
  id: string;
  title: string;
  dueDate: string;
  completed: boolean;
}

export interface AgencyProject {
  id: string;
  clientId: string;
  name: string;
  description: string;
  leadMemberId: string;
  assignedMemberIds: string[];
  status: ProjectStatus;
  startDate: string;
  dueDate: string;
  milestones: ProjectMilestone[];
  createdAt: string;
}

export interface HubMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  visibility: 'Client Visible' | 'Internal Only';
  body: string;
  createdAt: string;
}

export interface ConversationThread {
  id: string;
  clientId: string;
  title: string;
  channelType: 'Client Thread' | 'Internal Team';
  projectId?: string;
  participantIds: string[];
  updatedAt: string;
  messages: HubMessage[];
}

export interface InvoiceLineItem {
  id: string;
  description: string;
  qty: number;
  unitPrice: number;
}

export type InvoiceStatus = 'Draft' | 'Pending' | 'Paid' | 'Overdue';

export interface FinanceInvoice {
  id: string;
  invoiceNumber: string;
  clientId: string;
  retainerLabel: string;
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
  items: InvoiceLineItem[];
  taxPct: number;
  totalAmount: number;
  notes: string;
}

export interface PaymentRecord {
  id: string;
  invoiceId: string;
  clientId: string;
  amount: number;
  method: 'Bank Transfer' | 'UPI' | 'Card' | 'Cheque';
  paidAt: string;
  reference: string;
}

export interface FinanceExpense {
  id: string;
  clientId?: string;
  category: 'Software' | 'Ad Spend' | 'Contractor' | 'Production' | 'Operations';
  description: string;
  amount: number;
  date: string;
  billable: boolean;
}

export interface WorkflowRule {
  id: string;
  name: string;
  clientId: string; // 'all' or specific clientId
  trigger: string;
  condition: string;
  action: string;
  isEnabled: boolean;
  runCount: number;
  lastRunAt?: string;
}

export interface WorkflowLog {
  id: string;
  ruleId: string;
  ruleName: string;
  summary: string;
  status: 'Simulated' | 'Triggered';
  executedAt: string;
}

export interface AgencyNotification {
  id: string;
  title: string;
  body: string;
  category: 'Approval' | 'Task' | 'Message' | 'Finance' | 'Automation';
  targetNav: AgencyNavId;
  clientId?: string;
  read: boolean;
  createdAt: string;
}

export interface AgencyCampaign {
  id: string;
  clientId: string;
  name: string;
  objective: string;
  status: 'Active' | 'Planned' | 'Completed';
  startDate: string;
  endDate: string;
  platforms: SocialChannel[];
  budgetLabel: string;
}

export interface AgencyMediaAsset {
  id: string;
  clientId: string;
  name: string;
  kind: 'image' | 'video' | 'pdf';
  folder: string;
  url: string;
  downloadUrl?: string;
  mimeType?: string;
  sizeLabel: string;
  uploadedBy: string;
  createdAt: string;
}

export interface SavedAIContent {
  id: string;
  clientId: string;
  workflow: string;
  platform: SocialChannel;
  language: 'English' | 'Hindi' | 'Hinglish';
  tone: string;
  title: string;
  content: string;
  createdAt: string;
}

export interface AgencyActivityItem {
  id: string;
  clientId?: string;
  actorName: string;
  actorRole: string;
  action: string;
  target: string;
  createdAt: string;
}

export interface ClientAnalyticsSample {
  clientId: string;
  isSampleData: true;
  postsPublished: number;
  totalReach: number;
  engagement: number;
  followerGrowth: number;
  monthlyCompletionPct: number;
  platformBreakdown: Array<{
    platform: SocialChannel;
    reach: number;
    engagement: number;
    posts: number;
  }>;
  weeklySeries: Array<{ label: string; reach: number; engagement: number }>;
  bestPosts: Array<{ title: string; platform: SocialChannel; reach: number; engagementRate: string }>;
}

export type AgencyNavId =
  | 'dashboard'
  | 'communication'
  | 'calendar'
  | 'posts'
  | 'clients'
  | 'approvals'
  | 'ai-studio'
  | 'media'
  | 'team'
  | 'projects'
  | 'tasks'
  | 'campaigns'
  | 'finance'
  | 'invoices'
  | 'analytics'
  | 'automations'
  | 'agency-profile'
  | 'roles-permissions'
  | 'workspace-settings'
  | 'profile-settings'
  | 'owner-console'
  | 'super-admin'
  | 'client-portal';

export interface PlatformAgencyRecord {
  id: string;
  name: string;
  ownerName: string;
  ownerEmail: string;
  plan: 'Starter' | 'Growth' | 'Enterprise';
  status: 'Active' | 'Suspended' | 'Deactivated';
  monthlyPrice: number;
  clientsCount: number;
  teamCount: number;
  registeredAt: string;
}

export interface PlatformSupportTicket {
  id: string;
  agencyId: string;
  agencyName: string;
  subject: string;
  requesterEmail: string;
  priority: 'Low' | 'Medium' | 'High';
  status: 'Open' | 'In Progress' | 'Resolved';
  createdAt: string;
  lastReply?: string;
}

export interface PlatformAdminAccount {
  id: string;
  fullName: string;
  email: string;
  role: 'Platform Super Admin' | 'Platform Support Admin';
  isPermanentPlatformOwner: boolean;
  status: UserAccountStatus;
  lastLoginAt: string;
  mustChangePassword?: boolean;
  tempPasswordExpiresAt?: string;
  /** Salted mock hash only (frontend prototype). Never stores or exposes plain-text passwords. */
  passwordHash?: string;
  inviteSentAt?: string;
}

export interface PasswordResetTokenRecord {
  id: string;
  email: string;
  portalScope: PortalLoginKind;
  tokenHash: string;
  expiresAt: string;
  used: boolean;
  createdAt: string;
}

export interface AccountAuditEntry {
  id: string;
  scope: 'platform' | 'agency';
  actorEmail: string;
  actorRole: string;
  action:
    | 'USER_CREATED'
    | 'TEMP_PASSWORD_ISSUED'
    | 'PASSWORD_RESET_REQUESTED'
    | 'PASSWORD_CHANGED'
    | 'ROLE_UPDATED'
    | 'STATUS_CHANGED'
    | 'INVITATION_RESENT';
  targetEmail: string;
  targetRole?: string;
  detail: string;
  timestamp: string;
}

export interface PlatformAuditLog {
  id: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  target: string;
  severity: 'Info' | 'Warning' | 'Critical';
  timestamp: string;
}

export interface ActiveSessionState {
  isAuthenticated: boolean;
  portalType?: PortalLoginKind;
  memberId: string;
  viewMode: 'agency' | 'client-portal';
  portalClientId: string;
  rememberMe?: boolean;
  mustChangePassword?: boolean;
  integrityToken?: string;
  authenticatedAt?: string;
}

export interface AIConfigSettings {
  mode: 'local-demo';
  defaultLanguage: 'English' | 'Hindi' | 'Hinglish';
  defaultTone: string;
  enforceClientMemory: boolean;
}

export interface AgencyWorkspaceSettings {
  agencyName: string;
  agencyTagline: string;
  defaultTimezone: string;
  aiConfig: AIConfigSettings;
}
