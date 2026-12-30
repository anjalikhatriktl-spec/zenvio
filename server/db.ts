import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

const IS_SERVERLESS = Boolean(process.env.VERCEL);
const IS_VITEST = process.env.VITEST === 'true';
const DATA_DIR = IS_SERVERLESS ? path.join(os.tmpdir(), 'zenvio-data') : path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = IS_VITEST
  ? path.join(os.tmpdir(), `zenvio-vitest-uploads-${process.pid}`)
  : IS_SERVERLESS
    ? path.join(os.tmpdir(), 'zenvio-uploads')
    : path.resolve(process.cwd(), 'uploads');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const DB_PATH = process.env.ZENVIO_DB_PATH
  ? path.resolve(process.env.ZENVIO_DB_PATH)
  : IS_VITEST
    ? path.join(os.tmpdir(), `zenvio-vitest-${process.pid}.db`)
    : path.join(DATA_DIR, 'socialflow.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 12);
}

export function verifyPassword(password: string, stored: string): boolean {
  if (!stored) return false;
  if (/^\$2[aby]\$\d{2}\$/.test(stored)) {
    try {
      return bcrypt.compareSync(password, stored);
    } catch {
      return false;
    }
  }
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHash] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHash, 'hex');
  if (derived.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derived, originalBuf);
}

export const ALL_PLATFORMS = [
  'Instagram',
  'Facebook',
  'LinkedIn',
  'YouTube',
  'TikTok',
  'Pinterest',
  'X',
  'Threads',
] as const;

export const ALL_STATUSES = [
  'Idea',
  'Draft',
  'In Review',
  'Revision Required',
  'Approved',
  'Scheduled',
  'Published',
  'Rejected',
] as const;

export const ALL_ROLES = [
  'Super Admin',
  'Workspace Owner',
  'Admin',
  'Manager',
  'Content Creator',
  'Designer',
  'Reviewer',
  'Client',
  'Viewer',
] as const;

export const DEFAULT_ROLE_PERMISSIONS: Record<string, Record<string, boolean>> = {
  'Super Admin': {
    manageWorkspace: true,
    manageTeam: true,
    manageAccounts: true,
    createPosts: true,
    editAllPosts: true,
    approvePosts: true,
    deletePosts: true,
    viewAnalytics: true,
    manageCampaigns: true,
    manageAutomations: true,
  },
  'Workspace Owner': {
    manageWorkspace: true,
    manageTeam: true,
    manageAccounts: true,
    createPosts: true,
    editAllPosts: true,
    approvePosts: true,
    deletePosts: true,
    viewAnalytics: true,
    manageCampaigns: true,
    manageAutomations: true,
  },
  Admin: {
    manageWorkspace: true,
    manageTeam: true,
    manageAccounts: true,
    createPosts: true,
    editAllPosts: true,
    approvePosts: true,
    deletePosts: true,
    viewAnalytics: true,
    manageCampaigns: true,
    manageAutomations: true,
  },
  Manager: {
    manageWorkspace: false,
    manageTeam: true,
    manageAccounts: true,
    createPosts: true,
    editAllPosts: true,
    approvePosts: true,
    deletePosts: true,
    viewAnalytics: true,
    manageCampaigns: true,
    manageAutomations: true,
  },
  'Content Creator': {
    manageWorkspace: false,
    manageTeam: false,
    manageAccounts: false,
    createPosts: true,
    editAllPosts: false,
    approvePosts: false,
    deletePosts: false,
    viewAnalytics: true,
    manageCampaigns: false,
    manageAutomations: false,
  },
  Designer: {
    manageWorkspace: false,
    manageTeam: false,
    manageAccounts: false,
    createPosts: true,
    editAllPosts: false,
    approvePosts: false,
    deletePosts: false,
    viewAnalytics: true,
    manageCampaigns: false,
    manageAutomations: false,
  },
  Reviewer: {
    manageWorkspace: false,
    manageTeam: false,
    manageAccounts: false,
    createPosts: false,
    editAllPosts: false,
    approvePosts: true,
    deletePosts: false,
    viewAnalytics: true,
    manageCampaigns: false,
    manageAutomations: false,
  },
  Client: {
    manageWorkspace: false,
    manageTeam: false,
    manageAccounts: false,
    createPosts: false,
    editAllPosts: false,
    approvePosts: true,
    deletePosts: false,
    viewAnalytics: true,
    manageCampaigns: false,
    manageAutomations: false,
  },
  Viewer: {
    manageWorkspace: false,
    manageTeam: false,
    manageAccounts: false,
    createPosts: false,
    editAllPosts: false,
    approvePosts: false,
    deletePosts: false,
    viewAnalytics: true,
    manageCampaigns: false,
    manageAutomations: false,
  },
};

