export type Platform =
  | 'Instagram'
  | 'Facebook'
  | 'LinkedIn'
  | 'YouTube'
  | 'TikTok'
  | 'Pinterest'
  | 'X'
  | 'Threads';

export type PostStatus =
  | 'Idea'
  | 'Draft'
  | 'In Review'
  | 'Revision Required'
  | 'Approved'
  | 'Scheduled'
  | 'Published'
  | 'Rejected';

export type ContentFormat =
  | 'Single Image'
  | 'Carousel'
  | 'Video'
  | 'Reel'
  | 'Story'
  | 'Short Video'
  | 'Text Post'
  | 'Link Post'
  | 'Poll'
  | 'YouTube Video';

export type TeamRole =
  | 'Super Admin'
  | 'Workspace Owner'
  | 'Admin'
  | 'Manager'
  | 'Content Creator'
  | 'Designer'
  | 'Reviewer'
  | 'Client'
  | 'Viewer';

export type NavSection =
  | 'dashboard'
  | 'calendar'
  | 'create-post'
  | 'scheduling'
  | 'ig-grid'
  | 'campaigns'
  | 'ai-generator'
  | 'strategy'
  | 'media'
  | 'hashtags'
  | 'inbox'
  | 'listening'
  | 'analytics'
  | 'reports'
  | 'social-accounts'
  | 'automations'
  | 'team'
  | 'approvals'
  | 'settings'
  | 'profile-settings'
  | 'integrations-settings'
  | 'support';

export interface User {
  id: string;
  email: string;
  full_name: string;
  avatar_url?: string;
  job_title?: string;
  theme_preference?: 'light' | 'dark';
  two_factor_enabled?: number;
  email_verified?: number;
  created_at?: string;
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  industry: string;
  plan_tier?: string;
}

export interface Workspace extends WorkspaceSummary {
  monthly_goal: number;
  weekly_goal?: number;
  timezone: string;
  default_tone: string;
  brand_color?: string;
}

export interface AuthState {
  user: User;
  workspace: Workspace;
  workspaces: WorkspaceSummary[];
  role: TeamRole;
  permissions: Record<string, boolean>;
}

export interface Post {
  id: string;
  workspaceId: string;
  authorId: string;
  assigneeId: string;
  title: string;
  caption: string;
  description: string;
  platform: Platform;
  socialAccountId: string | null;
  accountName: string | null;
  accountHandle: string | null;
  accountConnectionMode: string;
  status: PostStatus;
  category: string;
  hashtags: string[];
  firstComment: string;
  mediaUrls: string[];
  mediaType: 'none' | 'image' | 'video' | 'mixed';
  publishMode: string;
  reviewNotes: string;
  contentFormat: ContentFormat | string;
  campaignId: string;
  campaignName?: string;
  linkUrl: string;
  location: string;
  thumbnailUrl: string;
  timezone: string;
  targetAccounts: string[];
  platformCaptions: Record<string, string>;
  isTemplate: boolean;
  gridPosition: number;
  recurrenceRule: string;
  queueCategory: string;
  scheduledDate: string;
  scheduledTime: string;
  scheduledAt: string;
  syncStatus: string;
  createdAt: string;
  updatedAt: string;
}

export interface SocialAccount {
  id: string;
  workspace_id: string;
  platform: Platform;
  account_name: string;
  handle: string;
  avatar_url: string;
  bio: string;
  followers_count: number;
  connection_mode: 'planning_profile' | 'oauth_connected';
  status: string;
  permissions_note?: string;
  connected_at: string;
}

export interface OAuthReadiness {
  platform: Platform;
  configured: boolean;
  requiredEnvVars: string[];
  scopes: string[];
  docsNote: string;
  unsupportedNote?: string;
}

export interface HashtagGroup {
  id: string;
  name: string;
  category: string;
  description: string;
  created_at: string;
}

export interface Hashtag {
  id: string;
  group_id: string | null;
  tag: string;
  category: string;
  usage_count: number;
}

export interface MediaAsset {
  id: string;
  file_name: string;
  original_name: string;
  mime_type: string;
  media_kind: 'image' | 'video' | 'gif';
  size_bytes: number;
  url: string;
  folder: string;
  description?: string;
  is_favorite?: boolean;
  usage_count?: number;
  tags: string[];
  created_at: string;
}

export interface TeamMember {
  id: string;
  user_id: string | null;
  email: string;
  full_name: string;
  role: TeamRole;
  status: 'Active' | 'Invited';
  permissions: Record<string, boolean>;
  assigned_tasks: number;
  invited_at: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  kind: 'info' | 'success' | 'warning';
  is_read: number;
  created_at: string;
}

export interface Campaign {
  id: string;
  name: string;
  objective: string;
  description: string;
  status: 'Planned' | 'Active' | 'Paused' | 'Completed';
  start_date: string;
  end_date: string;
  budget: number;
  post_count: number;
  reach_metric: number;
  engagement_metric: number;
  clicks_metric: number;
  leads_metric: number;
  is_sample_metrics: number;
}

export interface AIResult {
  provider: 'gemini' | 'template-fallback';
  model: string;
  notice?: string;
  headline: string;
  content: string;
  variations: string[];
  suggestedHashtags: string[];
  ctaSuggestions: string[];
  qualityReport?: {
    overallScore: number;
    hookStrength: string;
    readability: string;
    ctaQuality: string;
    brandToneFit: string;
    platformSuitability: string;
    issues: string[];
    improvedVersion: string;
  };
  strategyPlan?: Array<{
    dayOffset: number;
    title: string;
    platform: Platform;
    category: string;
    format: string;
    caption: string;
    hashtags: string[];
  }>;
}
