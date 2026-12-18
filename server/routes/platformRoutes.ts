import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db, logActivity, createNotification } from '../db.ts';
import { requireAuth, requirePermission, type AuthedRequest } from '../auth.ts';

const router = Router();
router.use(requireAuth);

// ========================
// MODULE 11: CAMPAIGN MANAGEMENT
// ========================
router.get('/campaigns', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const rows = db
    .prepare(
      `SELECT c.*, COUNT(p.id) AS post_count
       FROM campaigns c
       LEFT JOIN posts p ON p.campaign_id = c.id
       WHERE c.workspace_id = ?
       GROUP BY c.id
       ORDER BY c.created_at DESC`
    )
    .all(workspaceId);
  res.json({ campaigns: rows });
});

router.post('/campaigns', requirePermission('manageCampaigns'), (req: AuthedRequest, res) => {
  const { workspaceId, fullName } = req.auth!;
  const schema = z.object({
    name: z.string().min(2).max(120),
    objective: z.string().min(2).max(60),
    description: z.string().max(1000).optional().default(''),
    startDate: z.string().min(8),
    endDate: z.string().min(8),
    budget: z.number().min(0).optional().default(0),
    status: z.enum(['Planned', 'Active', 'Paused', 'Completed']).optional().default('Active'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid campaign details.' });
    return;
  }
  const d = parsed.data;
  const id = `camp_${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO campaigns (id, workspace_id, name, objective, description, status, start_date, end_date, budget, is_sample_metrics)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
  ).run(id, workspaceId, d.name.trim(), d.objective, d.description, d.status, d.startDate, d.endDate, d.budget);

  logActivity(workspaceId, fullName, 'Created Campaign', 'Campaign', d.name.trim());
  const row = db.prepare(`SELECT *, 0 AS post_count FROM campaigns WHERE id = ?`).get(id);
  res.status(201).json({ campaign: row });
});

router.patch('/campaigns/:id', requirePermission('manageCampaigns'), (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const schema = z.object({
    status: z.enum(['Planned', 'Active', 'Paused', 'Completed']).optional(),
    budget: z.number().min(0).optional(),
    name: z.string().min(2).max(120).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid campaign update.' });
    return;
  }
  const id = String(req.params.id);
  const existing = db
    .prepare(`SELECT name, status, budget FROM campaigns WHERE id = ? AND workspace_id = ?`)
    .get(id, workspaceId) as { name: string; status: string; budget: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Campaign not found.' });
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

router.delete('/campaigns/:id', requirePermission('manageCampaigns'), (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  db.prepare(`DELETE FROM campaigns WHERE id = ? AND workspace_id = ?`).run(
    String(req.params.id),
    workspaceId
  );
  res.json({ success: true });
});

// ========================
// MODULE 8: SOCIAL MEDIA UNIFIED INBOX
// ========================
router.get('/inbox', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const { filter = 'All', platform = 'All', search = '' } = req.query as Record<string, string>;

  let sql = `SELECT * FROM inbox_conversations WHERE workspace_id = ?`;
  const params: string[] = [workspaceId];

  if (platform && platform !== 'All') {
    sql += ` AND platform = ?`;
    params.push(platform);
  }
  if (filter === 'Unread') sql += ` AND status = 'Unread'`;
  else if (filter === 'Replied') sql += ` AND status = 'Replied'`;
  else if (filter === 'Pending') sql += ` AND status = 'Pending'`;
  else if (filter === 'Assigned') sql += ` AND assigned_to != ''`;
  else if (filter === 'Priority') sql += ` AND priority = 'High'`;

  if (search.trim()) {
    sql += ` AND (sender_name LIKE ? OR sender_handle LIKE ? OR preview_text LIKE ?)`;
    const like = `%${search.trim()}%`;
    params.push(like, like, like);
  }
  sql += ` ORDER BY last_message_at DESC`;

  const conversations = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  const enriched = conversations.map((c) => {
    const messages = db
      .prepare(`SELECT * FROM inbox_messages WHERE conversation_id = ? ORDER BY created_at ASC`)
      .all(String(c.id));
    return {
      ...c,
      labels: (() => {
        try {
          return JSON.parse((c.labels_json as string) || '[]');
        } catch {
          return [];
        }
      })(),
      messages,
    };
  });

  const savedReplies = db
    .prepare(`SELECT * FROM saved_replies WHERE workspace_id = ? ORDER BY created_at DESC`)
    .all(workspaceId);

  res.json({
    conversations: enriched,
    savedReplies,
    apiNotice:
      'Showing sample inbox threads for demonstration. Live comment & DM replies activate when official platform OAuth permissions (e.g., pages_messaging, instagram_manage_comments) are connected.',
  });
});

router.post('/inbox/:id/reply', (req: AuthedRequest, res) => {
  const { workspaceId, fullName } = req.auth!;
  const convId = String(req.params.id);
  const conv = db
    .prepare(`SELECT id, api_supported FROM inbox_conversations WHERE id = ? AND workspace_id = ?`)
    .get(convId, workspaceId) as { id: string; api_supported: number } | undefined;
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }

  const schema = z.object({ body: z.string().min(1).max(2000) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Reply cannot be empty.' });
    return;
  }

  const msgId = `msg_${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO inbox_messages (id, conversation_id, sender_type, sender_name, body) VALUES (?, ?, 'team', ?, ?)`
  ).run(msgId, convId, fullName, parsed.data.body.trim());

  db.prepare(
    `UPDATE inbox_conversations SET status = 'Replied', last_message_at = datetime('now') WHERE id = ?`
  ).run(convId);

  logActivity(workspaceId, fullName, 'Replied in Inbox', 'Inbox', convId);
  res.status(201).json({
    message: db.prepare(`SELECT * FROM inbox_messages WHERE id = ?`).get(msgId),
    dispatchedExternally: Boolean(conv.api_supported),
  });
});

router.patch('/inbox/:id', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const convId = String(req.params.id);
  const existing = db
    .prepare(`SELECT * FROM inbox_conversations WHERE id = ? AND workspace_id = ?`)
    .get(convId, workspaceId) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }

  const body = req.body as {
    status?: string;
    priority?: string;
    assignedTo?: string;
    internalNotes?: string;
    labels?: string[];
    isLiked?: boolean;
  };

  db.prepare(
    `UPDATE inbox_conversations SET status = ?, priority = ?, assigned_to = ?, internal_notes = ?, labels_json = ?, is_liked = ? WHERE id = ?`
  ).run(
    body.status ?? String(existing.status),
    body.priority ?? String(existing.priority),
    body.assignedTo ?? String(existing.assigned_to || ''),
    body.internalNotes ?? String(existing.internal_notes || ''),
    body.labels ? JSON.stringify(body.labels) : String(existing.labels_json || '[]'),
    body.isLiked !== undefined ? (body.isLiked ? 1 : 0) : Number(existing.is_liked || 0),
    convId
  );
  res.json({ success: true });
});

router.post('/inbox/saved-replies', requirePermission('createPosts'), (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const schema = z.object({ title: z.string().min(1).max(80), body: z.string().min(1).max(1000), category: z.string().optional().default('General') });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid saved reply.' });
    return;
  }
  const id = `sr_${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`INSERT INTO saved_replies (id, workspace_id, title, category, body) VALUES (?, ?, ?, ?, ?)`).run(
    id,
    workspaceId,
    parsed.data.title.trim(),
    parsed.data.category,
    parsed.data.body.trim()
  );
  res.status(201).json({ reply: db.prepare(`SELECT * FROM saved_replies WHERE id = ?`).get(id) });
});

router.delete('/inbox/saved-replies/:id', (req: AuthedRequest, res) => {
  db.prepare(`DELETE FROM saved_replies WHERE id = ? AND workspace_id = ?`).run(
    String(req.params.id),
    req.auth!.workspaceId
  );
  res.json({ success: true });
});

// ========================
// MODULE 9: SOCIAL LISTENING & BRAND MONITORING
// ========================
router.get('/listening', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const monitors = db
    .prepare(`SELECT * FROM listening_monitors WHERE workspace_id = ? ORDER BY created_at DESC`)
    .all(workspaceId);
  const mentions = db
    .prepare(`SELECT * FROM listening_mentions WHERE workspace_id = ? ORDER BY mentioned_at DESC`)
    .all(workspaceId) as Array<Record<string, unknown>>;

  const summary = {
    total: mentions.length,
    positive: mentions.filter((m) => m.sentiment === 'Positive').length,
    negative: mentions.filter((m) => m.sentiment === 'Negative').length,
    neutral: mentions.filter((m) => m.sentiment === 'Neutral').length,
    alerts: mentions.filter((m) => Boolean(m.is_alert)).length,
  };

  res.json({
    monitors,
    mentions,
    summary,
    coverageNotice:
      'Sample Listening Stream: Public keyword & mention streams vary by platform API policy (X Search API, Threads/Instagram Hashtag Search). Connect authorized API keys to stream live mentions.',
  });
});

router.post('/listening/monitors', requirePermission('createPosts'), (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const schema = z.object({ keyword: z.string().min(2).max(100), kind: z.enum(['Brand', 'Competitor', 'Hashtag', 'Keyword']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Monitor keyword is required.' });
    return;
  }
  const id = `mon_${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`INSERT INTO listening_monitors (id, workspace_id, keyword, kind) VALUES (?, ?, ?, ?)`).run(
    id,
    workspaceId,
    parsed.data.keyword.trim(),
    parsed.data.kind
  );
  res.status(201).json({ monitor: db.prepare(`SELECT * FROM listening_monitors WHERE id = ?`).get(id) });
});

router.delete('/listening/monitors/:id', (req: AuthedRequest, res) => {
  db.prepare(`DELETE FROM listening_monitors WHERE id = ? AND workspace_id = ?`).run(
    String(req.params.id),
    req.auth!.workspaceId
  );
  res.json({ success: true });
});

// ========================
// MODULE 17: CONTENT STRATEGY & PLANNING
// ========================
router.get('/strategy', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const brand = db.prepare(`SELECT * FROM brand_settings WHERE workspace_id = ?`).get(workspaceId);
  const plans = db
    .prepare(`SELECT * FROM strategy_plans WHERE workspace_id = ? ORDER BY created_at DESC`)
    .all(workspaceId) as Array<Record<string, unknown>>;

  res.json({
    brandSettings: brand,
    plans: plans.map((p) => ({
      ...p,
      platforms: JSON.parse(String(p.platforms_json || '[]')),
      planItems: JSON.parse(String(p.plan_items_json || '[]')),
    })),
  });
});

router.post('/strategy/plans', requirePermission('createPosts'), (req: AuthedRequest, res) => {
  const { workspaceId, userId, fullName } = req.auth!;
  const schema = z.object({
    title: z.string().min(2).max(150),
    businessName: z.string().min(1),
    industry: z.string().min(1),
    goal: z.string().min(1),
    platforms: z.array(z.string()),
    planItems: z.array(
      z.object({
        dayOffset: z.number().int().min(1),
        title: z.string().min(1),
        platform: z.string().min(1),
        category: z.string().min(1),
        format: z.string().default('Single Image'),
        caption: z.string().default(''),
        hashtags: z.array(z.string()).default([]),
      })
    ),
    saveToCalendar: z.boolean().optional().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid strategy plan payload.' });
    return;
  }
  const d = parsed.data;
  const planId = `strat_${crypto.randomUUID().slice(0, 8)}`;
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
    const baseDate = new Date();
    for (const item of d.planItems) {
      const targetDate = new Date(baseDate);
      targetDate.setDate(targetDate.getDate() + item.dayOffset);
      const dateStr = targetDate.toISOString().slice(0, 10);
      const postId = `post_${crypto.randomUUID()}`;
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
      ).run(`sched_${crypto.randomUUID()}`, workspaceId, postId, dateStr, `${dateStr}T10:00:00`);
      createdPostsCount++;
    }
    createNotification(
      workspaceId,
      '30-Day Strategy Applied',
      `Scheduled ${createdPostsCount} posts from "${d.title}" to your Content Calendar.`,
      'success',
      userId
    );
  }

  logActivity(workspaceId, fullName, 'Saved Strategy Plan', 'Strategy', d.title.trim());
  res.status(201).json({ planId, createdPostsCount });
});

// ========================
// MODULE 18: AUTOMATION CENTER
// ========================
router.get('/automations', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const rules = db
    .prepare(`SELECT * FROM automations WHERE workspace_id = ? ORDER BY created_at DESC`)
    .all(workspaceId);
  res.json({ automations: rules });
});

router.post('/automations', requirePermission('manageAutomations'), (req: AuthedRequest, res) => {
  const { workspaceId, fullName } = req.auth!;
  const schema = z.object({
    name: z.string().min(2).max(120),
    triggerEvent: z.string().min(2).max(120),
    conditionExpr: z.string().max(200).optional().default('Always'),
    actionType: z.string().min(2).max(120),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid automation rule.' });
    return;
  }
  const id = `auto_${crypto.randomUUID().slice(0, 8)}`;
  const d = parsed.data;
  db.prepare(
    `INSERT INTO automations (id, workspace_id, name, trigger_event, condition_expr, action_type, is_enabled)
     VALUES (?, ?, ?, ?, ?, ?, 1)`
  ).run(id, workspaceId, d.name.trim(), d.triggerEvent, d.conditionExpr, d.actionType);
  logActivity(workspaceId, fullName, 'Created Automation Rule', 'Automation', d.name.trim());
  res.status(201).json({ automation: db.prepare(`SELECT * FROM automations WHERE id = ?`).get(id) });
});

router.patch('/automations/:id', requirePermission('manageAutomations'), (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const schema = z.object({ isEnabled: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid toggle payload.' });
    return;
  }
  db.prepare(`UPDATE automations SET is_enabled = ? WHERE id = ? AND workspace_id = ?`).run(
    parsed.data.isEnabled ? 1 : 0,
    String(req.params.id),
    workspaceId
  );
  res.json({ success: true });
});

router.delete('/automations/:id', requirePermission('manageAutomations'), (req: AuthedRequest, res) => {
  db.prepare(`DELETE FROM automations WHERE id = ? AND workspace_id = ?`).run(
    String(req.params.id),
    req.auth!.workspaceId
  );
  res.json({ success: true });
});

// ========================
// MODULE 20: CLIENT REPORTING & PRESENTATION
// ========================
router.get('/reports', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const reports = db
    .prepare(`SELECT * FROM reports WHERE workspace_id = ? ORDER BY created_at DESC`)
    .all(workspaceId);
  const brand = db.prepare(`SELECT * FROM brand_settings WHERE workspace_id = ?`).get(workspaceId);
  res.json({ reports, brandSettings: brand });
});

router.post('/reports', (req: AuthedRequest, res) => {
  const { workspaceId, fullName } = req.auth!;
  const schema = z.object({
    title: z.string().min(2).max(150),
    reportType: z.enum(['Weekly', 'Monthly', 'Campaign', 'Account Performance', 'Follower Growth', 'Engagement']),
    startDate: z.string().min(8),
    endDate: z.string().min(8),
    brandLabel: z.string().max(120).optional().default('SocialFlow AI'),
    summaryNotes: z.string().max(2000).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid report parameters.' });
    return;
  }
  const id = `rep_${crypto.randomUUID().slice(0, 8)}`;
  const d = parsed.data;
  db.prepare(
    `INSERT INTO reports (id, workspace_id, title, report_type, start_date, end_date, brand_label, summary_notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, workspaceId, d.title.trim(), d.reportType, d.startDate, d.endDate, d.brandLabel, d.summaryNotes);
  logActivity(workspaceId, fullName, 'Generated Client Report', 'Report', d.title.trim());
  res.status(201).json({ report: db.prepare(`SELECT * FROM reports WHERE id = ?`).get(id) });
});

router.delete('/reports/:id', (req: AuthedRequest, res) => {
  db.prepare(`DELETE FROM reports WHERE id = ? AND workspace_id = ?`).run(
    String(req.params.id),
    req.auth!.workspaceId
  );
  res.json({ success: true });
});

export default router;