function addColumnIfMissing(table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function getTableSql(table: string): string {
  const row = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?`)
    .get(table) as { sql: string } | undefined;
  return row?.sql || '';
}

function migrateLegacyConstraintsIfNeeded(): void {
  const saSql = getTableSql('social_accounts');
  if (saSql && !saSql.includes('TikTok')) {
    db.exec('PRAGMA foreign_keys = OFF');
    db.exec('BEGIN');
    try {
      db.exec(`
        CREATE TABLE social_accounts_new (
          id TEXT PRIMARY KEY,
          workspace_id TEXT NOT NULL,
          platform TEXT NOT NULL CHECK (platform IN ('Instagram', 'Facebook', 'LinkedIn', 'YouTube', 'TikTok', 'Pinterest', 'X', 'Threads')),
          account_name TEXT NOT NULL,
          handle TEXT NOT NULL,
          avatar_url TEXT DEFAULT '',
          bio TEXT DEFAULT '',
          followers_count INTEGER DEFAULT 0,
          connection_mode TEXT NOT NULL DEFAULT 'planning_profile' CHECK (connection_mode IN ('planning_profile', 'oauth_connected')),
          oauth_provider TEXT DEFAULT '',
          oauth_scopes TEXT DEFAULT '',
          external_account_id TEXT DEFAULT '',
          status TEXT NOT NULL DEFAULT 'Planning Only',
          permissions_note TEXT DEFAULT '',
          token_expires_at TEXT DEFAULT '',
          connected_at TEXT DEFAULT (datetime('now')),
          FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
        );
        INSERT INTO social_accounts_new (id, workspace_id, platform, account_name, handle, avatar_url, bio, followers_count, connection_mode, oauth_provider, oauth_scopes, external_account_id, status, connected_at)
        SELECT id, workspace_id, platform, account_name, handle, avatar_url, bio, followers_count, connection_mode, oauth_provider, oauth_scopes, external_account_id, status, connected_at FROM social_accounts;
        DROP TABLE social_accounts;
        ALTER TABLE social_accounts_new RENAME TO social_accounts;
      `);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON');
    }
  }

  const tmSql = getTableSql('team_members');
  if (tmSql && !tmSql.includes('Super Admin')) {
    db.exec('PRAGMA foreign_keys = OFF');
    db.exec('BEGIN');
    try {
      db.exec(`
        CREATE TABLE team_members_new (
          id TEXT PRIMARY KEY,
          workspace_id TEXT NOT NULL,
          user_id TEXT,
          email TEXT NOT NULL,
          full_name TEXT NOT NULL,
          role TEXT NOT NULL CHECK (role IN ('Super Admin', 'Workspace Owner', 'Admin', 'Manager', 'Content Creator', 'Designer', 'Reviewer', 'Client', 'Viewer')),
          status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Invited')),
          permissions_json TEXT DEFAULT '{}',
          assigned_tasks INTEGER DEFAULT 0,
          invited_at TEXT DEFAULT (datetime('now')),
          FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
        );
        INSERT INTO team_members_new (id, workspace_id, user_id, email, full_name, role, status, permissions_json, assigned_tasks, invited_at)
        SELECT id, workspace_id, user_id, email, full_name, role, status, permissions_json, assigned_tasks, invited_at FROM team_members;
        DROP TABLE team_members;
        ALTER TABLE team_members_new RENAME TO team_members;
      `);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON');
    }
  }

  const postsSql = getTableSql('posts');
  if (postsSql && (!postsSql.includes('TikTok') || !postsSql.includes('Revision Required'))) {
    db.exec('PRAGMA foreign_keys = OFF');
    db.exec('BEGIN');
    try {
      db.exec(`
        CREATE TABLE posts_new (
          id TEXT PRIMARY KEY,
          workspace_id TEXT NOT NULL,
          author_id TEXT NOT NULL,
          assignee_id TEXT DEFAULT '',
          title TEXT NOT NULL,
          caption TEXT NOT NULL DEFAULT '',
          description TEXT DEFAULT '',
          platform TEXT NOT NULL CHECK (platform IN ('Instagram', 'Facebook', 'LinkedIn', 'YouTube', 'TikTok', 'Pinterest', 'X', 'Threads')),
          social_account_id TEXT,
          status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Idea', 'Draft', 'In Review', 'Revision Required', 'Approved', 'Scheduled', 'Published', 'Rejected')),
          category TEXT DEFAULT 'Product Update',
          hashtags_json TEXT DEFAULT '[]',
          first_comment TEXT DEFAULT '',
          media_urls_json TEXT DEFAULT '[]',
          media_type TEXT DEFAULT 'none',
          publish_mode TEXT DEFAULT 'internal_plan',
          review_notes TEXT DEFAULT '',
          content_format TEXT DEFAULT 'Single Image',
          campaign_id TEXT DEFAULT '',
          link_url TEXT DEFAULT '',
          location TEXT DEFAULT '',
          thumbnail_url TEXT DEFAULT '',
          timezone TEXT DEFAULT 'Asia/Kolkata',
          target_accounts_json TEXT DEFAULT '[]',
          platform_captions_json TEXT DEFAULT '{}',
          is_template INTEGER DEFAULT 0,
          grid_position INTEGER DEFAULT 0,
          recurrence_rule TEXT DEFAULT '',
          queue_category TEXT DEFAULT '',
          created_at TEXT DEFAULT (datetime('now')),
          updated_at TEXT DEFAULT (datetime('now')),
          FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
          FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE,
          FOREIGN KEY (social_account_id) REFERENCES social_accounts(id) ON DELETE SET NULL
        );
        INSERT INTO posts_new (id, workspace_id, author_id, assignee_id, title, caption, description, platform, social_account_id, status, category, hashtags_json, first_comment, media_urls_json, media_type, publish_mode, review_notes, created_at, updated_at)
        SELECT id, workspace_id, author_id, assignee_id, title, caption, description, platform, social_account_id, status, category, hashtags_json, first_comment, media_urls_json, media_type, publish_mode, review_notes, created_at, updated_at FROM posts;
        DROP TABLE posts;
        ALTER TABLE posts_new RENAME TO posts;
      `);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON');
    }
  }
}

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      avatar_url TEXT DEFAULT '',
      job_title TEXT DEFAULT 'Marketing Lead',
      theme_preference TEXT DEFAULT 'light',
      two_factor_enabled INTEGER DEFAULT 0,
      email_verified INTEGER DEFAULT 0,
      email_verified_at TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      industry TEXT DEFAULT 'SaaS & Technology',
      owner_id TEXT NOT NULL,
      monthly_goal INTEGER DEFAULT 30,
      weekly_goal INTEGER DEFAULT 8,
      timezone TEXT DEFAULT 'Asia/Kolkata',
      default_tone TEXT DEFAULT 'Professional',
      brand_color TEXT DEFAULT '#B08D57',
      plan_tier TEXT DEFAULT 'Growth Agency',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS team_members (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      user_id TEXT,
      email TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('Super Admin', 'Workspace Owner', 'Admin', 'Manager', 'Content Creator', 'Designer', 'Reviewer', 'Client', 'Viewer')),
      status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Invited')),
      permissions_json TEXT DEFAULT '{}',
      assigned_tasks INTEGER DEFAULT 0,
      invited_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS social_accounts (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      platform TEXT NOT NULL CHECK (platform IN ('Instagram', 'Facebook', 'LinkedIn', 'YouTube', 'TikTok', 'Pinterest', 'X', 'Threads')),
      account_name TEXT NOT NULL,
      handle TEXT NOT NULL,
      avatar_url TEXT DEFAULT '',
      bio TEXT DEFAULT '',
      followers_count INTEGER DEFAULT 0,
      connection_mode TEXT NOT NULL DEFAULT 'planning_profile' CHECK (connection_mode IN ('planning_profile', 'oauth_connected')),
      oauth_provider TEXT DEFAULT '',
      oauth_scopes TEXT DEFAULT '',
      external_account_id TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Planning Only',
      permissions_note TEXT DEFAULT '',
      token_expires_at TEXT DEFAULT '',
      connected_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS campaigns (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      name TEXT NOT NULL,
      objective TEXT NOT NULL DEFAULT 'Brand Awareness',
      description TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Active',
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      budget REAL DEFAULT 0,
      target_accounts_json TEXT DEFAULT '[]',
      assigned_members_json TEXT DEFAULT '[]',
      reach_metric INTEGER DEFAULT 0,
      engagement_metric INTEGER DEFAULT 0,
      clicks_metric INTEGER DEFAULT 0,
      leads_metric INTEGER DEFAULT 0,
      is_sample_metrics INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      author_id TEXT NOT NULL,
      assignee_id TEXT DEFAULT '',
      title TEXT NOT NULL,
      caption TEXT NOT NULL DEFAULT '',
      description TEXT DEFAULT '',
      platform TEXT NOT NULL CHECK (platform IN ('Instagram', 'Facebook', 'LinkedIn', 'YouTube', 'TikTok', 'Pinterest', 'X', 'Threads')),
      social_account_id TEXT,
      status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Idea', 'Draft', 'In Review', 'Revision Required', 'Approved', 'Scheduled', 'Published', 'Rejected')),
      category TEXT DEFAULT 'Product Update',
      hashtags_json TEXT DEFAULT '[]',
      first_comment TEXT DEFAULT '',
      media_urls_json TEXT DEFAULT '[]',
      media_type TEXT DEFAULT 'none',
      publish_mode TEXT DEFAULT 'internal_plan',
      review_notes TEXT DEFAULT '',
      content_format TEXT DEFAULT 'Single Image',
      campaign_id TEXT DEFAULT '',
      link_url TEXT DEFAULT '',
      location TEXT DEFAULT '',
      thumbnail_url TEXT DEFAULT '',
      timezone TEXT DEFAULT 'Asia/Kolkata',
      target_accounts_json TEXT DEFAULT '[]',
      platform_captions_json TEXT DEFAULT '{}',
      is_template INTEGER DEFAULT 0,
      grid_position INTEGER DEFAULT 0,
      recurrence_rule TEXT DEFAULT '',
      queue_category TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
      FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (social_account_id) REFERENCES social_accounts(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS post_media (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      media_asset_id TEXT,
      url TEXT NOT NULL,
      media_kind TEXT DEFAULT 'image',
      sort_order INTEGER DEFAULT 0,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS post_platforms (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      platform TEXT NOT NULL,
      social_account_id TEXT,
      custom_caption TEXT DEFAULT '',
      publish_status TEXT DEFAULT 'internal_plan',
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS scheduled_posts (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      post_id TEXT NOT NULL,
      social_account_id TEXT,
      scheduled_date TEXT NOT NULL,
      scheduled_time TEXT NOT NULL DEFAULT '10:00',
      scheduled_at TEXT NOT NULL,
      timezone TEXT DEFAULT 'Asia/Kolkata',
      sync_status TEXT DEFAULT 'internal_schedule',
      queue_category TEXT DEFAULT '',
      recurrence_rule TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY (social_account_id) REFERENCES social_accounts(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS publishing_logs (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      post_id TEXT NOT NULL,
      platform TEXT NOT NULL,
      account_handle TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Recorded',
      message TEXT DEFAULT '',
      attempted_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS content_categories (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      name TEXT NOT NULL,
      color TEXT DEFAULT '#B08D57',
      description TEXT DEFAULT '',
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS hashtag_groups (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      description TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS hashtags (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      group_id TEXT,
      tag TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      usage_count INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
      FOREIGN KEY (group_id) REFERENCES hashtag_groups(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS media_assets (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      uploaded_by TEXT NOT NULL,
      file_name TEXT NOT NULL,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      media_kind TEXT NOT NULL CHECK (media_kind IN ('image', 'video', 'gif')),
      size_bytes INTEGER NOT NULL,
      url TEXT NOT NULL,
      folder TEXT DEFAULT 'General',
      description TEXT DEFAULT '',
      is_favorite INTEGER DEFAULT 0,
      usage_count INTEGER DEFAULT 0,
      tags_json TEXT DEFAULT '[]',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
      FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS inbox_conversations (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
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
      is_liked INTEGER DEFAULT 0,
      is_sample_data INTEGER DEFAULT 1,
      api_supported INTEGER DEFAULT 0,
      last_message_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS inbox_messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      sender_type TEXT NOT NULL CHECK (sender_type IN ('customer', 'team')),
      sender_name TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (conversation_id) REFERENCES inbox_conversations(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS saved_replies (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT DEFAULT 'General',
      body TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS listening_monitors (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      keyword TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'Brand',
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS listening_mentions (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      monitor_id TEXT,
      platform TEXT NOT NULL,
      author_handle TEXT NOT NULL,
      content TEXT NOT NULL,
      sentiment TEXT NOT NULL DEFAULT 'Neutral' CHECK (sentiment IN ('Positive', 'Neutral', 'Negative')),
      is_alert INTEGER DEFAULT 0,
      is_sample_data INTEGER DEFAULT 1,
      mentioned_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS analytics (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      platform TEXT NOT NULL,
      metric_date TEXT NOT NULL,
      reach INTEGER DEFAULT 0,
      impressions INTEGER DEFAULT 0,
      likes INTEGER DEFAULT 0,
      comments INTEGER DEFAULT 0,
      shares INTEGER DEFAULT 0,
      saves INTEGER DEFAULT 0,
      clicks INTEGER DEFAULT 0,
      video_views INTEGER DEFAULT 0,
      profile_visits INTEGER DEFAULT 0,
      watch_time_mins INTEGER DEFAULT 0,
      followers_gained INTEGER DEFAULT 0,
      is_sample_data INTEGER DEFAULT 1,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS approval_workflows (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      name TEXT NOT NULL,
      stages_json TEXT NOT NULL,
      require_manager_approval INTEGER DEFAULT 1,
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS post_approvals (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      post_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      action TEXT NOT NULL,
      comment TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS team_tasks (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      post_id TEXT DEFAULT '',
      assignee_id TEXT DEFAULT '',
      assignee_name TEXT DEFAULT '',
      title TEXT NOT NULL,
      due_date TEXT DEFAULT '',
      priority TEXT DEFAULT 'Medium',
      status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'In Progress', 'Completed')),
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      user_id TEXT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      kind TEXT DEFAULT 'info',
      is_read INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notification_preferences (
      workspace_id TEXT PRIMARY KEY,
      upcoming_posts INTEGER DEFAULT 1,
      publish_success INTEGER DEFAULT 1,
      publish_failed INTEGER DEFAULT 1,
      pending_approvals INTEGER DEFAULT 1,
      new_comments INTEGER DEFAULT 1,
      new_messages INTEGER DEFAULT 1,
      assigned_tasks INTEGER DEFAULT 1,
      expired_connections INTEGER DEFAULT 1,
      campaign_deadlines INTEGER DEFAULT 1,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS automations (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      name TEXT NOT NULL,
      trigger_event TEXT NOT NULL,
      condition_expr TEXT DEFAULT 'Always',
      action_type TEXT NOT NULL,
      is_enabled INTEGER DEFAULT 1,
      run_count INTEGER DEFAULT 0,
      last_run_at TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS brand_settings (
      workspace_id TEXT PRIMARY KEY,
      brand_voice TEXT DEFAULT 'Warm, authoritative, editorial, and insightful.',
      target_audience TEXT DEFAULT 'Founders, marketing leaders, and brand directors.',
      pillars_json TEXT DEFAULT '["Education", "Product Proof", "Behind the Scenes", "Community"]',
      competitors_json TEXT DEFAULT '["Buffer", "Later", "Hootsuite"]',
      platform_goals_json TEXT DEFAULT '{"Instagram":8,"LinkedIn":6,"YouTube":2,"TikTok":4}',
      white_label_name TEXT DEFAULT 'SocialFlow AI',
      report_footer TEXT DEFAULT 'Prepared exclusively for client review.',
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS strategy_plans (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      title TEXT NOT NULL,
      business_name TEXT NOT NULL,
      industry TEXT NOT NULL,
      goal TEXT NOT NULL,
      platforms_json TEXT NOT NULL,
      plan_items_json TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      title TEXT NOT NULL,
      report_type TEXT NOT NULL DEFAULT 'Monthly',
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      brand_label TEXT DEFAULT 'SocialFlow AI',
      summary_notes TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ai_generations (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      content_type TEXT NOT NULL,
      platform TEXT NOT NULL,
      topic TEXT NOT NULL,
      tone TEXT NOT NULL,
      language TEXT NOT NULL,
      prompt_inputs_json TEXT DEFAULT '{}',
      output_text TEXT NOT NULL,
      provider TEXT NOT NULL DEFAULT 'template-fallback',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_title TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      workspace_id TEXT NOT NULL,
      token_jti TEXT UNIQUE NOT NULL,
      remember_me INTEGER DEFAULT 0,
      user_agent TEXT DEFAULT '',
      expires_at INTEGER NOT NULL,
      revoked_at TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS auth_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      purpose TEXT NOT NULL CHECK (purpose IN ('password_reset', 'email_verify', 'email_change')),
      target_email TEXT NOT NULL,
      token_hash TEXT UNIQUE NOT NULL,
      code_hash TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      used_at TEXT DEFAULT '',
      attempts INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS admin_roles (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL CHECK (name IN ('Super Admin', 'Support Admin', 'Technical Admin', 'Billing Admin')),
      description TEXT DEFAULT '',
      permissions_json TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role_id TEXT NOT NULL,
      role_name TEXT NOT NULL CHECK (role_name IN ('Super Admin', 'Support Admin', 'Technical Admin', 'Billing Admin')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
      mfa_enabled INTEGER DEFAULT 1,
      mfa_code_hash TEXT DEFAULT '',
      mfa_expires_at INTEGER DEFAULT 0,
      last_login_at TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (role_id) REFERENCES admin_roles(id)
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      id TEXT PRIMARY KEY,
      admin_id TEXT NOT NULL,
      token_jti TEXT UNIQUE NOT NULL,
      mfa_verified INTEGER DEFAULT 1,
      user_agent TEXT DEFAULT '',
      ip_address TEXT DEFAULT '',
      expires_at INTEGER NOT NULL,
      revoked_at TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (admin_id) REFERENCES admin_users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS admin_auth_tokens (
      id TEXT PRIMARY KEY,
      admin_id TEXT NOT NULL,
      target_email TEXT NOT NULL,
      token_hash TEXT UNIQUE NOT NULL,
      code_hash TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      used_at TEXT DEFAULT '',
      attempts INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (admin_id) REFERENCES admin_users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id TEXT PRIMARY KEY,
      admin_id TEXT NOT NULL,
      admin_email TEXT NOT NULL,
      admin_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT DEFAULT '',
      details_json TEXT DEFAULT '{}',
      ip_address TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_email TEXT NOT NULL,
      user_name TEXT NOT NULL,
      subject TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN (
        'Login Problems',
        'Account Problems',
        'Content Calendar Issues',
        'Scheduling Problems',
        'AI Generation Issues',
        'Social Account Connection Issues',
        'Billing Problems',
        'Technical Issues',
        'Other'
      )),
      priority TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
      status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'In Progress', 'Waiting for Customer', 'Escalated', 'Resolved', 'Closed')),
      assigned_admin_id TEXT DEFAULT '',
      assigned_admin_name TEXT DEFAULT '',
      resolution_summary TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS support_messages (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL,
      sender_type TEXT NOT NULL CHECK (sender_type IN ('customer', 'admin', 'internal_note')),
      sender_id TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      body TEXT NOT NULL,
      attachment_url TEXT DEFAULT '',
      attachment_name TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (ticket_id) REFERENCES support_tickets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS support_assignments (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL,
      assigned_to_admin_id TEXT NOT NULL,
      assigned_to_name TEXT NOT NULL,
      assigned_by_admin_id TEXT NOT NULL,
      notes TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (ticket_id) REFERENCES support_tickets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS authorized_support_sessions (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      requested_by_admin_id TEXT NOT NULL,
      requested_by_name TEXT NOT NULL,
      approved_by_user_id TEXT DEFAULT '',
      reason TEXT NOT NULL,
      duration_minutes INTEGER DEFAULT 30,
      status TEXT NOT NULL DEFAULT 'pending_customer' CHECK (status IN ('pending_customer', 'active', 'expired', 'revoked', 'declined')),
      started_at TEXT DEFAULT '',
      expires_at INTEGER DEFAULT 0,
      ended_at TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS subscription_records (
      id TEXT PRIMARY KEY,
      workspace_id TEXT UNIQUE NOT NULL,
      plan_name TEXT NOT NULL DEFAULT 'Free' CHECK (plan_name IN ('Free', 'Starter', 'Professional', 'Agency', 'Enterprise')),
      status TEXT NOT NULL DEFAULT 'trialing' CHECK (status IN ('trialing', 'active', 'past_due', 'expired', 'canceled')),
      billing_cycle TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'annual')),
      seats_limit INTEGER DEFAULT 3,
      accounts_limit INTEGER DEFAULT 5,
      ai_credits_limit INTEGER DEFAULT 250,
      storage_limit_mb INTEGER DEFAULT 1024,
      trial_ends_at TEXT DEFAULT '',
      current_period_start TEXT DEFAULT (datetime('now')),
      current_period_end TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS subscription_events (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      subscription_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      plan_name TEXT NOT NULL,
      amount_display TEXT DEFAULT '$0',
      notes TEXT DEFAULT '',
      actor TEXT DEFAULT 'System',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS feature_flags (
      id TEXT PRIMARY KEY,
      key TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      is_enabled INTEGER DEFAULT 1,
      is_beta INTEGER DEFAULT 0,
      rollout_percentage INTEGER DEFAULT 100,
      allowed_plans_json TEXT DEFAULT '["Free","Starter","Professional","Agency","Enterprise"]',
      usage_count INTEGER DEFAULT 0,
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS system_events (
      id TEXT PRIMARY KEY,
      service TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'error', 'critical')),
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved')),
      message TEXT NOT NULL,
      details_json TEXT DEFAULT '{}',
      resolved_by TEXT DEFAULT '',
      resolved_at TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS api_monitoring_logs (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      status_code INTEGER DEFAULT 200,
      latency_ms INTEGER DEFAULT 0,
      is_error INTEGER DEFAULT 0,
      error_message TEXT DEFAULT '',
      rate_limit_remaining INTEGER DEFAULT 1000,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  migrateLegacyConstraintsIfNeeded();

  // Ensure new columns exist on existing tables
  addColumnIfMissing('users', 'theme_preference', "TEXT DEFAULT 'light'");
  addColumnIfMissing('users', 'two_factor_enabled', 'INTEGER DEFAULT 0');
  addColumnIfMissing('users', 'email_verified', 'INTEGER DEFAULT 0');
  addColumnIfMissing('users', 'email_verified_at', "TEXT DEFAULT ''");
  addColumnIfMissing('users', 'account_status', "TEXT DEFAULT 'active'");
  addColumnIfMissing('users', 'suspended_reason', "TEXT DEFAULT ''");
  addColumnIfMissing('users', 'last_login_at', "TEXT DEFAULT ''");
  addColumnIfMissing('workspaces', 'weekly_goal', 'INTEGER DEFAULT 8');
  addColumnIfMissing('workspaces', 'brand_color', "TEXT DEFAULT '#B08D57'");
  addColumnIfMissing('workspaces', 'plan_tier', "TEXT DEFAULT 'Growth Agency'");
  addColumnIfMissing('workspaces', 'status', "TEXT DEFAULT 'active'");
  addColumnIfMissing('workspaces', 'restriction_note', "TEXT DEFAULT ''");
  addColumnIfMissing('workspaces', 'storage_quota_mb', 'INTEGER DEFAULT 2048');
  addColumnIfMissing('workspaces', 'ai_monthly_quota', 'INTEGER DEFAULT 500');
  addColumnIfMissing('social_accounts', 'permissions_note', "TEXT DEFAULT ''");
  addColumnIfMissing('social_accounts', 'token_expires_at', "TEXT DEFAULT ''");
  addColumnIfMissing('scheduled_posts', 'queue_category', "TEXT DEFAULT ''");
  addColumnIfMissing('scheduled_posts', 'recurrence_rule', "TEXT DEFAULT ''");
  addColumnIfMissing('media_assets', 'description', "TEXT DEFAULT ''");
  addColumnIfMissing('media_assets', 'is_favorite', 'INTEGER DEFAULT 0');
  addColumnIfMissing('media_assets', 'usage_count', 'INTEGER DEFAULT 0');
  addColumnIfMissing('analytics', 'saves', 'INTEGER DEFAULT 0');
  addColumnIfMissing('analytics', 'clicks', 'INTEGER DEFAULT 0');
  addColumnIfMissing('analytics', 'video_views', 'INTEGER DEFAULT 0');
  addColumnIfMissing('analytics', 'profile_visits', 'INTEGER DEFAULT 0');
  addColumnIfMissing('analytics', 'watch_time_mins', 'INTEGER DEFAULT 0');

  // Useful indexes
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_posts_ws ON posts(workspace_id);
    CREATE INDEX IF NOT EXISTS idx_sched_ws ON scheduled_posts(workspace_id, scheduled_date);
    CREATE INDEX IF NOT EXISTS idx_analytics_ws_date ON analytics(workspace_id, metric_date);
    CREATE INDEX IF NOT EXISTS idx_inbox_ws ON inbox_conversations(workspace_id, status);
    CREATE INDEX IF NOT EXISTS idx_activity_ws ON activity_logs(workspace_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id, revoked_at);
    CREATE INDEX IF NOT EXISTS idx_auth_tokens_user ON auth_tokens(user_id, purpose, used_at);
    CREATE INDEX IF NOT EXISTS idx_admin_audit_time ON admin_audit_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_support_ws ON support_tickets(workspace_id, status);
    CREATE INDEX IF NOT EXISTS idx_api_mon_provider ON api_monitoring_logs(provider, created_at);
  `);
}

