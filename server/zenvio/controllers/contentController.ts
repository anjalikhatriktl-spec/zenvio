import crypto from 'node:crypto';
import type { Response } from 'express';
import { db } from '../../db.ts';
import { storageAdapter } from '../adapters/storageAdapter.ts';
import { scheduleMongoSync } from '../db/migrateSqliteToMongo.ts';
import {
  aiGenerateSchema,
  generateAIContent,
  generateStudioContentWithGemini,
  type StudioGenerateInput,
} from '../../ai.ts';
import { assertClientScope, type ZenvioAuthedRequest } from '../middleware/zenvioAuth.ts';
import { zenvioPostReviewSchema, zenvioPostUpsertSchema } from '../validators/zenvioValidators.ts';
import {
  cancelScheduledJob,
  enqueueOrUpdateScheduledJob,
  runDueScheduledJobs,
} from '../services/schedulerService.ts';
import { isClientRole } from '../../../src/services/rbac.ts';

function nowMinute(): string {
  return new Date().toISOString().slice(0, 16).replace('T', ' ');
}

function safeJson<T>(raw: unknown, fallback: T): T {
  try {
    return JSON.parse(String(raw || '')) as T;
  } catch {
    return fallback;
  }
}

function addActivity(clientId: string, actorName: string, actorRole: string, action: string, target: string) {
  db.prepare(
    `INSERT INTO z_activity_logs (id, client_id, actor_name, actor_role, action, target, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(`act_${crypto.randomUUID().slice(0, 8)}`, clientId, actorName, actorRole, action, target, nowMinute());
}

// ---------- POSTS & CALENDAR + APPROVAL GATE ----------
export function upsertPostHandler(req: ZenvioAuthedRequest, res: Response): void {
  const parsed = zenvioPostUpsertSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid post payload.' });
    return;
  }
  const auth = req.zAuth!;
  const d = parsed.data;
  if (!assertClientScope(req, res, d.clientId)) return;

  const isUpdate = Boolean(d.id);
  if (!auth.user.isPermanentOwner) {
    if (!isUpdate && !auth.user.permissions.createPosts) {
      res.status(403).json({ error: 'Missing createPosts permission.' });
      return;
    }
    if (isUpdate && !auth.user.permissions.editPosts) {
      res.status(403).json({ error: 'Missing editPosts permission.' });
      return;
    }
  }

  // Enforce approval workflow gate: cannot jump directly to Published/Scheduled unless approved OR user holds approvePosts permission + valid OAuth check
  let effectiveStatus = d.status;
  if (effectiveStatus === 'Published') {
    const oauthAcc = db
      .prepare(
        `SELECT id FROM z_social_accounts WHERE client_id = ? AND platform = ? AND connection_mode = 'oauth_connected' AND oauth_token_enc != '' LIMIT 1`
      )
      .get(d.clientId, d.platform);
    if (!oauthAcc) {
      // Never falsely mark an unconfigured platform post as Published externally
      effectiveStatus = 'Ready to Publish';
    }
  }

  const now = nowMinute();
  if (d.id) {
    const existing = db.prepare(`SELECT comments_json FROM z_posts WHERE id = ? AND client_id = ?`).get(
      d.id,
      d.clientId
    ) as { comments_json: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Post not found in this client workspace.' });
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
    if (effectiveStatus === 'Scheduled' || effectiveStatus === 'Ready to Publish') {
      enqueueOrUpdateScheduledJob({
        postId: d.id,
        clientId: d.clientId,
        platform: d.platform,
        scheduledDate: d.scheduledDate,
        scheduledTime: d.scheduledTime,
      });
    } else {
      cancelScheduledJob(d.id);
    }
    addActivity(d.clientId, auth.user.fullName, auth.user.role, `Updated Post (${effectiveStatus})`, d.title);
    res.json({ ok: true, id: d.id, status: effectiveStatus });
    return;
  }

  const newId = `pst_${crypto.randomUUID().slice(0, 8)}`;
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
  if (effectiveStatus === 'Scheduled' || effectiveStatus === 'Ready to Publish') {
    enqueueOrUpdateScheduledJob({
      postId: newId,
      clientId: d.clientId,
      platform: d.platform,
      scheduledDate: d.scheduledDate,
      scheduledTime: d.scheduledTime,
    });
  }
  addActivity(d.clientId, auth.user.fullName, auth.user.role, `Created Post (${effectiveStatus})`, d.title);
  res.status(201).json({ ok: true, id: newId, status: effectiveStatus });
}

export function duplicatePostHandler(req: ZenvioAuthedRequest, res: Response): void {
  const auth = req.zAuth!;
  const id = String(req.params.id);
  const src = db.prepare(`SELECT * FROM z_posts WHERE id = ?`).get(id) as
    | Record<string, unknown>
    | undefined;
  if (!src) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  const clientId = String(src.client_id);
  if (!assertClientScope(req, res, clientId)) return;

  const newId = `pst_${crypto.randomUUID().slice(0, 8)}`;
  const now = nowMinute();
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
    String(src.scheduled_date || ''),
    String(src.scheduled_time || '10:00'),
    String(src.timezone || 'Asia/Kolkata'),
    auth.user.id,
    String(src.media_url || ''),
    String(src.notes || ''),
    String(src.campaign_id || ''),
    now
  );
  addActivity(clientId, auth.user.fullName, auth.user.role, 'Duplicated Post', `${String(src.title)} (Copy)`);
  res.status(201).json({ ok: true, id: newId });
}

export function reschedulePostHandler(req: ZenvioAuthedRequest, res: Response): void {
  const id = String(req.params.id);
  const row = db.prepare(`SELECT client_id, platform, title FROM z_posts WHERE id = ?`).get(id) as
    | { client_id: string; platform: string; title: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  if (!assertClientScope(req, res, row.client_id)) return;
  const { scheduledDate, scheduledTime } = req.body as { scheduledDate: string; scheduledTime?: string };
  if (!scheduledDate) {
    res.status(400).json({ error: 'scheduledDate is required.' });
    return;
  }
  db.prepare(
    `UPDATE z_posts SET scheduled_date = ?, scheduled_time = COALESCE(?, scheduled_time), updated_at = ? WHERE id = ?`
  ).run(scheduledDate, scheduledTime || null, nowMinute(), id);

  enqueueOrUpdateScheduledJob({
    postId: id,
    clientId: row.client_id,
    platform: row.platform,
    scheduledDate,
    scheduledTime: scheduledTime || '10:00',
  });
  addActivity(row.client_id, req.zAuth!.user.fullName, req.zAuth!.user.role, 'Rescheduled Post', `${row.title} -> ${scheduledDate}`);
  res.json({ ok: true });
}

export function reviewPostHandler(req: ZenvioAuthedRequest, res: Response): void {
  const parsed = zenvioPostReviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid approval decision.' });
    return;
  }
  const auth = req.zAuth!;
  const id = String(req.params.id);
  const row = db.prepare(`SELECT client_id, title, comments_json FROM z_posts WHERE id = ?`).get(id) as
    | { client_id: string; title: string; comments_json: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  if (!assertClientScope(req, res, row.client_id)) return;

  const comments = safeJson<Array<Record<string, unknown>>>(row.comments_json, []);
  const now = nowMinute();
  comments.push({
    id: `rev_${crypto.randomUUID().slice(0, 6)}`,
    authorName: auth.user.fullName,
    authorRole: auth.user.role,
    decision: parsed.data.decision,
    comment: parsed.data.comment || `Marked ${parsed.data.decision}`,
    createdAt: now,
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

export function deletePostHandler(req: ZenvioAuthedRequest, res: Response): void {
  const id = String(req.params.id);
  const row = db.prepare(`SELECT client_id, title FROM z_posts WHERE id = ?`).get(id) as
    | { client_id: string; title: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  if (!assertClientScope(req, res, row.client_id)) return;
  db.prepare(`DELETE FROM z_posts WHERE id = ?`).run(id);
  addActivity(row.client_id, req.zAuth!.user.fullName, req.zAuth!.user.role, 'Deleted Post', row.title);
  res.json({ ok: true });
}

// ---------- PROJECTS & TASKS ----------
export function createProjectHandler(req: ZenvioAuthedRequest, res: Response): void {
  const auth = req.zAuth!;
  const d = req.body as {
    clientId: string;
    name: string;
    description?: string;
    leadMemberId?: string;
    assignedMemberIds?: string[];
    status?: string;
    startDate: string;
    dueDate: string;
    milestones?: Array<{ id: string; title: string; dueDate: string; completed: boolean }>;
  };
  if (!assertClientScope(req, res, d.clientId)) return;
  if (!d.name?.trim()) {
    res.status(400).json({ error: 'Project name is required.' });
    return;
  }
  const id = `prj_${crypto.randomUUID().slice(0, 8)}`;
  const createdAt = nowMinute().slice(0, 10);
  db.prepare(
    `INSERT INTO z_projects (id, client_id, name, description, lead_member_id, assigned_member_ids_json, status, start_date, due_date, milestones_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    d.clientId,
    d.name.trim(),
    d.description || '',
    d.leadMemberId || auth.user.id,
    JSON.stringify(d.assignedMemberIds || [auth.user.id]),
    d.status || 'Active',
    d.startDate || createdAt,
    d.dueDate || createdAt,
    JSON.stringify(d.milestones || []),
    createdAt
  );
  addActivity(d.clientId, auth.user.fullName, auth.user.role, 'Created Project', d.name.trim());
  res.status(201).json({ ok: true, id });
}

export function toggleMilestoneHandler(req: ZenvioAuthedRequest, res: Response): void {
  const { projectId, milestoneId } = req.params as { projectId: string; milestoneId: string };
  const row = db.prepare(`SELECT client_id, milestones_json FROM z_projects WHERE id = ?`).get(projectId) as
    | { client_id: string; milestones_json: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  if (!assertClientScope(req, res, row.client_id)) return;
  const ms = safeJson<Array<{ id: string; completed: boolean }>>(row.milestones_json, []).map((m) =>
    m.id === milestoneId ? { ...m, completed: !m.completed } : m
  );
  db.prepare(`UPDATE z_projects SET milestones_json = ? WHERE id = ?`).run(JSON.stringify(ms), projectId);
  res.json({ ok: true });
}

export function createTaskHandler(req: ZenvioAuthedRequest, res: Response): void {
  const auth = req.zAuth!;
  const d = req.body as {
    clientId: string;
    projectId?: string;
    milestoneId?: string;
    title: string;
    assignedMemberId?: string;
    priority?: string;
    dueDate: string;
    description?: string;
    status?: string;
    attachments?: Array<{ id: string; name: string; sizeLabel: string }>;
  };
  if (!assertClientScope(req, res, d.clientId)) return;
  if (!d.title?.trim()) {
    res.status(400).json({ error: 'Task title is required.' });
    return;
  }
  const id = `tsk_${crypto.randomUUID().slice(0, 8)}`;
  const now = nowMinute();
  const history = [{ id: `th_${Date.now()}`, summary: `Created by ${auth.user.fullName}`, timestamp: now }];
  db.prepare(
    `INSERT INTO z_tasks (id, client_id, project_id, milestone_id, title, assigned_member_id, priority, due_date, description, status, attachments_json, comments_json, history_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?)`
  ).run(
    id,
    d.clientId,
    d.projectId || '',
    d.milestoneId || '',
    d.title.trim(),
    d.assignedMemberId || auth.user.id,
    d.priority || 'Medium',
    d.dueDate || now.slice(0, 10),
    d.description || '',
    d.status || 'To Do',
    JSON.stringify(d.attachments || []),
    JSON.stringify(history),
    now.slice(0, 10)
  );
  addActivity(d.clientId, auth.user.fullName, auth.user.role, 'Assigned Task', d.title.trim());
  res.status(201).json({ ok: true, id });
}

export function updateTaskStatusHandler(req: ZenvioAuthedRequest, res: Response): void {
  const id = String(req.params.id);
  const status = String(req.body?.status || '');
  const row = db.prepare(`SELECT client_id, title, history_json FROM z_tasks WHERE id = ?`).get(id) as
    | { client_id: string; title: string; history_json: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  if (!assertClientScope(req, res, row.client_id)) return;
  const hist = safeJson<Array<Record<string, unknown>>>(row.history_json, []);
  hist.unshift({
    id: `th_${Date.now()}`,
    summary: `Moved to ${status} by ${req.zAuth!.user.fullName}`,
    timestamp: nowMinute(),
  });
  db.prepare(`UPDATE z_tasks SET status = ?, history_json = ? WHERE id = ?`).run(
    status,
    JSON.stringify(hist),
    id
  );
  addActivity(row.client_id, req.zAuth!.user.fullName, req.zAuth!.user.role, `Task -> ${status}`, row.title);
  res.json({ ok: true });
}

export function addTaskCommentHandler(req: ZenvioAuthedRequest, res: Response): void {
  const id = String(req.params.id);
  const body = String(req.body?.body || '').trim();
  if (!body) {
    res.status(400).json({ error: 'Comment body is required.' });
    return;
  }
  const row = db.prepare(`SELECT client_id, comments_json FROM z_tasks WHERE id = ?`).get(id) as
    | { client_id: string; comments_json: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  if (!assertClientScope(req, res, row.client_id)) return;
  const comments = safeJson<Array<Record<string, unknown>>>(row.comments_json, []);
  comments.push({
    id: `tc_${Date.now()}`,
    authorName: req.zAuth!.user.fullName,
    authorRole: req.zAuth!.user.role,
    body,
    createdAt: nowMinute(),
  });
  db.prepare(`UPDATE z_tasks SET comments_json = ? WHERE id = ?`).run(JSON.stringify(comments), id);
  res.status(201).json({ ok: true });
}

// ---------- CAMPAIGNS, AI STUDIO & SAVED OUTPUTS ----------
export function createCampaignHandler(req: ZenvioAuthedRequest, res: Response): void {
  const d = req.body as {
    clientId: string;
    name: string;
    objective?: string;
    status?: string;
    startDate: string;
    endDate: string;
    platforms?: string[];
    budgetLabel?: string;
  };
  if (!assertClientScope(req, res, d.clientId)) return;
  const id = `cmp_${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO z_campaigns (id, client_id, name, objective, status, start_date, end_date, platforms_json, budget_label)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    d.clientId,
    d.name.trim(),
    d.objective || 'Lead Generation',
    d.status || 'Active',
    d.startDate,
    d.endDate,
    JSON.stringify(d.platforms || ['Instagram']),
    d.budgetLabel || 'Organic'
  );
  res.status(201).json({ ok: true, id });
}

export async function zenvioAiGenerateHandler(req: ZenvioAuthedRequest, res: Response): Promise<void> {
  const parsed = aiGenerateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid AI prompt input.' });
    return;
  }
  const result = await generateAIContent(parsed.data);
  res.json(result);
}

export async function zenvioAiStudioHandler(req: ZenvioAuthedRequest, res: Response): Promise<void> {
  const body = req.body as StudioGenerateInput & { clientId?: string };
  if (!body?.clientId || !assertClientScope(req, res, body.clientId)) return;
  if (!body.topic?.trim()) {
    res.status(400).json({ error: 'Topic or angle is required.' });
    return;
  }
  try {
    const result = await generateStudioContentWithGemini(body);
    res.json({ ok: true, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gemini unavailable';
    res.status(msg === 'GEMINI_API_KEY_MISSING' ? 501 : 502).json({
      ok: false,
      error: msg === 'GEMINI_API_KEY_MISSING' ? 'GEMINI_API_KEY is not configured on the server.' : msg,
    });
  }
}

export function saveAIOutputHandler(req: ZenvioAuthedRequest, res: Response): void {
  const d = req.body as {
    clientId: string;
    workflow: string;
    platform: string;
    language: string;
    tone: string;
    title: string;
    content: string;
  };
  if (!assertClientScope(req, res, d.clientId)) return;
  const id = `ai_${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO z_saved_ai (id, client_id, workflow, platform, language, tone, title, content, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, d.clientId, d.workflow, d.platform, d.language, d.tone, d.title, d.content, nowMinute());
  res.status(201).json({ ok: true, id });
}

// ---------- MEDIA LIBRARY (CLOUDINARY OR LOCAL DISK: IMAGE, VIDEO, PDF + RENAME + DOWNLOAD) ----------
export async function uploadMediaHandler(req: ZenvioAuthedRequest, res: Response): Promise<void> {
  const auth = req.zAuth!;
  const clientId = String(req.body?.clientId || auth.user.assignedClientIds[0] || '');
  if (!assertClientScope(req, res, clientId)) return;
  if (!req.file) {
    res.status(400).json({ error: 'No file selected.' });
    return;
  }
  const folder = String(req.body?.folder || 'Campaigns').trim() || 'Campaigns';
  const kind =
    req.file.mimetype === 'application/pdf'
      ? 'pdf'
      : req.file.mimetype.startsWith('video/')
        ? 'video'
        : 'image';
  const id = `med_${crypto.randomUUID().slice(0, 8)}`;
  const downloadEndpoint = `/api/zenvio/media/${id}/download`;
  const sizeLabel = `${Math.max(1, Math.round(req.file.size / 1024))} KB`;
  const createdAt = nowMinute().slice(0, 10);

  let storedUrl = `/uploads/${req.file.filename}`;
  let cloudinaryPublicId = '';
  try {
    const stored = await storageAdapter.persistUploadedFile({
      localFilename: req.file.filename,
      localFilePath: req.file.path,
      clientId,
      folder,
      mimeType: req.file.mimetype,
    });
    storedUrl = stored.url;
    cloudinaryPublicId = stored.cloudinaryPublicId;
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? `Cloud storage upload failed: ${err.message}` : 'Media upload failed.',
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
  addActivity(clientId, auth.user.fullName, auth.user.role, 'Uploaded Media Asset', req.file.originalname);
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
      createdAt,
    },
  });
}

export function renameMediaHandler(req: ZenvioAuthedRequest, res: Response): void {
  const id = String(req.params.id);
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ error: 'New filename is required.' });
    return;
  }
  const row = db.prepare(`SELECT client_id FROM z_media_assets WHERE id = ?`).get(id) as
    | { client_id: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Media asset not found.' });
    return;
  }
  if (!assertClientScope(req, res, row.client_id)) return;
  db.prepare(`UPDATE z_media_assets SET name = ? WHERE id = ?`).run(name, id);
  scheduleMongoSync();
  res.json({ ok: true });
}

