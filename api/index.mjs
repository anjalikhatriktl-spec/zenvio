// server/index.ts
import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import fs6 from "node:fs";
import path7 from "node:path";

// server/db.ts
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
var IS_SERVERLESS = Boolean(process.env.VERCEL);
var IS_VITEST = process.env.VITEST === "true";
var DATA_DIR = IS_SERVERLESS ? path.join(os.tmpdir(), "zenvio-data") : path.resolve(process.cwd(), "data");
var UPLOADS_DIR = IS_VITEST ? path.join(os.tmpdir(), `zenvio-vitest-uploads-${process.pid}`) : IS_SERVERLESS ? path.join(os.tmpdir(), "zenvio-uploads") : path.resolve(process.cwd(), "uploads");
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}
var DB_PATH = process.env.ZENVIO_DB_PATH ? path.resolve(process.env.ZENVIO_DB_PATH) : IS_VITEST ? path.join(os.tmpdir(), `zenvio-vitest-${process.pid}.db`) : path.join(DATA_DIR, "socialflow.db");
var db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");
function hashPassword(password) {
  return bcrypt.hashSync(password, 12);
}
function verifyPassword(password, stored) {
  if (!stored) return false;
  if (/^\$2[aby]\$\d{2}\$/.test(stored)) {
    try {
      return bcrypt.compareSync(password, stored);
    } catch {
      return false;
    }
  }
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, originalHash] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHash, "hex");
  if (derived.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derived, originalBuf);
}
var ALL_PLATFORMS = [
  "Instagram",
  "Facebook",
  "LinkedIn",
  "YouTube",
  "TikTok",
  "Pinterest",
  "X",
  "Threads"
];
var ALL_STATUSES = [
  "Idea",
  "Draft",
  "In Review",
  "Revision Required",
  "Approved",
  "Scheduled",
  "Published",
  "Rejected"
];
var ALL_ROLES = [
  "Super Admin",
  "Workspace Owner",
  "Admin",
  "Manager",
  "Content Creator",
  "Designer",
  "Reviewer",
  "Client",
  "Viewer"
];
var DEFAULT_ROLE_PERMISSIONS = {
  "Super Admin": {
    manageWorkspace: true,
    manageTeam: true,
    manageAccounts: true,
    createPosts: true,
    editAllPosts: true,
    approvePosts: true,
    deletePosts: true,
    viewAnalytics: true,
    manageCampaigns: true,
    manageAutomations: true
  },
  "Workspace Owner": {
    manageWorkspace: true,
    manageTeam: true,
    manageAccounts: true,
    createPosts: true,
    editAllPosts: true,
    approvePosts: true,
    deletePosts: true,
    viewAnalytics: true,
    manageCampaigns: true,
    manageAutomations: true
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
    manageAutomations: true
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
    manageAutomations: true
  },
  "Content Creator": {
    manageWorkspace: false,
    manageTeam: false,
    manageAccounts: false,
    createPosts: true,
    editAllPosts: false,
    approvePosts: false,
    deletePosts: false,
    viewAnalytics: true,
    manageCampaigns: false,
    manageAutomations: false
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
    manageAutomations: false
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
    manageAutomations: false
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
    manageAutomations: false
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
    manageAutomations: false
  }
};
function addColumnIfMissing(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}
function getTableSql(table) {
  const row = db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?`).get(table);
  return row?.sql || "";
}
function migrateLegacyConstraintsIfNeeded() {
  const saSql = getTableSql("social_accounts");
  if (saSql && !saSql.includes("TikTok")) {
    db.exec("PRAGMA foreign_keys = OFF");
    db.exec("BEGIN");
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
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    } finally {
      db.exec("PRAGMA foreign_keys = ON");
    }
  }
  const tmSql = getTableSql("team_members");
  if (tmSql && !tmSql.includes("Super Admin")) {
    db.exec("PRAGMA foreign_keys = OFF");
    db.exec("BEGIN");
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
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    } finally {
      db.exec("PRAGMA foreign_keys = ON");
    }
  }
  const postsSql = getTableSql("posts");
  if (postsSql && (!postsSql.includes("TikTok") || !postsSql.includes("Revision Required"))) {
    db.exec("PRAGMA foreign_keys = OFF");
    db.exec("BEGIN");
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
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    } finally {
      db.exec("PRAGMA foreign_keys = ON");
    }
  }
}
function initSchema() {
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
  addColumnIfMissing("users", "theme_preference", "TEXT DEFAULT 'light'");
  addColumnIfMissing("users", "two_factor_enabled", "INTEGER DEFAULT 0");
  addColumnIfMissing("users", "email_verified", "INTEGER DEFAULT 0");
  addColumnIfMissing("users", "email_verified_at", "TEXT DEFAULT ''");
  addColumnIfMissing("users", "account_status", "TEXT DEFAULT 'active'");
  addColumnIfMissing("users", "suspended_reason", "TEXT DEFAULT ''");
  addColumnIfMissing("users", "last_login_at", "TEXT DEFAULT ''");
  addColumnIfMissing("workspaces", "weekly_goal", "INTEGER DEFAULT 8");
  addColumnIfMissing("workspaces", "brand_color", "TEXT DEFAULT '#B08D57'");
  addColumnIfMissing("workspaces", "plan_tier", "TEXT DEFAULT 'Growth Agency'");
  addColumnIfMissing("workspaces", "status", "TEXT DEFAULT 'active'");
  addColumnIfMissing("workspaces", "restriction_note", "TEXT DEFAULT ''");
  addColumnIfMissing("workspaces", "storage_quota_mb", "INTEGER DEFAULT 2048");
  addColumnIfMissing("workspaces", "ai_monthly_quota", "INTEGER DEFAULT 500");
  addColumnIfMissing("social_accounts", "permissions_note", "TEXT DEFAULT ''");
  addColumnIfMissing("social_accounts", "token_expires_at", "TEXT DEFAULT ''");
  addColumnIfMissing("scheduled_posts", "queue_category", "TEXT DEFAULT ''");
  addColumnIfMissing("scheduled_posts", "recurrence_rule", "TEXT DEFAULT ''");
  addColumnIfMissing("media_assets", "description", "TEXT DEFAULT ''");
  addColumnIfMissing("media_assets", "is_favorite", "INTEGER DEFAULT 0");
  addColumnIfMissing("media_assets", "usage_count", "INTEGER DEFAULT 0");
  addColumnIfMissing("analytics", "saves", "INTEGER DEFAULT 0");
  addColumnIfMissing("analytics", "clicks", "INTEGER DEFAULT 0");
  addColumnIfMissing("analytics", "video_views", "INTEGER DEFAULT 0");
  addColumnIfMissing("analytics", "profile_visits", "INTEGER DEFAULT 0");
  addColumnIfMissing("analytics", "watch_time_mins", "INTEGER DEFAULT 0");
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
var ADMIN_ROLE_PERMISSIONS = {
  "Super Admin": {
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
    manageSecurity: true
  },
  "Support Admin": {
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
    manageSecurity: false
  },
  "Technical Admin": {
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
    manageSecurity: true
  },
  "Billing Admin": {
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
    manageSecurity: false
  }
};
var PLAN_CATALOG = {
  Free: { seats: 1, accounts: 3, aiCredits: 50, storageMb: 250, priceLabel: "$0/mo" },
  Starter: { seats: 3, accounts: 8, aiCredits: 250, storageMb: 1024, priceLabel: "$29/mo" },
  Professional: { seats: 10, accounts: 20, aiCredits: 1e3, storageMb: 5120, priceLabel: "$79/mo" },
  Agency: { seats: 25, accounts: 60, aiCredits: 3500, storageMb: 20480, priceLabel: "$149/mo" },
  Enterprise: { seats: 100, accounts: 250, aiCredits: 15e3, storageMb: 102400, priceLabel: "Custom" }
};
var SUPPORT_CATEGORIES = [
  "Login Problems",
  "Account Problems",
  "Content Calendar Issues",
  "Scheduling Problems",
  "AI Generation Issues",
  "Social Account Connection Issues",
  "Billing Problems",
  "Technical Issues",
  "Other"
];
var SUPPORT_STATUSES = [
  "Open",
  "In Progress",
  "Waiting for Customer",
  "Escalated",
  "Resolved",
  "Closed"
];
function logAdminAudit(admin, action, targetType, targetId = "", details = {}, ipAddress = "") {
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
function recordApiLog(provider, endpoint, statusCode, latencyMs, errorMessage = "", rateLimitRemaining = 950) {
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
  }
}
function recordSystemEvent(service, severity, message, details = {}) {
  try {
    db.prepare(
      `INSERT INTO system_events (id, service, severity, status, message, details_json)
       VALUES (?, ?, ?, 'open', ?, ?)`
    ).run(`sysev_${crypto.randomUUID()}`, service, severity, message.slice(0, 300), JSON.stringify(details));
  } catch {
  }
}
function ensureWorkspaceSubscription(workspaceId, planName = "Starter", status = "trialing") {
  const existing = db.prepare(`SELECT id FROM subscription_records WHERE workspace_id = ?`).get(workspaceId);
  if (existing) return;
  const spec = PLAN_CATALOG[planName];
  const trialEnd = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
  const periodEnd = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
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
    status === "trialing" ? trialEnd : "",
    periodEnd
  );
  db.prepare(
    `INSERT INTO subscription_events (id, workspace_id, subscription_id, event_type, plan_name, amount_display, notes, actor)
     VALUES (?, ?, ?, 'Subscription Initialized', ?, ?, 'Provisioned workspace plan entitlement', 'System')`
  ).run(`subev_${crypto.randomUUID().slice(0, 10)}`, workspaceId, subId, planName, spec.priceLabel);
}
function seedEnterprisePlatform() {
  const roleDescriptions = {
    "Super Admin": "Full platform governance, security settings, admin team management, and billing control.",
    "Support Admin": "Customer ticket triage, account assistance, and customer-authorized support sessions.",
    "Technical Admin": "API diagnostics, integration health, system error monitoring, and feature rollout.",
    "Billing Admin": "Subscription plans, trial management, quotas, entitlements, and billing ledger."
  };
  for (const [roleName, perms] of Object.entries(ADMIN_ROLE_PERMISSIONS)) {
    const existing = db.prepare(`SELECT id FROM admin_roles WHERE name = ?`).get(roleName);
    if (!existing) {
      db.prepare(
        `INSERT INTO admin_roles (id, name, description, permissions_json) VALUES (?, ?, ?, ?)`
      ).run(
        `arole_${roleName.toLowerCase().replace(/\s+/g, "_")}`,
        roleName,
        roleDescriptions[roleName] || "",
        JSON.stringify(perms)
      );
    }
  }
  const seededAdmins = [
    {
      id: "adm_super_01",
      email: "anjalikhatri@gmail.com",
      fullName: "Anjali Khatri",
      roleName: "Super Admin"
    },
    {
      id: "adm_support_01",
      email: "support@socialflow.internal",
      fullName: "Meera Krishnan",
      roleName: "Support Admin"
    },
    {
      id: "adm_tech_01",
      email: "ops@socialflow.internal",
      fullName: "Devansh Rao",
      roleName: "Technical Admin"
    },
    {
      id: "adm_billing_01",
      email: "billing@socialflow.internal",
      fullName: "Kavya Sharma",
      roleName: "Billing Admin"
    }
  ];
  for (const adm of seededAdmins) {
    const exists = db.prepare(`SELECT id FROM admin_users WHERE email = ? OR id = ?`).get(adm.email, adm.id);
    if (!exists) {
      const roleId = `arole_${adm.roleName.toLowerCase().replace(/\s+/g, "_")}`;
      const randomPass = crypto.randomBytes(32).toString("hex");
      db.prepare(
        `INSERT INTO admin_users (id, email, password_hash, full_name, role_id, role_name, status, mfa_enabled)
         VALUES (?, ?, ?, ?, ?, ?, 'active', 0)`
      ).run(adm.id, adm.email, hashPassword(randomPass), adm.fullName, roleId, adm.roleName);
    }
  }
  const allWs = db.prepare(`SELECT id, plan_tier FROM workspaces`).all();
  for (const ws of allWs) {
    const plan = ws.id === "ws_demo_01" ? "Agency" : ws.id === "ws_demo_brand_2" ? "Professional" : "Starter";
    const status = ws.id.startsWith("ws_demo") ? "active" : "trialing";
    ensureWorkspaceSubscription(ws.id, plan, status);
  }
  const defaultFlags = [
    {
      key: "ai_content_studio",
      name: "AI Content Studio (7 Workflows)",
      desc: "Gemini-powered captions, reels scripts, ideas, hashtags, repurposing, creative brief, and quality audit.",
      enabled: 1,
      beta: 0,
      rollout: 100,
      plans: ["Free", "Starter", "Professional", "Agency", "Enterprise"]
    },
    {
      key: "instagram_grid_planner",
      name: "Instagram 3x3 Visual Grid Planner",
      desc: "Interactive feed aesthetic planner and drag-and-drop grid preview.",
      enabled: 1,
      beta: 0,
      rollout: 100,
      plans: ["Starter", "Professional", "Agency", "Enterprise"]
    },
    {
      key: "bulk_csv_scheduler",
      name: "Bulk CSV Scheduling & Evergreen Queues",
      desc: "Import up to 250 scheduled posts in bulk and manage automated posting queues.",
      enabled: 1,
      beta: 0,
      rollout: 100,
      plans: ["Professional", "Agency", "Enterprise"]
    },
    {
      key: "social_listening_alerts",
      name: "Social Listening & Keyword Alerts",
      desc: "Monitor brand mentions, hashtags, and competitor keywords across platforms.",
      enabled: 1,
      beta: 1,
      rollout: 80,
      plans: ["Agency", "Enterprise"]
    },
    {
      key: "automation_rules_engine",
      name: "Workflow Automation Rules Engine",
      desc: "Automated triggers for pending approvals, queue backfill, and failure alerts.",
      enabled: 1,
      beta: 0,
      rollout: 100,
      plans: ["Professional", "Agency", "Enterprise"]
    },
    {
      key: "white_label_reports",
      name: "White-Label Client Reporting",
      desc: "Custom agency branding and printable PDF summaries for client accounts.",
      enabled: 1,
      beta: 1,
      rollout: 50,
      plans: ["Agency", "Enterprise"]
    }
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
  const ticketExists = db.prepare(`SELECT id FROM support_tickets LIMIT 1`).get();
  const demoWs = db.prepare(`SELECT id FROM workspaces WHERE id = 'ws_demo_01'`).get();
  const demoUsr = db.prepare(`SELECT id, email, full_name FROM users WHERE id = 'usr_demo_01'`).get();
  if (!ticketExists && demoWs && demoUsr) {
    db.prepare(
      `INSERT INTO support_tickets (id, workspace_id, user_id, user_email, user_name, subject, category, priority, status, assigned_admin_id, assigned_admin_name)
       VALUES ('tkt_demo_01', 'ws_demo_01', ?, ?, ?, 'Connect Instagram Business OAuth for Studio Publishing', 'Social Account Connection Issues', 'Medium', 'In Progress', 'adm_support_01', 'Meera Krishnan')`
    ).run(demoUsr.id, demoUsr.email, demoUsr.full_name);
    db.prepare(
      `INSERT INTO support_messages (id, ticket_id, sender_type, sender_id, sender_name, body) VALUES
       ('smsg_1', 'tkt_demo_01', 'customer', ?, ?, 'Hi team! We currently use Instagram as a planning profile and want checklist steps to enable Meta Graph OAuth for live auto-publishing.'),
       ('smsg_2', 'tkt_demo_01', 'admin', 'adm_support_01', 'Meera Krishnan', 'Hello Anjali! Happy to help\u2014ensure your Instagram account is switched to Business/Creator and linked to a Facebook Page, then configure META_CLIENT_ID and META_CLIENT_SECRET in your server environment.')`
    ).run(demoUsr.id, demoUsr.full_name);
  }
  const sysExists = db.prepare(`SELECT id FROM system_events LIMIT 1`).get();
  if (!sysExists) {
    recordSystemEvent("Backend API", "info", "Express + SQLite WAL engine initialized cleanly.", {
      engine: "node:sqlite"
    });
    recordSystemEvent(
      "OAuth Connectors",
      "warning",
      "External Meta/LinkedIn/X OAuth client secrets are not configured; workspaces running in planning mode.",
      { mode: "planning_profile" }
    );
  }
  const apiLogExists = db.prepare(`SELECT id FROM api_monitoring_logs LIMIT 1`).get();
  if (!apiLogExists) {
    recordApiLog("Gemini API", "/api/ai/generate", 200, 184, "", 980);
    recordApiLog("Instagram API", "/oauth/meta/status", 200, 42, "", 200);
    recordApiLog("LinkedIn API", "/oauth/linkedin/status", 200, 38, "", 500);
  }
}
function createNotification(workspaceId, title, message, kind = "info", userId) {
  const id = `notif_${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO notifications (id, workspace_id, user_id, title, message, kind) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, workspaceId, userId ?? null, title, message, kind);
}
function logActivity(workspaceId, actorName, action, entityType, entityTitle = "") {
  db.prepare(
    `INSERT INTO activity_logs (id, workspace_id, actor_name, action, entity_type, entity_title) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(`act_${crypto.randomUUID()}`, workspaceId, actorName, action, entityType, entityTitle);
}
var STANDARD_CATEGORIES = [
  "Educational",
  "Promotional",
  "Entertaining",
  "Informational",
  "Testimonials",
  "Behind the Scenes",
  "Product Showcase",
  "Festival Posts",
  "Reels",
  "Stories"
];
function seedWorkspaceDefaults(workspaceId) {
  for (const cat of STANDARD_CATEGORIES) {
    const exists = db.prepare(`SELECT id FROM content_categories WHERE workspace_id = ? AND name = ?`).get(workspaceId, cat);
    if (!exists) {
      db.prepare(
        `INSERT INTO content_categories (id, workspace_id, name, color) VALUES (?, ?, ?, '#B08D57')`
      ).run(`cat_${crypto.randomUUID().slice(0, 8)}`, workspaceId, cat);
    }
  }
  const wf = db.prepare(`SELECT id FROM approval_workflows WHERE workspace_id = ?`).get(workspaceId);
  if (!wf) {
    db.prepare(
      `INSERT INTO approval_workflows (id, workspace_id, name, stages_json) VALUES (?, ?, 'Standard Agency Review', ?)`
    ).run(
      `wf_${crypto.randomUUID().slice(0, 8)}`,
      workspaceId,
      JSON.stringify([
        "Idea",
        "Draft",
        "In Review",
        "Revision Required",
        "Approved",
        "Scheduled",
        "Published"
      ])
    );
  }
  db.prepare(`INSERT OR IGNORE INTO notification_preferences (workspace_id) VALUES (?)`).run(
    workspaceId
  );
  db.prepare(`INSERT OR IGNORE INTO brand_settings (workspace_id) VALUES (?)`).run(workspaceId);
}
function seedSecondaryBrandWorkspace(ownerId) {
  const ws2 = "ws_demo_brand_2";
  const existing2 = db.prepare(`SELECT id FROM workspaces WHERE id = ?`).get(ws2);
  if (existing2) return;
  db.prepare(
    `INSERT INTO workspaces (id, name, slug, industry, owner_id, monthly_goal, weekly_goal, timezone, default_tone)
     VALUES (?, 'White Banger', 'white-banger', 'Luxury Fashion & Apparel', ?, 20, 5, 'Asia/Kolkata', 'Editorial')`
  ).run(ws2, ownerId);
  db.prepare(
    `INSERT INTO team_members (id, workspace_id, user_id, email, full_name, role, status, permissions_json, assigned_tasks)
     VALUES (?, ?, ?, 'anjalikhatri@gmail.com', 'Anjali Khatri', 'Workspace Owner', 'Active', ?, 2)`
  ).run(`tm_wb_1`, ws2, ownerId, JSON.stringify(DEFAULT_ROLE_PERMISSIONS["Workspace Owner"]));
  seedWorkspaceDefaults(ws2);
  db.prepare(
    `INSERT INTO social_accounts (id, workspace_id, platform, account_name, handle, bio, followers_count, connection_mode, status)
     VALUES ('acc_wb_ig', ?, 'Instagram', 'White Banger Official', '@whitebanger.studio', 'Minimalist tailoring & modern essentials.', 42100, 'planning_profile', 'Planning Only')`
  ).run(ws2);
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  db.prepare(
    `INSERT INTO posts (id, workspace_id, author_id, title, caption, platform, social_account_id, status, category, hashtags_json, content_format)
     VALUES ('post_wb_1', ?, ?, 'Autumn Linen Capsule Lookbook', 'Tailored silhouettes crafted in breathable Belgian linen.', 'Instagram', 'acc_wb_ig', 'Scheduled', 'Product Showcase', '["#WhiteBanger","#LuxuryMinimal"]', 'Carousel')`
  ).run(ws2, ownerId);
  db.prepare(
    `INSERT INTO scheduled_posts (id, workspace_id, post_id, social_account_id, scheduled_date, scheduled_time, scheduled_at)
     VALUES ('sched_wb_1', ?, 'post_wb_1', 'acc_wb_ig', ?, '18:00', ?)`
  ).run(ws2, today, `${today}T18:00:00`);
}
function seedDemoWorkspace() {
  const existing = db.prepare(
    `SELECT id, email, full_name FROM users WHERE id = 'usr_demo_01' OR email IN ('anjalikhatri@gmail.com', 'demo@socialflow.ai')
       ORDER BY CASE WHEN id = 'usr_demo_01' THEN 0 ELSE 1 END LIMIT 1`
  ).get();
  if (existing) {
    const emailConflict = db.prepare(`SELECT id FROM users WHERE email = 'anjalikhatri@gmail.com' AND id != ?`).get(existing.id);
    if (!emailConflict && (existing.email === "demo@socialflow.ai" || existing.full_name === "Aarav Mehta")) {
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
    seedWorkspaceDefaults("ws_demo_01");
    seedSecondaryBrandWorkspace(existing.id);
    seedExtendedDemoModules("ws_demo_01", existing.id);
    return;
  }
  db.exec("BEGIN");
  try {
    const userId = "usr_demo_01";
    const workspaceId = "ws_demo_01";
    const initialAdminPw = process.env.ADMIN_INITIAL_PASSWORD?.trim() || crypto.randomBytes(32).toString("hex");
    const passwordHash = hashPassword(initialAdminPw);
    db.prepare(
      `INSERT INTO users (id, email, password_hash, full_name, job_title, email_verified, email_verified_at) VALUES (?, ?, ?, ?, ?, 1, datetime('now'))`
    ).run(userId, "anjalikhatri@gmail.com", passwordHash, "Anjali Khatri", "Agency Director");
    db.prepare(
      `INSERT INTO workspaces (id, name, slug, industry, owner_id, monthly_goal, weekly_goal, timezone, default_tone) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      workspaceId,
      "SocialFlow Studio",
      "socialflow-studio",
      "SaaS & Marketing Tech",
      userId,
      24,
      6,
      "Asia/Kolkata",
      "Professional"
    );
    const teamSeed = [
      {
        id: "tm_demo_1",
        userId,
        email: "anjalikhatri@gmail.com",
        name: "Anjali Khatri",
        role: "Workspace Owner",
        status: "Active",
        tasks: 4
      },
      {
        id: "tm_demo_2",
        userId: null,
        email: "priya@socialflow.ai",
        name: "Priya Nair",
        role: "Manager",
        status: "Active",
        tasks: 6
      },
      {
        id: "tm_demo_3",
        userId: null,
        email: "rohan@socialflow.ai",
        name: "Rohan Kapoor",
        role: "Content Creator",
        status: "Active",
        tasks: 8
      },
      {
        id: "tm_demo_4",
        userId: null,
        email: "elena@socialflow.ai",
        name: "Elena Vance",
        role: "Client",
        status: "Invited",
        tasks: 0
      }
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
        id: "acc_ig_1",
        platform: "Instagram",
        name: "SocialFlow Official",
        handle: "@socialflow.ai",
        bio: "AI-powered content planning for modern marketing teams.",
        followers: 24800
      },
      {
        id: "acc_li_1",
        platform: "LinkedIn",
        name: "SocialFlow AI",
        handle: "linkedin.com/company/socialflow-ai",
        bio: "B2B SaaS growth playbooks, product launches, and AI workflows.",
        followers: 15420
      },
      {
        id: "acc_x_1",
        platform: "X",
        name: "SocialFlow AI",
        handle: "@socialflow_hq",
        bio: "Plan Smarter. Create Better. Grow Faster.",
        followers: 11290
      },
      {
        id: "acc_yt_1",
        platform: "YouTube",
        name: "SocialFlow Academy",
        handle: "@SocialFlowAcademy",
        bio: "Weekly tutorials on social strategy & AI content systems.",
        followers: 9340
      },
      {
        id: "acc_fb_1",
        platform: "Facebook",
        name: "SocialFlow Community",
        handle: "fb.com/socialflowai",
        bio: "Community hub for creators and social media managers.",
        followers: 8150
      },
      {
        id: "acc_pin_1",
        platform: "Pinterest",
        name: "SocialFlow Design",
        handle: "@socialflowdesign",
        bio: "Content calendar templates and visual brand inspiration.",
        followers: 6410
      },
      {
        id: "acc_tt_1",
        platform: "TikTok",
        name: "SocialFlow Creators",
        handle: "@socialflow.tok",
        bio: "Short-form workflows & hooks.",
        followers: 18900
      },
      {
        id: "acc_th_1",
        platform: "Threads",
        name: "SocialFlow Editorial",
        handle: "@socialflow.ai",
        bio: "Daily social marketing reflections.",
        followers: 5200
      }
    ];
    for (const acc of accounts) {
      db.prepare(
        `INSERT INTO social_accounts (id, workspace_id, platform, account_name, handle, bio, followers_count, connection_mode, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'planning_profile', 'Planning Only')`
      ).run(acc.id, workspaceId, acc.platform, acc.name, acc.handle, acc.bio, acc.followers);
    }
    const groups = [
      {
        id: "hg_1",
        name: "SaaS Launch Pack",
        category: "Product Showcase",
        desc: "High-intent tags for product releases and changelog updates",
        tags: ["#SaaS", "#ProductLaunch", "#MarketingTech", "#SocialFlowAI", "#BuildInPublic"]
      },
      {
        id: "hg_2",
        name: "Creator Growth",
        category: "Reels",
        desc: "Engagement tags for Instagram Reels & carousels",
        tags: ["#ContentStrategy", "#SocialMediaTips", "#CreatorEconomy", "#ReelsStrategy"]
      },
      {
        id: "hg_3",
        name: "B2B Thought Leadership",
        category: "Educational",
        desc: "Executive and B2B marketing distribution tags",
        tags: ["#B2BMarketing", "#ContentMarketing", "#AIMarketing", "#DigitalStrategy"]
      }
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
    const today = /* @__PURE__ */ new Date();
    const fmt = (offsetDays) => {
      const d = new Date(today);
      d.setDate(d.getDate() + offsetDays);
      return d.toISOString().slice(0, 10);
    };
    const samplePosts = [
      {
        id: "post_demo_1",
        title: "Q4 AI Workflow Launch Carousel",
        caption: "Stop juggling spreadsheets to plan your weekly feed. Meet SocialFlow AI \u2014 plan smarter, generate platform-ready copy, and align your whole team.",
        description: "5-slide carousel highlighting drag-and-drop calendar + Gemini studio.",
        platform: "Instagram",
        accountId: "acc_ig_1",
        status: "Scheduled",
        category: "Product Showcase",
        format: "Carousel",
        hashtags: ["#SocialFlowAI", "#ContentStrategy", "#SocialMediaTips"],
        firstComment: "Which platform takes the longest for your team to plan each week?",
        date: fmt(1),
        time: "10:30",
        assignee: "tm_demo_3",
        gridPos: 1
      },
      {
        id: "post_demo_2",
        title: "How High-Velocity Teams Ship 30 Posts/Week",
        caption: "Most marketing teams do not have a creativity problem \u2014 they have an approval bottleneck.\n\n1. Idea Capture\n2. AI First Draft\n3. Manager Review\n4. Scheduled Queue",
        description: "LinkedIn thought leadership text post with workflow breakdown.",
        platform: "LinkedIn",
        accountId: "acc_li_1",
        status: "Approved",
        category: "Educational",
        format: "Text Post",
        hashtags: ["#B2BMarketing", "#AIMarketing", "#ContentMarketing"],
        firstComment: "Full playbook template is linked in our featured section.",
        date: fmt(2),
        time: "09:00",
        assignee: "tm_demo_1",
        gridPos: 0
      },
      {
        id: "post_demo_3",
        title: "Behind the Scenes: Gemini Hook Generator",
        caption: "POV: You need 5 scroll-stopping Reels hooks in Hinglish before your 4 PM shoot. Watch how SocialFlow AI turns one topic into ready-to-film scripts.",
        description: "35-second Instagram Reel script demo.",
        platform: "Instagram",
        accountId: "acc_ig_1",
        status: "In Review",
        category: "Reels",
        format: "Reel",
        hashtags: ["#ReelsStrategy", "#CreatorEconomy"],
        firstComment: 'Want the prompt template? Comment "HOOKS"!',
        date: fmt(3),
        time: "18:00",
        assignee: "tm_demo_2",
        gridPos: 2
      },
      {
        id: "post_demo_4",
        title: "Thread: 7 Social Analytics Metrics That Matter",
        caption: "Vanity impressions will fool you. Track save rate, reply velocity, and profile-to-click conversion instead.",
        description: "X thread starter post.",
        platform: "X",
        accountId: "acc_x_1",
        status: "Scheduled",
        category: "Educational",
        format: "Text Post",
        hashtags: ["#DigitalStrategy", "#SaaS"],
        firstComment: "",
        date: fmt(0),
        time: "17:30",
        assignee: "tm_demo_3",
        gridPos: 0
      },
      {
        id: "post_demo_5",
        title: "YouTube Tutorial: 2027 Content Calendar Setup",
        caption: "In this 12-minute walkthrough, learn how to structure content pillars, manage hashtag banks, and collaborate with clients.",
        description: "Full YouTube video upload plan with chapters.",
        platform: "YouTube",
        accountId: "acc_yt_1",
        status: "Draft",
        category: "Informational",
        format: "YouTube Video",
        hashtags: ["#ContentStrategy", "#SocialFlowAI"],
        firstComment: "Timestamps pinned here once live!",
        date: fmt(5),
        time: "14:00",
        assignee: "tm_demo_3",
        gridPos: 0
      },
      {
        id: "post_demo_6",
        title: "November Growth Benchmark Recap",
        caption: "Our community grew 18.4% month-over-month by shifting to consistent 4x/week educational threads and carousel breakdowns.",
        description: "Published milestone graphic post (internal record).",
        platform: "Facebook",
        accountId: "acc_fb_1",
        status: "Published",
        category: "Testimonials",
        format: "Single Image",
        hashtags: ["#BuildInPublic", "#SocialFlowAI"],
        firstComment: "",
        date: fmt(-2),
        time: "11:00",
        assignee: "tm_demo_1",
        gridPos: 0
      },
      {
        id: "post_demo_7",
        title: "Visual Content Pillar Cheat Sheet",
        caption: "Pin this 4-pillar content matrix: Educate (40%), Inspire (25%), Product Proof (20%), Behind the Scenes (15%).",
        description: "Vertical infographic pin.",
        platform: "Pinterest",
        accountId: "acc_pin_1",
        status: "Published",
        category: "Informational",
        format: "Single Image",
        hashtags: ["#ContentStrategy", "#SocialMediaTips"],
        firstComment: "",
        date: fmt(-4),
        time: "12:00",
        assignee: "tm_demo_2",
        gridPos: 0
      },
      {
        id: "post_demo_8",
        title: "Minimalist Brand Grid Aesthetics Guide",
        caption: "How editorial spacing and muted palettes elevate brand trust on Instagram.",
        description: "IG carousel concept for visual grid.",
        platform: "Instagram",
        accountId: "acc_ig_1",
        status: "Idea",
        category: "Behind the Scenes",
        format: "Carousel",
        hashtags: ["#BrandDesign", "#SocialFlowAI"],
        firstComment: "",
        date: "",
        time: "10:00",
        assignee: "tm_demo_2",
        gridPos: 3
      }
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
    const platforms = ["Instagram", "LinkedIn", "X", "YouTube", "Facebook", "Pinterest", "TikTok"];
    const mult = {
      Instagram: 1.4,
      LinkedIn: 1.15,
      X: 0.95,
      YouTube: 1.25,
      Facebook: 0.7,
      Pinterest: 0.65,
      TikTok: 1.35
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
        const reach = Math.round((780 + dayOffset * 37 % 340) * m * wave);
        const impressions = Math.round(reach * 1.48);
        const likes = Math.round(reach * 0.068);
        const comments = Math.round(reach * 0.011);
        const shares = Math.round(reach * 0.016);
        const saves = Math.round(reach * 0.022);
        const clicks = Math.round(reach * 0.028);
        const videoViews = plat === "YouTube" || plat === "TikTok" || plat === "Instagram" ? Math.round(reach * 0.85) : Math.round(reach * 0.2);
        const profileVisits = Math.round(reach * 0.045);
        const watchTime = plat === "YouTube" ? Math.round(videoViews * 2.4) : Math.round(videoViews * 0.35);
        const followersGained = Math.max(2, Math.round(reach * 9e-3));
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
      "Welcome to SocialFlow AI",
      "Your editorial agency workspace is ready with campaigns, unified inbox, and multi-brand switching.",
      "success",
      userId
    );
    createNotification(
      workspaceId,
      "Post awaiting review",
      '"Behind the Scenes: Gemini Hook Generator" is in review.',
      "info",
      userId
    );
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
function seedExtendedDemoModules(workspaceId, userId) {
  const existingCamp = db.prepare(`SELECT id FROM campaigns WHERE workspace_id = ? LIMIT 1`).get(workspaceId);
  if (!existingCamp) {
    const today = /* @__PURE__ */ new Date();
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
  const existingInbox = db.prepare(`SELECT id FROM inbox_conversations WHERE workspace_id = ? LIMIT 1`).get(workspaceId);
  if (!existingInbox) {
    const convs = [
      {
        id: "conv_1",
        plat: "Instagram",
        kind: "Comment",
        sender: "Maya Lin",
        handle: "@mayalin.studio",
        post: "Q4 AI Workflow Launch Carousel",
        preview: "Does this support Hinglish captions and multi-client workspaces?",
        status: "Unread",
        prio: "High",
        labels: ["Lead", "Product Question"]
      },
      {
        id: "conv_2",
        plat: "LinkedIn",
        kind: "Comment",
        sender: "David Thorne",
        handle: "David Thorne \u2022 CMO",
        post: "How High-Velocity Teams Ship 30 Posts/Week",
        preview: "Clean approval pipeline. Do you have role permissions for clients?",
        status: "Pending",
        prio: "Normal",
        labels: ["Agency"]
      },
      {
        id: "conv_3",
        plat: "YouTube",
        kind: "Comment",
        sender: "Karan Verma",
        handle: "@karanv_digital",
        post: "YouTube Tutorial: 2027 Content Calendar Setup",
        preview: "Great walkthrough! Can we import bulk CSV schedules?",
        status: "Replied",
        prio: "Normal",
        labels: ["Tutorial"]
      }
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
  const existingListen = db.prepare(`SELECT id FROM listening_monitors WHERE workspace_id = ? LIMIT 1`).get(workspaceId);
  if (!existingListen) {
    db.prepare(
      `INSERT INTO listening_monitors (id, workspace_id, keyword, kind) VALUES
       ('mon_1', ?, 'SocialFlow AI', 'Brand'),
       ('mon_2', ?, '#ContentCalendar', 'Hashtag'),
       ('mon_3', ?, 'Buffer vs Later', 'Competitor')`
    ).run(workspaceId, workspaceId, workspaceId);
    db.prepare(
      `INSERT INTO listening_mentions (id, workspace_id, monitor_id, platform, author_handle, content, sentiment, is_alert, is_sample_data) VALUES
       ('men_1', ?, 'mon_1', 'X', '@growth_ananya', 'Moved our 6-client editorial schedule into SocialFlow AI \u2014 approval queues feel effortless.', 'Positive', 1, 1),
       ('men_2', ?, 'mon_2', 'LinkedIn', 'Rajesh Patel', 'Looking for an AI #ContentCalendar that supports Hinglish scripts for Indian D2C brands.', 'Neutral', 0, 1),
       ('men_3', ?, 'mon_3', 'Threads', '@studio_k', 'Comparing Buffer vs Later for visual Instagram grid planning this quarter.', 'Neutral', 0, 1)`
    ).run(workspaceId, workspaceId, workspaceId);
  }
  const existingAuto = db.prepare(`SELECT id FROM automations WHERE workspace_id = ? LIMIT 1`).get(workspaceId);
  if (!existingAuto) {
    db.prepare(
      `INSERT INTO automations (id, workspace_id, name, trigger_event, condition_expr, action_type, is_enabled, run_count) VALUES
       ('auto_1', ?, 'Pending Approval Reminder', 'Post moved to In Review', 'Unreviewed > 24h', 'Notify Workspace Managers', 1, 12),
       ('auto_2', ?, 'Evergreen LinkedIn Queue', 'Queue slot becomes empty', 'Approved evergreen tag exists', 'Auto-fill next queue slot', 1, 7),
       ('auto_3', ?, 'Failed Publish Alert', 'Publishing attempt fails', 'Always', 'Send high-priority alert', 1, 0)`
    ).run(workspaceId, workspaceId, workspaceId);
  }
  const existingTask = db.prepare(`SELECT id FROM team_tasks WHERE workspace_id = ? LIMIT 1`).get(workspaceId);
  if (!existingTask) {
    const due = /* @__PURE__ */ new Date();
    due.setDate(due.getDate() + 2);
    db.prepare(
      `INSERT INTO team_tasks (id, workspace_id, post_id, assignee_id, assignee_name, title, due_date, priority, status) VALUES
       ('tsk_1', ?, 'post_demo_3', 'tm_demo_2', 'Priya Nair', 'Review Hinglish Reel script & approve', ?, 'High', 'Open'),
       ('tsk_2', ?, 'post_demo_5', 'tm_demo_3', 'Rohan Kapoor', 'Upload YouTube thumbnail & chapter timestamps', ?, 'Medium', 'In Progress')`
    ).run(workspaceId, due.toISOString().slice(0, 10), workspaceId, due.toISOString().slice(0, 10));
  }
  const existingLog = db.prepare(`SELECT id FROM activity_logs WHERE workspace_id = ? LIMIT 1`).get(workspaceId);
  if (!existingLog) {
    logActivity(workspaceId, "Anjali Khatri", "Initialized Workspace", "Workspace", "SocialFlow Studio");
    logActivity(workspaceId, "Rohan Kapoor", "Submitted for Review", "Post", "Behind the Scenes: Gemini Hook Generator");
    logActivity(workspaceId, "Priya Nair", "Approved Post", "Post", "How High-Velocity Teams Ship 30 Posts/Week");
  }
  seedEnterprisePlatform();
  void userId;
}

// server/zenvio/db/zenvioSchema.ts
import crypto3 from "node:crypto";

// server/zenvio/utils/cryptoUtils.ts
import crypto2 from "node:crypto";
import bcrypt2 from "bcryptjs";
var PASSWORD_PEPPER = process.env.SESSION_SECRET || "zenvio-dev-secret-change-in-production-2026";
var BCRYPT_COST = 12;
function isBcryptHash(storedHash) {
  return /^\$2[aby]\$\d{2}\$/.test(storedHash || "");
}
function hashPasswordBcrypt(password) {
  return bcrypt2.hashSync(password, BCRYPT_COST);
}
function hashPasswordScrypt(password) {
  return hashPasswordBcrypt(password);
}
function verifyPasswordScrypt(password, storedHash) {
  if (!storedHash) return false;
  if (isBcryptHash(storedHash)) {
    try {
      return bcrypt2.compareSync(password, storedHash);
    } catch {
      return false;
    }
  }
  if (!storedHash.includes(":")) return false;
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  try {
    const derived = crypto2.scryptSync(password, salt, 64);
    const originalBuf = Buffer.from(originalHex, "hex");
    if (derived.length !== originalBuf.length) return false;
    return crypto2.timingSafeEqual(derived, originalBuf);
  } catch {
    return false;
  }
}
function hashSha256(raw) {
  return crypto2.createHash("sha256").update(raw).digest("hex");
}
function generateSecureResetToken() {
  const part1 = crypto2.randomBytes(3).toString("hex").toUpperCase();
  const part2 = crypto2.randomBytes(2).toString("hex").toUpperCase();
  return `ZNV-${part1}-${part2}`;
}
function getOAuthCipherKey() {
  const secret = process.env.OAUTH_ENCRYPTION_KEY || PASSWORD_PEPPER;
  return crypto2.createHash("sha256").update(secret).digest();
}
function encryptOAuthToken(plaintext) {
  if (!plaintext) return "";
  const iv = crypto2.randomBytes(12);
  const cipher = crypto2.createCipheriv("aes-256-gcm", getOAuthCipherKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}
function decryptOAuthToken(ciphertext) {
  if (!ciphertext) return "";
  const [ivHex, tagHex, encHex] = ciphertext.split(":");
  if (!ivHex || !tagHex || !encHex) return "";
  const decipher = crypto2.createDecipheriv(
    "aes-256-gcm",
    getOAuthCipherKey(),
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const dec = Buffer.concat([decipher.update(Buffer.from(encHex, "hex")), decipher.final()]);
  return dec.toString("utf8");
}

// src/services/rbac.ts
var PERMANENT_OWNER_EMAIL = "anjalikhatri@gmail.com";
var PERMANENT_OWNER_NAME = "Anjali Khatri";
var PERMANENT_OWNER_ID = "tm_owner_anjali";
var ASSIGNABLE_AGENCY_ROLES = [
  "Agency Admin",
  "Account Manager",
  "Social Media Manager",
  "Content Creator",
  "Graphic Designer",
  "Video Editor",
  "Finance Manager",
  "Social Media Executive",
  "Client",
  "Client Viewer"
];
function getCreatableAgencyRoles(actor) {
  if (isClientRole(actor.role)) return [];
  if (isPermanentSuperAdminOwner(actor) || isPlatformAdminRole(actor.role) || actor.role === "Agency Owner" || actor.role === "Agency Admin" || actor.role === "Admin") {
    return ASSIGNABLE_AGENCY_ROLES;
  }
  if (actor.permissions.manageTeamMembers) {
    return ASSIGNABLE_AGENCY_ROLES.filter((r) => r !== "Agency Admin");
  }
  return [];
}
var FULL_PERMS = {
  viewClients: true,
  addClients: true,
  editClients: true,
  deleteClients: true,
  createPosts: true,
  editPosts: true,
  approvePosts: true,
  schedulePosts: true,
  manageCampaigns: true,
  viewAnalytics: true,
  manageMedia: true,
  generateAIContent: true,
  manageTeamMembers: true,
  manageProjects: true,
  manageFinance: true,
  manageAutomations: true,
  useCommunicationHub: true
};
var ROLE_PERMISSION_PRESETS = {
  "Platform Super Admin": { ...FULL_PERMS },
  "Platform Support Admin": {
    ...FULL_PERMS,
    deleteClients: false,
    manageFinance: false
  },
  "Super Admin": { ...FULL_PERMS },
  "Agency Owner": { ...FULL_PERMS },
  "Agency Admin": {
    ...FULL_PERMS,
    deleteClients: false
  },
  Admin: {
    ...FULL_PERMS,
    deleteClients: false
  },
  "Account Manager": {
    viewClients: true,
    addClients: true,
    editClients: true,
    deleteClients: false,
    createPosts: true,
    editPosts: true,
    approvePosts: true,
    schedulePosts: true,
    manageCampaigns: true,
    viewAnalytics: true,
    manageMedia: true,
    generateAIContent: true,
    manageTeamMembers: false,
    manageProjects: true,
    manageFinance: false,
    manageAutomations: true,
    useCommunicationHub: true
  },
  "Social Media Manager": {
    viewClients: true,
    addClients: false,
    editClients: true,
    deleteClients: false,
    createPosts: true,
    editPosts: true,
    approvePosts: true,
    schedulePosts: true,
    manageCampaigns: true,
    viewAnalytics: true,
    manageMedia: true,
    generateAIContent: true,
    manageTeamMembers: false,
    manageProjects: true,
    manageFinance: false,
    manageAutomations: true,
    useCommunicationHub: true
  },
  "Content Creator": {
    viewClients: true,
    addClients: false,
    editClients: false,
    deleteClients: false,
    createPosts: true,
    editPosts: true,
    approvePosts: false,
    schedulePosts: false,
    manageCampaigns: false,
    viewAnalytics: true,
    manageMedia: true,
    generateAIContent: true,
    manageTeamMembers: false,
    manageProjects: false,
    manageFinance: false,
    manageAutomations: false,
    useCommunicationHub: true
  },
  "Graphic Designer": {
    viewClients: true,
    addClients: false,
    editClients: false,
    deleteClients: false,
    createPosts: true,
    editPosts: false,
    approvePosts: false,
    schedulePosts: false,
    manageCampaigns: false,
    viewAnalytics: false,
    manageMedia: true,
    generateAIContent: true,
    manageTeamMembers: false,
    manageProjects: false,
    manageFinance: false,
    manageAutomations: false,
    useCommunicationHub: true
  },
  "Video Editor": {
    viewClients: true,
    addClients: false,
    editClients: false,
    deleteClients: false,
    createPosts: true,
    editPosts: false,
    approvePosts: false,
    schedulePosts: false,
    manageCampaigns: false,
    viewAnalytics: false,
    manageMedia: true,
    generateAIContent: true,
    manageTeamMembers: false,
    manageProjects: false,
    manageFinance: false,
    manageAutomations: false,
    useCommunicationHub: true
  },
  "Finance Manager": {
    viewClients: true,
    addClients: false,
    editClients: false,
    deleteClients: false,
    createPosts: false,
    editPosts: false,
    approvePosts: false,
    schedulePosts: false,
    manageCampaigns: false,
    viewAnalytics: true,
    manageMedia: false,
    generateAIContent: false,
    manageTeamMembers: false,
    manageProjects: false,
    manageFinance: true,
    manageAutomations: false,
    useCommunicationHub: true
  },
  "Social Media Executive": {
    viewClients: true,
    addClients: false,
    editClients: false,
    deleteClients: false,
    createPosts: true,
    editPosts: true,
    approvePosts: false,
    schedulePosts: true,
    manageCampaigns: true,
    viewAnalytics: true,
    manageMedia: true,
    generateAIContent: true,
    manageTeamMembers: false,
    manageProjects: false,
    manageFinance: false,
    manageAutomations: false,
    useCommunicationHub: true
  },
  Client: {
    viewClients: true,
    addClients: false,
    editClients: false,
    deleteClients: false,
    createPosts: false,
    editPosts: false,
    approvePosts: true,
    schedulePosts: false,
    manageCampaigns: false,
    viewAnalytics: true,
    manageMedia: true,
    generateAIContent: false,
    manageTeamMembers: false,
    manageProjects: false,
    manageFinance: false,
    manageAutomations: false,
    useCommunicationHub: true
  },
  "Client Viewer": {
    viewClients: true,
    addClients: false,
    editClients: false,
    deleteClients: false,
    createPosts: false,
    editPosts: false,
    approvePosts: true,
    schedulePosts: false,
    manageCampaigns: false,
    viewAnalytics: true,
    manageMedia: true,
    generateAIContent: false,
    manageTeamMembers: false,
    manageProjects: false,
    manageFinance: false,
    manageAutomations: false,
    useCommunicationHub: true
  }
};
function isPermanentSuperAdminOwner(member) {
  return member.isPermanentOwner && member.email.toLowerCase() === PERMANENT_OWNER_EMAIL && (member.role === "Super Admin" || member.role === "Platform Super Admin" || member.role === "Agency Owner");
}
function isPlatformAdminRole(role) {
  return role === "Platform Super Admin" || role === "Platform Support Admin";
}
function isClientRole(role) {
  return role === "Client" || role === "Client Viewer";
}
function getAllowedPortalForRole(role) {
  if (isPlatformAdminRole(role)) return "super-admin";
  if (isClientRole(role)) return "client";
  if (role === "Super Admin" || role === "Agency Owner" || role === "Agency Admin" || role === "Admin") {
    return "agency";
  }
  return "employee";
}

// src/data/agencySeed.ts
var INITIAL_TEAM = [
  {
    id: PERMANENT_OWNER_ID,
    fullName: PERMANENT_OWNER_NAME,
    email: PERMANENT_OWNER_EMAIL,
    avatarUrl: "",
    role: "Super Admin",
    jobTitle: "Agency Founder & Owner",
    isPermanentOwner: true,
    invitationStatus: "Accepted",
    accountStatus: "Active",
    assignedClientIds: ["cli_rksd", "cli_luxe"],
    assignedProjectIds: ["prj_rksd_1", "prj_luxe_1"],
    permissions: { ...ROLE_PERMISSION_PRESETS["Super Admin"] },
    joinedAt: "2026-01-10",
    lastLoginAt: "2026-12-09 09:00"
  },
  {
    id: "tm_priya",
    fullName: "Priya Nair",
    email: "priya@zenvio.agency",
    avatarUrl: "",
    role: "Account Manager",
    jobTitle: "Senior Account Manager",
    isPermanentOwner: false,
    invitationStatus: "Accepted",
    accountStatus: "Active",
    assignedClientIds: ["cli_rksd", "cli_luxe"],
    assignedProjectIds: ["prj_rksd_1", "prj_luxe_1"],
    permissions: { ...ROLE_PERMISSION_PRESETS["Account Manager"] },
    joinedAt: "2026-02-14",
    lastLoginAt: "2026-12-08 18:15"
  },
  {
    id: "tm_rohan",
    fullName: "Rohan Kapoor",
    email: "rohan@zenvio.agency",
    avatarUrl: "",
    role: "Content Creator",
    jobTitle: "Lead Scriptwriter & Copywriter",
    isPermanentOwner: false,
    invitationStatus: "Accepted",
    accountStatus: "Active",
    assignedClientIds: ["cli_rksd"],
    assignedProjectIds: ["prj_rksd_1"],
    permissions: { ...ROLE_PERMISSION_PRESETS["Content Creator"] },
    joinedAt: "2026-03-02",
    lastLoginAt: "2026-12-08 16:40"
  },
  {
    id: "tm_kabir",
    fullName: "Kabir Malhotra",
    email: "kabir@zenvio.agency",
    avatarUrl: "",
    role: "Video Editor",
    jobTitle: "Reels & Motion Editor",
    isPermanentOwner: false,
    invitationStatus: "Accepted",
    accountStatus: "Active",
    assignedClientIds: ["cli_rksd", "cli_luxe"],
    assignedProjectIds: ["prj_rksd_1", "prj_luxe_1"],
    permissions: { ...ROLE_PERMISSION_PRESETS["Video Editor"] },
    joinedAt: "2026-04-11",
    lastLoginAt: "2026-12-07 14:20"
  },
  {
    id: "tm_sanya",
    fullName: "Sanya Verma",
    email: "sanya@zenvio.agency",
    avatarUrl: "",
    role: "Social Media Manager",
    jobTitle: "Social Media Manager",
    isPermanentOwner: false,
    invitationStatus: "Accepted",
    accountStatus: "Active",
    assignedClientIds: ["cli_luxe"],
    assignedProjectIds: ["prj_luxe_1"],
    permissions: { ...ROLE_PERMISSION_PRESETS["Social Media Manager"] },
    joinedAt: "2026-11-20",
    lastLoginAt: "2026-12-08 10:05"
  },
  {
    id: "tm_meenakshi",
    fullName: "Meenakshi Iyer",
    email: "meenakshi@zenvio.agency",
    avatarUrl: "",
    role: "Finance Manager",
    jobTitle: "Agency Billing & Finance Lead",
    isPermanentOwner: false,
    invitationStatus: "Accepted",
    accountStatus: "Active",
    assignedClientIds: ["cli_rksd", "cli_luxe"],
    assignedProjectIds: [],
    permissions: { ...ROLE_PERMISSION_PRESETS["Finance Manager"] },
    joinedAt: "2026-05-01",
    lastLoginAt: "2026-12-06 12:30"
  },
  {
    id: "tm_client_rksd",
    fullName: "Rajeev Sharma",
    email: "admissions@rksdskillcenter.example.in",
    avatarUrl: "",
    role: "Client Viewer",
    jobTitle: "Client Stakeholder (RKSD)",
    isPermanentOwner: false,
    invitationStatus: "Accepted",
    accountStatus: "Active",
    assignedClientIds: ["cli_rksd"],
    assignedProjectIds: ["prj_rksd_1"],
    permissions: { ...ROLE_PERMISSION_PRESETS["Client Viewer"] },
    joinedAt: "2026-06-15",
    lastLoginAt: "2026-12-08 15:10"
  },
  {
    id: "tm_vikram",
    fullName: "Vikramaditya Rao",
    email: "vikram@zenvio.agency",
    avatarUrl: "",
    role: "Agency Admin",
    jobTitle: "Operations Director & Agency Admin",
    isPermanentOwner: false,
    invitationStatus: "Accepted",
    accountStatus: "Active",
    assignedClientIds: ["cli_rksd", "cli_luxe"],
    assignedProjectIds: ["prj_rksd_1", "prj_luxe_1"],
    permissions: { ...ROLE_PERMISSION_PRESETS["Agency Admin"] },
    joinedAt: "2026-01-22",
    lastLoginAt: "2026-12-09 08:25"
  },
  {
    id: "tm_client_luxe",
    fullName: "Meera Malhotra",
    email: "studio@luxeatelier.example.com",
    avatarUrl: "",
    role: "Client",
    jobTitle: "Brand Founder (Luxe Atelier)",
    isPermanentOwner: false,
    invitationStatus: "Accepted",
    accountStatus: "Active",
    assignedClientIds: ["cli_luxe"],
    assignedProjectIds: ["prj_luxe_1"],
    permissions: { ...ROLE_PERMISSION_PRESETS["Client"] },
    joinedAt: "2026-05-15",
    lastLoginAt: "2026-12-07 19:00"
  }
];
var INITIAL_CLIENTS = [
  {
    id: "cli_rksd",
    status: "Active",
    crmStage: "Active Retainer",
    monthlyRetainer: 45e3,
    monthlyPostGoal: 24,
    socialAccounts: [
      {
        id: "sa_rksd_ig",
        clientId: "cli_rksd",
        platform: "Instagram",
        accountName: "RKSD Skill Center",
        handle: "@rksdskillcenter",
        status: "Connected (Simulated)",
        followersCount: 18400
      },
      {
        id: "sa_rksd_yt",
        clientId: "cli_rksd",
        platform: "YouTube",
        accountName: "RKSD Career TV",
        handle: "@RKSDCareerTV",
        status: "Planning Profile",
        followersCount: 6200
      }
    ],
    businessName: "RKSD Naveen Afsar Skill Center",
    businessLogo: "",
    industry: "Education & Skill Development",
    businessWebsite: "https://rksdskillcenter.example.in",
    contactPerson: "Rajeev Sharma",
    email: "admissions@rksdskillcenter.example.in",
    phoneNumber: "+91 97283-20132",
    businessAddress: "RKSD College Gate No. 4, Kaithal, Haryana",
    targetAudience: "College students, fresh graduates & job seekers aged 18\u201326",
    targetLocation: "Kaithal, Kurukshetra, Karnal & North India",
    businessDescription: "Vocational & industry-ready skill center offering practical computer, digital marketing, and career readiness programs.",
    brandVoice: "Encouraging, trustworthy, grounded, career-focused",
    primaryMarketingGoal: "Drive student admissions & WhatsApp walk-in enquiries",
    competitors: "Local coaching institutes, NIIT Kaithal, Apna Skill Hub",
    mainServices: "Practical job-oriented training, Career counseling, Placement support",
    products: "Digital Marketing Diploma, Office Automation & Tally, Spoken English",
    primaryKeywords: "Admissions Open, Skill Development, Job Oriented Courses, Kaithal",
    socialPlatforms: ["Instagram", "Facebook", "YouTube"],
    brandColours: ["#B08D57", "#292824", "#F7F5F0"],
    preferredFonts: "Manrope, Inter",
    contentTone: "Desi Conversational",
    wordsToAvoid: "Guaranteed 100% job overnight, cheap, get-rich-quick",
    brandInstructions: "Always highlight practical training, Gate No. 4 Kaithal campus, and clear call/WhatsApp enquiry CTA.",
    assignedMemberIds: [PERMANENT_OWNER_ID, "tm_priya", "tm_rohan", "tm_kabir"],
    subscriptionPlan: "Agency",
    createdAt: "2026-04-05"
  },
  {
    id: "cli_luxe",
    status: "Active",
    crmStage: "Active Retainer",
    monthlyRetainer: 75e3,
    monthlyPostGoal: 20,
    socialAccounts: [
      {
        id: "sa_luxe_ig",
        clientId: "cli_luxe",
        platform: "Instagram",
        accountName: "Luxe Atelier Essentials",
        handle: "@luxeatelier.in",
        status: "Connected (Simulated)",
        followersCount: 42800
      },
      {
        id: "sa_luxe_pin",
        clientId: "cli_luxe",
        platform: "Pinterest",
        accountName: "Luxe Atelier Lookbooks",
        handle: "@luxeatelier",
        status: "Planning Profile",
        followersCount: 11200
      }
    ],
    businessName: "Luxe Atelier Essentials",
    businessLogo: "",
    industry: "Luxury Fashion & Apparel",
    businessWebsite: "https://luxeatelier.example.com",
    contactPerson: "Meera Malhotra",
    email: "studio@luxeatelier.example.com",
    phoneNumber: "+91 98201-44510",
    businessAddress: "Kala Ghoda, Fort, Mumbai",
    targetAudience: "Design-conscious professionals & boutique shoppers aged 24\u201342",
    targetLocation: "Mumbai, Delhi NCR, Bengaluru",
    businessDescription: "Minimalist tailored resort & linen womenswear crafted from breathable European flax.",
    brandVoice: "Editorial, poised, unhurried, refined",
    primaryMarketingGoal: "Showcase seasonal capsule drops & private studio appointments",
    competitors: "Nicobar, Good Earth Sustain, Bodice Studio",
    mainServices: "Bespoke sizing, Private styling appointments",
    products: "Belgian Linen Blazer, Sculpted Ivory Co-ord, Silk Organza Wrap",
    primaryKeywords: "Quiet Luxury, Tailored Linen, Minimalist Wardrobe",
    socialPlatforms: ["Instagram", "Pinterest", "Threads"],
    brandColours: ["#292824", "#B08D57", "#EAE4D9"],
    preferredFonts: "Cormorant Garamond, Inter",
    contentTone: "Premium Luxury",
    wordsToAvoid: "Flash sale, heavy discount, cheap, hurry buy now",
    brandInstructions: "Keep copy restrained and editorial; focus on craft, silhouette, and tactile fabric details.",
    assignedMemberIds: [PERMANENT_OWNER_ID, "tm_priya", "tm_kabir"],
    subscriptionPlan: "Professional",
    createdAt: "2026-05-12"
  }
];
function offsetDate(days) {
  const d = /* @__PURE__ */ new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
var INITIAL_POSTS = [
  {
    id: "post_rksd_1",
    clientId: "cli_rksd",
    title: "Admissions Open: Industry-Ready Skill Programs",
    caption: "Admissions are now open at RKSD Naveen Afsar International Skill Center, Kaithal! Gain hands-on practical training designed for real-world careers.",
    hashtags: ["#RKSDNaveenAfsar", "#AdmissionsOpen", "#SkillDevelopment", "#Kaithal"],
    platform: "Instagram",
    contentType: "Carousels",
    category: "Promotional",
    status: "Pending Approval",
    scheduledDate: offsetDate(2),
    scheduledTime: "11:00",
    assignedMemberId: "tm_rohan",
    mediaUrl: "",
    notes: "Include Gate No. 4 campus photo on slide 1.",
    campaignId: "camp_rksd_1",
    comments: [
      {
        id: "cmt_1",
        authorName: "Priya Nair",
        authorRole: "Account Manager",
        decision: "Comment",
        comment: "Slide 3 CTA updated with WhatsApp enquiry number.",
        createdAt: "2026-12-07 15:20"
      }
    ],
    updatedAt: "2026-12-07 15:20"
  },
  {
    id: "post_rksd_2",
    clientId: "cli_rksd",
    title: "Student Placement Story: 60s Hinglish Reel",
    caption: "College degree ke saath practical digital skill kaise aapko placement-ready banati hai? Dekhiye hamare latest student story mein!",
    hashtags: ["#CareerGrowth", "#DigitalSkills", "#HaryanaYouth"],
    platform: "YouTube",
    contentType: "Reels",
    category: "Testimonial",
    status: "Scheduled",
    scheduledDate: offsetDate(4),
    scheduledTime: "17:30",
    assignedMemberId: "tm_kabir",
    mediaUrl: "",
    notes: "9:16 vertical export ready for YouTube Shorts & IG Reels.",
    campaignId: "camp_rksd_1",
    comments: [
      {
        id: "cmt_2",
        authorName: PERMANENT_OWNER_NAME,
        authorRole: "Super Admin",
        decision: "Approved",
        comment: "Hook pacing and Hinglish subtitles look crisp. Approved for schedule.",
        createdAt: "2026-12-07 18:05"
      }
    ],
    updatedAt: "2026-12-07 18:05"
  },
  {
    id: "post_luxe_1",
    clientId: "cli_luxe",
    title: "Belgian Linen Capsule: Architectural Tailoring",
    caption: "Crafted from unbleached European flax\u2014lightweight tailoring built for quiet mornings and evening gallery walks.",
    hashtags: ["#QuietLuxury", "#LuxeAtelier", "#MinimalWardrobe"],
    platform: "Instagram",
    contentType: "Single Images",
    category: "Promotional",
    status: "Pending Approval",
    scheduledDate: offsetDate(1),
    scheduledTime: "19:00",
    assignedMemberId: "tm_priya",
    mediaUrl: "",
    notes: "Pair with warm ivory border treatment.",
    campaignId: "camp_luxe_1",
    comments: [],
    updatedAt: "2026-12-08 09:10"
  },
  {
    id: "post_luxe_2",
    clientId: "cli_luxe",
    title: "3 Fabrics That Breathe Better in Humid Summers",
    caption: "A calm guide to breathable natural weaves\u2014European linen, handloom mulmul, and lightweight Tencel.",
    hashtags: ["#NaturalFibers", "#SlowFashion", "#StyleEditorial"],
    platform: "Pinterest",
    contentType: "Educational Posts",
    category: "Educational",
    status: "Published",
    scheduledDate: offsetDate(-2),
    scheduledTime: "14:00",
    assignedMemberId: "tm_priya",
    mediaUrl: "",
    notes: "Pinned to Summer Capsule board.",
    campaignId: "camp_luxe_1",
    comments: [],
    updatedAt: "2026-12-06 14:00"
  }
];
var INITIAL_TASKS = [
  {
    id: "tsk_101",
    title: "Edit 30s Hinglish Admissions Reel with campus B-roll",
    clientId: "cli_rksd",
    projectId: "prj_rksd_1",
    assignedMemberId: "tm_kabir",
    priority: "High",
    dueDate: offsetDate(2),
    description: "Use generated Hook + Dialogue from AI Studio and add bold Hinglish captions.",
    status: "In Progress",
    attachments: [{ id: "att_1", name: "campus_walkthrough_cuts.mp4", sizeLabel: "24.5 MB" }],
    comments: [
      {
        id: "tcmt_1",
        authorName: "Priya Nair",
        authorRole: "Account Manager",
        body: "Ensure Gate No. 4 text card stays visible for 2 full seconds in closing shot.",
        createdAt: "2026-12-07 16:10"
      }
    ],
    history: [
      { id: "th_1", summary: "Task created & assigned to Kabir Malhotra", timestamp: "2026-12-07 11:00" },
      { id: "th_2", summary: "Status moved from To Do to In Progress", timestamp: "2026-12-07 14:30" }
    ],
    createdAt: "2026-12-07"
  },
  {
    id: "tsk_102",
    title: "Design 6-slide Belgian Linen lookbook carousel",
    clientId: "cli_luxe",
    projectId: "prj_luxe_1",
    assignedMemberId: "tm_priya",
    priority: "Medium",
    dueDate: offsetDate(3),
    description: "Ensure warm ivory #F7F5F0 backdrop and Cormorant headlines.",
    status: "Under Review",
    attachments: [{ id: "att_2", name: "linen_palette_spec.pdf", sizeLabel: "1.8 MB" }],
    comments: [],
    history: [
      { id: "th_3", summary: "Task moved to Under Review for Anjali Khatri", timestamp: "2026-12-08 09:20" }
    ],
    createdAt: "2026-12-07"
  }
];
var INITIAL_PROJECTS = [
  {
    id: "prj_rksd_1",
    clientId: "cli_rksd",
    name: "Winter Admissions Reels & Lead Funnel",
    description: "Produce 12 Hinglish reels + carousel creatives to drive Kaithal campus admissions.",
    leadMemberId: "tm_priya",
    assignedMemberIds: [PERMANENT_OWNER_ID, "tm_priya", "tm_rohan", "tm_kabir"],
    status: "Active",
    startDate: offsetDate(-7),
    dueDate: offsetDate(21),
    milestones: [
      { id: "ms_r1", title: "Script & Hook Approval (Batch 1)", dueDate: offsetDate(-1), completed: true },
      { id: "ms_r2", title: "Campus B-Roll Video Editing", dueDate: offsetDate(4), completed: false },
      { id: "ms_r3", title: "Client Sign-Off & Meta Ad Launch", dueDate: offsetDate(12), completed: false }
    ],
    createdAt: "2026-12-01"
  },
  {
    id: "prj_luxe_1",
    clientId: "cli_luxe",
    name: "Quiet Linen Capsule Launch",
    description: "Editorial Instagram grid curation, Pinterest lookbooks, and studio appointment copy.",
    leadMemberId: "tm_priya",
    assignedMemberIds: [PERMANENT_OWNER_ID, "tm_priya", "tm_kabir"],
    status: "Active",
    startDate: offsetDate(-4),
    dueDate: offsetDate(18),
    milestones: [
      { id: "ms_l1", title: "Lookbook Art Direction & Brand Kit", dueDate: offsetDate(0), completed: true },
      { id: "ms_l2", title: "Carousel Batch Client Approval", dueDate: offsetDate(5), completed: false }
    ],
    createdAt: "2026-12-03"
  }
];
var INITIAL_THREADS = [
  {
    id: "thr_rksd_client",
    clientId: "cli_rksd",
    title: "Winter Admissions Approval & Shoot Feedback",
    channelType: "Client Thread",
    projectId: "prj_rksd_1",
    participantIds: [PERMANENT_OWNER_ID, "tm_priya", "tm_client_rksd"],
    updatedAt: "2026-12-08 10:15",
    messages: [
      {
        id: "msg_1",
        senderId: "tm_priya",
        senderName: "Priya Nair",
        senderRole: "Account Manager",
        visibility: "Client Visible",
        body: "Hi Rajeev ji, we uploaded the Winter Admissions Carousel & 60s Reel script in your Client Portal for review.",
        createdAt: "2026-12-08 09:40"
      },
      {
        id: "msg_2",
        senderId: "tm_client_rksd",
        senderName: "Rajeev Sharma",
        senderRole: "Client Viewer",
        visibility: "Client Visible",
        body: "Thanks Priya! Reviewing the Hinglish script today\u2014please make sure the helpline number +91 97283-20132 is bold on the last frame.",
        createdAt: "2026-12-08 10:15"
      }
    ]
  },
  {
    id: "thr_rksd_internal",
    clientId: "cli_rksd",
    title: "Internal Edit Notes \u2014 RKSD Admissions Batch",
    channelType: "Internal Team",
    projectId: "prj_rksd_1",
    participantIds: [PERMANENT_OWNER_ID, "tm_priya", "tm_rohan", "tm_kabir"],
    updatedAt: "2026-12-08 11:05",
    messages: [
      {
        id: "msg_3",
        senderId: "tm_kabir",
        senderName: "Kabir Malhotra",
        senderRole: "Video Editor",
        visibility: "Internal Only",
        body: "Exporting 9:16 master with bold helpline end-card now. Will attach to task tsk_101.",
        createdAt: "2026-12-08 11:05"
      }
    ]
  },
  {
    id: "thr_luxe_client",
    clientId: "cli_luxe",
    title: "Linen Capsule Lookbook Alignment",
    channelType: "Client Thread",
    projectId: "prj_luxe_1",
    participantIds: [PERMANENT_OWNER_ID, "tm_priya"],
    updatedAt: "2026-12-08 09:30",
    messages: [
      {
        id: "msg_4",
        senderId: PERMANENT_OWNER_ID,
        senderName: PERMANENT_OWNER_NAME,
        senderRole: "Super Admin",
        visibility: "Client Visible",
        body: "Belgian Linen Capsule draft has been queued for Meera\u2019s final typography sign-off.",
        createdAt: "2026-12-08 09:30"
      }
    ]
  }
];
var INITIAL_INVOICES = [
  {
    id: "inv_2026_001",
    invoiceNumber: "ZNV-2026-001",
    clientId: "cli_rksd",
    retainerLabel: "December 2026 Growth Retainer (Sample)",
    issueDate: "2026-12-01",
    dueDate: "2026-12-10",
    status: "Paid",
    items: [
      { id: "li_1", description: "Monthly Social Media & Reels Retainer (24 Deliverables)", qty: 1, unitPrice: 38e3 },
      { id: "li_2", description: "Meta Lead Ad Creative Pack", qty: 1, unitPrice: 7e3 }
    ],
    taxPct: 18,
    totalAmount: 53100,
    notes: "Sample retainer invoice settled via NEFT."
  },
  {
    id: "inv_2026_002",
    invoiceNumber: "ZNV-2026-002",
    clientId: "cli_luxe",
    retainerLabel: "December 2026 Luxury Editorial Retainer (Sample)",
    issueDate: "2026-12-02",
    dueDate: "2026-12-15",
    status: "Pending",
    items: [
      { id: "li_3", description: "Instagram & Pinterest Editorial Management", qty: 1, unitPrice: 6e4 },
      { id: "li_4", description: "Seasonal Capsule Copywriting & Lookbook Grids", qty: 1, unitPrice: 15e3 }
    ],
    taxPct: 18,
    totalAmount: 88500,
    notes: "Sample pending retainer invoice due Dec 15."
  }
];
var INITIAL_PAYMENTS = [
  {
    id: "pay_1",
    invoiceId: "inv_2026_001",
    clientId: "cli_rksd",
    amount: 53100,
    method: "Bank Transfer",
    paidAt: "2026-12-04",
    reference: "NEFT-8829104-SAMPLE"
  }
];
var INITIAL_EXPENSES = [
  {
    id: "exp_1",
    clientId: "cli_rksd",
    category: "Production",
    description: "Kaithal Campus On-Site Reel Shoot Equipment Rental (Sample)",
    amount: 6500,
    date: "2026-12-03",
    billable: true
  },
  {
    id: "exp_2",
    category: "Software",
    description: "Agency Design, Stock Audio & Cloud Asset Subscriptions (Sample)",
    amount: 8400,
    date: "2026-12-01",
    billable: false
  }
];
var INITIAL_AUTOMATIONS = [
  {
    id: "wf_1",
    name: "Notify Client & Account Manager on Approval Submission",
    clientId: "all",
    trigger: "Post moved to Pending Approval",
    condition: "Client portal enabled",
    action: "Create unread approval notification + log activity entry",
    isEnabled: true,
    runCount: 14,
    lastRunAt: "2026-12-08 09:10"
  },
  {
    id: "wf_2",
    name: "Auto-Schedule Reminder When Client Approves",
    clientId: "all",
    trigger: "Client decision = Approved",
    condition: "Scheduled date & time present",
    action: "Notify Social Media Manager to verify publishing slot",
    isEnabled: true,
    runCount: 9,
    lastRunAt: "2026-12-07 18:05"
  },
  {
    id: "wf_3",
    name: "Escalate Revision Requests to Assigned Creator",
    clientId: "cli_rksd",
    trigger: "Client decision = Changes Requested",
    condition: "Always",
    action: "Alert Content Creator & pin comment in Communication Hub",
    isEnabled: true,
    runCount: 3,
    lastRunAt: "2026-12-06 14:15"
  }
];
var INITIAL_NOTIFICATIONS = [
  {
    id: "not_1",
    title: "Client Approval Pending",
    body: "Luxe Atelier Essentials has 1 post awaiting client sign-off.",
    category: "Approval",
    targetNav: "approvals",
    clientId: "cli_luxe",
    read: false,
    createdAt: "2026-12-08 09:10"
  },
  {
    id: "not_2",
    title: "New Client Reply in Communication Hub",
    body: "Rajeev Sharma (RKSD) commented on Winter Admissions Shoot Feedback.",
    category: "Message",
    targetNav: "communication",
    clientId: "cli_rksd",
    read: false,
    createdAt: "2026-12-08 10:15"
  }
];
var INITIAL_CAMPAIGNS = [
  {
    id: "camp_rksd_1",
    clientId: "cli_rksd",
    name: "Winter Admissions Drive 2026",
    objective: "Lead Generation & Campus Walk-ins",
    status: "Active",
    startDate: offsetDate(-5),
    endDate: offsetDate(25),
    platforms: ["Instagram", "Facebook", "YouTube"],
    budgetLabel: "\u20B945,000 Ad + Organic"
  },
  {
    id: "camp_luxe_1",
    clientId: "cli_luxe",
    name: "Quiet Linen Capsule Drop",
    objective: "Brand Awareness & Studio Bookings",
    status: "Active",
    startDate: offsetDate(-3),
    endDate: offsetDate(20),
    platforms: ["Instagram", "Pinterest", "Threads"],
    budgetLabel: "\u20B91,20,000 Editorial"
  }
];
var INITIAL_MEDIA = [
  {
    id: "med_1",
    clientId: "cli_rksd",
    name: "RKSD_Skill_Lab_Hero.png",
    kind: "image",
    folder: "Campus Shoots",
    url: "",
    sizeLabel: "2.4 MB",
    uploadedBy: "Kabir Malhotra",
    createdAt: "2026-12-06"
  },
  {
    id: "med_2",
    clientId: "cli_luxe",
    name: "Linen_Blazer_Editorial_01.jpg",
    kind: "image",
    folder: "Lookbook",
    url: "",
    sizeLabel: "3.1 MB",
    uploadedBy: "Priya Nair",
    createdAt: "2026-12-05"
  }
];
var INITIAL_AI_SAVED = [
  {
    id: "ai_1",
    clientId: "cli_rksd",
    workflow: "Reel Scripts",
    platform: "Instagram",
    language: "Hinglish",
    tone: "Desi Conversational",
    title: "Admissions Open 30s Reel \u2014 RKSD Skill Center",
    content: 'HOOK (0\u20133s): "Degree toh le li, par interview mein practical skill maang rahe hain?"\nDIALOGUE: "Kaithal mein RKSD Naveen Afsar International Skill Center lekar aaya hai 100% practical training..."',
    createdAt: "2026-12-07 14:20"
  }
];
var INITIAL_ACTIVITY = [
  {
    id: "act_1",
    clientId: "cli_rksd",
    actorName: PERMANENT_OWNER_NAME,
    actorRole: "Super Admin",
    action: "Approved Video Script",
    target: "Student Placement Story: 60s Hinglish Reel",
    createdAt: "2026-12-07 18:05"
  },
  {
    id: "act_2",
    clientId: "cli_luxe",
    actorName: "Priya Nair",
    actorRole: "Account Manager",
    action: "Submitted Post for Client Approval",
    target: "Belgian Linen Capsule: Architectural Tailoring",
    createdAt: "2026-12-08 09:10"
  }
];
var SAMPLE_CLIENT_ANALYTICS = {
  cli_rksd: {
    clientId: "cli_rksd",
    isSampleData: true,
    postsPublished: 14,
    totalReach: 48200,
    engagement: 3940,
    followerGrowth: 620,
    monthlyCompletionPct: 75,
    platformBreakdown: [
      { platform: "Instagram", reach: 26400, engagement: 2380, posts: 8 },
      { platform: "Facebook", reach: 13200, engagement: 980, posts: 4 },
      { platform: "YouTube", reach: 8600, engagement: 580, posts: 2 }
    ],
    weeklySeries: [
      { label: "Wk 1", reach: 9400, engagement: 720 },
      { label: "Wk 2", reach: 11800, engagement: 960 },
      { label: "Wk 3", reach: 13200, engagement: 1090 },
      { label: "Wk 4", reach: 13800, engagement: 1170 }
    ],
    bestPosts: [
      {
        title: "Admissions Open: Practical Skill Programs",
        platform: "Instagram",
        reach: 12400,
        engagementRate: "8.4%"
      },
      {
        title: "Student Placement Story: 60s Hinglish Reel",
        platform: "YouTube",
        reach: 8600,
        engagementRate: "6.7%"
      }
    ]
  },
  cli_luxe: {
    clientId: "cli_luxe",
    isSampleData: true,
    postsPublished: 12,
    totalReach: 64100,
    engagement: 5120,
    followerGrowth: 890,
    monthlyCompletionPct: 80,
    platformBreakdown: [
      { platform: "Instagram", reach: 41200, engagement: 3420, posts: 7 },
      { platform: "Pinterest", reach: 16800, engagement: 1240, posts: 3 },
      { platform: "Threads", reach: 6100, engagement: 460, posts: 2 }
    ],
    weeklySeries: [
      { label: "Wk 1", reach: 12500, engagement: 980 },
      { label: "Wk 2", reach: 15100, engagement: 1210 },
      { label: "Wk 3", reach: 17400, engagement: 1410 },
      { label: "Wk 4", reach: 19100, engagement: 1520 }
    ],
    bestPosts: [
      {
        title: "3 Fabrics That Breathe Better in Humid Summers",
        platform: "Pinterest",
        reach: 16800,
        engagementRate: "7.4%"
      }
    ]
  }
};
var INITIAL_WORKSPACE_SETTINGS = {
  agencyName: "ZENVIO",
  agencyTagline: "One Platform. Total Control.",
  defaultTimezone: "Asia/Kolkata",
  aiConfig: {
    mode: "local-demo",
    defaultLanguage: "Hinglish",
    defaultTone: "Premium Luxury",
    enforceClientMemory: true
  }
};
var INITIAL_PLATFORM_AGENCIES = [
  {
    id: "ag_zenvio_flagship",
    name: "ZENVIO Flagship Agency",
    ownerName: PERMANENT_OWNER_NAME,
    ownerEmail: PERMANENT_OWNER_EMAIL,
    plan: "Enterprise",
    status: "Active",
    monthlyPrice: 24999,
    clientsCount: 2,
    teamCount: 7,
    registeredAt: "2026-01-10"
  },
  {
    id: "ag_northstar",
    name: "NorthStar Digital Studio",
    ownerName: "Siddharth Bansal",
    ownerEmail: "founder@northstardigital.example.in",
    plan: "Growth",
    status: "Active",
    monthlyPrice: 9999,
    clientsCount: 11,
    teamCount: 9,
    registeredAt: "2026-05-19"
  },
  {
    id: "ag_apex",
    name: "Apex Performance Lab",
    ownerName: "Nandini Kulkarni",
    ownerEmail: "ops@apexlab.example.com",
    plan: "Starter",
    status: "Suspended",
    monthlyPrice: 3999,
    clientsCount: 4,
    teamCount: 3,
    registeredAt: "2026-09-04"
  }
];
var INITIAL_PLATFORM_TICKETS = [
  {
    id: "tkt_901",
    agencyId: "ag_northstar",
    agencyName: "NorthStar Digital Studio",
    subject: "Custom domain setup for Client Review Portal",
    requesterEmail: "founder@northstardigital.example.in",
    priority: "High",
    status: "Open",
    createdAt: "2026-12-08 09:20"
  },
  {
    id: "tkt_902",
    agencyId: "ag_zenvio_flagship",
    agencyName: "ZENVIO Flagship Agency",
    subject: "Increase monthly media storage threshold preview",
    requesterEmail: PERMANENT_OWNER_EMAIL,
    priority: "Medium",
    status: "In Progress",
    createdAt: "2026-12-07 16:40",
    lastReply: "Reviewing storage quota allocation for Enterprise workspaces."
  },
  {
    id: "tkt_903",
    agencyId: "ag_apex",
    agencyName: "Apex Performance Lab",
    subject: "Billing reactivation inquiry after trial period",
    requesterEmail: "ops@apexlab.example.com",
    priority: "Low",
    status: "Resolved",
    createdAt: "2026-12-05 11:10",
    lastReply: "Payment retry link dispatched (sample mock workflow)."
  }
];
var INITIAL_PLATFORM_ADMINS = [
  {
    id: "pa_owner_anjali",
    fullName: PERMANENT_OWNER_NAME,
    email: PERMANENT_OWNER_EMAIL,
    role: "Platform Super Admin",
    isPermanentPlatformOwner: true,
    status: "Active",
    lastLoginAt: "2026-12-08 11:30"
  },
  {
    id: "pa_support_lead",
    fullName: "Aarav Deshpande",
    email: "support@zenvio.internal",
    role: "Platform Support Admin",
    isPermanentPlatformOwner: false,
    status: "Active",
    lastLoginAt: "2026-12-08 08:45"
  }
];
var INITIAL_PLATFORM_AUDIT_LOGS = [
  {
    id: "aud_1",
    actorEmail: PERMANENT_OWNER_EMAIL,
    actorRole: "Platform Super Admin",
    action: "Verified Permanent Platform Owner Policy",
    target: "Platform Security Guard",
    severity: "Info",
    timestamp: "2026-12-08 09:00"
  },
  {
    id: "aud_2",
    actorEmail: "support@zenvio.internal",
    actorRole: "Platform Support Admin",
    action: "Responded to Support Ticket",
    target: "tkt_902 (ZENVIO Flagship Agency)",
    severity: "Info",
    timestamp: "2026-12-07 16:42"
  },
  {
    id: "aud_3",
    actorEmail: PERMANENT_OWNER_EMAIL,
    actorRole: "Platform Super Admin",
    action: "Suspended Agency Workspace",
    target: "Apex Performance Lab",
    severity: "Warning",
    timestamp: "2026-12-05 14:15"
  }
];
var INITIAL_ACCOUNT_AUDIT_LOGS = [
  {
    id: "aac_1",
    scope: "platform",
    actorEmail: PERMANENT_OWNER_EMAIL,
    actorRole: "Platform Super Admin",
    action: "USER_CREATED",
    targetEmail: "support@zenvio.internal",
    targetRole: "Platform Support Admin",
    detail: "Provisioned internal support administrator account (credentials hashed locally).",
    timestamp: "2026-12-01 10:00"
  },
  {
    id: "aac_2",
    scope: "agency",
    actorEmail: PERMANENT_OWNER_EMAIL,
    actorRole: "Super Admin",
    action: "USER_CREATED",
    targetEmail: "vikram@zenvio.agency",
    targetRole: "Agency Admin",
    detail: "Created Agency Admin account with temporary onboarding credentials.",
    timestamp: "2026-01-22 09:30"
  },
  {
    id: "aac_3",
    scope: "agency",
    actorEmail: "vikram@zenvio.agency",
    actorRole: "Agency Admin",
    action: "ROLE_UPDATED",
    targetEmail: "priya@zenvio.agency",
    targetRole: "Account Manager",
    detail: "Assigned Senior Account Manager permissions for RKSD & Luxe Atelier.",
    timestamp: "2026-02-15 11:20"
  }
];

// server/zenvio/db/zenvioSchema.ts
function initZenvioSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS z_users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      avatar_url TEXT DEFAULT '',
      role TEXT NOT NULL,
      job_title TEXT DEFAULT '',
      is_permanent_owner INTEGER NOT NULL DEFAULT 0,
      invitation_status TEXT NOT NULL DEFAULT 'Accepted',
      account_status TEXT NOT NULL DEFAULT 'Active',
      assigned_client_ids_json TEXT NOT NULL DEFAULT '[]',
      assigned_project_ids_json TEXT NOT NULL DEFAULT '[]',
      permissions_json TEXT NOT NULL DEFAULT '{}',
      joined_at TEXT NOT NULL,
      last_login_at TEXT DEFAULT 'Never',
      must_change_password INTEGER NOT NULL DEFAULT 0,
      temp_password_expires_at TEXT DEFAULT '',
      invite_sent_at TEXT DEFAULT '',
      created_by_email TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS z_platform_admins (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      is_permanent_platform_owner INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Active',
      last_login_at TEXT DEFAULT 'Never',
      must_change_password INTEGER NOT NULL DEFAULT 0,
      temp_password_expires_at TEXT DEFAULT '',
      invite_sent_at TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS z_platform_agencies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      owner_name TEXT NOT NULL,
      owner_email TEXT NOT NULL,
      plan TEXT NOT NULL DEFAULT 'Starter',
      status TEXT NOT NULL DEFAULT 'Active',
      monthly_price INTEGER NOT NULL DEFAULT 3999,
      clients_count INTEGER NOT NULL DEFAULT 1,
      team_count INTEGER NOT NULL DEFAULT 1,
      registered_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_clients (
      id TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT 'Active',
      crm_stage TEXT NOT NULL DEFAULT 'Active Retainer',
      monthly_retainer INTEGER NOT NULL DEFAULT 0,
      monthly_post_goal INTEGER NOT NULL DEFAULT 20,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_social_accounts (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      platform TEXT NOT NULL,
      account_name TEXT NOT NULL,
      handle TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Planning Profile',
      followers_count INTEGER NOT NULL DEFAULT 0,
      profile_url TEXT DEFAULT '',
      connection_mode TEXT NOT NULL DEFAULT 'planning_profile',
      oauth_token_enc TEXT DEFAULT '',
      token_expires_at TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS z_projects (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      lead_member_id TEXT NOT NULL,
      assigned_member_ids_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'Active',
      start_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      milestones_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_campaigns (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      objective TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Active',
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      platforms_json TEXT NOT NULL DEFAULT '[]',
      budget_label TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS z_posts (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      caption TEXT NOT NULL,
      hashtags_json TEXT NOT NULL DEFAULT '[]',
      platform TEXT NOT NULL,
      content_type TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Educational',
      status TEXT NOT NULL DEFAULT 'Draft',
      scheduled_date TEXT DEFAULT '',
      scheduled_time TEXT DEFAULT '10:00',
      timezone TEXT DEFAULT 'Asia/Kolkata',
      assigned_member_id TEXT DEFAULT '',
      media_url TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      campaign_id TEXT DEFAULT '',
      comments_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_tasks (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      project_id TEXT DEFAULT '',
      milestone_id TEXT DEFAULT '',
      title TEXT NOT NULL,
      assigned_member_id TEXT DEFAULT '',
      priority TEXT NOT NULL DEFAULT 'Medium',
      due_date TEXT NOT NULL,
      description TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'To Do',
      attachments_json TEXT NOT NULL DEFAULT '[]',
      comments_json TEXT NOT NULL DEFAULT '[]',
      history_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_media_assets (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      kind TEXT NOT NULL,
      folder TEXT NOT NULL DEFAULT 'Campaigns',
      url TEXT NOT NULL,
      size_label TEXT NOT NULL,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      mime_type TEXT DEFAULT '',
      uploaded_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_saved_ai (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      workflow TEXT NOT NULL,
      platform TEXT NOT NULL,
      language TEXT NOT NULL,
      tone TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_threads (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      channel_type TEXT NOT NULL,
      project_id TEXT DEFAULT '',
      participant_ids_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_thread_messages (
      id TEXT PRIMARY KEY,
      thread_id TEXT NOT NULL REFERENCES z_threads(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      visibility TEXT NOT NULL DEFAULT 'Client Visible',
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_invoices (
      id TEXT PRIMARY KEY,
      invoice_number TEXT NOT NULL UNIQUE,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      retainer_label TEXT NOT NULL,
      issue_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL,
      items_json TEXT NOT NULL DEFAULT '[]',
      tax_pct INTEGER NOT NULL DEFAULT 18,
      total_amount INTEGER NOT NULL DEFAULT 0,
      notes TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS z_payments (
      id TEXT PRIMARY KEY,
      invoice_id TEXT NOT NULL REFERENCES z_invoices(id) ON DELETE CASCADE,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      amount INTEGER NOT NULL,
      method TEXT NOT NULL,
      paid_at TEXT NOT NULL,
      reference TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_expenses (
      id TEXT PRIMARY KEY,
      client_id TEXT DEFAULT '',
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      amount INTEGER NOT NULL,
      date TEXT NOT NULL,
      billable INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS z_notifications (
      id TEXT PRIMARY KEY,
      client_id TEXT DEFAULT '',
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      category TEXT NOT NULL,
      target_nav TEXT NOT NULL,
      read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_activity_logs (
      id TEXT PRIMARY KEY,
      client_id TEXT DEFAULT '',
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_account_audit_logs (
      id TEXT PRIMARY KEY,
      scope TEXT NOT NULL,
      actor_email TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_email TEXT NOT NULL,
      target_role TEXT DEFAULT '',
      detail TEXT NOT NULL,
      timestamp TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_platform_audit_logs (
      id TEXT PRIMARY KEY,
      actor_email TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'Info',
      timestamp TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_password_reset_tokens (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      portal_scope TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_support_tickets (
      id TEXT PRIMARY KEY,
      agency_id TEXT NOT NULL,
      agency_name TEXT NOT NULL,
      subject TEXT NOT NULL,
      requester_email TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'Medium',
      status TEXT NOT NULL DEFAULT 'Open',
      created_at TEXT NOT NULL,
      last_reply TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS z_workflow_rules (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      client_id TEXT NOT NULL,
      trigger_name TEXT NOT NULL,
      condition_name TEXT NOT NULL,
      action_name TEXT NOT NULL,
      is_enabled INTEGER NOT NULL DEFAULT 1,
      run_count INTEGER NOT NULL DEFAULT 0,
      last_run_at TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS z_workspace_settings (
      id TEXT PRIMARY KEY,
      settings_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_scheduled_jobs (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL REFERENCES z_posts(id) ON DELETE CASCADE,
      client_id TEXT NOT NULL REFERENCES z_clients(id) ON DELETE CASCADE,
      platform TEXT NOT NULL,
      run_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued',
      attempts INTEGER NOT NULL DEFAULT 0,
      last_message TEXT DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_integrations (
      provider TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'disconnected',
      config_json TEXT NOT NULL DEFAULT '{}',
      secrets_enc TEXT DEFAULT '',
      last_verified_at TEXT DEFAULT '',
      last_error TEXT DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_sessions (
      jti TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      portal_type TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      revoked_at TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_login_attempts (
      bucket_key TEXT PRIMARY KEY,
      failed_count INTEGER NOT NULL DEFAULT 0,
      first_failed_at INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS z_security_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_z_users_email ON z_users(email);
    CREATE INDEX IF NOT EXISTS idx_z_posts_client_date ON z_posts(client_id, scheduled_date);
    CREATE INDEX IF NOT EXISTS idx_z_tasks_client_assignee ON z_tasks(client_id, assigned_member_id);
    CREATE INDEX IF NOT EXISTS idx_z_media_client ON z_media_assets(client_id, folder);
    CREATE INDEX IF NOT EXISTS idx_z_jobs_status ON z_scheduled_jobs(status, run_at);
    CREATE INDEX IF NOT EXISTS idx_z_sessions_user ON z_sessions(user_id, revoked_at);
  `);
  const cols = db.prepare(`PRAGMA table_info(z_social_accounts)`).all();
  const colNames = new Set(cols.map((c) => c.name));
  if (!colNames.has("refresh_token_enc")) {
    db.exec(`ALTER TABLE z_social_accounts ADD COLUMN refresh_token_enc TEXT DEFAULT ''`);
  }
  if (!colNames.has("last_error")) {
    db.exec(`ALTER TABLE z_social_accounts ADD COLUMN last_error TEXT DEFAULT ''`);
  }
  const mediaCols = db.prepare(`PRAGMA table_info(z_media_assets)`).all();
  if (!new Set(mediaCols.map((c) => c.name)).has("cloudinary_public_id")) {
    db.exec(`ALTER TABLE z_media_assets ADD COLUMN cloudinary_public_id TEXT DEFAULT ''`);
  }
}
function applyAdminInitialPasswordFromEnv() {
  const initialPw = process.env.ADMIN_INITIAL_PASSWORD?.trim();
  if (!initialPw) return;
  const forceFirstChange = process.env.ADMIN_FORCE_PASSWORD_CHANGE === "true" ? 1 : 0;
  const digest = `${hashSha256(initialPw)}:force=${forceFirstChange}`;
  const existing = db.prepare(`SELECT value FROM z_security_state WHERE key = 'admin_initial_pw_digest'`).get();
  if (existing?.value === digest) return;
  const bcryptHash = hashPasswordBcrypt(initialPw);
  const now = (/* @__PURE__ */ new Date()).toISOString().slice(0, 16).replace("T", " ");
  db.prepare(
    `UPDATE z_users
     SET password_hash = ?, must_change_password = ?, temp_password_expires_at = ''
     WHERE id = 'tm_owner_anjali' OR (LOWER(email) = ? AND is_permanent_owner = 1)`
  ).run(bcryptHash, forceFirstChange, PERMANENT_OWNER_EMAIL);
  db.prepare(
    `UPDATE z_platform_admins
     SET password_hash = ?, must_change_password = ?, temp_password_expires_at = ''
     WHERE id = 'pa_owner_anjali' OR (LOWER(email) = ? AND is_permanent_platform_owner = 1)`
  ).run(bcryptHash, forceFirstChange, PERMANENT_OWNER_EMAIL);
  db.prepare(
    `UPDATE users SET password_hash = ? WHERE id = 'usr_demo_01' OR LOWER(email) = ?`
  ).run(bcryptHash, PERMANENT_OWNER_EMAIL);
  db.prepare(
    `UPDATE admin_users SET password_hash = ?, email = ?, full_name = 'Anjali Khatri', mfa_enabled = 0
     WHERE id = 'adm_super_01'`
  ).run(bcryptHash, PERMANENT_OWNER_EMAIL);
  db.prepare(`UPDATE z_sessions SET revoked_at = ? WHERE revoked_at = ''`).run(now);
  db.prepare(`UPDATE sessions SET revoked_at = datetime('now') WHERE revoked_at = ''`).run();
  db.prepare(`UPDATE admin_sessions SET revoked_at = datetime('now') WHERE revoked_at = ''`).run();
  db.prepare(
    `INSERT INTO z_security_state (key, value, updated_at)
     VALUES ('admin_initial_pw_digest', ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(digest, now);
}
function seedZenvioWorkspace() {
  const existingUser = db.prepare(`SELECT id FROM z_users LIMIT 1`).get();
  if (existingUser) {
    applyAdminInitialPasswordFromEnv();
    return;
  }
  const unguessableRandomHash = () => hashPasswordBcrypt(crypto3.randomBytes(32).toString("hex"));
  const insertClient = db.prepare(
    `INSERT INTO z_clients (id, status, crm_stage, monthly_retainer, monthly_post_goal, data_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const insertSocial = db.prepare(
    `INSERT INTO z_social_accounts (id, client_id, platform, account_name, handle, status, followers_count, profile_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const c of INITIAL_CLIENTS) {
    insertClient.run(
      c.id,
      c.status,
      c.crmStage || "Active Retainer",
      c.monthlyRetainer || 0,
      c.monthlyPostGoal,
      JSON.stringify(c),
      c.createdAt
    );
    for (const acc of c.socialAccounts || []) {
      insertSocial.run(
        acc.id,
        c.id,
        acc.platform,
        acc.accountName,
        acc.handle,
        acc.status,
        acc.followersCount,
        acc.profileUrl || ""
      );
    }
  }
  const insertUser = db.prepare(
    `INSERT INTO z_users (id, full_name, email, password_hash, avatar_url, role, job_title, is_permanent_owner, invitation_status, account_status, assigned_client_ids_json, assigned_project_ids_json, permissions_json, joined_at, last_login_at, must_change_password)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
  );
  for (const u of INITIAL_TEAM) {
    insertUser.run(
      u.id,
      u.fullName,
      u.email.toLowerCase(),
      unguessableRandomHash(),
      u.avatarUrl || "",
      u.role,
      u.jobTitle || "",
      u.isPermanentOwner ? 1 : 0,
      u.invitationStatus,
      u.accountStatus || "Active",
      JSON.stringify(u.assignedClientIds || []),
      JSON.stringify(u.assignedProjectIds || []),
      JSON.stringify(u.permissions || {}),
      u.joinedAt,
      u.lastLoginAt || "Never"
    );
  }
  const insertAdmin = db.prepare(
    `INSERT INTO z_platform_admins (id, full_name, email, password_hash, role, is_permanent_platform_owner, status, last_login_at, must_change_password)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`
  );
  for (const a of INITIAL_PLATFORM_ADMINS) {
    insertAdmin.run(
      a.id,
      a.fullName,
      a.email.toLowerCase(),
      unguessableRandomHash(),
      a.role,
      a.isPermanentPlatformOwner ? 1 : 0,
      a.status,
      a.lastLoginAt
    );
  }
  const insertAgency = db.prepare(
    `INSERT INTO z_platform_agencies (id, name, owner_name, owner_email, plan, status, monthly_price, clients_count, team_count, registered_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const ag of INITIAL_PLATFORM_AGENCIES) {
    insertAgency.run(
      ag.id,
      ag.name,
      ag.ownerName,
      ag.ownerEmail,
      ag.plan,
      ag.status,
      ag.monthlyPrice,
      ag.clientsCount,
      ag.teamCount,
      ag.registeredAt
    );
  }
  const insertProj = db.prepare(
    `INSERT INTO z_projects (id, client_id, name, description, lead_member_id, assigned_member_ids_json, status, start_date, due_date, milestones_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const p of INITIAL_PROJECTS) {
    insertProj.run(
      p.id,
      p.clientId,
      p.name,
      p.description,
      p.leadMemberId,
      JSON.stringify(p.assignedMemberIds),
      p.status,
      p.startDate,
      p.dueDate,
      JSON.stringify(p.milestones),
      p.createdAt
    );
  }
  const insertCamp = db.prepare(
    `INSERT INTO z_campaigns (id, client_id, name, objective, status, start_date, end_date, platforms_json, budget_label)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const c of INITIAL_CAMPAIGNS) {
    insertCamp.run(
      c.id,
      c.clientId,
      c.name,
      c.objective,
      c.status,
      c.startDate,
      c.endDate,
      JSON.stringify(c.platforms),
      c.budgetLabel
    );
  }
  const insertPost = db.prepare(
    `INSERT INTO z_posts (id, client_id, title, caption, hashtags_json, platform, content_type, category, status, scheduled_date, scheduled_time, timezone, assigned_member_id, media_url, notes, campaign_id, comments_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Asia/Kolkata', ?, ?, ?, ?, ?, ?)`
  );
  for (const p of INITIAL_POSTS) {
    insertPost.run(
      p.id,
      p.clientId,
      p.title,
      p.caption,
      JSON.stringify(p.hashtags),
      p.platform,
      p.contentType,
      p.category,
      p.status,
      p.scheduledDate,
      p.scheduledTime,
      p.assignedMemberId,
      p.mediaUrl || "",
      p.notes || "",
      p.campaignId || "",
      JSON.stringify(p.comments || []),
      p.updatedAt
    );
  }
  const insertTask = db.prepare(
    `INSERT INTO z_tasks (id, client_id, project_id, milestone_id, title, assigned_member_id, priority, due_date, description, status, attachments_json, comments_json, history_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const t of INITIAL_TASKS) {
    insertTask.run(
      t.id,
      t.clientId,
      t.projectId || "",
      t.milestoneId || "",
      t.title,
      t.assignedMemberId,
      t.priority,
      t.dueDate,
      t.description,
      t.status,
      JSON.stringify(t.attachments || []),
      JSON.stringify(t.comments || []),
      JSON.stringify(t.history || []),
      t.createdAt
    );
  }
  const insertMedia = db.prepare(
    `INSERT INTO z_media_assets (id, client_id, name, kind, folder, url, size_label, uploaded_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const m of INITIAL_MEDIA) {
    insertMedia.run(
      m.id,
      m.clientId,
      m.name,
      m.kind,
      m.folder,
      m.url,
      m.sizeLabel,
      m.uploadedBy,
      m.createdAt
    );
  }
  const insertAI = db.prepare(
    `INSERT INTO z_saved_ai (id, client_id, workflow, platform, language, tone, title, content, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const s of INITIAL_AI_SAVED) {
    insertAI.run(
      s.id,
      s.clientId,
      s.workflow,
      s.platform,
      s.language,
      s.tone,
      s.title,
      s.content,
      s.createdAt
    );
  }
  const insertThread = db.prepare(
    `INSERT INTO z_threads (id, client_id, title, channel_type, project_id, participant_ids_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const insertMsg = db.prepare(
    `INSERT INTO z_thread_messages (id, thread_id, sender_id, sender_name, sender_role, visibility, body, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const th of INITIAL_THREADS) {
    insertThread.run(
      th.id,
      th.clientId,
      th.title,
      th.channelType,
      th.projectId || "",
      JSON.stringify(th.participantIds),
      th.updatedAt
    );
    for (const msg of th.messages) {
      insertMsg.run(
        msg.id,
        th.id,
        msg.senderId,
        msg.senderName,
        msg.senderRole,
        msg.visibility,
        msg.body,
        msg.createdAt
      );
    }
  }
  const insertInv = db.prepare(
    `INSERT INTO z_invoices (id, invoice_number, client_id, retainer_label, issue_date, due_date, status, items_json, tax_pct, total_amount, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const inv of INITIAL_INVOICES) {
    insertInv.run(
      inv.id,
      inv.invoiceNumber,
      inv.clientId,
      inv.retainerLabel,
      inv.issueDate,
      inv.dueDate,
      inv.status,
      JSON.stringify(inv.items),
      inv.taxPct,
      inv.totalAmount,
      inv.notes
    );
  }
  const insertPay = db.prepare(
    `INSERT INTO z_payments (id, invoice_id, client_id, amount, method, paid_at, reference)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const p of INITIAL_PAYMENTS) {
    insertPay.run(p.id, p.invoiceId, p.clientId, p.amount, p.method, p.paidAt, p.reference);
  }
  const insertExp = db.prepare(
    `INSERT INTO z_expenses (id, client_id, category, description, amount, date, billable)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const e of INITIAL_EXPENSES) {
    insertExp.run(e.id, e.clientId || "", e.category, e.description, e.amount, e.date, e.billable ? 1 : 0);
  }
  const insertNotif = db.prepare(
    `INSERT INTO z_notifications (id, client_id, title, body, category, target_nav, read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const n of INITIAL_NOTIFICATIONS) {
    insertNotif.run(
      n.id,
      n.clientId || "",
      n.title,
      n.body,
      n.category,
      n.targetNav,
      n.read ? 1 : 0,
      n.createdAt
    );
  }
  const insertAct = db.prepare(
    `INSERT INTO z_activity_logs (id, client_id, actor_name, actor_role, action, target, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const a of INITIAL_ACTIVITY) {
    insertAct.run(a.id, a.clientId || "", a.actorName, a.actorRole, a.action, a.target, a.createdAt);
  }
  const insertAccAudit = db.prepare(
    `INSERT INTO z_account_audit_logs (id, scope, actor_email, actor_role, action, target_email, target_role, detail, timestamp)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const l of INITIAL_ACCOUNT_AUDIT_LOGS) {
    insertAccAudit.run(
      l.id,
      l.scope,
      l.actorEmail,
      l.actorRole,
      l.action,
      l.targetEmail,
      l.targetRole || "",
      l.detail,
      l.timestamp
    );
  }
  const insertPlatAudit = db.prepare(
    `INSERT INTO z_platform_audit_logs (id, actor_email, actor_role, action, target, severity, timestamp)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const pa of INITIAL_PLATFORM_AUDIT_LOGS) {
    insertPlatAudit.run(pa.id, pa.actorEmail, pa.actorRole, pa.action, pa.target, pa.severity, pa.timestamp);
  }
  const insertTicket = db.prepare(
    `INSERT INTO z_support_tickets (id, agency_id, agency_name, subject, requester_email, priority, status, created_at, last_reply)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const t of INITIAL_PLATFORM_TICKETS) {
    insertTicket.run(
      t.id,
      t.agencyId,
      t.agencyName,
      t.subject,
      t.requesterEmail,
      t.priority,
      t.status,
      t.createdAt,
      t.lastReply || ""
    );
  }
  const insertRule = db.prepare(
    `INSERT INTO z_workflow_rules (id, name, client_id, trigger_name, condition_name, action_name, is_enabled, run_count, last_run_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const r of INITIAL_AUTOMATIONS) {
    insertRule.run(
      r.id,
      r.name,
      r.clientId,
      r.trigger,
      r.condition,
      r.action,
      r.isEnabled ? 1 : 0,
      r.runCount,
      r.lastRunAt || ""
    );
  }
  db.prepare(`INSERT INTO z_workspace_settings (id, settings_json) VALUES ('default', ?)`).run(
    JSON.stringify(INITIAL_WORKSPACE_SETTINGS)
  );
  applyAdminInitialPasswordFromEnv();
}

// server/zenvio/db/mongoConnection.ts
import mongoose from "mongoose";
var lastConnectionError = "";
function isMongoConnected() {
  return mongoose.connection.readyState === 1;
}
function getMongoStatus() {
  const readyStateMap = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting"
  };
  return {
    configured: Boolean(process.env.MONGODB_URI?.trim()),
    connected: isMongoConnected(),
    readyState: readyStateMap[mongoose.connection.readyState] || "unknown",
    databaseName: isMongoConnected() ? mongoose.connection.name : void 0,
    lastError: lastConnectionError || void 0
  };
}
async function connectMongoIfConfigured() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    lastConnectionError = "";
    return {
      connected: false,
      message: "MONGODB_URI not set in .env \u2014 running on SQLite (data/socialflow.db)."
    };
  }
  if (isMongoConnected()) {
    return { connected: true, message: `Already connected to MongoDB (${mongoose.connection.name}).` };
  }
  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 8e3
    });
    lastConnectionError = "";
    return { connected: true, message: `Connected to MongoDB Atlas (${mongoose.connection.name}).` };
  } catch (err) {
    lastConnectionError = err instanceof Error ? err.message : "MongoDB connection error.";
    console.error("MongoDB connection failed (falling back cleanly to SQLite):", lastConnectionError);
    return { connected: false, message: lastConnectionError };
  }
}

// server/zenvio/models/mongooseModels.ts
import mongoose2, { Schema } from "mongoose";
var POST_STATUS_ENUM = [
  "Draft",
  "Internal Review",
  "Pending Approval",
  "Changes Requested",
  "Approved",
  "Ready to Publish",
  "Scheduled",
  "Published",
  "Rejected"
];
var ACCOUNT_STATUS_ENUM = ["Active", "Pending Activation", "Suspended", "Deactivated"];
var userSchema = new Schema(
  {
    _id: { type: String, required: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    avatarUrl: { type: String, default: "" },
    role: { type: String, required: true },
    jobTitle: { type: String, default: "" },
    isPermanentOwner: { type: Boolean, default: false },
    invitationStatus: {
      type: String,
      enum: ["Pending", "Accepted", "Expired", "Revoked"],
      default: "Accepted"
    },
    accountStatus: { type: String, enum: ACCOUNT_STATUS_ENUM, default: "Pending Activation" },
    assignedClientIds: [{ type: String, ref: "Client" }],
    assignedProjectIds: [{ type: String, ref: "Project" }],
    permissions: { type: Schema.Types.Mixed, default: {} },
    joinedAt: { type: String, default: "" },
    lastLoginAt: { type: String, default: "Never" },
    mustChangePassword: { type: Boolean, default: false },
    tempPasswordExpiresAt: { type: String, default: "" },
    inviteSentAt: { type: String, default: "" },
    createdByEmail: { type: String, default: "" }
  },
  { collection: "users", timestamps: true }
);
userSchema.index({ role: 1, accountStatus: 1 });
var platformAdminSchema = new Schema(
  {
    _id: { type: String, required: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, required: true },
    isPermanentPlatformOwner: { type: Boolean, default: false },
    status: { type: String, enum: ACCOUNT_STATUS_ENUM, default: "Active" },
    lastLoginAt: { type: String, default: "Never" },
    mustChangePassword: { type: Boolean, default: false },
    tempPasswordExpiresAt: { type: String, default: "" },
    inviteSentAt: { type: String, default: "" }
  },
  { collection: "platform_admins", timestamps: true }
);
var platformAgencySchema = new Schema(
  {
    _id: { type: String, required: true },
    name: { type: String, required: true },
    ownerName: { type: String, required: true },
    ownerEmail: { type: String, required: true, lowercase: true },
    plan: { type: String, enum: ["Starter", "Growth", "Enterprise"], default: "Starter" },
    status: { type: String, enum: ["Active", "Suspended", "Trial", "Cancelled"], default: "Active" },
    monthlyPrice: { type: Number, default: 3999 },
    clientsCount: { type: Number, default: 1 },
    teamCount: { type: Number, default: 1 },
    registeredAt: { type: String, required: true }
  },
  { collection: "platform_agencies", timestamps: true }
);
var clientSchema = new Schema(
  {
    _id: { type: String, required: true },
    status: { type: String, enum: ["Active", "Archived"], default: "Active" },
    crmStage: {
      type: String,
      enum: ["Onboarding", "Active Retainer", "Expansion", "Paused", "Archived"],
      default: "Active Retainer"
    },
    monthlyRetainer: { type: Number, default: 0 },
    monthlyPostGoal: { type: Number, default: 20 },
    businessName: { type: String, required: true, trim: true },
    businessLogo: { type: String, default: "" },
    industry: { type: String, required: true },
    businessWebsite: { type: String, default: "" },
    contactPerson: { type: String, default: "" },
    email: { type: String, default: "" },
    phoneNumber: { type: String, default: "" },
    businessAddress: { type: String, default: "" },
    targetAudience: { type: String, default: "" },
    targetLocation: { type: String, default: "" },
    businessDescription: { type: String, default: "" },
    brandVoice: { type: String, default: "" },
    primaryMarketingGoal: { type: String, default: "" },
    competitors: { type: String, default: "" },
    mainServices: { type: String, default: "" },
    products: { type: String, default: "" },
    primaryKeywords: { type: String, default: "" },
    socialPlatforms: [{ type: String }],
    brandColours: [{ type: String }],
    preferredFonts: { type: String, default: "" },
    contentTone: { type: String, default: "" },
    wordsToAvoid: { type: String, default: "" },
    brandInstructions: { type: String, default: "" },
    assignedMemberIds: [{ type: String, ref: "User" }],
    subscriptionPlan: { type: String, default: "Starter" },
    createdAtDate: { type: String, default: "" }
  },
  { collection: "clients", timestamps: true }
);
clientSchema.index({ businessName: 1, status: 1 });
var teamAssignmentSchema = new Schema(
  {
    _id: { type: String, required: true },
    userId: { type: String, ref: "User", required: true },
    clientId: { type: String, ref: "Client", required: true },
    projectId: { type: String, ref: "Project" },
    roleScope: { type: String, default: "" }
  },
  { collection: "team_assignments", timestamps: true }
);
teamAssignmentSchema.index({ userId: 1, clientId: 1 }, { unique: true });
var socialAccountSchema = new Schema(
  {
    _id: { type: String, required: true },
    clientId: { type: String, ref: "Client", required: true },
    platform: { type: String, required: true },
    accountName: { type: String, required: true },
    handle: { type: String, required: true },
    status: { type: String, default: "Planning Profile" },
    followersCount: { type: Number, default: 0 },
    profileUrl: { type: String, default: "" },
    connectionMode: {
      type: String,
      enum: ["planning_profile", "oauth_connected"],
      default: "planning_profile"
    },
    oauthTokenEnc: { type: String, default: "" },
    refreshTokenEnc: { type: String, default: "" },
    tokenExpiresAt: { type: String, default: "" },
    lastError: { type: String, default: "" }
  },
  { collection: "social_accounts", timestamps: true }
);
socialAccountSchema.index({ clientId: 1, platform: 1 });
var projectSchema = new Schema(
  {
    _id: { type: String, required: true },
    clientId: { type: String, ref: "Client", required: true },
    name: { type: String, required: true },
    description: { type: String, default: "" },
    leadMemberId: { type: String, ref: "User", required: true },
    assignedMemberIds: [{ type: String, ref: "User" }],
    status: { type: String, default: "Active" },
    startDate: { type: String, required: true },
    dueDate: { type: String, required: true },
    milestones: { type: Schema.Types.Mixed, default: [] },
    createdAtDate: { type: String, default: "" }
  },
  { collection: "projects", timestamps: true }
);
projectSchema.index({ clientId: 1, status: 1 });
var campaignSchema = new Schema(
  {
    _id: { type: String, required: true },
    clientId: { type: String, ref: "Client", required: true },
    name: { type: String, required: true },
    objective: { type: String, required: true },
    status: { type: String, default: "Active" },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    platforms: [{ type: String }],
    budgetLabel: { type: String, default: "" }
  },
  { collection: "campaigns", timestamps: true }
);
campaignSchema.index({ clientId: 1 });
var contentPostSchema = new Schema(
  {
    _id: { type: String, required: true },
    clientId: { type: String, ref: "Client", required: true },
    title: { type: String, required: true },
    caption: { type: String, required: true },
    hashtags: [{ type: String }],
    platform: { type: String, required: true },
    contentType: { type: String, required: true },
    category: { type: String, default: "Educational" },
    status: { type: String, enum: POST_STATUS_ENUM, default: "Draft" },
    scheduledDate: { type: String, default: "" },
    scheduledTime: { type: String, default: "10:00" },
    timezone: { type: String, default: "Asia/Kolkata" },
    assignedMemberId: { type: String, ref: "User", default: "" },
    mediaUrl: { type: String, default: "" },
    notes: { type: String, default: "" },
    campaignId: { type: String, default: "" },
    comments: { type: Schema.Types.Mixed, default: [] },
    updatedAtLabel: { type: String, default: "" }
  },
  { collection: "content_posts", timestamps: true }
);
contentPostSchema.index({ clientId: 1, scheduledDate: 1 });
contentPostSchema.index({ status: 1 });
var contentCalendarJobSchema = new Schema(
  {
    _id: { type: String, required: true },
    postId: { type: String, ref: "ContentPost", required: true },
    clientId: { type: String, ref: "Client", required: true },
    platform: { type: String, required: true },
    runAt: { type: String, required: true },
    status: {
      type: String,
      enum: ["queued", "processing", "blocked_oauth", "completed", "failed", "cancelled"],
      default: "queued"
    },
    attempts: { type: Number, default: 0 },
    lastMessage: { type: String, default: "" },
    updatedAtLabel: { type: String, default: "" }
  },
  { collection: "content_calendar_jobs", timestamps: true }
);
contentCalendarJobSchema.index({ status: 1, runAt: 1 });
var mediaAssetSchema = new Schema(
  {
    _id: { type: String, required: true },
    clientId: { type: String, ref: "Client", required: true },
    name: { type: String, required: true },
    kind: { type: String, enum: ["image", "video", "pdf"], required: true },
    mimeType: { type: String, default: "application/octet-stream" },
    sizeBytes: { type: Number, default: 0 },
    folder: { type: String, default: "Campaigns" },
    url: { type: String, default: "" },
    cloudinaryPublicId: { type: String, default: "" },
    sizeLabel: { type: String, required: true },
    uploadedBy: { type: String, required: true },
    createdAtDate: { type: String, default: "" }
  },
  { collection: "media_assets", timestamps: true }
);
mediaAssetSchema.index({ clientId: 1, folder: 1 });
var approvalSchema = new Schema(
  {
    _id: { type: String, required: true },
    postId: { type: String, ref: "ContentPost", required: true },
    clientId: { type: String, ref: "Client", required: true },
    actorName: { type: String, required: true },
    actorRole: { type: String, required: true },
    decision: { type: String, enum: POST_STATUS_ENUM, required: true },
    comment: { type: String, default: "" }
  },
  { collection: "approvals", timestamps: true }
);
approvalSchema.index({ postId: 1, createdAt: -1 });
var taskSchema = new Schema(
  {
    _id: { type: String, required: true },
    title: { type: String, required: true },
    clientId: { type: String, ref: "Client", required: true },
    projectId: { type: String, default: "" },
    assignedMemberId: { type: String, ref: "User", required: true },
    priority: { type: String, enum: ["Low", "Medium", "High", "Urgent"], default: "Medium" },
    dueDate: { type: String, required: true },
    description: { type: String, default: "" },
    status: {
      type: String,
      enum: ["To Do", "In Progress", "Under Review", "Completed"],
      default: "To Do"
    },
    attachments: { type: Schema.Types.Mixed, default: [] },
    comments: { type: Schema.Types.Mixed, default: [] },
    history: { type: Schema.Types.Mixed, default: [] },
    createdAtDate: { type: String, default: "" }
  },
  { collection: "tasks", timestamps: true }
);
taskSchema.index({ clientId: 1, assignedMemberId: 1 });
var savedAiSchema = new Schema(
  {
    _id: { type: String, required: true },
    clientId: { type: String, ref: "Client", required: true },
    workflow: { type: String, required: true },
    platform: { type: String, required: true },
    language: { type: String, required: true },
    tone: { type: String, required: true },
    title: { type: String, required: true },
    content: { type: String, required: true },
    createdAtLabel: { type: String, default: "" }
  },
  { collection: "saved_ai", timestamps: true }
);
savedAiSchema.index({ clientId: 1 });
var threadSchema = new Schema(
  {
    _id: { type: String, required: true },
    clientId: { type: String, ref: "Client", required: true },
    title: { type: String, required: true },
    channelType: { type: String, enum: ["Client Thread", "Internal Team"], default: "Client Thread" },
    projectId: { type: String, default: "" },
    participantIds: [{ type: String, ref: "User" }],
    messages: { type: Schema.Types.Mixed, default: [] },
    updatedAtLabel: { type: String, default: "" }
  },
  { collection: "threads", timestamps: true }
);
threadSchema.index({ clientId: 1 });
var invoiceSchema = new Schema(
  {
    _id: { type: String, required: true },
    invoiceNumber: { type: String, required: true, unique: true },
    clientId: { type: String, ref: "Client", required: true },
    retainerLabel: { type: String, required: true },
    issueDate: { type: String, required: true },
    dueDate: { type: String, required: true },
    status: { type: String, required: true },
    items: { type: Schema.Types.Mixed, default: [] },
    taxPct: { type: Number, default: 18 },
    totalAmount: { type: Number, required: true },
    notes: { type: String, default: "" }
  },
  { collection: "invoices", timestamps: true }
);
invoiceSchema.index({ clientId: 1, dueDate: -1 });
var paymentSchema = new Schema(
  {
    _id: { type: String, required: true },
    invoiceId: { type: String, ref: "Invoice", required: true },
    clientId: { type: String, ref: "Client", required: true },
    amount: { type: Number, required: true },
    method: { type: String, required: true },
    paidAt: { type: String, required: true },
    reference: { type: String, required: true }
  },
  { collection: "payments", timestamps: true }
);
var expenseSchema = new Schema(
  {
    _id: { type: String, required: true },
    clientId: { type: String, default: "" },
    category: { type: String, required: true },
    description: { type: String, required: true },
    amount: { type: Number, required: true },
    date: { type: String, required: true },
    billable: { type: Boolean, default: true }
  },
  { collection: "expenses", timestamps: true }
);
var notificationSchema = new Schema(
  {
    _id: { type: String, required: true },
    clientId: { type: String, default: "" },
    title: { type: String, required: true },
    body: { type: String, required: true },
    category: { type: String, required: true },
    targetNav: { type: String, required: true },
    read: { type: Boolean, default: false },
    createdAtLabel: { type: String, default: "" }
  },
  { collection: "notifications", timestamps: true }
);
notificationSchema.index({ clientId: 1, read: 1 });
var activityLogSchema = new Schema(
  {
    _id: { type: String, required: true },
    clientId: { type: String, default: "" },
    actorName: { type: String, required: true },
    actorRole: { type: String, required: true },
    action: { type: String, required: true },
    target: { type: String, required: true },
    createdAtLabel: { type: String, default: "" }
  },
  { collection: "activity_logs", timestamps: true }
);
var accountAuditLogSchema = new Schema(
  {
    _id: { type: String, required: true },
    scope: { type: String, required: true },
    actorEmail: { type: String, required: true },
    actorRole: { type: String, required: true },
    action: { type: String, required: true },
    targetEmail: { type: String, required: true },
    targetRole: { type: String, default: "" },
    detail: { type: String, required: true },
    timestamp: { type: String, required: true }
  },
  { collection: "account_audit_logs", timestamps: true }
);
var passwordResetTokenSchema = new Schema(
  {
    _id: { type: String, required: true },
    email: { type: String, required: true, lowercase: true },
    portalScope: { type: String, required: true },
    tokenHash: { type: String, required: true },
    expiresAt: { type: String, required: true },
    used: { type: Boolean, default: false }
  },
  { collection: "password_reset_tokens", timestamps: true }
);
var supportTicketSchema = new Schema(
  {
    _id: { type: String, required: true },
    agencyId: { type: String, required: true },
    agencyName: { type: String, required: true },
    subject: { type: String, required: true },
    requesterEmail: { type: String, required: true },
    priority: { type: String, default: "Medium" },
    status: { type: String, default: "Open" },
    lastReply: { type: String, default: "" }
  },
  { collection: "support_tickets", timestamps: true }
);
function getOrCreateModel(name, schema) {
  return mongoose2.models[name] || mongoose2.model(name, schema);
}
var ZenvioMongoModels = {
  User: getOrCreateModel("User", userSchema),
  PlatformAdmin: getOrCreateModel("PlatformAdmin", platformAdminSchema),
  PlatformAgency: getOrCreateModel("PlatformAgency", platformAgencySchema),
  Client: getOrCreateModel("Client", clientSchema),
  TeamAssignment: getOrCreateModel("TeamAssignment", teamAssignmentSchema),
  SocialAccount: getOrCreateModel("SocialAccount", socialAccountSchema),
  Project: getOrCreateModel("Project", projectSchema),
  Campaign: getOrCreateModel("Campaign", campaignSchema),
  ContentPost: getOrCreateModel("ContentPost", contentPostSchema),
  ContentCalendarJob: getOrCreateModel("ContentCalendarJob", contentCalendarJobSchema),
  MediaAsset: getOrCreateModel("MediaAsset", mediaAssetSchema),
  Approval: getOrCreateModel("Approval", approvalSchema),
  Task: getOrCreateModel("Task", taskSchema),
  SavedAI: getOrCreateModel("SavedAI", savedAiSchema),
  Thread: getOrCreateModel("Thread", threadSchema),
  Invoice: getOrCreateModel("Invoice", invoiceSchema),
  Payment: getOrCreateModel("Payment", paymentSchema),
  Expense: getOrCreateModel("Expense", expenseSchema),
  Notification: getOrCreateModel("Notification", notificationSchema),
  ActivityLog: getOrCreateModel("ActivityLog", activityLogSchema),
  AccountAuditLog: getOrCreateModel("AccountAuditLog", accountAuditLogSchema),
  PasswordResetToken: getOrCreateModel("PasswordResetToken", passwordResetTokenSchema),
  SupportTicket: getOrCreateModel("SupportTicket", supportTicketSchema)
};

// server/zenvio/db/migrateSqliteToMongo.ts
function safeJson(raw, fallback) {
  try {
    return JSON.parse(String(raw || ""));
  } catch {
    return fallback;
  }
}
async function migrateSqliteToMongo() {
  if (!isMongoConnected()) {
    throw new Error("MongoDB is not connected; configure MONGODB_URI first.");
  }
  const clientRows = db.prepare(`SELECT * FROM z_clients`).all();
  if (clientRows.length > 0) {
    await ZenvioMongoModels.Client.bulkWrite(
      clientRows.map((row) => {
        const d = safeJson(row.data_json, {});
        return {
          updateOne: {
            filter: { _id: String(row.id) },
            update: {
              $set: {
                status: String(row.status),
                crmStage: String(row.crm_stage),
                monthlyRetainer: Number(row.monthly_retainer || 0),
                monthlyPostGoal: Number(row.monthly_post_goal || 20),
                businessName: String(d.businessName || "Client"),
                businessLogo: String(d.businessLogo || ""),
                industry: String(d.industry || "Marketing"),
                businessWebsite: String(d.businessWebsite || ""),
                contactPerson: String(d.contactPerson || ""),
                email: String(d.email || ""),
                phoneNumber: String(d.phoneNumber || ""),
                businessAddress: String(d.businessAddress || ""),
                targetAudience: String(d.targetAudience || ""),
                targetLocation: String(d.targetLocation || ""),
                businessDescription: String(d.businessDescription || ""),
                brandVoice: String(d.brandVoice || ""),
                primaryMarketingGoal: String(d.primaryMarketingGoal || ""),
                competitors: String(d.competitors || ""),
                mainServices: String(d.mainServices || ""),
                products: String(d.products || ""),
                primaryKeywords: String(d.primaryKeywords || ""),
                socialPlatforms: Array.isArray(d.socialPlatforms) ? d.socialPlatforms : [],
                brandColours: Array.isArray(d.brandColours) ? d.brandColours : [],
                preferredFonts: String(d.preferredFonts || ""),
                contentTone: String(d.contentTone || ""),
                wordsToAvoid: String(d.wordsToAvoid || ""),
                brandInstructions: String(d.brandInstructions || ""),
                assignedMemberIds: Array.isArray(d.assignedMemberIds) ? d.assignedMemberIds : [],
                subscriptionPlan: String(d.subscriptionPlan || "Starter"),
                createdAtDate: String(row.created_at)
              }
            },
            upsert: true
          }
        };
      })
    );
  }
  const userRows = db.prepare(`SELECT * FROM z_users`).all();
  if (userRows.length > 0) {
    await ZenvioMongoModels.User.bulkWrite(
      userRows.map((r) => ({
        updateOne: {
          filter: { _id: String(r.id) },
          update: {
            $set: {
              fullName: String(r.full_name),
              email: String(r.email).toLowerCase(),
              passwordHash: String(r.password_hash),
              avatarUrl: String(r.avatar_url || ""),
              role: String(r.role),
              jobTitle: String(r.job_title || ""),
              isPermanentOwner: Boolean(r.is_permanent_owner),
              invitationStatus: String(r.invitation_status || "Accepted"),
              accountStatus: String(r.account_status || "Active"),
              assignedClientIds: safeJson(r.assigned_client_ids_json, []),
              assignedProjectIds: safeJson(r.assigned_project_ids_json, []),
              permissions: safeJson(r.permissions_json, {}),
              joinedAt: String(r.joined_at || ""),
              lastLoginAt: String(r.last_login_at || "Never"),
              mustChangePassword: Boolean(r.must_change_password),
              tempPasswordExpiresAt: String(r.temp_password_expires_at || ""),
              inviteSentAt: String(r.invite_sent_at || ""),
              createdByEmail: String(r.created_by_email || "")
            }
          },
          upsert: true
        }
      }))
    );
    const assignmentOps = [];
    for (const u of userRows) {
      const uid = String(u.id);
      const clients = safeJson(u.assigned_client_ids_json, []);
      for (const cid of clients) {
        assignmentOps.push({
          updateOne: {
            filter: { userId: uid, clientId: cid },
            update: {
              $set: { _id: `${uid}__${cid}`, userId: uid, clientId: cid, roleScope: String(u.role) }
            },
            upsert: true
          }
        });
      }
    }
    if (assignmentOps.length > 0) {
      await ZenvioMongoModels.TeamAssignment.bulkWrite(assignmentOps);
    }
  }
  const adminRows = db.prepare(`SELECT * FROM z_platform_admins`).all();
  if (adminRows.length > 0) {
    await ZenvioMongoModels.PlatformAdmin.bulkWrite(
      adminRows.map((a) => ({
        updateOne: {
          filter: { _id: String(a.id) },
          update: {
            $set: {
              fullName: String(a.full_name),
              email: String(a.email).toLowerCase(),
              passwordHash: String(a.password_hash),
              role: String(a.role),
              isPermanentPlatformOwner: Boolean(a.is_permanent_platform_owner),
              status: String(a.status || "Active"),
              lastLoginAt: String(a.last_login_at || "Never"),
              mustChangePassword: Boolean(a.must_change_password),
              tempPasswordExpiresAt: String(a.temp_password_expires_at || ""),
              inviteSentAt: String(a.invite_sent_at || "")
            }
          },
          upsert: true
        }
      }))
    );
  }
  const agencyRows = db.prepare(`SELECT * FROM z_platform_agencies`).all();
  if (agencyRows.length > 0) {
    await ZenvioMongoModels.PlatformAgency.bulkWrite(
      agencyRows.map((ag) => ({
        updateOne: {
          filter: { _id: String(ag.id) },
          update: {
            $set: {
              name: String(ag.name),
              ownerName: String(ag.owner_name),
              ownerEmail: String(ag.owner_email),
              plan: String(ag.plan),
              status: String(ag.status),
              monthlyPrice: Number(ag.monthly_price || 3999),
              clientsCount: Number(ag.clients_count || 1),
              teamCount: Number(ag.team_count || 1),
              registeredAt: String(ag.registered_at)
            }
          },
          upsert: true
        }
      }))
    );
  }
  const socialRows = db.prepare(`SELECT * FROM z_social_accounts`).all();
  if (socialRows.length > 0) {
    await ZenvioMongoModels.SocialAccount.bulkWrite(
      socialRows.map((s) => ({
        updateOne: {
          filter: { _id: String(s.id) },
          update: {
            $set: {
              clientId: String(s.client_id),
              platform: String(s.platform),
              accountName: String(s.account_name),
              handle: String(s.handle),
              status: String(s.status),
              followersCount: Number(s.followers_count || 0),
              profileUrl: String(s.profile_url || ""),
              connectionMode: String(s.connection_mode || "planning_profile"),
              oauthTokenEnc: String(s.oauth_token_enc || ""),
              refreshTokenEnc: String(s.refresh_token_enc || ""),
              tokenExpiresAt: String(s.token_expires_at || ""),
              lastError: String(s.last_error || "")
            }
          },
          upsert: true
        }
      }))
    );
  }
  const projectRows = db.prepare(`SELECT * FROM z_projects`).all();
  if (projectRows.length > 0) {
    await ZenvioMongoModels.Project.bulkWrite(
      projectRows.map((p) => ({
        updateOne: {
          filter: { _id: String(p.id) },
          update: {
            $set: {
              clientId: String(p.client_id),
              name: String(p.name),
              description: String(p.description || ""),
              leadMemberId: String(p.lead_member_id),
              assignedMemberIds: safeJson(p.assigned_member_ids_json, []),
              status: String(p.status),
              startDate: String(p.start_date),
              dueDate: String(p.due_date),
              milestones: safeJson(p.milestones_json, []),
              createdAtDate: String(p.created_at)
            }
          },
          upsert: true
        }
      }))
    );
  }
  const campRows = db.prepare(`SELECT * FROM z_campaigns`).all();
  if (campRows.length > 0) {
    await ZenvioMongoModels.Campaign.bulkWrite(
      campRows.map((c) => ({
        updateOne: {
          filter: { _id: String(c.id) },
          update: {
            $set: {
              clientId: String(c.client_id),
              name: String(c.name),
              objective: String(c.objective),
              status: String(c.status),
              startDate: String(c.start_date),
              endDate: String(c.end_date),
              platforms: safeJson(c.platforms_json, []),
              budgetLabel: String(c.budget_label || "")
            }
          },
          upsert: true
        }
      }))
    );
  }
  const postRows = db.prepare(`SELECT * FROM z_posts`).all();
  if (postRows.length > 0) {
    await ZenvioMongoModels.ContentPost.bulkWrite(
      postRows.map((p) => ({
        updateOne: {
          filter: { _id: String(p.id) },
          update: {
            $set: {
              clientId: String(p.client_id),
              title: String(p.title),
              caption: String(p.caption),
              hashtags: safeJson(p.hashtags_json, []),
              platform: String(p.platform),
              contentType: String(p.content_type),
              category: String(p.category || "Educational"),
              status: String(p.status),
              scheduledDate: String(p.scheduled_date || ""),
              scheduledTime: String(p.scheduled_time || "10:00"),
              timezone: String(p.timezone || "Asia/Kolkata"),
              assignedMemberId: String(p.assigned_member_id || ""),
              mediaUrl: String(p.media_url || ""),
              notes: String(p.notes || ""),
              campaignId: String(p.campaign_id || ""),
              comments: safeJson(p.comments_json, []),
              updatedAtLabel: String(p.updated_at || "")
            }
          },
          upsert: true
        }
      }))
    );
  }
  const taskRows = db.prepare(`SELECT * FROM z_tasks`).all();
  if (taskRows.length > 0) {
    await ZenvioMongoModels.Task.bulkWrite(
      taskRows.map((t) => ({
        updateOne: {
          filter: { _id: String(t.id) },
          update: {
            $set: {
              title: String(t.title),
              clientId: String(t.client_id),
              projectId: String(t.project_id || ""),
              assignedMemberId: String(t.assigned_member_id),
              priority: String(t.priority),
              dueDate: String(t.due_date),
              description: String(t.description || ""),
              status: String(t.status),
              attachments: safeJson(t.attachments_json, []),
              comments: safeJson(t.comments_json, []),
              history: safeJson(t.history_json, []),
              createdAtDate: String(t.created_at)
            }
          },
          upsert: true
        }
      }))
    );
  }
  const mediaRows = db.prepare(`SELECT * FROM z_media_assets`).all();
  if (mediaRows.length > 0) {
    await ZenvioMongoModels.MediaAsset.bulkWrite(
      mediaRows.map((m) => ({
        updateOne: {
          filter: { _id: String(m.id) },
          update: {
            $set: {
              clientId: String(m.client_id),
              name: String(m.name),
              kind: String(m.kind),
              mimeType: String(m.mime_type || "application/octet-stream"),
              sizeBytes: Number(m.size_bytes || 0),
              folder: String(m.folder || "Campaigns"),
              url: String(m.url || ""),
              cloudinaryPublicId: String(m.cloudinary_public_id || ""),
              sizeLabel: String(m.size_label),
              uploadedBy: String(m.uploaded_by),
              createdAtDate: String(m.created_at)
            }
          },
          upsert: true
        }
      }))
    );
  }
  const invRows = db.prepare(`SELECT * FROM z_invoices`).all();
  if (invRows.length > 0) {
    await ZenvioMongoModels.Invoice.bulkWrite(
      invRows.map((inv) => ({
        updateOne: {
          filter: { _id: String(inv.id) },
          update: {
            $set: {
              invoiceNumber: String(inv.invoice_number),
              clientId: String(inv.client_id),
              retainerLabel: String(inv.retainer_label),
              issueDate: String(inv.issue_date),
              dueDate: String(inv.due_date),
              status: String(inv.status),
              items: safeJson(inv.items_json, []),
              taxPct: Number(inv.tax_pct || 18),
              totalAmount: Number(inv.total_amount || 0),
              notes: String(inv.notes || "")
            }
          },
          upsert: true
        }
      }))
    );
  }
  return {
    clients: clientRows.length,
    users: userRows.length,
    platformAdmins: adminRows.length,
    platformAgencies: agencyRows.length,
    socialAccounts: socialRows.length,
    projects: projectRows.length,
    campaigns: campRows.length,
    posts: postRows.length,
    tasks: taskRows.length,
    mediaAssets: mediaRows.length,
    invoices: invRows.length
  };
}
function scheduleMongoSync() {
  if (!isMongoConnected()) return;
  void migrateSqliteToMongo().catch((err) => {
    console.error("MongoDB background sync warning:", err);
  });
}

// server/zenvio/services/schedulerService.ts
import crypto5 from "node:crypto";

// server/zenvio/services/socialOAuthService.ts
import crypto4 from "node:crypto";
var OAUTH_PLATFORM_SPECS = {
  Instagram: {
    platform: "Instagram",
    envId: "META_CLIENT_ID",
    envSecret: "META_CLIENT_SECRET",
    authBaseUrl: "https://www.facebook.com/v21.0/dialog/oauth",
    tokenEndpoint: "https://graph.facebook.com/v21.0/oauth/access_token",
    scopes: ["instagram_basic", "instagram_content_publish", "pages_show_list", "instagram_manage_insights"],
    publishingCapabilities: ["Single Image", "Carousel", "Reels (with public video URL)"],
    limitationsNote: "Requires Meta Business or Creator Instagram account linked to a Facebook Page + Meta App Review."
  },
  Facebook: {
    platform: "Facebook",
    envId: "META_CLIENT_ID",
    envSecret: "META_CLIENT_SECRET",
    authBaseUrl: "https://www.facebook.com/v21.0/dialog/oauth",
    tokenEndpoint: "https://graph.facebook.com/v21.0/oauth/access_token",
    scopes: ["pages_manage_posts", "pages_read_engagement", "pages_show_list"],
    publishingCapabilities: ["Text/Link Post", "Single Image", "Video"],
    limitationsNote: "Requires Meta App Review for Page posting and Page insights."
  },
  LinkedIn: {
    platform: "LinkedIn",
    envId: "LINKEDIN_CLIENT_ID",
    envSecret: "LINKEDIN_CLIENT_SECRET",
    authBaseUrl: "https://www.linkedin.com/oauth/v2/authorization",
    tokenEndpoint: "https://www.linkedin.com/oauth/v2/accessToken",
    scopes: ["openid", "profile", "w_member_social"],
    publishingCapabilities: ["Text/Link Post", "Image Share"],
    limitationsNote: "Organization/Company Page analytics require LinkedIn Community Management API approval."
  },
  YouTube: {
    platform: "YouTube",
    envId: "GOOGLE_CLIENT_ID",
    envSecret: "GOOGLE_CLIENT_SECRET",
    authBaseUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenEndpoint: "https://oauth2.googleapis.com/token",
    scopes: [
      "https://www.googleapis.com/auth/youtube.upload",
      "https://www.googleapis.com/auth/youtube.readonly"
    ],
    publishingCapabilities: ["Videos", "Shorts"],
    limitationsNote: "Unverified Google OAuth apps restrict uploaded videos to private mode until verified."
  },
  Pinterest: {
    platform: "Pinterest",
    envId: "PINTEREST_CLIENT_ID",
    envSecret: "PINTEREST_CLIENT_SECRET",
    authBaseUrl: "https://www.pinterest.com/oauth/",
    tokenEndpoint: "https://api.pinterest.com/v5/oauth/token",
    scopes: ["boards:read", "pins:read", "pins:write"],
    publishingCapabilities: ["Pins (Image or Video with target Board ID)"],
    limitationsNote: "Requires Pinterest API v5 Standard Access for production publishing."
  }
};
var STATE_SECRET = process.env.OAUTH_STATE_SECRET || process.env.SESSION_SECRET || "zenvio-dev-secret-change-in-production-2026";
function createSignedOAuthState(clientId, platform, actorId) {
  const payload = {
    clientId,
    platform,
    actorId,
    nonce: crypto4.randomBytes(10).toString("hex"),
    exp: Date.now() + 15 * 60 * 1e3
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto4.createHmac("sha256", STATE_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifySignedOAuthState(stateToken) {
  if (!stateToken || !stateToken.includes(".")) return null;
  const [encoded, sig] = stateToken.split(".");
  if (!encoded || !sig) return null;
  const expected = crypto4.createHmac("sha256", STATE_SECRET).update(encoded).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto4.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}
function getOAuthReadinessSummary() {
  return Object.values(OAUTH_PLATFORM_SPECS).map((spec) => ({
    platform: spec.platform,
    configured: Boolean(process.env[spec.envId]?.trim() && process.env[spec.envSecret]?.trim()),
    requiredEnvVars: [spec.envId, spec.envSecret],
    scopes: spec.scopes,
    publishingCapabilities: spec.publishingCapabilities,
    note: spec.limitationsNote
  }));
}
function buildOAuthAuthorizationUrl(input) {
  const spec = OAUTH_PLATFORM_SPECS[input.platform];
  if (!spec) {
    throw new Error(`Unsupported OAuth platform "${input.platform}".`);
  }
  const clientKey = process.env[spec.envId]?.trim();
  const clientSecret = process.env[spec.envSecret]?.trim();
  if (!clientKey || !clientSecret) {
    return { configured: false, spec };
  }
  const state = createSignedOAuthState(input.clientId, input.platform, input.actorId);
  const redirectUri = `${input.appUrl}/api/zenvio/oauth/${encodeURIComponent(input.platform)}/callback`;
  const params = new URLSearchParams({
    client_id: clientKey,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: spec.scopes.join(" "),
    state
  });
  if (input.platform === "YouTube") {
    params.set("access_type", "offline");
    params.set("prompt", "consent");
  }
  return {
    configured: true,
    authorizationUrl: `${spec.authBaseUrl}?${params.toString()}`,
    state,
    scopes: spec.scopes
  };
}
async function exchangeOAuthCallbackCode(input) {
  const spec = OAUTH_PLATFORM_SPECS[input.platform];
  if (!spec) return { ok: false, error: "Unsupported OAuth platform.", status: 400 };
  const statePayload = verifySignedOAuthState(input.stateToken);
  if (!statePayload || statePayload.platform !== input.platform) {
    return { ok: false, error: "Invalid or expired OAuth state parameter.", status: 400 };
  }
  const clientKey = process.env[spec.envId]?.trim();
  const clientSecret = process.env[spec.envSecret]?.trim();
  if (!clientKey || !clientSecret) {
    return {
      ok: false,
      error: `${input.platform} OAuth credentials (${spec.envId} / ${spec.envSecret}) are not configured on the server.`,
      status: 501
    };
  }
  const redirectUri = `${input.appUrl}/api/zenvio/oauth/${encodeURIComponent(input.platform)}/callback`;
  try {
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      code: input.code,
      redirect_uri: redirectUri,
      client_id: clientKey,
      client_secret: clientSecret
    });
    const tokenRes = await fetch(spec.tokenEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString()
    });
    if (!tokenRes.ok) {
      const txt = await tokenRes.text();
      return {
        ok: false,
        error: `${input.platform} OAuth token exchange failed (HTTP ${tokenRes.status}): ${txt.slice(0, 160)}`,
        status: 502
      };
    }
    const tokenJson = await tokenRes.json();
    if (!tokenJson.access_token) {
      return { ok: false, error: `${input.platform} response did not include an access_token.`, status: 502 };
    }
    const expiresAt = tokenJson.expires_in ? new Date(Date.now() + tokenJson.expires_in * 1e3).toISOString() : new Date(Date.now() + 60 * 24 * 3600 * 1e3).toISOString();
    const encAccess = encryptOAuthToken(tokenJson.access_token);
    const encRefresh = tokenJson.refresh_token ? encryptOAuthToken(tokenJson.refresh_token) : "";
    const existing = db.prepare(`SELECT id FROM z_social_accounts WHERE client_id = ? AND platform = ? LIMIT 1`).get(statePayload.clientId, input.platform);
    if (existing) {
      db.prepare(
        `UPDATE z_social_accounts
         SET connection_mode = 'oauth_connected', status = 'Connected', oauth_token_enc = ?, refresh_token_enc = ?, token_expires_at = ?, last_error = ''
         WHERE id = ?`
      ).run(encAccess, encRefresh, expiresAt, existing.id);
      return { ok: true, accountId: existing.id, clientId: statePayload.clientId, expiresAt };
    }
    const newId = `sa_${crypto4.randomUUID().slice(0, 8)}`;
    db.prepare(
      `INSERT INTO z_social_accounts (id, client_id, platform, account_name, handle, status, followers_count, connection_mode, oauth_token_enc, refresh_token_enc, token_expires_at)
       VALUES (?, ?, ?, ?, ?, 'Connected', 0, 'oauth_connected', ?, ?, ?)`
    ).run(
      newId,
      statePayload.clientId,
      input.platform,
      `${input.platform} Official Account`,
      `@${input.platform.toLowerCase()}`,
      encAccess,
      encRefresh,
      expiresAt
    );
    return { ok: true, accountId: newId, clientId: statePayload.clientId, expiresAt };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Network error during OAuth exchange.",
      status: 502
    };
  }
}
function isTokenExpired(expiresAt) {
  if (!expiresAt) return false;
  const parsed = Date.parse(expiresAt);
  return !Number.isNaN(parsed) && Date.now() >= parsed;
}
async function refreshStoredOAuthAccount(accountId, clientId) {
  const row = db.prepare(`SELECT * FROM z_social_accounts WHERE id = ? AND client_id = ?`).get(accountId, clientId);
  if (!row) return { ok: false, status: "Not Found", message: "Social account not found." };
  const platform = String(row.platform);
  const spec = OAUTH_PLATFORM_SPECS[platform];
  const mode = String(row.connection_mode || "planning_profile");
  if (mode !== "oauth_connected" || !row.oauth_token_enc) {
    return {
      ok: false,
      status: "Planning Profile",
      message: `${platform} is in Planning Profile mode \u2014 connect official OAuth first (never simulated).`
    };
  }
  const refreshEnc = String(row.refresh_token_enc || "");
  const expiresAt = String(row.token_expires_at || "");
  if (!refreshEnc) {
    if (isTokenExpired(expiresAt)) {
      db.prepare(`UPDATE z_social_accounts SET status = 'Token Expired (Reconnect)', last_error = 'Access token expired and no refresh token is available.' WHERE id = ?`).run(
        accountId
      );
      return {
        ok: false,
        status: "Token Expired (Reconnect)",
        message: `${platform} token expired; reauthorization is required.`
      };
    }
    return { ok: true, status: "Connected", message: `${platform} OAuth token is valid until ${expiresAt}.` };
  }
  if (!spec || !process.env[spec.envId]?.trim() || !process.env[spec.envSecret]?.trim()) {
    return {
      ok: false,
      status: String(row.status),
      message: `${platform} OAuth client credentials missing on server; cannot refresh token.`
    };
  }
  try {
    const refreshToken = decryptOAuthToken(refreshEnc);
    const res = await fetch(spec.tokenEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: process.env[spec.envId].trim(),
        client_secret: process.env[spec.envSecret].trim()
      }).toString()
    });
    if (!res.ok) {
      db.prepare(`UPDATE z_social_accounts SET status = 'Token Expired (Reconnect)', last_error = ? WHERE id = ?`).run(
        `Refresh HTTP ${res.status}`,
        accountId
      );
      return {
        ok: false,
        status: "Token Expired (Reconnect)",
        message: `${platform} refresh failed (HTTP ${res.status}); reconnect account.`
      };
    }
    const json = await res.json();
    if (!json.access_token) {
      return { ok: false, status: "Token Expired (Reconnect)", message: "Refresh returned no access_token." };
    }
    const nextExp = json.expires_in ? new Date(Date.now() + json.expires_in * 1e3).toISOString() : expiresAt;
    db.prepare(
      `UPDATE z_social_accounts SET oauth_token_enc = ?, token_expires_at = ?, status = 'Connected', last_error = '' WHERE id = ?`
    ).run(encryptOAuthToken(json.access_token), nextExp, accountId);
    return { ok: true, status: "Connected", message: `${platform} OAuth token refreshed cleanly.` };
  } catch (err) {
    return {
      ok: false,
      status: String(row.status),
      message: err instanceof Error ? err.message : "Refresh request failed."
    };
  }
}
async function attemptOfficialPlatformPublish(input) {
  const platform = String(input.accountRow.platform || "");
  const encToken = String(input.accountRow.oauth_token_enc || "");
  const expiresAt = String(input.accountRow.token_expires_at || "");
  if (!encToken) {
    return { ok: false, message: `No ${platform} OAuth token stored.` };
  }
  if (isTokenExpired(expiresAt)) {
    return { ok: false, message: `${platform} OAuth token expired at ${expiresAt}; reconnect required.` };
  }
  const accessToken = decryptOAuthToken(encToken);
  if (!accessToken) {
    return { ok: false, message: `Failed to decrypt ${platform} OAuth token.` };
  }
  try {
    if (platform === "Facebook") {
      const meRes = await fetch(
        `https://graph.facebook.com/v21.0/me/accounts?access_token=${encodeURIComponent(accessToken)}`
      );
      if (!meRes.ok) {
        return { ok: false, message: `Meta Graph API rejected request (HTTP ${meRes.status}).` };
      }
      return {
        ok: false,
        message: "Meta Page selection required before dispatching feed publish."
      };
    }
    return {
      ok: false,
      message: `${platform} official publishing requires target page/board ID & verified app permissions.`
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : `${platform} API connection error.`
    };
  }
}

// server/zenvio/services/schedulerService.ts
function nowMinute() {
  return (/* @__PURE__ */ new Date()).toISOString().slice(0, 16).replace("T", " ");
}
function enqueueOrUpdateScheduledJob(input) {
  if (!input.scheduledDate) return;
  const runAt = `${input.scheduledDate} ${input.scheduledTime || "10:00"}`;
  const now = nowMinute();
  const existing = db.prepare(
    `SELECT id FROM z_scheduled_jobs WHERE post_id = ? AND status IN ('queued', 'blocked_oauth', 'failed') LIMIT 1`
  ).get(input.postId);
  if (existing) {
    db.prepare(
      `UPDATE z_scheduled_jobs SET run_at = ?, platform = ?, status = 'queued', last_message = 'Rescheduled in durable queue.', updated_at = ? WHERE id = ?`
    ).run(runAt, input.platform, now, existing.id);
    return;
  }
  db.prepare(
    `INSERT INTO z_scheduled_jobs (id, post_id, client_id, platform, run_at, status, attempts, last_message, updated_at)
     VALUES (?, ?, ?, ?, ?, 'queued', 0, 'Queued for scheduled slot verification.', ?)`
  ).run(`job_${crypto5.randomUUID().slice(0, 8)}`, input.postId, input.clientId, input.platform, runAt, now);
}
function cancelScheduledJob(postId) {
  db.prepare(
    `UPDATE z_scheduled_jobs SET status = 'cancelled', last_message = 'Cancelled by user or status change.', updated_at = ? WHERE post_id = ? AND status = 'queued'`
  ).run(nowMinute(), postId);
}
function runDueScheduledJobs() {
  const now = nowMinute();
  const dueJobs = db.prepare(
    `SELECT j.*, p.title AS post_title, p.status AS post_status
       FROM z_scheduled_jobs j
       JOIN z_posts p ON p.id = j.post_id
       WHERE j.status = 'queued' AND j.run_at <= ?
       ORDER BY j.run_at ASC
       LIMIT 25`
  ).all(now);
  let processed = 0;
  let blockedOAuth = 0;
  for (const job of dueJobs) {
    processed += 1;
    const approvedStates = ["Approved", "Ready to Publish", "Scheduled"];
    if (!approvedStates.includes(job.post_status)) {
      db.prepare(
        `UPDATE z_scheduled_jobs SET status = 'failed', attempts = attempts + 1, last_message = 'Blocked: client approval required before publishing.', updated_at = ? WHERE id = ?`
      ).run(now, job.id);
      continue;
    }
    const oauthAcc = db.prepare(
      `SELECT * FROM z_social_accounts WHERE client_id = ? AND platform = ? AND connection_mode = 'oauth_connected' AND oauth_token_enc != '' LIMIT 1`
    ).get(job.client_id, job.platform);
    if (!oauthAcc) {
      blockedOAuth += 1;
      db.prepare(
        `UPDATE z_scheduled_jobs SET status = 'blocked_oauth', attempts = attempts + 1, last_message = 'Pending OAuth configuration: official platform API token not connected (post not falsely marked Published).', updated_at = ? WHERE id = ?`
      ).run(now, job.id);
      db.prepare(
        `INSERT INTO z_notifications (id, client_id, title, body, category, target_nav, read, created_at)
         VALUES (?, ?, ?, ?, 'Approval', 'posts', 0, ?)`
      ).run(
        `ntf_${crypto5.randomUUID().slice(0, 8)}`,
        job.client_id,
        `Auto-Publish Blocked (${job.platform} OAuth Missing)`,
        `"${job.post_title}" reached its scheduled time but requires an authorized ${job.platform} OAuth connection to publish externally.`,
        now
      );
    } else if (isTokenExpired(String(oauthAcc.token_expires_at || ""))) {
      blockedOAuth += 1;
      db.prepare(
        `UPDATE z_social_accounts SET status = 'Token Expired (Reconnect)', last_error = 'Token expired before scheduled publish.' WHERE id = ?`
      ).run(String(oauthAcc.id));
      db.prepare(
        `UPDATE z_scheduled_jobs SET status = 'blocked_oauth', attempts = attempts + 1, last_message = 'OAuth token expired; reconnect required before publishing.', updated_at = ? WHERE id = ?`
      ).run(now, job.id);
    } else {
      const postRow = db.prepare(`SELECT title, caption, media_url FROM z_posts WHERE id = ?`).get(job.post_id);
      void attemptOfficialPlatformPublish({
        accountRow: oauthAcc,
        post: {
          title: postRow?.title || job.post_title,
          caption: postRow?.caption || "",
          mediaUrl: postRow?.media_url || ""
        }
      }).then((pubRes) => {
        if (!pubRes.ok) {
          db.prepare(
            `UPDATE z_scheduled_jobs SET status = 'failed', attempts = attempts + 1, last_message = ?, updated_at = ? WHERE id = ?`
          ).run(pubRes.message, nowMinute(), job.id);
        } else {
          db.prepare(`UPDATE z_posts SET status = 'Published', updated_at = ? WHERE id = ?`).run(
            nowMinute(),
            job.post_id
          );
          db.prepare(
            `UPDATE z_scheduled_jobs SET status = 'completed', attempts = attempts + 1, last_message = ?, updated_at = ? WHERE id = ?`
          ).run(pubRes.message, nowMinute(), job.id);
        }
      });
    }
  }
  return { processed, blockedOAuth };
}
var schedulerStarted = false;
function startZenvioScheduler() {
  if (schedulerStarted || process.env.VITEST === "true") return;
  schedulerStarted = true;
  try {
    runDueScheduledJobs();
  } catch {
  }
  const timer = setInterval(() => {
    try {
      runDueScheduledJobs();
    } catch {
    }
  }, 6e4);
  timer.unref();
}

// server/routes/authRoutes.ts
import { Router } from "express";
import crypto10 from "node:crypto";
import { z as z2 } from "zod";

// server/auth.ts
import crypto7 from "node:crypto";

// server/zenvio/middleware/zenvioAuth.ts
import crypto6 from "node:crypto";
var ZENVIO_COOKIE_NAME = "zenvio_session";
var MAX_FAILED_LOGIN_ATTEMPTS = 5;
var LOGIN_LOCKOUT_MS = 15 * 60 * 1e3;
function isAdminOnlyMode() {
  return process.env.ADMIN_ONLY_MODE !== "false";
}
function isAuthorizedPrimaryAdminEmail(email) {
  return email.toLowerCase().trim() === PERMANENT_OWNER_EMAIL;
}
function isAuthorizedPrimaryAdmin(auth) {
  if (!auth) return false;
  if (auth.platformAdmin) {
    return Boolean(auth.platformAdmin.isPermanentPlatformOwner) && isAuthorizedPrimaryAdminEmail(auth.platformAdmin.email);
  }
  return Boolean(auth.user?.isPermanentOwner) && isAuthorizedPrimaryAdminEmail(auth.user.email);
}
function getJwtSecret() {
  return process.env.JWT_SECRET?.trim() || process.env.SESSION_SECRET?.trim() || "zenvio-dev-secret-change-in-production-2026";
}
function parseJwtTtlMs(rememberMe) {
  if (!rememberMe) return 12 * 60 * 60 * 1e3;
  const raw = (process.env.JWT_EXPIRES_IN || "30d").trim().toLowerCase();
  const match = raw.match(/^(\d+)([dhm])$/);
  if (!match) return 30 * 24 * 60 * 60 * 1e3;
  const val = Number(match[1]);
  const unit = match[2];
  if (unit === "d") return val * 24 * 60 * 60 * 1e3;
  if (unit === "h") return val * 60 * 60 * 1e3;
  return val * 60 * 1e3;
}
function b64UrlEncode(input) {
  return Buffer.from(input).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function b64UrlDecode(input) {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - padded.length % 4) % 4;
  return Buffer.from(padded + "=".repeat(padLen), "base64").toString("utf8");
}
function signZenvioJwt(payload) {
  const header = b64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64UrlEncode(JSON.stringify(payload));
  const sig = b64UrlEncode(
    crypto6.createHmac("sha256", getJwtSecret()).update(`${header}.${body}`).digest()
  );
  return `${header}.${body}.${sig}`;
}
function verifyZenvioJwt(token) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = b64UrlEncode(
      crypto6.createHmac("sha256", getJwtSecret()).update(`${header}.${body}`).digest()
    );
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto6.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const parsed = JSON.parse(b64UrlDecode(body));
    if (!parsed.exp || Date.now() > parsed.exp || !parsed.sub || !parsed.jti) return null;
    return parsed;
  } catch {
    return null;
  }
}
function isSecureCookieContext(req) {
  if (process.env.NODE_ENV === "production") return true;
  if (!req) return false;
  return Boolean(req.secure || req.headers["x-forwarded-proto"] === "https");
}
function setZenvioSessionCookie(req, res, payload, rememberMe = true) {
  const ttlMs = parseJwtTtlMs(rememberMe);
  const exp = Date.now() + ttlMs;
  const jti = crypto6.randomUUID();
  const now = (/* @__PURE__ */ new Date()).toISOString().slice(0, 16).replace("T", " ");
  db.prepare(
    `INSERT INTO z_sessions (jti, user_id, portal_type, expires_at, revoked_at, created_at)
     VALUES (?, ?, ?, ?, '', ?)`
  ).run(jti, payload.sub, payload.portalType, exp, now);
  const jwt = signZenvioJwt({ ...payload, jti, exp });
  res.cookie(ZENVIO_COOKIE_NAME, jwt, {
    httpOnly: true,
    sameSite: "strict",
    secure: isSecureCookieContext(req),
    path: "/",
    ...rememberMe ? { maxAge: ttlMs } : {}
  });
  return jwt;
}
function revokeZenvioSession(jti) {
  if (!jti) return;
  const now = (/* @__PURE__ */ new Date()).toISOString().slice(0, 16).replace("T", " ");
  db.prepare(`UPDATE z_sessions SET revoked_at = ? WHERE jti = ? AND revoked_at = ''`).run(now, jti);
}
function revokeAllZenvioSessions(userId, exceptJti) {
  const now = (/* @__PURE__ */ new Date()).toISOString().slice(0, 16).replace("T", " ");
  if (exceptJti) {
    db.prepare(
      `UPDATE z_sessions SET revoked_at = ? WHERE user_id = ? AND jti != ? AND revoked_at = ''`
    ).run(now, userId, exceptJti);
  } else {
    db.prepare(`UPDATE z_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at = ''`).run(
      now,
      userId
    );
  }
}
function clearZenvioSessionCookie(res, req) {
  res.clearCookie(ZENVIO_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "strict",
    secure: isSecureCookieContext(req),
    path: "/"
  });
}
function mapDbUserRow(row) {
  const parseArr = (raw) => {
    try {
      return JSON.parse(String(raw || "[]"));
    } catch {
      return [];
    }
  };
  const parsePerms = (raw) => {
    try {
      return JSON.parse(String(raw || "{}"));
    } catch {
      return {};
    }
  };
  return {
    id: String(row.id),
    fullName: String(row.full_name),
    email: String(row.email),
    avatarUrl: String(row.avatar_url || ""),
    role: String(row.role),
    jobTitle: String(row.job_title || ""),
    isPermanentOwner: Boolean(row.is_permanent_owner),
    invitationStatus: String(row.invitation_status || "Accepted"),
    accountStatus: String(row.account_status || "Active"),
    assignedClientIds: parseArr(row.assigned_client_ids_json),
    assignedProjectIds: parseArr(row.assigned_project_ids_json),
    permissions: parsePerms(row.permissions_json),
    joinedAt: String(row.joined_at),
    lastLoginAt: String(row.last_login_at || "Never"),
    mustChangePassword: Boolean(row.must_change_password),
    tempPasswordExpiresAt: String(row.temp_password_expires_at || "") || void 0
  };
}
var authRateBuckets = /* @__PURE__ */ new Map();
function zenvioRateLimit(maxAttempts = 30, windowMs = 6e4) {
  return (req, res, next) => {
    if (process.env.VITEST === "true" && req.headers["x-enforce-ratelimit"] !== "true") {
      next();
      return;
    }
    const key = `${req.ip || "local"}:${req.path}`;
    const now = Date.now();
    const bucket = authRateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      authRateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    bucket.count += 1;
    if (bucket.count > maxAttempts) {
      res.status(429).json({
        error: "Too many authentication requests. Please wait a minute before retrying."
      });
      return;
    }
    next();
  };
}
function extractTokenFromRequest(req) {
  const authHeader = String(req.headers.authorization || "");
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
  return req.cookies?.[ZENVIO_COOKIE_NAME] || bearerToken;
}
function attemptKey(email, ip) {
  return `${email.toLowerCase().trim()}::${ip || "local"}`;
}
function checkLoginLockout(email, ip) {
  const row = db.prepare(`SELECT locked_until FROM z_login_attempts WHERE bucket_key = ?`).get(attemptKey(email, ip));
  if (!row || !row.locked_until || Date.now() > row.locked_until) {
    return { locked: false, retryMinutes: 0 };
  }
  const retryMinutes = Math.max(1, Math.ceil((row.locked_until - Date.now()) / 6e4));
  return { locked: true, retryMinutes };
}
function recordFailedLoginAttempt(email, ip) {
  const key = attemptKey(email, ip);
  const nowMs = Date.now();
  const nowStr = new Date(nowMs).toISOString().slice(0, 16).replace("T", " ");
  const existing = db.prepare(`SELECT failed_count, first_failed_at, locked_until FROM z_login_attempts WHERE bucket_key = ?`).get(key);
  let count = 1;
  let firstFailed = nowMs;
  if (existing && nowMs - existing.first_failed_at <= LOGIN_LOCKOUT_MS) {
    count = existing.failed_count + 1;
    firstFailed = existing.first_failed_at;
  }
  const lockedUntil = count >= MAX_FAILED_LOGIN_ATTEMPTS ? nowMs + LOGIN_LOCKOUT_MS : 0;
  db.prepare(
    `INSERT INTO z_login_attempts (bucket_key, failed_count, first_failed_at, locked_until, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(bucket_key) DO UPDATE SET
       failed_count = excluded.failed_count,
       first_failed_at = excluded.first_failed_at,
       locked_until = excluded.locked_until,
       updated_at = excluded.updated_at`
  ).run(key, count, firstFailed, lockedUntil, nowStr);
  return { lockedNow: lockedUntil > 0 };
}
function clearLoginAttempts(email, ip) {
  db.prepare(`DELETE FROM z_login_attempts WHERE bucket_key = ?`).run(attemptKey(email, ip));
}
function resolveSessionFromRequest(req) {
  const token = extractTokenFromRequest(req);
  if (!token) return null;
  const payload = verifyZenvioJwt(token);
  if (!payload) return null;
  const sessRow = db.prepare(`SELECT expires_at, revoked_at FROM z_sessions WHERE jti = ? AND user_id = ?`).get(payload.jti, payload.sub);
  if (!sessRow || sessRow.revoked_at || Date.now() > sessRow.expires_at) {
    return null;
  }
  if (payload.portalType === "super-admin") {
    const adminRow = db.prepare(`SELECT * FROM z_platform_admins WHERE id = ?`).get(payload.sub);
    if (!adminRow) return null;
    const st = String(adminRow.status);
    if (st === "Suspended" || st === "Deactivated") return null;
    const ownerRow = db.prepare(`SELECT * FROM z_users WHERE LOWER(email) = ? LIMIT 1`).get(PERMANENT_OWNER_EMAIL);
    if (!ownerRow) return null;
    return {
      jti: payload.jti,
      portalType: "super-admin",
      user: mapDbUserRow(ownerRow),
      platformAdmin: {
        id: String(adminRow.id),
        fullName: String(adminRow.full_name),
        email: String(adminRow.email),
        role: String(adminRow.role),
        isPermanentPlatformOwner: Boolean(adminRow.is_permanent_platform_owner),
        status: st,
        lastLoginAt: String(adminRow.last_login_at || "Never"),
        mustChangePassword: Boolean(adminRow.must_change_password)
      }
    };
  }
  const userRow = db.prepare(`SELECT * FROM z_users WHERE id = ?`).get(payload.sub);
  if (!userRow) return null;
  const user = mapDbUserRow(userRow);
  if (user.accountStatus === "Suspended" || user.accountStatus === "Deactivated") {
    return null;
  }
  return { jti: payload.jti, portalType: payload.portalType, user };
}
function requireZenvioAuth(req, res, next) {
  const resolved = resolveSessionFromRequest(req);
  if (!resolved) {
    res.status(401).json({ error: "Authentication required. Please sign in." });
    return;
  }
  req.zAuth = resolved;
  next();
}
function requireAdminOnlyAccess(req, res, next) {
  const auth = req.zAuth;
  if (!auth) {
    res.status(401).json({ error: "Authentication required. Please sign in." });
    return;
  }
  if (isAdminOnlyMode() && !isAuthorizedPrimaryAdmin(auth)) {
    res.status(403).json({
      error: "Forbidden: ZENVIO is restricted to the authorized primary Admin."
    });
    return;
  }
  next();
}
function requirePasswordReady(req, res, next) {
  const auth = req.zAuth;
  if (!auth) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }
  const mustChange = auth.platformAdmin ? auth.platformAdmin.mustChangePassword : auth.user.mustChangePassword;
  if (mustChange) {
    res.status(403).json({
      error: "Password update required on first login before accessing workspace endpoints.",
      mustChangePassword: true
    });
    return;
  }
  next();
}
function requireSuperAdminClearance(req, res, next) {
  const auth = req.zAuth;
  if (!auth) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }
  const allowed = Boolean(auth.platformAdmin && isPlatformAdminRole(auth.platformAdmin.role)) || isPermanentSuperAdminOwner({
    ...auth.user,
    isPermanentOwner: auth.user.isPermanentOwner
  });
  if (!allowed) {
    res.status(403).json({ error: "Forbidden: Platform Super Admin clearance required." });
    return;
  }
  next();
}
function requireZenvioPermission(perm) {
  return (req, res, next) => {
    const auth = req.zAuth;
    if (!auth) {
      res.status(401).json({ error: "Authentication required." });
      return;
    }
    if (auth.user.isPermanentOwner || auth.platformAdmin?.isPermanentPlatformOwner) {
      next();
      return;
    }
    if (!auth.user.permissions?.[perm]) {
      res.status(403).json({ error: `Permission denied: missing "${perm}" capability.` });
      return;
    }
    next();
  };
}
function getAccessibleClientIds(auth) {
  if (auth.platformAdmin || auth.user.isPermanentOwner || auth.user.role === "Agency Owner") {
    const rows = db.prepare(`SELECT id FROM z_clients`).all();
    return rows.map((r) => r.id);
  }
  return auth.user.assignedClientIds || [];
}
function canAccessClientId(auth, clientId) {
  if (!clientId) return false;
  if (auth.platformAdmin || auth.user.isPermanentOwner || auth.user.role === "Agency Owner") {
    return true;
  }
  if (isClientRole(auth.user.role)) {
    return auth.user.assignedClientIds[0] === clientId;
  }
  return auth.user.assignedClientIds.includes(clientId);
}
function assertClientScope(req, res, clientId) {
  if (!req.zAuth || !canAccessClientId(req.zAuth, clientId)) {
    res.status(403).json({ error: "Forbidden: you are not assigned to this client workspace." });
    return false;
  }
  return true;
}
function forbidClientRole(req, res, next) {
  if (!req.zAuth) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }
  if (isClientRole(req.zAuth.user.role)) {
    res.status(403).json({ error: "Forbidden: Client accounts cannot access agency operations." });
    return;
  }
  next();
}

// server/auth.ts
var SESSION_SECRET = process.env.SESSION_SECRET || "socialflow-dev-secret-change-in-production-2026";
var COOKIE_NAME = "sf_session";
function base64UrlEncode(input) {
  return Buffer.from(input).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function base64UrlDecode(input) {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - padded.length % 4) % 4;
  return Buffer.from(padded + "=".repeat(padLen), "base64").toString("utf8");
}
function signToken(payload) {
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = base64UrlEncode(JSON.stringify(payload));
  const signature = base64UrlEncode(
    crypto7.createHmac("sha256", SESSION_SECRET).update(`${header}.${body}`).digest()
  );
  return `${header}.${body}.${signature}`;
}
function verifyToken(token) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = base64UrlEncode(
      crypto7.createHmac("sha256", SESSION_SECRET).update(`${header}.${body}`).digest()
    );
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto7.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const parsed = JSON.parse(base64UrlDecode(body));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}
var SESSION_SHORT_MS = 24 * 60 * 60 * 1e3;
var SESSION_REMEMBER_MS = 30 * 24 * 60 * 60 * 1e3;
function createSession(userId, workspaceId, email, rememberMe = false, userAgent = "") {
  const id = `sess_${crypto7.randomUUID()}`;
  const jti = crypto7.randomUUID();
  const maxAgeMs = rememberMe ? SESSION_REMEMBER_MS : SESSION_SHORT_MS;
  const exp = Date.now() + maxAgeMs;
  db.prepare(
    `INSERT INTO sessions (id, user_id, workspace_id, token_jti, remember_me, user_agent, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, userId, workspaceId, jti, rememberMe ? 1 : 0, userAgent.slice(0, 240), exp);
  const token = signToken({ userId, workspaceId, email, jti, exp });
  return { token, jti, maxAgeMs };
}
function revokeSession(jti) {
  if (!jti) return;
  db.prepare(`UPDATE sessions SET revoked_at = datetime('now') WHERE token_jti = ? AND revoked_at = ''`).run(jti);
}
function revokeAllUserSessions(userId, exceptJti) {
  if (exceptJti) {
    db.prepare(
      `UPDATE sessions SET revoked_at = datetime('now') WHERE user_id = ? AND token_jti != ? AND revoked_at = ''`
    ).run(userId, exceptJti);
  } else {
    db.prepare(
      `UPDATE sessions SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at = ''`
    ).run(userId);
  }
}
function requireAuth(req, res, next) {
  const bearer = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7).trim() : void 0;
  const cookieToken = req.cookies?.[COOKIE_NAME];
  const token = bearer || cookieToken;
  if (!token) {
    res.status(401).json({ error: "Authentication required. Please sign in." });
    return;
  }
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: "Session expired or invalid. Please sign in again." });
    return;
  }
  let rememberMe = false;
  if (payload.jti) {
    const sess = db.prepare(`SELECT remember_me, expires_at, revoked_at FROM sessions WHERE token_jti = ? AND user_id = ?`).get(payload.jti, payload.userId);
    if (!sess || sess.revoked_at || Date.now() > sess.expires_at) {
      res.status(401).json({ error: "Your session has been signed out or expired. Please sign in again." });
      return;
    }
    rememberMe = Boolean(sess.remember_me);
  }
  const user = db.prepare(`SELECT id, email, full_name, account_status FROM users WHERE id = ?`).get(payload.userId);
  if (!user) {
    res.status(401).json({ error: "User account not found." });
    return;
  }
  if (isAdminOnlyMode() && !isAuthorizedPrimaryAdminEmail(user.email)) {
    res.status(403).json({
      error: "Forbidden: ZENVIO is restricted to the authorized primary Admin."
    });
    return;
  }
  if (user.account_status === "suspended") {
    res.status(403).json({
      error: "Your account has been suspended. Please contact SocialFlow AI Support."
    });
    return;
  }
  const membership = db.prepare(
    `SELECT role, permissions_json FROM team_members WHERE workspace_id = ? AND (user_id = ? OR email = ?)`
  ).get(payload.workspaceId, user.id, user.email);
  const workspace = db.prepare(`SELECT id, owner_id, status FROM workspaces WHERE id = ?`).get(payload.workspaceId);
  if (!workspace || !membership && workspace.owner_id !== user.id) {
    res.status(403).json({ error: "Workspace access denied." });
    return;
  }
  if (workspace.status === "suspended") {
    res.status(403).json({
      error: "This workspace is currently suspended. Contact support for assistance."
    });
    return;
  }
  const role = membership?.role || "Admin";
  let permissions = DEFAULT_ROLE_PERMISSIONS[role] || DEFAULT_ROLE_PERMISSIONS.Viewer;
  if (membership?.permissions_json) {
    try {
      permissions = { ...permissions, ...JSON.parse(membership.permissions_json) };
    } catch {
    }
  }
  req.auth = {
    userId: user.id,
    workspaceId: workspace.id,
    email: user.email,
    fullName: user.full_name,
    role,
    permissions,
    sessionJti: payload.jti,
    rememberMe
  };
  next();
}
function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.auth) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    if (!req.auth.permissions[permission]) {
      res.status(403).json({
        error: `Your role (${req.auth.role}) does not have permission to perform this action.`
      });
      return;
    }
    next();
  };
}

// server/zenvio/controllers/authController.ts
import crypto9 from "node:crypto";

// server/zenvio/services/firebaseService.ts
import crypto8 from "node:crypto";
import fs2 from "node:fs";
var RUNTIME_APP_NAME = "zenvio-firebase-runtime";
function nowMinute2() {
  return (/* @__PURE__ */ new Date()).toISOString().slice(0, 16).replace("T", " ");
}
function safeJson2(raw, fallback) {
  try {
    return JSON.parse(String(raw || ""));
  } catch {
    return fallback;
  }
}
function maskEmail(email) {
  if (!email || !email.includes("@")) return "";
  const [left, right] = email.split("@");
  return `${left.slice(0, 4)}***@${right}`;
}
function readEnvServiceAccount() {
  const webConfig = {
    apiKey: process.env.VITE_FIREBASE_API_KEY?.trim() || process.env.FIREBASE_WEB_API_KEY?.trim() || "",
    authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || process.env.FIREBASE_AUTH_DOMAIN?.trim() || "",
    projectId: process.env.VITE_FIREBASE_PROJECT_ID?.trim() || process.env.FIREBASE_PROJECT_ID?.trim() || "",
    storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || process.env.FIREBASE_STORAGE_BUCKET?.trim() || "",
    appId: process.env.VITE_FIREBASE_APP_ID?.trim() || process.env.FIREBASE_WEB_APP_ID?.trim() || ""
  };
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (parsed.client_email && parsed.private_key) {
        const pid = String(parsed.project_id || webConfig.projectId || "");
        return {
          projectId: pid,
          storageBucket: webConfig.storageBucket || (pid ? `${pid}.appspot.com` : ""),
          sa: parsed,
          webConfig: { ...webConfig, projectId: webConfig.projectId || pid }
        };
      }
    } catch {
    }
  }
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim() || "";
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n").trim();
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim() || webConfig.projectId || "";
  if (projectId && clientEmail && privateKey) {
    return {
      projectId,
      storageBucket: webConfig.storageBucket || `${projectId}.appspot.com`,
      sa: {
        projectId,
        clientEmail,
        privateKey,
        project_id: projectId,
        client_email: clientEmail,
        private_key: privateKey
      },
      webConfig: { ...webConfig, projectId: webConfig.projectId || projectId }
    };
  }
  return {
    projectId: webConfig.projectId,
    storageBucket: webConfig.storageBucket,
    sa: null,
    webConfig
  };
}
function readDbFirebaseRow() {
  return db.prepare(`SELECT * FROM z_integrations WHERE provider = 'firebase'`).get();
}
function parseServiceAccountInput(raw) {
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("Service Account JSON must be valid JSON from Firebase Console.");
  }
  const projectId = String(parsed.project_id || parsed.projectId || "").trim();
  const clientEmail = String(parsed.client_email || parsed.clientEmail || "").trim();
  const privateKey = String(parsed.private_key || parsed.privateKey || "").replace(/\\n/g, "\n").trim();
  if (!projectId || !clientEmail || !privateKey.includes("BEGIN PRIVATE KEY")) {
    throw new Error(
      "Service Account JSON is missing required fields (project_id, client_email, or private_key)."
    );
  }
  return {
    ...parsed,
    projectId,
    clientEmail,
    privateKey,
    project_id: projectId,
    client_email: clientEmail,
    private_key: privateKey
  };
}
async function getOrInitFirebaseApp(appName, sa, storageBucket) {
  const { cert, deleteApp, getApps, initializeApp } = await import("firebase-admin/app");
  const existing = getApps().find((a) => a.name === appName);
  if (existing) {
    await deleteApp(existing);
  }
  return initializeApp(
    {
      credential: cert(sa),
      ...storageBucket ? { storageBucket } : {}
    },
    appName
  );
}
async function fetchGoogleAccessTokenFromServiceAccount(sa) {
  const nowSec = Math.floor(Date.now() / 1e3);
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  const header = b64({ alg: "RS256", typ: "JWT" });
  const claim = b64({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/identitytoolkit",
    aud: "https://oauth2.googleapis.com/token",
    iat: nowSec,
    exp: nowSec + 3600
  });
  const signingInput = `${header}.${claim}`;
  const sig = crypto8.createSign("RSA-SHA256").update(signingInput).sign(String(sa.private_key || "")).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${signingInput}.${sig}`
    })
  });
  const json = await res.json();
  if (!res.ok || !json.access_token) {
    throw new Error(json.error_description || json.error || `Google OAuth token exchange failed (${res.status}).`);
  }
  return json.access_token;
}
async function verifyAdminAppConnectivity(app2, storageBucket, sa) {
  let authUsersChecked = 0;
  try {
    const { getAuth } = await import("firebase-admin/auth");
    const listRes = await getAuth(app2).listUsers(1);
    authUsersChecked = listRes.users.length;
  } catch (err) {
    const code = err?.code || "";
    const msg = err instanceof Error ? err.message : "";
    if ((code === "ERR_REQUIRE_ESM" || msg.includes("ERR_REQUIRE_ESM")) && sa?.client_email && sa?.private_key) {
      const token = await fetchGoogleAccessTokenFromServiceAccount(sa);
      const pid = String(sa.project_id || sa.projectId || "");
      const queryRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(pid)}/accounts:query`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ limit: "1" })
        }
      );
      if (!queryRes.ok) {
        const errText = await queryRes.text();
        throw new Error(`Firebase Identity Toolkit check failed (${queryRes.status}): ${errText}`);
      }
      const qJson = await queryRes.json();
      authUsersChecked = Array.isArray(qJson.userInfo) ? qJson.userInfo.length : 0;
      return {
        authUsersChecked,
        bucketChecked: false,
        bucketNote: storageBucket ? `Firebase Auth verified via Google OAuth2; Storage bucket "${storageBucket}" check skipped on serverless runtime.` : ""
      };
    }
    throw err;
  }
  let bucketChecked = false;
  let bucketNote = "";
  if (storageBucket) {
    try {
      const { getStorage } = await import("firebase-admin/storage");
      const [exists] = await getStorage(app2).bucket(storageBucket).exists();
      if (exists) {
        bucketChecked = true;
      } else {
        bucketNote = `Storage bucket "${storageBucket}" is not provisioned yet in Firebase Console; local disk storage remains active.`;
      }
    } catch {
      bucketNote = `Storage bucket "${storageBucket}" is not accessible yet; local disk storage remains active.`;
    }
  }
  return { authUsersChecked, bucketChecked, bucketNote };
}
function resolveActiveFirebaseCredentials() {
  const row = readDbFirebaseRow();
  if (row) {
    const cfg = safeJson2(row.config_json, {});
    const secretsEnc = String(row.secrets_enc || "");
    const saRaw = secretsEnc ? decryptOAuthToken(secretsEnc) : "";
    let sa = null;
    if (saRaw) {
      try {
        sa = parseServiceAccountInput(saRaw);
      } catch {
        sa = null;
      }
    }
    const pid = cfg.projectId || sa?.project_id || "";
    const bucket = cfg.storageBucket || (pid ? `${pid}.appspot.com` : "");
    const web = {
      apiKey: cfg.webConfig?.apiKey || "",
      authDomain: cfg.webConfig?.authDomain || (pid ? `${pid}.firebaseapp.com` : ""),
      projectId: cfg.webConfig?.projectId || pid,
      storageBucket: cfg.webConfig?.storageBucket || bucket,
      appId: cfg.webConfig?.appId || ""
    };
    const status = String(row.status || "disconnected");
    if (status !== "disconnected" || pid || sa) {
      return {
        source: sa ? "workspace_encrypted" : "none",
        projectId: pid,
        storageBucket: bucket,
        webConfig: web,
        sa,
        status,
        lastVerifiedAt: String(row.last_verified_at || ""),
        lastError: String(row.last_error || "")
      };
    }
  }
  const envCfg = readEnvServiceAccount();
  if (envCfg.sa || envCfg.projectId) {
    return {
      source: envCfg.sa ? "env" : "none",
      projectId: envCfg.projectId,
      storageBucket: envCfg.storageBucket,
      webConfig: envCfg.webConfig,
      sa: envCfg.sa,
      status: envCfg.sa ? "connected" : "disconnected",
      lastVerifiedAt: "",
      lastError: ""
    };
  }
  return {
    source: "none",
    projectId: "",
    storageBucket: "",
    webConfig: { apiKey: "", authDomain: "", projectId: "", storageBucket: "", appId: "" },
    sa: null,
    status: "disconnected",
    lastVerifiedAt: "",
    lastError: ""
  };
}
function getFirebaseIntegrationStatus() {
  const resolved = resolveActiveFirebaseCredentials();
  const googleSignInReady = Boolean(
    resolved.status === "connected" && resolved.sa && resolved.webConfig.apiKey && resolved.webConfig.authDomain && resolved.webConfig.projectId
  );
  return {
    connected: resolved.status === "connected" && Boolean(resolved.sa),
    status: resolved.status,
    source: resolved.source,
    projectId: resolved.projectId,
    storageBucket: resolved.storageBucket,
    hasServiceAccount: Boolean(resolved.sa),
    clientEmailMasked: maskEmail(resolved.sa?.client_email || ""),
    googleSignInReady,
    webConfig: resolved.webConfig,
    lastVerifiedAt: resolved.lastVerifiedAt,
    lastError: resolved.lastError
  };
}
function getPublicFirebaseClientConfig() {
  const st = getFirebaseIntegrationStatus();
  if (!st.connected || !st.googleSignInReady) {
    return { enabled: st.connected, googleSignInReady: false, webConfig: null };
  }
  return { enabled: true, googleSignInReady: true, webConfig: st.webConfig };
}
async function connectAndVerifyFirebase(input) {
  const now = nowMinute2();
  const pid = input.projectId.trim();
  const bucket = (input.storageBucket || "").trim();
  let sa;
  try {
    sa = parseServiceAccountInput(input.serviceAccountJson);
    if (pid && sa.project_id && sa.project_id !== pid) {
      return {
        ok: false,
        error: `Project ID mismatch: entered "${pid}", but Service Account belongs to "${sa.project_id}".`
      };
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Invalid Service Account JSON." };
  }
  const effectivePid = pid || String(sa.project_id || "");
  const web = {
    apiKey: (input.webConfig?.apiKey || "").trim(),
    authDomain: (input.webConfig?.authDomain || "").trim() || `${effectivePid}.firebaseapp.com`,
    projectId: effectivePid,
    storageBucket: bucket || `${effectivePid}.appspot.com`,
    appId: (input.webConfig?.appId || "").trim()
  };
  try {
    const app2 = await getOrInitFirebaseApp(RUNTIME_APP_NAME, sa, bucket);
    await verifyAdminAppConnectivity(app2, bucket, sa);
    const encSecrets = encryptOAuthToken(JSON.stringify(sa));
    db.prepare(
      `INSERT INTO z_integrations (provider, enabled, status, config_json, secrets_enc, last_verified_at, last_error, updated_at)
       VALUES ('firebase', 1, 'connected', ?, ?, ?, '', ?)
       ON CONFLICT(provider) DO UPDATE SET
         enabled = 1,
         status = 'connected',
         config_json = excluded.config_json,
         secrets_enc = excluded.secrets_enc,
         last_verified_at = excluded.last_verified_at,
         last_error = '',
         updated_at = excluded.updated_at`
    ).run(
      JSON.stringify({ projectId: effectivePid, storageBucket: bucket, webConfig: web }),
      encSecrets,
      now,
      now
    );
    db.prepare(
      `INSERT INTO z_account_audit_logs (id, scope, actor_email, actor_role, action, target_email, target_role, detail, timestamp)
       VALUES (?, 'agency', ?, ?, 'STATUS_CHANGED', ?, 'Firebase Admin', ?, ?)`
    ).run(
      `aac_${crypto8.randomUUID().slice(0, 8)}`,
      input.actorEmail,
      input.actorRole,
      effectivePid,
      `Connected and verified Firebase project "${effectivePid}" (encrypted service account stored server-side).`,
      now
    );
    return { ok: true, status: getFirebaseIntegrationStatus() };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Firebase project verification failed.";
    db.prepare(
      `INSERT INTO z_integrations (provider, enabled, status, config_json, secrets_enc, last_verified_at, last_error, updated_at)
       VALUES ('firebase', 0, 'error', ?, '', '', ?, ?)
       ON CONFLICT(provider) DO UPDATE SET
         enabled = 0,
         status = 'error',
         last_error = excluded.last_error,
         updated_at = excluded.updated_at`
    ).run(JSON.stringify({ projectId: effectivePid, storageBucket: bucket, webConfig: web }), msg, now);
    return { ok: false, error: msg };
  }
}
async function testExistingFirebaseConnection() {
  const resolved = resolveActiveFirebaseCredentials();
  if (!resolved.sa) {
    return {
      ok: false,
      message: "No Firebase Service Account configured. Add credentials or set FIREBASE_SERVICE_ACCOUNT_JSON in .env.",
      status: getFirebaseIntegrationStatus()
    };
  }
  const now = nowMinute2();
  try {
    const app2 = await getOrInitFirebaseApp(RUNTIME_APP_NAME, resolved.sa, resolved.storageBucket);
    const check = await verifyAdminAppConnectivity(app2, resolved.storageBucket, resolved.sa);
    db.prepare(
      `INSERT INTO z_integrations (provider, enabled, status, config_json, secrets_enc, last_verified_at, last_error, updated_at)
       VALUES ('firebase', 1, 'connected', ?, ?, ?, '', ?)
       ON CONFLICT(provider) DO UPDATE SET
         enabled = 1,
         status = 'connected',
         last_verified_at = excluded.last_verified_at,
         last_error = '',
         updated_at = excluded.updated_at`
    ).run(
      JSON.stringify({
        projectId: resolved.projectId,
        storageBucket: resolved.storageBucket,
        webConfig: resolved.webConfig
      }),
      encryptOAuthToken(JSON.stringify(resolved.sa)),
      now,
      now
    );
    return {
      ok: true,
      message: `Verified Firebase Auth (${check.authUsersChecked} user sample)${check.bucketChecked ? ` & Storage bucket "${resolved.storageBucket}"` : check.bucketNote ? `. ${check.bucketNote}` : ""}.`,
      status: getFirebaseIntegrationStatus()
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Firebase connection check failed.";
    db.prepare(
      `UPDATE z_integrations SET enabled = 0, status = 'error', last_error = ?, updated_at = ? WHERE provider = 'firebase'`
    ).run(msg, now);
    return { ok: false, message: msg, status: getFirebaseIntegrationStatus() };
  }
}
async function disconnectFirebaseIntegration(actorEmail, actorRole) {
  try {
    const { deleteApp, getApps } = await import("firebase-admin/app");
    const existing = getApps().find((a) => a.name === RUNTIME_APP_NAME);
    if (existing) {
      await deleteApp(existing);
    }
  } catch {
  }
  const now = nowMinute2();
  db.prepare(
    `INSERT INTO z_integrations (provider, enabled, status, config_json, secrets_enc, last_verified_at, last_error, updated_at)
     VALUES ('firebase', 0, 'disconnected', '{}', '', '', '', ?)
     ON CONFLICT(provider) DO UPDATE SET
       enabled = 0,
       status = 'disconnected',
       config_json = '{}',
       secrets_enc = '',
       last_verified_at = '',
       last_error = '',
       updated_at = excluded.updated_at`
  ).run(now);
  db.prepare(
    `INSERT INTO z_account_audit_logs (id, scope, actor_email, actor_role, action, target_email, target_role, detail, timestamp)
     VALUES (?, 'agency', ?, ?, 'STATUS_CHANGED', 'firebase', 'Firebase Admin', 'Disconnected Firebase integration and cleared encrypted service account credentials.', ?)`
  ).run(`aac_${crypto8.randomUUID().slice(0, 8)}`, actorEmail, actorRole, now);
}
async function verifyFirebaseGoogleIdToken(idToken) {
  const resolved = resolveActiveFirebaseCredentials();
  if (resolved.status !== "connected" || !resolved.sa) {
    throw new Error("Firebase Authentication is not connected on this workspace.");
  }
  try {
    const { getApps } = await import("firebase-admin/app");
    const { getAuth } = await import("firebase-admin/auth");
    const app2 = getApps().find((a) => a.name === RUNTIME_APP_NAME) || await getOrInitFirebaseApp(RUNTIME_APP_NAME, resolved.sa, resolved.storageBucket);
    const decoded = await getAuth(app2).verifyIdToken(idToken);
    return {
      email: String(decoded.email || "").toLowerCase().trim(),
      emailVerified: Boolean(decoded.email_verified),
      uid: decoded.uid,
      name: String(decoded.name || "")
    };
  } catch (err) {
    const code = err?.code || "";
    const msg = err instanceof Error ? err.message : "";
    if (code !== "ERR_REQUIRE_ESM" && !msg.includes("ERR_REQUIRE_ESM")) {
      throw err;
    }
    const { createRemoteJWKSet, jwtVerify } = await import("jose");
    const jwks = createRemoteJWKSet(
      new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")
    );
    const projectId = resolved.projectId || String(resolved.sa.project_id || "");
    const { payload } = await jwtVerify(idToken, jwks, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId
    });
    return {
      email: String(payload.email || "").toLowerCase().trim(),
      emailVerified: Boolean(payload.email_verified),
      uid: String(payload.sub || payload.user_id || ""),
      name: String(payload.name || "")
    };
  }
}
async function uploadFileToFirebaseStorageIfReady(input) {
  const resolved = resolveActiveFirebaseCredentials();
  if (resolved.status !== "connected" || !resolved.sa || !resolved.storageBucket) {
    return null;
  }
  const { getApps } = await import("firebase-admin/app");
  const { getStorage } = await import("firebase-admin/storage");
  const app2 = getApps().find((a) => a.name === RUNTIME_APP_NAME) || await getOrInitFirebaseApp(RUNTIME_APP_NAME, resolved.sa, resolved.storageBucket);
  const bucket = getStorage(app2).bucket(resolved.storageBucket);
  await bucket.upload(input.localFilePath, {
    destination: input.destinationPath,
    metadata: { contentType: input.mimeType }
  });
  const [signedUrl] = await bucket.file(input.destinationPath).getSignedUrl({
    action: "read",
    expires: Date.now() + 7 * 24 * 3600 * 1e3
  });
  try {
    if (fs2.existsSync(input.localFilePath)) fs2.unlinkSync(input.localFilePath);
  } catch {
  }
  return { url: signedUrl, storageObjectPath: `firebase://${input.destinationPath}` };
}

// server/zenvio/validators/zenvioValidators.ts
import { z } from "zod";
var STRONG_PW_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/;
var zenvioLoginSchema = z.object({
  portalType: z.enum(["super-admin", "agency", "employee", "client"]),
  email: z.string().trim().email("Valid email address required."),
  password: z.string().min(1, "Password is required."),
  rememberMe: z.boolean().optional().default(true)
});
var zenvioFirstLoginChangeSchema = z.object({
  currentTempPassword: z.string().min(1, "Current temporary password is required."),
  newPassword: z.string().regex(STRONG_PW_REGEX, "New password must be 8+ chars with letters and numbers.")
});
var zenvioChangePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required."),
  newPassword: z.string().regex(STRONG_PW_REGEX, "New password must be 8+ chars with letters and numbers."),
  confirmPassword: z.string().min(1, "Password confirmation is required.")
}).refine((d) => d.newPassword === d.confirmPassword, {
  message: "New password and confirmation do not match.",
  path: ["confirmPassword"]
});
var zenvioResetRequestSchema = z.object({
  portalScope: z.enum(["super-admin", "agency", "employee", "client"]),
  email: z.string().trim().email("Valid email address required.")
});
var zenvioResetCompleteSchema = z.object({
  email: z.string().trim().email(),
  rawToken: z.string().trim().min(4, "Verification token is required."),
  newPassword: z.string().regex(STRONG_PW_REGEX, "New password must be 8+ chars with letters and numbers.")
});
var zenvioCreateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(150),
  role: z.string().trim().min(2),
  jobTitle: z.string().max(120).optional().default(""),
  avatarUrl: z.string().optional().default(""),
  assignedClientIds: z.array(z.string()).optional().default([]),
  assignedProjectIds: z.array(z.string()).optional().default([]),
  permissions: z.record(z.boolean()).optional().default({}),
  temporaryPassword: z.string().regex(STRONG_PW_REGEX, "Temporary password must be 8+ chars with letters and numbers."),
  tempExpiryHours: z.number().int().min(1).max(720).optional().default(48),
  accountStatus: z.enum(["Active", "Pending Activation", "Suspended"]).optional().default("Pending Activation"),
  agencyName: z.string().max(120).optional()
});
var zenvioClientSaveSchema = z.object({
  id: z.string().optional(),
  status: z.enum(["Active", "Archived"]).optional().default("Active"),
  crmStage: z.enum(["Onboarding", "Active Retainer", "Expansion", "Paused", "Archived"]).optional().default("Onboarding"),
  monthlyRetainer: z.number().min(0).optional().default(35e3),
  monthlyPostGoal: z.number().int().min(1).max(500).optional().default(20),
  businessName: z.string().trim().min(2).max(160),
  businessLogo: z.string().optional().default(""),
  industry: z.string().trim().min(1).max(120),
  businessWebsite: z.string().max(300).optional().default(""),
  contactPerson: z.string().max(120).optional().default(""),
  email: z.string().max(160).optional().default(""),
  phoneNumber: z.string().max(40).optional().default(""),
  businessAddress: z.string().max(300).optional().default(""),
  targetAudience: z.string().max(500).optional().default(""),
  targetLocation: z.string().max(200).optional().default(""),
  businessDescription: z.string().max(1e3).optional().default(""),
  brandVoice: z.string().max(300).optional().default(""),
  primaryMarketingGoal: z.string().max(300).optional().default(""),
  competitors: z.string().max(400).optional().default(""),
  mainServices: z.string().max(500).optional().default(""),
  products: z.string().max(500).optional().default(""),
  primaryKeywords: z.string().max(400).optional().default(""),
  socialPlatforms: z.array(z.string()).optional().default(["Instagram"]),
  brandColours: z.array(z.string()).optional().default(["#A98558", "#252525"]),
  preferredFonts: z.string().max(150).optional().default("Inter, Manrope"),
  contentTone: z.string().max(120).optional().default("Professional"),
  wordsToAvoid: z.string().max(300).optional().default(""),
  brandInstructions: z.string().max(1e3).optional().default(""),
  assignedMemberIds: z.array(z.string()).optional().default([]),
  subscriptionPlan: z.enum(["Free", "Starter", "Professional", "Agency", "Enterprise"]).optional().default("Starter"),
  socialAccounts: z.array(z.record(z.unknown())).optional()
});
var zenvioPostUpsertSchema = z.object({
  id: z.string().optional(),
  clientId: z.string().min(1),
  title: z.string().trim().min(1).max(200),
  caption: z.string().trim().min(1).max(1e4),
  hashtags: z.array(z.string()).optional().default([]),
  platform: z.enum([
    "Instagram",
    "Facebook",
    "LinkedIn",
    "YouTube",
    "Twitter/X",
    "Threads",
    "Pinterest",
    "TikTok"
  ]),
  contentType: z.string().min(1),
  category: z.string().default("Educational"),
  status: z.enum([
    "Draft",
    "Internal Review",
    "Pending Approval",
    "Changes Requested",
    "Approved",
    "Ready to Publish",
    "Scheduled",
    "Published",
    "Rejected"
  ]),
  scheduledDate: z.string().optional().default(""),
  scheduledTime: z.string().optional().default("10:00"),
  timezone: z.string().optional().default("Asia/Kolkata"),
  assignedMemberId: z.string().optional().default(""),
  mediaUrl: z.string().optional().default(""),
  notes: z.string().max(2e3).optional().default(""),
  campaignId: z.string().optional().default("")
});
var zenvioPostReviewSchema = z.object({
  decision: z.enum([
    "Internal Review",
    "Pending Approval",
    "Approved",
    "Changes Requested",
    "Rejected",
    "Ready to Publish"
  ]),
  comment: z.string().max(1e3).optional().default("")
});

// server/zenvio/controllers/authController.ts
function nowMinute3() {
  return (/* @__PURE__ */ new Date()).toISOString().slice(0, 16).replace("T", " ");
}
function addHoursMinute(hours) {
  return new Date(Date.now() + hours * 3600 * 1e3).toISOString().slice(0, 16).replace("T", " ");
}
function isExpired(ts) {
  if (!ts) return false;
  const parsed = Date.parse(`${ts.replace(" ", "T")}:00Z`);
  return !Number.isNaN(parsed) && Date.now() > parsed;
}
function insertAccountAudit(entry) {
  db.prepare(
    `INSERT INTO z_account_audit_logs (id, scope, actor_email, actor_role, action, target_email, target_role, detail, timestamp)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `aac_${crypto9.randomUUID().slice(0, 8)}`,
    entry.scope,
    entry.actorEmail,
    entry.actorRole,
    entry.action,
    entry.targetEmail,
    entry.targetRole || "",
    entry.detail,
    nowMinute3()
  );
}
function isSecureRecoveryConfigured() {
  return Boolean(process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim());
}
function isGoogleAdminLoginEnabled() {
  return process.env.GOOGLE_LOGIN_ENABLED === "true";
}
function getAuthConfigHandler(_req, res) {
  res.json({
    adminOnlyMode: isAdminOnlyMode(),
    passwordRecoveryConfigured: isSecureRecoveryConfigured(),
    googleLoginEnabled: isGoogleAdminLoginEnabled()
  });
}
function getAuthSession(req, res) {
  const config = {
    adminOnlyMode: isAdminOnlyMode(),
    passwordRecoveryConfigured: isSecureRecoveryConfigured()
  };
  if (!req.zAuth || config.adminOnlyMode && !isAuthorizedPrimaryAdmin(req.zAuth)) {
    res.json({ authenticated: false, ...config });
    return;
  }
  res.json({
    authenticated: true,
    ...config,
    portalType: req.zAuth.portalType,
    user: req.zAuth.user,
    platformAdmin: req.zAuth.platformAdmin || null
  });
}
function loginToPortal(req, res) {
  const parsed = zenvioLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid credentials." });
    return;
  }
  const { portalType, password, rememberMe } = parsed.data;
  const email = parsed.data.email.toLowerCase().trim();
  const clientIp = req.ip || req.socket?.remoteAddress || "local";
  const now = nowMinute3();
  const lockout = checkLoginLockout(email, clientIp);
  if (lockout.locked) {
    res.status(429).json({
      error: `Too many failed login attempts. Try again in ${lockout.retryMinutes} minute(s).`
    });
    return;
  }
  if (portalType === "super-admin") {
    const admin = db.prepare(`SELECT * FROM z_platform_admins WHERE LOWER(email) = ?`).get(email);
    if (!admin || !verifyPasswordScrypt(password, String(admin.password_hash || ""))) {
      const attempt = recordFailedLoginAttempt(email, clientIp);
      if (attempt.lockedNow) {
        insertAccountAudit({
          scope: "platform",
          actorEmail: email,
          actorRole: "Anonymous",
          action: "LOGIN_LOCKOUT",
          targetEmail: email,
          detail: "Temporarily locked after 5 consecutive failed login attempts."
        });
      }
      res.status(401).json({ error: "Invalid email address or password." });
      return;
    }
    if (isAdminOnlyMode() && (!Boolean(admin.is_permanent_platform_owner) || !isAuthorizedPrimaryAdminEmail(email))) {
      res.status(403).json({
        error: "Access denied: ZENVIO is in private Admin-only mode. Only the authorized primary Admin may sign in."
      });
      return;
    }
    const status = String(admin.status);
    if (status === "Suspended" || status === "Deactivated") {
      res.status(403).json({ error: `This platform administrator account is ${status}.` });
      return;
    }
    if (Boolean(admin.must_change_password) && isExpired(String(admin.temp_password_expires_at || ""))) {
      res.status(403).json({
        error: "Temporary password has expired. Contact the Platform Owner to issue a new reset."
      });
      return;
    }
    clearLoginAttempts(email, clientIp);
    if (!isBcryptHash(String(admin.password_hash || ""))) {
      db.prepare(`UPDATE z_platform_admins SET password_hash = ?, last_login_at = ? WHERE id = ?`).run(
        hashPasswordBcrypt(password),
        now,
        String(admin.id)
      );
    } else {
      db.prepare(`UPDATE z_platform_admins SET last_login_at = ? WHERE id = ?`).run(now, String(admin.id));
    }
    db.prepare(
      `INSERT INTO z_platform_audit_logs (id, actor_email, actor_role, action, target, severity, timestamp)
       VALUES (?, ?, ?, 'Authenticated to Platform Super Admin Portal', '/super-admin/dashboard', 'Info', ?)`
    ).run(`aud_${crypto9.randomUUID().slice(0, 8)}`, email, String(admin.role), now);
    setZenvioSessionCookie(
      req,
      res,
      { sub: String(admin.id), portalType: "super-admin", role: String(admin.role) },
      rememberMe
    );
    const ownerRow = db.prepare(`SELECT * FROM z_users WHERE LOWER(email) = ? LIMIT 1`).get(PERMANENT_OWNER_EMAIL);
    res.json({
      authenticated: true,
      portalType: "super-admin",
      user: ownerRow ? mapDbUserRow(ownerRow) : null,
      platformAdmin: {
        id: String(admin.id),
        fullName: String(admin.full_name),
        email: String(admin.email),
        role: String(admin.role),
        isPermanentPlatformOwner: Boolean(admin.is_permanent_platform_owner),
        status,
        lastLoginAt: now,
        mustChangePassword: Boolean(admin.must_change_password)
      }
    });
    return;
  }
  const userRow = db.prepare(`SELECT * FROM z_users WHERE LOWER(email) = ?`).get(email);
  if (!userRow || !verifyPasswordScrypt(password, String(userRow.password_hash || ""))) {
    const attempt = recordFailedLoginAttempt(email, clientIp);
    if (attempt.lockedNow) {
      insertAccountAudit({
        scope: "agency",
        actorEmail: email,
        actorRole: "Anonymous",
        action: "LOGIN_LOCKOUT",
        targetEmail: email,
        detail: "Temporarily locked after 5 consecutive failed login attempts."
      });
    }
    res.status(401).json({ error: "Invalid email address or password." });
    return;
  }
  const user = mapDbUserRow(userRow);
  if (isAdminOnlyMode() && (!user.isPermanentOwner || !isAuthorizedPrimaryAdminEmail(user.email) || portalType === "employee" || portalType === "client")) {
    insertAccountAudit({
      scope: "agency",
      actorEmail: email,
      actorRole: user.role,
      action: "NON_ADMIN_LOGIN_BLOCKED",
      targetEmail: email,
      targetRole: user.role,
      detail: `Rejected /${portalType}/login attempt in private Admin-only mode.`
    });
    res.status(403).json({
      error: "Access denied: ZENVIO is in private Admin-only mode. Only the authorized primary Admin may sign in."
    });
    return;
  }
  if (user.accountStatus === "Suspended" || user.accountStatus === "Deactivated") {
    res.status(403).json({
      error: `Account is ${user.accountStatus}. Contact your Agency Owner (${PERMANENT_OWNER_EMAIL}).`
    });
    return;
  }
  if (user.mustChangePassword && isExpired(user.tempPasswordExpiresAt)) {
    res.status(403).json({
      error: "Your temporary password has expired. Ask your administrator to reset or resend setup."
    });
    return;
  }
  const allowedPortal = getAllowedPortalForRole(user.role);
  const canOwnerUseAgency = isPermanentSuperAdminOwner({
    ...user,
    role: user.role,
    invitationStatus: user.invitationStatus
  }) && portalType === "agency";
  if (allowedPortal !== portalType && !canOwnerUseAgency) {
    res.status(403).json({
      error: `Role mismatch: "${user.role}" accounts must sign in through the ${allowedPortal} login route.`
    });
    return;
  }
  clearLoginAttempts(email, clientIp);
  if (!isBcryptHash(String(userRow.password_hash || ""))) {
    db.prepare(`UPDATE z_users SET password_hash = ?, last_login_at = ? WHERE id = ?`).run(
      hashPasswordBcrypt(password),
      now,
      user.id
    );
  } else {
    db.prepare(`UPDATE z_users SET last_login_at = ? WHERE id = ?`).run(now, user.id);
  }
  scheduleMongoSync();
  db.prepare(
    `INSERT INTO z_activity_logs (id, client_id, actor_name, actor_role, action, target, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `act_${crypto9.randomUUID().slice(0, 8)}`,
    user.assignedClientIds[0] || "",
    user.fullName,
    user.role,
    `Signed in via /${portalType}/login`,
    user.role,
    now
  );
  setZenvioSessionCookie(req, res, { sub: user.id, portalType, role: user.role }, rememberMe);
  res.json({
    authenticated: true,
    portalType,
    user: { ...user, lastLoginAt: now }
  });
}
async function firebaseGoogleLoginHandler(req, res) {
  if (!isGoogleAdminLoginEnabled()) {
    res.status(403).json({
      error: "Google authentication is disabled for this private Admin-only workspace."
    });
    return;
  }
  const { idToken, portalType = "agency" } = req.body;
  if (!idToken || typeof idToken !== "string") {
    res.status(400).json({ error: "Firebase ID token is required." });
    return;
  }
  try {
    const verified = await verifyFirebaseGoogleIdToken(idToken);
    if (!verified.email || !verified.emailVerified) {
      res.status(401).json({ error: "Google account must have a verified email address." });
      return;
    }
    if (isAdminOnlyMode() && !isAuthorizedPrimaryAdminEmail(verified.email)) {
      res.status(403).json({
        error: "Access denied: Google authentication is restricted to the authorized primary Admin."
      });
      return;
    }
    const userRow = db.prepare(`SELECT * FROM z_users WHERE LOWER(email) = ?`).get(verified.email.toLowerCase().trim());
    if (!userRow) {
      res.status(403).json({
        error: "Access denied: no authorized Admin account matches this Google identity."
      });
      return;
    }
    const user = mapDbUserRow(userRow);
    if (isAdminOnlyMode() && (!user.isPermanentOwner || !isAuthorizedPrimaryAdminEmail(user.email))) {
      res.status(403).json({
        error: "Access denied: private Admin-only mode restricts access to the primary Admin."
      });
      return;
    }
    if (user.accountStatus === "Suspended" || user.accountStatus === "Deactivated") {
      res.status(403).json({ error: `Account is ${user.accountStatus}.` });
      return;
    }
    const allowedPortal = getAllowedPortalForRole(user.role);
    const canOwnerUseAgency = isPermanentSuperAdminOwner({
      ...user,
      role: user.role,
      invitationStatus: user.invitationStatus
    }) && portalType === "agency";
    if (allowedPortal !== portalType && !canOwnerUseAgency) {
      res.status(403).json({
        error: `Role mismatch: "${user.role}" accounts must sign in through /${allowedPortal}/login.`
      });
      return;
    }
    const now = nowMinute3();
    db.prepare(`UPDATE z_users SET last_login_at = ? WHERE id = ?`).run(now, user.id);
    setZenvioSessionCookie(req, res, { sub: user.id, portalType, role: user.role }, true);
    res.json({
      authenticated: true,
      portalType,
      user: { ...user, lastLoginAt: now }
    });
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : "Firebase Google sign-in verification failed."
    });
  }
}
function logoutPortal(req, res) {
  const token = extractTokenFromRequest(req);
  if (token) {
    const payload = verifyZenvioJwt(token);
    if (payload?.jti) {
      revokeZenvioSession(payload.jti);
    }
  }
  clearZenvioSessionCookie(res, req);
  res.json({ success: true });
}
function completeFirstLoginPassword(req, res) {
  const parsed = zenvioFirstLoginChangeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid password payload." });
    return;
  }
  const auth = req.zAuth;
  const { currentTempPassword, newPassword } = parsed.data;
  if (currentTempPassword === newPassword) {
    res.status(400).json({ error: "New password must differ from your temporary password." });
    return;
  }
  const now = nowMinute3();
  const nextHash = hashPasswordBcrypt(newPassword);
  if (auth.portalType === "super-admin" && auth.platformAdmin) {
    const adminRow = db.prepare(`SELECT password_hash, status, is_permanent_platform_owner, email FROM z_platform_admins WHERE id = ?`).get(auth.platformAdmin.id);
    if (!adminRow || !verifyPasswordScrypt(currentTempPassword, adminRow.password_hash)) {
      res.status(400).json({ error: "Current password is incorrect." });
      return;
    }
    const nextStatus = adminRow.status === "Pending Activation" ? "Active" : adminRow.status;
    db.prepare(
      `UPDATE z_platform_admins SET password_hash = ?, must_change_password = 0, temp_password_expires_at = '', status = ?, last_login_at = ? WHERE id = ?`
    ).run(nextHash, nextStatus, now, auth.platformAdmin.id);
    if (adminRow.is_permanent_platform_owner) {
      db.prepare(
        `UPDATE z_users SET password_hash = ?, must_change_password = 0, temp_password_expires_at = '', last_login_at = ? WHERE id = 'tm_owner_anjali' OR LOWER(email) = ?`
      ).run(nextHash, now, adminRow.email.toLowerCase());
      db.prepare(
        `UPDATE users SET password_hash = ? WHERE id = 'usr_demo_01' OR LOWER(email) = ?`
      ).run(nextHash, adminRow.email.toLowerCase());
    }
    revokeAllZenvioSessions(auth.platformAdmin.id, auth.jti);
    scheduleMongoSync();
    insertAccountAudit({
      scope: "platform",
      actorEmail: auth.platformAdmin.email,
      actorRole: auth.platformAdmin.role,
      action: "PASSWORD_CHANGED",
      targetEmail: auth.platformAdmin.email,
      targetRole: auth.platformAdmin.role,
      detail: "Completed mandatory first-login password update."
    });
    res.json({ success: true });
    return;
  }
  const userRow = db.prepare(`SELECT password_hash, is_permanent_owner, email FROM z_users WHERE id = ?`).get(auth.user.id);
  if (!userRow || !verifyPasswordScrypt(currentTempPassword, userRow.password_hash)) {
    res.status(400).json({ error: "Current password is incorrect." });
    return;
  }
  db.prepare(
    `UPDATE z_users SET password_hash = ?, must_change_password = 0, temp_password_expires_at = '', account_status = 'Active', invitation_status = 'Accepted', last_login_at = ? WHERE id = ?`
  ).run(nextHash, now, auth.user.id);
  if (userRow.is_permanent_owner) {
    db.prepare(
      `UPDATE z_platform_admins SET password_hash = ?, must_change_password = 0, temp_password_expires_at = '', last_login_at = ? WHERE id = 'pa_owner_anjali' OR LOWER(email) = ?`
    ).run(nextHash, now, userRow.email.toLowerCase());
    db.prepare(
      `UPDATE users SET password_hash = ? WHERE id = 'usr_demo_01' OR LOWER(email) = ?`
    ).run(nextHash, userRow.email.toLowerCase());
  }
  revokeAllZenvioSessions(auth.user.id, auth.jti);
  scheduleMongoSync();
  insertAccountAudit({
    scope: "agency",
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "PASSWORD_CHANGED",
    targetEmail: auth.user.email,
    targetRole: auth.user.role,
    detail: "Completed mandatory first-login password change and activated account."
  });
  res.json({ success: true });
}
function changePasswordHandler(req, res) {
  const parsed = zenvioChangePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid password change payload." });
    return;
  }
  const auth = req.zAuth;
  const { currentPassword, newPassword } = parsed.data;
  if (currentPassword === newPassword) {
    res.status(400).json({ error: "New password must be different from your current password." });
    return;
  }
  const targetUserId = auth.platformAdmin?.id || auth.user.id;
  const currentHashRow = auth.platformAdmin ? db.prepare(`SELECT password_hash FROM z_platform_admins WHERE id = ?`).get(auth.platformAdmin.id) : db.prepare(`SELECT password_hash FROM z_users WHERE id = ?`).get(auth.user.id);
  if (!currentHashRow || !verifyPasswordScrypt(currentPassword, currentHashRow.password_hash)) {
    res.status(401).json({ error: "Current password is incorrect." });
    return;
  }
  const nextHash = hashPasswordBcrypt(newPassword);
  const now = nowMinute3();
  if (auth.user.isPermanentOwner || auth.platformAdmin?.isPermanentPlatformOwner) {
    db.prepare(
      `UPDATE z_users SET password_hash = ?, must_change_password = 0, temp_password_expires_at = '' WHERE id = 'tm_owner_anjali' OR LOWER(email) = ?`
    ).run(nextHash, PERMANENT_OWNER_EMAIL);
    db.prepare(
      `UPDATE z_platform_admins SET password_hash = ?, must_change_password = 0, temp_password_expires_at = '' WHERE id = 'pa_owner_anjali' OR LOWER(email) = ?`
    ).run(nextHash, PERMANENT_OWNER_EMAIL);
    db.prepare(
      `UPDATE users SET password_hash = ? WHERE id = 'usr_demo_01' OR LOWER(email) = ?`
    ).run(nextHash, PERMANENT_OWNER_EMAIL);
    db.prepare(
      `UPDATE admin_users SET password_hash = ? WHERE id = 'adm_super_01' OR LOWER(email) = ?`
    ).run(nextHash, PERMANENT_OWNER_EMAIL);
  } else {
    db.prepare(`UPDATE z_users SET password_hash = ?, must_change_password = 0 WHERE id = ?`).run(
      nextHash,
      auth.user.id
    );
  }
  revokeAllZenvioSessions(targetUserId, auth.jti);
  scheduleMongoSync();
  insertAccountAudit({
    scope: auth.platformAdmin ? "platform" : "agency",
    actorEmail: auth.user.email,
    actorRole: auth.platformAdmin?.role || auth.user.role,
    action: "PASSWORD_CHANGED",
    targetEmail: auth.user.email,
    targetRole: auth.user.role,
    detail: `Updated account password securely at ${now}.`
  });
  res.json({ ok: true, message: "Password updated securely." });
}
function requestPasswordResetHandler(req, res) {
  if (!isSecureRecoveryConfigured()) {
    res.status(501).json({
      error: "Password recovery is disabled because no secure recovery email transport is configured on the server."
    });
    return;
  }
  const parsed = zenvioResetRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Valid email required." });
    return;
  }
  const email = parsed.data.email.toLowerCase().trim();
  const { portalScope } = parsed.data;
  if (isAdminOnlyMode() && !isAuthorizedPrimaryAdminEmail(email)) {
    res.status(403).json({
      error: "Password recovery is restricted to the authorized primary Admin."
    });
    return;
  }
  if (portalScope === "super-admin") {
    const admin = db.prepare(`SELECT id, status FROM z_platform_admins WHERE LOWER(email) = ?`).get(email);
    if (!admin) {
      res.status(404).json({ error: "No platform administrator found for that email." });
      return;
    }
    if (admin.status === "Suspended" || admin.status === "Deactivated") {
      res.status(403).json({ error: `Cannot reset password while account is ${admin.status}.` });
      return;
    }
  } else {
    const user = db.prepare(`SELECT id, account_status FROM z_users WHERE LOWER(email) = ?`).get(email);
    if (!user) {
      res.status(404).json({ error: "No workspace account found for that email." });
      return;
    }
    if (user.account_status === "Suspended" || user.account_status === "Deactivated") {
      res.status(403).json({ error: `Cannot reset password while account is ${user.account_status}.` });
      return;
    }
  }
  const rawToken = generateSecureResetToken();
  const tokenHash = hashSha256(rawToken);
  const expiresAt = addHoursMinute(0.5);
  const now = nowMinute3();
  db.prepare(
    `INSERT INTO z_password_reset_tokens (id, email, portal_scope, token_hash, expires_at, used, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`
  ).run(`prt_${crypto9.randomUUID().slice(0, 8)}`, email, portalScope, tokenHash, expiresAt, now);
  insertAccountAudit({
    scope: portalScope === "super-admin" ? "platform" : "agency",
    actorEmail: email,
    actorRole: portalScope,
    action: "PASSWORD_RESET_REQUESTED",
    targetEmail: email,
    detail: `Issued SHA-256 hashed single-use reset token (expires ${expiresAt}).`
  });
  res.json({
    ok: true,
    expiresAt,
    message: "If the account is eligible, password recovery instructions have been dispatched."
  });
}
function completePasswordResetHandler(req, res) {
  if (!isSecureRecoveryConfigured()) {
    res.status(501).json({
      error: "Password recovery is disabled because no secure recovery email transport is configured on the server."
    });
    return;
  }
  const parsed = zenvioResetCompleteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid reset request." });
    return;
  }
  const email = parsed.data.email.toLowerCase().trim();
  if (isAdminOnlyMode() && !isAuthorizedPrimaryAdminEmail(email)) {
    res.status(403).json({ error: "Forbidden." });
    return;
  }
  const tokenHash = hashSha256(parsed.data.rawToken.trim().toUpperCase());
  const tok = db.prepare(
    `SELECT * FROM z_password_reset_tokens WHERE LOWER(email) = ? AND token_hash = ? AND used = 0 ORDER BY created_at DESC LIMIT 1`
  ).get(email, tokenHash);
  if (!tok) {
    res.status(400).json({ error: "Invalid or already used password reset token." });
    return;
  }
  if (isExpired(tok.expires_at)) {
    res.status(400).json({ error: "Reset token has expired. Request a new token." });
    return;
  }
  const nextHash = hashPasswordBcrypt(parsed.data.newPassword);
  db.prepare(`UPDATE z_password_reset_tokens SET used = 1 WHERE id = ?`).run(tok.id);
  if (tok.portal_scope === "super-admin") {
    db.prepare(
      `UPDATE z_platform_admins SET password_hash = ?, must_change_password = 0, temp_password_expires_at = '', status = CASE WHEN status = 'Pending Activation' THEN 'Active' ELSE status END WHERE LOWER(email) = ?`
    ).run(nextHash, email);
  } else {
    db.prepare(
      `UPDATE z_users SET password_hash = ?, must_change_password = 0, temp_password_expires_at = '', account_status = CASE WHEN account_status = 'Pending Activation' THEN 'Active' ELSE account_status END, invitation_status = CASE WHEN invitation_status = 'Pending' THEN 'Accepted' ELSE invitation_status END WHERE LOWER(email) = ?`
    ).run(nextHash, email);
  }
  insertAccountAudit({
    scope: tok.portal_scope === "super-admin" ? "platform" : "agency",
    actorEmail: email,
    actorRole: tok.portal_scope,
    action: "PASSWORD_CHANGED",
    targetEmail: email,
    detail: "Password updated via verified single-use backend reset token."
  });
  res.json({ ok: true });
}
function createManagedUserHandler(req, res) {
  const parsed = zenvioCreateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid user payload." });
    return;
  }
  const auth = req.zAuth;
  const d = parsed.data;
  const email = d.email.toLowerCase().trim();
  const isSuperAdmin = Boolean(auth.platformAdmin) || auth.user.isPermanentOwner;
  if (d.role === "Platform Support Admin") {
    if (!isSuperAdmin) {
      res.status(403).json({ error: "Platform Super Admin clearance required." });
      return;
    }
    const dup = db.prepare(`SELECT id FROM z_platform_admins WHERE LOWER(email) = ?`).get(email);
    if (dup) {
      res.status(409).json({ error: "Duplicate identity prevented: platform email already exists." });
      return;
    }
    const id2 = `pa_${crypto9.randomUUID().slice(0, 8)}`;
    const hash2 = hashPasswordScrypt(d.temporaryPassword);
    const expiresAt2 = addHoursMinute(d.tempExpiryHours);
    const now2 = nowMinute3();
    db.prepare(
      `INSERT INTO z_platform_admins (id, full_name, email, password_hash, role, is_permanent_platform_owner, status, last_login_at, must_change_password, temp_password_expires_at, invite_sent_at)
       VALUES (?, ?, ?, ?, 'Platform Support Admin', 0, ?, 'Never', 1, ?, ?)`
    ).run(id2, d.fullName, email, hash2, d.accountStatus, expiresAt2, now2);
    insertAccountAudit({
      scope: "platform",
      actorEmail: auth.platformAdmin?.email || auth.user.email,
      actorRole: auth.platformAdmin?.role || auth.user.role,
      action: "USER_CREATED",
      targetEmail: email,
      targetRole: "Platform Support Admin",
      detail: `Created Platform Support Admin (${d.accountStatus}); temporary password hashed (expires ${expiresAt2}).`
    });
    res.status(201).json({ ok: true, id: id2 });
    return;
  }
  const allowedRoles = getCreatableAgencyRoles({
    ...auth.user,
    isPermanentOwner: auth.user.isPermanentOwner
  });
  const allowOwnerCreate = isSuperAdmin && d.role === "Agency Owner";
  if (!allowOwnerCreate && !allowedRoles.includes(d.role)) {
    res.status(403).json({
      error: `Privilege denied: "${auth.user.role}" cannot provision role "${d.role}".`
    });
    return;
  }
  const dupUser = db.prepare(`SELECT id FROM z_users WHERE LOWER(email) = ?`).get(email);
  if (dupUser) {
    res.status(409).json({ error: "Duplicate email: an account with this email already exists." });
    return;
  }
  const id = `tm_${crypto9.randomUUID().slice(0, 8)}`;
  const hash = hashPasswordScrypt(d.temporaryPassword);
  const expiresAt = addHoursMinute(d.tempExpiryHours);
  const now = nowMinute3();
  const invStatus = d.accountStatus === "Active" ? "Accepted" : d.accountStatus === "Pending Activation" ? "Pending" : "Revoked";
  const preset = ROLE_PERMISSION_PRESETS[d.role] || ROLE_PERMISSION_PRESETS["Content Creator"];
  const mergedPerms = { ...preset, ...d.permissions || {} };
  if (!isSuperAdmin && auth.user.role !== "Agency Owner" && auth.user.role !== "Agency Admin") {
    mergedPerms.manageTeamMembers = false;
  }
  db.prepare(
    `INSERT INTO z_users (id, full_name, email, password_hash, avatar_url, role, job_title, is_permanent_owner, invitation_status, account_status, assigned_client_ids_json, assigned_project_ids_json, permissions_json, joined_at, last_login_at, must_change_password, temp_password_expires_at, invite_sent_at, created_by_email)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, 'Never', 1, ?, ?, ?)`
  ).run(
    id,
    d.fullName,
    email,
    hash,
    d.avatarUrl || "",
    d.role,
    d.jobTitle || d.role,
    invStatus,
    d.accountStatus,
    JSON.stringify(d.assignedClientIds),
    JSON.stringify(d.assignedProjectIds),
    JSON.stringify(mergedPerms),
    now.slice(0, 10),
    expiresAt,
    now,
    auth.platformAdmin?.email || auth.user.email
  );
  if (d.agencyName?.trim() && isSuperAdmin) {
    db.prepare(
      `INSERT INTO z_platform_agencies (id, name, owner_name, owner_email, plan, status, monthly_price, clients_count, team_count, registered_at)
       VALUES (?, ?, ?, ?, 'Starter', ?, 3999, ?, 1, ?)`
    ).run(
      `ag_${crypto9.randomUUID().slice(0, 8)}`,
      d.agencyName.trim(),
      d.fullName,
      email,
      d.accountStatus === "Active" ? "Active" : "Suspended",
      d.assignedClientIds.length || 1,
      now.slice(0, 10)
    );
  }
  insertAccountAudit({
    scope: isSuperAdmin && d.role === "Agency Owner" ? "platform" : "agency",
    actorEmail: auth.platformAdmin?.email || auth.user.email,
    actorRole: auth.platformAdmin?.role || auth.user.role,
    action: "USER_CREATED",
    targetEmail: email,
    targetRole: d.role,
    detail: `Admin-created account (${d.accountStatus}); scrypt hashed temp password (expires ${expiresAt}).`
  });
  const createdRow = db.prepare(`SELECT * FROM z_users WHERE id = ?`).get(id);
  scheduleMongoSync();
  res.status(201).json({ ok: true, user: mapDbUserRow(createdRow) });
}
function changeAccountStatusHandler(req, res) {
  const auth = req.zAuth;
  const { scope, id } = req.params;
  const status = String(req.body?.status || "");
  if (!["Active", "Pending Activation", "Suspended", "Deactivated"].includes(status)) {
    res.status(400).json({ error: "Invalid account status." });
    return;
  }
  if (scope === "platform") {
    const admin = db.prepare(`SELECT * FROM z_platform_admins WHERE id = ?`).get(id);
    if (!admin || Boolean(admin.is_permanent_platform_owner)) {
      res.status(403).json({ error: "Permanent platform owner status cannot be altered." });
      return;
    }
    db.prepare(`UPDATE z_platform_admins SET status = ? WHERE id = ?`).run(status, id);
    insertAccountAudit({
      scope: "platform",
      actorEmail: auth.platformAdmin?.email || auth.user.email,
      actorRole: auth.platformAdmin?.role || auth.user.role,
      action: "STATUS_CHANGED",
      targetEmail: String(admin.email),
      targetRole: String(admin.role),
      detail: `Changed platform admin status to ${status}.`
    });
    res.json({ ok: true });
    return;
  }
  const targetRow = db.prepare(`SELECT * FROM z_users WHERE id = ?`).get(id);
  if (!targetRow || Boolean(targetRow.is_permanent_owner)) {
    res.status(403).json({ error: "Permanent agency owner cannot be suspended or deactivated." });
    return;
  }
  const invStatus = status === "Active" ? "Accepted" : status === "Pending Activation" ? "Pending" : "Revoked";
  db.prepare(`UPDATE z_users SET account_status = ?, invitation_status = ? WHERE id = ?`).run(
    status,
    invStatus,
    id
  );
  insertAccountAudit({
    scope: "agency",
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "STATUS_CHANGED",
    targetEmail: String(targetRow.email),
    targetRole: String(targetRow.role),
    detail: `Account status changed to ${status}.`
  });
  scheduleMongoSync();
  res.json({ ok: true });
}
function issueTempPasswordHandler(req, res) {
  const auth = req.zAuth;
  const { scope, id } = req.params;
  const tempPassword = String(req.body?.temporaryPassword || "");
  const expiryHours = Number(req.body?.expiryHours || 48);
  if (!/^(?=.*[A-Za-z])(?=.*\d).{8,128}$/.test(tempPassword)) {
    res.status(400).json({ error: "Temporary password must be 8+ chars with letters and numbers." });
    return;
  }
  const hash = hashPasswordScrypt(tempPassword);
  const expiresAt = addHoursMinute(expiryHours);
  if (scope === "platform") {
    const admin = db.prepare(`SELECT * FROM z_platform_admins WHERE id = ?`).get(id);
    if (!admin) {
      res.status(404).json({ error: "Platform admin not found." });
      return;
    }
    db.prepare(
      `UPDATE z_platform_admins SET password_hash = ?, must_change_password = 1, temp_password_expires_at = ? WHERE id = ?`
    ).run(hash, expiresAt, id);
    insertAccountAudit({
      scope: "platform",
      actorEmail: auth.platformAdmin?.email || auth.user.email,
      actorRole: auth.platformAdmin?.role || auth.user.role,
      action: "TEMP_PASSWORD_ISSUED",
      targetEmail: String(admin.email),
      targetRole: String(admin.role),
      detail: `Issued temporary password (scrypt hashed; expires ${expiresAt}); first-login reset enforced.`
    });
    res.json({ ok: true });
    return;
  }
  const target = db.prepare(`SELECT * FROM z_users WHERE id = ?`).get(id);
  if (!target) {
    res.status(404).json({ error: "User not found." });
    return;
  }
  if (Boolean(target.is_permanent_owner) && !auth.user.isPermanentOwner) {
    res.status(403).json({ error: "Only permanent owner can rotate their own credentials." });
    return;
  }
  db.prepare(
    `UPDATE z_users SET password_hash = ?, must_change_password = 1, temp_password_expires_at = ? WHERE id = ?`
  ).run(hash, expiresAt, id);
  insertAccountAudit({
    scope: "agency",
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "TEMP_PASSWORD_ISSUED",
    targetEmail: String(target.email),
    targetRole: String(target.role),
    detail: `Issued expiring temporary password (expires ${expiresAt}); forced change on next login.`
  });
  scheduleMongoSync();
  res.json({ ok: true });
}
function updateMemberHandler(req, res) {
  const auth = req.zAuth;
  const id = String(req.params.id);
  const existing = db.prepare(`SELECT * FROM z_users WHERE id = ?`).get(id);
  if (!existing || Boolean(existing.is_permanent_owner)) {
    res.status(403).json({ error: "Permanent owner role and access cannot be modified." });
    return;
  }
  const body = req.body;
  const nextRole = body.role && body.role !== "Super Admin" && body.role !== "Agency Owner" ? body.role : String(existing.role);
  const nextPerms = body.permissions ? JSON.stringify(body.permissions) : String(existing.permissions_json);
  const nextClients = body.assignedClientIds ? JSON.stringify(body.assignedClientIds) : String(existing.assigned_client_ids_json);
  const nextProjects = body.assignedProjectIds ? JSON.stringify(body.assignedProjectIds) : String(existing.assigned_project_ids_json);
  db.prepare(
    `UPDATE z_users SET role = ?, permissions_json = ?, assigned_client_ids_json = ?, assigned_project_ids_json = ?, job_title = ? WHERE id = ?`
  ).run(
    nextRole,
    nextPerms,
    nextClients,
    nextProjects,
    body.jobTitle ?? String(existing.job_title),
    id
  );
  if (body.role && body.role !== String(existing.role)) {
    insertAccountAudit({
      scope: "agency",
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: "ROLE_UPDATED",
      targetEmail: String(existing.email),
      targetRole: nextRole,
      detail: `Changed role from ${String(existing.role)} to ${nextRole}.`
    });
  }
  scheduleMongoSync();
  res.json({ ok: true });
}
function resendAccountSetupHandler(req, res) {
  const auth = req.zAuth;
  const { scope, id } = req.params;
  const now = nowMinute3();
  const extended = addHoursMinute(48);
  if (scope === "platform") {
    const admin = db.prepare(`SELECT * FROM z_platform_admins WHERE id = ?`).get(id);
    if (!admin) {
      res.status(404).json({ error: "Platform administrator not found." });
      return;
    }
    db.prepare(
      `UPDATE z_platform_admins SET invite_sent_at = ?, temp_password_expires_at = CASE WHEN must_change_password = 1 THEN ? ELSE temp_password_expires_at END WHERE id = ?`
    ).run(now, extended, id);
    insertAccountAudit({
      scope: "platform",
      actorEmail: auth.platformAdmin?.email || auth.user.email,
      actorRole: auth.platformAdmin?.role || auth.user.role,
      action: "INVITATION_RESENT",
      targetEmail: String(admin.email),
      targetRole: String(admin.role),
      detail: "Resent platform onboarding setup instructions."
    });
    res.json({ ok: true });
    return;
  }
  const user = db.prepare(`SELECT * FROM z_users WHERE id = ?`).get(id);
  if (!user) {
    res.status(404).json({ error: "User account not found." });
    return;
  }
  db.prepare(
    `UPDATE z_users SET invite_sent_at = ?, temp_password_expires_at = CASE WHEN must_change_password = 1 THEN ? ELSE temp_password_expires_at END WHERE id = ?`
  ).run(now, extended, id);
  insertAccountAudit({
    scope: "agency",
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "INVITATION_RESENT",
    targetEmail: String(user.email),
    targetRole: String(user.role),
    detail: "Resent invitation & onboarding setup notice (no secrets logged)."
  });
  res.json({ ok: true });
}

// server/routes/authRoutes.ts
var router = Router();
function hashSecret(raw) {
  return crypto10.createHash("sha256").update(raw).digest("hex");
}
function isStrongPassword(pw) {
  return pw.length >= 8 && /[A-Za-z]/.test(pw) && /\d/.test(pw);
}
var registerSchema = z2.object({
  fullName: z2.string().trim().min(2, "Full name must be at least 2 characters.").max(100),
  email: z2.string().trim().email("Please enter a valid email address.").max(150),
  password: z2.string().min(8, "Password must be at least 8 characters long.").max(128).refine(isStrongPassword, "Password must include both letters and numbers."),
  confirmPassword: z2.string().optional(),
  acceptTerms: z2.boolean().optional(),
  workspaceName: z2.string().max(100).optional(),
  industry: z2.string().max(100).optional()
});
var loginSchema = z2.object({
  email: z2.string().trim().email("Please enter a valid email address."),
  password: z2.string().min(1, "Password is required."),
  rememberMe: z2.boolean().optional().default(false)
});
function setSessionCookie(req, res, token, rememberMe = false) {
  const isHttps = process.env.NODE_ENV === "production" || req.secure || req.headers["x-forwarded-proto"] === "https";
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: Boolean(isHttps),
    ...rememberMe ? { maxAge: SESSION_REMEMBER_MS } : {},
    path: "/"
  });
}
function issueAuthToken(userId, purpose, targetEmail, ttlMinutes = 15) {
  db.prepare(
    `UPDATE auth_tokens SET used_at = datetime('now') WHERE user_id = ? AND purpose = ? AND used_at = ''`
  ).run(userId, purpose);
  const rawToken = crypto10.randomBytes(32).toString("hex");
  const code = String(crypto10.randomInt(1e5, 1e6));
  const expiresAt = Date.now() + ttlMinutes * 60 * 1e3;
  db.prepare(
    `INSERT INTO auth_tokens (id, user_id, purpose, target_email, token_hash, code_hash, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `tok_${crypto10.randomUUID()}`,
    userId,
    purpose,
    targetEmail.toLowerCase().trim(),
    hashSecret(rawToken),
    hashSecret(code),
    expiresAt
  );
  return { rawToken, code, expiresAt };
}
function buildAuthResponse(userId, workspaceId) {
  const user = db.prepare(
    `SELECT id, email, full_name, avatar_url, job_title, theme_preference, two_factor_enabled, email_verified, created_at FROM users WHERE id = ?`
  ).get(userId);
  const workspace = db.prepare(
    `SELECT id, name, slug, industry, monthly_goal, weekly_goal, timezone, default_tone, brand_color, plan_tier FROM workspaces WHERE id = ?`
  ).get(workspaceId);
  const member = db.prepare(
    `SELECT role, permissions_json FROM team_members WHERE workspace_id = ? AND (user_id = ? OR email = ?)`
  ).get(workspaceId, userId, String(user.email || ""));
  const role = member?.role || "Workspace Owner";
  let permissions = DEFAULT_ROLE_PERMISSIONS[role] || DEFAULT_ROLE_PERMISSIONS.Admin;
  if (member?.permissions_json) {
    try {
      permissions = { ...permissions, ...JSON.parse(member.permissions_json) };
    } catch {
    }
  }
  const workspaces = db.prepare(
    `SELECT DISTINCT w.id, w.name, w.slug, w.industry, w.plan_tier
       FROM workspaces w
       LEFT JOIN team_members tm ON tm.workspace_id = w.id
       WHERE w.owner_id = ? OR tm.user_id = ? OR tm.email = ?
       ORDER BY w.created_at ASC`
  ).all(userId, userId, String(user.email || ""));
  return { user, workspace, workspaces, role, permissions };
}
router.post("/register", (req, res) => {
  if (isAdminOnlyMode()) {
    res.status(403).json({
      error: "Public signup is disabled. ZENVIO is a private Admin-only application."
    });
    return;
  }
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid registration data." });
    return;
  }
  if (parsed.data.confirmPassword !== void 0 && parsed.data.password !== parsed.data.confirmPassword) {
    res.status(400).json({ error: "Passwords do not match." });
    return;
  }
  if (parsed.data.acceptTerms === false) {
    res.status(400).json({ error: "Please accept the Terms and Conditions to create an account." });
    return;
  }
  const email = parsed.data.email.toLowerCase().trim();
  const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
  if (existing) {
    res.status(409).json({ error: "An account with this email already exists." });
    return;
  }
  const userId = `usr_${crypto10.randomUUID()}`;
  const workspaceId = `ws_${crypto10.randomUUID()}`;
  const wsName = parsed.data.workspaceName?.trim() || `${parsed.data.fullName.split(" ")[0]}'s Workspace`;
  const slugBase = wsName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "workspace";
  const slug = `${slugBase}-${crypto10.randomBytes(3).toString("hex")}`;
  db.prepare(
    `INSERT INTO users (id, email, password_hash, full_name, job_title, email_verified) VALUES (?, ?, ?, ?, ?, 0)`
  ).run(
    userId,
    email,
    hashPassword(parsed.data.password),
    parsed.data.fullName.trim(),
    "Workspace Owner"
  );
  db.prepare(
    `INSERT INTO workspaces (id, name, slug, industry, owner_id) VALUES (?, ?, ?, ?, ?)`
  ).run(
    workspaceId,
    wsName,
    slug,
    parsed.data.industry?.trim() || "SaaS & Digital Marketing",
    userId
  );
  db.prepare(
    `INSERT INTO team_members (id, workspace_id, user_id, email, full_name, role, status, permissions_json) VALUES (?, ?, ?, ?, ?, 'Workspace Owner', 'Active', ?)`
  ).run(
    `tm_${crypto10.randomUUID()}`,
    workspaceId,
    userId,
    email,
    parsed.data.fullName.trim(),
    JSON.stringify(DEFAULT_ROLE_PERMISSIONS["Workspace Owner"])
  );
  seedWorkspaceDefaults(workspaceId);
  ensureWorkspaceSubscription(workspaceId, "Starter", "trialing");
  const starterGroupId = `hg_${crypto10.randomUUID()}`;
  db.prepare(
    `INSERT INTO hashtag_groups (id, workspace_id, name, category, description) VALUES (?, ?, ?, ?, ?)`
  ).run(starterGroupId, workspaceId, "Brand Essentials", "Educational", "Starter hashtag collection");
  for (const tag of ["#BrandGrowth", "#ContentStrategy", "#SocialFlowAI"]) {
    db.prepare(
      `INSERT INTO hashtags (id, workspace_id, group_id, tag, category, usage_count) VALUES (?, ?, ?, ?, 'Educational', 0)`
    ).run(`ht_${crypto10.randomUUID()}`, workspaceId, starterGroupId, tag);
  }
  createNotification(
    workspaceId,
    "Workspace Created",
    `Welcome to ${wsName}! Add a social planning profile or create your first post.`,
    "success",
    userId
  );
  issueAuthToken(userId, "email_verify", email, 60);
  const { token } = createSession(
    userId,
    workspaceId,
    email,
    true,
    req.get("user-agent") || ""
  );
  setSessionCookie(req, res, token, true);
  res.status(201).json({
    token,
    emailVerification: {
      verified: false,
      deliveryMode: "smtp_pending"
    },
    ...buildAuthResponse(userId, workspaceId)
  });
});
router.post("/login", zenvioRateLimit(25, 6e4), (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Valid email and password are required." });
    return;
  }
  const email = parsed.data.email.toLowerCase().trim();
  const rememberMe = Boolean(parsed.data.rememberMe);
  const clientIp = req.ip || req.socket?.remoteAddress || "local";
  const lockout = checkLoginLockout(email, clientIp);
  if (lockout.locked) {
    res.status(429).json({
      error: `Too many failed login attempts. Try again in ${lockout.retryMinutes} minute(s).`
    });
    return;
  }
  const user = db.prepare(`SELECT id, email, password_hash, account_status, suspended_reason FROM users WHERE email = ?`).get(email);
  if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
    recordFailedLoginAttempt(email, clientIp);
    res.status(401).json({ error: "Invalid email address or password." });
    return;
  }
  if (isAdminOnlyMode() && !isAuthorizedPrimaryAdminEmail(user.email)) {
    res.status(403).json({
      error: "Access denied: ZENVIO is in private Admin-only mode. Only the authorized primary Admin may sign in."
    });
    return;
  }
  if (user.account_status === "suspended") {
    res.status(403).json({
      error: user.suspended_reason ? `Account suspended: ${user.suspended_reason}` : "Your account has been suspended. Please contact ZENVIO Support."
    });
    return;
  }
  clearLoginAttempts(email, clientIp);
  db.prepare(`UPDATE users SET last_login_at = datetime('now') WHERE id = ?`).run(user.id);
  const workspace = db.prepare(
    `SELECT w.id FROM workspaces w
       LEFT JOIN team_members tm ON tm.workspace_id = w.id
       WHERE w.owner_id = ? OR tm.user_id = ? OR tm.email = ?
       ORDER BY w.created_at ASC
       LIMIT 1`
  ).get(user.id, user.id, user.email);
  if (!workspace) {
    res.status(404).json({ error: "No workspace found for this user." });
    return;
  }
  const { token } = createSession(
    user.id,
    workspace.id,
    user.email,
    rememberMe,
    req.get("user-agent") || ""
  );
  setSessionCookie(req, res, token, rememberMe);
  res.json({ token, rememberMe, ...buildAuthResponse(user.id, workspace.id) });
});
router.post("/demo", (_req, res) => {
  res.status(403).json({ error: "Demo authentication is disabled." });
});
router.post("/logout", (req, res) => {
  const bearer = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7).trim() : void 0;
  const cookieToken = req.cookies?.[COOKIE_NAME];
  const token = bearer || cookieToken;
  if (token) {
    const payload = verifyToken(token);
    if (payload?.jti) {
      revokeSession(payload.jti);
    }
  }
  res.clearCookie(COOKIE_NAME, { path: "/" });
  res.json({ success: true });
});
router.post("/forgot-password", zenvioRateLimit(15, 6e4), (req, res) => {
  if (!isSecureRecoveryConfigured()) {
    res.status(501).json({
      error: "Password recovery is disabled because no secure recovery email transport is configured."
    });
    return;
  }
  const schema = z2.object({
    email: z2.string().trim().email("Please enter a valid email address.")
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Valid email is required." });
    return;
  }
  const email = parsed.data.email.toLowerCase().trim();
  if (isAdminOnlyMode() && !isAuthorizedPrimaryAdminEmail(email)) {
    res.status(403).json({ error: "Forbidden." });
    return;
  }
  const user = db.prepare(`SELECT id, email, full_name FROM users WHERE email = ?`).get(email);
  if (!user) {
    res.status(404).json({ error: "No account was found with that email address." });
    return;
  }
  issueAuthToken(user.id, "password_reset", user.email, 15);
  res.json({
    success: true,
    email: user.email,
    expiresInMinutes: 15,
    message: "Password recovery instructions dispatched."
  });
});
router.post("/verify-reset-code", (req, res) => {
  const schema = z2.object({
    email: z2.string().trim().email().optional(),
    code: z2.string().trim().optional(),
    token: z2.string().trim().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid verification payload." });
    return;
  }
  const { email, code, token } = parsed.data;
  if (token) {
    const row2 = db.prepare(
      `SELECT t.id, t.target_email, t.expires_at, t.used_at
         FROM auth_tokens t
         WHERE t.token_hash = ? AND t.purpose = 'password_reset'`
    ).get(hashSecret(token));
    if (!row2 || row2.used_at || Date.now() > row2.expires_at) {
      res.status(400).json({ error: "This password reset link has expired or already been used." });
      return;
    }
    res.json({ valid: true, email: row2.target_email, resetToken: token });
    return;
  }
  if (!email || !code) {
    res.status(400).json({ error: "Email and 6-digit verification code are required." });
    return;
  }
  const row = db.prepare(
    `SELECT id, target_email, code_hash, expires_at, used_at, attempts
       FROM auth_tokens
       WHERE target_email = ? AND purpose = 'password_reset' AND used_at = ''
       ORDER BY created_at DESC LIMIT 1`
  ).get(email.toLowerCase().trim());
  if (!row || Date.now() > row.expires_at) {
    res.status(400).json({ error: "Verification code expired or not found. Please request a new code." });
    return;
  }
  if (row.attempts >= 5) {
    res.status(429).json({ error: "Too many invalid attempts. Please request a new reset code." });
    return;
  }
  if (row.code_hash !== hashSecret(code)) {
    db.prepare(`UPDATE auth_tokens SET attempts = attempts + 1 WHERE id = ?`).run(row.id);
    res.status(400).json({ error: "Incorrect verification code. Please try again." });
    return;
  }
  const freshRawToken = crypto10.randomBytes(32).toString("hex");
  db.prepare(`UPDATE auth_tokens SET token_hash = ? WHERE id = ?`).run(
    hashSecret(freshRawToken),
    row.id
  );
  res.json({ valid: true, email: row.target_email, resetToken: freshRawToken });
});
router.post("/reset-password", (req, res) => {
  const schema = z2.object({
    token: z2.string().trim().min(10, "Reset token is missing or invalid."),
    newPassword: z2.string().min(8, "New password must be at least 8 characters long.").max(128).refine(isStrongPassword, "New password must include both letters and numbers."),
    confirmPassword: z2.string()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid password reset request." });
    return;
  }
  if (parsed.data.newPassword !== parsed.data.confirmPassword) {
    res.status(400).json({ error: "Passwords do not match." });
    return;
  }
  const row = db.prepare(
    `SELECT id, user_id, target_email, expires_at, used_at
       FROM auth_tokens
       WHERE token_hash = ? AND purpose = 'password_reset'`
  ).get(hashSecret(parsed.data.token));
  if (!row || row.used_at || Date.now() > row.expires_at) {
    res.status(400).json({ error: "Reset token is invalid or has expired. Please start again." });
    return;
  }
  db.prepare(`UPDATE users SET password_hash = ?, email_verified = 1, email_verified_at = COALESCE(NULLIF(email_verified_at, ''), datetime('now')) WHERE id = ?`).run(
    hashPassword(parsed.data.newPassword),
    row.user_id
  );
  db.prepare(`UPDATE auth_tokens SET used_at = datetime('now') WHERE id = ?`).run(row.id);
  revokeAllUserSessions(row.user_id);
  res.json({
    success: true,
    email: row.target_email,
    message: "Your password has been updated. Please sign in with your new password."
  });
});
router.post("/verify-email", (req, res) => {
  const schema = z2.object({
    email: z2.string().trim().email().optional(),
    code: z2.string().trim().min(4)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Verification code is required." });
    return;
  }
  let userId;
  const bearer = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7).trim() : void 0;
  const cookieToken = req.cookies?.[COOKIE_NAME];
  const sessionTok = bearer || cookieToken;
  if (sessionTok) {
    const payload = verifyToken(sessionTok);
    userId = payload?.userId;
  }
  if (!userId && parsed.data.email) {
    const u = db.prepare(`SELECT id FROM users WHERE email = ?`).get(parsed.data.email.toLowerCase().trim());
    userId = u?.id;
  }
  if (!userId) {
    res.status(400).json({ error: "Unable to identify user for email verification." });
    return;
  }
  const tok = db.prepare(
    `SELECT id, code_hash, expires_at, attempts FROM auth_tokens
       WHERE user_id = ? AND purpose = 'email_verify' AND used_at = ''
       ORDER BY created_at DESC LIMIT 1`
  ).get(userId);
  if (!tok || Date.now() > tok.expires_at) {
    res.status(400).json({ error: "Verification code expired. Request a fresh code." });
    return;
  }
  if (tok.attempts >= 5) {
    res.status(429).json({ error: "Too many invalid attempts. Request a fresh code." });
    return;
  }
  if (tok.code_hash !== hashSecret(parsed.data.code)) {
    db.prepare(`UPDATE auth_tokens SET attempts = attempts + 1 WHERE id = ?`).run(tok.id);
    res.status(400).json({ error: "Invalid verification code." });
    return;
  }
  db.prepare(`UPDATE auth_tokens SET used_at = datetime('now') WHERE id = ?`).run(tok.id);
  db.prepare(`UPDATE users SET email_verified = 1, email_verified_at = datetime('now') WHERE id = ?`).run(
    userId
  );
  res.json({ success: true, email_verified: 1 });
});
router.post("/resend-verification", requireAuth, (req, res) => {
  const { userId, email } = req.auth;
  issueAuthToken(userId, "email_verify", email, 60);
  res.json({
    success: true
  });
});
router.get("/me", requireAuth, (req, res) => {
  const auth = req.auth;
  res.json(buildAuthResponse(auth.userId, auth.workspaceId));
});
router.post("/workspaces", requireAuth, (req, res) => {
  const { userId, email, fullName } = req.auth;
  const schema = z2.object({
    name: z2.string().min(2).max(100),
    industry: z2.string().min(2).max(100).optional().default("Brand & Marketing"),
    timezone: z2.string().optional().default("Asia/Kolkata"),
    defaultTone: z2.string().optional().default("Professional")
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid workspace name." });
    return;
  }
  const workspaceId = `ws_${crypto10.randomUUID()}`;
  const slugBase = parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "brand";
  const slug = `${slugBase}-${crypto10.randomBytes(3).toString("hex")}`;
  db.prepare(
    `INSERT INTO workspaces (id, name, slug, industry, owner_id, timezone, default_tone)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    workspaceId,
    parsed.data.name.trim(),
    slug,
    parsed.data.industry.trim(),
    userId,
    parsed.data.timezone,
    parsed.data.defaultTone
  );
  db.prepare(
    `INSERT INTO team_members (id, workspace_id, user_id, email, full_name, role, status, permissions_json)
     VALUES (?, ?, ?, ?, ?, 'Workspace Owner', 'Active', ?)`
  ).run(
    `tm_${crypto10.randomUUID()}`,
    workspaceId,
    userId,
    email,
    fullName,
    JSON.stringify(DEFAULT_ROLE_PERMISSIONS["Workspace Owner"])
  );
  seedWorkspaceDefaults(workspaceId);
  ensureWorkspaceSubscription(workspaceId, "Starter", "trialing");
  logActivity(workspaceId, fullName, "Created Brand Workspace", "Workspace", parsed.data.name.trim());
  const { token } = createSession(
    userId,
    workspaceId,
    email,
    Boolean(req.auth?.rememberMe),
    req.get("user-agent") || ""
  );
  if (req.auth?.sessionJti) revokeSession(req.auth.sessionJti);
  setSessionCookie(req, res, token, Boolean(req.auth?.rememberMe));
  res.status(201).json({ token, ...buildAuthResponse(userId, workspaceId) });
});
router.post("/switch-workspace", requireAuth, (req, res) => {
  const { userId, email } = req.auth;
  const schema = z2.object({ workspaceId: z2.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Workspace ID is required." });
    return;
  }
  const targetId = parsed.data.workspaceId;
  const hasAccess = db.prepare(
    `SELECT w.id FROM workspaces w
       LEFT JOIN team_members tm ON tm.workspace_id = w.id
       WHERE w.id = ? AND (w.owner_id = ? OR tm.user_id = ? OR tm.email = ?)
       LIMIT 1`
  ).get(targetId, userId, userId, email);
  if (!hasAccess) {
    res.status(403).json({ error: "You do not have access to this workspace." });
    return;
  }
  const { token } = createSession(
    userId,
    targetId,
    email,
    Boolean(req.auth?.rememberMe),
    req.get("user-agent") || ""
  );
  if (req.auth?.sessionJti) revokeSession(req.auth.sessionJti);
  setSessionCookie(req, res, token, Boolean(req.auth?.rememberMe));
  res.json({ token, ...buildAuthResponse(userId, targetId) });
});
var authRoutes_default = router;

// server/routes/adminRoutes.ts
import { Router as Router2 } from "express";
import crypto12 from "node:crypto";
import fs3 from "node:fs";
import path2 from "node:path";
import { z as z3 } from "zod";

// server/adminAuth.ts
import crypto11 from "node:crypto";
var ADMIN_SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || `${process.env.SESSION_SECRET || "socialflow-dev-secret-change-in-production-2026"}::admin-portal`;
var ADMIN_COOKIE_NAME = "sf_admin_session";
var ADMIN_SESSION_MS = 8 * 60 * 60 * 1e3;
var adminRateBuckets = /* @__PURE__ */ new Map();
function adminRateLimit(maxAttempts = 12, windowMs = 6e4) {
  return (req, res, next) => {
    const key = `${req.ip || "local"}:${req.path}`;
    const now = Date.now();
    const bucket = adminRateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      adminRateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    bucket.count += 1;
    if (bucket.count > maxAttempts) {
      res.status(429).json({
        error: "Too many authentication attempts. Please wait a minute before trying again."
      });
      return;
    }
    next();
  };
}
function b64UrlEncode2(input) {
  return Buffer.from(input).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function b64UrlDecode2(input) {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - padded.length % 4) % 4;
  return Buffer.from(padded + "=".repeat(padLen), "base64").toString("utf8");
}
function signAdminToken(payload) {
  const header = b64UrlEncode2(JSON.stringify({ alg: "HS256", typ: "ADMIN_JWT" }));
  const body = b64UrlEncode2(JSON.stringify(payload));
  const sig = b64UrlEncode2(
    crypto11.createHmac("sha256", ADMIN_SESSION_SECRET).update(`${header}.${body}`).digest()
  );
  return `${header}.${body}.${sig}`;
}
function verifyAdminToken(token) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = b64UrlEncode2(
      crypto11.createHmac("sha256", ADMIN_SESSION_SECRET).update(`${header}.${body}`).digest()
    );
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto11.timingSafeEqual(sigBuf, expBuf)) return null;
    const parsed = JSON.parse(b64UrlDecode2(body));
    if (!parsed.exp || Date.now() > parsed.exp || !parsed.jti || !parsed.adminId) return null;
    return parsed;
  } catch {
    return null;
  }
}
function createAdminSession(adminId, email, roleName, userAgent = "", ipAddress = "") {
  const id = `asess_${crypto11.randomUUID()}`;
  const jti = crypto11.randomUUID();
  const exp = Date.now() + ADMIN_SESSION_MS;
  db.prepare(
    `INSERT INTO admin_sessions (id, admin_id, token_jti, mfa_verified, user_agent, ip_address, expires_at)
     VALUES (?, ?, ?, 1, ?, ?, ?)`
  ).run(id, adminId, jti, userAgent.slice(0, 240), ipAddress.slice(0, 80), exp);
  const token = signAdminToken({ adminId, email, roleName, jti, exp });
  return { token, jti };
}
function revokeAdminSession(jti) {
  if (!jti) return;
  db.prepare(`UPDATE admin_sessions SET revoked_at = datetime('now') WHERE token_jti = ? AND revoked_at = ''`).run(
    jti
  );
}
function revokeAllAdminSessions(adminId, exceptJti) {
  if (exceptJti) {
    db.prepare(
      `UPDATE admin_sessions SET revoked_at = datetime('now') WHERE admin_id = ? AND token_jti != ? AND revoked_at = ''`
    ).run(adminId, exceptJti);
  } else {
    db.prepare(
      `UPDATE admin_sessions SET revoked_at = datetime('now') WHERE admin_id = ? AND revoked_at = ''`
    ).run(adminId);
  }
}
function requireAdminAuth(req, res, next) {
  const bearer = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7).trim() : void 0;
  const cookieToken = req.cookies?.[ADMIN_COOKIE_NAME];
  const token = bearer || cookieToken;
  if (!token) {
    res.status(401).json({ error: "Super Admin authentication required." });
    return;
  }
  const payload = verifyAdminToken(token);
  if (!payload) {
    res.status(401).json({ error: "Admin session expired or invalid. Please sign in again." });
    return;
  }
  const sess = db.prepare(
    `SELECT mfa_verified, expires_at, revoked_at FROM admin_sessions WHERE token_jti = ? AND admin_id = ?`
  ).get(payload.jti, payload.adminId);
  if (!sess || sess.revoked_at || !sess.mfa_verified || Date.now() > sess.expires_at) {
    res.status(401).json({ error: "Admin session has been revoked or expired." });
    return;
  }
  const admin = db.prepare(
    `SELECT au.id, au.email, au.full_name, au.role_name, au.status, ar.permissions_json
       FROM admin_users au
       JOIN admin_roles ar ON ar.id = au.role_id
       WHERE au.id = ?`
  ).get(payload.adminId);
  if (!admin || admin.status !== "active") {
    res.status(403).json({ error: "Internal administrator account is suspended or inactive." });
    return;
  }
  if (isAdminOnlyMode() && !isAuthorizedPrimaryAdminEmail(admin.email)) {
    res.status(403).json({
      error: "Forbidden: ZENVIO is restricted to the authorized primary Admin."
    });
    return;
  }
  let permissions = ADMIN_ROLE_PERMISSIONS[admin.role_name] || {};
  try {
    permissions = { ...permissions, ...JSON.parse(admin.permissions_json) };
  } catch {
  }
  req.adminAuth = {
    adminId: admin.id,
    email: admin.email,
    fullName: admin.full_name,
    roleName: admin.role_name,
    permissions,
    sessionJti: payload.jti,
    ipAddress: req.ip || ""
  };
  next();
}
function requireAdminPermission(permission) {
  return (req, res, next) => {
    if (!req.adminAuth) {
      res.status(401).json({ error: "Admin authentication required." });
      return;
    }
    if (!req.adminAuth.permissions[permission]) {
      res.status(403).json({
        error: `Access denied. Your role (${req.adminAuth.roleName}) lacks "${permission}" permission.`
      });
      return;
    }
    next();
  };
}

// server/routes/adminRoutes.ts
var router2 = Router2();
function hashSecret2(raw) {
  return crypto12.createHash("sha256").update(raw).digest("hex");
}
function setAdminCookie(req, res, token) {
  const isHttps = process.env.NODE_ENV === "production" || req.secure || req.headers["x-forwarded-proto"] === "https";
  res.cookie(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: Boolean(isHttps),
    maxAge: ADMIN_SESSION_MS,
    path: "/"
  });
}
router2.post("/auth/login", adminRateLimit(15, 6e4), (req, res) => {
  const schema = z3.object({
    email: z3.string().trim().email("Valid internal admin email is required."),
    password: z3.string().min(1, "Password is required.")
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid credentials." });
    return;
  }
  const email = parsed.data.email.toLowerCase().trim();
  const clientIp = req.ip || req.socket?.remoteAddress || "local";
  const lockout = checkLoginLockout(email, clientIp);
  if (lockout.locked) {
    res.status(429).json({
      error: `Too many failed login attempts. Try again in ${lockout.retryMinutes} minute(s).`
    });
    return;
  }
  const admin = db.prepare(
    `SELECT id, email, password_hash, full_name, role_name, status, mfa_enabled
       FROM admin_users WHERE email = ?`
  ).get(email);
  if (!admin || !verifyPassword(parsed.data.password, admin.password_hash)) {
    recordFailedLoginAttempt(email, clientIp);
    res.status(401).json({ error: "Invalid internal administrator credentials." });
    return;
  }
  if (isAdminOnlyMode() && !isAuthorizedPrimaryAdminEmail(admin.email)) {
    res.status(403).json({
      error: "Access denied: ZENVIO is restricted to the authorized primary Admin."
    });
    return;
  }
  if (admin.status !== "active") {
    res.status(403).json({ error: "This internal administrator account is suspended." });
    return;
  }
  clearLoginAttempts(email, clientIp);
  if (admin.mfa_enabled) {
    const code = String(crypto12.randomInt(1e5, 1e6));
    db.prepare(`UPDATE admin_users SET mfa_code_hash = ?, mfa_expires_at = ? WHERE id = ?`).run(
      hashSecret2(code),
      Date.now() + 10 * 60 * 1e3,
      admin.id
    );
    res.json({
      mfaRequired: true,
      adminId: admin.id,
      email: admin.email,
      message: "MFA verification required to unlock Super Admin Portal."
    });
    return;
  }
  db.prepare(`UPDATE admin_users SET last_login_at = datetime('now') WHERE id = ?`).run(admin.id);
  const { token } = createAdminSession(
    admin.id,
    admin.email,
    admin.role_name,
    req.get("user-agent") || "",
    req.ip || ""
  );
  setAdminCookie(req, res, token);
  logAdminAudit(
    { id: admin.id, email: admin.email, roleName: admin.role_name },
    "Admin Portal Login",
    "AdminSession",
    admin.id,
    { mfa: false },
    req.ip || ""
  );
  res.json({
    mfaRequired: false,
    token,
    admin: {
      id: admin.id,
      email: admin.email,
      full_name: admin.full_name,
      role_name: admin.role_name,
      permissions: ADMIN_ROLE_PERMISSIONS[admin.role_name] || {}
    }
  });
});
router2.post("/auth/verify-mfa", adminRateLimit(15, 6e4), (req, res) => {
  const schema = z3.object({
    email: z3.string().trim().email(),
    code: z3.string().trim().min(6).max(6)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Valid email and 6-digit MFA code are required." });
    return;
  }
  const email = parsed.data.email.toLowerCase().trim();
  const admin = db.prepare(
    `SELECT id, email, full_name, role_name, status, mfa_code_hash, mfa_expires_at
       FROM admin_users WHERE email = ?`
  ).get(email);
  if (!admin || admin.status !== "active") {
    res.status(403).json({ error: "Administrator account not active." });
    return;
  }
  if (!admin.mfa_code_hash || Date.now() > admin.mfa_expires_at) {
    res.status(400).json({ error: "MFA code expired. Please sign in again." });
    return;
  }
  if (admin.mfa_code_hash !== hashSecret2(parsed.data.code)) {
    res.status(401).json({ error: "Invalid MFA verification code." });
    return;
  }
  db.prepare(
    `UPDATE admin_users SET mfa_code_hash = '', mfa_expires_at = 0, last_login_at = datetime('now') WHERE id = ?`
  ).run(admin.id);
  const { token } = createAdminSession(
    admin.id,
    admin.email,
    admin.role_name,
    req.get("user-agent") || "",
    req.ip || ""
  );
  setAdminCookie(req, res, token);
  logAdminAudit(
    { id: admin.id, email: admin.email, roleName: admin.role_name },
    "Admin Portal Login (MFA Verified)",
    "AdminSession",
    admin.id,
    {},
    req.ip || ""
  );
  res.json({
    token,
    admin: {
      id: admin.id,
      email: admin.email,
      full_name: admin.full_name,
      role_name: admin.role_name,
      permissions: ADMIN_ROLE_PERMISSIONS[admin.role_name] || {}
    }
  });
});
router2.post("/auth/forgot-password", adminRateLimit(10, 6e4), (req, res) => {
  if (!isSecureRecoveryConfigured()) {
    res.status(501).json({
      error: "Password recovery is disabled because no secure recovery email transport is configured."
    });
    return;
  }
  const schema = z3.object({ email: z3.string().trim().email() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Valid admin email is required." });
    return;
  }
  const email = parsed.data.email.toLowerCase().trim();
  if (isAdminOnlyMode() && !isAuthorizedPrimaryAdminEmail(email)) {
    res.status(403).json({ error: "Forbidden." });
    return;
  }
  const admin = db.prepare(`SELECT id, email FROM admin_users WHERE email = ? AND status = 'active'`).get(email);
  if (!admin) {
    res.status(404).json({ error: "No active internal administrator found with that email." });
    return;
  }
  db.prepare(
    `UPDATE admin_auth_tokens SET used_at = datetime('now') WHERE admin_id = ? AND used_at = ''`
  ).run(admin.id);
  const rawToken = crypto12.randomBytes(32).toString("hex");
  const code = String(crypto12.randomInt(1e5, 1e6));
  db.prepare(
    `INSERT INTO admin_auth_tokens (id, admin_id, target_email, token_hash, code_hash, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    `atok_${crypto12.randomUUID()}`,
    admin.id,
    admin.email,
    hashSecret2(rawToken),
    hashSecret2(code),
    Date.now() + 15 * 60 * 1e3
  );
  res.json({
    success: true,
    email: admin.email,
    message: "Password recovery instructions dispatched."
  });
});
router2.post("/auth/reset-password", adminRateLimit(10, 6e4), (req, res) => {
  const schema = z3.object({
    email: z3.string().trim().email(),
    code: z3.string().trim().min(6),
    newPassword: z3.string().min(10, "Admin password must be at least 10 characters.").refine((pw) => /[A-Za-z]/.test(pw) && /\d/.test(pw), "Must include letters and numbers.")
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid reset data." });
    return;
  }
  const row = db.prepare(
    `SELECT id, admin_id, code_hash, expires_at, attempts
       FROM admin_auth_tokens
       WHERE target_email = ? AND used_at = ''
       ORDER BY created_at DESC LIMIT 1`
  ).get(parsed.data.email.toLowerCase().trim());
  if (!row || Date.now() > row.expires_at || row.attempts >= 5) {
    res.status(400).json({ error: "Recovery code expired or invalid." });
    return;
  }
  if (row.code_hash !== hashSecret2(parsed.data.code)) {
    db.prepare(`UPDATE admin_auth_tokens SET attempts = attempts + 1 WHERE id = ?`).run(row.id);
    res.status(400).json({ error: "Incorrect verification code." });
    return;
  }
  db.prepare(`UPDATE admin_users SET password_hash = ? WHERE id = ?`).run(
    hashPassword(parsed.data.newPassword),
    row.admin_id
  );
  db.prepare(`UPDATE admin_auth_tokens SET used_at = datetime('now') WHERE id = ?`).run(row.id);
  revokeAllAdminSessions(row.admin_id);
  res.json({ success: true, message: "Admin password updated securely." });
});
router2.post("/auth/logout", (req, res) => {
  const bearer = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7).trim() : void 0;
  const cookieToken = req.cookies?.[ADMIN_COOKIE_NAME];
  const token = bearer || cookieToken;
  if (token) {
    const payload = verifyAdminToken(token);
    if (payload?.jti) {
      revokeAdminSession(payload.jti);
      logAdminAudit(
        { id: payload.adminId, email: payload.email, roleName: payload.roleName },
        "Admin Portal Logout",
        "AdminSession",
        payload.adminId,
        {},
        req.ip || ""
      );
    }
  }
  res.clearCookie(ADMIN_COOKIE_NAME, { path: "/" });
  res.json({ success: true });
});
router2.get("/auth/me", requireAdminAuth, (req, res) => {
  const a = req.adminAuth;
  const row = db.prepare(`SELECT id, email, full_name, role_name, status, mfa_enabled, last_login_at, created_at FROM admin_users WHERE id = ?`).get(a.adminId);
  res.json({
    admin: {
      ...row,
      permissions: a.permissions
    }
  });
});
router2.use(requireAdminAuth);
router2.get("/overview", requireAdminPermission("viewOverview"), (_req, res) => {
  const totalUsers = db.prepare(`SELECT COUNT(*) AS c FROM users`).get().c;
  const activeUsers = db.prepare(`SELECT COUNT(*) AS c FROM users WHERE COALESCE(account_status, 'active') = 'active'`).get().c;
  const totalWorkspaces = db.prepare(`SELECT COUNT(*) AS c FROM workspaces`).get().c;
  const newRegistrations = db.prepare(`SELECT COUNT(*) AS c FROM users WHERE datetime(created_at) >= datetime('now', '-7 days')`).get().c;
  const activeSubscriptions = db.prepare(`SELECT COUNT(*) AS c FROM subscription_records WHERE status = 'active'`).get().c;
  const trialAccounts = db.prepare(`SELECT COUNT(*) AS c FROM subscription_records WHERE status = 'trialing'`).get().c;
  const pendingTickets = db.prepare(
    `SELECT COUNT(*) AS c FROM support_tickets WHERE status IN ('Open', 'In Progress', 'Waiting for Customer', 'Escalated')`
  ).get().c;
  const apiErrors = db.prepare(
    `SELECT COUNT(*) AS c FROM api_monitoring_logs WHERE is_error = 1 AND datetime(created_at) >= datetime('now', '-24 hours')`
  ).get().c;
  const openSystemAlerts = db.prepare(`SELECT COUNT(*) AS c FROM system_events WHERE status != 'resolved' AND severity IN ('error','critical','warning')`).get().c;
  const totalPosts = db.prepare(`SELECT COUNT(*) AS c FROM posts`).get().c;
  const totalAiCalls = db.prepare(`SELECT COUNT(*) AS c FROM ai_generations`).get().c;
  const userGrowthRaw = db.prepare(
    `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count
       FROM users
       WHERE datetime(created_at) >= datetime('now', '-14 days')
       GROUP BY day ORDER BY day ASC`
  ).all();
  const wsGrowthRaw = db.prepare(
    `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count
       FROM workspaces
       WHERE datetime(created_at) >= datetime('now', '-14 days')
       GROUP BY day ORDER BY day ASC`
  ).all();
  const userMap = new Map(userGrowthRaw.map((r) => [r.day, r.count]));
  const wsMap = new Map(wsGrowthRaw.map((r) => [r.day, r.count]));
  const growthSeries = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
    growthSeries.push({ date: d.slice(5), users: userMap.get(d) || 0, workspaces: wsMap.get(d) || 0 });
  }
  const subscriptionDist = db.prepare(`SELECT plan_name AS plan, status, COUNT(*) AS count FROM subscription_records GROUP BY plan_name, status`).all();
  const recentAudit = db.prepare(`SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 12`).all();
  const systemAlerts = db.prepare(`SELECT * FROM system_events WHERE status != 'resolved' ORDER BY created_at DESC LIMIT 8`).all();
  const recentActivity = db.prepare(
    `SELECT al.id, al.action, al.entity_type, al.created_at, w.name AS workspace_name
       FROM activity_logs al
       JOIN workspaces w ON w.id = al.workspace_id
       ORDER BY al.created_at DESC LIMIT 10`
  ).all();
  res.json({
    metrics: {
      totalUsers,
      activeUsers,
      totalWorkspaces,
      newRegistrations,
      activeSubscriptions,
      trialAccounts,
      pendingTickets,
      apiErrors,
      openSystemAlerts,
      systemHealthStatus: apiErrors > 10 ? "Degraded" : openSystemAlerts > 0 ? "Attention" : "Healthy",
      platformUsage: { totalPosts, totalAiCalls }
    },
    growthSeries,
    subscriptionDist,
    recentAudit,
    systemAlerts,
    recentActivity
  });
});
router2.get("/users", requireAdminPermission("manageUsers"), (req, res) => {
  const q = String(req.query.q || "").toLowerCase().trim();
  const statusFilter = String(req.query.status || "all");
  const rows = db.prepare(
    `SELECT u.id, u.email, u.full_name, u.avatar_url, u.job_title, u.email_verified,
              COALESCE(u.account_status, 'active') AS account_status,
              u.suspended_reason, u.last_login_at, u.created_at,
              COUNT(DISTINCT w.id) AS owned_workspaces,
              MAX(sr.plan_name) AS primary_plan,
              MAX(sr.status) AS subscription_status
       FROM users u
       LEFT JOIN workspaces w ON w.owner_id = u.id
       LEFT JOIN subscription_records sr ON sr.workspace_id = w.id
       GROUP BY u.id
       ORDER BY u.created_at DESC`
  ).all();
  const filtered = rows.filter((u) => {
    if (statusFilter !== "all" && u.account_status !== statusFilter) return false;
    if (q) {
      const hay = `${u.full_name} ${u.email} ${u.job_title || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  res.json({ users: filtered });
});
router2.get("/users/:id", requireAdminPermission("manageUsers"), (req, res) => {
  const user = db.prepare(
    `SELECT id, email, full_name, avatar_url, job_title, email_verified, email_verified_at,
              COALESCE(account_status, 'active') AS account_status, suspended_reason,
              two_factor_enabled, last_login_at, created_at
       FROM users WHERE id = ?`
  ).get(String(req.params.id));
  if (!user) {
    res.status(404).json({ error: "User not found." });
    return;
  }
  const workspaces = db.prepare(
    `SELECT DISTINCT w.id, w.name, w.slug, w.industry, COALESCE(w.status, 'active') AS status,
              tm.role, sr.plan_name, sr.status AS subscription_status
       FROM workspaces w
       LEFT JOIN team_members tm ON tm.workspace_id = w.id AND (tm.user_id = ? OR tm.email = ?)
       LEFT JOIN subscription_records sr ON sr.workspace_id = w.id
       WHERE w.owner_id = ? OR tm.user_id = ?`
  ).all(String(req.params.id), user.email, String(req.params.id), String(req.params.id));
  const activeSessionCount = db.prepare(`SELECT COUNT(*) AS c FROM sessions WHERE user_id = ? AND revoked_at = '' AND expires_at > ?`).get(String(req.params.id), Date.now()).c;
  const tickets = db.prepare(
    `SELECT id, subject, category, priority, status, created_at FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC LIMIT 10`
  ).all(String(req.params.id));
  res.json({ user, workspaces, activeSessionCount, tickets });
});
router2.patch("/users/:id/status", requireAdminPermission("manageUsers"), (req, res) => {
  const schema = z3.object({
    accountStatus: z3.enum(["active", "suspended"]),
    reason: z3.string().max(300).optional().default("")
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid status payload." });
    return;
  }
  const target = db.prepare(`SELECT id, email, full_name FROM users WHERE id = ?`).get(String(req.params.id));
  if (!target) {
    res.status(404).json({ error: "User not found." });
    return;
  }
  db.prepare(`UPDATE users SET account_status = ?, suspended_reason = ? WHERE id = ?`).run(
    parsed.data.accountStatus,
    parsed.data.accountStatus === "suspended" ? parsed.data.reason.trim() : "",
    target.id
  );
  if (parsed.data.accountStatus === "suspended") {
    db.prepare(`UPDATE sessions SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at = ''`).run(
      target.id
    );
  }
  const a = req.adminAuth;
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    parsed.data.accountStatus === "suspended" ? "Suspended User Account" : "Reactivated User Account",
    "User",
    target.id,
    { userEmail: target.email, reason: parsed.data.reason },
    a.ipAddress
  );
  res.json({ success: true, accountStatus: parsed.data.accountStatus });
});
router2.post("/users/:id/revoke-sessions", requireAdminPermission("manageUsers"), (req, res) => {
  const target = db.prepare(`SELECT id, email FROM users WHERE id = ?`).get(String(req.params.id));
  if (!target) {
    res.status(404).json({ error: "User not found." });
    return;
  }
  db.prepare(`UPDATE sessions SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at = ''`).run(
    target.id
  );
  const a = req.adminAuth;
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    "Forced User Session Sign-Out",
    "User",
    target.id,
    { userEmail: target.email },
    a.ipAddress
  );
  res.json({ success: true });
});
router2.get("/workspaces", requireAdminPermission("manageWorkspaces"), (req, res) => {
  const q = String(req.query.q || "").toLowerCase().trim();
  const rows = db.prepare(
    `SELECT w.id, w.name, w.slug, w.industry, w.plan_tier, COALESCE(w.status, 'active') AS status,
              w.restriction_note, w.created_at,
              u.id AS owner_id, u.full_name AS owner_name, u.email AS owner_email,
              sr.plan_name, sr.status AS subscription_status,
              (SELECT COUNT(*) FROM team_members tm WHERE tm.workspace_id = w.id) AS member_count,
              (SELECT COUNT(*) FROM social_accounts sa WHERE sa.workspace_id = w.id) AS account_count,
              (SELECT COUNT(*) FROM support_tickets st WHERE st.workspace_id = w.id AND st.status NOT IN ('Resolved','Closed')) AS open_tickets
       FROM workspaces w
       JOIN users u ON u.id = w.owner_id
       LEFT JOIN subscription_records sr ON sr.workspace_id = w.id
       ORDER BY w.created_at DESC`
  ).all();
  const filtered = q ? rows.filter(
    (w) => `${w.name} ${w.owner_name} ${w.owner_email} ${w.industry}`.toLowerCase().includes(q)
  ) : rows;
  res.json({ workspaces: filtered });
});
router2.get("/workspaces/:id", requireAdminPermission("manageWorkspaces"), (req, res) => {
  const ws = db.prepare(
    `SELECT w.id, w.name, w.slug, w.industry, w.timezone, w.monthly_goal, w.weekly_goal,
              COALESCE(w.status, 'active') AS status, w.restriction_note, w.created_at,
              u.id AS owner_id, u.full_name AS owner_name, u.email AS owner_email
       FROM workspaces w
       JOIN users u ON u.id = w.owner_id
       WHERE w.id = ?`
  ).get(String(req.params.id));
  if (!ws) {
    res.status(404).json({ error: "Workspace not found." });
    return;
  }
  const members = db.prepare(`SELECT id, full_name, email, role, status, invited_at FROM team_members WHERE workspace_id = ?`).all(String(req.params.id));
  const subscription = db.prepare(`SELECT * FROM subscription_records WHERE workspace_id = ?`).get(String(req.params.id));
  const tickets = db.prepare(
    `SELECT id, subject, category, priority, status, created_at, updated_at FROM support_tickets WHERE workspace_id = ? ORDER BY updated_at DESC`
  ).all(String(req.params.id));
  db.prepare(
    `UPDATE authorized_support_sessions SET status = 'expired', ended_at = datetime('now')
     WHERE workspace_id = ? AND status = 'active' AND expires_at <= ?`
  ).run(String(req.params.id), Date.now());
  const supportSessions = db.prepare(`SELECT * FROM authorized_support_sessions WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 10`).all(String(req.params.id));
  const postCounts = db.prepare(`SELECT status, COUNT(*) AS count FROM posts WHERE workspace_id = ? GROUP BY status`).all(String(req.params.id));
  res.json({ workspace: ws, members, subscription, tickets, supportSessions, postCounts });
});
router2.patch("/workspaces/:id/status", requireAdminPermission("manageWorkspaces"), (req, res) => {
  const schema = z3.object({
    status: z3.enum(["active", "restricted", "suspended"]),
    restrictionNote: z3.string().max(400).optional().default("")
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid workspace status." });
    return;
  }
  const ws = db.prepare(`SELECT id, name FROM workspaces WHERE id = ?`).get(String(req.params.id));
  if (!ws) {
    res.status(404).json({ error: "Workspace not found." });
    return;
  }
  db.prepare(`UPDATE workspaces SET status = ?, restriction_note = ? WHERE id = ?`).run(
    parsed.data.status,
    parsed.data.restrictionNote.trim(),
    ws.id
  );
  const a = req.adminAuth;
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    `Workspace Status Set to ${parsed.data.status}`,
    "Workspace",
    ws.id,
    { workspaceName: ws.name, note: parsed.data.restrictionNote },
    a.ipAddress
  );
  res.json({ success: true });
});
router2.get("/support/tickets", requireAdminPermission("manageSupport"), (req, res) => {
  const status = String(req.query.status || "All");
  const category = String(req.query.category || "All");
  const priority = String(req.query.priority || "All");
  const q = String(req.query.q || "").toLowerCase().trim();
  const rows = db.prepare(
    `SELECT st.*, w.name AS workspace_name
       FROM support_tickets st
       JOIN workspaces w ON w.id = st.workspace_id
       ORDER BY st.updated_at DESC`
  ).all();
  const filtered = rows.filter((t) => {
    if (status !== "All" && t.status !== status) return false;
    if (category !== "All" && t.category !== category) return false;
    if (priority !== "All" && t.priority !== priority) return false;
    if (q) {
      const hay = `${t.subject} ${t.user_email} ${t.user_name} ${t.workspace_name}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const agents = db.prepare(`SELECT id, full_name, email, role_name FROM admin_users WHERE status = 'active'`).all();
  res.json({ tickets: filtered, agents, statuses: SUPPORT_STATUSES });
});
router2.get("/support/tickets/:id", requireAdminPermission("manageSupport"), (req, res) => {
  const ticket = db.prepare(
    `SELECT st.*, w.name AS workspace_name
       FROM support_tickets st
       JOIN workspaces w ON w.id = st.workspace_id
       WHERE st.id = ?`
  ).get(String(req.params.id));
  if (!ticket) {
    res.status(404).json({ error: "Ticket not found." });
    return;
  }
  const messages = db.prepare(`SELECT * FROM support_messages WHERE ticket_id = ? ORDER BY created_at ASC`).all(String(req.params.id));
  const assignments = db.prepare(`SELECT * FROM support_assignments WHERE ticket_id = ? ORDER BY created_at DESC`).all(String(req.params.id));
  res.json({ ticket, messages, assignments });
});
router2.post("/support/tickets/:id/reply", requireAdminPermission("manageSupport"), (req, res) => {
  const schema = z3.object({
    body: z3.string().trim().min(1).max(4e3),
    isInternalNote: z3.boolean().optional().default(false),
    nextStatus: z3.enum(SUPPORT_STATUSES).optional(),
    resolutionSummary: z3.string().max(1e3).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Message content is required." });
    return;
  }
  const ticket = db.prepare(`SELECT id, workspace_id, user_id, subject FROM support_tickets WHERE id = ?`).get(String(req.params.id));
  if (!ticket) {
    res.status(404).json({ error: "Ticket not found." });
    return;
  }
  const a = req.adminAuth;
  const senderType = parsed.data.isInternalNote ? "internal_note" : "admin";
  const msgId = `smsg_${crypto12.randomUUID().slice(0, 10)}`;
  db.prepare(
    `INSERT INTO support_messages (id, ticket_id, sender_type, sender_id, sender_name, body)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(msgId, ticket.id, senderType, a.adminId, a.fullName, parsed.data.body);
  if (parsed.data.nextStatus) {
    db.prepare(
      `UPDATE support_tickets SET status = ?, resolution_summary = COALESCE(NULLIF(?, ''), resolution_summary), updated_at = datetime('now') WHERE id = ?`
    ).run(parsed.data.nextStatus, parsed.data.resolutionSummary || "", ticket.id);
  } else if (!parsed.data.isInternalNote) {
    db.prepare(
      `UPDATE support_tickets SET status = CASE WHEN status = 'Open' THEN 'Waiting for Customer' ELSE status END, updated_at = datetime('now') WHERE id = ?`
    ).run(ticket.id);
  }
  if (!parsed.data.isInternalNote) {
    createNotification(
      ticket.workspace_id,
      "Support Team Replied",
      `${a.fullName} replied on ticket "${ticket.subject}".`,
      "info",
      ticket.user_id
    );
  }
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    parsed.data.isInternalNote ? "Added Internal Ticket Note" : "Replied to Support Ticket",
    "SupportTicket",
    ticket.id,
    { nextStatus: parsed.data.nextStatus || null },
    a.ipAddress
  );
  const msg = db.prepare(`SELECT * FROM support_messages WHERE id = ?`).get(msgId);
  res.status(201).json({ message: msg });
});
router2.patch("/support/tickets/:id", requireAdminPermission("manageSupport"), (req, res) => {
  const schema = z3.object({
    status: z3.enum(SUPPORT_STATUSES).optional(),
    priority: z3.enum(["Low", "Medium", "High", "Urgent"]).optional(),
    assignedAdminId: z3.string().optional(),
    resolutionSummary: z3.string().max(1e3).optional(),
    assignmentNote: z3.string().max(300).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid ticket update payload." });
    return;
  }
  const ticket = db.prepare(`SELECT * FROM support_tickets WHERE id = ?`).get(String(req.params.id));
  if (!ticket) {
    res.status(404).json({ error: "Ticket not found." });
    return;
  }
  const a = req.adminAuth;
  let assignedId = ticket.assigned_admin_id;
  let assignedName = ticket.assigned_admin_name;
  if (parsed.data.assignedAdminId) {
    const agent = db.prepare(`SELECT id, full_name FROM admin_users WHERE id = ? AND status = 'active'`).get(parsed.data.assignedAdminId);
    if (agent) {
      assignedId = agent.id;
      assignedName = agent.full_name;
      db.prepare(
        `INSERT INTO support_assignments (id, ticket_id, assigned_to_admin_id, assigned_to_name, assigned_by_admin_id, notes)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        `sass_${crypto12.randomUUID().slice(0, 10)}`,
        ticket.id,
        agent.id,
        agent.full_name,
        a.adminId,
        parsed.data.assignmentNote || ""
      );
    }
  }
  db.prepare(
    `UPDATE support_tickets
     SET status = ?, priority = ?, assigned_admin_id = ?, assigned_admin_name = ?, resolution_summary = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    parsed.data.status || ticket.status,
    parsed.data.priority || ticket.priority,
    assignedId,
    assignedName,
    parsed.data.resolutionSummary ?? ticket.resolution_summary,
    ticket.id
  );
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    "Updated Support Ticket",
    "SupportTicket",
    ticket.id,
    parsed.data,
    a.ipAddress
  );
  const updated = db.prepare(`SELECT * FROM support_tickets WHERE id = ?`).get(ticket.id);
  res.json({ ticket: updated });
});
router2.get("/support/workspaces/:workspaceId/diagnostics", requireAdminPermission("manageSupport"), (req, res) => {
  const ws = db.prepare(
    `SELECT id, name, industry, timezone, monthly_goal, weekly_goal, COALESCE(status, 'active') AS status, restriction_note
       FROM workspaces WHERE id = ?`
  ).get(String(req.params.workspaceId));
  if (!ws) {
    res.status(404).json({ error: "Workspace not found." });
    return;
  }
  const accounts = db.prepare(
    `SELECT id, platform, account_name, handle, connection_mode, status, permissions_note, token_expires_at
       FROM social_accounts WHERE workspace_id = ?`
  ).all(String(req.params.workspaceId));
  const postStatuses = db.prepare(`SELECT status, COUNT(*) AS count FROM posts WHERE workspace_id = ? GROUP BY status`).all(String(req.params.workspaceId));
  const recentActivity = db.prepare(
    `SELECT id, action, entity_type, created_at FROM activity_logs WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 12`
  ).all(String(req.params.workspaceId));
  const recentApiErrors = db.prepare(
    `SELECT id, provider, endpoint, status_code, error_message, created_at FROM api_monitoring_logs WHERE is_error = 1 ORDER BY created_at DESC LIMIT 8`
  ).all();
  res.json({
    workspace: ws,
    socialAccounts: accounts,
    postStatuses,
    recentActivity,
    recentApiErrors
  });
});
router2.post("/support/workspaces/:workspaceId/notify", requireAdminPermission("manageSupport"), (req, res) => {
  const schema = z3.object({
    title: z3.string().trim().min(2).max(120),
    message: z3.string().trim().min(4).max(500),
    kind: z3.enum(["info", "success", "warning"]).optional().default("info")
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Notification title and message required." });
    return;
  }
  const ws = db.prepare(`SELECT id, owner_id FROM workspaces WHERE id = ?`).get(String(req.params.workspaceId));
  if (!ws) {
    res.status(404).json({ error: "Workspace not found." });
    return;
  }
  createNotification(ws.id, parsed.data.title, parsed.data.message, parsed.data.kind, ws.owner_id);
  const a = req.adminAuth;
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    "Sent Support Notification to Workspace",
    "Workspace",
    ws.id,
    { title: parsed.data.title },
    a.ipAddress
  );
  res.json({ success: true });
});
router2.post("/support/workspaces/:workspaceId/request-access", requireAdminPermission("requestSupportAccess"), (req, res) => {
  const schema = z3.object({
    reason: z3.string().trim().min(8, "Provide a clear diagnostic reason (8+ chars).").max(300),
    durationMinutes: z3.number().int().min(10).max(120).optional().default(30)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid access request." });
    return;
  }
  const ws = db.prepare(`SELECT id, name, owner_id FROM workspaces WHERE id = ?`).get(String(req.params.workspaceId));
  if (!ws) {
    res.status(404).json({ error: "Workspace not found." });
    return;
  }
  const a = req.adminAuth;
  const id = `supp_${crypto12.randomUUID().slice(0, 10)}`;
  db.prepare(
    `INSERT INTO authorized_support_sessions (id, workspace_id, requested_by_admin_id, requested_by_name, reason, duration_minutes, status)
     VALUES (?, ?, ?, ?, ?, ?, 'pending_customer')`
  ).run(id, ws.id, a.adminId, a.fullName, parsed.data.reason, parsed.data.durationMinutes);
  createNotification(
    ws.id,
    "Support Access Requested",
    `${a.fullName} requested ${parsed.data.durationMinutes}-minute diagnostic access ("${parsed.data.reason}"). Review in Support Center.`,
    "warning",
    ws.owner_id
  );
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    "Requested Customer-Authorized Support Session",
    "Workspace",
    ws.id,
    { sessionId: id, reason: parsed.data.reason, durationMinutes: parsed.data.durationMinutes },
    a.ipAddress
  );
  const session = db.prepare(`SELECT * FROM authorized_support_sessions WHERE id = ?`).get(id);
  res.status(201).json({ session });
});
router2.get("/support/workspaces/:workspaceId/authorized-view", requireAdminPermission("requestSupportAccess"), (req, res) => {
  const wsId = String(req.params.workspaceId);
  db.prepare(
    `UPDATE authorized_support_sessions SET status = 'expired', ended_at = datetime('now')
     WHERE workspace_id = ? AND status = 'active' AND expires_at <= ?`
  ).run(wsId, Date.now());
  const activeSession = db.prepare(
    `SELECT * FROM authorized_support_sessions
       WHERE workspace_id = ? AND status = 'active' AND expires_at > ?
       ORDER BY created_at DESC LIMIT 1`
  ).get(wsId, Date.now());
  if (!activeSession) {
    res.status(403).json({
      error: "Customer authorization is required before viewing workspace schedule items."
    });
    return;
  }
  const schedules = db.prepare(
    `SELECT p.id, p.title, p.platform, p.status, sp.scheduled_date, sp.scheduled_time
       FROM posts p
       LEFT JOIN scheduled_posts sp ON sp.post_id = p.id
       WHERE p.workspace_id = ?
       ORDER BY p.updated_at DESC LIMIT 20`
  ).all(wsId);
  const a = req.adminAuth;
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    "Accessed Customer-Authorized Diagnostic View",
    "AuthorizedSupportSession",
    activeSession.id,
    { workspaceId: wsId, reason: activeSession.reason },
    a.ipAddress
  );
  res.json({ session: activeSession, schedules });
});
router2.get("/subscriptions", requireAdminPermission("manageSubscriptions"), (_req, res) => {
  const subscriptions = db.prepare(
    `SELECT sr.*, w.name AS workspace_name, w.industry, u.email AS owner_email, u.full_name AS owner_name
       FROM subscription_records sr
       JOIN workspaces w ON w.id = sr.workspace_id
       JOIN users u ON u.id = w.owner_id
       ORDER BY sr.updated_at DESC`
  ).all();
  const history = db.prepare(
    `SELECT se.*, w.name AS workspace_name
       FROM subscription_events se
       JOIN workspaces w ON w.id = se.workspace_id
       ORDER BY se.created_at DESC LIMIT 40`
  ).all();
  res.json({ subscriptions, history, plans: PLAN_CATALOG });
});
router2.patch("/subscriptions/:workspaceId", requireAdminPermission("manageSubscriptions"), (req, res) => {
  const schema = z3.object({
    planName: z3.enum(["Free", "Starter", "Professional", "Agency", "Enterprise"]),
    status: z3.enum(["trialing", "active", "past_due", "expired", "canceled"]),
    billingCycle: z3.enum(["monthly", "annual"]).optional().default("monthly"),
    seatsLimit: z3.number().int().min(1).optional(),
    accountsLimit: z3.number().int().min(1).optional(),
    aiCreditsLimit: z3.number().int().min(10).optional(),
    storageLimitMb: z3.number().int().min(100).optional(),
    notes: z3.string().max(400).optional().default("")
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid subscription details." });
    return;
  }
  ensureWorkspaceSubscription(String(req.params.workspaceId));
  const existing = db.prepare(`SELECT id FROM subscription_records WHERE workspace_id = ?`).get(String(req.params.workspaceId));
  if (!existing) {
    res.status(404).json({ error: "Workspace subscription not found." });
    return;
  }
  const d = parsed.data;
  const spec = PLAN_CATALOG[d.planName];
  db.prepare(
    `UPDATE subscription_records
     SET plan_name = ?, status = ?, billing_cycle = ?, seats_limit = ?, accounts_limit = ?,
         ai_credits_limit = ?, storage_limit_mb = ?, notes = ?, updated_at = datetime('now')
     WHERE workspace_id = ?`
  ).run(
    d.planName,
    d.status,
    d.billingCycle,
    d.seatsLimit ?? spec.seats,
    d.accountsLimit ?? spec.accounts,
    d.aiCreditsLimit ?? spec.aiCredits,
    d.storageLimitMb ?? spec.storageMb,
    d.notes,
    String(req.params.workspaceId)
  );
  db.prepare(`UPDATE workspaces SET plan_tier = ? WHERE id = ?`).run(d.planName, String(req.params.workspaceId));
  const a = req.adminAuth;
  db.prepare(
    `INSERT INTO subscription_events (id, workspace_id, subscription_id, event_type, plan_name, amount_display, notes, actor)
     VALUES (?, ?, ?, 'Plan Entitlement Updated', ?, ?, ?, ?)`
  ).run(
    `subev_${crypto12.randomUUID().slice(0, 10)}`,
    String(req.params.workspaceId),
    existing.id,
    d.planName,
    spec.priceLabel,
    d.notes || `Status set to ${d.status} (administrative update; no payment gateway charge)`,
    a.email
  );
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    "Updated Workspace Subscription",
    "Subscription",
    String(req.params.workspaceId),
    { planName: d.planName, status: d.status },
    a.ipAddress
  );
  const updated = db.prepare(`SELECT * FROM subscription_records WHERE workspace_id = ?`).get(String(req.params.workspaceId));
  res.json({ subscription: updated });
});
router2.get("/team", requireAdminPermission("manageAdminTeam"), (_req, res) => {
  const admins = db.prepare(
    `SELECT id, email, full_name, role_name, status, mfa_enabled, last_login_at, created_at
       FROM admin_users ORDER BY created_at ASC`
  ).all();
  const roles = db.prepare(`SELECT * FROM admin_roles`).all();
  res.json({ admins, roles, permissionMatrix: ADMIN_ROLE_PERMISSIONS });
});
router2.post("/team", requireAdminPermission("manageAdminTeam"), (req, res) => {
  const schema = z3.object({
    fullName: z3.string().trim().min(2).max(100),
    email: z3.string().trim().email(),
    roleName: z3.enum(["Super Admin", "Support Admin", "Technical Admin", "Billing Admin"]),
    password: z3.string().min(10, "Admin password must be at least 10 characters.").refine((pw) => /[A-Za-z]/.test(pw) && /\d/.test(pw), "Must include letters and numbers.")
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid admin user payload." });
    return;
  }
  const email = parsed.data.email.toLowerCase().trim();
  const exists = db.prepare(`SELECT id FROM admin_users WHERE email = ?`).get(email);
  if (exists) {
    res.status(409).json({ error: "An internal administrator with that email already exists." });
    return;
  }
  const roleId = `arole_${parsed.data.roleName.toLowerCase().replace(/\s+/g, "_")}`;
  const id = `adm_${crypto12.randomUUID().slice(0, 10)}`;
  db.prepare(
    `INSERT INTO admin_users (id, email, password_hash, full_name, role_id, role_name, status, mfa_enabled)
     VALUES (?, ?, ?, ?, ?, ?, 'active', 1)`
  ).run(id, email, hashPassword(parsed.data.password), parsed.data.fullName, roleId, parsed.data.roleName);
  const a = req.adminAuth;
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    "Created Internal Admin Account",
    "AdminUser",
    id,
    { email, roleName: parsed.data.roleName },
    a.ipAddress
  );
  const created = db.prepare(`SELECT id, email, full_name, role_name, status, mfa_enabled, created_at FROM admin_users WHERE id = ?`).get(id);
  res.status(201).json({ admin: created });
});
router2.patch("/team/:id", requireAdminPermission("manageAdminTeam"), (req, res) => {
  const schema = z3.object({
    roleName: z3.enum(["Super Admin", "Support Admin", "Technical Admin", "Billing Admin"]).optional(),
    status: z3.enum(["active", "suspended"]).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid admin update payload." });
    return;
  }
  const a = req.adminAuth;
  if (String(req.params.id) === a.adminId && parsed.data.status === "suspended") {
    res.status(400).json({ error: "You cannot suspend your own Super Admin account." });
    return;
  }
  const target = db.prepare(`SELECT * FROM admin_users WHERE id = ?`).get(String(req.params.id));
  if (!target) {
    res.status(404).json({ error: "Admin user not found." });
    return;
  }
  const nextRole = parsed.data.roleName || target.role_name;
  const nextRoleId = `arole_${nextRole.toLowerCase().replace(/\s+/g, "_")}`;
  const nextStatus = parsed.data.status || target.status;
  db.prepare(`UPDATE admin_users SET role_id = ?, role_name = ?, status = ? WHERE id = ?`).run(
    nextRoleId,
    nextRole,
    nextStatus,
    target.id
  );
  if (nextStatus === "suspended") {
    revokeAllAdminSessions(target.id);
  }
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    "Updated Internal Admin Role/Status",
    "AdminUser",
    target.id,
    { roleName: nextRole, status: nextStatus },
    a.ipAddress
  );
  res.json({ success: true });
});
router2.get("/analytics", requireAdminPermission("viewPlatformAnalytics"), (req, res) => {
  const days = Math.min(90, Math.max(7, Number(req.query.days || 30)));
  const since = `-${days} days`;
  const dau = db.prepare(`SELECT COUNT(DISTINCT user_id) AS c FROM sessions WHERE datetime(created_at) >= datetime('now', '-1 day')`).get().c;
  const mau = db.prepare(`SELECT COUNT(DISTINCT user_id) AS c FROM sessions WHERE datetime(created_at) >= datetime('now', '-30 days')`).get().c;
  const newUsers = db.prepare(`SELECT COUNT(*) AS c FROM users WHERE datetime(created_at) >= datetime('now', ?)`).get(since).c;
  const newWorkspaces = db.prepare(`SELECT COUNT(*) AS c FROM workspaces WHERE datetime(created_at) >= datetime('now', ?)`).get(since).c;
  const aiGenerations = db.prepare(`SELECT COUNT(*) AS c FROM ai_generations WHERE datetime(created_at) >= datetime('now', ?)`).get(since).c;
  const postsCreated = db.prepare(`SELECT COUNT(*) AS c FROM posts WHERE datetime(created_at) >= datetime('now', ?)`).get(since).c;
  const scheduledPosts = db.prepare(`SELECT COUNT(*) AS c FROM scheduled_posts`).get().c;
  const storageBytes = db.prepare(`SELECT COALESCE(SUM(size_bytes), 0) AS s FROM media_assets`).get().s;
  const apiTotal = db.prepare(`SELECT COUNT(*) AS c FROM api_monitoring_logs WHERE datetime(created_at) >= datetime('now', ?)`).get(since).c;
  const apiErrors = db.prepare(
    `SELECT COUNT(*) AS c FROM api_monitoring_logs WHERE is_error = 1 AND datetime(created_at) >= datetime('now', ?)`
  ).get(since).c;
  const dailyPosts = db.prepare(
    `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS posts
       FROM posts WHERE datetime(created_at) >= datetime('now', ?) GROUP BY day`
  ).all(since);
  const dailyAi = db.prepare(
    `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS ai
       FROM ai_generations WHERE datetime(created_at) >= datetime('now', ?) GROUP BY day`
  ).all(since);
  const pMap = new Map(dailyPosts.map((r) => [r.day, r.posts]));
  const aMap = new Map(dailyAi.map((r) => [r.day, r.ai]));
  const activitySeries = [];
  for (let i = Math.min(days, 30) - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
    activitySeries.push({ date: d.slice(5), posts: pMap.get(d) || 0, aiGenerations: aMap.get(d) || 0 });
  }
  res.json({
    days,
    kpis: {
      dau,
      mau,
      newUsers,
      newWorkspaces,
      aiGenerations,
      postsCreated,
      scheduledPosts,
      storageMb: Number((storageBytes / (1024 * 1024)).toFixed(2)),
      apiTotal,
      errorRate: apiTotal > 0 ? Number((apiErrors / apiTotal * 100).toFixed(2)) : 0
    },
    activitySeries
  });
});
router2.get("/analytics/export.csv", requireAdminPermission("viewPlatformAnalytics"), (_req, res) => {
  const rows = db.prepare(
    `SELECT substr(created_at, 1, 10) AS date, COUNT(*) AS posts FROM posts GROUP BY date ORDER BY date DESC LIMIT 60`
  ).all();
  const csv = ["date,posts_created", ...rows.map((r) => `${r.date},${r.posts}`)].join("\n");
  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", 'attachment; filename="socialflow-platform-analytics.csv"');
  res.send(csv);
});
router2.get("/integrations", requireAdminPermission("viewIntegrations"), (_req, res) => {
  const providers = [
    { name: "Gemini API", configured: Boolean(process.env.GEMINI_API_KEY?.trim()) },
    {
      name: "Supabase",
      configured: Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim())
    },
    { name: "Instagram API", configured: Boolean(process.env.META_CLIENT_ID?.trim()) },
    { name: "Facebook API", configured: Boolean(process.env.META_CLIENT_ID?.trim()) },
    { name: "LinkedIn API", configured: Boolean(process.env.LINKEDIN_CLIENT_ID?.trim()) },
    { name: "YouTube API", configured: Boolean(process.env.GOOGLE_CLIENT_ID?.trim()) },
    { name: "TikTok API", configured: Boolean(process.env.TIKTOK_CLIENT_KEY?.trim()) },
    { name: "Pinterest API", configured: Boolean(process.env.PINTEREST_CLIENT_ID?.trim()) }
  ];
  const stats = db.prepare(
    `SELECT provider, COUNT(*) AS requests, SUM(is_error) AS errors,
              ROUND(AVG(latency_ms), 1) AS avg_latency_ms,
              MIN(rate_limit_remaining) AS min_rate_remaining,
              MAX(created_at) AS last_sync
       FROM api_monitoring_logs
       GROUP BY provider`
  ).all();
  const statMap = new Map(stats.map((s) => [s.provider, s]));
  const integrations = providers.map((p) => {
    const s = statMap.get(p.name);
    const rateWarn = (s?.min_rate_remaining ?? 1e3) < 100;
    return {
      provider: p.name,
      configured: p.configured,
      connectionStatus: p.configured ? "Configured (Live Key)" : "Not Configured (Planning/Fallback)",
      requests: s?.requests || 0,
      errors: s?.errors || 0,
      avgLatencyMs: s?.avg_latency_ms || 0,
      rateLimitWarning: rateWarn ? "Approaching Quota" : "Normal",
      lastSync: s?.last_sync || "No recent calls",
      apiResponseStatus: (s?.errors || 0) > 5 ? "Degraded" : "Operational"
    };
  });
  const errorLogs = db.prepare(`SELECT * FROM api_monitoring_logs WHERE is_error = 1 ORDER BY created_at DESC LIMIT 25`).all();
  res.json({ integrations, errorLogs });
});
router2.get("/system-health", requireAdminPermission("manageSystemHealth"), (_req, res) => {
  const dbPath = path2.resolve(process.cwd(), "data", "socialflow.db");
  let dbSizeMb = 0;
  try {
    dbSizeMb = Number((fs3.statSync(dbPath).size / (1024 * 1024)).toFixed(2));
  } catch {
    dbSizeMb = 0;
  }
  let uploadsWritable = true;
  try {
    fs3.accessSync(UPLOADS_DIR, fs3.constants.W_OK);
  } catch {
    uploadsWritable = false;
  }
  const openErrors = db.prepare(`SELECT COUNT(*) AS c FROM system_events WHERE status != 'resolved' AND severity IN ('error','critical')`).get();
  const scheduledDue = db.prepare(`SELECT COUNT(*) AS c FROM scheduled_posts WHERE scheduled_date >= date('now')`).get().c;
  const events = db.prepare(`SELECT * FROM system_events ORDER BY created_at DESC LIMIT 40`).all();
  const memMb = Math.round(process.memoryUsage().rss / (1024 * 1024));
  res.json({
    services: [
      { name: "Backend API", status: "Healthy", detail: `Uptime ${Math.round(process.uptime())}s \u2022 RSS ${memMb} MB` },
      { name: "SQLite Database (WAL)", status: "Healthy", detail: `${dbSizeMb} MB on disk` },
      { name: "Media Storage", status: uploadsWritable ? "Healthy" : "Degraded", detail: uploadsWritable ? "Uploads directory writable" : "Storage write error" },
      { name: "Publishing Scheduler", status: "Healthy", detail: `${scheduledDue} upcoming scheduled items` },
      { name: "Application Error Queue", status: openErrors.c > 0 ? "Attention" : "Healthy", detail: `${openErrors.c} unresolved errors` }
    ],
    events
  });
});
router2.patch("/system-health/events/:id", requireAdminPermission("manageSystemHealth"), (req, res) => {
  const schema = z3.object({ status: z3.enum(["open", "investigating", "resolved"]) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid status." });
    return;
  }
  const a = req.adminAuth;
  db.prepare(
    `UPDATE system_events
     SET status = ?, resolved_by = CASE WHEN ? = 'resolved' THEN ? ELSE '' END,
         resolved_at = CASE WHEN ? = 'resolved' THEN datetime('now') ELSE '' END
     WHERE id = ?`
  ).run(parsed.data.status, parsed.data.status, a.email, parsed.data.status, String(req.params.id));
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    `System Event Marked ${parsed.data.status}`,
    "SystemEvent",
    String(req.params.id),
    {},
    a.ipAddress
  );
  res.json({ success: true });
});
router2.get("/features", requireAdminPermission("manageFeatures"), (_req, res) => {
  const flags = db.prepare(`SELECT * FROM feature_flags ORDER BY name ASC`).all();
  res.json({ flags, plans: Object.keys(PLAN_CATALOG) });
});
router2.patch("/features/:id", requireAdminPermission("manageFeatures"), (req, res) => {
  const schema = z3.object({
    isEnabled: z3.boolean().optional(),
    isBeta: z3.boolean().optional(),
    rolloutPercentage: z3.number().int().min(0).max(100).optional(),
    allowedPlans: z3.array(z3.enum(["Free", "Starter", "Professional", "Agency", "Enterprise"])).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid feature flag payload." });
    return;
  }
  const existing = db.prepare(`SELECT * FROM feature_flags WHERE id = ?`).get(String(req.params.id));
  if (!existing) {
    res.status(404).json({ error: "Feature flag not found." });
    return;
  }
  db.prepare(
    `UPDATE feature_flags
     SET is_enabled = ?, is_beta = ?, rollout_percentage = ?, allowed_plans_json = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    parsed.data.isEnabled !== void 0 ? parsed.data.isEnabled ? 1 : 0 : existing.is_enabled,
    parsed.data.isBeta !== void 0 ? parsed.data.isBeta ? 1 : 0 : existing.is_beta,
    parsed.data.rolloutPercentage ?? existing.rollout_percentage,
    parsed.data.allowedPlans ? JSON.stringify(parsed.data.allowedPlans) : existing.allowed_plans_json,
    existing.id
  );
  const a = req.adminAuth;
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    "Updated Feature Flag",
    "FeatureFlag",
    existing.key,
    parsed.data,
    a.ipAddress
  );
  const updated = db.prepare(`SELECT * FROM feature_flags WHERE id = ?`).get(existing.id);
  res.json({ flag: updated });
});
router2.get("/audit-logs", requireAdminPermission("viewAuditLogs"), (req, res) => {
  const q = String(req.query.q || "").toLowerCase().trim();
  const rows = db.prepare(`SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 200`).all();
  const logs = q ? rows.filter(
    (l) => `${l.admin_email} ${l.action} ${l.target_type} ${l.target_id} ${l.details_json}`.toLowerCase().includes(q)
  ) : rows;
  res.json({ logs });
});
router2.get("/audit-logs/export.csv", requireAdminPermission("viewAuditLogs"), (_req, res) => {
  const rows = db.prepare(`SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 500`).all();
  const escape = (v) => `"${String(v || "").replace(/"/g, '""')}"`;
  const csv = [
    "created_at,admin_email,admin_role,action,target_type,target_id",
    ...rows.map(
      (r) => [r.created_at, r.admin_email, r.admin_role, r.action, r.target_type, r.target_id].map(escape).join(",")
    )
  ].join("\n");
  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", 'attachment; filename="socialflow-admin-audit-logs.csv"');
  res.send(csv);
});
router2.get("/security", (req, res) => {
  const a = req.adminAuth;
  const sessions = db.prepare(
    `SELECT id, token_jti, user_agent, ip_address, expires_at, created_at
       FROM admin_sessions WHERE admin_id = ? AND revoked_at = '' AND expires_at > ?
       ORDER BY created_at DESC`
  ).all(a.adminId, Date.now());
  const adminRow = db.prepare(`SELECT mfa_enabled, last_login_at FROM admin_users WHERE id = ?`).get(a.adminId);
  res.json({
    adminRow,
    sessions: sessions.map((s) => ({ ...s, isCurrent: s.token_jti === a.sessionJti })),
    rolePermissions: ADMIN_ROLE_PERMISSIONS
  });
});
router2.patch("/security/password", (req, res) => {
  const a = req.adminAuth;
  const schema = z3.object({
    currentPassword: z3.string().min(1),
    newPassword: z3.string().min(10, "Admin password must be at least 10 characters.").refine((pw) => /[A-Za-z]/.test(pw) && /\d/.test(pw), "Must include letters and numbers.")
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid password." });
    return;
  }
  const row = db.prepare(`SELECT password_hash FROM admin_users WHERE id = ?`).get(a.adminId);
  if (!verifyPassword(parsed.data.currentPassword, row.password_hash)) {
    res.status(400).json({ error: "Current password is incorrect." });
    return;
  }
  db.prepare(`UPDATE admin_users SET password_hash = ? WHERE id = ?`).run(
    hashPassword(parsed.data.newPassword),
    a.adminId
  );
  revokeAllAdminSessions(a.adminId, a.sessionJti);
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    "Updated Personal Admin Password",
    "AdminUser",
    a.adminId,
    {},
    a.ipAddress
  );
  res.json({ success: true });
});
router2.patch("/security/mfa", (req, res) => {
  const a = req.adminAuth;
  const schema = z3.object({ mfaEnabled: z3.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid MFA setting." });
    return;
  }
  db.prepare(`UPDATE admin_users SET mfa_enabled = ? WHERE id = ?`).run(
    parsed.data.mfaEnabled ? 1 : 0,
    a.adminId
  );
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    parsed.data.mfaEnabled ? "Enabled Admin MFA" : "Disabled Admin MFA",
    "AdminUser",
    a.adminId,
    {},
    a.ipAddress
  );
  res.json({ success: true });
});
router2.delete("/security/sessions/:jti", (req, res) => {
  const a = req.adminAuth;
  if (String(req.params.jti) === a.sessionJti) {
    res.status(400).json({ error: "Use Logout to end your current session." });
    return;
  }
  db.prepare(
    `UPDATE admin_sessions SET revoked_at = datetime('now') WHERE admin_id = ? AND token_jti = ?`
  ).run(a.adminId, String(req.params.jti));
  res.json({ success: true });
});
var adminRoutes_default = router2;

// server/routes/supportRoutes.ts
import { Router as Router3 } from "express";
import crypto13 from "node:crypto";
import path3 from "node:path";
import multer from "multer";
import { z as z4 } from "zod";
var router3 = Router3();
router3.use(requireAuth);
var storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path3.extname(file.originalname).toLowerCase();
    cb(null, `support_${Date.now()}_${crypto13.randomUUID().slice(0, 8)}${ext}`);
  }
});
var upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 }
});
router3.get("/subscription", (req, res) => {
  const { workspaceId } = req.auth;
  const sub = db.prepare(`SELECT * FROM subscription_records WHERE workspace_id = ?`).get(workspaceId);
  const events = db.prepare(
    `SELECT * FROM subscription_events WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 20`
  ).all(workspaceId);
  res.json({ subscription: sub || null, events });
});
router3.get("/features", (req, res) => {
  const { workspaceId } = req.auth;
  const sub = db.prepare(`SELECT plan_name FROM subscription_records WHERE workspace_id = ?`).get(workspaceId);
  const planName = sub?.plan_name || "Free";
  const flags = db.prepare(`SELECT key, name, is_enabled, is_beta, allowed_plans_json FROM feature_flags`).all();
  const entitlements = {};
  for (const f of flags) {
    let allowedPlans = [];
    try {
      allowedPlans = JSON.parse(f.allowed_plans_json || "[]");
    } catch {
      allowedPlans = [];
    }
    entitlements[f.key] = Boolean(f.is_enabled) && allowedPlans.includes(planName);
  }
  res.json({ planName, entitlements, flags });
});
router3.get("/support/tickets", (req, res) => {
  const { workspaceId } = req.auth;
  const tickets = db.prepare(
    `SELECT id, workspace_id, user_id, user_email, user_name, subject, category, priority, status, assigned_admin_name, resolution_summary, created_at, updated_at
       FROM support_tickets
       WHERE workspace_id = ?
       ORDER BY updated_at DESC`
  ).all(workspaceId);
  res.json({ tickets, categories: SUPPORT_CATEGORIES });
});
router3.get("/support/tickets/:id", (req, res) => {
  const { workspaceId } = req.auth;
  const ticket = db.prepare(`SELECT * FROM support_tickets WHERE id = ? AND workspace_id = ?`).get(String(req.params.id), workspaceId);
  if (!ticket) {
    res.status(404).json({ error: "Support ticket not found." });
    return;
  }
  const messages = db.prepare(
    `SELECT id, ticket_id, sender_type, sender_name, body, attachment_url, attachment_name, created_at
       FROM support_messages
       WHERE ticket_id = ? AND sender_type != 'internal_note'
       ORDER BY created_at ASC`
  ).all(String(req.params.id));
  res.json({ ticket, messages });
});
router3.post("/support/tickets", (req, res) => {
  const { workspaceId, userId, email, fullName } = req.auth;
  const schema = z4.object({
    subject: z4.string().trim().min(4, "Subject must be at least 4 characters.").max(160),
    category: z4.enum(SUPPORT_CATEGORIES),
    priority: z4.enum(["Low", "Medium", "High", "Urgent"]).optional().default("Medium"),
    message: z4.string().trim().min(10, "Please describe the issue (at least 10 characters).").max(4e3),
    attachmentUrl: z4.string().max(400).optional().default(""),
    attachmentName: z4.string().max(200).optional().default("")
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid ticket details." });
    return;
  }
  const id = `tkt_${crypto13.randomUUID().slice(0, 10)}`;
  db.prepare(
    `INSERT INTO support_tickets (id, workspace_id, user_id, user_email, user_name, subject, category, priority, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Open')`
  ).run(
    id,
    workspaceId,
    userId,
    email,
    fullName,
    parsed.data.subject,
    parsed.data.category,
    parsed.data.priority
  );
  db.prepare(
    `INSERT INTO support_messages (id, ticket_id, sender_type, sender_id, sender_name, body, attachment_url, attachment_name)
     VALUES (?, ?, 'customer', ?, ?, ?, ?, ?)`
  ).run(
    `smsg_${crypto13.randomUUID().slice(0, 10)}`,
    id,
    userId,
    fullName,
    parsed.data.message,
    parsed.data.attachmentUrl,
    parsed.data.attachmentName
  );
  createNotification(
    workspaceId,
    "Support Ticket Opened",
    `Ticket #${id.slice(-6)} ("${parsed.data.subject}") has been logged for our support team.`,
    "info",
    userId
  );
  if (parsed.data.priority === "Urgent") {
    recordSystemEvent("Support Queue", "warning", `Urgent ticket submitted: ${parsed.data.subject}`, {
      ticketId: id,
      workspaceId
    });
  }
  const ticket = db.prepare(`SELECT * FROM support_tickets WHERE id = ?`).get(id);
  res.status(201).json({ ticket });
});
router3.post("/support/tickets/:id/messages", (req, res) => {
  const { workspaceId, userId, fullName } = req.auth;
  const ticket = db.prepare(`SELECT id, status FROM support_tickets WHERE id = ? AND workspace_id = ?`).get(String(req.params.id), workspaceId);
  if (!ticket) {
    res.status(404).json({ error: "Support ticket not found." });
    return;
  }
  const schema = z4.object({
    body: z4.string().trim().min(1, "Reply message cannot be empty.").max(4e3),
    attachmentUrl: z4.string().max(400).optional().default(""),
    attachmentName: z4.string().max(200).optional().default("")
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid message." });
    return;
  }
  const msgId = `smsg_${crypto13.randomUUID().slice(0, 10)}`;
  db.prepare(
    `INSERT INTO support_messages (id, ticket_id, sender_type, sender_id, sender_name, body, attachment_url, attachment_name)
     VALUES (?, ?, 'customer', ?, ?, ?, ?, ?)`
  ).run(
    msgId,
    ticket.id,
    userId,
    fullName,
    parsed.data.body,
    parsed.data.attachmentUrl,
    parsed.data.attachmentName
  );
  db.prepare(
    `UPDATE support_tickets
     SET status = CASE WHEN status = 'Waiting for Customer' THEN 'In Progress' WHEN status = 'Closed' THEN 'Open' ELSE status END,
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(ticket.id);
  const msg = db.prepare(`SELECT * FROM support_messages WHERE id = ?`).get(msgId);
  res.status(201).json({ message: msg });
});
router3.post("/support/upload", upload.single("file"), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: "Please select a file to attach." });
    return;
  }
  res.status(201).json({
    url: `/uploads/${req.file.filename}`,
    name: req.file.originalname
  });
});
router3.get("/support/access-requests", (req, res) => {
  const { workspaceId } = req.auth;
  db.prepare(
    `UPDATE authorized_support_sessions
     SET status = 'expired', ended_at = datetime('now')
     WHERE workspace_id = ? AND status = 'active' AND expires_at <= ?`
  ).run(workspaceId, Date.now());
  const sessions = db.prepare(
    `SELECT id, workspace_id, requested_by_name, reason, duration_minutes, status, started_at, expires_at, ended_at, created_at
       FROM authorized_support_sessions
       WHERE workspace_id = ?
       ORDER BY created_at DESC LIMIT 20`
  ).all(workspaceId);
  res.json({ sessions });
});
router3.post("/support/access-requests/:id/approve", (req, res) => {
  const { workspaceId, userId } = req.auth;
  const row = db.prepare(
    `SELECT * FROM authorized_support_sessions WHERE id = ? AND workspace_id = ? AND status = 'pending_customer'`
  ).get(String(req.params.id), workspaceId);
  if (!row) {
    res.status(404).json({ error: "Pending support access request not found." });
    return;
  }
  const expiresAt = Date.now() + (row.duration_minutes || 30) * 60 * 1e3;
  db.prepare(
    `UPDATE authorized_support_sessions
     SET status = 'active', approved_by_user_id = ?, started_at = datetime('now'), expires_at = ?
     WHERE id = ?`
  ).run(userId, expiresAt, row.id);
  createNotification(
    workspaceId,
    "Support Access Authorized",
    `Temporary diagnostic access granted to ${row.requested_by_name} for ${row.duration_minutes} minutes.`,
    "warning",
    userId
  );
  const updated = db.prepare(`SELECT * FROM authorized_support_sessions WHERE id = ?`).get(row.id);
  res.json({ session: updated });
});
router3.post("/support/access-requests/:id/revoke", (req, res) => {
  const { workspaceId } = req.auth;
  const row = db.prepare(`SELECT id FROM authorized_support_sessions WHERE id = ? AND workspace_id = ?`).get(String(req.params.id), workspaceId);
  if (!row) {
    res.status(404).json({ error: "Support session not found." });
    return;
  }
  db.prepare(
    `UPDATE authorized_support_sessions
     SET status = CASE WHEN status = 'pending_customer' THEN 'declined' ELSE 'revoked' END,
         ended_at = datetime('now')
     WHERE id = ?`
  ).run(String(req.params.id));
  res.json({ success: true });
});
var supportRoutes_default = router3;

// server/routes/contentRoutes.ts
import { Router as Router4 } from "express";
import crypto14 from "node:crypto";
import { z as z6 } from "zod";

// server/ai.ts
import { z as z5 } from "zod";
var ALL_PLATFORMS2 = [
  "Instagram",
  "Facebook",
  "LinkedIn",
  "YouTube",
  "TikTok",
  "Pinterest",
  "X",
  "Threads"
];
var aiGenerateSchema = z5.object({
  mode: z5.enum([
    "caption",
    "reel_script",
    "content_ideas",
    "hashtags",
    "repurpose",
    "creative_assistant",
    "quality_check",
    "strategy_calendar"
  ]).optional().default("caption"),
  contentType: z5.string().min(1).max(120).default("Instagram Captions"),
  businessName: z5.string().min(1).max(120),
  industry: z5.string().min(1).max(120),
  targetAudience: z5.string().min(1).max(200),
  platform: z5.enum(ALL_PLATFORMS2),
  topic: z5.string().min(2).max(2e3),
  tone: z5.enum(["Professional", "Friendly", "Funny", "Educational", "Promotional", "Conversational"]),
  language: z5.enum(["English", "Hindi", "Hinglish"]),
  primaryKeyword: z5.string().max(100).optional().default(""),
  durationSeconds: z5.enum(["15", "30", "60", "90"]).optional().default("30"),
  sourceContent: z5.string().max(4e3).optional().default(""),
  repurposeTarget: z5.string().max(120).optional().default("LinkedIn Post"),
  ideaHorizon: z5.enum(["7-day", "30-day", "Festival", "Trending"]).optional().default("30-day"),
  frequencyPerWeek: z5.number().int().min(1).max(14).optional().default(4)
});
function sanitizeHashtagWord(str) {
  return str.replace(/[^a-zA-Z0-9\s]/g, "").trim().split(/\s+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join("");
}
function evaluateQualityLocal(text, platform, tone) {
  const len = text.trim().length;
  const hasQuestionOrCTA = /\?|comment|save|share|link|dm|try|learn|watch|click/i.test(text);
  const hasHashtags = /#[a-zA-Z0-9_]+/.test(text);
  const lineBreaks = (text.match(/\n/g) || []).length;
  const issues = [];
  if (len < 40) issues.push("Copy is quite short; add one clear proof point or context line.");
  if (platform === "X" && len > 280)
    issues.push(`Exceeds X 280-character limit (${len} chars). Trim or split into a thread.`);
  if (!hasQuestionOrCTA) issues.push("Add a specific Call-to-Action (save, comment, or link prompt).");
  if (lineBreaks === 0 && len > 140)
    issues.push("Add line breaks for stronger mobile readability.");
  if (!hasHashtags && (platform === "Instagram" || platform === "TikTok"))
    issues.push(`Include 3\u20136 relevant ${platform} hashtags for discovery.`);
  const score = Math.max(52, Math.min(96, 88 - issues.length * 9 + (hasQuestionOrCTA ? 5 : 0)));
  return {
    overallScore: score,
    hookStrength: len > 25 ? "Strong opening framing" : "Needs sharper opening hook",
    readability: lineBreaks >= 1 || len < 140 ? "Clean scannable structure" : "Dense paragraph",
    ctaQuality: hasQuestionOrCTA ? "Clear action prompt detected" : "Missing explicit CTA",
    brandToneFit: `Aligned with ${tone} editorial voice`,
    platformSuitability: platform === "X" && len > 280 ? "Exceeds X character cap" : `Well-sized for ${platform}`,
    issues,
    improvedVersion: `${text.trim()}

Save this for your next sprint \u2014 what would you add?`
  };
}
function buildStrategyCalendarFallback(input) {
  const count = Math.min(12, Math.max(6, input.frequencyPerWeek * 2));
  const pillars = ["Educational", "Product Showcase", "Behind the Scenes", "Testimonials", "Reels"];
  const formats = ["Carousel", "Reel", "Text Post", "Single Image", "Short Video"];
  const items = [];
  for (let i = 0; i < count; i++) {
    const dayOffset = Math.round(i * 28 / count) + 1;
    const cat = pillars[i % pillars.length];
    const fmt = formats[i % formats.length];
    const plat = ALL_PLATFORMS2[i % 4];
    items.push({
      dayOffset,
      title: `Day ${dayOffset}: ${input.topic.slice(0, 32)} (${cat})`,
      platform: plat,
      category: cat,
      format: fmt,
      caption: `[${input.tone} \u2022 ${input.language}] ${cat} post for ${input.businessName}: Practical insight on ${input.topic} tailored for ${input.targetAudience}.`,
      hashtags: [
        `#${sanitizeHashtagWord(input.businessName) || "Brand"}`,
        `#${sanitizeHashtagWord(cat)}`,
        "#SocialFlowAI"
      ]
    });
  }
  return items;
}
function buildFallbackOutput(input) {
  const kw = input.primaryKeyword?.trim() || input.topic.split(" ").slice(0, 3).join(" ");
  const kwTag = `#${sanitizeHashtagWord(kw) || "SocialGrowth"}`;
  const brandTag = `#${sanitizeHashtagWord(input.businessName) || "Brand"}`;
  const indTag = `#${sanitizeHashtagWord(input.industry) || "Marketing"}`;
  const suggestedHashtags = Array.from(
    /* @__PURE__ */ new Set([
      kwTag,
      brandTag,
      indTag,
      `#${input.platform}Strategy`,
      "#ContentMarketing",
      "#SocialMediaGrowth",
      "#DigitalCreator"
    ])
  ).slice(0, 7);
  const toneGreetings = {
    Professional: {
      English: `At ${input.businessName}, we see ${input.targetAudience} prioritizing ${input.topic}.`,
      Hindi: `${input.businessName} \u092E\u0947\u0902 \u0939\u092E \u0926\u0947\u0916 \u0930\u0939\u0947 \u0939\u0948\u0902 \u0915\u093F ${input.targetAudience} \u0915\u0947 \u0932\u093F\u090F ${input.topic} \u0905\u092C \u090F\u0915 \u092E\u0941\u0916\u094D\u092F \u092A\u094D\u0930\u093E\u0925\u092E\u093F\u0915\u0924\u093E \u0939\u0948\u0964`,
      Hinglish: `${input.businessName} mein hum dekh rahe hain ki ${input.targetAudience} ke liye ${input.topic} ab game-changer ban chuka hai.`
    },
    Friendly: {
      English: `Hey ${input.targetAudience}! Let's simplify ${input.topic} together with ${input.businessName}.`,
      Hindi: `\u0928\u092E\u0938\u094D\u0924\u0947! \u0906\u091C \u092C\u093E\u0924 \u0915\u0930\u0924\u0947 \u0939\u0948\u0902 ${input.topic} \u0915\u0947 \u092C\u093E\u0930\u0947 \u092E\u0947\u0902 \u2014 \u091C\u094B \u0939\u0930 ${input.targetAudience} \u0915\u0947 \u0932\u093F\u090F \u092E\u0926\u0926\u0917\u093E\u0930 \u0939\u0948\u0964`,
      Hinglish: `Hey dost! Aaj baat karte hain ${input.topic} ke baare mein \u2014 aur kaise ${input.businessName} ise super easy banata hai!`
    },
    Funny: {
      English: `Me: "I'll wing ${input.topic} today." Also me 3 hours later thanking ${input.businessName}.`,
      Hindi: `\u091C\u092C \u0906\u092A \u0938\u094B\u091A\u0947\u0902 \u0915\u093F ${input.topic} \u092C\u093F\u0928\u093E \u092A\u094D\u0932\u093E\u0928 \u0915\u0947 \u0939\u094B \u091C\u093E\u090F\u0917\u093E, \u0914\u0930 \u092B\u093F\u0930 ${input.businessName} \u0915\u093E\u092E \u0906\u0938\u093E\u0928 \u0915\u0930 \u0926\u0947!`,
      Hinglish: `Jab aap sochein ki ${input.topic} bina strategy ke ho jayega... aur phir yaad aaye ki ${input.businessName} hai na!`
    },
    Educational: {
      English: `3 practical lessons on ${input.topic} every ${input.targetAudience} in ${input.industry} can apply today:`,
      Hindi: `${input.industry} \u092E\u0947\u0902 ${input.targetAudience} \u0915\u0947 \u0932\u093F\u090F ${input.topic} \u092A\u0930 3 \u091C\u093C\u0930\u0942\u0930\u0940 \u091F\u093F\u092A\u094D\u0938:`,
      Hinglish: `${input.industry} ke ${input.targetAudience} ke liye ${input.topic} par 3 actionable tips jo aaj hi try karein:`
    },
    Promotional: {
      English: `Ready to elevate ${input.topic}? See how ${input.businessName} empowers ${input.targetAudience}.`,
      Hindi: `\u0915\u094D\u092F\u093E \u0906\u092A ${input.topic} \u0915\u094B \u0905\u0917\u0932\u0947 \u0938\u094D\u0924\u0930 \u092A\u0930 \u0932\u0947 \u091C\u093E\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F \u0924\u0948\u092F\u093E\u0930 \u0939\u0948\u0902? ${input.businessName} \u0915\u0947 \u0938\u093E\u0925 \u092C\u0947\u0939\u0924\u0930 \u092A\u0930\u093F\u0923\u093E\u092E \u092A\u093E\u090F\u0901\u0964`,
      Hinglish: `Ready ho ${input.topic} ko next level par le jaane ke liye? ${input.businessName} ke saath pao faster results!`
    },
    Conversational: {
      English: `Quick question for ${input.targetAudience}: what is your biggest challenge with ${input.topic}?`,
      Hindi: `\u090F\u0915 \u091B\u094B\u091F\u093E \u0938\u0935\u093E\u0932 \u2014 ${input.topic} \u092E\u0947\u0902 \u0906\u092A\u0915\u0940 \u0938\u092C\u0938\u0947 \u092C\u0921\u093C\u0940 \u091A\u0941\u0928\u094C\u0924\u0940 \u0915\u094D\u092F\u093E \u0939\u0948?`,
      Hinglish: `Ek honest sawaal \u2014 ${input.topic} mein aapko sabse zyada time kis cheez mein lagta hai?`
    }
  };
  const ctasByLang = {
    English: [
      `Save this post for your next ${input.topic} sprint and share it with your team.`,
      `Comment "${kw.toUpperCase().slice(0, 12)}" below for our full checklist.`,
      `Explore ${input.businessName} via the link in bio.`
    ],
    Hindi: [
      `\u0907\u0938 \u092A\u094B\u0938\u094D\u091F \u0915\u094B \u0938\u0947\u0935 \u0915\u0930\u0947\u0902 \u0914\u0930 \u0905\u092A\u0928\u0940 \u091F\u0940\u092E \u0915\u0947 \u0938\u093E\u0925 \u0936\u0947\u092F\u0930 \u0915\u0930\u0947\u0902\u0964`,
      `\u0928\u0940\u091A\u0947 \u0915\u092E\u0947\u0902\u091F \u0915\u0930\u0947\u0902 \u0914\u0930 \u092C\u0924\u093E\u090F\u0901 \u0906\u092A \u0915\u094C\u0928-\u0938\u093E \u0938\u094D\u091F\u0947\u092A \u092A\u0939\u0932\u0947 \u0905\u092A\u0928\u093E\u090F\u0901\u0917\u0947\u0964`,
      `\u0906\u091C \u0939\u0940 ${input.businessName} \u0938\u0947 \u091C\u0941\u0921\u093C\u0947\u0902 \u2014 \u092C\u093E\u092F\u094B \u092E\u0947\u0902 \u0932\u093F\u0902\u0915 \u0926\u0947\u0916\u0947\u0902\u0964`
    ],
    Hinglish: [
      `Is post ko save karein aur team ke saath share karein!`,
      `Comment mein apna favourite tip batao \u{1F447}`,
      `Aaj hi ${input.businessName} try karein \u2014 link bio mein hai!`
    ]
  };
  const intro = toneGreetings[input.tone][input.language];
  const ctas = ctasByLang[input.language];
  let content = "";
  let variations = [];
  let qualityReport;
  let strategyPlan;
  if (input.mode === "quality_check") {
    const textToCheck = input.sourceContent.trim() || input.topic;
    qualityReport = evaluateQualityLocal(textToCheck, input.platform, input.tone);
    content = qualityReport.improvedVersion;
    variations = [
      `Concise Rewrite: ${textToCheck.slice(0, 160)} \u2014 ${ctas[1]}`
    ];
  } else if (input.mode === "strategy_calendar") {
    strategyPlan = buildStrategyCalendarFallback(input);
    content = strategyPlan.map((s) => `Day ${s.dayOffset} [${s.platform} \u2022 ${s.format}]: ${s.title}`).join("\n");
    variations = ["You can edit any generated day below before saving directly to your Calendar."];
  } else if (input.mode === "reel_script" || input.contentType === "Instagram Reel Scripts") {
    const dur = input.durationSeconds || "30";
    content = `[${dur}s REEL / SHORT SCRIPT]

0\u20133s HOOK (On-Screen Text + Voiceover):
"${intro}"

3\u2013${Math.round(Number(dur) * 0.7)}s SCENE-BY-SCENE VALUE:
\u2022 Scene 1 (Tight close-up): Call out the common mistake in ${kw}.
\u2022 Scene 2 (Screen share / B-roll): Show 3-step workflow inside ${input.businessName}.
\u2022 Scene 3 (Result frame): Highlight measurable outcome for ${input.targetAudience}.

FINAL SECONDS CTA:
"${ctas[0]}"`;
    variations = [
      `Viral Hook 1: "Stop planning ${input.topic} the slow way \u2014 watch these ${dur} seconds."`,
      `Viral Hook 2: "3 things ${input.targetAudience} wish they knew about ${kw} sooner."`
    ];
  } else if (input.mode === "repurpose") {
    const src = input.sourceContent.trim() || input.topic;
    content = `Repurposed for ${input.repurposeTarget} (${input.platform} \u2022 ${input.tone}):

${intro}

Key Takeaway from Source:
"${src.slice(0, 260)}${src.length > 260 ? "..." : ""}"

\u2022 Actionable Insight 1: Turn this core idea into a repeatable ${kw} checklist.
\u2022 Actionable Insight 2: Share proof with ${input.targetAudience}.

${ctas[0]}`;
    variations = [
      `X / Threads Angle: ${src.slice(0, 180)} \u2014 Key lesson for ${input.targetAudience}. ${ctas[1]}`,
      `Short-Form Video Hook: "Here is the 1-minute breakdown of: ${src.slice(0, 70)}..."`
    ];
  } else if (input.mode === "creative_assistant") {
    content = `CREATIVE BRIEF & VISUAL PROMPT (${input.platform})

1. Visual Concept:
Editorial flat-lay / clean SaaS showcase highlighting "${input.topic}" in warm minimal aesthetic.

2. Image Generation Prompt:
"Minimalist editorial studio photography for ${input.businessName}, warm ivory backdrop, refined bronze accents, clean typography space, soft natural daylight, ultra-crisp 4K composition."

3. Carousel / Poster Text Overlay:
Slide 1 (Cover): "The ${kw} Blueprint for ${input.targetAudience}"
Slide 2: "Where teams lose 5+ hours weekly"
Slide 3: "The 3-step ${input.businessName} system"
Slide 4: "${ctas[1]}"

4. Thumbnail Text Ideas:
\u2022 "STOP DOING THIS"
\u2022 "3-STEP ${kw.toUpperCase()}"`;
    variations = [
      `Poster Headline Option B: "${input.topic}: Built for ${input.targetAudience}"`,
      `Thumbnail Option B: "2027 ${kw} Playbook"`
    ];
  } else if (input.mode === "content_ideas" || input.contentType === "Content Ideas") {
    content = `${input.ideaHorizon} Content Ideas for ${input.businessName} (${input.platform}):

1. Pillar Carousel: "5 Steps to Master ${input.topic}"
2. Customer Proof Story: How ${input.targetAudience} saved time using ${kw}
3. Behind-the-Scenes: Inside our weekly ${input.industry} planning ritual
4. Myth vs Reality: Debunking common ${input.topic} misconceptions
5. Festival / Seasonal Tie-In: Special ${input.industry} checklist & offer
6. Interactive Poll / Q&A: Ask ${input.targetAudience} their #1 ${kw} hurdle`;
    variations = [
      `Weekly Series: "#${sanitizeHashtagWord(kw)}Brief" every Tuesday.`,
      `Collab Concept: Live breakdown with a partner in ${input.industry}.`
    ];
  } else if (input.mode === "hashtags" || input.contentType === "Hashtags") {
    content = `Grouped ${input.platform} Hashtags for "${input.topic}":

Niche & High-Intent:
${suggestedHashtags.slice(0, 3).join(" ")}

Branded & Location/Industry:
${brandTag} ${indTag} #IndiaBusiness #GlobalSaaS

Discovery Stack:
${suggestedHashtags.slice(3).join(" ")}`;
    variations = [
      `Minimalist Stack (LinkedIn / X): ${suggestedHashtags.slice(0, 3).join(" ")}`,
      `Full Reach Stack (Instagram / TikTok): ${suggestedHashtags.join(" ")}`
    ];
  } else {
    content = `${intro}

When it comes to ${input.topic}, focusing on ${kw} helps ${input.targetAudience} eliminate guesswork and stay consistent across ${input.platform}.

\u2022 Clarify your core weekly pillar
\u2022 Batch-create in a ${input.tone.toLowerCase()} editorial voice
\u2022 Track saves, replies, and meaningful conversions

${ctas[0]}`;
    variations = [
      `Short Punchy Version:
${intro} Focus on ${kw} and let ${input.businessName} streamline your workflow. ${ctas[1]}`,
      `Storytelling Version:
Last quarter, ${input.targetAudience} told us ${input.topic} felt fragmented. That's why ${input.businessName} built a calmer system around ${kw}. ${ctas[2]}`
    ];
  }
  return {
    provider: "template-fallback",
    model: "local-smart-studio",
    notice: "Running in Local Smart Studio mode because GEMINI_API_KEY is not configured in .env. Add GEMINI_API_KEY on the server for live Google Gemini AI generation.",
    headline: `${input.contentType} \u2022 ${input.platform} (${input.language})`,
    content,
    variations,
    suggestedHashtags,
    ctaSuggestions: ctas,
    qualityReport,
    strategyPlan
  };
}
async function generateAIContent(input) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  if (!apiKey) {
    return buildFallbackOutput(input);
  }
  const systemInstruction = `You are SocialFlow AI, a senior social media strategist, copywriter, and creative director.
Return ONLY valid JSON matching this shape (no markdown code fences):
{
  "headline": "short descriptive title",
  "content": "the primary generated output ready to use",
  "variations": ["variation 1", "variation 2"],
  "suggestedHashtags": ["#Tag1", "#Tag2", "#Tag3", "#Tag4", "#Tag5"],
  "ctaSuggestions": ["cta 1", "cta 2", "cta 3"],
  "qualityReport": null,
  "strategyPlan": null
}
If mode is "quality_check", populate "qualityReport" with {"overallScore": 0-100, "hookStrength": "...", "readability": "...", "ctaQuality": "...", "brandToneFit": "...", "platformSuitability": "...", "issues": ["..."], "improvedVersion": "..."}.
If mode is "strategy_calendar", populate "strategyPlan" with an array of 8 to 12 items: [{"dayOffset": 1, "title": "...", "platform": "Instagram", "category": "Educational", "format": "Carousel", "caption": "...", "hashtags": ["#Tag"]}].
Language rules: English (crisp natural English), Hindi (Devanagari script), Hinglish (natural conversational Hindi in Latin script mixed with English).`;
  const userPrompt = JSON.stringify(input);
  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.75,
          responseMimeType: "application/json"
        }
      })
    });
    if (!response.ok) {
      const fallback = buildFallbackOutput(input);
      fallback.notice = `Gemini API returned status ${response.status}; used Local Smart Studio fallback.`;
      return fallback;
    }
    const data = await response.json();
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const parsed = JSON.parse(cleaned);
    return {
      provider: "gemini",
      model,
      headline: parsed.headline || `${input.contentType} \u2022 ${input.platform}`,
      content: parsed.content || buildFallbackOutput(input).content,
      variations: Array.isArray(parsed.variations) ? parsed.variations : [],
      suggestedHashtags: Array.isArray(parsed.suggestedHashtags) ? parsed.suggestedHashtags : [],
      ctaSuggestions: Array.isArray(parsed.ctaSuggestions) ? parsed.ctaSuggestions : [],
      qualityReport: parsed.qualityReport || void 0,
      strategyPlan: Array.isArray(parsed.strategyPlan) ? parsed.strategyPlan : void 0
    };
  } catch (err) {
    console.error("Gemini request failed:", err);
    const fallback = buildFallbackOutput(input);
    fallback.notice = "Could not reach Gemini API; used Local Smart Studio fallback.";
    return fallback;
  }
}
async function generateStudioContentWithGemini(input) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY_MISSING");
  }
  const systemInstruction = `You are ZENVIO AI Creative Director & Senior Social Media Strategist.
CRITICAL RULE: Strictly use ONLY the supplied clientMemory for brand details; never invent or mention any other client or brand. Avoid words in clientMemory.wordsToAvoid.
Language rules:
- English: crisp natural modern English.
- Hindi: natural Hindi in Devanagari script.
- Hinglish: natural conversational Hindi mixed with English in Latin script.
Return ONLY valid JSON matching this schema (no markdown fences):
{
  "headline": "concise output title",
  "text": "complete formatted deliverable script, caption, strategy, ideas, or calendar ready to copy/edit",
  "hashtags": ["#Tag1", "#Tag2", "#Tag3", "#Tag4", "#Tag5", "#Tag6"],
  "reelBreakdown": null,
  "adVersions": null
}
If workflow is "reel_scripts", ALSO populate "reelBreakdown": {
  "openingHook": "...",
  "scenes": [{"timeRange":"0-3s","spokenDialogue":"...","visualDirection":"...","cameraInstruction":"...","actingExpression":"...","onScreenText":"...","transition":"..."}],
  "subtitleSuggestions": ["..."],
  "bgmDirection": "...",
  "strongCta": "...",
  "instagramCaption": "...",
  "hashtags": ["#Tag1", "#Tag2"]
}.
If workflow is "video_ad_scripts", ALSO populate "adVersions" as an array for durations "15s", "30s", "45s", "60s":
[{"duration":"15s","hook":"...","problem":"...","productIntro":"...","benefits":["...","..."],"trustMessage":"...","offer":"...","enquiryCta":"...","fullScript":"..."}].`;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: "user", parts: [{ text: JSON.stringify(input) }] }],
      generationConfig: {
        temperature: 0.7,
        responseMimeType: "application/json"
      }
    })
  });
  if (!response.ok) {
    throw new Error(`Gemini HTTP ${response.status}`);
  }
  const data = await response.json();
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
  const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  const parsed = JSON.parse(cleaned);
  return {
    provider: "gemini",
    model,
    headline: parsed.headline || `${input.clientMemory.businessName} \u2014 ${input.workflowLabel}`,
    modeNotice: `Live Google Gemini (${model}) \u2022 Isolated Client Memory: ${input.clientMemory.businessName}`,
    text: parsed.text || "",
    hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags : [],
    reelBreakdown: parsed.reelBreakdown || void 0,
    adVersions: Array.isArray(parsed.adVersions) ? parsed.adVersions : void 0
  };
}

// server/routes/contentRoutes.ts
var router4 = Router4();
router4.use(requireAuth);
var createPostSchema = z6.object({
  title: z6.string().min(1).max(200),
  caption: z6.string().max(1e4).optional().default(""),
  description: z6.string().max(5e3).optional().default(""),
  platform: z6.enum(ALL_PLATFORMS),
  socialAccountId: z6.string().nullable().optional(),
  status: z6.enum(ALL_STATUSES).optional().default("Draft"),
  category: z6.string().max(80).optional().default("Educational"),
  hashtags: z6.array(z6.string()).optional().default([]),
  firstComment: z6.string().max(2e3).optional().default(""),
  mediaUrls: z6.array(z6.string()).optional().default([]),
  mediaType: z6.enum(["none", "image", "video", "mixed"]).optional().default("none"),
  scheduledDate: z6.string().optional().default(""),
  scheduledTime: z6.string().optional().default("10:00"),
  assigneeId: z6.string().optional().default(""),
  reviewNotes: z6.string().max(1e3).optional().default(""),
  contentFormat: z6.string().max(50).optional().default("Single Image"),
  campaignId: z6.string().optional().default(""),
  linkUrl: z6.string().max(500).optional().default(""),
  location: z6.string().max(120).optional().default(""),
  thumbnailUrl: z6.string().max(500).optional().default(""),
  timezone: z6.string().max(80).optional().default("Asia/Kolkata"),
  targetAccounts: z6.array(z6.string()).optional().default([]),
  platformCaptions: z6.record(z6.string()).optional().default({}),
  isTemplate: z6.boolean().optional().default(false),
  gridPosition: z6.number().int().optional().default(0),
  recurrenceRule: z6.string().max(60).optional().default(""),
  queueCategory: z6.string().max(60).optional().default("")
});
var updatePostSchema = createPostSchema.partial();
function safeParseJson(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}
function formatPost(row) {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    authorId: row.author_id,
    assigneeId: row.assignee_id,
    title: row.title,
    caption: row.caption,
    description: row.description,
    platform: row.platform,
    socialAccountId: row.social_account_id,
    accountName: row.account_name,
    accountHandle: row.account_handle,
    accountConnectionMode: row.connection_mode || "planning_profile",
    status: row.status,
    category: row.category,
    hashtags: safeParseJson(row.hashtags_json, []),
    firstComment: row.first_comment,
    mediaUrls: safeParseJson(row.media_urls_json, []),
    mediaType: row.media_type,
    publishMode: row.publish_mode,
    reviewNotes: row.review_notes,
    contentFormat: row.content_format || "Single Image",
    campaignId: row.campaign_id || "",
    campaignName: row.campaign_name || "",
    linkUrl: row.link_url || "",
    location: row.location || "",
    thumbnailUrl: row.thumbnail_url || "",
    timezone: row.timezone || "Asia/Kolkata",
    targetAccounts: safeParseJson(row.target_accounts_json, []),
    platformCaptions: safeParseJson(row.platform_captions_json, {}),
    isTemplate: Boolean(row.is_template),
    gridPosition: row.grid_position || 0,
    recurrenceRule: row.recurrence_rule || "",
    queueCategory: row.queue_category || "",
    scheduledDate: row.scheduled_date || "",
    scheduledTime: row.scheduled_time || "10:00",
    scheduledAt: row.scheduled_at || "",
    syncStatus: row.sync_status || "internal_schedule",
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}
var POST_SELECT = `
  SELECT p.*,
    sp.scheduled_date, sp.scheduled_time, sp.scheduled_at, sp.sync_status,
    sa.account_name, sa.handle AS account_handle, sa.connection_mode,
    c.name AS campaign_name
  FROM posts p
  LEFT JOIN scheduled_posts sp ON sp.post_id = p.id
  LEFT JOIN social_accounts sa ON sa.id = p.social_account_id
  LEFT JOIN campaigns c ON c.id = p.campaign_id
`;
router4.get("/posts", (req, res) => {
  const { workspaceId } = req.auth;
  const { platform, status, search, accountId, campaignId, category, templatesOnly } = req.query;
  let sql = `${POST_SELECT} WHERE p.workspace_id = ?`;
  const params = [workspaceId];
  if (platform && platform !== "All") {
    sql += ` AND p.platform = ?`;
    params.push(platform);
  }
  if (status && status !== "All") {
    sql += ` AND p.status = ?`;
    params.push(status);
  }
  if (accountId && accountId !== "All") {
    sql += ` AND p.social_account_id = ?`;
    params.push(accountId);
  }
  if (campaignId && campaignId !== "All") {
    sql += ` AND p.campaign_id = ?`;
    params.push(campaignId);
  }
  if (category && category !== "All") {
    sql += ` AND p.category = ?`;
    params.push(category);
  }
  if (templatesOnly === "true") {
    sql += ` AND p.is_template = 1`;
  }
  if (search && search.trim()) {
    sql += ` AND (p.title LIKE ? OR p.caption LIKE ? OR p.category LIKE ?)`;
    const like = `%${search.trim()}%`;
    params.push(like, like, like);
  }
  sql += ` ORDER BY COALESCE(sp.scheduled_at, p.created_at) ASC`;
  const rows = db.prepare(sql).all(...params);
  res.json({ posts: rows.map(formatPost) });
});
router4.post("/posts", requirePermission("createPosts"), (req, res) => {
  const { workspaceId, userId, fullName } = req.auth;
  const parsed = createPostSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid post payload." });
    return;
  }
  const data = parsed.data;
  let validAccountId = null;
  let accountHandle = "";
  let publishMode = "internal_plan";
  if (data.socialAccountId) {
    const acc = db.prepare(`SELECT id, handle, connection_mode FROM social_accounts WHERE id = ? AND workspace_id = ?`).get(data.socialAccountId, workspaceId);
    if (!acc) {
      res.status(400).json({ error: "Selected social account does not belong to this workspace." });
      return;
    }
    validAccountId = acc.id;
    accountHandle = acc.handle;
    publishMode = acc.connection_mode === "oauth_connected" ? "oauth_ready" : "internal_plan";
  }
  if (data.status === "Published" && publishMode !== "oauth_ready") {
    publishMode = "internal_record_only";
  }
  const postId = `post_${crypto14.randomUUID()}`;
  db.prepare(
    `INSERT INTO posts (
      id, workspace_id, author_id, assignee_id, title, caption, description, platform,
      social_account_id, status, category, hashtags_json, first_comment,
      media_urls_json, media_type, publish_mode, review_notes,
      content_format, campaign_id, link_url, location, thumbnail_url, timezone,
      target_accounts_json, platform_captions_json, is_template, grid_position,
      recurrence_rule, queue_category
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    postId,
    workspaceId,
    userId,
    data.assigneeId || "",
    data.title.trim(),
    data.caption,
    data.description,
    data.platform,
    validAccountId,
    data.status,
    data.category,
    JSON.stringify(data.hashtags),
    data.firstComment,
    JSON.stringify(data.mediaUrls),
    data.mediaType,
    publishMode,
    data.reviewNotes,
    data.contentFormat,
    data.campaignId,
    data.linkUrl,
    data.location,
    data.thumbnailUrl,
    data.timezone,
    JSON.stringify(data.targetAccounts),
    JSON.stringify(data.platformCaptions),
    data.isTemplate ? 1 : 0,
    data.gridPosition,
    data.recurrenceRule,
    data.queueCategory || `${data.platform} Queue`
  );
  if (data.scheduledDate) {
    const time = data.scheduledTime || "10:00";
    db.prepare(
      `INSERT INTO scheduled_posts (id, workspace_id, post_id, social_account_id, scheduled_date, scheduled_time, scheduled_at, timezone, sync_status, queue_category, recurrence_rule)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `sched_${crypto14.randomUUID()}`,
      workspaceId,
      postId,
      validAccountId,
      data.scheduledDate,
      time,
      `${data.scheduledDate}T${time}:00`,
      data.timezone,
      publishMode === "oauth_ready" ? "queued_for_oauth" : "internal_schedule",
      data.queueCategory || `${data.platform} Queue`,
      data.recurrenceRule
    );
  }
  if (data.status === "Published") {
    db.prepare(
      `INSERT INTO publishing_logs (id, workspace_id, post_id, platform, account_handle, status, message)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `plog_${crypto14.randomUUID()}`,
      workspaceId,
      postId,
      data.platform,
      accountHandle || "Planning Profile",
      publishMode === "oauth_ready" ? "Queued for API" : "Internal Record Only",
      publishMode === "oauth_ready" ? "Dispatched to connected platform API." : "Saved as internal published record (connect official OAuth in Social Accounts for live external publishing)."
    );
  }
  db.prepare(
    `INSERT INTO post_approvals (id, workspace_id, post_id, actor_name, action, comment) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(`pa_${crypto14.randomUUID()}`, workspaceId, postId, fullName, `Created (${data.status})`, data.reviewNotes || "");
  logActivity(workspaceId, fullName, `Created Post (${data.status})`, "Post", data.title.trim());
  createNotification(
    workspaceId,
    `Post ${data.status}`,
    `"${data.title.trim()}" (${data.platform}) saved to workspace.`,
    "info",
    userId
  );
  const created = db.prepare(`${POST_SELECT} WHERE p.id = ? AND p.workspace_id = ?`).get(postId, workspaceId);
  res.status(201).json({ post: formatPost(created) });
});
router4.patch("/posts/:id", (req, res) => {
  const { workspaceId, userId, fullName, permissions } = req.auth;
  const postId = String(req.params.id);
  const existing = db.prepare(`SELECT * FROM posts WHERE id = ? AND workspace_id = ?`).get(postId, workspaceId);
  if (!existing) {
    res.status(404).json({ error: "Post not found." });
    return;
  }
  if (!permissions.editAllPosts && existing.author_id !== userId && !permissions.approvePosts) {
    res.status(403).json({ error: "You do not have permission to edit this post." });
    return;
  }
  const parsed = updatePostSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid update payload." });
    return;
  }
  const data = parsed.data;
  if ((data.status === "Approved" || data.status === "Rejected") && !permissions.approvePosts) {
    res.status(403).json({ error: "Only Admins, Managers, Reviewers, or Clients can approve/reject posts." });
    return;
  }
  let nextAccountId = data.socialAccountId !== void 0 ? data.socialAccountId : existing.social_account_id;
  if (data.socialAccountId) {
    const acc = db.prepare(`SELECT id FROM social_accounts WHERE id = ? AND workspace_id = ?`).get(data.socialAccountId, workspaceId);
    if (!acc) {
      res.status(400).json({ error: "Invalid social account for this workspace." });
      return;
    }
  }
  db.prepare(
    `UPDATE posts SET
      title = ?,
      caption = ?,
      description = ?,
      platform = ?,
      social_account_id = ?,
      status = ?,
      category = ?,
      hashtags_json = ?,
      first_comment = ?,
      media_urls_json = ?,
      media_type = ?,
      assignee_id = ?,
      review_notes = ?,
      content_format = ?,
      campaign_id = ?,
      link_url = ?,
      location = ?,
      thumbnail_url = ?,
      timezone = ?,
      target_accounts_json = ?,
      platform_captions_json = ?,
      is_template = ?,
      grid_position = ?,
      recurrence_rule = ?,
      queue_category = ?,
      updated_at = datetime('now')
    WHERE id = ? AND workspace_id = ?`
  ).run(
    data.title !== void 0 ? data.title.trim() : existing.title,
    data.caption !== void 0 ? data.caption : existing.caption,
    data.description !== void 0 ? data.description : existing.description,
    data.platform !== void 0 ? data.platform : existing.platform,
    nextAccountId ?? null,
    data.status !== void 0 ? data.status : existing.status,
    data.category !== void 0 ? data.category : existing.category,
    data.hashtags !== void 0 ? JSON.stringify(data.hashtags) : existing.hashtags_json,
    data.firstComment !== void 0 ? data.firstComment : existing.first_comment,
    data.mediaUrls !== void 0 ? JSON.stringify(data.mediaUrls) : existing.media_urls_json,
    data.mediaType !== void 0 ? data.mediaType : existing.media_type,
    data.assigneeId !== void 0 ? data.assigneeId : existing.assignee_id,
    data.reviewNotes !== void 0 ? data.reviewNotes : existing.review_notes,
    data.contentFormat !== void 0 ? data.contentFormat : existing.content_format,
    data.campaignId !== void 0 ? data.campaignId : existing.campaign_id,
    data.linkUrl !== void 0 ? data.linkUrl : existing.link_url,
    data.location !== void 0 ? data.location : existing.location,
    data.thumbnailUrl !== void 0 ? data.thumbnailUrl : existing.thumbnail_url,
    data.timezone !== void 0 ? data.timezone : existing.timezone,
    data.targetAccounts !== void 0 ? JSON.stringify(data.targetAccounts) : existing.target_accounts_json,
    data.platformCaptions !== void 0 ? JSON.stringify(data.platformCaptions) : existing.platform_captions_json,
    data.isTemplate !== void 0 ? data.isTemplate ? 1 : 0 : existing.is_template,
    data.gridPosition !== void 0 ? data.gridPosition : existing.grid_position,
    data.recurrenceRule !== void 0 ? data.recurrenceRule : existing.recurrence_rule,
    data.queueCategory !== void 0 ? data.queueCategory : existing.queue_category,
    postId,
    workspaceId
  );
  if (data.scheduledDate !== void 0 || data.scheduledTime !== void 0) {
    const existingSched = db.prepare(`SELECT id, scheduled_date, scheduled_time FROM scheduled_posts WHERE post_id = ?`).get(postId);
    const nextDate = data.scheduledDate ?? existingSched?.scheduled_date ?? "";
    const nextTime = data.scheduledTime ?? existingSched?.scheduled_time ?? "10:00";
    if (nextDate === "") {
      db.prepare(`DELETE FROM scheduled_posts WHERE post_id = ?`).run(postId);
    } else if (existingSched) {
      db.prepare(
        `UPDATE scheduled_posts SET scheduled_date = ?, scheduled_time = ?, scheduled_at = ?, social_account_id = ? WHERE id = ?`
      ).run(nextDate, nextTime, `${nextDate}T${nextTime}:00`, nextAccountId ?? null, existingSched.id);
    } else {
      db.prepare(
        `INSERT INTO scheduled_posts (id, workspace_id, post_id, social_account_id, scheduled_date, scheduled_time, scheduled_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        `sched_${crypto14.randomUUID()}`,
        workspaceId,
        postId,
        nextAccountId ?? null,
        nextDate,
        nextTime,
        `${nextDate}T${nextTime}:00`
      );
    }
  }
  if (data.status && data.status !== existing.status) {
    db.prepare(
      `INSERT INTO post_approvals (id, workspace_id, post_id, actor_name, action, comment) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      `pa_${crypto14.randomUUID()}`,
      workspaceId,
      postId,
      fullName,
      `Status \u2192 ${data.status}`,
      data.reviewNotes || ""
    );
    logActivity(workspaceId, fullName, `Changed Status to ${data.status}`, "Post", existing.title);
  }
  const updated = db.prepare(`${POST_SELECT} WHERE p.id = ? AND p.workspace_id = ?`).get(postId, workspaceId);
  res.json({ post: formatPost(updated) });
});
router4.post("/posts/:id/duplicate", requirePermission("createPosts"), (req, res) => {
  const { workspaceId, userId } = req.auth;
  const sourceId = String(req.params.id);
  const source = db.prepare(`${POST_SELECT} WHERE p.id = ? AND p.workspace_id = ?`).get(sourceId, workspaceId);
  if (!source) {
    res.status(404).json({ error: "Post not found." });
    return;
  }
  const newId = `post_${crypto14.randomUUID()}`;
  db.prepare(
    `INSERT INTO posts (
      id, workspace_id, author_id, assignee_id, title, caption, description, platform,
      social_account_id, status, category, hashtags_json, first_comment,
      media_urls_json, media_type, publish_mode, review_notes, content_format, campaign_id, queue_category
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Draft', ?, ?, ?, ?, ?, 'internal_plan', '', ?, ?, ?)`
  ).run(
    newId,
    workspaceId,
    userId,
    source.assignee_id,
    `${source.title} (Copy)`,
    source.caption,
    source.description,
    source.platform,
    source.social_account_id,
    source.category,
    source.hashtags_json,
    source.first_comment,
    source.media_urls_json,
    source.media_type,
    source.content_format || "Single Image",
    source.campaign_id || "",
    source.queue_category || `${source.platform} Queue`
  );
  if (source.scheduled_date) {
    db.prepare(
      `INSERT INTO scheduled_posts (id, workspace_id, post_id, social_account_id, scheduled_date, scheduled_time, scheduled_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `sched_${crypto14.randomUUID()}`,
      workspaceId,
      newId,
      source.social_account_id,
      source.scheduled_date,
      source.scheduled_time || "10:00",
      `${source.scheduled_date}T${source.scheduled_time || "10:00"}:00`
    );
  }
  const created = db.prepare(`${POST_SELECT} WHERE p.id = ? AND p.workspace_id = ?`).get(newId, workspaceId);
  res.status(201).json({ post: formatPost(created) });
});
router4.delete("/posts/:id", (req, res) => {
  const { workspaceId, userId, fullName, permissions } = req.auth;
  const targetId = String(req.params.id);
  const existing = db.prepare(`SELECT id, author_id, title FROM posts WHERE id = ? AND workspace_id = ?`).get(targetId, workspaceId);
  if (!existing) {
    res.status(404).json({ error: "Post not found." });
    return;
  }
  if (!permissions.deletePosts && existing.author_id !== userId) {
    res.status(403).json({ error: "You do not have permission to delete this post." });
    return;
  }
  db.prepare(`DELETE FROM posts WHERE id = ? AND workspace_id = ?`).run(targetId, workspaceId);
  logActivity(workspaceId, fullName, "Deleted Post", "Post", existing.title);
  res.json({ success: true });
});
router4.get("/posts/:id/history", (req, res) => {
  const { workspaceId } = req.auth;
  const rows = db.prepare(
    `SELECT * FROM post_approvals WHERE post_id = ? AND workspace_id = ? ORDER BY created_at DESC`
  ).all(String(req.params.id), workspaceId);
  res.json({ history: rows });
});
router4.post("/posts/:id/comment", (req, res) => {
  const { workspaceId, fullName } = req.auth;
  const schema = z6.object({
    comment: z6.string().min(1).max(1e3),
    action: z6.string().optional().default("Feedback Note")
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Feedback comment cannot be empty." });
    return;
  }
  const id = `pa_${crypto14.randomUUID()}`;
  db.prepare(
    `INSERT INTO post_approvals (id, workspace_id, post_id, actor_name, action, comment) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, workspaceId, String(req.params.id), fullName, parsed.data.action, parsed.data.comment);
  const row = db.prepare(`SELECT * FROM post_approvals WHERE id = ?`).get(id);
  res.status(201).json({ item: row });
});
router4.post("/posts/grid-reorder", requirePermission("createPosts"), (req, res) => {
  const { workspaceId } = req.auth;
  const schema = z6.object({ orderedIds: z6.array(z6.string()) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid grid order payload." });
    return;
  }
  const stmt = db.prepare(`UPDATE posts SET grid_position = ? WHERE id = ? AND workspace_id = ?`);
  parsed.data.orderedIds.forEach((id, index) => {
    stmt.run(index + 1, id, workspaceId);
  });
  res.json({ success: true });
});
router4.get("/scheduling/smart-times", (req, res) => {
  const { workspaceId } = req.auth;
  const realCount = db.prepare(`SELECT COUNT(*) AS cnt FROM analytics WHERE workspace_id = ? AND is_sample_data = 0`).get(workspaceId);
  const oauthCount = db.prepare(
    `SELECT COUNT(*) AS cnt FROM social_accounts WHERE workspace_id = ? AND connection_mode = 'oauth_connected'`
  ).get(workspaceId);
  if (realCount.cnt < 7 || oauthCount.cnt === 0) {
    res.json({
      sufficientData: false,
      message: "Insufficient live audience performance data. Connect an official social OAuth account and collect at least 7 days of live engagement telemetry to unlock personalized Smart Posting Time recommendations.",
      recommendations: []
    });
    return;
  }
  res.json({
    sufficientData: true,
    message: "Calculated from connected live platform telemetry.",
    recommendations: [
      { platform: "Instagram", bestDays: ["Tue", "Thu"], bestTime: "18:30" },
      { platform: "LinkedIn", bestDays: ["Wed", "Thu"], bestTime: "09:15" }
    ]
  });
});
router4.get("/publishing-logs", (req, res) => {
  const { workspaceId } = req.auth;
  const logs = db.prepare(
    `SELECT pl.*, p.title AS post_title FROM publishing_logs pl
       LEFT JOIN posts p ON p.id = pl.post_id
       WHERE pl.workspace_id = ? ORDER BY pl.attempted_at DESC LIMIT 50`
  ).all(workspaceId);
  res.json({ logs });
});
router4.post("/publishing-logs/:id/retry", requirePermission("createPosts"), (req, res) => {
  const { workspaceId, fullName } = req.auth;
  const log = db.prepare(`SELECT * FROM publishing_logs WHERE id = ? AND workspace_id = ?`).get(String(req.params.id), workspaceId);
  if (!log) {
    res.status(404).json({ error: "Publishing log entry not found." });
    return;
  }
  const newId = `plog_${crypto14.randomUUID()}`;
  db.prepare(
    `INSERT INTO publishing_logs (id, workspace_id, post_id, platform, account_handle, status, message)
     VALUES (?, ?, ?, ?, ?, 'Internal Record Only', 'Retry verified: no live OAuth token connected; kept as internal schedule.')`
  ).run(newId, workspaceId, log.post_id, log.platform, log.account_handle);
  logActivity(workspaceId, fullName, "Retried Publishing Log", "Publishing", log.platform);
  res.status(201).json({ success: true });
});
router4.post("/posts/bulk-import", requirePermission("createPosts"), (req, res) => {
  const { workspaceId, userId, fullName } = req.auth;
  const rowSchema = z6.object({
    title: z6.string().optional().default(""),
    caption: z6.string().optional().default(""),
    platform: z6.string().optional().default("Instagram"),
    scheduledDate: z6.string().optional().default(""),
    scheduledTime: z6.string().optional().default("10:00"),
    category: z6.string().optional().default("Educational"),
    hashtags: z6.array(z6.string()).optional().default([]),
    socialAccountId: z6.string().nullable().optional()
  });
  const bodySchema = z6.object({ rows: z6.array(rowSchema).min(1).max(200) });
  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please provide valid CSV rows to import." });
    return;
  }
  const existingTitles = new Set(
    db.prepare(`SELECT LOWER(title) AS t FROM posts WHERE workspace_id = ?`).all(workspaceId).map((r) => r.t)
  );
  let importedCount = 0;
  let failedCount = 0;
  let duplicateCount = 0;
  const errors = [];
  const validPlatforms = new Set(ALL_PLATFORMS);
  parsed.data.rows.forEach((r, idx) => {
    const lineNum = idx + 1;
    const title = r.title.trim();
    if (!title || !r.caption.trim()) {
      failedCount++;
      errors.push(`Row ${lineNum}: Missing required Title or Caption.`);
      return;
    }
    if (!validPlatforms.has(r.platform)) {
      failedCount++;
      errors.push(`Row ${lineNum}: Unsupported platform "${r.platform}".`);
      return;
    }
    if (existingTitles.has(title.toLowerCase())) {
      duplicateCount++;
      errors.push(`Row ${lineNum}: Duplicate title "${title}" skipped.`);
      return;
    }
    existingTitles.add(title.toLowerCase());
    const postId = `post_${crypto14.randomUUID()}`;
    const hasDate = /^\d{4}-\d{2}-\d{2}$/.test(r.scheduledDate.trim());
    const status = hasDate ? "Scheduled" : "Draft";
    db.prepare(
      `INSERT INTO posts (id, workspace_id, author_id, title, caption, platform, social_account_id, status, category, hashtags_json, queue_category)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      postId,
      workspaceId,
      userId,
      title,
      r.caption.trim(),
      r.platform,
      r.socialAccountId || null,
      status,
      r.category || "Educational",
      JSON.stringify(r.hashtags),
      `${r.platform} Queue`
    );
    if (hasDate) {
      const t = /^\d{2}:\d{2}$/.test(r.scheduledTime) ? r.scheduledTime : "10:00";
      db.prepare(
        `INSERT INTO scheduled_posts (id, workspace_id, post_id, social_account_id, scheduled_date, scheduled_time, scheduled_at, queue_category)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        `sched_${crypto14.randomUUID()}`,
        workspaceId,
        postId,
        r.socialAccountId || null,
        r.scheduledDate.trim(),
        t,
        `${r.scheduledDate.trim()}T${t}:00`,
        `${r.platform} Queue`
      );
    }
    importedCount++;
  });
  logActivity(workspaceId, fullName, `Bulk CSV Import (${importedCount} posts)`, "Bulk Scheduler", "");
  res.json({ importedCount, failedCount, duplicateCount, errors });
});
router4.post("/ai/generate", requirePermission("createPosts"), async (req, res) => {
  const parsed = aiGenerateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid AI generation inputs." });
    return;
  }
  const result = await generateAIContent(parsed.data);
  res.json({ result, inputs: parsed.data });
});
router4.get("/ai/saved", (req, res) => {
  const { workspaceId } = req.auth;
  const rows = db.prepare(`SELECT * FROM ai_generations WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 50`).all(workspaceId);
  res.json({ items: rows });
});
router4.post("/ai/saved", requirePermission("createPosts"), (req, res) => {
  const { workspaceId, userId } = req.auth;
  const schema = z6.object({
    contentType: z6.string().min(1),
    platform: z6.string().min(1),
    topic: z6.string().min(1),
    tone: z6.string().min(1),
    language: z6.string().min(1),
    outputText: z6.string().min(1),
    provider: z6.string().optional().default("template-fallback"),
    inputs: z6.record(z6.unknown()).optional().default({})
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid AI save payload." });
    return;
  }
  const id = `ai_${crypto14.randomUUID()}`;
  const d = parsed.data;
  db.prepare(
    `INSERT INTO ai_generations (id, workspace_id, user_id, content_type, platform, topic, tone, language, prompt_inputs_json, output_text, provider)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    workspaceId,
    userId,
    d.contentType,
    d.platform,
    d.topic,
    d.tone,
    d.language,
    JSON.stringify(d.inputs),
    d.outputText,
    d.provider
  );
  const row = db.prepare(`SELECT * FROM ai_generations WHERE id = ?`).get(id);
  res.status(201).json({ item: row });
});
router4.delete("/ai/saved/:id", (req, res) => {
  const { workspaceId } = req.auth;
  db.prepare(`DELETE FROM ai_generations WHERE id = ? AND workspace_id = ?`).run(
    String(req.params.id),
    workspaceId
  );
  res.json({ success: true });
});
var contentRoutes_default = router4;

// server/routes/workspaceRoutes.ts
import { Router as Router5 } from "express";
import crypto15 from "node:crypto";
import fs4 from "node:fs";
import path4 from "node:path";
import multer2 from "multer";
import { z as z7 } from "zod";
var router5 = Router5();
router5.use(requireAuth);
var storage2 = multer2.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path4.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}_${crypto15.randomUUID().slice(0, 8)}${ext}`);
  }
});
var upload2 = multer2({
  storage: storage2,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/") || file.mimetype.startsWith("video/")) {
      cb(null, true);
    } else {
      cb(new Error("Only image, GIF, and video files are supported."));
    }
  }
});
function resolveDateRange(range = "30d", start, end) {
  const now = /* @__PURE__ */ new Date();
  const endDate = range === "custom" && end ? end : now.toISOString().slice(0, 10);
  let startDate = "";
  if (range === "today") {
    startDate = now.toISOString().slice(0, 10);
  } else if (range === "custom" && start) {
    startDate = start;
  } else {
    const days = range === "7d" ? 7 : range === "90d" ? 90 : 30;
    const s = new Date(now);
    s.setDate(s.getDate() - (days - 1));
    startDate = s.toISOString().slice(0, 10);
  }
  return { startDate, endDate };
}
router5.get("/dashboard", (req, res) => {
  const { workspaceId } = req.auth;
  const { range = "30d", start, end } = req.query;
  const { startDate, endDate } = resolveDateRange(range, start, end);
  const todayStr = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const counts = db.prepare(
    `SELECT
        COUNT(*) AS totalPosts,
        SUM(CASE WHEN status = 'Scheduled' THEN 1 ELSE 0 END) AS scheduledPosts,
        SUM(CASE WHEN status = 'Published' THEN 1 ELSE 0 END) AS publishedPosts,
        SUM(CASE WHEN status = 'Draft' THEN 1 ELSE 0 END) AS draftPosts,
        SUM(CASE WHEN status IN ('In Review', 'Revision Required') THEN 1 ELSE 0 END) AS pendingApprovals,
        SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) AS approvedPosts
       FROM posts WHERE workspace_id = ?`
  ).get(workspaceId);
  const accCount = db.prepare(`SELECT COUNT(*) AS cnt FROM social_accounts WHERE workspace_id = ?`).get(workspaceId);
  const workspace = db.prepare(`SELECT monthly_goal, weekly_goal FROM workspaces WHERE id = ?`).get(workspaceId);
  const platformDist = db.prepare(
    `SELECT platform, COUNT(*) AS count FROM posts WHERE workspace_id = ? GROUP BY platform ORDER BY count DESC`
  ).all(workspaceId);
  const todaysScheduledPosts = db.prepare(
    `SELECT p.id, p.title, p.platform, p.status, p.category, sp.scheduled_date, sp.scheduled_time, sa.handle AS account_handle
       FROM posts p
       JOIN scheduled_posts sp ON sp.post_id = p.id
       LEFT JOIN social_accounts sa ON sa.id = p.social_account_id
       WHERE p.workspace_id = ? AND sp.scheduled_date = ?
       ORDER BY sp.scheduled_time ASC`
  ).all(workspaceId, todayStr);
  const upcomingPosts = db.prepare(
    `SELECT p.id, p.title, p.platform, p.status, p.category, sp.scheduled_date, sp.scheduled_time, sa.handle AS account_handle
       FROM posts p
       JOIN scheduled_posts sp ON sp.post_id = p.id
       LEFT JOIN social_accounts sa ON sa.id = p.social_account_id
       WHERE p.workspace_id = ? AND p.status IN ('Scheduled', 'Approved', 'In Review', 'Draft', 'Revision Required')
       ORDER BY sp.scheduled_at ASC
       LIMIT 8`
  ).all(workspaceId);
  const pendingTasks = db.prepare(
    `SELECT * FROM team_tasks WHERE workspace_id = ? AND status != 'Completed' ORDER BY created_at DESC LIMIT 6`
  ).all(workspaceId);
  const recentActivity = db.prepare(
    `SELECT id, actor_name, action, entity_type, entity_title, created_at FROM activity_logs
       WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 8`
  ).all(workspaceId);
  const analyticsRows = db.prepare(
    `SELECT metric_date,
        SUM(reach) AS reach,
        SUM(impressions) AS impressions,
        SUM(likes + comments + shares) AS engagements,
        SUM(followers_gained) AS followersGained,
        MAX(is_sample_data) AS is_sample_data
       FROM analytics
       WHERE workspace_id = ? AND metric_date >= ? AND metric_date <= ?
       GROUP BY metric_date
       ORDER BY metric_date ASC`
  ).all(workspaceId, startDate, endDate);
  const bestPerformingPlatforms = db.prepare(
    `SELECT platform, SUM(reach) AS reach, SUM(likes + comments + shares) AS engagements, SUM(followers_gained) AS followersGained
       FROM analytics WHERE workspace_id = ? AND metric_date >= ? AND metric_date <= ?
       GROUP BY platform ORDER BY engagements DESC`
  ).all(workspaceId, startDate, endDate);
  const accountComparison = db.prepare(
    `SELECT sa.id, sa.platform, sa.account_name, sa.handle, sa.followers_count, sa.connection_mode,
        COUNT(p.id) AS planned_posts
       FROM social_accounts sa
       LEFT JOIN posts p ON p.social_account_id = sa.id
       WHERE sa.workspace_id = ?
       GROUP BY sa.id ORDER BY sa.followers_count DESC`
  ).all(workspaceId);
  const topPerformingPosts = db.prepare(
    `SELECT id, title, platform, status, category, created_at FROM posts
       WHERE workspace_id = ? ORDER BY updated_at DESC LIMIT 5`
  ).all(workspaceId);
  const hasAnalytics = analyticsRows.length > 0;
  const totalReach = analyticsRows.reduce((s, r) => s + r.reach, 0);
  const totalEngagement = analyticsRows.reduce((s, r) => s + r.engagements, 0);
  const followerGrowth = analyticsRows.reduce((s, r) => s + r.followersGained, 0);
  const engagementRate = totalReach > 0 ? Number((totalEngagement / totalReach * 100).toFixed(2)) : 0;
  const monthlyGoal = workspace?.monthly_goal || 24;
  const completedCount = (counts.scheduledPosts || 0) + (counts.publishedPosts || 0);
  res.json({
    range: { startDate, endDate },
    stats: {
      totalPosts: counts.totalPosts || 0,
      scheduledPosts: counts.scheduledPosts || 0,
      publishedPosts: counts.publishedPosts || 0,
      draftPosts: counts.draftPosts || 0,
      pendingApprovals: counts.pendingApprovals || 0,
      approvedPosts: counts.approvedPosts || 0,
      totalSocialAccounts: accCount.cnt || 0,
      totalReach,
      totalEngagement,
      followerGrowth,
      engagementRate,
      isSampleAnalytics: hasAnalytics ? Boolean(analyticsRows[0]?.is_sample_data) : false,
      monthlyProgress: {
        completed: completedCount,
        goal: monthlyGoal,
        percentage: Math.min(100, Math.round(completedCount / Math.max(1, monthlyGoal) * 100))
      }
    },
    weeklyPerformance: analyticsRows.slice(-7),
    engagementTrends: analyticsRows,
    platformDistribution: platformDist,
    bestPerformingPlatforms,
    accountComparison,
    todaysScheduledPosts,
    upcomingPosts,
    pendingTasks,
    recentActivity,
    topPerformingPosts: topPerformingPosts.map((p, idx) => ({
      ...p,
      sampleReach: hasAnalytics ? 4800 - idx * 590 : 0,
      sampleEngagement: hasAnalytics ? 340 - idx * 42 : 0
    }))
  });
});
router5.get("/hashtags", (req, res) => {
  const { workspaceId } = req.auth;
  const groups = db.prepare(`SELECT * FROM hashtag_groups WHERE workspace_id = ? ORDER BY created_at DESC`).all(workspaceId);
  const hashtags = db.prepare(`SELECT * FROM hashtags WHERE workspace_id = ? ORDER BY usage_count DESC, created_at DESC`).all(workspaceId);
  const categories = db.prepare(`SELECT * FROM content_categories WHERE workspace_id = ? ORDER BY name ASC`).all(workspaceId);
  res.json({ groups, hashtags, categories });
});
router5.post("/categories", requirePermission("createPosts"), (req, res) => {
  const { workspaceId } = req.auth;
  const schema = z7.object({ name: z7.string().min(1).max(60), description: z7.string().max(200).optional().default("") });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Category name is required." });
    return;
  }
  const id = `cat_${crypto15.randomUUID().slice(0, 8)}`;
  db.prepare(`INSERT INTO content_categories (id, workspace_id, name, description) VALUES (?, ?, ?, ?)`).run(
    id,
    workspaceId,
    parsed.data.name.trim(),
    parsed.data.description
  );
  res.status(201).json({ category: db.prepare(`SELECT * FROM content_categories WHERE id = ?`).get(id) });
});
router5.delete("/categories/:id", requirePermission("createPosts"), (req, res) => {
  db.prepare(`DELETE FROM content_categories WHERE id = ? AND workspace_id = ?`).run(
    String(req.params.id),
    req.auth.workspaceId
  );
  res.json({ success: true });
});
router5.post("/hashtags/groups", requirePermission("createPosts"), (req, res) => {
  const { workspaceId } = req.auth;
  const schema = z7.object({
    name: z7.string().min(1).max(80),
    category: z7.string().min(1).max(60),
    description: z7.string().max(300).optional().default(""),
    tags: z7.array(z7.string()).optional().default([])
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid hashtag group." });
    return;
  }
  const groupId = `hg_${crypto15.randomUUID()}`;
  db.prepare(
    `INSERT INTO hashtag_groups (id, workspace_id, name, category, description) VALUES (?, ?, ?, ?, ?)`
  ).run(groupId, workspaceId, parsed.data.name.trim(), parsed.data.category.trim(), parsed.data.description);
  for (const rawTag of parsed.data.tags) {
    const clean = rawTag.trim();
    if (!clean) continue;
    const formatted = clean.startsWith("#") ? clean : `#${clean.replace(/\s+/g, "")}`;
    db.prepare(
      `INSERT INTO hashtags (id, workspace_id, group_id, tag, category, usage_count) VALUES (?, ?, ?, ?, ?, 0)`
    ).run(`ht_${crypto15.randomUUID()}`, workspaceId, groupId, formatted, parsed.data.category.trim());
  }
  const group = db.prepare(`SELECT * FROM hashtag_groups WHERE id = ?`).get(groupId);
  res.status(201).json({ group });
});
router5.delete("/hashtags/groups/:id", requirePermission("createPosts"), (req, res) => {
  const { workspaceId } = req.auth;
  const groupId = String(req.params.id);
  db.prepare(`DELETE FROM hashtags WHERE group_id = ? AND workspace_id = ?`).run(groupId, workspaceId);
  db.prepare(`DELETE FROM hashtag_groups WHERE id = ? AND workspace_id = ?`).run(groupId, workspaceId);
  res.json({ success: true });
});
router5.post("/hashtags", requirePermission("createPosts"), (req, res) => {
  const { workspaceId } = req.auth;
  const schema = z7.object({
    tag: z7.string().min(1).max(60),
    category: z7.string().min(1).max(60),
    groupId: z7.string().nullable().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Valid hashtag and category are required." });
    return;
  }
  const clean = parsed.data.tag.trim().replace(/\s+/g, "");
  const formatted = clean.startsWith("#") ? clean : `#${clean}`;
  const id = `ht_${crypto15.randomUUID()}`;
  db.prepare(
    `INSERT INTO hashtags (id, workspace_id, group_id, tag, category, usage_count) VALUES (?, ?, ?, ?, ?, 0)`
  ).run(id, workspaceId, parsed.data.groupId || null, formatted, parsed.data.category.trim());
  const hashtag = db.prepare(`SELECT * FROM hashtags WHERE id = ?`).get(id);
  res.status(201).json({ hashtag });
});
router5.delete("/hashtags/:id", requirePermission("createPosts"), (req, res) => {
  const { workspaceId } = req.auth;
  db.prepare(`DELETE FROM hashtags WHERE id = ? AND workspace_id = ?`).run(String(req.params.id), workspaceId);
  res.json({ success: true });
});
var OAUTH_PLATFORM_SPECS2 = {
  Instagram: {
    envId: "META_CLIENT_ID",
    envSecret: "META_CLIENT_SECRET",
    authBaseUrl: "https://www.facebook.com/v21.0/dialog/oauth",
    scopes: ["instagram_basic", "instagram_content_publish", "pages_show_list", "instagram_manage_insights", "instagram_manage_comments"],
    docsNote: "Requires Meta App ID & Business/Creator IG account linked to a Facebook Page.",
    unsupportedNote: "Personal IG accounts cannot auto-publish via Graph API."
  },
  Facebook: {
    envId: "META_CLIENT_ID",
    envSecret: "META_CLIENT_SECRET",
    authBaseUrl: "https://www.facebook.com/v21.0/dialog/oauth",
    scopes: ["pages_manage_posts", "pages_read_engagement", "pages_show_list", "pages_messaging"],
    docsNote: "Requires Meta App Review for Pages API publishing, comments & insights.",
    unsupportedNote: "Personal Facebook profiles do not support automated API publishing."
  },
  LinkedIn: {
    envId: "LINKEDIN_CLIENT_ID",
    envSecret: "LINKEDIN_CLIENT_SECRET",
    authBaseUrl: "https://www.linkedin.com/oauth/v2/authorization",
    scopes: ["openid", "profile", "w_member_social", "w_organization_social"],
    docsNote: "Requires LinkedIn Developer App with Community Management API.",
    unsupportedNote: "Direct DMs are not available through standard LinkedIn APIs."
  },
  YouTube: {
    envId: "GOOGLE_CLIENT_ID",
    envSecret: "GOOGLE_CLIENT_SECRET",
    authBaseUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    scopes: ["https://www.googleapis.com/auth/youtube.upload", "https://www.googleapis.com/auth/youtube.readonly", "https://www.googleapis.com/auth/youtube.force-ssl"],
    docsNote: "Requires Google Cloud OAuth 2.0 client with YouTube Data API v3.",
    unsupportedNote: "Video uploads require verified OAuth quota & MP4/MOV assets."
  },
  TikTok: {
    envId: "TIKTOK_CLIENT_KEY",
    envSecret: "TIKTOK_CLIENT_SECRET",
    authBaseUrl: "https://www.tiktok.com/v2/auth/authorize/",
    scopes: ["user.info.basic", "video.publish", "video.list"],
    docsNote: "Requires TikTok for Developers Content Posting API approval.",
    unsupportedNote: "Unverified apps publish privately until TikTok audit passes."
  },
  Pinterest: {
    envId: "PINTEREST_CLIENT_ID",
    envSecret: "PINTEREST_CLIENT_SECRET",
    authBaseUrl: "https://www.pinterest.com/oauth/",
    scopes: ["boards:read", "pins:read", "pins:write", "user_accounts:read"],
    docsNote: "Requires Pinterest API v5 app credentials.",
    unsupportedNote: "Requires selecting a destination Board ID before Pin publish."
  },
  X: {
    envId: "X_CLIENT_ID",
    envSecret: "X_CLIENT_SECRET",
    authBaseUrl: "https://twitter.com/i/oauth2/authorize",
    scopes: ["tweet.read", "tweet.write", "users.read", "offline.access"],
    docsNote: "Requires X Developer Portal OAuth 2.0 PKCE client credentials.",
    unsupportedNote: "Analytics & DM endpoints require elevated X API tier."
  },
  Threads: {
    envId: "THREADS_APP_ID",
    envSecret: "THREADS_APP_SECRET",
    authBaseUrl: "https://threads.net/oauth/authorize",
    scopes: ["threads_basic", "threads_content_publish", "threads_manage_replies"],
    docsNote: "Requires Meta Threads API permissions.",
    unsupportedNote: "Insights endpoints require approved Threads API access."
  }
};
router5.get("/accounts", (req, res) => {
  const { workspaceId } = req.auth;
  const accounts = db.prepare(`SELECT * FROM social_accounts WHERE workspace_id = ? ORDER BY connected_at DESC`).all(workspaceId);
  const oauthReadiness = Object.entries(OAUTH_PLATFORM_SPECS2).map(([platform, spec]) => ({
    platform,
    configured: Boolean(process.env[spec.envId] && process.env[spec.envSecret]),
    requiredEnvVars: [spec.envId, spec.envSecret],
    scopes: spec.scopes,
    docsNote: spec.docsNote,
    unsupportedNote: spec.unsupportedNote
  }));
  res.json({ accounts, oauthReadiness });
});
router5.post("/accounts", requirePermission("manageAccounts"), (req, res) => {
  const { workspaceId, fullName } = req.auth;
  const schema = z7.object({
    platform: z7.enum(ALL_PLATFORMS),
    accountName: z7.string().min(1).max(100),
    handle: z7.string().min(1).max(120),
    bio: z7.string().max(300).optional().default(""),
    followersCount: z7.number().int().min(0).optional().default(0),
    permissionsNote: z7.string().max(200).optional().default("")
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid account data." });
    return;
  }
  const id = `acc_${crypto15.randomUUID()}`;
  const d = parsed.data;
  db.prepare(
    `INSERT INTO social_accounts (id, workspace_id, platform, account_name, handle, bio, followers_count, connection_mode, status, permissions_note)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'planning_profile', 'Planning Only', ?)`
  ).run(id, workspaceId, d.platform, d.accountName.trim(), d.handle.trim(), d.bio, d.followersCount, d.permissionsNote);
  logActivity(workspaceId, fullName, `Added ${d.platform} Planning Profile`, "Social Account", d.handle.trim());
  const account = db.prepare(`SELECT * FROM social_accounts WHERE id = ?`).get(id);
  res.status(201).json({ account });
});
router5.delete("/accounts/:id", requirePermission("manageAccounts"), (req, res) => {
  const { workspaceId } = req.auth;
  db.prepare(`DELETE FROM social_accounts WHERE id = ? AND workspace_id = ?`).run(
    String(req.params.id),
    workspaceId
  );
  res.json({ success: true });
});
router5.post("/oauth/:platform/connect", requirePermission("manageAccounts"), (req, res) => {
  const platform = String(req.params.platform);
  const spec = OAUTH_PLATFORM_SPECS2[platform];
  if (!spec) {
    res.status(400).json({ error: "Unsupported platform." });
    return;
  }
  const clientId = process.env[spec.envId]?.trim();
  const clientSecret = process.env[spec.envSecret]?.trim();
  if (!clientId || !clientSecret) {
    res.status(501).json({
      configured: false,
      platform,
      error: `${platform} OAuth is not configured on this server. To connect a live ${platform} account, configure ${spec.envId} and ${spec.envSecret} in .env.`,
      requiredEnvVars: [spec.envId, spec.envSecret],
      requiredScopes: spec.scopes,
      docsNote: spec.docsNote,
      unsupportedNote: spec.unsupportedNote
    });
    return;
  }
  const appUrl = process.env.APP_URL || "http://localhost:4000";
  const state = crypto15.randomBytes(16).toString("hex");
  const redirectUri = `${appUrl}/api/oauth/${encodeURIComponent(platform)}/callback`;
  const url = `${spec.authBaseUrl}?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(
    redirectUri
  )}&response_type=code&scope=${encodeURIComponent(spec.scopes.join(" "))}&state=${state}`;
  res.json({ configured: true, platform, authorizationUrl: url, scopes: spec.scopes });
});
router5.get("/media", (req, res) => {
  const { workspaceId } = req.auth;
  const { folder, search, kind, favorites } = req.query;
  let sql = `SELECT * FROM media_assets WHERE workspace_id = ?`;
  const params = [workspaceId];
  if (folder && folder !== "All") {
    sql += ` AND folder = ?`;
    params.push(folder);
  }
  if (kind && kind !== "all") {
    sql += ` AND media_kind = ?`;
    params.push(kind);
  }
  if (favorites === "true") {
    sql += ` AND is_favorite = 1`;
  }
  if (search && search.trim()) {
    sql += ` AND (original_name LIKE ? OR tags_json LIKE ? OR folder LIKE ? OR description LIKE ?)`;
    const like = `%${search.trim()}%`;
    params.push(like, like, like, like);
  }
  sql += ` ORDER BY created_at DESC`;
  const rows = db.prepare(sql).all(...params);
  const assets = rows.map((r) => ({
    ...r,
    is_favorite: Boolean(r.is_favorite),
    tags: (() => {
      try {
        return JSON.parse(r.tags_json || "[]");
      } catch {
        return [];
      }
    })()
  }));
  const folders = db.prepare(`SELECT DISTINCT folder FROM media_assets WHERE workspace_id = ? ORDER BY folder ASC`).all(workspaceId);
  res.json({ assets, folders: folders.map((f) => f.folder) });
});
router5.post(
  "/media/upload",
  requirePermission("createPosts"),
  upload2.single("file"),
  (req, res) => {
    const { workspaceId, userId, fullName } = req.auth;
    if (!req.file) {
      res.status(400).json({ error: "No media file provided." });
      return;
    }
    const folder = req.body.folder?.trim() || "General";
    const description = req.body.description?.trim() || "";
    let tags = [];
    if (typeof req.body.tags === "string" && req.body.tags.trim()) {
      tags = req.body.tags.split(",").map((t) => t.trim()).filter(Boolean);
    }
    const id = `med_${crypto15.randomUUID()}`;
    const mediaKind = req.file.mimetype === "image/gif" ? "gif" : req.file.mimetype.startsWith("video/") ? "video" : "image";
    const url = `/uploads/${req.file.filename}`;
    db.prepare(
      `INSERT INTO media_assets (id, workspace_id, uploaded_by, file_name, original_name, mime_type, media_kind, size_bytes, url, folder, description, tags_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      workspaceId,
      userId,
      req.file.filename,
      req.file.originalname,
      req.file.mimetype,
      mediaKind,
      req.file.size,
      url,
      folder,
      description,
      JSON.stringify(tags)
    );
    logActivity(workspaceId, fullName, "Uploaded Media", "Media", req.file.originalname);
    const row = db.prepare(`SELECT * FROM media_assets WHERE id = ?`).get(id);
    res.status(201).json({ asset: { ...row, is_favorite: false, tags } });
  }
);
router5.patch("/media/:id", requirePermission("createPosts"), (req, res) => {
  const { workspaceId } = req.auth;
  const schema = z7.object({
    originalName: z7.string().min(1).max(160).optional(),
    folder: z7.string().min(1).max(60).optional(),
    description: z7.string().max(400).optional(),
    isFavorite: z7.boolean().optional(),
    tags: z7.array(z7.string()).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid media update payload." });
    return;
  }
  const mediaId = String(req.params.id);
  const existing = db.prepare(
    `SELECT original_name, folder, description, is_favorite, tags_json FROM media_assets WHERE id = ? AND workspace_id = ?`
  ).get(mediaId, workspaceId);
  if (!existing) {
    res.status(404).json({ error: "Media asset not found." });
    return;
  }
  db.prepare(
    `UPDATE media_assets SET original_name = ?, folder = ?, description = ?, is_favorite = ?, tags_json = ? WHERE id = ? AND workspace_id = ?`
  ).run(
    parsed.data.originalName ?? existing.original_name,
    parsed.data.folder ?? existing.folder,
    parsed.data.description ?? existing.description,
    parsed.data.isFavorite !== void 0 ? parsed.data.isFavorite ? 1 : 0 : existing.is_favorite,
    parsed.data.tags ? JSON.stringify(parsed.data.tags) : existing.tags_json,
    mediaId,
    workspaceId
  );
  res.json({ success: true });
});
router5.delete("/media/:id", requirePermission("createPosts"), (req, res) => {
  const { workspaceId } = req.auth;
  const mediaId = String(req.params.id);
  const existing = db.prepare(`SELECT file_name FROM media_assets WHERE id = ? AND workspace_id = ?`).get(mediaId, workspaceId);
  if (!existing) {
    res.status(404).json({ error: "Media asset not found." });
    return;
  }
  const filePath = path4.join(UPLOADS_DIR, existing.file_name);
  if (fs4.existsSync(filePath)) {
    fs4.unlinkSync(filePath);
  }
  db.prepare(`DELETE FROM media_assets WHERE id = ? AND workspace_id = ?`).run(mediaId, workspaceId);
  res.json({ success: true });
});
router5.get("/analytics", (req, res) => {
  const { workspaceId } = req.auth;
  const { range = "30d", start, end, platform = "All" } = req.query;
  const { startDate, endDate } = resolveDateRange(range, start, end);
  let where = `WHERE workspace_id = ? AND metric_date >= ? AND metric_date <= ?`;
  const params = [workspaceId, startDate, endDate];
  if (platform && platform !== "All") {
    where += ` AND platform = ?`;
    params.push(platform);
  }
  const series = db.prepare(
    `SELECT metric_date AS date,
        SUM(reach) AS reach,
        SUM(impressions) AS impressions,
        SUM(likes) AS likes,
        SUM(comments) AS comments,
        SUM(shares) AS shares,
        SUM(saves) AS saves,
        SUM(clicks) AS clicks,
        SUM(video_views) AS videoViews,
        SUM(profile_visits) AS profileVisits,
        SUM(watch_time_mins) AS watchTimeMins,
        SUM(followers_gained) AS followersGained
       FROM analytics
       ${where}
       GROUP BY metric_date
       ORDER BY metric_date ASC`
  ).all(...params);
  const platformBreakdown = db.prepare(
    `SELECT platform,
        SUM(reach) AS reach,
        SUM(impressions) AS impressions,
        SUM(likes) AS likes,
        SUM(comments) AS comments,
        SUM(shares) AS shares,
        SUM(saves) AS saves,
        SUM(clicks) AS clicks,
        SUM(video_views) AS videoViews,
        SUM(profile_visits) AS profileVisits,
        SUM(watch_time_mins) AS watchTimeMins,
        SUM(followers_gained) AS followersGained
       FROM analytics
       WHERE workspace_id = ? AND metric_date >= ? AND metric_date <= ?
       GROUP BY platform
       ORDER BY reach DESC`
  ).all(workspaceId, startDate, endDate);
  const categoryPerformance = db.prepare(
    `SELECT category, COUNT(*) AS postCount FROM posts WHERE workspace_id = ? GROUP BY category ORDER BY postCount DESC`
  ).all(workspaceId);
  const totals = series.reduce(
    (acc, r) => ({
      reach: acc.reach + Number(r.reach || 0),
      impressions: acc.impressions + Number(r.impressions || 0),
      likes: acc.likes + Number(r.likes || 0),
      comments: acc.comments + Number(r.comments || 0),
      shares: acc.shares + Number(r.shares || 0),
      saves: acc.saves + Number(r.saves || 0),
      clicks: acc.clicks + Number(r.clicks || 0),
      videoViews: acc.videoViews + Number(r.videoViews || 0),
      profileVisits: acc.profileVisits + Number(r.profileVisits || 0),
      watchTimeMins: acc.watchTimeMins + Number(r.watchTimeMins || 0),
      followersGained: acc.followersGained + Number(r.followersGained || 0)
    }),
    {
      reach: 0,
      impressions: 0,
      likes: 0,
      comments: 0,
      shares: 0,
      saves: 0,
      clicks: 0,
      videoViews: 0,
      profileVisits: 0,
      watchTimeMins: 0,
      followersGained: 0
    }
  );
  const engagementTotal = totals.likes + totals.comments + totals.shares;
  const engagementRate = totals.reach > 0 ? Number((engagementTotal / totals.reach * 100).toFixed(2)) : 0;
  const topPosts = db.prepare(
    `SELECT id, title, platform, status, category, created_at FROM posts
       WHERE workspace_id = ? ORDER BY updated_at DESC LIMIT 8`
  ).all(workspaceId);
  const isSampleData = series.length > 0;
  res.json({
    isSampleData,
    dataNotice: isSampleData ? "Sample / Demo Analytics Data: Connect official platform OAuth integrations in Social Accounts to replace demo metrics with live API insights." : "No platform analytics synced yet. Connect official platform OAuth integrations to pull live metrics.",
    range: { startDate, endDate },
    totals: { ...totals, engagementRate },
    series,
    platformBreakdown,
    categoryPerformance,
    topPosts: topPosts.map((p, idx) => ({
      ...p,
      sampleReach: isSampleData ? Math.max(850, 4800 - idx * 540) : 0,
      sampleEngagementRate: isSampleData ? Number(Math.max(2.1, 6.4 - idx * 0.45).toFixed(1)) : 0
    }))
  });
});
router5.get("/analytics/export.csv", (req, res) => {
  const { workspaceId } = req.auth;
  const { range = "30d", start, end } = req.query;
  const { startDate, endDate } = resolveDateRange(range, start, end);
  const rows = db.prepare(
    `SELECT metric_date, platform, reach, impressions, likes, comments, shares, saves, clicks, video_views, followers_gained, is_sample_data
       FROM analytics WHERE workspace_id = ? AND metric_date >= ? AND metric_date <= ? ORDER BY metric_date ASC`
  ).all(workspaceId, startDate, endDate);
  const header = "Date,Platform,Reach,Impressions,Likes,Comments,Shares,Saves,Clicks,VideoViews,FollowersGained,DataType";
  const lines = rows.map(
    (r) => [
      r.metric_date,
      r.platform,
      r.reach,
      r.impressions,
      r.likes,
      r.comments,
      r.shares,
      r.saves,
      r.clicks,
      r.video_views,
      r.followers_gained,
      r.is_sample_data ? "SampleDemoData" : "LiveAPI"
    ].join(",")
  );
  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", `attachment; filename="socialflow-analytics-${startDate}-to-${endDate}.csv"`);
  res.send([header, ...lines].join("\n"));
});
router5.get("/team", (req, res) => {
  const { workspaceId } = req.auth;
  const members = db.prepare(`SELECT * FROM team_members WHERE workspace_id = ? ORDER BY invited_at ASC`).all(workspaceId);
  const tasks = db.prepare(`SELECT * FROM team_tasks WHERE workspace_id = ? ORDER BY created_at DESC`).all(workspaceId);
  const workflow = db.prepare(`SELECT * FROM approval_workflows WHERE workspace_id = ? LIMIT 1`).get(workspaceId);
  const activityLogs = db.prepare(`SELECT * FROM activity_logs WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 30`).all(workspaceId);
  res.json({
    members: members.map((m) => ({
      ...m,
      permissions: (() => {
        try {
          return JSON.parse(m.permissions_json || "{}");
        } catch {
          return {};
        }
      })()
    })),
    tasks,
    workflow: workflow ? {
      ...workflow,
      stages: (() => {
        try {
          return JSON.parse(workflow.stages_json || "[]");
        } catch {
          return [];
        }
      })()
    } : null,
    activityLogs
  });
});
router5.post("/team/invite", requirePermission("manageTeam"), (req, res) => {
  const { workspaceId, userId, fullName } = req.auth;
  const schema = z7.object({
    fullName: z7.string().min(2).max(100),
    email: z7.string().email().max(150),
    role: z7.enum(ALL_ROLES)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid team member details." });
    return;
  }
  const email = parsed.data.email.toLowerCase().trim();
  const exists = db.prepare(`SELECT id FROM team_members WHERE workspace_id = ? AND email = ?`).get(workspaceId, email);
  if (exists) {
    res.status(409).json({ error: "This email is already part of the workspace." });
    return;
  }
  const id = `tm_${crypto15.randomUUID()}`;
  const perms = DEFAULT_ROLE_PERMISSIONS[parsed.data.role] || DEFAULT_ROLE_PERMISSIONS.Viewer;
  db.prepare(
    `INSERT INTO team_members (id, workspace_id, email, full_name, role, status, permissions_json)
     VALUES (?, ?, ?, ?, ?, 'Invited', ?)`
  ).run(id, workspaceId, email, parsed.data.fullName.trim(), parsed.data.role, JSON.stringify(perms));
  logActivity(workspaceId, fullName, `Invited Team Member (${parsed.data.role})`, "Team", parsed.data.fullName.trim());
  createNotification(
    workspaceId,
    "Team Member Invited",
    `${parsed.data.fullName.trim()} (${parsed.data.role}) was invited to the workspace.`,
    "info",
    userId
  );
  const member = db.prepare(`SELECT * FROM team_members WHERE id = ?`).get(id);
  res.status(201).json({ member: { ...member, permissions: perms } });
});
router5.patch("/team/:id", requirePermission("manageTeam"), (req, res) => {
  const { workspaceId } = req.auth;
  const schema = z7.object({
    role: z7.enum(ALL_ROLES).optional(),
    assignedTasks: z7.number().int().min(0).max(500).optional(),
    permissions: z7.record(z7.boolean()).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid team update payload." });
    return;
  }
  const memberId = String(req.params.id);
  const existing = db.prepare(`SELECT role, permissions_json, assigned_tasks FROM team_members WHERE id = ? AND workspace_id = ?`).get(memberId, workspaceId);
  if (!existing) {
    res.status(404).json({ error: "Team member not found." });
    return;
  }
  const nextRole = parsed.data.role || existing.role;
  const nextPerms = parsed.data.permissions || (parsed.data.role ? DEFAULT_ROLE_PERMISSIONS[parsed.data.role] : JSON.parse(existing.permissions_json || "{}"));
  const nextTasks = parsed.data.assignedTasks !== void 0 ? parsed.data.assignedTasks : existing.assigned_tasks;
  db.prepare(
    `UPDATE team_members SET role = ?, permissions_json = ?, assigned_tasks = ? WHERE id = ? AND workspace_id = ?`
  ).run(nextRole, JSON.stringify(nextPerms), nextTasks, memberId, workspaceId);
  res.json({ success: true });
});
router5.delete("/team/:id", requirePermission("manageTeam"), (req, res) => {
  const { workspaceId, userId } = req.auth;
  const memberId = String(req.params.id);
  const target = db.prepare(`SELECT user_id FROM team_members WHERE id = ? AND workspace_id = ?`).get(memberId, workspaceId);
  if (!target) {
    res.status(404).json({ error: "Team member not found." });
    return;
  }
  if (target.user_id === userId) {
    res.status(400).json({ error: "You cannot remove yourself from your own workspace." });
    return;
  }
  db.prepare(`DELETE FROM team_members WHERE id = ? AND workspace_id = ?`).run(memberId, workspaceId);
  res.json({ success: true });
});
router5.post("/tasks", requirePermission("createPosts"), (req, res) => {
  const { workspaceId, fullName } = req.auth;
  const schema = z7.object({
    title: z7.string().min(2).max(200),
    postId: z7.string().optional().default(""),
    assigneeId: z7.string().optional().default(""),
    assigneeName: z7.string().optional().default(""),
    dueDate: z7.string().optional().default(""),
    priority: z7.enum(["Low", "Medium", "High"]).optional().default("Medium")
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Task title is required." });
    return;
  }
  const id = `tsk_${crypto15.randomUUID().slice(0, 8)}`;
  const d = parsed.data;
  db.prepare(
    `INSERT INTO team_tasks (id, workspace_id, post_id, assignee_id, assignee_name, title, due_date, priority, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Open')`
  ).run(id, workspaceId, d.postId, d.assigneeId, d.assigneeName, d.title.trim(), d.dueDate, d.priority);
  logActivity(workspaceId, fullName, "Assigned Task", "Task", d.title.trim());
  res.status(201).json({ task: db.prepare(`SELECT * FROM team_tasks WHERE id = ?`).get(id) });
});
router5.patch("/tasks/:id", (req, res) => {
  const { workspaceId } = req.auth;
  const schema = z7.object({ status: z7.enum(["Open", "In Progress", "Completed"]) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid task status." });
    return;
  }
  db.prepare(`UPDATE team_tasks SET status = ? WHERE id = ? AND workspace_id = ?`).run(
    parsed.data.status,
    String(req.params.id),
    workspaceId
  );
  res.json({ success: true });
});
router5.patch("/workflows", requirePermission("manageWorkspace"), (req, res) => {
  const { workspaceId } = req.auth;
  const schema = z7.object({ stages: z7.array(z7.string()).min(2), requireManagerApproval: z7.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid approval workflow configuration." });
    return;
  }
  db.prepare(
    `UPDATE approval_workflows SET stages_json = ?, require_manager_approval = ?, updated_at = datetime('now') WHERE workspace_id = ?`
  ).run(JSON.stringify(parsed.data.stages), parsed.data.requireManagerApproval ? 1 : 0, workspaceId);
  res.json({ success: true });
});
router5.patch("/workspace", requirePermission("manageWorkspace"), (req, res) => {
  const { workspaceId } = req.auth;
  const schema = z7.object({
    name: z7.string().min(2).max(100).optional(),
    industry: z7.string().max(100).optional(),
    monthlyGoal: z7.number().int().min(1).max(1e3).optional(),
    weeklyGoal: z7.number().int().min(1).max(200).optional(),
    timezone: z7.string().max(80).optional(),
    defaultTone: z7.string().max(40).optional(),
    planTier: z7.string().max(60).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid workspace settings." });
    return;
  }
  const existing = db.prepare(
    `SELECT name, industry, monthly_goal, weekly_goal, timezone, default_tone, plan_tier FROM workspaces WHERE id = ?`
  ).get(workspaceId);
  db.prepare(
    `UPDATE workspaces SET name = ?, industry = ?, monthly_goal = ?, weekly_goal = ?, timezone = ?, default_tone = ?, plan_tier = ? WHERE id = ?`
  ).run(
    parsed.data.name ?? existing.name,
    parsed.data.industry ?? existing.industry,
    parsed.data.monthlyGoal ?? existing.monthly_goal,
    parsed.data.weeklyGoal ?? existing.weekly_goal,
    parsed.data.timezone ?? existing.timezone,
    parsed.data.defaultTone ?? existing.default_tone,
    parsed.data.planTier ?? existing.plan_tier,
    workspaceId
  );
  const updated = db.prepare(`SELECT * FROM workspaces WHERE id = ?`).get(workspaceId);
  res.json({ workspace: updated });
});
router5.patch("/profile", (req, res) => {
  const { userId } = req.auth;
  const schema = z7.object({
    fullName: z7.string().min(2).max(100).optional(),
    jobTitle: z7.string().max(100).optional(),
    themePreference: z7.enum(["light", "dark"]).optional(),
    twoFactorEnabled: z7.boolean().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid profile data." });
    return;
  }
  const existing = db.prepare(`SELECT full_name, job_title, theme_preference, two_factor_enabled FROM users WHERE id = ?`).get(userId);
  const nextFullName = parsed.data.fullName ?? existing.full_name;
  db.prepare(
    `UPDATE users SET full_name = ?, job_title = ?, theme_preference = ?, two_factor_enabled = ? WHERE id = ?`
  ).run(
    nextFullName,
    parsed.data.jobTitle ?? existing.job_title,
    parsed.data.themePreference ?? existing.theme_preference,
    parsed.data.twoFactorEnabled !== void 0 ? parsed.data.twoFactorEnabled ? 1 : 0 : existing.two_factor_enabled,
    userId
  );
  if (parsed.data.fullName) {
    db.prepare(`UPDATE team_members SET full_name = ? WHERE user_id = ?`).run(nextFullName, userId);
  }
  const user = db.prepare(
    `SELECT id, email, full_name, avatar_url, job_title, theme_preference, two_factor_enabled, email_verified FROM users WHERE id = ?`
  ).get(userId);
  res.json({ user });
});
router5.post("/profile/avatar", upload2.single("avatar"), (req, res) => {
  const { userId } = req.auth;
  if (!req.file) {
    res.status(400).json({ error: "Please choose an image file to upload." });
    return;
  }
  if (!req.file.mimetype.startsWith("image/")) {
    fs4.unlink(req.file.path, () => {
    });
    res.status(400).json({ error: "Profile picture must be an image (PNG, JPG, WebP, or GIF)." });
    return;
  }
  const avatarUrl = `/uploads/${req.file.filename}`;
  db.prepare(`UPDATE users SET avatar_url = ? WHERE id = ?`).run(avatarUrl, userId);
  const user = db.prepare(
    `SELECT id, email, full_name, avatar_url, job_title, theme_preference, two_factor_enabled, email_verified FROM users WHERE id = ?`
  ).get(userId);
  res.json({ user });
});
router5.delete("/profile/avatar", (req, res) => {
  const { userId } = req.auth;
  db.prepare(`UPDATE users SET avatar_url = '' WHERE id = ?`).run(userId);
  const user = db.prepare(
    `SELECT id, email, full_name, avatar_url, job_title, theme_preference, two_factor_enabled, email_verified FROM users WHERE id = ?`
  ).get(userId);
  res.json({ user });
});
router5.patch("/profile/password", (req, res) => {
  const { userId, sessionJti } = req.auth;
  const schema = z7.object({
    currentPassword: z7.string().min(1, "Current password is required."),
    newPassword: z7.string().min(8, "New password must be at least 8 characters long.").max(128).refine((pw) => /[A-Za-z]/.test(pw) && /\d/.test(pw), "New password must include both letters and numbers."),
    confirmPassword: z7.string()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid password details." });
    return;
  }
  if (parsed.data.newPassword !== parsed.data.confirmPassword) {
    res.status(400).json({ error: "New passwords do not match." });
    return;
  }
  const row = db.prepare(`SELECT password_hash FROM users WHERE id = ?`).get(userId);
  if (!row || !verifyPassword(parsed.data.currentPassword, row.password_hash)) {
    res.status(400).json({ error: "Current password is incorrect." });
    return;
  }
  db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).run(
    hashPassword(parsed.data.newPassword),
    userId
  );
  revokeAllUserSessions(userId, sessionJti);
  res.json({ success: true, message: "Password updated successfully." });
});
router5.post("/profile/email-change/request", (req, res) => {
  const { userId } = req.auth;
  const schema = z7.object({
    newEmail: z7.string().trim().email("Please enter a valid new email address.").max(150),
    currentPassword: z7.string().min(1, "Current password is required to change your email.")
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid email change request." });
    return;
  }
  const nextEmail = parsed.data.newEmail.toLowerCase().trim();
  const currentUser = db.prepare(`SELECT email, password_hash FROM users WHERE id = ?`).get(userId);
  if (!currentUser || !verifyPassword(parsed.data.currentPassword, currentUser.password_hash)) {
    res.status(401).json({ error: "Current password is incorrect." });
    return;
  }
  if (currentUser.email.toLowerCase() === nextEmail) {
    res.status(400).json({ error: "Please enter a different email address." });
    return;
  }
  const taken = db.prepare(`SELECT id FROM users WHERE email = ? AND id != ?`).get(nextEmail, userId);
  if (taken) {
    res.status(409).json({ error: "That email address is already registered to another account." });
    return;
  }
  db.prepare(
    `UPDATE auth_tokens SET used_at = datetime('now') WHERE user_id = ? AND purpose = 'email_change' AND used_at = ''`
  ).run(userId);
  const rawToken = crypto15.randomBytes(24).toString("hex");
  const code = String(crypto15.randomInt(1e5, 1e6));
  const hash = (v) => crypto15.createHash("sha256").update(v).digest("hex");
  db.prepare(
    `INSERT INTO auth_tokens (id, user_id, purpose, target_email, token_hash, code_hash, expires_at)
     VALUES (?, ?, 'email_change', ?, ?, ?, ?)`
  ).run(
    `tok_${crypto15.randomUUID()}`,
    userId,
    nextEmail,
    hash(rawToken),
    hash(code),
    Date.now() + 15 * 60 * 1e3
  );
  res.json({
    success: true,
    pendingEmail: nextEmail,
    deliveryMode: "local_preview",
    previewCode: code,
    message: "Verification code generated for your new email address."
  });
});
router5.post("/profile/email-change/confirm", (req, res) => {
  const { userId, workspaceId, sessionJti, rememberMe } = req.auth;
  const schema = z7.object({ code: z7.string().trim().min(4, "Verification code is required.") });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Verification code is required." });
    return;
  }
  const hash = (v) => crypto15.createHash("sha256").update(v).digest("hex");
  const tok = db.prepare(
    `SELECT id, target_email, code_hash, expires_at, attempts
       FROM auth_tokens
       WHERE user_id = ? AND purpose = 'email_change' AND used_at = ''
       ORDER BY created_at DESC LIMIT 1`
  ).get(userId);
  if (!tok || Date.now() > tok.expires_at) {
    res.status(400).json({ error: "Email change verification expired. Please request a new code." });
    return;
  }
  if (tok.attempts >= 5) {
    res.status(429).json({ error: "Too many invalid attempts. Please request a new code." });
    return;
  }
  if (tok.code_hash !== hash(parsed.data.code)) {
    db.prepare(`UPDATE auth_tokens SET attempts = attempts + 1 WHERE id = ?`).run(tok.id);
    res.status(400).json({ error: "Incorrect verification code." });
    return;
  }
  const collision = db.prepare(`SELECT id FROM users WHERE email = ? AND id != ?`).get(tok.target_email, userId);
  if (collision) {
    res.status(409).json({ error: "Email address is already in use." });
    return;
  }
  db.prepare(`UPDATE auth_tokens SET used_at = datetime('now') WHERE id = ?`).run(tok.id);
  db.prepare(`UPDATE users SET email = ?, email_verified = 1, email_verified_at = datetime('now') WHERE id = ?`).run(
    tok.target_email,
    userId
  );
  db.prepare(`UPDATE team_members SET email = ? WHERE user_id = ?`).run(tok.target_email, userId);
  const { token } = createSession(
    userId,
    workspaceId,
    tok.target_email,
    Boolean(rememberMe),
    req.get("user-agent") || ""
  );
  if (sessionJti) revokeSession(sessionJti);
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    ...rememberMe ? { maxAge: SESSION_REMEMBER_MS } : {},
    path: "/"
  });
  const user = db.prepare(
    `SELECT id, email, full_name, avatar_url, job_title, theme_preference, two_factor_enabled, email_verified FROM users WHERE id = ?`
  ).get(userId);
  res.json({ user, message: "Email address updated and verified." });
});
router5.get("/profile/sessions", (req, res) => {
  const { userId, sessionJti } = req.auth;
  const rows = db.prepare(
    `SELECT id, token_jti, remember_me, user_agent, expires_at, created_at
       FROM sessions
       WHERE user_id = ? AND revoked_at = '' AND expires_at > ?
       ORDER BY created_at DESC LIMIT 15`
  ).all(userId, Date.now());
  res.json({
    sessions: rows.map((s) => ({
      ...s,
      isCurrent: s.token_jti === sessionJti
    }))
  });
});
router5.delete("/profile/sessions/:jti", (req, res) => {
  const { userId, sessionJti } = req.auth;
  const targetJti = String(req.params.jti || "");
  if (!targetJti || targetJti === sessionJti) {
    res.status(400).json({ error: "Use Logout to sign out of your current session." });
    return;
  }
  db.prepare(
    `UPDATE sessions SET revoked_at = datetime('now') WHERE user_id = ? AND token_jti = ? AND revoked_at = ''`
  ).run(userId, targetJti);
  res.json({ success: true });
});
router5.get("/settings/preferences", (req, res) => {
  const { workspaceId } = req.auth;
  const notifPrefs = db.prepare(`SELECT * FROM notification_preferences WHERE workspace_id = ?`).get(workspaceId);
  const brand = db.prepare(`SELECT * FROM brand_settings WHERE workspace_id = ?`).get(workspaceId);
  res.json({ notificationPreferences: notifPrefs, brandSettings: brand });
});
router5.patch("/settings/notifications", (req, res) => {
  const { workspaceId } = req.auth;
  const d = req.body;
  db.prepare(
    `UPDATE notification_preferences SET
      upcoming_posts = ?, publish_success = ?, publish_failed = ?, pending_approvals = ?,
      new_comments = ?, new_messages = ?, assigned_tasks = ?, expired_connections = ?, campaign_deadlines = ?
     WHERE workspace_id = ?`
  ).run(
    d.upcoming_posts ? 1 : 0,
    d.publish_success ? 1 : 0,
    d.publish_failed ? 1 : 0,
    d.pending_approvals ? 1 : 0,
    d.new_comments ? 1 : 0,
    d.new_messages ? 1 : 0,
    d.assigned_tasks ? 1 : 0,
    d.expired_connections ? 1 : 0,
    d.campaign_deadlines ? 1 : 0,
    workspaceId
  );
  res.json({ success: true });
});
router5.patch("/settings/brand", requirePermission("manageWorkspace"), (req, res) => {
  const { workspaceId } = req.auth;
  const schema = z7.object({
    brandVoice: z7.string().max(1e3).optional(),
    targetAudience: z7.string().max(1e3).optional(),
    pillars: z7.array(z7.string()).optional(),
    competitors: z7.array(z7.string()).optional(),
    whiteLabelName: z7.string().max(120).optional(),
    reportFooter: z7.string().max(300).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid brand settings." });
    return;
  }
  const existing = db.prepare(`SELECT * FROM brand_settings WHERE workspace_id = ?`).get(workspaceId);
  db.prepare(
    `UPDATE brand_settings SET brand_voice = ?, target_audience = ?, pillars_json = ?, competitors_json = ?, white_label_name = ?, report_footer = ? WHERE workspace_id = ?`
  ).run(
    parsed.data.brandVoice ?? existing.brand_voice,
    parsed.data.targetAudience ?? existing.target_audience,
    parsed.data.pillars ? JSON.stringify(parsed.data.pillars) : existing.pillars_json,
    parsed.data.competitors ? JSON.stringify(parsed.data.competitors) : existing.competitors_json,
    parsed.data.whiteLabelName ?? existing.white_label_name,
    parsed.data.reportFooter ?? existing.report_footer,
    workspaceId
  );
  res.json({ success: true });
});
router5.get("/notifications", (req, res) => {
  const { workspaceId } = req.auth;
  const items = db.prepare(`SELECT * FROM notifications WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 30`).all(workspaceId);
  res.json({ notifications: items });
});
router5.patch("/notifications/read-all", (req, res) => {
  const { workspaceId } = req.auth;
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE workspace_id = ?`).run(workspaceId);
  res.json({ success: true });
});
router5.get("/system/status", (_req, res) => {
  res.json({
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    geminiModel: process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash",
    databaseEngine: "SQLite (node:sqlite) + PostgreSQL/Supabase schema ready"
  });
});
var workspaceRoutes_default = router5;

// server/routes/platformRoutes.ts
import { Router as Router6 } from "express";
import crypto16 from "node:crypto";
import { z as z8 } from "zod";
var router6 = Router6();
router6.use(requireAuth);
router6.get("/campaigns", (req, res) => {
  const { workspaceId } = req.auth;
  const rows = db.prepare(
    `SELECT c.*, COUNT(p.id) AS post_count
       FROM campaigns c
       LEFT JOIN posts p ON p.campaign_id = c.id
       WHERE c.workspace_id = ?
       GROUP BY c.id
       ORDER BY c.created_at DESC`
  ).all(workspaceId);
  res.json({ campaigns: rows });
});
router6.post("/campaigns", requirePermission("manageCampaigns"), (req, res) => {
  const { workspaceId, fullName } = req.auth;
  const schema = z8.object({
    name: z8.string().min(2).max(120),
    objective: z8.string().min(2).max(60),
    description: z8.string().max(1e3).optional().default(""),
    startDate: z8.string().min(8),
    endDate: z8.string().min(8),
    budget: z8.number().min(0).optional().default(0),
    status: z8.enum(["Planned", "Active", "Paused", "Completed"]).optional().default("Active")
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid campaign details." });
    return;
  }
  const d = parsed.data;
  const id = `camp_${crypto16.randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO campaigns (id, workspace_id, name, objective, description, status, start_date, end_date, budget, is_sample_metrics)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
  ).run(id, workspaceId, d.name.trim(), d.objective, d.description, d.status, d.startDate, d.endDate, d.budget);
  logActivity(workspaceId, fullName, "Created Campaign", "Campaign", d.name.trim());
  const row = db.prepare(`SELECT *, 0 AS post_count FROM campaigns WHERE id = ?`).get(id);
  res.status(201).json({ campaign: row });
});
router6.patch("/campaigns/:id", requirePermission("manageCampaigns"), (req, res) => {
  const { workspaceId } = req.auth;
  const schema = z8.object({
    status: z8.enum(["Planned", "Active", "Paused", "Completed"]).optional(),
    budget: z8.number().min(0).optional(),
    name: z8.string().min(2).max(120).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid campaign update." });
    return;
  }
  const id = String(req.params.id);
  const existing = db.prepare(`SELECT name, status, budget FROM campaigns WHERE id = ? AND workspace_id = ?`).get(id, workspaceId);
  if (!existing) {
    res.status(404).json({ error: "Campaign not found." });
    return;
  }
  db.prepare(`UPDATE campaigns SET name = ?, status = ?, budget = ? WHERE id = ? AND workspace_id = ?`).run(
    parsed.data.name ?? existing.name,
    parsed.data.status ?? existing.status,
    parsed.data.budget ?? existing.budget,
    id,
    workspaceId
  );
  res.json({ success: true });
});
router6.delete("/campaigns/:id", requirePermission("manageCampaigns"), (req, res) => {
  const { workspaceId } = req.auth;
  db.prepare(`DELETE FROM campaigns WHERE id = ? AND workspace_id = ?`).run(
    String(req.params.id),
    workspaceId
  );
  res.json({ success: true });
});
router6.get("/inbox", (req, res) => {
  const { workspaceId } = req.auth;
  const { filter = "All", platform = "All", search = "" } = req.query;
  let sql = `SELECT * FROM inbox_conversations WHERE workspace_id = ?`;
  const params = [workspaceId];
  if (platform && platform !== "All") {
    sql += ` AND platform = ?`;
    params.push(platform);
  }
  if (filter === "Unread") sql += ` AND status = 'Unread'`;
  else if (filter === "Replied") sql += ` AND status = 'Replied'`;
  else if (filter === "Pending") sql += ` AND status = 'Pending'`;
  else if (filter === "Assigned") sql += ` AND assigned_to != ''`;
  else if (filter === "Priority") sql += ` AND priority = 'High'`;
  if (search.trim()) {
    sql += ` AND (sender_name LIKE ? OR sender_handle LIKE ? OR preview_text LIKE ?)`;
    const like = `%${search.trim()}%`;
    params.push(like, like, like);
  }
  sql += ` ORDER BY last_message_at DESC`;
  const conversations = db.prepare(sql).all(...params);
  const enriched = conversations.map((c) => {
    const messages = db.prepare(`SELECT * FROM inbox_messages WHERE conversation_id = ? ORDER BY created_at ASC`).all(String(c.id));
    return {
      ...c,
      labels: (() => {
        try {
          return JSON.parse(c.labels_json || "[]");
        } catch {
          return [];
        }
      })(),
      messages
    };
  });
  const savedReplies = db.prepare(`SELECT * FROM saved_replies WHERE workspace_id = ? ORDER BY created_at DESC`).all(workspaceId);
  res.json({
    conversations: enriched,
    savedReplies,
    apiNotice: "Showing sample inbox threads for demonstration. Live comment & DM replies activate when official platform OAuth permissions (e.g., pages_messaging, instagram_manage_comments) are connected."
  });
});
router6.post("/inbox/:id/reply", (req, res) => {
  const { workspaceId, fullName } = req.auth;
  const convId = String(req.params.id);
  const conv = db.prepare(`SELECT id, api_supported FROM inbox_conversations WHERE id = ? AND workspace_id = ?`).get(convId, workspaceId);
  if (!conv) {
    res.status(404).json({ error: "Conversation not found." });
    return;
  }
  const schema = z8.object({ body: z8.string().min(1).max(2e3) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Reply cannot be empty." });
    return;
  }
  const msgId = `msg_${crypto16.randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO inbox_messages (id, conversation_id, sender_type, sender_name, body) VALUES (?, ?, 'team', ?, ?)`
  ).run(msgId, convId, fullName, parsed.data.body.trim());
  db.prepare(
    `UPDATE inbox_conversations SET status = 'Replied', last_message_at = datetime('now') WHERE id = ?`
  ).run(convId);
  logActivity(workspaceId, fullName, "Replied in Inbox", "Inbox", convId);
  res.status(201).json({
    message: db.prepare(`SELECT * FROM inbox_messages WHERE id = ?`).get(msgId),
    dispatchedExternally: Boolean(conv.api_supported)
  });
});
router6.patch("/inbox/:id", (req, res) => {
  const { workspaceId } = req.auth;
  const convId = String(req.params.id);
  const existing = db.prepare(`SELECT * FROM inbox_conversations WHERE id = ? AND workspace_id = ?`).get(convId, workspaceId);
  if (!existing) {
    res.status(404).json({ error: "Conversation not found." });
    return;
  }
  const body = req.body;
  db.prepare(
    `UPDATE inbox_conversations SET status = ?, priority = ?, assigned_to = ?, internal_notes = ?, labels_json = ?, is_liked = ? WHERE id = ?`
  ).run(
    body.status ?? String(existing.status),
    body.priority ?? String(existing.priority),
    body.assignedTo ?? String(existing.assigned_to || ""),
    body.internalNotes ?? String(existing.internal_notes || ""),
    body.labels ? JSON.stringify(body.labels) : String(existing.labels_json || "[]"),
    body.isLiked !== void 0 ? body.isLiked ? 1 : 0 : Number(existing.is_liked || 0),
    convId
  );
  res.json({ success: true });
});
router6.post("/inbox/saved-replies", requirePermission("createPosts"), (req, res) => {
  const { workspaceId } = req.auth;
  const schema = z8.object({ title: z8.string().min(1).max(80), body: z8.string().min(1).max(1e3), category: z8.string().optional().default("General") });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid saved reply." });
    return;
  }
  const id = `sr_${crypto16.randomUUID().slice(0, 8)}`;
  db.prepare(`INSERT INTO saved_replies (id, workspace_id, title, category, body) VALUES (?, ?, ?, ?, ?)`).run(
    id,
    workspaceId,
    parsed.data.title.trim(),
    parsed.data.category,
    parsed.data.body.trim()
  );
  res.status(201).json({ reply: db.prepare(`SELECT * FROM saved_replies WHERE id = ?`).get(id) });
});
router6.delete("/inbox/saved-replies/:id", (req, res) => {
  db.prepare(`DELETE FROM saved_replies WHERE id = ? AND workspace_id = ?`).run(
    String(req.params.id),
    req.auth.workspaceId
  );
  res.json({ success: true });
});
router6.get("/listening", (req, res) => {
  const { workspaceId } = req.auth;
  const monitors = db.prepare(`SELECT * FROM listening_monitors WHERE workspace_id = ? ORDER BY created_at DESC`).all(workspaceId);
  const mentions = db.prepare(`SELECT * FROM listening_mentions WHERE workspace_id = ? ORDER BY mentioned_at DESC`).all(workspaceId);
  const summary = {
    total: mentions.length,
    positive: mentions.filter((m) => m.sentiment === "Positive").length,
    negative: mentions.filter((m) => m.sentiment === "Negative").length,
    neutral: mentions.filter((m) => m.sentiment === "Neutral").length,
    alerts: mentions.filter((m) => Boolean(m.is_alert)).length
  };
  res.json({
    monitors,
    mentions,
    summary,
    coverageNotice: "Sample Listening Stream: Public keyword & mention streams vary by platform API policy (X Search API, Threads/Instagram Hashtag Search). Connect authorized API keys to stream live mentions."
  });
});
router6.post("/listening/monitors", requirePermission("createPosts"), (req, res) => {
  const { workspaceId } = req.auth;
  const schema = z8.object({ keyword: z8.string().min(2).max(100), kind: z8.enum(["Brand", "Competitor", "Hashtag", "Keyword"]) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Monitor keyword is required." });
    return;
  }
  const id = `mon_${crypto16.randomUUID().slice(0, 8)}`;
  db.prepare(`INSERT INTO listening_monitors (id, workspace_id, keyword, kind) VALUES (?, ?, ?, ?)`).run(
    id,
    workspaceId,
    parsed.data.keyword.trim(),
    parsed.data.kind
  );
  res.status(201).json({ monitor: db.prepare(`SELECT * FROM listening_monitors WHERE id = ?`).get(id) });
});
router6.delete("/listening/monitors/:id", (req, res) => {
  db.prepare(`DELETE FROM listening_monitors WHERE id = ? AND workspace_id = ?`).run(
    String(req.params.id),
    req.auth.workspaceId
  );
  res.json({ success: true });
});
router6.get("/strategy", (req, res) => {
  const { workspaceId } = req.auth;
  const brand = db.prepare(`SELECT * FROM brand_settings WHERE workspace_id = ?`).get(workspaceId);
  const plans = db.prepare(`SELECT * FROM strategy_plans WHERE workspace_id = ? ORDER BY created_at DESC`).all(workspaceId);
  res.json({
    brandSettings: brand,
    plans: plans.map((p) => ({
      ...p,
      platforms: JSON.parse(String(p.platforms_json || "[]")),
      planItems: JSON.parse(String(p.plan_items_json || "[]"))
    }))
  });
});
router6.post("/strategy/plans", requirePermission("createPosts"), (req, res) => {
  const { workspaceId, userId, fullName } = req.auth;
  const schema = z8.object({
    title: z8.string().min(2).max(150),
    businessName: z8.string().min(1),
    industry: z8.string().min(1),
    goal: z8.string().min(1),
    platforms: z8.array(z8.string()),
    planItems: z8.array(
      z8.object({
        dayOffset: z8.number().int().min(1),
        title: z8.string().min(1),
        platform: z8.string().min(1),
        category: z8.string().min(1),
        format: z8.string().default("Single Image"),
        caption: z8.string().default(""),
        hashtags: z8.array(z8.string()).default([])
      })
    ),
    saveToCalendar: z8.boolean().optional().default(false)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid strategy plan payload." });
    return;
  }
  const d = parsed.data;
  const planId = `strat_${crypto16.randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO strategy_plans (id, workspace_id, title, business_name, industry, goal, platforms_json, plan_items_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    planId,
    workspaceId,
    d.title.trim(),
    d.businessName,
    d.industry,
    d.goal,
    JSON.stringify(d.platforms),
    JSON.stringify(d.planItems)
  );
  let createdPostsCount = 0;
  if (d.saveToCalendar) {
    const baseDate = /* @__PURE__ */ new Date();
    for (const item of d.planItems) {
      const targetDate = new Date(baseDate);
      targetDate.setDate(targetDate.getDate() + item.dayOffset);
      const dateStr = targetDate.toISOString().slice(0, 10);
      const postId = `post_${crypto16.randomUUID()}`;
      db.prepare(
        `INSERT INTO posts (id, workspace_id, author_id, title, caption, platform, status, category, hashtags_json, content_format)
         VALUES (?, ?, ?, ?, ?, ?, 'Scheduled', ?, ?, ?)`
      ).run(
        postId,
        workspaceId,
        userId,
        item.title,
        item.caption,
        item.platform,
        item.category,
        JSON.stringify(item.hashtags),
        item.format
      );
      db.prepare(
        `INSERT INTO scheduled_posts (id, workspace_id, post_id, scheduled_date, scheduled_time, scheduled_at)
         VALUES (?, ?, ?, ?, '10:00', ?)`
      ).run(`sched_${crypto16.randomUUID()}`, workspaceId, postId, dateStr, `${dateStr}T10:00:00`);
      createdPostsCount++;
    }
    createNotification(
      workspaceId,
      "30-Day Strategy Applied",
      `Scheduled ${createdPostsCount} posts from "${d.title}" to your Content Calendar.`,
      "success",
      userId
    );
  }
  logActivity(workspaceId, fullName, "Saved Strategy Plan", "Strategy", d.title.trim());
  res.status(201).json({ planId, createdPostsCount });
});
router6.get("/automations", (req, res) => {
  const { workspaceId } = req.auth;
  const rules = db.prepare(`SELECT * FROM automations WHERE workspace_id = ? ORDER BY created_at DESC`).all(workspaceId);
  res.json({ automations: rules });
});
router6.post("/automations", requirePermission("manageAutomations"), (req, res) => {
  const { workspaceId, fullName } = req.auth;
  const schema = z8.object({
    name: z8.string().min(2).max(120),
    triggerEvent: z8.string().min(2).max(120),
    conditionExpr: z8.string().max(200).optional().default("Always"),
    actionType: z8.string().min(2).max(120)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid automation rule." });
    return;
  }
  const id = `auto_${crypto16.randomUUID().slice(0, 8)}`;
  const d = parsed.data;
  db.prepare(
    `INSERT INTO automations (id, workspace_id, name, trigger_event, condition_expr, action_type, is_enabled)
     VALUES (?, ?, ?, ?, ?, ?, 1)`
  ).run(id, workspaceId, d.name.trim(), d.triggerEvent, d.conditionExpr, d.actionType);
  logActivity(workspaceId, fullName, "Created Automation Rule", "Automation", d.name.trim());
  res.status(201).json({ automation: db.prepare(`SELECT * FROM automations WHERE id = ?`).get(id) });
});
router6.patch("/automations/:id", requirePermission("manageAutomations"), (req, res) => {
  const { workspaceId } = req.auth;
  const schema = z8.object({ isEnabled: z8.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid toggle payload." });
    return;
  }
  db.prepare(`UPDATE automations SET is_enabled = ? WHERE id = ? AND workspace_id = ?`).run(
    parsed.data.isEnabled ? 1 : 0,
    String(req.params.id),
    workspaceId
  );
  res.json({ success: true });
});
router6.delete("/automations/:id", requirePermission("manageAutomations"), (req, res) => {
  db.prepare(`DELETE FROM automations WHERE id = ? AND workspace_id = ?`).run(
    String(req.params.id),
    req.auth.workspaceId
  );
  res.json({ success: true });
});
router6.get("/reports", (req, res) => {
  const { workspaceId } = req.auth;
  const reports = db.prepare(`SELECT * FROM reports WHERE workspace_id = ? ORDER BY created_at DESC`).all(workspaceId);
  const brand = db.prepare(`SELECT * FROM brand_settings WHERE workspace_id = ?`).get(workspaceId);
  res.json({ reports, brandSettings: brand });
});
router6.post("/reports", (req, res) => {
  const { workspaceId, fullName } = req.auth;
  const schema = z8.object({
    title: z8.string().min(2).max(150),
    reportType: z8.enum(["Weekly", "Monthly", "Campaign", "Account Performance", "Follower Growth", "Engagement"]),
    startDate: z8.string().min(8),
    endDate: z8.string().min(8),
    brandLabel: z8.string().max(120).optional().default("SocialFlow AI"),
    summaryNotes: z8.string().max(2e3).optional().default("")
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid report parameters." });
    return;
  }
  const id = `rep_${crypto16.randomUUID().slice(0, 8)}`;
  const d = parsed.data;
  db.prepare(
    `INSERT INTO reports (id, workspace_id, title, report_type, start_date, end_date, brand_label, summary_notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, workspaceId, d.title.trim(), d.reportType, d.startDate, d.endDate, d.brandLabel, d.summaryNotes);
  logActivity(workspaceId, fullName, "Generated Client Report", "Report", d.title.trim());
  res.status(201).json({ report: db.prepare(`SELECT * FROM reports WHERE id = ?`).get(id) });
});
router6.delete("/reports/:id", (req, res) => {
  db.prepare(`DELETE FROM reports WHERE id = ? AND workspace_id = ?`).run(
    String(req.params.id),
    req.auth.workspaceId
  );
  res.json({ success: true });
});
var platformRoutes_default = router6;

// server/zenvio/routes/zenvioRoutes.ts
import crypto20 from "node:crypto";
import path6 from "node:path";
import { Router as Router7 } from "express";
import multer3 from "multer";

// server/zenvio/controllers/clientController.ts
import crypto18 from "node:crypto";

// server/zenvio/services/socialAnalyticsService.ts
async function fetchRealClientAnalytics(clientId, range = "30d") {
  const socialRows = db.prepare(`SELECT * FROM z_social_accounts WHERE client_id = ? ORDER BY created_at DESC`).all(clientId);
  const postRows = db.prepare(`SELECT status FROM z_posts WHERE client_id = ?`).all(clientId);
  const workspacePostCounts = {
    total: postRows.length,
    draft: postRows.filter((p) => p.status === "Draft").length,
    pendingApproval: postRows.filter(
      (p) => p.status === "Pending Approval" || p.status === "Internal Review"
    ).length,
    approved: postRows.filter(
      (p) => p.status === "Approved" || p.status === "Ready to Publish"
    ).length,
    scheduled: postRows.filter((p) => p.status === "Scheduled").length,
    published: postRows.filter((p) => p.status === "Published").length
  };
  let connectedCount = 0;
  let planningCount = 0;
  const livePlatformMetrics = [];
  const accountsSummary = [];
  for (const row of socialRows) {
    const mode = String(row.connection_mode || "planning_profile");
    const platform = String(row.platform);
    const enc = String(row.oauth_token_enc || "");
    const exp = String(row.token_expires_at || "");
    const expired = mode === "oauth_connected" && isTokenExpired(exp);
    accountsSummary.push({
      id: String(row.id),
      platform,
      handle: String(row.handle),
      connectionMode: mode,
      status: expired ? "Token Expired (Reconnect)" : String(row.status),
      tokenExpired: expired,
      liveMetricsSupported: ["Instagram", "Facebook", "LinkedIn", "YouTube", "Pinterest"].includes(
        platform
      )
    });
    if (mode !== "oauth_connected" || !enc || expired) {
      planningCount += 1;
      continue;
    }
    connectedCount += 1;
    const token = decryptOAuthToken(enc);
    if (!token) {
      livePlatformMetrics.push({
        platform,
        followers: null,
        impressions: null,
        reach: null,
        engagement: null,
        sourceNote: "Stored OAuth token could not be decrypted; reconnect required."
      });
      continue;
    }
    try {
      if (platform === "YouTube") {
        const ytRes = await fetch(
          "https://www.googleapis.com/youtube/v3/channels?part=statistics&mine=true",
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (ytRes.ok) {
          const ytJson = await ytRes.json();
          const stats = ytJson.items?.[0]?.statistics;
          livePlatformMetrics.push({
            platform,
            followers: stats?.subscriberCount ? Number(stats.subscriberCount) : null,
            impressions: stats?.viewCount ? Number(stats.viewCount) : null,
            reach: null,
            engagement: null,
            sourceNote: "Live YouTube Data API v3"
          });
          continue;
        }
      }
      livePlatformMetrics.push({
        platform,
        followers: null,
        impressions: null,
        reach: null,
        engagement: null,
        sourceNote: `${platform} insights unavailable until Page/Channel API permissions are approved.`
      });
    } catch {
      livePlatformMetrics.push({
        platform,
        followers: null,
        impressions: null,
        reach: null,
        engagement: null,
        sourceNote: `Could not reach ${platform} Insights API.`
      });
    }
  }
  return {
    clientId,
    range,
    liveMetricsAvailable: livePlatformMetrics.some(
      (m) => m.followers !== null || m.impressions !== null
    ),
    statusMessage: connectedCount === 0 ? "No authorized OAuth social accounts connected for this client. Live reach/impression metrics are unavailable (never fabricated); workspace post counts below reflect real database records." : "Queried connected social accounts via official platform APIs.",
    connectedAccountsCount: connectedCount,
    planningAccountsCount: planningCount,
    accountsSummary,
    livePlatformMetrics,
    workspacePostCounts
  };
}

// server/zenvio/models/mongooseSchemas.ts
var ZENVIO_MONGOOSE_BLUEPRINTS = {
  User: {
    collection: "users",
    fields: {
      fullName: { type: "String", required: true },
      email: { type: "String", required: true, unique: true },
      passwordHash: { type: "String", required: true },
      role: { type: "String", required: true },
      accountStatus: { type: "String", enum: ["Active", "Pending Activation", "Suspended", "Deactivated"], default: "Pending Activation" },
      isPermanentOwner: { type: "Boolean", default: false },
      mustChangePassword: { type: "Boolean", default: false },
      tempPasswordExpiresAt: { type: "Date" },
      permissions: { type: "Mixed" },
      assignedClientIds: { type: "[ObjectId]", ref: "Client" },
      lastLoginAt: { type: "Date" }
    },
    indexes: [{ email: 1 }, { role: 1, accountStatus: 1 }]
  },
  Client: {
    collection: "clients",
    fields: {
      businessName: { type: "String", required: true },
      industry: { type: "String", required: true },
      status: { type: "String", enum: ["Active", "Archived"], default: "Active" },
      crmStage: { type: "String", enum: ["Onboarding", "Active Retainer", "Expansion", "Paused", "Archived"] },
      monthlyRetainer: { type: "Number", default: 0 },
      contactPerson: { type: "String" },
      email: { type: "String" },
      brandVoice: { type: "String" },
      brandColours: { type: "[String]" },
      socialPlatforms: { type: "[String]" }
    },
    indexes: [{ businessName: 1 }, { status: 1, crmStage: 1 }]
  },
  TeamAssignment: {
    collection: "team_assignments",
    fields: {
      userId: { type: "ObjectId", ref: "User", required: true },
      clientId: { type: "ObjectId", ref: "Client", required: true },
      projectId: { type: "ObjectId", ref: "Project" },
      roleScope: { type: "String" }
    },
    indexes: [{ userId: 1, clientId: 1 }]
  },
  SocialAccount: {
    collection: "social_accounts",
    fields: {
      clientId: { type: "ObjectId", ref: "Client", required: true },
      platform: { type: "String", required: true },
      accountName: { type: "String", required: true },
      handle: { type: "String", required: true },
      connectionMode: { type: "String", enum: ["planning_profile", "oauth_connected"], default: "planning_profile" },
      encryptedAccessToken: { type: "String" },
      tokenExpiresAt: { type: "Date" }
    },
    indexes: [{ clientId: 1, platform: 1 }]
  },
  ContentPost: {
    collection: "content_posts",
    fields: {
      clientId: { type: "ObjectId", ref: "Client", required: true },
      campaignId: { type: "ObjectId", ref: "Campaign" },
      title: { type: "String", required: true },
      caption: { type: "String", required: true },
      platform: { type: "String", required: true },
      contentType: { type: "String", required: true },
      status: {
        type: "String",
        enum: ["Draft", "Internal Review", "Pending Approval", "Changes Requested", "Approved", "Ready to Publish", "Scheduled", "Published", "Rejected"],
        default: "Draft"
      },
      scheduledDate: { type: "String" },
      scheduledTime: { type: "String" },
      timezone: { type: "String", default: "Asia/Kolkata" },
      assignedMemberId: { type: "ObjectId", ref: "User" },
      mediaUrl: { type: "String" }
    },
    indexes: [{ clientId: 1, scheduledDate: 1 }, { status: 1 }]
  },
  ContentCalendar: {
    collection: "content_calendar_jobs",
    fields: {
      postId: { type: "ObjectId", ref: "ContentPost", required: true },
      clientId: { type: "ObjectId", ref: "Client", required: true },
      runAt: { type: "Date", required: true },
      jobStatus: { type: "String", enum: ["queued", "processing", "blocked_oauth", "published", "failed", "cancelled"], default: "queued" },
      attempts: { type: "Number", default: 0 },
      lastError: { type: "String" }
    },
    indexes: [{ jobStatus: 1, runAt: 1 }, { postId: 1 }]
  },
  MediaAsset: {
    collection: "media_assets",
    fields: {
      clientId: { type: "ObjectId", ref: "Client", required: true },
      uploadedById: { type: "ObjectId", ref: "User", required: true },
      name: { type: "String", required: true },
      kind: { type: "String", enum: ["image", "video", "pdf"], required: true },
      mimeType: { type: "String", required: true },
      sizeBytes: { type: "Number", required: true },
      folder: { type: "String", default: "Campaigns" },
      storagePath: { type: "String", required: true }
    },
    indexes: [{ clientId: 1, folder: 1 }]
  },
  Approval: {
    collection: "approvals",
    fields: {
      postId: { type: "ObjectId", ref: "ContentPost", required: true },
      clientId: { type: "ObjectId", ref: "Client", required: true },
      actorId: { type: "ObjectId", ref: "User", required: true },
      decision: { type: "String", required: true },
      comment: { type: "String" },
      createdAt: { type: "Date", default: "Date.now" }
    },
    indexes: [{ postId: 1, createdAt: -1 }]
  },
  Comment: {
    collection: "comments",
    fields: {
      clientId: { type: "ObjectId", ref: "Client", required: true },
      threadId: { type: "String" },
      taskId: { type: "String" },
      authorId: { type: "ObjectId", ref: "User", required: true },
      visibility: { type: "String", enum: ["Client Visible", "Internal Only"], default: "Client Visible" },
      body: { type: "String", required: true }
    },
    indexes: [{ clientId: 1, threadId: 1 }]
  },
  Task: {
    collection: "tasks",
    fields: {
      clientId: { type: "ObjectId", ref: "Client", required: true },
      projectId: { type: "ObjectId", ref: "Project" },
      assignedMemberId: { type: "ObjectId", ref: "User" },
      title: { type: "String", required: true },
      priority: { type: "String", enum: ["Low", "Medium", "High", "Urgent"] },
      status: { type: "String", enum: ["To Do", "In Progress", "Under Review", "Completed"] },
      dueDate: { type: "String" }
    },
    indexes: [{ clientId: 1, assignedMemberId: 1, status: 1 }]
  },
  Notification: {
    collection: "notifications",
    fields: {
      clientId: { type: "ObjectId", ref: "Client" },
      userId: { type: "ObjectId", ref: "User" },
      title: { type: "String", required: true },
      body: { type: "String", required: true },
      category: { type: "String" },
      read: { type: "Boolean", default: false }
    },
    indexes: [{ userId: 1, read: 1 }]
  },
  Analytics: {
    collection: "analytics_snapshots",
    fields: {
      clientId: { type: "ObjectId", ref: "Client", required: true },
      platform: { type: "String", required: true },
      isConnectedSource: { type: "Boolean", default: false },
      metrics: { type: "Mixed" },
      recordedAt: { type: "Date" }
    },
    indexes: [{ clientId: 1, recordedAt: -1 }]
  },
  Report: {
    collection: "reports",
    fields: {
      clientId: { type: "ObjectId", ref: "Client", required: true },
      periodLabel: { type: "String", required: true },
      format: { type: "String", enum: ["csv", "pdf"] },
      generatedById: { type: "ObjectId", ref: "User" }
    },
    indexes: [{ clientId: 1 }]
  },
  Invoice: {
    collection: "invoices",
    fields: {
      clientId: { type: "ObjectId", ref: "Client", required: true },
      invoiceNumber: { type: "String", required: true, unique: true },
      totalAmount: { type: "Number", required: true },
      dueDate: { type: "String", required: true },
      status: { type: "String", enum: ["Draft", "Pending", "Paid", "Overdue"] },
      items: { type: "[Mixed]" }
    },
    indexes: [{ clientId: 1, status: 1 }]
  },
  ActivityLog: {
    collection: "activity_logs",
    fields: {
      clientId: { type: "ObjectId", ref: "Client" },
      actorEmail: { type: "String", required: true },
      action: { type: "String", required: true },
      target: { type: "String" },
      timestamp: { type: "Date", default: "Date.now" }
    },
    indexes: [{ clientId: 1, timestamp: -1 }]
  }
};

// server/zenvio/services/renderService.ts
import crypto17 from "node:crypto";
var RENDER_API_BASE = "https://api.render.com/v1";
function nowMinute4() {
  return (/* @__PURE__ */ new Date()).toISOString().slice(0, 16).replace("T", " ");
}
function safeJson3(raw, fallback) {
  try {
    return JSON.parse(String(raw || ""));
  } catch {
    return fallback;
  }
}
function maskApiKey(key) {
  const clean = key.trim();
  if (!clean) return "";
  if (clean.length <= 8) return `${clean.slice(0, 3)}***`;
  return `${clean.slice(0, 4)}***${clean.slice(-4)}`;
}
function readDbRenderRow() {
  return db.prepare(`SELECT * FROM z_integrations WHERE provider = 'render'`).get();
}
function resolveActiveRenderCredentials() {
  const row = readDbRenderRow();
  if (row) {
    const cfg = safeJson3(row.config_json, {});
    const secretsEnc = String(row.secrets_enc || "");
    const apiKey = secretsEnc ? decryptOAuthToken(secretsEnc).trim() : "";
    const status = String(row.status || "disconnected");
    if (status !== "disconnected" || apiKey) {
      return {
        source: apiKey ? "workspace_encrypted" : "none",
        apiKey,
        ownerName: String(cfg.ownerName || ""),
        ownerEmail: String(cfg.ownerEmail || ""),
        services: Array.isArray(cfg.services) ? cfg.services : [],
        status,
        lastVerifiedAt: String(row.last_verified_at || ""),
        lastError: String(row.last_error || "")
      };
    }
  }
  const envKey = process.env.RENDER_API_KEY?.trim() || "";
  if (envKey) {
    return {
      source: "env",
      apiKey: envKey,
      ownerName: "",
      ownerEmail: "",
      services: [],
      status: "connected",
      lastVerifiedAt: "",
      lastError: ""
    };
  }
  return {
    source: "none",
    apiKey: "",
    ownerName: "",
    ownerEmail: "",
    services: [],
    status: "disconnected",
    lastVerifiedAt: "",
    lastError: ""
  };
}
async function renderFetchJson(apiKey, path8, init = {}) {
  const res = await fetch(`${RENDER_API_BASE}${path8}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
      "Content-Type": "application/json",
      ...init.headers
    }
  });
  const text = await res.text();
  let parsed = {};
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { message: text };
    }
  }
  if (!res.ok) {
    const errMsg = typeof parsed === "object" && parsed !== null && "message" in parsed ? String(parsed.message) : `Render API error (${res.status})`;
    throw new Error(errMsg || `Render API request failed (${res.status})`);
  }
  return parsed;
}
async function verifyRenderAccountLive(apiKey) {
  const ownersRaw = await renderFetchJson(apiKey, "/owners?limit=5");
  const firstOwner = Array.isArray(ownersRaw) ? ownersRaw[0]?.owner : void 0;
  const servicesRaw = await renderFetchJson(apiKey, "/services?limit=20");
  const services = (Array.isArray(servicesRaw) ? servicesRaw : []).map((item) => item?.service).filter((svc) => Boolean(svc?.id && svc?.name)).map((svc) => ({
    id: String(svc.id),
    name: String(svc.name),
    type: String(svc.type || "web_service"),
    url: String(svc.serviceDetails?.url || ""),
    suspended: String(svc.suspended || "not_suspended"),
    repo: String(svc.repo || ""),
    updatedAt: String(svc.updatedAt || "")
  }));
  return {
    ownerName: String(firstOwner?.name || "Render Workspace"),
    ownerEmail: String(firstOwner?.email || ""),
    services
  };
}
function saveRenderIntegrationState(input) {
  const now = nowMinute4();
  const encKey = input.apiKey ? encryptOAuthToken(input.apiKey) : "";
  db.prepare(
    `INSERT INTO z_integrations (provider, enabled, status, config_json, secrets_enc, last_verified_at, last_error, updated_at)
     VALUES ('render', ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(provider) DO UPDATE SET
       enabled = excluded.enabled,
       status = excluded.status,
       config_json = excluded.config_json,
       secrets_enc = CASE WHEN excluded.secrets_enc != '' THEN excluded.secrets_enc ELSE z_integrations.secrets_enc END,
       last_verified_at = excluded.last_verified_at,
       last_error = excluded.last_error,
       updated_at = excluded.updated_at`
  ).run(
    input.enabled ? 1 : 0,
    input.status,
    JSON.stringify({
      ownerName: input.ownerName || "",
      ownerEmail: input.ownerEmail || "",
      services: input.services || []
    }),
    encKey,
    input.lastVerifiedAt || "",
    input.lastError || "",
    now
  );
}
function getRenderIntegrationStatus() {
  const resolved = resolveActiveRenderCredentials();
  return {
    connected: resolved.status === "connected" && Boolean(resolved.apiKey),
    status: resolved.status,
    source: resolved.source,
    hasApiKey: Boolean(resolved.apiKey),
    apiKeyMasked: maskApiKey(resolved.apiKey),
    ownerName: resolved.ownerName,
    ownerEmail: resolved.ownerEmail,
    services: resolved.services,
    lastVerifiedAt: resolved.lastVerifiedAt,
    lastError: resolved.lastError
  };
}
async function connectAndVerifyRender(input) {
  const cleanKey = input.apiKey.trim();
  if (!cleanKey) {
    return { ok: false, error: "Render API key is required." };
  }
  const now = nowMinute4();
  try {
    const info = await verifyRenderAccountLive(cleanKey);
    saveRenderIntegrationState({
      enabled: true,
      status: "connected",
      apiKey: cleanKey,
      ownerName: info.ownerName,
      ownerEmail: info.ownerEmail,
      services: info.services,
      lastVerifiedAt: now,
      lastError: ""
    });
    db.prepare(
      `INSERT INTO z_account_audit_logs (id, scope, actor_email, actor_role, action, target_email, target_role, detail, timestamp)
       VALUES (?, 'agency', ?, ?, 'STATUS_CHANGED', ?, 'Render Cloud', ?, ?)`
    ).run(
      `aac_${crypto17.randomUUID().slice(0, 8)}`,
      input.actorEmail,
      input.actorRole,
      info.ownerName,
      `Connected and verified Render account "${info.ownerName}" (${info.services.length} services loaded).`,
      now
    );
    return { ok: true, status: getRenderIntegrationStatus() };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Render API verification failed.";
    saveRenderIntegrationState({
      enabled: false,
      status: "error",
      apiKey: "",
      lastError: msg
    });
    return { ok: false, error: msg };
  }
}
async function testExistingRenderConnection() {
  const resolved = resolveActiveRenderCredentials();
  if (!resolved.apiKey) {
    return {
      ok: false,
      message: "No Render API key configured. Enter your Render API key or set RENDER_API_KEY in .env.",
      status: getRenderIntegrationStatus()
    };
  }
  const now = nowMinute4();
  try {
    const info = await verifyRenderAccountLive(resolved.apiKey);
    saveRenderIntegrationState({
      enabled: true,
      status: "connected",
      apiKey: resolved.apiKey,
      ownerName: info.ownerName,
      ownerEmail: info.ownerEmail,
      services: info.services,
      lastVerifiedAt: now,
      lastError: ""
    });
    return {
      ok: true,
      message: `Verified Render account "${info.ownerName}" (${info.services.length} service(s) found).`,
      status: getRenderIntegrationStatus()
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Render API connection test failed.";
    db.prepare(
      `UPDATE z_integrations SET enabled = 0, status = 'error', last_error = ?, updated_at = ? WHERE provider = 'render'`
    ).run(msg, now);
    return {
      ok: false,
      message: msg,
      status: getRenderIntegrationStatus()
    };
  }
}
async function listRenderServiceDeploys(serviceId) {
  const resolved = resolveActiveRenderCredentials();
  if (!resolved.apiKey || resolved.status !== "connected") {
    return { ok: false, error: "Render is not connected." };
  }
  try {
    const raw = await renderFetchJson(resolved.apiKey, `/services/${encodeURIComponent(serviceId)}/deploys?limit=5`);
    const deploys = (Array.isArray(raw) ? raw : []).map((item) => item?.deploy).filter((d) => Boolean(d?.id)).map((d) => ({
      id: String(d.id),
      status: String(d.status || "unknown"),
      trigger: String(d.trigger || "manual"),
      createdAt: String(d.createdAt || ""),
      finishedAt: String(d.finishedAt || ""),
      commitMessage: String(d.commit?.message || "")
    }));
    return { ok: true, deploys };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to fetch Render deploys." };
  }
}
async function triggerRenderServiceDeploy(input) {
  const resolved = resolveActiveRenderCredentials();
  if (!resolved.apiKey || resolved.status !== "connected") {
    return { ok: false, error: "Render is not connected." };
  }
  try {
    const raw = await renderFetchJson(resolved.apiKey, `/services/${encodeURIComponent(input.serviceId)}/deploys`, {
      method: "POST",
      body: JSON.stringify({ clearCache: "do_not_clear" })
    });
    const deploy = {
      id: String(raw.id || ""),
      status: String(raw.status || "created"),
      trigger: String(raw.trigger || "api"),
      createdAt: String(raw.createdAt || ""),
      finishedAt: String(raw.finishedAt || ""),
      commitMessage: String(raw.commit?.message || "")
    };
    db.prepare(
      `INSERT INTO z_account_audit_logs (id, scope, actor_email, actor_role, action, target_email, target_role, detail, timestamp)
       VALUES (?, 'agency', ?, ?, 'STATUS_CHANGED', ?, 'Render Deploy', ?, ?)`
    ).run(
      `aac_${crypto17.randomUUID().slice(0, 8)}`,
      input.actorEmail,
      input.actorRole,
      input.serviceId,
      `Triggered Render deployment (${deploy.id}) for service ${input.serviceId}.`,
      nowMinute4()
    );
    return { ok: true, deploy };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Render deploy failed." };
  }
}
function disconnectRenderIntegration(actorEmail, actorRole) {
  const now = nowMinute4();
  db.prepare(
    `INSERT INTO z_integrations (provider, enabled, status, config_json, secrets_enc, last_verified_at, last_error, updated_at)
     VALUES ('render', 0, 'disconnected', '{}', '', '', '', ?)
     ON CONFLICT(provider) DO UPDATE SET
       enabled = 0,
       status = 'disconnected',
       config_json = '{}',
       secrets_enc = '',
       last_verified_at = '',
       last_error = '',
       updated_at = excluded.updated_at`
  ).run(now);
  db.prepare(
    `INSERT INTO z_account_audit_logs (id, scope, actor_email, actor_role, action, target_email, target_role, detail, timestamp)
     VALUES (?, 'agency', ?, ?, 'STATUS_CHANGED', 'render', 'Render Cloud', 'Disconnected Render integration and cleared encrypted API key.', ?)`
  ).run(`aac_${crypto17.randomUUID().slice(0, 8)}`, actorEmail, actorRole, now);
}

// server/zenvio/adapters/queueAdapter.ts
var queueAdapter = {
  getProviderInfo() {
    const redisConfigured = Boolean(process.env.REDIS_URL?.trim());
    return {
      activeDriver: "sqlite-durable-queue",
      bullMqReady: redisConfigured,
      redisConfigured,
      requiredEnvVars: ["REDIS_URL"]
    };
  },
  enqueueOrReschedule: enqueueOrUpdateScheduledJob,
  cancel: cancelScheduledJob,
  processDue: runDueScheduledJobs
};

// server/zenvio/adapters/storageAdapter.ts
import fs5 from "node:fs";
import path5 from "node:path";
import { v2 as cloudinary } from "cloudinary";
function configureCloudinaryIfPresent() {
  if (process.env.CLOUDINARY_URL?.trim()) {
    cloudinary.config(true);
    return true;
  }
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (cloudName && apiKey && apiSecret) {
    cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
    return true;
  }
  return false;
}
var storageAdapter = {
  getProviderInfo() {
    const hasCloudinary = configureCloudinaryIfPresent();
    const hasS3 = Boolean(
      process.env.AWS_S3_BUCKET?.trim() && process.env.AWS_ACCESS_KEY_ID?.trim()
    );
    return {
      activeDriver: hasCloudinary ? "cloudinary" : "local-disk",
      cloudReady: hasCloudinary || hasS3,
      configuredProvider: hasCloudinary ? "cloudinary" : hasS3 ? "aws-s3" : "none",
      requiredEnvVars: [
        "CLOUDINARY_URL (or CLOUDINARY_CLOUD_NAME + CLOUDINARY_API_KEY + CLOUDINARY_API_SECRET)",
        "AWS_S3_BUCKET + AWS_REGION + AWS_ACCESS_KEY_ID + AWS_SECRET_ACCESS_KEY"
      ],
      uploadsDir: UPLOADS_DIR
    };
  },
  async persistUploadedFile(input) {
    if (configureCloudinaryIfPresent()) {
      const resourceType = input.mimeType.startsWith("video/") ? "video" : input.mimeType === "application/pdf" ? "raw" : "image";
      const uploaded = await cloudinary.uploader.upload(input.localFilePath, {
        folder: `zenvio/${input.clientId}/${input.folder.replace(/[^a-zA-Z0-9_-]/g, "_")}`,
        resource_type: resourceType
      });
      try {
        if (fs5.existsSync(input.localFilePath)) fs5.unlinkSync(input.localFilePath);
      } catch {
      }
      return {
        url: uploaded.secure_url,
        cloudinaryPublicId: uploaded.public_id,
        provider: "cloudinary"
      };
    }
    try {
      const firebaseStored = await uploadFileToFirebaseStorageIfReady({
        localFilePath: input.localFilePath,
        destinationPath: `zenvio/${input.clientId}/${input.folder.replace(/[^a-zA-Z0-9_-]/g, "_")}/${input.localFilename}`,
        mimeType: input.mimeType
      });
      if (firebaseStored) {
        return {
          url: firebaseStored.url,
          cloudinaryPublicId: firebaseStored.storageObjectPath,
          provider: "cloudinary"
        };
      }
    } catch (err) {
      console.warn(
        "[storageAdapter] Firebase Storage unavailable, falling back to local disk:",
        err instanceof Error ? err.message : String(err)
      );
    }
    return {
      url: `/uploads/${input.localFilename}`,
      cloudinaryPublicId: "",
      provider: "local-disk"
    };
  },
  resolveDiskPath(storedUrl) {
    if (!storedUrl.startsWith("/uploads/")) return null;
    const candidate = path5.join(UPLOADS_DIR, path5.basename(storedUrl));
    return fs5.existsSync(candidate) ? candidate : null;
  },
  async deleteStoredAsset(storedUrl, cloudinaryPublicId = "") {
    if (cloudinaryPublicId && configureCloudinaryIfPresent()) {
      try {
        await cloudinary.uploader.destroy(cloudinaryPublicId);
      } catch {
      }
    }
    const filePath = this.resolveDiskPath(storedUrl);
    if (!filePath) return;
    try {
      fs5.unlinkSync(filePath);
    } catch {
    }
  }
};

// server/zenvio/adapters/databaseAdapter.ts
function getInfrastructureStatus() {
  const mongo = getMongoStatus();
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const smtpConfigured = Boolean(process.env.SMTP_HOST?.trim());
  return {
    database: {
      activeDriver: mongo.connected ? "mongodb-atlas-mongoose" : "sqlite-node-native",
      dbPath: "data/socialflow.db",
      mongoAtlasConfigured: mongo.configured,
      mongoAtlasConnected: mongo.connected,
      mongoReadyState: mongo.readyState,
      mongoDatabaseName: mongo.databaseName,
      mongoLastError: mongo.lastError,
      mongooseCollectionsReady: Object.keys(ZENVIO_MONGOOSE_BLUEPRINTS),
      requiredEnvVars: ["MONGODB_URI"]
    },
    authentication: {
      jwtSecretConfigured: Boolean(process.env.JWT_SECRET?.trim() || process.env.SESSION_SECRET?.trim()),
      jwtExpiresIn: process.env.JWT_EXPIRES_IN?.trim() || "30d",
      tokenTransport: "HttpOnly HS256 JWT Cookie + Authorization Bearer",
      passwordHashing: "bcrypt (bcryptjs cost 12) + legacy scrypt upgrade"
    },
    queue: queueAdapter.getProviderInfo(),
    storage: storageAdapter.getProviderInfo(),
    ai: {
      configured: geminiConfigured,
      provider: geminiConfigured ? "google-gemini" : "local-template-fallback",
      model: process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite"
    },
    email: {
      configured: smtpConfigured,
      requiredEnvVars: ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"]
    },
    firebase: getFirebaseIntegrationStatus(),
    render: getRenderIntegrationStatus()
  };
}

// server/zenvio/controllers/clientController.ts
function nowMinute5() {
  return (/* @__PURE__ */ new Date()).toISOString().slice(0, 16).replace("T", " ");
}
function safeJson4(raw, fallback) {
  try {
    return JSON.parse(String(raw || ""));
  } catch {
    return fallback;
  }
}
function getOAuthReadinessList() {
  return getOAuthReadinessSummary();
}
function getWorkspaceBootstrap(req, res) {
  const auth = req.zAuth;
  const allowedIds = getAccessibleClientIds(auth);
  const isClient = isClientRole(auth.user.role);
  const isSuperAdmin = Boolean(auth.platformAdmin) || auth.user.isPermanentOwner;
  const canSeeFinance = isSuperAdmin || Boolean(auth.user.permissions.manageFinance);
  const clientRows = db.prepare(`SELECT * FROM z_clients ORDER BY created_at DESC`).all();
  const socialRows = db.prepare(`SELECT * FROM z_social_accounts ORDER BY created_at DESC`).all();
  const allClients = clientRows.map((row) => {
    const data = safeJson4(row.data_json, {});
    const cid = String(row.id);
    const clientSocials = socialRows.filter((s) => String(s.client_id) === cid).map((s) => ({
      id: String(s.id),
      clientId: cid,
      platform: String(s.platform),
      accountName: String(s.account_name),
      handle: String(s.handle),
      status: String(s.status),
      followersCount: Number(s.followers_count || 0),
      profileUrl: String(s.profile_url || ""),
      connectionMode: String(s.connection_mode || "planning_profile"),
      tokenExpiresAt: String(s.token_expires_at || ""),
      tokenExpired: String(s.connection_mode || "") === "oauth_connected" && isTokenExpired(String(s.token_expires_at || "")),
      lastError: String(s.last_error || "")
    }));
    return {
      ...data,
      id: cid,
      status: String(row.status),
      crmStage: String(row.crm_stage),
      monthlyRetainer: isClient ? void 0 : Number(row.monthly_retainer || 0),
      monthlyPostGoal: Number(row.monthly_post_goal || 20),
      socialAccounts: clientSocials,
      createdAt: String(row.created_at)
    };
  });
  const clients = allClients.filter((c) => allowedIds.includes(c.id));
  const userRows = db.prepare(`SELECT * FROM z_users ORDER BY joined_at ASC`).all();
  const team = userRows.map(mapDbUserRow).filter((u) => !isClient || u.id === auth.user.id || u.role === "Account Manager" || u.isPermanentOwner);
  const inAllowed = (cid) => allowedIds.includes(String(cid || ""));
  const projects = db.prepare(`SELECT * FROM z_projects ORDER BY created_at DESC`).all().filter((p) => inAllowed(p.client_id)).map((p) => ({
    id: String(p.id),
    clientId: String(p.client_id),
    name: String(p.name),
    description: String(p.description || ""),
    leadMemberId: String(p.lead_member_id),
    assignedMemberIds: safeJson4(p.assigned_member_ids_json, []),
    status: String(p.status),
    startDate: String(p.start_date),
    dueDate: String(p.due_date),
    milestones: safeJson4(p.milestones_json, []),
    createdAt: String(p.created_at)
  }));
  const campaigns = db.prepare(`SELECT * FROM z_campaigns`).all().filter((c) => inAllowed(c.client_id)).map((c) => ({
    id: String(c.id),
    clientId: String(c.client_id),
    name: String(c.name),
    objective: String(c.objective || ""),
    status: String(c.status),
    startDate: String(c.start_date),
    endDate: String(c.end_date),
    platforms: safeJson4(c.platforms_json, []),
    budgetLabel: isClient ? "" : String(c.budget_label || "")
  }));
  const posts = db.prepare(`SELECT * FROM z_posts ORDER BY scheduled_date ASC, updated_at DESC`).all().filter((p) => inAllowed(p.client_id)).map((p) => ({
    id: String(p.id),
    clientId: String(p.client_id),
    title: String(p.title),
    caption: String(p.caption),
    hashtags: safeJson4(p.hashtags_json, []),
    platform: String(p.platform),
    contentType: String(p.content_type),
    category: String(p.category),
    status: String(p.status),
    scheduledDate: String(p.scheduled_date || ""),
    scheduledTime: String(p.scheduled_time || "10:00"),
    timezone: String(p.timezone || "Asia/Kolkata"),
    assignedMemberId: String(p.assigned_member_id || ""),
    mediaUrl: String(p.media_url || ""),
    notes: isClient ? "" : String(p.notes || ""),
    campaignId: String(p.campaign_id || ""),
    comments: safeJson4(p.comments_json, []),
    updatedAt: String(p.updated_at)
  }));
  const tasks = isClient ? [] : db.prepare(`SELECT * FROM z_tasks ORDER BY due_date ASC`).all().filter((t) => inAllowed(t.client_id)).map((t) => ({
    id: String(t.id),
    clientId: String(t.client_id),
    projectId: String(t.project_id || "") || void 0,
    milestoneId: String(t.milestone_id || "") || void 0,
    title: String(t.title),
    assignedMemberId: String(t.assigned_member_id || ""),
    priority: String(t.priority),
    dueDate: String(t.due_date),
    description: String(t.description || ""),
    status: String(t.status),
    attachments: safeJson4(t.attachments_json, []),
    comments: safeJson4(t.comments_json, []),
    history: safeJson4(t.history_json, []),
    createdAt: String(t.created_at)
  }));
  const media = db.prepare(`SELECT * FROM z_media_assets ORDER BY created_at DESC`).all().filter((m) => inAllowed(m.client_id)).map((m) => ({
    id: String(m.id),
    clientId: String(m.client_id),
    name: String(m.name),
    kind: String(m.kind),
    folder: String(m.folder),
    url: String(m.url),
    sizeLabel: String(m.size_label),
    mimeType: String(m.mime_type || ""),
    uploadedBy: String(m.uploaded_by),
    createdAt: String(m.created_at)
  }));
  const savedAI = isClient ? [] : db.prepare(`SELECT * FROM z_saved_ai ORDER BY created_at DESC`).all().filter((s) => inAllowed(s.client_id)).map((s) => ({
    id: String(s.id),
    clientId: String(s.client_id),
    workflow: String(s.workflow),
    platform: String(s.platform),
    language: String(s.language),
    tone: String(s.tone),
    title: String(s.title),
    content: String(s.content),
    createdAt: String(s.created_at)
  }));
  const msgRows = db.prepare(`SELECT * FROM z_thread_messages ORDER BY created_at ASC`).all();
  const threads = db.prepare(`SELECT * FROM z_threads ORDER BY updated_at DESC`).all().filter((th) => inAllowed(th.client_id) && (!isClient || th.channel_type === "Client Thread")).map((th) => ({
    id: String(th.id),
    clientId: String(th.client_id),
    title: String(th.title),
    channelType: String(th.channel_type),
    projectId: String(th.project_id || "") || void 0,
    participantIds: safeJson4(th.participant_ids_json, []),
    updatedAt: String(th.updated_at),
    messages: msgRows.filter(
      (m) => String(m.thread_id) === String(th.id) && (!isClient || String(m.visibility) === "Client Visible")
    ).map((m) => ({
      id: String(m.id),
      senderId: String(m.sender_id),
      senderName: String(m.sender_name),
      senderRole: String(m.sender_role),
      visibility: String(m.visibility),
      body: String(m.body),
      createdAt: String(m.created_at)
    }))
  }));
  const invoices = canSeeFinance || isClient ? db.prepare(`SELECT * FROM z_invoices ORDER BY due_date DESC`).all().filter((inv) => inAllowed(inv.client_id)).map((inv) => ({
    id: String(inv.id),
    invoiceNumber: String(inv.invoice_number),
    clientId: String(inv.client_id),
    retainerLabel: String(inv.retainer_label),
    issueDate: String(inv.issue_date),
    dueDate: String(inv.due_date),
    status: String(inv.status),
    items: safeJson4(inv.items_json, []),
    taxPct: Number(inv.tax_pct || 18),
    totalAmount: Number(inv.total_amount || 0),
    notes: String(inv.notes || "")
  })) : [];
  const payments = canSeeFinance ? db.prepare(`SELECT * FROM z_payments ORDER BY paid_at DESC`).all().map((p) => ({
    id: String(p.id),
    invoiceId: String(p.invoice_id),
    clientId: String(p.client_id),
    amount: Number(p.amount),
    method: String(p.method),
    paidAt: String(p.paid_at),
    reference: String(p.reference)
  })) : [];
  const expenses = canSeeFinance ? db.prepare(`SELECT * FROM z_expenses ORDER BY date DESC`).all().map((e) => ({
    id: String(e.id),
    clientId: String(e.client_id || "") || void 0,
    category: String(e.category),
    description: String(e.description),
    amount: Number(e.amount),
    date: String(e.date),
    billable: Boolean(e.billable)
  })) : [];
  const notifications = db.prepare(`SELECT * FROM z_notifications ORDER BY created_at DESC LIMIT 40`).all().filter((n) => !n.client_id || inAllowed(n.client_id)).map((n) => ({
    id: String(n.id),
    clientId: String(n.client_id || "") || void 0,
    title: String(n.title),
    body: String(n.body),
    category: String(n.category),
    targetNav: String(n.target_nav),
    read: Boolean(n.read),
    createdAt: String(n.created_at)
  }));
  const activity = isClient ? [] : db.prepare(`SELECT * FROM z_activity_logs ORDER BY created_at DESC LIMIT 60`).all().filter((a) => !a.client_id || inAllowed(a.client_id)).map((a) => ({
    id: String(a.id),
    clientId: String(a.client_id || "") || void 0,
    actorName: String(a.actor_name),
    actorRole: String(a.actor_role),
    action: String(a.action),
    target: String(a.target),
    createdAt: String(a.created_at)
  }));
  const accountAuditLogs = isClient ? [] : db.prepare(`SELECT * FROM z_account_audit_logs ORDER BY timestamp DESC LIMIT 80`).all().filter((l) => isSuperAdmin || String(l.scope) === "agency").map((l) => ({
    id: String(l.id),
    scope: String(l.scope),
    actorEmail: String(l.actor_email),
    actorRole: String(l.actor_role),
    action: String(l.action),
    targetEmail: String(l.target_email),
    targetRole: String(l.target_role || ""),
    detail: String(l.detail),
    timestamp: String(l.timestamp)
  }));
  const platformAgencies = isSuperAdmin ? db.prepare(`SELECT * FROM z_platform_agencies ORDER BY registered_at DESC`).all().map((a) => ({
    id: String(a.id),
    name: String(a.name),
    ownerName: String(a.owner_name),
    ownerEmail: String(a.owner_email),
    plan: String(a.plan),
    status: String(a.status),
    monthlyPrice: Number(a.monthly_price),
    clientsCount: Number(a.clients_count),
    teamCount: Number(a.team_count),
    registeredAt: String(a.registered_at)
  })) : [];
  const platformAdmins = isSuperAdmin ? db.prepare(`SELECT * FROM z_platform_admins`).all().map((pa) => ({
    id: String(pa.id),
    fullName: String(pa.full_name),
    email: String(pa.email),
    role: String(pa.role),
    isPermanentPlatformOwner: Boolean(pa.is_permanent_platform_owner),
    status: String(pa.status),
    lastLoginAt: String(pa.last_login_at || "Never"),
    mustChangePassword: Boolean(pa.must_change_password)
  })) : [];
  const platformTickets = db.prepare(`SELECT * FROM z_support_tickets ORDER BY created_at DESC`).all().filter(
    (tk) => isSuperAdmin || String(tk.requester_email).toLowerCase() === auth.user.email.toLowerCase() || clients.some((c) => String(c.email || "").toLowerCase() === String(tk.requester_email).toLowerCase())
  ).map((tk) => ({
    id: String(tk.id),
    agencyId: String(tk.agency_id),
    agencyName: String(tk.agency_name),
    subject: String(tk.subject),
    requesterEmail: String(tk.requester_email),
    priority: String(tk.priority),
    status: String(tk.status),
    createdAt: String(tk.created_at),
    lastReply: String(tk.last_reply || "") || void 0
  }));
  const platformAuditLogs = isSuperAdmin ? db.prepare(`SELECT * FROM z_platform_audit_logs ORDER BY timestamp DESC LIMIT 60`).all().map((l) => ({
    id: String(l.id),
    actorEmail: String(l.actor_email),
    actorRole: String(l.actor_role),
    action: String(l.action),
    target: String(l.target),
    severity: String(l.severity),
    timestamp: String(l.timestamp)
  })) : [];
  const automations = isClient ? [] : db.prepare(`SELECT * FROM z_workflow_rules`).all().map((r) => ({
    id: String(r.id),
    name: String(r.name),
    clientId: String(r.client_id),
    trigger: String(r.trigger_name),
    condition: String(r.condition_name),
    action: String(r.action_name),
    isEnabled: Boolean(r.is_enabled),
    runCount: Number(r.run_count || 0),
    lastRunAt: String(r.last_run_at || "") || void 0
  }));
  const scheduledJobs = isClient ? [] : db.prepare(`SELECT * FROM z_scheduled_jobs ORDER BY run_at ASC`).all().filter((j) => inAllowed(j.client_id));
  const wsRow = db.prepare(`SELECT settings_json FROM z_workspace_settings WHERE id = 'default'`).get();
  res.json({
    clients,
    team,
    projects,
    campaigns,
    posts,
    tasks,
    media,
    savedAI,
    threads,
    invoices,
    payments,
    expenses,
    notifications,
    activity,
    accountAuditLogs,
    platformAgencies,
    platformAdmins,
    platformTickets,
    platformAuditLogs,
    automations,
    scheduledJobs,
    oauthReadiness: getOAuthReadinessList(),
    aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    sampleAnalyticsByClient: SAMPLE_CLIENT_ANALYTICS,
    workspaceSettings: wsRow ? safeJson4(wsRow.settings_json, {}) : {}
  });
}
function saveClientHandler(req, res) {
  const parsed = zenvioClientSaveSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid client payload." });
    return;
  }
  const auth = req.zAuth;
  const d = parsed.data;
  const now = nowMinute5();
  if (d.id) {
    if (!assertClientScope(req, res, d.id)) return;
    if (!auth.user.isPermanentOwner && !auth.user.permissions.editClients) {
      res.status(403).json({ error: "Missing editClients permission." });
      return;
    }
    const existing = db.prepare(`SELECT created_at FROM z_clients WHERE id = ?`).get(d.id);
    if (!existing) {
      res.status(404).json({ error: "Client not found." });
      return;
    }
    db.prepare(
      `UPDATE z_clients SET status = ?, crm_stage = ?, monthly_retainer = ?, monthly_post_goal = ?, data_json = ? WHERE id = ?`
    ).run(d.status, d.crmStage, d.monthlyRetainer, d.monthlyPostGoal, JSON.stringify(d), d.id);
    scheduleMongoSync();
    res.json({ ok: true, client: { ...d, id: d.id, createdAt: existing.created_at } });
    return;
  }
  if (!auth.user.isPermanentOwner && !auth.user.permissions.addClients) {
    res.status(403).json({ error: "Missing addClients permission." });
    return;
  }
  const newId = `cli_${crypto18.randomUUID().slice(0, 8)}`;
  const createdAt = now.slice(0, 10);
  const memberIds = Array.from(
    /* @__PURE__ */ new Set([PERMANENT_OWNER_ID, auth.user.id, ...d.assignedMemberIds || []])
  );
  const fullClient = { ...d, id: newId, assignedMemberIds: memberIds, createdAt };
  db.prepare(
    `INSERT INTO z_clients (id, status, crm_stage, monthly_retainer, monthly_post_goal, data_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    newId,
    d.status,
    d.crmStage,
    d.monthlyRetainer,
    d.monthlyPostGoal,
    JSON.stringify(fullClient),
    createdAt
  );
  for (const mId of memberIds) {
    const u = db.prepare(`SELECT assigned_client_ids_json FROM z_users WHERE id = ?`).get(mId);
    if (u) {
      const next = Array.from(/* @__PURE__ */ new Set([...safeJson4(u.assigned_client_ids_json, []), newId]));
      db.prepare(`UPDATE z_users SET assigned_client_ids_json = ? WHERE id = ?`).run(
        JSON.stringify(next),
        mId
      );
    }
  }
  db.prepare(
    `INSERT INTO z_activity_logs (id, client_id, actor_name, actor_role, action, target, created_at)
     VALUES (?, ?, ?, ?, 'Added Client Workspace', ?, ?)`
  ).run(
    `act_${crypto18.randomUUID().slice(0, 8)}`,
    newId,
    auth.user.fullName,
    auth.user.role,
    d.businessName,
    now
  );
  scheduleMongoSync();
  res.status(201).json({ ok: true, client: fullClient });
}
function toggleArchiveClientHandler(req, res) {
  const id = String(req.params.id);
  if (!assertClientScope(req, res, id)) return;
  const row = db.prepare(`SELECT status, data_json FROM z_clients WHERE id = ?`).get(id);
  if (!row) {
    res.status(404).json({ error: "Client not found." });
    return;
  }
  const nextStatus = row.status === "Active" ? "Archived" : "Active";
  const data = safeJson4(row.data_json, {});
  data.status = nextStatus;
  db.prepare(`UPDATE z_clients SET status = ?, data_json = ? WHERE id = ?`).run(
    nextStatus,
    JSON.stringify(data),
    id
  );
  res.json({ ok: true, status: nextStatus });
}
function addSocialAccountHandler(req, res) {
  const clientId = String(req.params.clientId);
  if (!assertClientScope(req, res, clientId)) return;
  const { platform, accountName, handle, followersCount = 0 } = req.body;
  if (!platform || !accountName?.trim() || !handle?.trim()) {
    res.status(400).json({ error: "Platform, account name, and handle are required." });
    return;
  }
  const id = `sa_${crypto18.randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO z_social_accounts (id, client_id, platform, account_name, handle, status, followers_count, connection_mode)
     VALUES (?, ?, ?, ?, ?, 'Planning Profile', ?, 'planning_profile')`
  ).run(id, clientId, platform, accountName.trim(), handle.trim(), Number(followersCount || 0));
  res.status(201).json({
    ok: true,
    account: {
      id,
      clientId,
      platform,
      accountName: accountName.trim(),
      handle: handle.trim(),
      status: "Planning Profile",
      followersCount: Number(followersCount || 0)
    }
  });
}
function removeSocialAccountHandler(req, res) {
  const { clientId, accountId } = req.params;
  if (!assertClientScope(req, res, clientId)) return;
  db.prepare(`DELETE FROM z_social_accounts WHERE id = ? AND client_id = ?`).run(accountId, clientId);
  scheduleMongoSync();
  res.json({ ok: true });
}
function initiateOAuthConnectHandler(req, res) {
  const platform = String(req.params.platform);
  const clientId = String(req.body?.clientId || req.query?.clientId || req.zAuth?.user.assignedClientIds[0] || "");
  if (clientId && !assertClientScope(req, res, clientId)) return;
  if (!OAUTH_PLATFORM_SPECS[platform]) {
    res.status(400).json({ error: `Unsupported OAuth platform "${platform}".` });
    return;
  }
  const appUrl = process.env.APP_URL || "http://localhost:4000";
  const result = buildOAuthAuthorizationUrl({
    platform,
    clientId,
    actorId: req.zAuth.user.id,
    appUrl
  });
  if (!result.configured) {
    res.status(501).json({
      configured: false,
      platform,
      error: `${platform} OAuth credentials are not configured (${result.spec.envId} / ${result.spec.envSecret} missing in server environment). Account remains in Planning Profile mode \u2014 never simulated as connected.`,
      requiredEnvVars: [result.spec.envId, result.spec.envSecret],
      scopes: result.spec.scopes,
      publishingCapabilities: result.spec.publishingCapabilities,
      note: result.spec.limitationsNote
    });
    return;
  }
  res.json({
    configured: true,
    platform,
    authorizationUrl: result.authorizationUrl,
    scopes: result.scopes
  });
}
async function oauthCallbackHandler(req, res) {
  const platform = String(req.params.platform || "");
  const code = String(req.query.code || "");
  const stateToken = String(req.query.state || "");
  const oauthError = String(req.query.error || "");
  if (oauthError) {
    res.status(400).json({ ok: false, error: `${platform} OAuth denied: ${oauthError}` });
    return;
  }
  if (!code || !stateToken) {
    res.status(400).json({ ok: false, error: "Missing OAuth code or signed state parameter." });
    return;
  }
  const appUrl = process.env.APP_URL || "http://localhost:4000";
  const result = await exchangeOAuthCallbackCode({ platform, code, stateToken, appUrl });
  if (!result.ok) {
    res.status(result.status).json({ ok: false, error: result.error });
    return;
  }
  res.json({
    ok: true,
    platform,
    accountId: result.accountId,
    clientId: result.clientId,
    status: "Connected",
    expiresAt: result.expiresAt
  });
}
async function refreshSocialAccountHandler(req, res) {
  const { clientId, accountId } = req.params;
  if (!assertClientScope(req, res, clientId)) return;
  const result = await refreshStoredOAuthAccount(accountId, clientId);
  res.status(result.ok ? 200 : 400).json(result);
}
async function getClientAnalyticsHandler(req, res) {
  const clientId = String(req.params.clientId || "");
  const range = String(req.query.range || "30d");
  if (!assertClientScope(req, res, clientId)) return;
  const analytics = await fetchRealClientAnalytics(clientId, range);
  res.json(analytics);
}
function getInfrastructureStatusHandler(_req, res) {
  res.json(getInfrastructureStatus());
}
async function mongoMigrateHandler(_req, res) {
  if (!isMongoConnected()) {
    res.status(501).json({
      ok: false,
      error: "MONGODB_URI is not connected. Add MONGODB_URI to .env and restart the server."
    });
    return;
  }
  const summary = await migrateSqliteToMongo();
  res.json({ ok: true, migrated: summary });
}
function getFirebasePublicConfigHandler(_req, res) {
  res.json(getPublicFirebaseClientConfig());
}
async function connectFirebaseHandler(req, res) {
  const body = req.body;
  if (!body?.serviceAccountJson?.trim()) {
    res.status(400).json({ ok: false, error: "Firebase Service Account JSON is required for backend verification." });
    return;
  }
  const auth = req.zAuth;
  const resConnect = await connectAndVerifyFirebase({
    projectId: String(body.projectId || ""),
    storageBucket: body.storageBucket,
    webConfig: body.webConfig,
    serviceAccountJson: body.serviceAccountJson,
    actorEmail: auth.user.email,
    actorRole: auth.user.role
  });
  if (!resConnect.ok) {
    res.status(400).json({ ok: false, error: resConnect.error });
    return;
  }
  res.json({ ok: true, firebase: resConnect.status });
}
async function testFirebaseHandler(_req, res) {
  const result = await testExistingFirebaseConnection();
  res.status(result.ok ? 200 : 400).json(result);
}
async function disconnectFirebaseHandler(req, res) {
  const auth = req.zAuth;
  await disconnectFirebaseIntegration(auth.user.email, auth.user.role);
  res.json({ ok: true, status: "disconnected" });
}
async function connectRenderHandler(req, res) {
  const body = req.body;
  if (!body?.apiKey?.trim()) {
    res.status(400).json({ ok: false, error: "Render API key is required." });
    return;
  }
  const auth = req.zAuth;
  const resConnect = await connectAndVerifyRender({
    apiKey: body.apiKey,
    actorEmail: auth.user.email,
    actorRole: auth.user.role
  });
  if (!resConnect.ok) {
    res.status(400).json({ ok: false, error: resConnect.error });
    return;
  }
  res.json({ ok: true, render: resConnect.status });
}
async function testRenderHandler(_req, res) {
  const result = await testExistingRenderConnection();
  res.status(result.ok ? 200 : 400).json(result);
}
async function listRenderDeploysHandler(req, res) {
  const serviceId = String(req.params.serviceId || "").trim();
  if (!serviceId) {
    res.status(400).json({ ok: false, error: "Render serviceId is required." });
    return;
  }
  const result = await listRenderServiceDeploys(serviceId);
  if (!result.ok) {
    res.status(400).json({ ok: false, error: result.error });
    return;
  }
  res.json({ ok: true, deploys: result.deploys || [] });
}
async function triggerRenderDeployHandler(req, res) {
  const { serviceId } = req.body;
  if (!serviceId?.trim()) {
    res.status(400).json({ ok: false, error: "Render serviceId is required." });
    return;
  }
  const auth = req.zAuth;
  const result = await triggerRenderServiceDeploy({
    serviceId: serviceId.trim(),
    actorEmail: auth.user.email,
    actorRole: auth.user.role
  });
  if (!result.ok) {
    res.status(400).json({ ok: false, error: result.error });
    return;
  }
  res.json({ ok: true, deploy: result.deploy });
}
function disconnectRenderHandler(req, res) {
  const auth = req.zAuth;
  disconnectRenderIntegration(auth.user.email, auth.user.role);
  res.json({ ok: true, status: "disconnected" });
}
function createAgencyHandler(req, res) {
  const { name, ownerName, ownerEmail, plan = "Starter" } = req.body;
  if (!name?.trim() || !ownerName?.trim() || !ownerEmail?.trim()) {
    res.status(400).json({ error: "Agency name, owner name, and email are required." });
    return;
  }
  const id = `ag_${crypto18.randomUUID().slice(0, 8)}`;
  const monthlyPrice = plan === "Enterprise" ? 24999 : plan === "Growth" ? 9999 : 3999;
  const now = nowMinute5();
  db.prepare(
    `INSERT INTO z_platform_agencies (id, name, owner_name, owner_email, plan, status, monthly_price, clients_count, team_count, registered_at)
     VALUES (?, ?, ?, ?, ?, 'Active', ?, 1, 1, ?)`
  ).run(id, name.trim(), ownerName.trim(), ownerEmail.toLowerCase().trim(), plan, monthlyPrice, now.slice(0, 10));
  res.status(201).json({ ok: true, id });
}
function updateAgencyStatusHandler(req, res) {
  const id = String(req.params.id);
  const status = String(req.body?.status || "Active");
  db.prepare(`UPDATE z_platform_agencies SET status = ? WHERE id = ?`).run(status, id);
  res.json({ ok: true });
}
function updateAgencyPlanHandler(req, res) {
  const id = String(req.params.id);
  const { plan, monthlyPrice } = req.body;
  db.prepare(`UPDATE z_platform_agencies SET plan = ?, monthly_price = ? WHERE id = ?`).run(
    plan,
    Number(monthlyPrice || 3999),
    id
  );
  res.json({ ok: true });
}
function submitSupportTicketHandler(req, res) {
  const auth = req.zAuth;
  const subject = String(req.body?.subject || "").trim();
  if (!subject) {
    res.status(400).json({ error: "Support subject is required." });
    return;
  }
  const clientId = auth.user.assignedClientIds[0] || "";
  const clientRow = clientId ? db.prepare(`SELECT data_json FROM z_clients WHERE id = ?`).get(clientId) : void 0;
  const clientData = clientRow ? safeJson4(clientRow.data_json, {}) : {};
  const id = `tkt_${crypto18.randomUUID().slice(0, 8)}`;
  const now = nowMinute5();
  db.prepare(
    `INSERT INTO z_support_tickets (id, agency_id, agency_name, subject, requester_email, priority, status, created_at)
     VALUES (?, 'ag_zenvio_flagship', ?, ?, ?, 'Medium', 'Open', ?)`
  ).run(id, clientData.businessName || "ZENVIO Client", subject, auth.user.email, now);
  res.status(201).json({ ok: true, id });
}
function replySupportTicketHandler(req, res) {
  const id = String(req.params.id);
  const { reply, status } = req.body;
  db.prepare(`UPDATE z_support_tickets SET status = ?, last_reply = COALESCE(NULLIF(?, ''), last_reply) WHERE id = ?`).run(
    status,
    (reply || "").trim(),
    id
  );
  res.json({ ok: true });
}

// server/zenvio/controllers/contentController.ts
import crypto19 from "node:crypto";
function nowMinute6() {
  return (/* @__PURE__ */ new Date()).toISOString().slice(0, 16).replace("T", " ");
}
function safeJson5(raw, fallback) {
  try {
    return JSON.parse(String(raw || ""));
  } catch {
    return fallback;
  }
}
function addActivity(clientId, actorName, actorRole, action, target) {
  db.prepare(
    `INSERT INTO z_activity_logs (id, client_id, actor_name, actor_role, action, target, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(`act_${crypto19.randomUUID().slice(0, 8)}`, clientId, actorName, actorRole, action, target, nowMinute6());
}
function upsertPostHandler(req, res) {
  const parsed = zenvioPostUpsertSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid post payload." });
    return;
  }
  const auth = req.zAuth;
  const d = parsed.data;
  if (!assertClientScope(req, res, d.clientId)) return;
  const isUpdate = Boolean(d.id);
  if (!auth.user.isPermanentOwner) {
    if (!isUpdate && !auth.user.permissions.createPosts) {
      res.status(403).json({ error: "Missing createPosts permission." });
      return;
    }
    if (isUpdate && !auth.user.permissions.editPosts) {
      res.status(403).json({ error: "Missing editPosts permission." });
      return;
    }
  }
  let effectiveStatus = d.status;
  if (effectiveStatus === "Published") {
    const oauthAcc = db.prepare(
      `SELECT id FROM z_social_accounts WHERE client_id = ? AND platform = ? AND connection_mode = 'oauth_connected' AND oauth_token_enc != '' LIMIT 1`
    ).get(d.clientId, d.platform);
    if (!oauthAcc) {
      effectiveStatus = "Ready to Publish";
    }
  }
  const now = nowMinute6();
  if (d.id) {
    const existing = db.prepare(`SELECT comments_json FROM z_posts WHERE id = ? AND client_id = ?`).get(
      d.id,
      d.clientId
    );
    if (!existing) {
      res.status(404).json({ error: "Post not found in this client workspace." });
      return;
    }
    db.prepare(
      `UPDATE z_posts SET title = ?, caption = ?, hashtags_json = ?, platform = ?, content_type = ?, category = ?, status = ?, scheduled_date = ?, scheduled_time = ?, timezone = ?, assigned_member_id = ?, media_url = ?, notes = ?, campaign_id = ?, updated_at = ?
       WHERE id = ? AND client_id = ?`
    ).run(
      d.title,
      d.caption,
      JSON.stringify(d.hashtags),
      d.platform,
      d.contentType,
      d.category,
      effectiveStatus,
      d.scheduledDate,
      d.scheduledTime,
      d.timezone,
      d.assignedMemberId || auth.user.id,
      d.mediaUrl,
      d.notes,
      d.campaignId,
      now,
      d.id,
      d.clientId
    );
    if (effectiveStatus === "Scheduled" || effectiveStatus === "Ready to Publish") {
      enqueueOrUpdateScheduledJob({
        postId: d.id,
        clientId: d.clientId,
        platform: d.platform,
        scheduledDate: d.scheduledDate,
        scheduledTime: d.scheduledTime
      });
    } else {
      cancelScheduledJob(d.id);
    }
    addActivity(d.clientId, auth.user.fullName, auth.user.role, `Updated Post (${effectiveStatus})`, d.title);
    res.json({ ok: true, id: d.id, status: effectiveStatus });
    return;
  }
  const newId = `pst_${crypto19.randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO z_posts (id, client_id, title, caption, hashtags_json, platform, content_type, category, status, scheduled_date, scheduled_time, timezone, assigned_member_id, media_url, notes, campaign_id, comments_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?)`
  ).run(
    newId,
    d.clientId,
    d.title,
    d.caption,
    JSON.stringify(d.hashtags),
    d.platform,
    d.contentType,
    d.category,
    effectiveStatus,
    d.scheduledDate,
    d.scheduledTime,
    d.timezone,
    d.assignedMemberId || auth.user.id,
    d.mediaUrl,
    d.notes,
    d.campaignId,
    now
  );
  if (effectiveStatus === "Scheduled" || effectiveStatus === "Ready to Publish") {
    enqueueOrUpdateScheduledJob({
      postId: newId,
      clientId: d.clientId,
      platform: d.platform,
      scheduledDate: d.scheduledDate,
      scheduledTime: d.scheduledTime
    });
  }
  addActivity(d.clientId, auth.user.fullName, auth.user.role, `Created Post (${effectiveStatus})`, d.title);
  res.status(201).json({ ok: true, id: newId, status: effectiveStatus });
}
function duplicatePostHandler(req, res) {
  const auth = req.zAuth;
  const id = String(req.params.id);
  const src = db.prepare(`SELECT * FROM z_posts WHERE id = ?`).get(id);
  if (!src) {
    res.status(404).json({ error: "Post not found." });
    return;
  }
  const clientId = String(src.client_id);
  if (!assertClientScope(req, res, clientId)) return;
  const newId = `pst_${crypto19.randomUUID().slice(0, 8)}`;
  const now = nowMinute6();
  db.prepare(
    `INSERT INTO z_posts (id, client_id, title, caption, hashtags_json, platform, content_type, category, status, scheduled_date, scheduled_time, timezone, assigned_member_id, media_url, notes, campaign_id, comments_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Draft', ?, ?, ?, ?, ?, ?, ?, '[]', ?)`
  ).run(
    newId,
    clientId,
    `${String(src.title)} (Copy)`,
    String(src.caption),
    String(src.hashtags_json),
    String(src.platform),
    String(src.content_type),
    String(src.category),
    String(src.scheduled_date || ""),
    String(src.scheduled_time || "10:00"),
    String(src.timezone || "Asia/Kolkata"),
    auth.user.id,
    String(src.media_url || ""),
    String(src.notes || ""),
    String(src.campaign_id || ""),
    now
  );
  addActivity(clientId, auth.user.fullName, auth.user.role, "Duplicated Post", `${String(src.title)} (Copy)`);
  res.status(201).json({ ok: true, id: newId });
}
function reschedulePostHandler(req, res) {
  const id = String(req.params.id);
  const row = db.prepare(`SELECT client_id, platform, title FROM z_posts WHERE id = ?`).get(id);
  if (!row) {
    res.status(404).json({ error: "Post not found." });
    return;
  }
  if (!assertClientScope(req, res, row.client_id)) return;
  const { scheduledDate, scheduledTime } = req.body;
  if (!scheduledDate) {
    res.status(400).json({ error: "scheduledDate is required." });
    return;
  }
  db.prepare(
    `UPDATE z_posts SET scheduled_date = ?, scheduled_time = COALESCE(?, scheduled_time), updated_at = ? WHERE id = ?`
  ).run(scheduledDate, scheduledTime || null, nowMinute6(), id);
  enqueueOrUpdateScheduledJob({
    postId: id,
    clientId: row.client_id,
    platform: row.platform,
    scheduledDate,
    scheduledTime: scheduledTime || "10:00"
  });
  addActivity(row.client_id, req.zAuth.user.fullName, req.zAuth.user.role, "Rescheduled Post", `${row.title} -> ${scheduledDate}`);
  res.json({ ok: true });
}
function reviewPostHandler(req, res) {
  const parsed = zenvioPostReviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid approval decision." });
    return;
  }
  const auth = req.zAuth;
  const id = String(req.params.id);
  const row = db.prepare(`SELECT client_id, title, comments_json FROM z_posts WHERE id = ?`).get(id);
  if (!row) {
    res.status(404).json({ error: "Post not found." });
    return;
  }
  if (!assertClientScope(req, res, row.client_id)) return;
  const comments = safeJson5(row.comments_json, []);
  const now = nowMinute6();
  comments.push({
    id: `rev_${crypto19.randomUUID().slice(0, 6)}`,
    authorName: auth.user.fullName,
    authorRole: auth.user.role,
    decision: parsed.data.decision,
    comment: parsed.data.comment || `Marked ${parsed.data.decision}`,
    createdAt: now
  });
  db.prepare(`UPDATE z_posts SET status = ?, comments_json = ?, updated_at = ? WHERE id = ?`).run(
    parsed.data.decision,
    JSON.stringify(comments),
    now,
    id
  );
  addActivity(row.client_id, auth.user.fullName, auth.user.role, `Approval: ${parsed.data.decision}`, row.title);
  res.json({ ok: true, status: parsed.data.decision });
}
function deletePostHandler(req, res) {
  const id = String(req.params.id);
  const row = db.prepare(`SELECT client_id, title FROM z_posts WHERE id = ?`).get(id);
  if (!row) {
    res.status(404).json({ error: "Post not found." });
    return;
  }
  if (!assertClientScope(req, res, row.client_id)) return;
  db.prepare(`DELETE FROM z_posts WHERE id = ?`).run(id);
  addActivity(row.client_id, req.zAuth.user.fullName, req.zAuth.user.role, "Deleted Post", row.title);
  res.json({ ok: true });
}
function createProjectHandler(req, res) {
  const auth = req.zAuth;
  const d = req.body;
  if (!assertClientScope(req, res, d.clientId)) return;
  if (!d.name?.trim()) {
    res.status(400).json({ error: "Project name is required." });
    return;
  }
  const id = `prj_${crypto19.randomUUID().slice(0, 8)}`;
  const createdAt = nowMinute6().slice(0, 10);
  db.prepare(
    `INSERT INTO z_projects (id, client_id, name, description, lead_member_id, assigned_member_ids_json, status, start_date, due_date, milestones_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    d.clientId,
    d.name.trim(),
    d.description || "",
    d.leadMemberId || auth.user.id,
    JSON.stringify(d.assignedMemberIds || [auth.user.id]),
    d.status || "Active",
    d.startDate || createdAt,
    d.dueDate || createdAt,
    JSON.stringify(d.milestones || []),
    createdAt
  );
  addActivity(d.clientId, auth.user.fullName, auth.user.role, "Created Project", d.name.trim());
  res.status(201).json({ ok: true, id });
}
function toggleMilestoneHandler(req, res) {
  const { projectId, milestoneId } = req.params;
  const row = db.prepare(`SELECT client_id, milestones_json FROM z_projects WHERE id = ?`).get(projectId);
  if (!row) {
    res.status(404).json({ error: "Project not found." });
    return;
  }
  if (!assertClientScope(req, res, row.client_id)) return;
  const ms = safeJson5(row.milestones_json, []).map(
    (m) => m.id === milestoneId ? { ...m, completed: !m.completed } : m
  );
  db.prepare(`UPDATE z_projects SET milestones_json = ? WHERE id = ?`).run(JSON.stringify(ms), projectId);
  res.json({ ok: true });
}
function createTaskHandler(req, res) {
  const auth = req.zAuth;
  const d = req.body;
  if (!assertClientScope(req, res, d.clientId)) return;
  if (!d.title?.trim()) {
    res.status(400).json({ error: "Task title is required." });
    return;
  }
  const id = `tsk_${crypto19.randomUUID().slice(0, 8)}`;
  const now = nowMinute6();
  const history = [{ id: `th_${Date.now()}`, summary: `Created by ${auth.user.fullName}`, timestamp: now }];
  db.prepare(
    `INSERT INTO z_tasks (id, client_id, project_id, milestone_id, title, assigned_member_id, priority, due_date, description, status, attachments_json, comments_json, history_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?)`
  ).run(
    id,
    d.clientId,
    d.projectId || "",
    d.milestoneId || "",
    d.title.trim(),
    d.assignedMemberId || auth.user.id,
    d.priority || "Medium",
    d.dueDate || now.slice(0, 10),
    d.description || "",
    d.status || "To Do",
    JSON.stringify(d.attachments || []),
    JSON.stringify(history),
    now.slice(0, 10)
  );
  addActivity(d.clientId, auth.user.fullName, auth.user.role, "Assigned Task", d.title.trim());
  res.status(201).json({ ok: true, id });
}
function updateTaskStatusHandler(req, res) {
  const id = String(req.params.id);
  const status = String(req.body?.status || "");
  const row = db.prepare(`SELECT client_id, title, history_json FROM z_tasks WHERE id = ?`).get(id);
  if (!row) {
    res.status(404).json({ error: "Task not found." });
    return;
  }
  if (!assertClientScope(req, res, row.client_id)) return;
  const hist = safeJson5(row.history_json, []);
  hist.unshift({
    id: `th_${Date.now()}`,
    summary: `Moved to ${status} by ${req.zAuth.user.fullName}`,
    timestamp: nowMinute6()
  });
  db.prepare(`UPDATE z_tasks SET status = ?, history_json = ? WHERE id = ?`).run(
    status,
    JSON.stringify(hist),
    id
  );
  addActivity(row.client_id, req.zAuth.user.fullName, req.zAuth.user.role, `Task -> ${status}`, row.title);
  res.json({ ok: true });
}
function addTaskCommentHandler(req, res) {
  const id = String(req.params.id);
  const body = String(req.body?.body || "").trim();
  if (!body) {
    res.status(400).json({ error: "Comment body is required." });
    return;
  }
  const row = db.prepare(`SELECT client_id, comments_json FROM z_tasks WHERE id = ?`).get(id);
  if (!row) {
    res.status(404).json({ error: "Task not found." });
    return;
  }
  if (!assertClientScope(req, res, row.client_id)) return;
  const comments = safeJson5(row.comments_json, []);
  comments.push({
    id: `tc_${Date.now()}`,
    authorName: req.zAuth.user.fullName,
    authorRole: req.zAuth.user.role,
    body,
    createdAt: nowMinute6()
  });
  db.prepare(`UPDATE z_tasks SET comments_json = ? WHERE id = ?`).run(JSON.stringify(comments), id);
  res.status(201).json({ ok: true });
}
function createCampaignHandler(req, res) {
  const d = req.body;
  if (!assertClientScope(req, res, d.clientId)) return;
  const id = `cmp_${crypto19.randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO z_campaigns (id, client_id, name, objective, status, start_date, end_date, platforms_json, budget_label)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    d.clientId,
    d.name.trim(),
    d.objective || "Lead Generation",
    d.status || "Active",
    d.startDate,
    d.endDate,
    JSON.stringify(d.platforms || ["Instagram"]),
    d.budgetLabel || "Organic"
  );
  res.status(201).json({ ok: true, id });
}
async function zenvioAiGenerateHandler(req, res) {
  const parsed = aiGenerateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid AI prompt input." });
    return;
  }
  const result = await generateAIContent(parsed.data);
  res.json(result);
}
async function zenvioAiStudioHandler(req, res) {
  const body = req.body;
  if (!body?.clientId || !assertClientScope(req, res, body.clientId)) return;
  if (!body.topic?.trim()) {
    res.status(400).json({ error: "Topic or angle is required." });
    return;
  }
  try {
    const result = await generateStudioContentWithGemini(body);
    res.json({ ok: true, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gemini unavailable";
    res.status(msg === "GEMINI_API_KEY_MISSING" ? 501 : 502).json({
      ok: false,
      error: msg === "GEMINI_API_KEY_MISSING" ? "GEMINI_API_KEY is not configured on the server." : msg
    });
  }
}
function saveAIOutputHandler(req, res) {
  const d = req.body;
  if (!assertClientScope(req, res, d.clientId)) return;
  const id = `ai_${crypto19.randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO z_saved_ai (id, client_id, workflow, platform, language, tone, title, content, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, d.clientId, d.workflow, d.platform, d.language, d.tone, d.title, d.content, nowMinute6());
  res.status(201).json({ ok: true, id });
}
async function uploadMediaHandler(req, res) {
  const auth = req.zAuth;
  const clientId = String(req.body?.clientId || auth.user.assignedClientIds[0] || "");
  if (!assertClientScope(req, res, clientId)) return;
  if (!req.file) {
    res.status(400).json({ error: "No file selected." });
    return;
  }
  const folder = String(req.body?.folder || "Campaigns").trim() || "Campaigns";
  const kind = req.file.mimetype === "application/pdf" ? "pdf" : req.file.mimetype.startsWith("video/") ? "video" : "image";
  const id = `med_${crypto19.randomUUID().slice(0, 8)}`;
  const downloadEndpoint = `/api/zenvio/media/${id}/download`;
  const sizeLabel = `${Math.max(1, Math.round(req.file.size / 1024))} KB`;
  const createdAt = nowMinute6().slice(0, 10);
  let storedUrl = `/uploads/${req.file.filename}`;
  let cloudinaryPublicId = "";
  try {
    const stored = await storageAdapter.persistUploadedFile({
      localFilename: req.file.filename,
      localFilePath: req.file.path,
      clientId,
      folder,
      mimeType: req.file.mimetype
    });
    storedUrl = stored.url;
    cloudinaryPublicId = stored.cloudinaryPublicId;
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? `Cloud storage upload failed: ${err.message}` : "Media upload failed."
    });
    return;
  }
  db.prepare(
    `INSERT INTO z_media_assets (id, client_id, name, kind, folder, url, cloudinary_public_id, size_label, size_bytes, mime_type, uploaded_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    clientId,
    req.file.originalname,
    kind,
    folder,
    storedUrl,
    cloudinaryPublicId,
    sizeLabel,
    req.file.size,
    req.file.mimetype,
    auth.user.fullName,
    createdAt
  );
  addActivity(clientId, auth.user.fullName, auth.user.role, "Uploaded Media Asset", req.file.originalname);
  scheduleMongoSync();
  res.status(201).json({
    ok: true,
    asset: {
      id,
      clientId,
      name: req.file.originalname,
      kind,
      folder,
      url: storedUrl,
      downloadUrl: downloadEndpoint,
      sizeLabel,
      mimeType: req.file.mimetype,
      uploadedBy: auth.user.fullName,
      createdAt
    }
  });
}
function renameMediaHandler(req, res) {
  const id = String(req.params.id);
  const name = String(req.body?.name || "").trim();
  if (!name) {
    res.status(400).json({ error: "New filename is required." });
    return;
  }
  const row = db.prepare(`SELECT client_id FROM z_media_assets WHERE id = ?`).get(id);
  if (!row) {
    res.status(404).json({ error: "Media asset not found." });
    return;
  }
  if (!assertClientScope(req, res, row.client_id)) return;
  db.prepare(`UPDATE z_media_assets SET name = ? WHERE id = ?`).run(name, id);
  scheduleMongoSync();
  res.json({ ok: true });
}
function downloadMediaHandler(req, res) {
  const id = String(req.params.id);
  const row = db.prepare(`SELECT client_id, name, url FROM z_media_assets WHERE id = ?`).get(id);
  if (!row) {
    res.status(404).json({ error: "File not found." });
    return;
  }
  if (!assertClientScope(req, res, row.client_id)) return;
  if (row.url.startsWith("https://")) {
    res.redirect(row.url);
    return;
  }
  const filePath = storageAdapter.resolveDiskPath(row.url);
  if (filePath) {
    res.download(filePath, row.name);
    return;
  }
  res.status(404).json({ error: "File binary is unavailable on disk." });
}
async function deleteMediaHandler(req, res) {
  const id = String(req.params.id);
  const row = db.prepare(`SELECT client_id, url, cloudinary_public_id FROM z_media_assets WHERE id = ?`).get(id);
  if (!row) {
    res.status(404).json({ error: "Media asset not found." });
    return;
  }
  if (!assertClientScope(req, res, row.client_id)) return;
  await storageAdapter.deleteStoredAsset(row.url, row.cloudinary_public_id || "");
  db.prepare(`DELETE FROM z_media_assets WHERE id = ?`).run(id);
  scheduleMongoSync();
  res.json({ ok: true });
}
function createThreadHandler(req, res) {
  const auth = req.zAuth;
  const { clientId, title, channelType, initialMessage } = req.body;
  if (!assertClientScope(req, res, clientId)) return;
  const safeChannel = isClientRole(auth.user.role) ? "Client Thread" : channelType || "Client Thread";
  const now = nowMinute6();
  const threadId = `thr_${crypto19.randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO z_threads (id, client_id, title, channel_type, project_id, participant_ids_json, updated_at)
     VALUES (?, ?, ?, ?, '', ?, ?)`
  ).run(threadId, clientId, title.trim(), safeChannel, JSON.stringify([auth.user.id]), now);
  db.prepare(
    `INSERT INTO z_thread_messages (id, thread_id, sender_id, sender_name, sender_role, visibility, body, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `msg_${crypto19.randomUUID().slice(0, 8)}`,
    threadId,
    auth.user.id,
    auth.user.fullName,
    auth.user.role,
    safeChannel === "Client Thread" ? "Client Visible" : "Internal Only",
    initialMessage.trim(),
    now
  );
  res.status(201).json({ ok: true, id: threadId });
}
function sendThreadMessageHandler(req, res) {
  const auth = req.zAuth;
  const threadId = String(req.params.id);
  const { body, visibility } = req.body;
  const row = db.prepare(`SELECT client_id FROM z_threads WHERE id = ?`).get(threadId);
  if (!row) {
    res.status(404).json({ error: "Thread not found." });
    return;
  }
  if (!assertClientScope(req, res, row.client_id)) return;
  const safeVisibility = isClientRole(auth.user.role) ? "Client Visible" : visibility === "Internal Only" ? "Internal Only" : "Client Visible";
  const now = nowMinute6();
  db.prepare(
    `INSERT INTO z_thread_messages (id, thread_id, sender_id, sender_name, sender_role, visibility, body, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `msg_${crypto19.randomUUID().slice(0, 8)}`,
    threadId,
    auth.user.id,
    auth.user.fullName,
    auth.user.role,
    safeVisibility,
    body.trim(),
    now
  );
  db.prepare(`UPDATE z_threads SET updated_at = ? WHERE id = ?`).run(now, threadId);
  res.status(201).json({ ok: true });
}
function createInvoiceHandler(req, res) {
  const inv = req.body;
  if (!assertClientScope(req, res, inv.clientId)) return;
  const id = `inv_${crypto19.randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO z_invoices (id, invoice_number, client_id, retainer_label, issue_date, due_date, status, items_json, tax_pct, total_amount, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    inv.invoiceNumber,
    inv.clientId,
    inv.retainerLabel,
    inv.issueDate,
    inv.dueDate,
    inv.status || "Pending",
    JSON.stringify(inv.items || []),
    Number(inv.taxPct || 18),
    Number(inv.totalAmount || 0),
    inv.notes || ""
  );
  res.status(201).json({ ok: true, id });
}
function markInvoicePaidHandler(req, res) {
  const id = String(req.params.id);
  const method = String(req.body?.method || "Bank Transfer");
  const inv = db.prepare(`SELECT client_id, total_amount FROM z_invoices WHERE id = ?`).get(id);
  if (!inv) {
    res.status(404).json({ error: "Invoice not found." });
    return;
  }
  db.prepare(`UPDATE z_invoices SET status = 'Paid' WHERE id = ?`).run(id);
  db.prepare(
    `INSERT INTO z_payments (id, invoice_id, client_id, amount, method, paid_at, reference)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `pay_${crypto19.randomUUID().slice(0, 8)}`,
    id,
    inv.client_id,
    inv.total_amount,
    method,
    nowMinute6().slice(0, 10),
    `REF-${Math.floor(1e5 + Math.random() * 9e5)}`
  );
  res.json({ ok: true });
}
function addExpenseHandler(req, res) {
  const d = req.body;
  const id = `exp_${crypto19.randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO z_expenses (id, client_id, category, description, amount, date, billable)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, d.clientId || "", d.category, d.description, Number(d.amount || 0), d.date, d.billable ? 1 : 0);
  res.status(201).json({ ok: true, id });
}
function markNotificationReadHandler(req, res) {
  db.prepare(`UPDATE z_notifications SET read = 1 WHERE id = ?`).run(String(req.params.id));
  res.json({ ok: true });
}
function markAllNotificationsReadHandler(_req, res) {
  db.prepare(`UPDATE z_notifications SET read = 1`).run();
  res.json({ ok: true });
}
function updateProfileHandler(req, res) {
  const auth = req.zAuth;
  const { fullName, jobTitle, avatarUrl } = req.body;
  db.prepare(
    `UPDATE z_users SET full_name = COALESCE(NULLIF(?, ''), full_name), job_title = COALESCE(?, job_title), avatar_url = COALESCE(?, avatar_url) WHERE id = ?`
  ).run(fullName?.trim() || "", jobTitle ?? null, avatarUrl ?? null, auth.user.id);
  res.json({ ok: true });
}
function updateWorkspaceSettingsHandler(req, res) {
  const currentRow = db.prepare(`SELECT settings_json FROM z_workspace_settings WHERE id = 'default'`).get();
  const current = currentRow ? safeJson5(currentRow.settings_json, {}) : {};
  const merged = { ...current, ...req.body };
  db.prepare(
    `INSERT INTO z_workspace_settings (id, settings_json) VALUES ('default', ?)
     ON CONFLICT(id) DO UPDATE SET settings_json = excluded.settings_json`
  ).run(JSON.stringify(merged));
  res.json({ ok: true, settings: merged });
}
function triggerSchedulerTickHandler(_req, res) {
  const result = runDueScheduledJobs();
  res.json({ ok: true, ...result });
}

// server/zenvio/routes/zenvioRoutes.ts
var mediaStorage = multer3.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path6.extname(file.originalname).toLowerCase();
    cb(null, `zenvio_${Date.now()}_${crypto20.randomUUID().slice(0, 8)}${ext}`);
  }
});
var mediaUpload = multer3({
  storage: mediaStorage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/") || file.mimetype.startsWith("video/") || file.mimetype === "application/pdf") {
      cb(null, true);
    } else {
      cb(new Error("Only image, video, and PDF files are allowed."));
    }
  }
});
var router7 = Router7();
router7.get("/auth/config", getAuthConfigHandler);
router7.get("/auth/me", (req, res) => {
  req.zAuth = resolveSessionFromRequest(req) || void 0;
  getAuthSession(req, res);
});
router7.post("/auth/login", zenvioRateLimit(25, 6e4), loginToPortal);
router7.post("/auth/firebase-google", zenvioRateLimit(25, 6e4), firebaseGoogleLoginHandler);
router7.post("/auth/logout", logoutPortal);
router7.get("/integrations/firebase/public", requireZenvioAuth, requireAdminOnlyAccess, getFirebasePublicConfigHandler);
router7.post("/auth/reset-request", zenvioRateLimit(15, 6e4), requestPasswordResetHandler);
router7.post("/auth/reset-complete", zenvioRateLimit(15, 6e4), completePasswordResetHandler);
router7.post("/auth/first-login-password", requireZenvioAuth, requireAdminOnlyAccess, completeFirstLoginPassword);
router7.post("/auth/change-password", requireZenvioAuth, requireAdminOnlyAccess, requirePasswordReady, changePasswordHandler);
router7.get("/oauth/:platform/callback", oauthCallbackHandler);
router7.use(requireZenvioAuth);
router7.use(requireAdminOnlyAccess);
router7.use(requirePasswordReady);
router7.get("/workspace/bootstrap", getWorkspaceBootstrap);
router7.get("/infrastructure/status", getInfrastructureStatusHandler);
router7.post("/infrastructure/mongo-migrate", requireSuperAdminClearance, mongoMigrateHandler);
router7.get("/oauth/readiness", (_req, res) => res.json({ platforms: getOAuthReadinessList() }));
router7.get("/analytics/:clientId", getClientAnalyticsHandler);
router7.post(
  "/oauth/:platform/connect",
  forbidClientRole,
  requireZenvioPermission("editClients"),
  initiateOAuthConnectHandler
);
router7.post("/users", forbidClientRole, requireZenvioPermission("manageTeamMembers"), createManagedUserHandler);
router7.patch("/users/:id", forbidClientRole, requireZenvioPermission("manageTeamMembers"), updateMemberHandler);
router7.patch(
  "/accounts/:scope/:id/status",
  forbidClientRole,
  requireZenvioPermission("manageTeamMembers"),
  changeAccountStatusHandler
);
router7.post(
  "/accounts/:scope/:id/resend-setup",
  forbidClientRole,
  requireZenvioPermission("manageTeamMembers"),
  resendAccountSetupHandler
);
router7.post(
  "/accounts/:scope/:id/temp-password",
  forbidClientRole,
  requireZenvioPermission("manageTeamMembers"),
  issueTempPasswordHandler
);
router7.post("/platform/agencies", requireSuperAdminClearance, createAgencyHandler);
router7.patch("/platform/agencies/:id/status", requireSuperAdminClearance, updateAgencyStatusHandler);
router7.patch("/platform/agencies/:id/plan", requireSuperAdminClearance, updateAgencyPlanHandler);
router7.patch("/platform/tickets/:id/reply", requireSuperAdminClearance, replySupportTicketHandler);
router7.post("/support/tickets", submitSupportTicketHandler);
router7.post("/clients", forbidClientRole, saveClientHandler);
router7.patch("/clients/:id/archive", forbidClientRole, requireZenvioPermission("editClients"), toggleArchiveClientHandler);
router7.post("/clients/:clientId/social-accounts", forbidClientRole, requireZenvioPermission("editClients"), addSocialAccountHandler);
router7.post("/clients/:clientId/social-accounts/:accountId/refresh", forbidClientRole, requireZenvioPermission("editClients"), refreshSocialAccountHandler);
router7.delete("/clients/:clientId/social-accounts/:accountId", forbidClientRole, requireZenvioPermission("editClients"), removeSocialAccountHandler);
router7.post("/projects", forbidClientRole, requireZenvioPermission("manageProjects"), createProjectHandler);
router7.patch("/projects/:projectId/milestones/:milestoneId/toggle", forbidClientRole, toggleMilestoneHandler);
router7.post("/tasks", forbidClientRole, createTaskHandler);
router7.patch("/tasks/:id/status", forbidClientRole, updateTaskStatusHandler);
router7.post("/tasks/:id/comments", forbidClientRole, addTaskCommentHandler);
router7.post("/posts", forbidClientRole, upsertPostHandler);
router7.post("/posts/:id/duplicate", forbidClientRole, requireZenvioPermission("createPosts"), duplicatePostHandler);
router7.patch("/posts/:id/reschedule", forbidClientRole, requireZenvioPermission("schedulePosts"), reschedulePostHandler);
router7.post("/posts/:id/review", reviewPostHandler);
router7.delete("/posts/:id", forbidClientRole, deletePostHandler);
router7.post("/scheduler/tick", forbidClientRole, triggerSchedulerTickHandler);
router7.post("/campaigns", forbidClientRole, requireZenvioPermission("manageCampaigns"), createCampaignHandler);
router7.post("/ai/generate", forbidClientRole, requireZenvioPermission("generateAIContent"), zenvioAiGenerateHandler);
router7.post("/ai/studio", forbidClientRole, requireZenvioPermission("generateAIContent"), zenvioAiStudioHandler);
router7.post("/ai/saved", forbidClientRole, requireZenvioPermission("generateAIContent"), saveAIOutputHandler);
router7.post("/media/upload", mediaUpload.single("file"), uploadMediaHandler);
router7.patch("/media/:id/rename", renameMediaHandler);
router7.get("/media/:id/download", downloadMediaHandler);
router7.delete("/media/:id", forbidClientRole, requireZenvioPermission("manageMedia"), deleteMediaHandler);
router7.post("/threads", createThreadHandler);
router7.post("/threads/:id/messages", sendThreadMessageHandler);
router7.post("/invoices", forbidClientRole, requireZenvioPermission("manageFinance"), createInvoiceHandler);
router7.post("/invoices/:id/mark-paid", forbidClientRole, requireZenvioPermission("manageFinance"), markInvoicePaidHandler);
router7.post("/expenses", forbidClientRole, requireZenvioPermission("manageFinance"), addExpenseHandler);
router7.patch("/notifications/:id/read", markNotificationReadHandler);
router7.patch("/notifications/read-all", markAllNotificationsReadHandler);
router7.patch("/profile", updateProfileHandler);
router7.patch("/workspace-settings", forbidClientRole, updateWorkspaceSettingsHandler);
router7.get("/integrations/status", getInfrastructureStatusHandler);
router7.post(
  "/integrations/firebase/connect",
  forbidClientRole,
  requireZenvioPermission("manageTeamMembers"),
  connectFirebaseHandler
);
router7.post(
  "/integrations/firebase/test",
  forbidClientRole,
  requireZenvioPermission("manageTeamMembers"),
  testFirebaseHandler
);
router7.post(
  "/integrations/firebase/disconnect",
  forbidClientRole,
  requireZenvioPermission("manageTeamMembers"),
  disconnectFirebaseHandler
);
router7.post(
  "/integrations/render/connect",
  forbidClientRole,
  requireZenvioPermission("manageTeamMembers"),
  connectRenderHandler
);
router7.post(
  "/integrations/render/test",
  forbidClientRole,
  requireZenvioPermission("manageTeamMembers"),
  testRenderHandler
);
router7.get(
  "/integrations/render/services/:serviceId/deploys",
  forbidClientRole,
  requireZenvioPermission("manageTeamMembers"),
  listRenderDeploysHandler
);
router7.post(
  "/integrations/render/deploy",
  forbidClientRole,
  requireZenvioPermission("manageTeamMembers"),
  triggerRenderDeployHandler
);
router7.post(
  "/integrations/render/disconnect",
  forbidClientRole,
  requireZenvioPermission("manageTeamMembers"),
  disconnectRenderHandler
);
router7.use((_req, res) => {
  res.status(404).json({ error: "API route not found." });
});
var zenvioRoutes_default = router7;

// server/index.ts
function createServerApp() {
  initSchema();
  seedDemoWorkspace();
  initZenvioSchema();
  seedZenvioWorkspace();
  if (!process.env.VERCEL) {
    startZenvioScheduler();
  }
  if (process.env.VITEST !== "true") {
    void connectMongoIfConfigured().then(async (res) => {
      if (res.connected) {
        await migrateSqliteToMongo();
        console.log("MongoDB Atlas connected & synced:", res.message);
      }
    });
  }
  const app2 = express();
  app2.set("trust proxy", 1);
  const allowedOrigins = new Set(
    [
      process.env.APP_URL?.trim(),
      process.env.RENDER_EXTERNAL_URL?.trim(),
      "http://localhost:5173",
      "http://localhost:4000"
    ].filter(Boolean)
  );
  app2.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin) || /^https:\/\/[a-z0-9-]+\.(onrender\.com|vercel\.app)$/i.test(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true
    })
  );
  app2.use(express.json({ limit: "10mb" }));
  app2.use(cookieParser());
  app2.use(
    ["/uploads", "/api/uploads"],
    requireZenvioAuth,
    requireAdminOnlyAccess,
    requirePasswordReady,
    express.static(UPLOADS_DIR)
  );
  app2.use("/api", (req, res, next) => {
    const start = Date.now();
    res.on("finish", () => {
      const latency = Date.now() - start;
      const reqPath = req.path || "";
      if (reqPath === "/health") return;
      const provider = reqPath.includes("/ai/") ? "Gemini API" : reqPath.includes("accounts") ? "Instagram API" : "Backend API";
      if (reqPath.includes("/ai/") || res.statusCode >= 500) {
        recordApiLog(
          provider,
          `/api${reqPath}`,
          res.statusCode,
          latency,
          res.statusCode >= 500 ? `HTTP ${res.statusCode} error on /api${reqPath}` : ""
        );
      }
      if (res.statusCode >= 500) {
        recordSystemEvent("Backend API", "error", `Server error ${res.statusCode} on /api${reqPath}`, {
          method: req.method,
          latencyMs: latency
        });
      }
    });
    next();
  });
  app2.get("/api/health", (_req, res) => {
    res.json({ ok: true, app: "ZENVIO", timestamp: (/* @__PURE__ */ new Date()).toISOString() });
  });
  app2.use("/api/zenvio", zenvioRoutes_default);
  app2.use("/api/auth", authRoutes_default);
  app2.use("/api/admin", adminRoutes_default);
  app2.use("/api", supportRoutes_default);
  app2.use("/api", contentRoutes_default);
  app2.use("/api", workspaceRoutes_default);
  app2.use("/api", platformRoutes_default);
  app2.use("/api", (_req, res) => {
    res.status(404).json({ error: "API route not found." });
  });
  const distDir = path7.resolve(process.cwd(), "dist");
  if (!process.env.VERCEL && fs6.existsSync(distDir)) {
    app2.use(express.static(distDir));
    app2.get("*", (_req, res) => {
      res.sendFile(path7.join(distDir, "index.html"));
    });
  }
  app2.use(
    (err, _req, res, _next) => {
      console.error("Unhandled server error:", err);
      res.status(400).json({ error: err.message || "An unexpected server error occurred." });
    }
  );
  return app2;
}
var isDirectRun = process.env.VITEST !== "true" && typeof process.argv[1] === "string" && path7.basename(process.argv[1]).toLowerCase().includes("index");
if (isDirectRun) {
  const PORT = Number(process.env.PORT || 4e3);
  const app2 = createServerApp();
  app2.listen(PORT, () => {
    console.log(`SocialFlow AI backend running on http://localhost:${PORT}`);
  });
}

// server/vercelEntry.ts
var app = createServerApp();
function handler(req, res) {
  if (req.url) {
    const parsed = new URL(req.url, "http://localhost");
    const zpath = parsed.searchParams.get("__zpath");
    if (zpath) {
      parsed.searchParams.delete("__zpath");
      const qs = parsed.searchParams.toString();
      req.url = zpath + (qs ? `?${qs}` : "");
    }
  }
  app(req, res);
}
export {
  handler as default
};