export const ADMIN_ROLE_PERMISSIONS: Record<string, Record<string, boolean>> = {
  'Super Admin': {
    viewOverview: true,
    manageUsers: true,
    manageWorkspaces: true,
    manageSupport: true,
    requestSupportAccess: true,
    manageSubscriptions: true,
    manageAdminTeam: true,
    viewPlatformAnalytics: true,
    viewIntegrations: true,
    manageSystemHealth: true,
    manageFeatures: true,
    viewAuditLogs: true,
    manageSecurity: true,
  },
  'Support Admin': {
    viewOverview: true,
    manageUsers: true,
    manageWorkspaces: true,
    manageSupport: true,
    requestSupportAccess: true,
    manageSubscriptions: false,
    manageAdminTeam: false,
    viewPlatformAnalytics: false,
    viewIntegrations: true,
    manageSystemHealth: false,
    manageFeatures: false,
    viewAuditLogs: false,
    manageSecurity: false,
  },
  'Technical Admin': {
    viewOverview: true,
    manageUsers: false,
    manageWorkspaces: true,
    manageSupport: true,
    requestSupportAccess: true,
    manageSubscriptions: false,
    manageAdminTeam: false,
    viewPlatformAnalytics: true,
    viewIntegrations: true,
    manageSystemHealth: true,
    manageFeatures: true,
    viewAuditLogs: true,
    manageSecurity: true,
  },
  'Billing Admin': {
    viewOverview: true,
    manageUsers: false,
    manageWorkspaces: true,
    manageSupport: true,
    requestSupportAccess: false,
    manageSubscriptions: true,
    manageAdminTeam: false,
    viewPlatformAnalytics: true,
    viewIntegrations: false,
    manageSystemHealth: false,
    manageFeatures: false,
    viewAuditLogs: false,
    manageSecurity: false,
  },
};

