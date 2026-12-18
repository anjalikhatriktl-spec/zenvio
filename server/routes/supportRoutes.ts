import { Router } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import multer from 'multer';
import { z } from 'zod';
import {
  db,
  UPLOADS_DIR,
  SUPPORT_CATEGORIES,
  createNotification,
  recordSystemEvent,
} from '../db.ts';
import { requireAuth, type AuthedRequest } from '../auth.ts';

const router = Router();
router.use(requireAuth);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `support_${Date.now()}_${crypto.randomUUID().slice(0, 8)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
});

// Customer Subscription & Feature Entitlements (read-only)
router.get('/subscription', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const sub = db
    .prepare(`SELECT * FROM subscription_records WHERE workspace_id = ?`)
    .get(workspaceId);
  const events = db
    .prepare(
      `SELECT * FROM subscription_events WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 20`
    )
    .all(workspaceId);
  res.json({ subscription: sub || null, events });
});

router.get('/features', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const sub = db
    .prepare(`SELECT plan_name FROM subscription_records WHERE workspace_id = ?`)
    .get(workspaceId) as { plan_name?: string } | undefined;
  const planName = sub?.plan_name || 'Free';
  const flags = db.prepare(`SELECT key, name, is_enabled, is_beta, allowed_plans_json FROM feature_flags`).all() as Array<{
    key: string;
    name: string;
    is_enabled: number;
    is_beta: number;
    allowed_plans_json: string;
  }>;

  const entitlements: Record<string, boolean> = {};
  for (const f of flags) {
    let allowedPlans: string[] = [];
    try {
      allowedPlans = JSON.parse(f.allowed_plans_json || '[]') as string[];
    } catch {
      allowedPlans = [];
    }
    entitlements[f.key] = Boolean(f.is_enabled) && allowedPlans.includes(planName);
  }
  res.json({ planName, entitlements, flags });
});

// Customer Support Tickets
router.get('/support/tickets', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const tickets = db
    .prepare(
      `SELECT id, workspace_id, user_id, user_email, user_name, subject, category, priority, status, assigned_admin_name, resolution_summary, created_at, updated_at
       FROM support_tickets
       WHERE workspace_id = ?
       ORDER BY updated_at DESC`
    )
    .all(workspaceId);
  res.json({ tickets, categories: SUPPORT_CATEGORIES });
});

router.get('/support/tickets/:id', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const ticket = db
    .prepare(`SELECT * FROM support_tickets WHERE id = ? AND workspace_id = ?`)
    .get(String(req.params.id), workspaceId);
  if (!ticket) {
    res.status(404).json({ error: 'Support ticket not found.' });
    return;
  }

  // Customers never see internal admin notes!
  const messages = db
    .prepare(
      `SELECT id, ticket_id, sender_type, sender_name, body, attachment_url, attachment_name, created_at
       FROM support_messages
       WHERE ticket_id = ? AND sender_type != 'internal_note'
       ORDER BY created_at ASC`
    )
    .all(String(req.params.id));

  res.json({ ticket, messages });
});

router.post('/support/tickets', (req: AuthedRequest, res) => {
  const { workspaceId, userId, email, fullName } = req.auth!;
  const schema = z.object({
    subject: z.string().trim().min(4, 'Subject must be at least 4 characters.').max(160),
    category: z.enum(SUPPORT_CATEGORIES),
    priority: z.enum(['Low', 'Medium', 'High', 'Urgent']).optional().default('Medium'),
    message: z.string().trim().min(10, 'Please describe the issue (at least 10 characters).').max(4000),
    attachmentUrl: z.string().max(400).optional().default(''),
    attachmentName: z.string().max(200).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid ticket details.' });
    return;
  }

  const id = `tkt_${crypto.randomUUID().slice(0, 10)}`;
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
    `smsg_${crypto.randomUUID().slice(0, 10)}`,
    id,
    userId,
    fullName,
    parsed.data.message,
    parsed.data.attachmentUrl,
    parsed.data.attachmentName
  );

  createNotification(
    workspaceId,
    'Support Ticket Opened',
    `Ticket #${id.slice(-6)} ("${parsed.data.subject}") has been logged for our support team.`,
    'info',
    userId
  );

  if (parsed.data.priority === 'Urgent') {
    recordSystemEvent('Support Queue', 'warning', `Urgent ticket submitted: ${parsed.data.subject}`, {
      ticketId: id,
      workspaceId,
    });
  }

  const ticket = db.prepare(`SELECT * FROM support_tickets WHERE id = ?`).get(id);
  res.status(201).json({ ticket });
});

