import { Router } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { z } from 'zod';
import {
  db,
  UPLOADS_DIR,
  DEFAULT_ROLE_PERMISSIONS,
  createNotification,
  logActivity,
  ALL_PLATFORMS,
  ALL_ROLES,
  hashPassword,
  verifyPassword,
} from '../db.ts';
import {
  COOKIE_NAME,
  SESSION_REMEMBER_MS,
  createSession,
  revokeSession,
  revokeAllUserSessions,
  requireAuth,
  requirePermission,
  type AuthedRequest,
} from '../auth.ts';

const router = Router();
router.use(requireAuth);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}_${crypto.randomUUID().slice(0, 8)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/') || file.mimetype.startsWith('video/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image, GIF, and video files are supported.'));
    }
  },
});

function resolveDateRange(range = '30d', start?: string, end?: string) {
  const now = new Date();
  const endDate = range === 'custom' && end ? end : now.toISOString().slice(0, 10);
  let startDate = '';
  if (range === 'today') {
    startDate = now.toISOString().slice(0, 10);
  } else if (range === 'custom' && start) {
    startDate = start;
  } else {
    const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;
    const s = new Date(now);
    s.setDate(s.getDate() - (days - 1));
    startDate = s.toISOString().slice(0, 10);
  }
  return { startDate, endDate };
}

// ========================
// ADVANCED DASHBOARD (MODULE 1)
// ========================
router.get('/dashboard', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const { range = '30d', start, end } = req.query as Record<string, string | undefined>;
  const { startDate, endDate } = resolveDateRange(range, start, end);
  const todayStr = new Date().toISOString().slice(0, 10);

  const counts = db
    .prepare(
      `SELECT
        COUNT(*) AS totalPosts,
        SUM(CASE WHEN status = 'Scheduled' THEN 1 ELSE 0 END) AS scheduledPosts,
        SUM(CASE WHEN status = 'Published' THEN 1 ELSE 0 END) AS publishedPosts,
        SUM(CASE WHEN status = 'Draft' THEN 1 ELSE 0 END) AS draftPosts,
        SUM(CASE WHEN status IN ('In Review', 'Revision Required') THEN 1 ELSE 0 END) AS pendingApprovals,
        SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) AS approvedPosts
       FROM posts WHERE workspace_id = ?`
    )
    .get(workspaceId) as Record<string, number>;

  const accCount = db
    .prepare(`SELECT COUNT(*) AS cnt FROM social_accounts WHERE workspace_id = ?`)
    .get(workspaceId) as { cnt: number };

  const workspace = db
    .prepare(`SELECT monthly_goal, weekly_goal FROM workspaces WHERE id = ?`)
    .get(workspaceId) as { monthly_goal: number; weekly_goal: number } | undefined;

  const platformDist = db
    .prepare(
      `SELECT platform, COUNT(*) AS count FROM posts WHERE workspace_id = ? GROUP BY platform ORDER BY count DESC`
    )
    .all(workspaceId) as Array<{ platform: string; count: number }>;

  const todaysScheduledPosts = db
    .prepare(
      `SELECT p.id, p.title, p.platform, p.status, p.category, sp.scheduled_date, sp.scheduled_time, sa.handle AS account_handle
       FROM posts p
       JOIN scheduled_posts sp ON sp.post_id = p.id
       LEFT JOIN social_accounts sa ON sa.id = p.social_account_id
       WHERE p.workspace_id = ? AND sp.scheduled_date = ?
       ORDER BY sp.scheduled_time ASC`
    )
    .all(workspaceId, todayStr);

  const upcomingPosts = db
    .prepare(
      `SELECT p.id, p.title, p.platform, p.status, p.category, sp.scheduled_date, sp.scheduled_time, sa.handle AS account_handle
       FROM posts p
       JOIN scheduled_posts sp ON sp.post_id = p.id
       LEFT JOIN social_accounts sa ON sa.id = p.social_account_id
       WHERE p.workspace_id = ? AND p.status IN ('Scheduled', 'Approved', 'In Review', 'Draft', 'Revision Required')
       ORDER BY sp.scheduled_at ASC
       LIMIT 8`
    )
    .all(workspaceId);

  const pendingTasks = db
    .prepare(
      `SELECT * FROM team_tasks WHERE workspace_id = ? AND status != 'Completed' ORDER BY created_at DESC LIMIT 6`
    )
    .all(workspaceId);

  const recentActivity = db
    .prepare(
      `SELECT id, actor_name, action, entity_type, entity_title, created_at FROM activity_logs
       WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 8`
    )
    .all(workspaceId);

  const analyticsRows = db
    .prepare(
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
    )
    .all(workspaceId, startDate, endDate) as Array<{
    metric_date: string;
    reach: number;
    impressions: number;
    engagements: number;
    followersGained: number;
    is_sample_data: number;
  }>;

  const bestPerformingPlatforms = db
    .prepare(
      `SELECT platform, SUM(reach) AS reach, SUM(likes + comments + shares) AS engagements, SUM(followers_gained) AS followersGained
       FROM analytics WHERE workspace_id = ? AND metric_date >= ? AND metric_date <= ?
       GROUP BY platform ORDER BY engagements DESC`
    )
    .all(workspaceId, startDate, endDate);

  const accountComparison = db
    .prepare(
      `SELECT sa.id, sa.platform, sa.account_name, sa.handle, sa.followers_count, sa.connection_mode,
        COUNT(p.id) AS planned_posts
       FROM social_accounts sa
       LEFT JOIN posts p ON p.social_account_id = sa.id
       WHERE sa.workspace_id = ?
       GROUP BY sa.id ORDER BY sa.followers_count DESC`
    )
    .all(workspaceId);

  const topPerformingPosts = db
    .prepare(
      `SELECT id, title, platform, status, category, created_at FROM posts
       WHERE workspace_id = ? ORDER BY updated_at DESC LIMIT 5`
    )
    .all(workspaceId) as Array<{
    id: string;
    title: string;
    platform: string;
    status: string;
    category: string;
    created_at: string;
  }>;

  const hasAnalytics = analyticsRows.length > 0;
  const totalReach = analyticsRows.reduce((s, r) => s + r.reach, 0);
  const totalEngagement = analyticsRows.reduce((s, r) => s + r.engagements, 0);
  const followerGrowth = analyticsRows.reduce((s, r) => s + r.followersGained, 0);
  const engagementRate = totalReach > 0 ? Number(((totalEngagement / totalReach) * 100).toFixed(2)) : 0;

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
        percentage: Math.min(100, Math.round((completedCount / Math.max(1, monthlyGoal)) * 100)),
      },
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
      sampleEngagement: hasAnalytics ? 340 - idx * 42 : 0,
    })),
  });
});

