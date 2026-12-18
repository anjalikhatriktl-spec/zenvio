-- SocialFlow AI - PostgreSQL / Supabase Production Schema Reference
-- Note: Local runtime uses built-in SQLite (data/socialflow.db) with matching schema & relationships.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  avatar_url TEXT,
  job_title TEXT DEFAULT 'Marketing Lead',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  industry TEXT DEFAULT 'SaaS & Technology',
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  monthly_goal INTEGER DEFAULT 30,
  timezone TEXT DEFAULT 'UTC',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS team_members (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('Admin', 'Manager', 'Content Creator', 'Viewer')),
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Invited')),
  permissions_json TEXT DEFAULT '{}',
  assigned_tasks INTEGER DEFAULT 0,
  invited_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS social_accounts (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('Instagram', 'Facebook', 'LinkedIn', 'X', 'Pinterest', 'YouTube')),
  account_name TEXT NOT NULL,
  handle TEXT NOT NULL,
  avatar_url TEXT,
  followers_count INTEGER DEFAULT 0,
  connection_mode TEXT NOT NULL DEFAULT 'planning_profile' CHECK (connection_mode IN ('planning_profile', 'oauth_connected')),
  oauth_provider TEXT,
  oauth_scopes TEXT,
  external_account_id TEXT,
  status TEXT NOT NULL DEFAULT 'Planning Only',
  connected_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assignee_id TEXT,
  title TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  description TEXT DEFAULT '',
  platform TEXT NOT NULL CHECK (platform IN ('Instagram', 'Facebook', 'LinkedIn', 'X', 'Pinterest', 'YouTube')),
  social_account_id TEXT REFERENCES social_accounts(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Idea', 'Draft', 'In Review', 'Approved', 'Scheduled', 'Published')),
  category TEXT DEFAULT 'Product Update',
  hashtags_json TEXT DEFAULT '[]',
  first_comment TEXT DEFAULT '',
  media_urls_json TEXT DEFAULT '[]',
  media_type TEXT DEFAULT 'none',
  publish_mode TEXT DEFAULT 'internal_plan',
  review_notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS scheduled_posts (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  social_account_id TEXT REFERENCES social_accounts(id) ON DELETE SET NULL,
  scheduled_date TEXT NOT NULL,
  scheduled_time TEXT NOT NULL DEFAULT '10:00',
  scheduled_at TEXT NOT NULL,
  timezone TEXT DEFAULT 'UTC',
  sync_status TEXT DEFAULT 'internal_schedule',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hashtags (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  tag TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  group_name TEXT DEFAULT 'Default Group',
  usage_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  media_kind TEXT NOT NULL CHECK (media_kind IN ('image', 'video')),
  size_bytes INTEGER NOT NULL,
  url TEXT NOT NULL,
  folder TEXT DEFAULT 'General',
  tags_json TEXT DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS analytics (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  metric_date TEXT NOT NULL,
  reach INTEGER DEFAULT 0,
  impressions INTEGER DEFAULT 0,
  likes INTEGER DEFAULT 0,
  comments INTEGER DEFAULT 0,
  shares INTEGER DEFAULT 0,
  followers_gained INTEGER DEFAULT 0,
  is_sample_data BOOLEAN DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  kind TEXT DEFAULT 'info',
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Extended Enterprise SocialFlow AI Tables (Modules 1-22)
CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  objective TEXT NOT NULL DEFAULT 'Brand Awareness',
  description TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active',
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  budget NUMERIC DEFAULT 0,
  reach_metric INTEGER DEFAULT 0,
  engagement_metric INTEGER DEFAULT 0,
  clicks_metric INTEGER DEFAULT 0,
  leads_metric INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS post_media (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  media_asset_id TEXT,
  url TEXT NOT NULL,
  media_kind TEXT DEFAULT 'image',
  sort_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS post_platforms (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  social_account_id TEXT,
  custom_caption TEXT DEFAULT '',
  publish_status TEXT DEFAULT 'internal_plan'
);

CREATE TABLE IF NOT EXISTS publishing_logs (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  account_handle TEXT DEFAULT '',
  status TEXT NOT NULL,
  message TEXT DEFAULT '',
  attempted_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS content_categories (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT DEFAULT '#B08D57',
  description TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS inbox_conversations (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'Comment',
  sender_name TEXT NOT NULL,
  sender_handle TEXT NOT NULL,
  post_title TEXT DEFAULT '',
  preview_text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Unread',
  priority TEXT NOT NULL DEFAULT 'Normal',
  assigned_to TEXT DEFAULT '',
  labels_json TEXT DEFAULT '[]',
  internal_notes TEXT DEFAULT '',
  is_liked BOOLEAN DEFAULT FALSE,
  last_message_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inbox_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES inbox_conversations(id) ON DELETE CASCADE,
  sender_type TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS listening_monitors (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  keyword TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'Brand',
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS listening_mentions (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  monitor_id TEXT,
  platform TEXT NOT NULL,
  author_handle TEXT NOT NULL,
  content TEXT NOT NULL,
  sentiment TEXT NOT NULL DEFAULT 'Neutral',
  is_alert BOOLEAN DEFAULT FALSE,
  mentioned_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS approval_workflows (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  stages_json TEXT NOT NULL,
  require_manager_approval BOOLEAN DEFAULT TRUE,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS post_approvals (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  comment TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS team_tasks (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  post_id TEXT DEFAULT '',
  assignee_id TEXT DEFAULT '',
  assignee_name TEXT DEFAULT '',
  title TEXT NOT NULL,
  due_date TEXT DEFAULT '',
  priority TEXT DEFAULT 'Medium',
  status TEXT NOT NULL DEFAULT 'Open',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS automations (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  trigger_event TEXT NOT NULL,
  condition_expr TEXT DEFAULT 'Always',
  action_type TEXT NOT NULL,
  is_enabled BOOLEAN DEFAULT TRUE,
  run_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS brand_settings (
  workspace_id TEXT PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  brand_voice TEXT DEFAULT '',
  target_audience TEXT DEFAULT '',
  pillars_json TEXT DEFAULT '[]',
  competitors_json TEXT DEFAULT '[]',
  white_label_name TEXT DEFAULT 'SocialFlow AI',
  report_footer TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_title TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