router.post('/support/tickets/:id/messages', (req: AuthedRequest, res) => {
  const { workspaceId, userId, fullName } = req.auth!;
  const ticket = db
    .prepare(`SELECT id, status FROM support_tickets WHERE id = ? AND workspace_id = ?`)
    .get(String(req.params.id), workspaceId) as { id: string; status: string } | undefined;
  if (!ticket) {
    res.status(404).json({ error: 'Support ticket not found.' });
    return;
  }

  const schema = z.object({
    body: z.string().trim().min(1, 'Reply message cannot be empty.').max(4000),
    attachmentUrl: z.string().max(400).optional().default(''),
    attachmentName: z.string().max(200).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid message.' });
    return;
  }

  const msgId = `smsg_${crypto.randomUUID().slice(0, 10)}`;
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

router.post('/support/upload', upload.single('file'), (req: AuthedRequest, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'Please select a file to attach.' });
    return;
  }
  res.status(201).json({
    url: `/uploads/${req.file.filename}`,
    name: req.file.originalname,
  });
});

// Customer-Authorized Time-Limited Support Access Controls
router.get('/support/access-requests', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  // Auto-expire elapsed active sessions
  db.prepare(
    `UPDATE authorized_support_sessions
     SET status = 'expired', ended_at = datetime('now')
     WHERE workspace_id = ? AND status = 'active' AND expires_at <= ?`
  ).run(workspaceId, Date.now());

  const sessions = db
    .prepare(
      `SELECT id, workspace_id, requested_by_name, reason, duration_minutes, status, started_at, expires_at, ended_at, created_at
       FROM authorized_support_sessions
       WHERE workspace_id = ?
       ORDER BY created_at DESC LIMIT 20`
    )
    .all(workspaceId);
  res.json({ sessions });
});

router.post('/support/access-requests/:id/approve', (req: AuthedRequest, res) => {
  const { workspaceId, userId } = req.auth!;
  const row = db
    .prepare(
      `SELECT * FROM authorized_support_sessions WHERE id = ? AND workspace_id = ? AND status = 'pending_customer'`
    )
    .get(String(req.params.id), workspaceId) as
    | { id: string; duration_minutes: number; requested_by_name: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Pending support access request not found.' });
    return;
  }

  const expiresAt = Date.now() + (row.duration_minutes || 30) * 60 * 1000;
  db.prepare(
    `UPDATE authorized_support_sessions
     SET status = 'active', approved_by_user_id = ?, started_at = datetime('now'), expires_at = ?
     WHERE id = ?`
  ).run(userId, expiresAt, row.id);

  createNotification(
    workspaceId,
    'Support Access Authorized',
    `Temporary diagnostic access granted to ${row.requested_by_name} for ${row.duration_minutes} minutes.`,
    'warning',
    userId
  );

  const updated = db.prepare(`SELECT * FROM authorized_support_sessions WHERE id = ?`).get(row.id);
  res.json({ session: updated });
});

router.post('/support/access-requests/:id/revoke', (req: AuthedRequest, res) => {
  const { workspaceId } = req.auth!;
  const row = db
    .prepare(`SELECT id FROM authorized_support_sessions WHERE id = ? AND workspace_id = ?`)
    .get(String(req.params.id), workspaceId);
  if (!row) {
    res.status(404).json({ error: 'Support session not found.' });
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

export default router;