// ========================
// HASHTAG & CATEGORY MANAGER (MODULE 14)
// ========================
router.get('/hashtags', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const groups = db
    .prepare(`SELECT * FROM hashtag_groups WHERE workspace_id = ? ORDER BY created_at DESC`)
    .all(workspaceId);
  const hashtags = db
    .prepare(`SELECT * FROM hashtags WHERE workspace_id = ? ORDER BY usage_count DESC, created_at DESC`)
    .all(workspaceId);
  const categories = db
    .prepare(`SELECT * FROM content_categories WHERE workspace_id = ? ORDER BY name ASC`)
    .all(workspaceId);
  res.json({ groups, hashtags, categories });
});

router.post('/categories', requirePermission('createPosts'), (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const schema = z.object({ name: z.string().min(1).max(60), description: z.string().max(200).optional().default('') });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Category name is required.' });
    return;
  }
  const id = `cat_${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`INSERT INTO content_categories (id, workspace_id, name, description) VALUES (?, ?, ?, ?)`).run(
    id,
    workspaceId,
    parsed.data.name.trim(),
    parsed.data.description
  );
  res.status(201).json({ category: db.prepare(`SELECT * FROM content_categories WHERE id = ?`).get(id) });
});

router.delete('/categories/:id', requirePermission('createPosts'), (req: AuthedRequest, res) => {
  db.prepare(`DELETE FROM content_categories WHERE id = ? AND workspace_id = ?`).run(
    String(req.params.id),
    req.auth!.workspaceId
  );
  res.json({ success: true });
});

router.post('/hashtags/groups', requirePermission('createPosts'), (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const schema = z.object({
    name: z.string().min(1).max(80),
    category: z.string().min(1).max(60),
    description: z.string().max(300).optional().default(''),
    tags: z.array(z.string()).optional().default([]),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid hashtag group.' });
    return;
  }

  const groupId = `hg_${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO hashtag_groups (id, workspace_id, name, category, description) VALUES (?, ?, ?, ?, ?)`
  ).run(groupId, workspaceId, parsed.data.name.trim(), parsed.data.category.trim(), parsed.data.description);

  for (const rawTag of parsed.data.tags) {
    const clean = rawTag.trim();
    if (!clean) continue;
    const formatted = clean.startsWith('#') ? clean : `#${clean.replace(/\s+/g, '')}`;
    db.prepare(
      `INSERT INTO hashtags (id, workspace_id, group_id, tag, category, usage_count) VALUES (?, ?, ?, ?, ?, 0)`
    ).run(`ht_${crypto.randomUUID()}`, workspaceId, groupId, formatted, parsed.data.category.trim());
  }

  const group = db.prepare(`SELECT * FROM hashtag_groups WHERE id = ?`).get(groupId);
  res.status(201).json({ group });
});

router.delete('/hashtags/groups/:id', requirePermission('createPosts'), (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const groupId = String(req.params.id);
  db.prepare(`DELETE FROM hashtags WHERE group_id = ? AND workspace_id = ?`).run(groupId, workspaceId);
  db.prepare(`DELETE FROM hashtag_groups WHERE id = ? AND workspace_id = ?`).run(groupId, workspaceId);
  res.json({ success: true });
});