export const PLAN_CATALOG: Record<
  'Free' | 'Starter' | 'Professional' | 'Agency' | 'Enterprise',
  { seats: number; accounts: number; aiCredits: number; storageMb: number; priceLabel: string }
> = {
  Free: { seats: 1, accounts: 3, aiCredits: 50, storageMb: 250, priceLabel: '$0/mo' },
  Starter: { seats: 3, accounts: 8, aiCredits: 250, storageMb: 1024, priceLabel: '$29/mo' },
  Professional: { seats: 10, accounts: 20, aiCredits: 1000, storageMb: 5120, priceLabel: '$79/mo' },
  Agency: { seats: 25, accounts: 60, aiCredits: 3500, storageMb: 20480, priceLabel: '$149/mo' },
  Enterprise: { seats: 100, accounts: 250, aiCredits: 15000, storageMb: 102400, priceLabel: 'Custom' },
};

export const SUPPORT_CATEGORIES = [
  'Login Problems',
  'Account Problems',
  'Content Calendar Issues',
  'Scheduling Problems',
  'AI Generation Issues',
  'Social Account Connection Issues',
  'Billing Problems',
  'Technical Issues',
  'Other',
] as const;

export const SUPPORT_STATUSES = [
  'Open',
  'In Progress',
  'Waiting for Customer',
  'Escalated',
  'Resolved',
  'Closed',
] as const;

export function logAdminAudit(
  admin: { id: string; email: string; roleName: string },
  action: string,
  targetType: string,
  targetId = '',
  details: Record<string, unknown> = {},
  ipAddress = ''
): void {
  db.prepare(
    `INSERT INTO admin_audit_logs (id, admin_id, admin_email, admin_role, action, target_type, target_id, details_json, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `aud_${crypto.randomUUID()}`,
    admin.id,
    admin.email,
    admin.roleName,
    action,
    targetType,
    targetId,
    JSON.stringify(details),
    ipAddress
  );
}

export function recordApiLog(
  provider: string,
  endpoint: string,
  statusCode: number,
  latencyMs: number,
  errorMessage = '',
  rateLimitRemaining = 950
): void {
  try {
    db.prepare(
      `INSERT INTO api_monitoring_logs (id, provider, endpoint, status_code, latency_ms, is_error, error_message, rate_limit_remaining)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `alog_${crypto.randomUUID()}`,
      provider,
      endpoint.slice(0, 140),
      statusCode,
      Math.max(0, Math.round(latencyMs)),
      statusCode >= 400 || Boolean(errorMessage) ? 1 : 0,
      errorMessage.slice(0, 300),
      rateLimitRemaining
    );
  } catch {
    // non-fatal telemetry write
  }
}

export function recordSystemEvent(
  service: string,
  severity: 'info' | 'warning' | 'error' | 'critical',
  message: string,
  details: Record<string, unknown> = {}
): void {
  try {
    db.prepare(
      `INSERT INTO system_events (id, service, severity, status, message, details_json)
       VALUES (?, ?, ?, 'open', ?, ?)`
    ).run(`sysev_${crypto.randomUUID()}`, service, severity, message.slice(0, 300), JSON.stringify(details));
  } catch {
    // ignore
  }
}

export function ensureWorkspaceSubscription(
  workspaceId: string,
  planName: keyof typeof PLAN_CATALOG = 'Starter',
  status: 'trialing' | 'active' = 'trialing'
): void {
  const existing = db
    .prepare(`SELECT id FROM subscription_records WHERE workspace_id = ?`)
    .get(workspaceId);
  if (existing) return;

  const spec = PLAN_CATALOG[planName];
  const trialEnd = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const periodEnd = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const subId = `sub_${crypto.randomUUID().slice(0, 10)}`;

  db.prepare(
    `INSERT INTO subscription_records (id, workspace_id, plan_name, status, billing_cycle, seats_limit, accounts_limit, ai_credits_limit, storage_limit_mb, trial_ends_at, current_period_end, notes)
     VALUES (?, ?, ?, ?, 'monthly', ?, ?, ?, ?, ?, ?, 'Workspace subscription record')`
  ).run(
    subId,
    workspaceId,
    planName,
    status,
    spec.seats,
    spec.accounts,
    spec.aiCredits,
    spec.storageMb,
    status === 'trialing' ? trialEnd : '',
    periodEnd
  );

  db.prepare(
    `INSERT INTO subscription_events (id, workspace_id, subscription_id, event_type, plan_name, amount_display, notes, actor)
     VALUES (?, ?, ?, 'Subscription Initialized', ?, ?, 'Provisioned workspace plan entitlement', 'System')`
  ).run(`subev_${crypto.randomUUID().slice(0, 10)}`, workspaceId, subId, planName, spec.priceLabel);
}