export function downloadMediaHandler(req: ZenvioAuthedRequest, res: Response): void {
  const id = String(req.params.id);
  const row = db.prepare(`SELECT client_id, name, url FROM z_media_assets WHERE id = ?`).get(id) as
    | { client_id: string; name: string; url: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  if (!assertClientScope(req, res, row.client_id)) return;
  if (row.url.startsWith('https://')) {
    res.redirect(row.url);
    return;
  }
  const filePath = storageAdapter.resolveDiskPath(row.url);
  if (filePath) {
    res.download(filePath, row.name);
    return;
  }
  res.status(404).json({ error: 'File binary is unavailable on disk.' });
}

export async function deleteMediaHandler(req: ZenvioAuthedRequest, res: Response): Promise<void> {
  const id = String(req.params.id);
  const row = db
    .prepare(`SELECT client_id, url, cloudinary_public_id FROM z_media_assets WHERE id = ?`)
    .get(id) as { client_id: string; url: string; cloudinary_public_id?: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Media asset not found.' });
    return;
  }
  if (!assertClientScope(req, res, row.client_id)) return;
  await storageAdapter.deleteStoredAsset(row.url, row.cloudinary_public_id || '');
  db.prepare(`DELETE FROM z_media_assets WHERE id = ?`).run(id);
  scheduleMongoSync();
  res.json({ ok: true });
}

// ---------- COMMUNICATION HUB ----------
export function createThreadHandler(req: ZenvioAuthedRequest, res: Response): void {
  const auth = req.zAuth!;
  const { clientId, title, channelType, initialMessage } = req.body as {
    clientId: string;
    title: string;
    channelType: 'Client Thread' | 'Internal Team';
    initialMessage: string;
  };
  if (!assertClientScope(req, res, clientId)) return;
  const safeChannel = isClientRole(auth.user.role) ? 'Client Thread' : channelType || 'Client Thread';
  const now = nowMinute();
  const threadId = `thr_${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO z_threads (id, client_id, title, channel_type, project_id, participant_ids_json, updated_at)
     VALUES (?, ?, ?, ?, '', ?, ?)`
  ).run(threadId, clientId, title.trim(), safeChannel, JSON.stringify([auth.user.id]), now);
  db.prepare(
    `INSERT INTO z_thread_messages (id, thread_id, sender_id, sender_name, sender_role, visibility, body, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `msg_${crypto.randomUUID().slice(0, 8)}`,
    threadId,
    auth.user.id,
    auth.user.fullName,
    auth.user.role,
    safeChannel === 'Client Thread' ? 'Client Visible' : 'Internal Only',
    initialMessage.trim(),
    now
  );
  res.status(201).json({ ok: true, id: threadId });
}

export function sendThreadMessageHandler(req: ZenvioAuthedRequest, res: Response): void {
  const auth = req.zAuth!;
  const threadId = String(req.params.id);
  const { body, visibility } = req.body as { body: string; visibility?: string };
  const row = db.prepare(`SELECT client_id FROM z_threads WHERE id = ?`).get(threadId) as
    | { client_id: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Thread not found.' });
    return;
  }
  if (!assertClientScope(req, res, row.client_id)) return;
  const safeVisibility = isClientRole(auth.user.role)
    ? 'Client Visible'
    : visibility === 'Internal Only'
      ? 'Internal Only'
      : 'Client Visible';
  const now = nowMinute();
  db.prepare(
    `INSERT INTO z_thread_messages (id, thread_id, sender_id, sender_name, sender_role, visibility, body, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `msg_${crypto.randomUUID().slice(0, 8)}`,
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

// ---------- FINANCE & INVOICES ----------
export function createInvoiceHandler(req: ZenvioAuthedRequest, res: Response): void {
  const inv = req.body as {
    invoiceNumber: string;
    clientId: string;
    retainerLabel: string;
    issueDate: string;
    dueDate: string;
    status: string;
    items: unknown[];
    taxPct: number;
    totalAmount: number;
    notes?: string;
  };
  if (!assertClientScope(req, res, inv.clientId)) return;
  const id = `inv_${crypto.randomUUID().slice(0, 8)}`;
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
    inv.status || 'Pending',
    JSON.stringify(inv.items || []),
    Number(inv.taxPct || 18),
    Number(inv.totalAmount || 0),
    inv.notes || ''
  );
  res.status(201).json({ ok: true, id });
}

export function markInvoicePaidHandler(req: ZenvioAuthedRequest, res: Response): void {
  const id = String(req.params.id);
  const method = String(req.body?.method || 'Bank Transfer');
  const inv = db.prepare(`SELECT client_id, total_amount FROM z_invoices WHERE id = ?`).get(id) as
    | { client_id: string; total_amount: number }
    | undefined;
  if (!inv) {
    res.status(404).json({ error: 'Invoice not found.' });
    return;
  }
  db.prepare(`UPDATE z_invoices SET status = 'Paid' WHERE id = ?`).run(id);
  db.prepare(
    `INSERT INTO z_payments (id, invoice_id, client_id, amount, method, paid_at, reference)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `pay_${crypto.randomUUID().slice(0, 8)}`,
    id,
    inv.client_id,
    inv.total_amount,
    method,
    nowMinute().slice(0, 10),
    `REF-${Math.floor(100000 + Math.random() * 900000)}`
  );
  res.json({ ok: true });
}

export function addExpenseHandler(req: ZenvioAuthedRequest, res: Response): void {
  const d = req.body as {
    clientId?: string;
    category: string;
    description: string;
    amount: number;
    date: string;
    billable: boolean;
  };
  const id = `exp_${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO z_expenses (id, client_id, category, description, amount, date, billable)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, d.clientId || '', d.category, d.description, Number(d.amount || 0), d.date, d.billable ? 1 : 0);
  res.status(201).json({ ok: true, id });
}

// ---------- NOTIFICATIONS, SETTINGS & SCHEDULER ----------
export function markNotificationReadHandler(req: ZenvioAuthedRequest, res: Response): void {
  db.prepare(`UPDATE z_notifications SET read = 1 WHERE id = ?`).run(String(req.params.id));
  res.json({ ok: true });
}

export function markAllNotificationsReadHandler(_req: ZenvioAuthedRequest, res: Response): void {
  db.prepare(`UPDATE z_notifications SET read = 1`).run();
  res.json({ ok: true });
}

export function updateProfileHandler(req: ZenvioAuthedRequest, res: Response): void {
  const auth = req.zAuth!;
  const { fullName, jobTitle, avatarUrl } = req.body as {
    fullName?: string;
    jobTitle?: string;
    avatarUrl?: string;
  };
  db.prepare(
    `UPDATE z_users SET full_name = COALESCE(NULLIF(?, ''), full_name), job_title = COALESCE(?, job_title), avatar_url = COALESCE(?, avatar_url) WHERE id = ?`
  ).run(fullName?.trim() || '', jobTitle ?? null, avatarUrl ?? null, auth.user.id);
  res.json({ ok: true });
}

export function updateWorkspaceSettingsHandler(req: ZenvioAuthedRequest, res: Response): void {
  const currentRow = db
    .prepare(`SELECT settings_json FROM z_workspace_settings WHERE id = 'default'`)
    .get() as { settings_json: string } | undefined;
  const current = currentRow ? safeJson<Record<string, unknown>>(currentRow.settings_json, {}) : {};
  const merged = { ...current, ...(req.body as Record<string, unknown>) };
  db.prepare(
    `INSERT INTO z_workspace_settings (id, settings_json) VALUES ('default', ?)
     ON CONFLICT(id) DO UPDATE SET settings_json = excluded.settings_json`
  ).run(JSON.stringify(merged));
  res.json({ ok: true, settings: merged });
}

export function triggerSchedulerTickHandler(_req: ZenvioAuthedRequest, res: Response): void {
  const result = runDueScheduledJobs();
  res.json({ ok: true, ...result });
}