router.post('/hashtags', requirePermission('createPosts'), (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const schema = z.object({
    tag: z.string().min(1).max(60),
    category: z.string().min(1).max(60),
    groupId: z.string().nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid hashtag and category are required.' });
    return;
  }

  const clean = parsed.data.tag.trim().replace(/\s+/g, '');
  const formatted = clean.startsWith('#') ? clean : `#${clean}`;
  const id = `ht_${crypto.randomUUID()}`;

  db.prepare(
    `INSERT INTO hashtags (id, workspace_id, group_id, tag, category, usage_count) VALUES (?, ?, ?, ?, ?, 0)`
  ).run(id, workspaceId, parsed.data.groupId || null, formatted, parsed.data.category.trim());

  const hashtag = db.prepare(`SELECT * FROM hashtags WHERE id = ?`).get(id);
  res.status(201).json({ hashtag });
});

router.delete('/hashtags/:id', requirePermission('createPosts'), (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  db.prepare(`DELETE FROM hashtags WHERE id = ? AND workspace_id = ?`).run(String(req.params.id), workspaceId);
  res.json({ success: true });
});

// ========================
// SOCIAL ACCOUNTS & OAUTH ARCHITECTURE (MODULE 7)
// ========================
const OAUTH_PLATFORM_SPECS: Record<
  string,
  { envId: string; envSecret: string; authBaseUrl: string; scopes: string[]; docsNote: string; unsupportedNote: string }
> = {
  Instagram: {
    envId: 'META_CLIENT_ID',
    envSecret: 'META_CLIENT_SECRET',
    authBaseUrl: 'https://www.facebook.com/v21.0/dialog/oauth',
    scopes: ['instagram_basic', 'instagram_content_publish', 'pages_show_list', 'instagram_manage_insights', 'instagram_manage_comments'],
    docsNote: 'Requires Meta App ID & Business/Creator IG account linked to a Facebook Page.',
    unsupportedNote: 'Personal IG accounts cannot auto-publish via Graph API.',
  },
  Facebook: {
    envId: 'META_CLIENT_ID',
    envSecret: 'META_CLIENT_SECRET',
    authBaseUrl: 'https://www.facebook.com/v21.0/dialog/oauth',
    scopes: ['pages_manage_posts', 'pages_read_engagement', 'pages_show_list', 'pages_messaging'],
    docsNote: 'Requires Meta App Review for Pages API publishing, comments & insights.',
    unsupportedNote: 'Personal Facebook profiles do not support automated API publishing.',
  },
  LinkedIn: {
    envId: 'LINKEDIN_CLIENT_ID',
    envSecret: 'LINKEDIN_CLIENT_SECRET',
    authBaseUrl: 'https://www.linkedin.com/oauth/v2/authorization',
    scopes: ['openid', 'profile', 'w_member_social', 'w_organization_social'],
    docsNote: 'Requires LinkedIn Developer App with Community Management API.',
    unsupportedNote: 'Direct DMs are not available through standard LinkedIn APIs.',
  },
  YouTube: {
    envId: 'GOOGLE_CLIENT_ID',
    envSecret: 'GOOGLE_CLIENT_SECRET',
    authBaseUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    scopes: ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly', 'https://www.googleapis.com/auth/youtube.force-ssl'],
    docsNote: 'Requires Google Cloud OAuth 2.0 client with YouTube Data API v3.',
    unsupportedNote: 'Video uploads require verified OAuth quota & MP4/MOV assets.',
  },
  TikTok: {
    envId: 'TIKTOK_CLIENT_KEY',
    envSecret: 'TIKTOK_CLIENT_SECRET',
    authBaseUrl: 'https://www.tiktok.com/v2/auth/authorize/',
    scopes: ['user.info.basic', 'video.publish', 'video.list'],
    docsNote: 'Requires TikTok for Developers Content Posting API approval.',
    unsupportedNote: 'Unverified apps publish privately until TikTok audit passes.',
  },
  Pinterest: {
    envId: 'PINTEREST_CLIENT_ID',
    envSecret: 'PINTEREST_CLIENT_SECRET',
    authBaseUrl: 'https://www.pinterest.com/oauth/',
    scopes: ['boards:read', 'pins:read', 'pins:write', 'user_accounts:read'],
    docsNote: 'Requires Pinterest API v5 app credentials.',
    unsupportedNote: 'Requires selecting a destination Board ID before Pin publish.',
  },
  X: {
    envId: 'X_CLIENT_ID',
    envSecret: 'X_CLIENT_SECRET',
    authBaseUrl: 'https://twitter.com/i/oauth2/authorize',
    scopes: ['tweet.read', 'tweet.write', 'users.read', 'offline.access'],
    docsNote: 'Requires X Developer Portal OAuth 2.0 PKCE client credentials.',
    unsupportedNote: 'Analytics & DM endpoints require elevated X API tier.',
  },
  Threads: {
    envId: 'THREADS_APP_ID',
    envSecret: 'THREADS_APP_SECRET',
    authBaseUrl: 'https://threads.net/oauth/authorize',
    scopes: ['threads_basic', 'threads_content_publish', 'threads_manage_replies'],
    docsNote: 'Requires Meta Threads API permissions.',
    unsupportedNote: 'Insights endpoints require approved Threads API access.',
  },
};

router.get('/accounts', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const accounts = db
    .prepare(`SELECT * FROM social_accounts WHERE workspace_id = ? ORDER BY connected_at DESC`)
    .all(workspaceId);

  const oauthReadiness = Object.entries(OAUTH_PLATFORM_SPECS).map(([platform, spec]) => ({
    platform,
    configured: Boolean(process.env[spec.envId] && process.env[spec.envSecret]),
    requiredEnvVars: [spec.envId, spec.envSecret],
    scopes: spec.scopes,
    docsNote: spec.docsNote,
    unsupportedNote: spec.unsupportedNote,
  }));

  res.json({ accounts, oauthReadiness });
});