export function seedEnterprisePlatform(): void {
  const roleDescriptions: Record<string, string> = {
    'Super Admin': 'Full platform governance, security settings, admin team management, and billing control.',
    'Support Admin': 'Customer ticket triage, account assistance, and customer-authorized support sessions.',
    'Technical Admin': 'API diagnostics, integration health, system error monitoring, and feature rollout.',
    'Billing Admin': 'Subscription plans, trial management, quotas, entitlements, and billing ledger.',
  };

  for (const [roleName, perms] of Object.entries(ADMIN_ROLE_PERMISSIONS)) {
    const existing = db.prepare(`SELECT id FROM admin_roles WHERE name = ?`).get(roleName) as
      | { id: string }
      | undefined;
    if (!existing) {
      db.prepare(
        `INSERT INTO admin_roles (id, name, description, permissions_json) VALUES (?, ?, ?, ?)`
      ).run(
        `arole_${roleName.toLowerCase().replace(/\s+/g, '_')}`,
        roleName,
        roleDescriptions[roleName] || '',
        JSON.stringify(perms)
      );
    }
  }

  const seededAdmins = [
    {
      id: 'adm_super_01',
      email: 'anjalikhatri@gmail.com',
      fullName: 'Anjali Khatri',
      roleName: 'Super Admin',
    },
    {
      id: 'adm_support_01',
      email: 'support@socialflow.internal',
      fullName: 'Meera Krishnan',
      roleName: 'Support Admin',
    },
    {
      id: 'adm_tech_01',
      email: 'ops@socialflow.internal',
      fullName: 'Devansh Rao',
      roleName: 'Technical Admin',
    },
    {
      id: 'adm_billing_01',
      email: 'billing@socialflow.internal',
      fullName: 'Kavya Sharma',
      roleName: 'Billing Admin',
    },
  ];

  for (const adm of seededAdmins) {
    const exists = db.prepare(`SELECT id FROM admin_users WHERE email = ? OR id = ?`).get(adm.email, adm.id);
    if (!exists) {
      const roleId = `arole_${adm.roleName.toLowerCase().replace(/\s+/g, '_')}`;
      const randomPass = crypto.randomBytes(32).toString('hex');
      db.prepare(
        `INSERT INTO admin_users (id, email, password_hash, full_name, role_id, role_name, status, mfa_enabled)
         VALUES (?, ?, ?, ?, ?, ?, 'active', 0)`
      ).run(adm.id, adm.email, hashPassword(randomPass), adm.fullName, roleId, adm.roleName);
    }
  }

  // Ensure every existing workspace has a subscription record
  const allWs = db.prepare(`SELECT id, plan_tier FROM workspaces`).all() as Array<{
    id: string;
    plan_tier: string;
  }>;
  for (const ws of allWs) {
    const plan: keyof typeof PLAN_CATALOG =
      ws.id === 'ws_demo_01'
        ? 'Agency'
        : ws.id === 'ws_demo_brand_2'
          ? 'Professional'
          : 'Starter';
    const status = ws.id.startsWith('ws_demo') ? 'active' : 'trialing';
    ensureWorkspaceSubscription(ws.id, plan, status);
  }

  // Seed default feature flags
  const defaultFlags = [
    {
      key: 'ai_content_studio',
      name: 'AI Content Studio (7 Workflows)',
      desc: 'Gemini-powered captions, reels scripts, ideas, hashtags, repurposing, creative brief, and quality audit.',
      enabled: 1,
      beta: 0,
      rollout: 100,
      plans: ['Free', 'Starter', 'Professional', 'Agency', 'Enterprise'],
    },
    {
      key: 'instagram_grid_planner',
      name: 'Instagram 3x3 Visual Grid Planner',
      desc: 'Interactive feed aesthetic planner and drag-and-drop grid preview.',
      enabled: 1,
      beta: 0,
      rollout: 100,
      plans: ['Starter', 'Professional', 'Agency', 'Enterprise'],
    },
    {
      key: 'bulk_csv_scheduler',
      name: 'Bulk CSV Scheduling & Evergreen Queues',
      desc: 'Import up to 250 scheduled posts in bulk and manage automated posting queues.',
      enabled: 1,
      beta: 0,
      rollout: 100,
      plans: ['Professional', 'Agency', 'Enterprise'],
    },
    {
      key: 'social_listening_alerts',
      name: 'Social Listening & Keyword Alerts',
      desc: 'Monitor brand mentions, hashtags, and competitor keywords across platforms.',
      enabled: 1,
      beta: 1,
      rollout: 80,
      plans: ['Agency', 'Enterprise'],
    },
    {
      key: 'automation_rules_engine',
      name: 'Workflow Automation Rules Engine',
      desc: 'Automated triggers for pending approvals, queue backfill, and failure alerts.',
      enabled: 1,
      beta: 0,
      rollout: 100,
      plans: ['Professional', 'Agency', 'Enterprise'],
    },
    {
      key: 'white_label_reports',
      name: 'White-Label Client Reporting',
      desc: 'Custom agency branding and printable PDF summaries for client accounts.',
      enabled: 1,
      beta: 1,
      rollout: 50,
      plans: ['Agency', 'Enterprise'],
    },
  ];
  for (const f of defaultFlags) {
    const exists = db.prepare(`SELECT id FROM feature_flags WHERE key = ?`).get(f.key);
    if (!exists) {
      db.prepare(
        `INSERT INTO feature_flags (id, key, name, description, is_enabled, is_beta, rollout_percentage, allowed_plans_json, usage_count)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        `ff_${f.key}`,
        f.key,
        f.name,
        f.desc,
        f.enabled,
        f.beta,
        f.rollout,
        JSON.stringify(f.plans),
        Math.floor(Math.random() * 40) + 15
      );
    }
  }

  // Seed starter support ticket if empty
  const ticketExists = db.prepare(`SELECT id FROM support_tickets LIMIT 1`).get();
  const demoWs = db.prepare(`SELECT id FROM workspaces WHERE id = 'ws_demo_01'`).get();
  const demoUsr = db.prepare(`SELECT id, email, full_name FROM users WHERE id = 'usr_demo_01'`).get() as
    | { id: string; email: string; full_name: string }
    | undefined;
  if (!ticketExists && demoWs && demoUsr) {
    db.prepare(
      `INSERT INTO support_tickets (id, workspace_id, user_id, user_email, user_name, subject, category, priority, status, assigned_admin_id, assigned_admin_name)
       VALUES ('tkt_demo_01', 'ws_demo_01', ?, ?, ?, 'Connect Instagram Business OAuth for Studio Publishing', 'Social Account Connection Issues', 'Medium', 'In Progress', 'adm_support_01', 'Meera Krishnan')`
    ).run(demoUsr.id, demoUsr.email, demoUsr.full_name);

    db.prepare(
      `INSERT INTO support_messages (id, ticket_id, sender_type, sender_id, sender_name, body) VALUES
       ('smsg_1', 'tkt_demo_01', 'customer', ?, ?, 'Hi team! We currently use Instagram as a planning profile and want checklist steps to enable Meta Graph OAuth for live auto-publishing.'),
       ('smsg_2', 'tkt_demo_01', 'admin', 'adm_support_01', 'Meera Krishnan', 'Hello Anjali! Happy to help—ensure your Instagram account is switched to Business/Creator and linked to a Facebook Page, then configure META_CLIENT_ID and META_CLIENT_SECRET in your server environment.')`
    ).run(demoUsr.id, demoUsr.full_name);
  }

  // Seed baseline system health & API logs if empty
  const sysExists = db.prepare(`SELECT id FROM system_events LIMIT 1`).get();
  if (!sysExists) {
    recordSystemEvent('Backend API', 'info', 'Express + SQLite WAL engine initialized cleanly.', {
      engine: 'node:sqlite',
    });
    recordSystemEvent(
      'OAuth Connectors',
      'warning',
      'External Meta/LinkedIn/X OAuth client secrets are not configured; workspaces running in planning mode.',
      { mode: 'planning_profile' }
    );
  }

  const apiLogExists = db.prepare(`SELECT id FROM api_monitoring_logs LIMIT 1`).get();
  if (!apiLogExists) {
    recordApiLog('Gemini API', '/api/ai/generate', 200, 184, '', 980);
    recordApiLog('Instagram API', '/oauth/meta/status', 200, 42, '', 200);
    recordApiLog('LinkedIn API', '/oauth/linkedin/status', 200, 38, '', 500);
  }
}

export function createNotification(
  workspaceId: string,
  title: string,
  message: string,
  kind: 'info' | 'success' | 'warning' = 'info',
  userId?: string | null
): void {
  const id = `notif_${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO notifications (id, workspace_id, user_id, title, message, kind) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, workspaceId, userId ?? null, title, message, kind);
}

export function logActivity(
  workspaceId: string,
  actorName: string,
  action: string,
  entityType: string,
  entityTitle = ''
): void {
  db.prepare(
    `INSERT INTO activity_logs (id, workspace_id, actor_name, action, entity_type, entity_title) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(`act_${crypto.randomUUID()}`, workspaceId, actorName, action, entityType, entityTitle);
}

export const STANDARD_CATEGORIES = [
  'Educational',
  'Promotional',
  'Entertaining',
  'Informational',
  'Testimonials',
  'Behind the Scenes',
  'Product Showcase',
  'Festival Posts',
  'Reels',
  'Stories',
];

export function seedWorkspaceDefaults(workspaceId: string): void {
  for (const cat of STANDARD_CATEGORIES) {
    const exists = db
      .prepare(`SELECT id FROM content_categories WHERE workspace_id = ? AND name = ?`)
      .get(workspaceId, cat);
    if (!exists) {
      db.prepare(
        `INSERT INTO content_categories (id, workspace_id, name, color) VALUES (?, ?, ?, '#B08D57')`
      ).run(`cat_${crypto.randomUUID().slice(0, 8)}`, workspaceId, cat);
    }
  }

  const wf = db
    .prepare(`SELECT id FROM approval_workflows WHERE workspace_id = ?`)
    .get(workspaceId);
  if (!wf) {
    db.prepare(
      `INSERT INTO approval_workflows (id, workspace_id, name, stages_json) VALUES (?, ?, 'Standard Agency Review', ?)`
    ).run(
      `wf_${crypto.randomUUID().slice(0, 8)}`,
      workspaceId,
      JSON.stringify([
        'Idea',
        'Draft',
        'In Review',
        'Revision Required',
        'Approved',
        'Scheduled',
        'Published',
      ])
    );
  }

  db.prepare(`INSERT OR IGNORE INTO notification_preferences (workspace_id) VALUES (?)`).run(
    workspaceId
  );
  db.prepare(`INSERT OR IGNORE INTO brand_settings (workspace_id) VALUES (?)`).run(workspaceId);
}

function seedSecondaryBrandWorkspace(ownerId: string): void {
  const ws2 = 'ws_demo_brand_2';
  const existing2 = db.prepare(`SELECT id FROM workspaces WHERE id = ?`).get(ws2);
  if (existing2) return;

  db.prepare(
    `INSERT INTO workspaces (id, name, slug, industry, owner_id, monthly_goal, weekly_goal, timezone, default_tone)
     VALUES (?, 'White Banger', 'white-banger', 'Luxury Fashion & Apparel', ?, 20, 5, 'Asia/Kolkata', 'Editorial')`
  ).run(ws2, ownerId);

  db.prepare(
    `INSERT INTO team_members (id, workspace_id, user_id, email, full_name, role, status, permissions_json, assigned_tasks)
     VALUES (?, ?, ?, 'anjalikhatri@gmail.com', 'Anjali Khatri', 'Workspace Owner', 'Active', ?, 2)`
  ).run(`tm_wb_1`, ws2, ownerId, JSON.stringify(DEFAULT_ROLE_PERMISSIONS['Workspace Owner']));

  seedWorkspaceDefaults(ws2);

  db.prepare(
    `INSERT INTO social_accounts (id, workspace_id, platform, account_name, handle, bio, followers_count, connection_mode, status)
     VALUES ('acc_wb_ig', ?, 'Instagram', 'White Banger Official', '@whitebanger.studio', 'Minimalist tailoring & modern essentials.', 42100, 'planning_profile', 'Planning Only')`
  ).run(ws2);

  const today = new Date().toISOString().slice(0, 10);
  db.prepare(
    `INSERT INTO posts (id, workspace_id, author_id, title, caption, platform, social_account_id, status, category, hashtags_json, content_format)
     VALUES ('post_wb_1', ?, ?, 'Autumn Linen Capsule Lookbook', 'Tailored silhouettes crafted in breathable Belgian linen.', 'Instagram', 'acc_wb_ig', 'Scheduled', 'Product Showcase', '["#WhiteBanger","#LuxuryMinimal"]', 'Carousel')`
  ).run(ws2, ownerId);

  db.prepare(
    `INSERT INTO scheduled_posts (id, workspace_id, post_id, social_account_id, scheduled_date, scheduled_time, scheduled_at)
     VALUES ('sched_wb_1', ?, 'post_wb_1', 'acc_wb_ig', ?, '18:00', ?)`
  ).run(ws2, today, `${today}T18:00:00`);
}

export function seedDemoWorkspace(): void {
  const existing = db
    .prepare(
      `SELECT id, email, full_name FROM users WHERE id = 'usr_demo_01' OR email IN ('anjalikhatri@gmail.com', 'demo@socialflow.ai')
       ORDER BY CASE WHEN id = 'usr_demo_01' THEN 0 ELSE 1 END LIMIT 1`
    )
    .get() as { id: string; email: string; full_name: string } | undefined;

  if (existing) {
    // Migrate legacy demo user profile details in-place without duplicating accounts or modifying workspaces/posts
    const emailConflict = db
      .prepare(`SELECT id FROM users WHERE email = 'anjalikhatri@gmail.com' AND id != ?`)
      .get(existing.id) as { id: string } | undefined;
    if (!emailConflict && (existing.email === 'demo@socialflow.ai' || existing.full_name === 'Aarav Mehta')) {
      db.prepare(
        `UPDATE users
         SET full_name = 'Anjali Khatri',
             email = 'anjalikhatri@gmail.com',
             email_verified = 1,
             email_verified_at = COALESCE(NULLIF(email_verified_at, ''), datetime('now'))
         WHERE id = ?`
      ).run(existing.id);
    } else {
      db.prepare(
        `UPDATE users
         SET email_verified = 1,
             email_verified_at = COALESCE(NULLIF(email_verified_at, ''), datetime('now'))
         WHERE id = ?`
      ).run(existing.id);
    }
    db.prepare(
      `UPDATE team_members
       SET full_name = 'Anjali Khatri',
           email = 'anjalikhatri@gmail.com'
       WHERE (user_id = ? AND (email = 'demo@socialflow.ai' OR full_name = 'Aarav Mehta'))
          OR email = 'demo@socialflow.ai'
          OR full_name = 'Aarav Mehta'`
    ).run(existing.id);
    db.prepare(
      `UPDATE activity_logs SET actor_name = 'Anjali Khatri' WHERE actor_name = 'Aarav Mehta'`
    ).run();
    db.prepare(
      `UPDATE post_approvals SET actor_name = 'Anjali Khatri' WHERE actor_name = 'Aarav Mehta'`
    ).run();

    // Ensure new tables have seed records for existing demo workspace without deleting user data
    seedWorkspaceDefaults('ws_demo_01');
    seedSecondaryBrandWorkspace(existing.id);
    seedExtendedDemoModules('ws_demo_01', existing.id);
    return;
  }

  db.exec('BEGIN');
  try {
    const userId = 'usr_demo_01';
    const workspaceId = 'ws_demo_01';
    const initialAdminPw = process.env.ADMIN_INITIAL_PASSWORD?.trim() || crypto.randomBytes(32).toString('hex');
    const passwordHash = hashPassword(initialAdminPw);

    db.prepare(
      `INSERT INTO users (id, email, password_hash, full_name, job_title, email_verified, email_verified_at) VALUES (?, ?, ?, ?, ?, 1, datetime('now'))`
    ).run(userId, 'anjalikhatri@gmail.com', passwordHash, 'Anjali Khatri', 'Agency Director');

    db.prepare(
      `INSERT INTO workspaces (id, name, slug, industry, owner_id, monthly_goal, weekly_goal, timezone, default_tone) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      workspaceId,
      'SocialFlow Studio',
      'socialflow-studio',
      'SaaS & Marketing Tech',
      userId,
      24,
      6,
      'Asia/Kolkata',
      'Professional'
    );

    const teamSeed = [
      {
        id: 'tm_demo_1',
        userId,
        email: 'anjalikhatri@gmail.com',
        name: 'Anjali Khatri',
        role: 'Workspace Owner',
        status: 'Active',
        tasks: 4,
      },
      {
        id: 'tm_demo_2',
        userId: null,
        email: 'priya@socialflow.ai',
        name: 'Priya Nair',
        role: 'Manager',
        status: 'Active',
        tasks: 6,
      },
      {
        id: 'tm_demo_3',
        userId: null,
        email: 'rohan@socialflow.ai',
        name: 'Rohan Kapoor',
        role: 'Content Creator',
        status: 'Active',
        tasks: 8,
      },
      {
        id: 'tm_demo_4',
        userId: null,
        email: 'elena@socialflow.ai',
        name: 'Elena Vance',
        role: 'Client',
        status: 'Invited',
        tasks: 0,
      },
    ];

    for (const m of teamSeed) {
      db.prepare(
        `INSERT INTO team_members (id, workspace_id, user_id, email, full_name, role, status, permissions_json, assigned_tasks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        m.id,
        workspaceId,
        m.userId,
        m.email,
        m.name,
        m.role,
        m.status,
        JSON.stringify(DEFAULT_ROLE_PERMISSIONS[m.role]),
        m.tasks
      );
    }

    const accounts = [
      {
        id: 'acc_ig_1',
        platform: 'Instagram',
        name: 'SocialFlow Official',
        handle: '@socialflow.ai',
        bio: 'AI-powered content planning for modern marketing teams.',
        followers: 24800,
      },
      {
        id: 'acc_li_1',
        platform: 'LinkedIn',
        name: 'SocialFlow AI',
        handle: 'linkedin.com/company/socialflow-ai',
        bio: 'B2B SaaS growth playbooks, product launches, and AI workflows.',
        followers: 15420,
      },
      {
        id: 'acc_x_1',
        platform: 'X',
        name: 'SocialFlow AI',
        handle: '@socialflow_hq',
        bio: 'Plan Smarter. Create Better. Grow Faster.',
        followers: 11290,
      },
      {
        id: 'acc_yt_1',
        platform: 'YouTube',
        name: 'SocialFlow Academy',
        handle: '@SocialFlowAcademy',
        bio: 'Weekly tutorials on social strategy & AI content systems.',
        followers: 9340,
      },
      {
        id: 'acc_fb_1',
        platform: 'Facebook',
        name: 'SocialFlow Community',
        handle: 'fb.com/socialflowai',
        bio: 'Community hub for creators and social media managers.',
        followers: 8150,
      },
      {
        id: 'acc_pin_1',
        platform: 'Pinterest',
        name: 'SocialFlow Design',
        handle: '@socialflowdesign',
        bio: 'Content calendar templates and visual brand inspiration.',
        followers: 6410,
      },
      {
        id: 'acc_tt_1',
        platform: 'TikTok',
        name: 'SocialFlow Creators',
        handle: '@socialflow.tok',
        bio: 'Short-form workflows & hooks.',
        followers: 18900,
      },
      {
        id: 'acc_th_1',
        platform: 'Threads',
        name: 'SocialFlow Editorial',
        handle: '@socialflow.ai',
        bio: 'Daily social marketing reflections.',
        followers: 5200,
      },
    ];

    for (const acc of accounts) {
      db.prepare(
        `INSERT INTO social_accounts (id, workspace_id, platform, account_name, handle, bio, followers_count, connection_mode, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'planning_profile', 'Planning Only')`
      ).run(acc.id, workspaceId, acc.platform, acc.name, acc.handle, acc.bio, acc.followers);
    }

    const groups = [
      {
        id: 'hg_1',
        name: 'SaaS Launch Pack',
        category: 'Product Showcase',
        desc: 'High-intent tags for product releases and changelog updates',
        tags: ['#SaaS', '#ProductLaunch', '#MarketingTech', '#SocialFlowAI', '#BuildInPublic'],
      },
      {
        id: 'hg_2',
        name: 'Creator Growth',
        category: 'Reels',
        desc: 'Engagement tags for Instagram Reels & carousels',
        tags: ['#ContentStrategy', '#SocialMediaTips', '#CreatorEconomy', '#ReelsStrategy'],
      },
      {
        id: 'hg_3',
        name: 'B2B Thought Leadership',
        category: 'Educational',
        desc: 'Executive and B2B marketing distribution tags',
        tags: ['#B2BMarketing', '#ContentMarketing', '#AIMarketing', '#DigitalStrategy'],
      },
    ];

    for (const g of groups) {
      db.prepare(
        `INSERT INTO hashtag_groups (id, workspace_id, name, category, description) VALUES (?, ?, ?, ?, ?)`
      ).run(g.id, workspaceId, g.name, g.category, g.desc);
      for (const tag of g.tags) {
        db.prepare(
          `INSERT INTO hashtags (id, workspace_id, group_id, tag, category, usage_count) VALUES (?, ?, ?, ?, ?, ?)`
        ).run(
          `ht_${crypto.randomUUID().slice(0, 8)}`,
          workspaceId,
          g.id,
          tag,
          g.category,
          Math.floor(Math.random() * 18) + 3
        );
      }
    }

    const today = new Date();
    const fmt = (offsetDays: number): string => {
      const d = new Date(today);
      d.setDate(d.getDate() + offsetDays);
      return d.toISOString().slice(0, 10);
    };

    const samplePosts = [
      {
        id: 'post_demo_1',
        title: 'Q4 AI Workflow Launch Carousel',
        caption:
          'Stop juggling spreadsheets to plan your weekly feed. Meet SocialFlow AI — plan smarter, generate platform-ready copy, and align your whole team.',
        description: '5-slide carousel highlighting drag-and-drop calendar + Gemini studio.',
        platform: 'Instagram',
        accountId: 'acc_ig_1',
        status: 'Scheduled',
        category: 'Product Showcase',
        format: 'Carousel',
        hashtags: ['#SocialFlowAI', '#ContentStrategy', '#SocialMediaTips'],
        firstComment: 'Which platform takes the longest for your team to plan each week?',
        date: fmt(1),
        time: '10:30',
        assignee: 'tm_demo_3',
        gridPos: 1,
      },
      {
        id: 'post_demo_2',
        title: 'How High-Velocity Teams Ship 30 Posts/Week',
        caption:
          'Most marketing teams do not have a creativity problem — they have an approval bottleneck.\n\n1. Idea Capture\n2. AI First Draft\n3. Manager Review\n4. Scheduled Queue',
        description: 'LinkedIn thought leadership text post with workflow breakdown.',
        platform: 'LinkedIn',
        accountId: 'acc_li_1',
        status: 'Approved',
        category: 'Educational',
        format: 'Text Post',
        hashtags: ['#B2BMarketing', '#AIMarketing', '#ContentMarketing'],
        firstComment: 'Full playbook template is linked in our featured section.',
        date: fmt(2),
        time: '09:00',
        assignee: 'tm_demo_1',
        gridPos: 0,
      },
      {
        id: 'post_demo_3',
        title: 'Behind the Scenes: Gemini Hook Generator',
        caption:
          'POV: You need 5 scroll-stopping Reels hooks in Hinglish before your 4 PM shoot. Watch how SocialFlow AI turns one topic into ready-to-film scripts.',
        description: '35-second Instagram Reel script demo.',
        platform: 'Instagram',
        accountId: 'acc_ig_1',
        status: 'In Review',
        category: 'Reels',
        format: 'Reel',
        hashtags: ['#ReelsStrategy', '#CreatorEconomy'],
        firstComment: 'Want the prompt template? Comment "HOOKS"!',
        date: fmt(3),
        time: '18:00',
        assignee: 'tm_demo_2',
        gridPos: 2,
      },
      {
        id: 'post_demo_4',
        title: 'Thread: 7 Social Analytics Metrics That Matter',
        caption:
          'Vanity impressions will fool you. Track save rate, reply velocity, and profile-to-click conversion instead.',
        description: 'X thread starter post.',
        platform: 'X',
        accountId: 'acc_x_1',
        status: 'Scheduled',
        category: 'Educational',
        format: 'Text Post',
        hashtags: ['#DigitalStrategy', '#SaaS'],
        firstComment: '',
        date: fmt(0),
        time: '17:30',
        assignee: 'tm_demo_3',
        gridPos: 0,
      },
      {
        id: 'post_demo_5',
        title: 'YouTube Tutorial: 2027 Content Calendar Setup',
        caption:
          'In this 12-minute walkthrough, learn how to structure content pillars, manage hashtag banks, and collaborate with clients.',
        description: 'Full YouTube video upload plan with chapters.',
        platform: 'YouTube',
        accountId: 'acc_yt_1',
        status: 'Draft',
        category: 'Informational',
        format: 'YouTube Video',
        hashtags: ['#ContentStrategy', '#SocialFlowAI'],
        firstComment: 'Timestamps pinned here once live!',
        date: fmt(5),
        time: '14:00',
        assignee: 'tm_demo_3',
        gridPos: 0,
      },
      {
        id: 'post_demo_6',
        title: 'November Growth Benchmark Recap',
        caption:
          'Our community grew 18.4% month-over-month by shifting to consistent 4x/week educational threads and carousel breakdowns.',
        description: 'Published milestone graphic post (internal record).',
        platform: 'Facebook',
        accountId: 'acc_fb_1',
        status: 'Published',
        category: 'Testimonials',
        format: 'Single Image',
        hashtags: ['#BuildInPublic', '#SocialFlowAI'],
        firstComment: '',
        date: fmt(-2),
        time: '11:00',
        assignee: 'tm_demo_1',
        gridPos: 0,
      },
      {
        id: 'post_demo_7',
        title: 'Visual Content Pillar Cheat Sheet',
        caption:
          'Pin this 4-pillar content matrix: Educate (40%), Inspire (25%), Product Proof (20%), Behind the Scenes (15%).',
        description: 'Vertical infographic pin.',
        platform: 'Pinterest',
        accountId: 'acc_pin_1',
        status: 'Published',
        category: 'Informational',
        format: 'Single Image',
        hashtags: ['#ContentStrategy', '#SocialMediaTips'],
        firstComment: '',
        date: fmt(-4),
        time: '12:00',
        assignee: 'tm_demo_2',
        gridPos: 0,
      },
      {
        id: 'post_demo_8',
        title: 'Minimalist Brand Grid Aesthetics Guide',
        caption: 'How editorial spacing and muted palettes elevate brand trust on Instagram.',
        description: 'IG carousel concept for visual grid.',
        platform: 'Instagram',
        accountId: 'acc_ig_1',
        status: 'Idea',
        category: 'Behind the Scenes',
        format: 'Carousel',
        hashtags: ['#BrandDesign', '#SocialFlowAI'],
        firstComment: '',
        date: '',
        time: '10:00',
        assignee: 'tm_demo_2',
        gridPos: 3,
      },
    ];

    for (const p of samplePosts) {
      db.prepare(
        `INSERT INTO posts (id, workspace_id, author_id, assignee_id, title, caption, description, platform, social_account_id, status, category, hashtags_json, first_comment, media_urls_json, media_type, publish_mode, content_format, grid_position)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', 'none', 'internal_plan', ?, ?)`
      ).run(
        p.id,
        workspaceId,
        userId,
        p.assignee,
        p.title,
        p.caption,
        p.description,
        p.platform,
        p.accountId,
        p.status,
        p.category,
        JSON.stringify(p.hashtags),
        p.firstComment,
        p.format,
        p.gridPos
      );

      if (p.date) {
        db.prepare(
          `INSERT INTO scheduled_posts (id, workspace_id, post_id, social_account_id, scheduled_date, scheduled_time, scheduled_at, timezone, sync_status, queue_category)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'Asia/Kolkata', 'internal_schedule', ?)`
        ).run(
          `sched_${p.id}`,
          workspaceId,
          p.id,
          p.accountId,
          p.date,
          p.time,
          `${p.date}T${p.time}:00`,
          `${p.platform} Queue`
        );
      }
    }

    // 90 days sample analytics across platforms
    const platforms = ['Instagram', 'LinkedIn', 'X', 'YouTube', 'Facebook', 'Pinterest', 'TikTok'];
    const mult: Record<string, number> = {
      Instagram: 1.4,
      LinkedIn: 1.15,
      X: 0.95,
      YouTube: 1.25,
      Facebook: 0.7,
      Pinterest: 0.65,
      TikTok: 1.35,
    };

    const insertAnalytic = db.prepare(
      `INSERT INTO analytics (id, workspace_id, platform, metric_date, reach, impressions, likes, comments, shares, saves, clicks, video_views, profile_visits, watch_time_mins, followers_gained, is_sample_data)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );

    for (let dayOffset = 89; dayOffset >= 0; dayOffset--) {
      const d = new Date(today);
      d.setDate(d.getDate() - dayOffset);
      const dateStr = d.toISOString().slice(0, 10);
      const wave = 1 + 0.25 * Math.sin(dayOffset / 5) + (89 - dayOffset) / 140;

      for (const plat of platforms) {
        const m = mult[plat];
        const reach = Math.round((780 + ((dayOffset * 37) % 340)) * m * wave);
        const impressions = Math.round(reach * 1.48);
        const likes = Math.round(reach * 0.068);
        const comments = Math.round(reach * 0.011);
        const shares = Math.round(reach * 0.016);
        const saves = Math.round(reach * 0.022);
        const clicks = Math.round(reach * 0.028);
        const videoViews = plat === 'YouTube' || plat === 'TikTok' || plat === 'Instagram' ? Math.round(reach * 0.85) : Math.round(reach * 0.2);
        const profileVisits = Math.round(reach * 0.045);
        const watchTime = plat === 'YouTube' ? Math.round(videoViews * 2.4) : Math.round(videoViews * 0.35);
        const followersGained = Math.max(2, Math.round(reach * 0.009));
        insertAnalytic.run(
          `an_${plat.toLowerCase()}_${dateStr}`,
          workspaceId,
          plat,
          dateStr,
          reach,
          impressions,
          likes,
          comments,
          shares,
          saves,
          clicks,
          videoViews,
          profileVisits,
          watchTime,
          followersGained
        );
      }
    }

    seedWorkspaceDefaults(workspaceId);
    seedSecondaryBrandWorkspace(userId);
    seedExtendedDemoModules(workspaceId, userId);

    createNotification(
      workspaceId,
      'Welcome to SocialFlow AI',
      'Your editorial agency workspace is ready with campaigns, unified inbox, and multi-brand switching.',
      'success',
      userId
    );
    createNotification(
      workspaceId,
      'Post awaiting review',
      '"Behind the Scenes: Gemini Hook Generator" is in review.',
      'info',
      userId
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function seedExtendedDemoModules(workspaceId: string, userId: string): void {
  const existingCamp = db
    .prepare(`SELECT id FROM campaigns WHERE workspace_id = ? LIMIT 1`)
    .get(workspaceId);
  if (!existingCamp) {
    const today = new Date();
    const start = new Date(today);
    start.setDate(start.getDate() - 10);
    const end = new Date(today);
    end.setDate(end.getDate() + 20);

    db.prepare(
      `INSERT INTO campaigns (id, workspace_id, name, objective, description, status, start_date, end_date, budget, reach_metric, engagement_metric, clicks_metric, leads_metric, is_sample_metrics)
       VALUES ('camp_demo_1', ?, 'Q4 Editorial Launch', 'Brand Awareness', 'Multi-channel launch of AI Workflow & Calendar Planner.', 'Active', ?, ?, 4500, 48200, 3910, 1420, 185, 1)`
    ).run(workspaceId, start.toISOString().slice(0, 10), end.toISOString().slice(0, 10));

    db.prepare(
      `INSERT INTO campaigns (id, workspace_id, name, objective, description, status, start_date, end_date, budget, reach_metric, engagement_metric, clicks_metric, leads_metric, is_sample_metrics)
       VALUES ('camp_demo_2', ?, 'B2B Lead Sprint', 'Lead Generation', 'LinkedIn & YouTube deep-dive tutorials driving demo signups.', 'Active', ?, ?, 2800, 22400, 1840, 890, 94, 1)`
    ).run(workspaceId, start.toISOString().slice(0, 10), end.toISOString().slice(0, 10));

    db.prepare(`UPDATE posts SET campaign_id = 'camp_demo_1' WHERE id IN ('post_demo_1','post_demo_3')`).run();
    db.prepare(`UPDATE posts SET campaign_id = 'camp_demo_2' WHERE id IN ('post_demo_2','post_demo_5')`).run();
  }

  const existingInbox = db
    .prepare(`SELECT id FROM inbox_conversations WHERE workspace_id = ? LIMIT 1`)
    .get(workspaceId);
  if (!existingInbox) {
    const convs = [
      {
        id: 'conv_1',
        plat: 'Instagram',
        kind: 'Comment',
        sender: 'Maya Lin',
        handle: '@mayalin.studio',
        post: 'Q4 AI Workflow Launch Carousel',
        preview: 'Does this support Hinglish captions and multi-client workspaces?',
        status: 'Unread',
        prio: 'High',
        labels: ['Lead', 'Product Question'],
      },
      {
        id: 'conv_2',
        plat: 'LinkedIn',
        kind: 'Comment',
        sender: 'David Thorne',
        handle: 'David Thorne • CMO',
        post: 'How High-Velocity Teams Ship 30 Posts/Week',
        preview: 'Clean approval pipeline. Do you have role permissions for clients?',
        status: 'Pending',
        prio: 'Normal',
        labels: ['Agency'],
      },
      {
        id: 'conv_3',
        plat: 'YouTube',
        kind: 'Comment',
        sender: 'Karan Verma',
        handle: '@karanv_digital',
        post: 'YouTube Tutorial: 2027 Content Calendar Setup',
        preview: 'Great walkthrough! Can we import bulk CSV schedules?',
        status: 'Replied',
        prio: 'Normal',
        labels: ['Tutorial'],
      },
    ];
    for (const c of convs) {
      db.prepare(
        `INSERT INTO inbox_conversations (id, workspace_id, platform, kind, sender_name, sender_handle, post_title, preview_text, status, priority, labels_json, is_sample_data, api_supported)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)`
      ).run(c.id, workspaceId, c.plat, c.kind, c.sender, c.handle, c.post, c.preview, c.status, c.prio, JSON.stringify(c.labels));

      db.prepare(
        `INSERT INTO inbox_messages (id, conversation_id, sender_type, sender_name, body) VALUES (?, ?, 'customer', ?, ?)`
      ).run(`msg_${c.id}_1`, c.id, c.sender, c.preview);
    }

    db.prepare(
      `INSERT INTO saved_replies (id, workspace_id, title, category, body) VALUES
       ('sr_1', ?, 'Multi-Brand Workspace Info', 'Product', 'Yes! SocialFlow AI lets agencies manage separate workspaces, calendars, and brand voices for each client.'),
       ('sr_2', ?, 'CSV Bulk Scheduling Info', 'Support', 'You can download our CSV template right inside the Bulk Scheduler tab and import dozens of posts in seconds.')`
    ).run(workspaceId, workspaceId);
  }

  const existingListen = db
    .prepare(`SELECT id FROM listening_monitors WHERE workspace_id = ? LIMIT 1`)
    .get(workspaceId);
  if (!existingListen) {
    db.prepare(
      `INSERT INTO listening_monitors (id, workspace_id, keyword, kind) VALUES
       ('mon_1', ?, 'SocialFlow AI', 'Brand'),
       ('mon_2', ?, '#ContentCalendar', 'Hashtag'),
       ('mon_3', ?, 'Buffer vs Later', 'Competitor')`
    ).run(workspaceId, workspaceId, workspaceId);

    db.prepare(
      `INSERT INTO listening_mentions (id, workspace_id, monitor_id, platform, author_handle, content, sentiment, is_alert, is_sample_data) VALUES
       ('men_1', ?, 'mon_1', 'X', '@growth_ananya', 'Moved our 6-client editorial schedule into SocialFlow AI — approval queues feel effortless.', 'Positive', 1, 1),
       ('men_2', ?, 'mon_2', 'LinkedIn', 'Rajesh Patel', 'Looking for an AI #ContentCalendar that supports Hinglish scripts for Indian D2C brands.', 'Neutral', 0, 1),
       ('men_3', ?, 'mon_3', 'Threads', '@studio_k', 'Comparing Buffer vs Later for visual Instagram grid planning this quarter.', 'Neutral', 0, 1)`
    ).run(workspaceId, workspaceId, workspaceId);
  }

  const existingAuto = db
    .prepare(`SELECT id FROM automations WHERE workspace_id = ? LIMIT 1`)
    .get(workspaceId);
  if (!existingAuto) {
    db.prepare(
      `INSERT INTO automations (id, workspace_id, name, trigger_event, condition_expr, action_type, is_enabled, run_count) VALUES
       ('auto_1', ?, 'Pending Approval Reminder', 'Post moved to In Review', 'Unreviewed > 24h', 'Notify Workspace Managers', 1, 12),
       ('auto_2', ?, 'Evergreen LinkedIn Queue', 'Queue slot becomes empty', 'Approved evergreen tag exists', 'Auto-fill next queue slot', 1, 7),
       ('auto_3', ?, 'Failed Publish Alert', 'Publishing attempt fails', 'Always', 'Send high-priority alert', 1, 0)`
    ).run(workspaceId, workspaceId, workspaceId);
  }

  const existingTask = db
    .prepare(`SELECT id FROM team_tasks WHERE workspace_id = ? LIMIT 1`)
    .get(workspaceId);
  if (!existingTask) {
    const due = new Date();
    due.setDate(due.getDate() + 2);
    db.prepare(
      `INSERT INTO team_tasks (id, workspace_id, post_id, assignee_id, assignee_name, title, due_date, priority, status) VALUES
       ('tsk_1', ?, 'post_demo_3', 'tm_demo_2', 'Priya Nair', 'Review Hinglish Reel script & approve', ?, 'High', 'Open'),
       ('tsk_2', ?, 'post_demo_5', 'tm_demo_3', 'Rohan Kapoor', 'Upload YouTube thumbnail & chapter timestamps', ?, 'Medium', 'In Progress')`
    ).run(workspaceId, due.toISOString().slice(0, 10), workspaceId, due.toISOString().slice(0, 10));
  }

  const existingLog = db
    .prepare(`SELECT id FROM activity_logs WHERE workspace_id = ? LIMIT 1`)
    .get(workspaceId);
  if (!existingLog) {
    logActivity(workspaceId, 'Anjali Khatri', 'Initialized Workspace', 'Workspace', 'SocialFlow Studio');
    logActivity(workspaceId, 'Rohan Kapoor', 'Submitted for Review', 'Post', 'Behind the Scenes: Gemini Hook Generator');
    logActivity(workspaceId, 'Priya Nair', 'Approved Post', 'Post', 'How High-Velocity Teams Ship 30 Posts/Week');
  }

  seedEnterprisePlatform();

  // Ensure userId is referenced cleanly
  void userId;
}