router.post('/accounts', requirePermission('manageAccounts'), (req: AuthedRequest, res) => {
  const { workspaceId, fullName } = req.auth!;
  const schema = z.object({
    platform: z.enum(ALL_PLATFORMS),
    accountName: z.string().min(1).max(100),
    handle: z.string().min(1).max(120),
    bio: z.string().max(300).optional().default(''),
    followersCount: z.number().int().min(0).optional().default(0),
    permissionsNote: z.string().max(200).optional().default(''),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid account data.' });
    return;
  }

  const id = `acc_${crypto.randomUUID()}`;
  const d = parsed.data;
  db.prepare(
    `INSERT INTO social_accounts (id, workspace_id, platform, account_name, handle, bio, followers_count, connection_mode, status, permissions_note)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'planning_profile', 'Planning Only', ?)`
  ).run(id, workspaceId, d.platform, d.accountName.trim(), d.handle.trim(), d.bio, d.followersCount, d.permissionsNote);

  logActivity(workspaceId, fullName, `Added ${d.platform} Planning Profile`, 'Social Account', d.handle.trim());
  const account = db.prepare(`SELECT * FROM social_accounts WHERE id = ?`).get(id);
  res.status(201).json({ account });
});

router.delete('/accounts/:id', requirePermission('manageAccounts'), (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  db.prepare(`DELETE FROM social_accounts WHERE id = ? AND workspace_id = ?`).run(
    String(req.params.id),
    workspaceId
  );
  res.json({ success: true });
});

router.post('/oauth/:platform/connect', requirePermission('manageAccounts'), (req: AuthedRequest, res) => {
  const platform = String(req.params.platform);
  const spec = OAUTH_PLATFORM_SPECS[platform];
  if (!spec) {
    res.status(400).json({ error: 'Unsupported platform.' });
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
      unsupportedNote: spec.unsupportedNote,
    });
    return;
  }

  const appUrl = process.env.APP_URL || 'http://localhost:4000';
  const state = crypto.randomBytes(16).toString('hex');
  const redirectUri = `${appUrl}/api/oauth/${encodeURIComponent(platform)}/callback`;
  const url = `${spec.authBaseUrl}?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(
    redirectUri
  )}&response_type=code&scope=${encodeURIComponent(spec.scopes.join(' '))}&state=${state}`;

  res.json({ configured: true, platform, authorizationUrl: url, scopes: spec.scopes });
});

// ========================
// MEDIA LIBRARY (MODULE 12)
// ========================
router.get('/media', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const { folder, search, kind, favorites } = req.query as Record<string, string | undefined>;
  let sql = `SELECT * FROM media_assets WHERE workspace_id = ?`;
  const params: string[] = [workspaceId];

  if (folder && folder !== 'All') {
    sql += ` AND folder = ?`;
    params.push(folder);
  }
  if (kind && kind !== 'all') {
    sql += ` AND media_kind = ?`;
    params.push(kind);
  }
  if (favorites === 'true') {
    sql += ` AND is_favorite = 1`;
  }
  if (search && search.trim()) {
    sql += ` AND (original_name LIKE ? OR tags_json LIKE ? OR folder LIKE ? OR description LIKE ?)`;
    const like = `%${search.trim()}%`;
    params.push(like, like, like, like);
  }
  sql += ` ORDER BY created_at DESC`;

  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  const assets = rows.map((r) => ({
    ...r,
    is_favorite: Boolean(r.is_favorite),
    tags: (() => {
      try {
        return JSON.parse((r.tags_json as string) || '[]');
      } catch {
        return [];
      }
    })(),
  }));

  const folders = db
    .prepare(`SELECT DISTINCT folder FROM media_assets WHERE workspace_id = ? ORDER BY folder ASC`)
    .all(workspaceId) as Array<{ folder: string }>;

  res.json({ assets, folders: folders.map((f) => f.folder) });
});

router.post(
  '/media/upload',
  requirePermission('createPosts'),
  upload.single('file'),
  (req: AuthedRequest, res) => {
    const { workspaceId, userId, fullName } = req.auth!;
    if (!req.file) {
      res.status(400).json({ error: 'No media file provided.' });
      return;
    }

    const folder = (req.body.folder as string)?.trim() || 'General';
    const description = (req.body.description as string)?.trim() || '';
    let tags: string[] = [];
    if (typeof req.body.tags === 'string' && req.body.tags.trim()) {
      tags = req.body.tags
        .split(',')
        .map((t: string) => t.trim())
        .filter(Boolean);
    }

    const id = `med_${crypto.randomUUID()}`;
    const mediaKind =
      req.file.mimetype === 'image/gif'
        ? 'gif'
        : req.file.mimetype.startsWith('video/')
          ? 'video'
          : 'image';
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

    logActivity(workspaceId, fullName, 'Uploaded Media', 'Media', req.file.originalname);
    const row = db.prepare(`SELECT * FROM media_assets WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ asset: { ...row, is_favorite: false, tags } });
  }
);

router.patch('/media/:id', requirePermission('createPosts'), (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const schema = z.object({
    originalName: z.string().min(1).max(160).optional(),
    folder: z.string().min(1).max(60).optional(),
    description: z.string().max(400).optional(),
    isFavorite: z.boolean().optional(),
    tags: z.array(z.string()).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid media update payload.' });
    return;
  }

  const mediaId = String(req.params.id);
  const existing = db
    .prepare(
      `SELECT original_name, folder, description, is_favorite, tags_json FROM media_assets WHERE id = ? AND workspace_id = ?`
    )
    .get(mediaId, workspaceId) as
    | {
        original_name: string;
        folder: string;
        description: string;
        is_favorite: number;
        tags_json: string;
      }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Media asset not found.' });
    return;
  }

  db.prepare(
    `UPDATE media_assets SET original_name = ?, folder = ?, description = ?, is_favorite = ?, tags_json = ? WHERE id = ? AND workspace_id = ?`
  ).run(
    parsed.data.originalName ?? existing.original_name,
    parsed.data.folder ?? existing.folder,
    parsed.data.description ?? existing.description,
    parsed.data.isFavorite !== undefined ? (parsed.data.isFavorite ? 1 : 0) : existing.is_favorite,
    parsed.data.tags ? JSON.stringify(parsed.data.tags) : existing.tags_json,
    mediaId,
    workspaceId
  );

  res.json({ success: true });
});

router.delete('/media/:id', requirePermission('createPosts'), (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const mediaId = String(req.params.id);
  const existing = db
    .prepare(`SELECT file_name FROM media_assets WHERE id = ? AND workspace_id = ?`)
    .get(mediaId, workspaceId) as { file_name: string } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Media asset not found.' });
    return;
  }

  const filePath = path.join(UPLOADS_DIR, existing.file_name);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }

  db.prepare(`DELETE FROM media_assets WHERE id = ? AND workspace_id = ?`).run(mediaId, workspaceId);
  res.json({ success: true });
});

// ========================
// ADVANCED ANALYTICS & CSV EXPORT (MODULE 10)
// ========================
router.get('/analytics', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const { range = '30d', start, end, platform = 'All' } = req.query as Record<string, string>;
  const { startDate, endDate } = resolveDateRange(range, start, end);

  let where = `WHERE workspace_id = ? AND metric_date >= ? AND metric_date <= ?`;
  const params: string[] = [workspaceId, startDate, endDate];
  if (platform && platform !== 'All') {
    where += ` AND platform = ?`;
    params.push(platform);
  }

  const series = db
    .prepare(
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
    )
    .all(...params) as Array<Record<string, number | string>>;

  const platformBreakdown = db
    .prepare(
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
    )
    .all(workspaceId, startDate, endDate);

  const categoryPerformance = db
    .prepare(
      `SELECT category, COUNT(*) AS postCount FROM posts WHERE workspace_id = ? GROUP BY category ORDER BY postCount DESC`
    )
    .all(workspaceId);

  interface AnalyticsTotals {
    reach: number;
    impressions: number;
    likes: number;
    comments: number;
    shares: number;
    saves: number;
    clicks: number;
    videoViews: number;
    profileVisits: number;
    watchTimeMins: number;
    followersGained: number;
  }

  const totals = series.reduce<AnalyticsTotals>(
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
      followersGained: acc.followersGained + Number(r.followersGained || 0),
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
      followersGained: 0,
    }
  );

  const engagementTotal = totals.likes + totals.comments + totals.shares;
  const engagementRate =
    totals.reach > 0 ? Number(((engagementTotal / totals.reach) * 100).toFixed(2)) : 0;

  const topPosts = db
    .prepare(
      `SELECT id, title, platform, status, category, created_at FROM posts
       WHERE workspace_id = ? ORDER BY updated_at DESC LIMIT 8`
    )
    .all(workspaceId) as Array<{
    id: string;
    title: string;
    platform: string;
    status: string;
    category: string;
    created_at: string;
  }>;

  const isSampleData = series.length > 0;

  res.json({
    isSampleData,
    dataNotice: isSampleData
      ? 'Sample / Demo Analytics Data: Connect official platform OAuth integrations in Social Accounts to replace demo metrics with live API insights.'
      : 'No platform analytics synced yet. Connect official platform OAuth integrations to pull live metrics.',
    range: { startDate, endDate },
    totals: { ...totals, engagementRate },
    series,
    platformBreakdown,
    categoryPerformance,
    topPosts: topPosts.map((p, idx) => ({
      ...p,
      sampleReach: isSampleData ? Math.max(850, 4800 - idx * 540) : 0,
      sampleEngagementRate: isSampleData ? Number(Math.max(2.1, 6.4 - idx * 0.45).toFixed(1)) : 0,
    })),
  });
});

router.get('/analytics/export.csv', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const { range = '30d', start, end } = req.query as Record<string, string>;
  const { startDate, endDate } = resolveDateRange(range, start, end);

  const rows = db
    .prepare(
      `SELECT metric_date, platform, reach, impressions, likes, comments, shares, saves, clicks, video_views, followers_gained, is_sample_data
       FROM analytics WHERE workspace_id = ? AND metric_date >= ? AND metric_date <= ? ORDER BY metric_date ASC`
    )
    .all(workspaceId, startDate, endDate) as Array<Record<string, unknown>>;

  const header =
    'Date,Platform,Reach,Impressions,Likes,Comments,Shares,Saves,Clicks,VideoViews,FollowersGained,DataType';
  const lines = rows.map((r) =>
    [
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
      r.is_sample_data ? 'SampleDemoData' : 'LiveAPI',
    ].join(',')
  );
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="socialflow-analytics-${startDate}-to-${endDate}.csv"`);
  res.send([header, ...lines].join('\n'));
});

// ========================
// TEAM MANAGEMENT, TASKS, WORKFLOWS, ACTIVITY LOGS (MODULE 15)
// ========================
router.get('/team', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const members = db
    .prepare(`SELECT * FROM team_members WHERE workspace_id = ? ORDER BY invited_at ASC`)
    .all(workspaceId) as Array<Record<string, unknown>>;

  const tasks = db
    .prepare(`SELECT * FROM team_tasks WHERE workspace_id = ? ORDER BY created_at DESC`)
    .all(workspaceId);

  const workflow = db
    .prepare(`SELECT * FROM approval_workflows WHERE workspace_id = ? LIMIT 1`)
    .get(workspaceId) as Record<string, unknown> | undefined;

  const activityLogs = db
    .prepare(`SELECT * FROM activity_logs WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 30`)
    .all(workspaceId);

  res.json({
    members: members.map((m) => ({
      ...m,
      permissions: (() => {
        try {
          return JSON.parse((m.permissions_json as string) || '{}');
        } catch {
          return {};
        }
      })(),
    })),
    tasks,
    workflow: workflow
      ? {
          ...workflow,
          stages: (() => {
            try {
              return JSON.parse((workflow.stages_json as string) || '[]');
            } catch {
              return [];
            }
          })(),
        }
      : null,
    activityLogs,
  });
});

router.post('/team/invite', requirePermission('manageTeam'), (req: AuthedRequest, res) => {
  const { workspaceId, userId, fullName } = req.auth!;
  const schema = z.object({
    fullName: z.string().min(2).max(100),
    email: z.string().email().max(150),
    role: z.enum(ALL_ROLES),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid team member details.' });
    return;
  }

  const email = parsed.data.email.toLowerCase().trim();
  const exists = db
    .prepare(`SELECT id FROM team_members WHERE workspace_id = ? AND email = ?`)
    .get(workspaceId, email);
  if (exists) {
    res.status(409).json({ error: 'This email is already part of the workspace.' });
    return;
  }

  const id = `tm_${crypto.randomUUID()}`;
  const perms = DEFAULT_ROLE_PERMISSIONS[parsed.data.role] || DEFAULT_ROLE_PERMISSIONS.Viewer;
  db.prepare(
    `INSERT INTO team_members (id, workspace_id, email, full_name, role, status, permissions_json)
     VALUES (?, ?, ?, ?, ?, 'Invited', ?)`
  ).run(id, workspaceId, email, parsed.data.fullName.trim(), parsed.data.role, JSON.stringify(perms));

  logActivity(workspaceId, fullName, `Invited Team Member (${parsed.data.role})`, 'Team', parsed.data.fullName.trim());
  createNotification(
    workspaceId,
    'Team Member Invited',
    `${parsed.data.fullName.trim()} (${parsed.data.role}) was invited to the workspace.`,
    'info',
    userId
  );

  const member = db.prepare(`SELECT * FROM team_members WHERE id = ?`).get(id) as Record<string, unknown>;
  res.status(201).json({ member: { ...member, permissions: perms } });
});

router.patch('/team/:id', requirePermission('manageTeam'), (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const schema = z.object({
    role: z.enum(ALL_ROLES).optional(),
    assignedTasks: z.number().int().min(0).max(500).optional(),
    permissions: z.record(z.boolean()).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid team update payload.' });
    return;
  }

  const memberId = String(req.params.id);
  const existing = db
    .prepare(`SELECT role, permissions_json, assigned_tasks FROM team_members WHERE id = ? AND workspace_id = ?`)
    .get(memberId, workspaceId) as
    | { role: string; permissions_json: string; assigned_tasks: number }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Team member not found.' });
    return;
  }

  const nextRole = parsed.data.role || existing.role;
  const nextPerms =
    parsed.data.permissions ||
    (parsed.data.role
      ? DEFAULT_ROLE_PERMISSIONS[parsed.data.role]
      : JSON.parse(existing.permissions_json || '{}'));
  const nextTasks =
    parsed.data.assignedTasks !== undefined ? parsed.data.assignedTasks : existing.assigned_tasks;

  db.prepare(
    `UPDATE team_members SET role = ?, permissions_json = ?, assigned_tasks = ? WHERE id = ? AND workspace_id = ?`
  ).run(nextRole, JSON.stringify(nextPerms), nextTasks, memberId, workspaceId);

  res.json({ success: true });
});

router.delete('/team/:id', requirePermission('manageTeam'), (req: AuthedRequest, res) => {
  const { workspaceId, userId } = req.auth!;
  const memberId = String(req.params.id);
  const target = db
    .prepare(`SELECT user_id FROM team_members WHERE id = ? AND workspace_id = ?`)
    .get(memberId, workspaceId) as { user_id: string | null } | undefined;

  if (!target) {
    res.status(404).json({ error: 'Team member not found.' });
    return;
  }
  if (target.user_id === userId) {
    res.status(400).json({ error: 'You cannot remove yourself from your own workspace.' });
    return;
  }

  db.prepare(`DELETE FROM team_members WHERE id = ? AND workspace_id = ?`).run(memberId, workspaceId);
  res.json({ success: true });
});

router.post('/tasks', requirePermission('createPosts'), (req: AuthedRequest, res) => {
  const { workspaceId, fullName } = req.auth!;
  const schema = z.object({
    title: z.string().min(2).max(200),
    postId: z.string().optional().default(''),
    assigneeId: z.string().optional().default(''),
    assigneeName: z.string().optional().default(''),
    dueDate: z.string().optional().default(''),
    priority: z.enum(['Low', 'Medium', 'High']).optional().default('Medium'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Task title is required.' });
    return;
  }
  const id = `tsk_${crypto.randomUUID().slice(0, 8)}`;
  const d = parsed.data;
  db.prepare(
    `INSERT INTO team_tasks (id, workspace_id, post_id, assignee_id, assignee_name, title, due_date, priority, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Open')`
  ).run(id, workspaceId, d.postId, d.assigneeId, d.assigneeName, d.title.trim(), d.dueDate, d.priority);

  logActivity(workspaceId, fullName, 'Assigned Task', 'Task', d.title.trim());
  res.status(201).json({ task: db.prepare(`SELECT * FROM team_tasks WHERE id = ?`).get(id) });
});

router.patch('/tasks/:id', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const schema = z.object({ status: z.enum(['Open', 'In Progress', 'Completed']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid task status.' });
    return;
  }
  db.prepare(`UPDATE team_tasks SET status = ? WHERE id = ? AND workspace_id = ?`).run(
    parsed.data.status,
    String(req.params.id),
    workspaceId
  );
  res.json({ success: true });
});

router.patch('/workflows', requirePermission('manageWorkspace'), (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const schema = z.object({ stages: z.array(z.string()).min(2), requireManagerApproval: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid approval workflow configuration.' });
    return;
  }
  db.prepare(
    `UPDATE approval_workflows SET stages_json = ?, require_manager_approval = ?, updated_at = datetime('now') WHERE workspace_id = ?`
  ).run(JSON.stringify(parsed.data.stages), parsed.data.requireManagerApproval ? 1 : 0, workspaceId);
  res.json({ success: true });
});

// ========================
// SETTINGS, THEME, BRAND, NOTIFICATIONS (MODULES 16 & 21)
// ========================
router.patch('/workspace', requirePermission('manageWorkspace'), (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const schema = z.object({
    name: z.string().min(2).max(100).optional(),
    industry: z.string().max(100).optional(),
    monthlyGoal: z.number().int().min(1).max(1000).optional(),
    weeklyGoal: z.number().int().min(1).max(200).optional(),
    timezone: z.string().max(80).optional(),
    defaultTone: z.string().max(40).optional(),
    planTier: z.string().max(60).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid workspace settings.' });
    return;
  }

  const existing = db
    .prepare(
      `SELECT name, industry, monthly_goal, weekly_goal, timezone, default_tone, plan_tier FROM workspaces WHERE id = ?`
    )
    .get(workspaceId) as {
    name: string;
    industry: string;
    monthly_goal: number;
    weekly_goal: number;
    timezone: string;
    default_tone: string;
    plan_tier: string;
  };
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

router.patch('/profile', (req: AuthedRequest, res) => {
  const { userId } = req.auth!;
  const schema = z.object({
    fullName: z.string().min(2).max(100).optional(),
    jobTitle: z.string().max(100).optional(),
    themePreference: z.enum(['light', 'dark']).optional(),
    twoFactorEnabled: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile data.' });
    return;
  }

  const existing = db
    .prepare(`SELECT full_name, job_title, theme_preference, two_factor_enabled FROM users WHERE id = ?`)
    .get(userId) as {
    full_name: string;
    job_title: string;
    theme_preference: string;
    two_factor_enabled: number;
  };
  const nextFullName = parsed.data.fullName ?? existing.full_name;
  db.prepare(
    `UPDATE users SET full_name = ?, job_title = ?, theme_preference = ?, two_factor_enabled = ? WHERE id = ?`
  ).run(
    nextFullName,
    parsed.data.jobTitle ?? existing.job_title,
    parsed.data.themePreference ?? existing.theme_preference,
    parsed.data.twoFactorEnabled !== undefined
      ? parsed.data.twoFactorEnabled
        ? 1
        : 0
      : existing.two_factor_enabled,
    userId
  );

  if (parsed.data.fullName) {
    db.prepare(`UPDATE team_members SET full_name = ? WHERE user_id = ?`).run(nextFullName, userId);
  }

  const user = db
    .prepare(
      `SELECT id, email, full_name, avatar_url, job_title, theme_preference, two_factor_enabled, email_verified FROM users WHERE id = ?`
    )
    .get(userId);
  res.json({ user });
});

router.post('/profile/avatar', upload.single('avatar'), (req: AuthedRequest, res) => {
  const { userId } = req.auth!;
  if (!req.file) {
    res.status(400).json({ error: 'Please choose an image file to upload.' });
    return;
  }
  if (!req.file.mimetype.startsWith('image/')) {
    fs.unlink(req.file.path, () => {});
    res.status(400).json({ error: 'Profile picture must be an image (PNG, JPG, WebP, or GIF).' });
    return;
  }

  const avatarUrl = `/uploads/${req.file.filename}`;
  db.prepare(`UPDATE users SET avatar_url = ? WHERE id = ?`).run(avatarUrl, userId);
  const user = db
    .prepare(
      `SELECT id, email, full_name, avatar_url, job_title, theme_preference, two_factor_enabled, email_verified FROM users WHERE id = ?`
    )
    .get(userId);
  res.json({ user });
});

router.delete('/profile/avatar', (req: AuthedRequest, res) => {
  const { userId } = req.auth!;
  db.prepare(`UPDATE users SET avatar_url = '' WHERE id = ?`).run(userId);
  const user = db
    .prepare(
      `SELECT id, email, full_name, avatar_url, job_title, theme_preference, two_factor_enabled, email_verified FROM users WHERE id = ?`
    )
    .get(userId);
  res.json({ user });
});

router.patch('/profile/password', (req: AuthedRequest, res) => {
  const { userId, sessionJti } = req.auth!;
  const schema = z.object({
    currentPassword: z.string().min(1, 'Current password is required.'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters long.')
      .max(128)
      .refine((pw) => /[A-Za-z]/.test(pw) && /\d/.test(pw), 'New password must include both letters and numbers.'),
    confirmPassword: z.string(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password details.' });
    return;
  }
  if (parsed.data.newPassword !== parsed.data.confirmPassword) {
    res.status(400).json({ error: 'New passwords do not match.' });
    return;
  }

  const row = db.prepare(`SELECT password_hash FROM users WHERE id = ?`).get(userId) as
    | { password_hash: string }
    | undefined;
  if (!row || !verifyPassword(parsed.data.currentPassword, row.password_hash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }

  db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).run(
    hashPassword(parsed.data.newPassword),
    userId
  );
  revokeAllUserSessions(userId, sessionJti);
  res.json({ success: true, message: 'Password updated successfully.' });
});

router.post('/profile/email-change/request', (req: AuthedRequest, res) => {
  const { userId } = req.auth!;
  const schema = z.object({
    newEmail: z.string().trim().email('Please enter a valid new email address.').max(150),
    currentPassword: z.string().min(1, 'Current password is required to change your email.'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid email change request.' });
    return;
  }

  const nextEmail = parsed.data.newEmail.toLowerCase().trim();
  const currentUser = db
    .prepare(`SELECT email, password_hash FROM users WHERE id = ?`)
    .get(userId) as { email: string; password_hash: string } | undefined;
  if (!currentUser || !verifyPassword(parsed.data.currentPassword, currentUser.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }
  if (currentUser.email.toLowerCase() === nextEmail) {
    res.status(400).json({ error: 'Please enter a different email address.' });
    return;
  }
  const taken = db.prepare(`SELECT id FROM users WHERE email = ? AND id != ?`).get(nextEmail, userId);
  if (taken) {
    res.status(409).json({ error: 'That email address is already registered to another account.' });
    return;
  }

  db.prepare(
    `UPDATE auth_tokens SET used_at = datetime('now') WHERE user_id = ? AND purpose = 'email_change' AND used_at = ''`
  ).run(userId);
  const rawToken = crypto.randomBytes(24).toString('hex');
  const code = String(crypto.randomInt(100000, 1000000));
  const hash = (v: string) => crypto.createHash('sha256').update(v).digest('hex');

  db.prepare(
    `INSERT INTO auth_tokens (id, user_id, purpose, target_email, token_hash, code_hash, expires_at)
     VALUES (?, ?, 'email_change', ?, ?, ?, ?)`
  ).run(
    `tok_${crypto.randomUUID()}`,
    userId,
    nextEmail,
    hash(rawToken),
    hash(code),
    Date.now() + 15 * 60 * 1000
  );

  res.json({
    success: true,
    pendingEmail: nextEmail,
    deliveryMode: 'local_preview',
    previewCode: code,
    message: 'Verification code generated for your new email address.',
  });
});

router.post('/profile/email-change/confirm', (req: AuthedRequest, res) => {
  const { userId, workspaceId, sessionJti, rememberMe } = req.auth!;
  const schema = z.object({ code: z.string().trim().min(4, 'Verification code is required.') });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Verification code is required.' });
    return;
  }

  const hash = (v: string) => crypto.createHash('sha256').update(v).digest('hex');
  const tok = db
    .prepare(
      `SELECT id, target_email, code_hash, expires_at, attempts
       FROM auth_tokens
       WHERE user_id = ? AND purpose = 'email_change' AND used_at = ''
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(userId) as
    | { id: string; target_email: string; code_hash: string; expires_at: number; attempts: number }
    | undefined;

  if (!tok || Date.now() > tok.expires_at) {
    res.status(400).json({ error: 'Email change verification expired. Please request a new code.' });
    return;
  }
  if (tok.attempts >= 5) {
    res.status(429).json({ error: 'Too many invalid attempts. Please request a new code.' });
    return;
  }
  if (tok.code_hash !== hash(parsed.data.code)) {
    db.prepare(`UPDATE auth_tokens SET attempts = attempts + 1 WHERE id = ?`).run(tok.id);
    res.status(400).json({ error: 'Incorrect verification code.' });
    return;
  }

  const collision = db
    .prepare(`SELECT id FROM users WHERE email = ? AND id != ?`)
    .get(tok.target_email, userId);
  if (collision) {
    res.status(409).json({ error: 'Email address is already in use.' });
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
    req.get('user-agent') || ''
  );
  if (sessionJti) revokeSession(sessionJti);
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    ...(rememberMe ? { maxAge: SESSION_REMEMBER_MS } : {}),
    path: '/',
  });

  const user = db
    .prepare(
      `SELECT id, email, full_name, avatar_url, job_title, theme_preference, two_factor_enabled, email_verified FROM users WHERE id = ?`
    )
    .get(userId);
  res.json({ user, message: 'Email address updated and verified.' });
});

router.get('/profile/sessions', (req: AuthedRequest, res) => {
  const { userId, sessionJti } = req.auth!;
  const rows = db
    .prepare(
      `SELECT id, token_jti, remember_me, user_agent, expires_at, created_at
       FROM sessions
       WHERE user_id = ? AND revoked_at = '' AND expires_at > ?
       ORDER BY created_at DESC LIMIT 15`
    )
    .all(userId, Date.now()) as Array<Record<string, unknown>>;

  res.json({
    sessions: rows.map((s) => ({
      ...s,
      isCurrent: s.token_jti === sessionJti,
    })),
  });
});

router.delete('/profile/sessions/:jti', (req: AuthedRequest, res) => {
  const { userId, sessionJti } = req.auth!;
  const targetJti = String(req.params.jti || '');
  if (!targetJti || targetJti === sessionJti) {
    res.status(400).json({ error: 'Use Logout to sign out of your current session.' });
    return;
  }
  db.prepare(
    `UPDATE sessions SET revoked_at = datetime('now') WHERE user_id = ? AND token_jti = ? AND revoked_at = ''`
  ).run(userId, targetJti);
  res.json({ success: true });
});

router.get('/settings/preferences', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const notifPrefs = db
    .prepare(`SELECT * FROM notification_preferences WHERE workspace_id = ?`)
    .get(workspaceId);
  const brand = db.prepare(`SELECT * FROM brand_settings WHERE workspace_id = ?`).get(workspaceId);
  res.json({ notificationPreferences: notifPrefs, brandSettings: brand });
});

router.patch('/settings/notifications', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const d = req.body as Record<string, boolean>;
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

router.patch('/settings/brand', requirePermission('manageWorkspace'), (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const schema = z.object({
    brandVoice: z.string().max(1000).optional(),
    targetAudience: z.string().max(1000).optional(),
    pillars: z.array(z.string()).optional(),
    competitors: z.array(z.string()).optional(),
    whiteLabelName: z.string().max(120).optional(),
    reportFooter: z.string().max(300).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid brand settings.' });
    return;
  }
  const existing = db
    .prepare(`SELECT * FROM brand_settings WHERE workspace_id = ?`)
    .get(workspaceId) as Record<string, string>;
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

router.get('/notifications', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const items = db
    .prepare(`SELECT * FROM notifications WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 30`)
    .all(workspaceId);
  res.json({ notifications: items });
});

router.patch('/notifications/read-all', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE workspace_id = ?`).run(workspaceId);
  res.json({ success: true });
});

router.get('/system/status', (_req: AuthedRequest, res) => {
  res.json({
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
    databaseEngine: 'SQLite (node:sqlite) + PostgreSQL/Supabase schema ready',
  });
});

export default router;
