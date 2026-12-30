import { Router } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import {
  db,
  UPLOADS_DIR,
  ADMIN_ROLE_PERMISSIONS,
  PLAN_CATALOG,
  SUPPORT_STATUSES,
  hashPassword,
  verifyPassword,
  createNotification,
  logAdminAudit,
  recordSystemEvent,
  ensureWorkspaceSubscription,
} from '../db.ts';
import {
  ADMIN_COOKIE_NAME,
  ADMIN_SESSION_MS,
  adminRateLimit,
  createAdminSession,
  verifyAdminToken,
  revokeAdminSession,
  revokeAllAdminSessions,
  requireAdminAuth,
  requireAdminPermission,
  type AdminAuthedRequest,
} from '../adminAuth.ts';
import {
  checkLoginLockout,
  clearLoginAttempts,
  isAdminOnlyMode,
  isAuthorizedPrimaryAdminEmail,
  recordFailedLoginAttempt,
} from '../zenvio/middleware/zenvioAuth.ts';
import { isSecureRecoveryConfigured } from '../zenvio/controllers/authController.ts';

const router = Router();

function hashSecret(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function setAdminCookie(
  req: import('express').Request,
  res: import('express').Response,
  token: string
): void {
  const isHttps =
    process.env.NODE_ENV === 'production' ||
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https';
  res.cookie(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: Boolean(isHttps),
    maxAge: ADMIN_SESSION_MS,
    path: '/',
  });
}

// ==========================================
// 1. SUPER ADMIN AUTHENTICATION (ISOLATED)
// ==========================================
router.post('/auth/login', adminRateLimit(15, 60_000), (req, res) => {
  const schema = z.object({
    email: z.string().trim().email('Valid internal admin email is required.'),
    password: z.string().min(1, 'Password is required.'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials.' });
    return;
  }

  const email = parsed.data.email.toLowerCase().trim();
  const clientIp = req.ip || req.socket?.remoteAddress || 'local';
  const lockout = checkLoginLockout(email, clientIp);
  if (lockout.locked) {
    res.status(429).json({
      error: `Too many failed login attempts. Try again in ${lockout.retryMinutes} minute(s).`,
    });
    return;
  }

  const admin = db
    .prepare(
      `SELECT id, email, password_hash, full_name, role_name, status, mfa_enabled
       FROM admin_users WHERE email = ?`
    )
    .get(email) as
    | {
        id: string;
        email: string;
        password_hash: string;
        full_name: string;
        role_name: string;
        status: string;
        mfa_enabled: number;
      }
    | undefined;

  if (!admin || !verifyPassword(parsed.data.password, admin.password_hash)) {
    recordFailedLoginAttempt(email, clientIp);
    res.status(401).json({ error: 'Invalid internal administrator credentials.' });
    return;
  }

  if (isAdminOnlyMode() && !isAuthorizedPrimaryAdminEmail(admin.email)) {
    res.status(403).json({
      error: 'Access denied: ZENVIO is restricted to the authorized primary Admin.',
    });
    return;
  }

  if (admin.status !== 'active') {
    res.status(403).json({ error: 'This internal administrator account is suspended.' });
    return;
  }

  clearLoginAttempts(email, clientIp);

  if (admin.mfa_enabled) {
    const code = String(crypto.randomInt(100000, 1000000));
    db.prepare(`UPDATE admin_users SET mfa_code_hash = ?, mfa_expires_at = ? WHERE id = ?`).run(
      hashSecret(code),
      Date.now() + 10 * 60 * 1000,
      admin.id
    );
    res.json({
      mfaRequired: true,
      adminId: admin.id,
      email: admin.email,
      message: 'MFA verification required to unlock Super Admin Portal.',
    });
    return;
  }

  db.prepare(`UPDATE admin_users SET last_login_at = datetime('now') WHERE id = ?`).run(admin.id);
  const { token } = createAdminSession(
    admin.id,
    admin.email,
    admin.role_name,
    req.get('user-agent') || '',
    req.ip || ''
  );
  setAdminCookie(req, res, token);
  logAdminAudit(
    { id: admin.id, email: admin.email, roleName: admin.role_name },
    'Admin Portal Login',
    'AdminSession',
    admin.id,
    { mfa: false },
    req.ip || ''
  );

  res.json({
    mfaRequired: false,
    token,
    admin: {
      id: admin.id,
      email: admin.email,
      full_name: admin.full_name,
      role_name: admin.role_name,
      permissions: ADMIN_ROLE_PERMISSIONS[admin.role_name] || {},
    },
  });
});

router.post('/auth/verify-mfa', adminRateLimit(15, 60_000), (req, res) => {
  const schema = z.object({
    email: z.string().trim().email(),
    code: z.string().trim().min(6).max(6),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and 6-digit MFA code are required.' });
    return;
  }

  const email = parsed.data.email.toLowerCase().trim();
  const admin = db
    .prepare(
      `SELECT id, email, full_name, role_name, status, mfa_code_hash, mfa_expires_at
       FROM admin_users WHERE email = ?`
    )
    .get(email) as
    | {
        id: string;
        email: string;
        full_name: string;
        role_name: string;
        status: string;
        mfa_code_hash: string;
        mfa_expires_at: number;
      }
    | undefined;

  if (!admin || admin.status !== 'active') {
    res.status(403).json({ error: 'Administrator account not active.' });
    return;
  }
  if (!admin.mfa_code_hash || Date.now() > admin.mfa_expires_at) {
    res.status(400).json({ error: 'MFA code expired. Please sign in again.' });
    return;
  }
  if (admin.mfa_code_hash !== hashSecret(parsed.data.code)) {
    res.status(401).json({ error: 'Invalid MFA verification code.' });
    return;
  }

  db.prepare(
    `UPDATE admin_users SET mfa_code_hash = '', mfa_expires_at = 0, last_login_at = datetime('now') WHERE id = ?`
  ).run(admin.id);

  const { token } = createAdminSession(
    admin.id,
    admin.email,
    admin.role_name,
    req.get('user-agent') || '',
    req.ip || ''
  );
  setAdminCookie(req, res, token);
  logAdminAudit(
    { id: admin.id, email: admin.email, roleName: admin.role_name },
    'Admin Portal Login (MFA Verified)',
    'AdminSession',
    admin.id,
    {},
    req.ip || ''
  );

  res.json({
    token,
    admin: {
      id: admin.id,
      email: admin.email,
      full_name: admin.full_name,
      role_name: admin.role_name,
      permissions: ADMIN_ROLE_PERMISSIONS[admin.role_name] || {},
    },
  });
});

router.post('/auth/forgot-password', adminRateLimit(10, 60_000), (req, res) => {
  if (!isSecureRecoveryConfigured()) {
    res.status(501).json({
      error: 'Password recovery is disabled because no secure recovery email transport is configured.',
    });
    return;
  }
  const schema = z.object({ email: z.string().trim().email() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid admin email is required.' });
    return;
  }
  const email = parsed.data.email.toLowerCase().trim();
  if (isAdminOnlyMode() && !isAuthorizedPrimaryAdminEmail(email)) {
    res.status(403).json({ error: 'Forbidden.' });
    return;
  }
  const admin = db
    .prepare(`SELECT id, email FROM admin_users WHERE email = ? AND status = 'active'`)
    .get(email) as { id: string; email: string } | undefined;
  if (!admin) {
    res.status(404).json({ error: 'No active internal administrator found with that email.' });
    return;
  }

  db.prepare(
    `UPDATE admin_auth_tokens SET used_at = datetime('now') WHERE admin_id = ? AND used_at = ''`
  ).run(admin.id);
  const rawToken = crypto.randomBytes(32).toString('hex');
  const code = String(crypto.randomInt(100000, 1000000));
  db.prepare(
    `INSERT INTO admin_auth_tokens (id, admin_id, target_email, token_hash, code_hash, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    `atok_${crypto.randomUUID()}`,
    admin.id,
    admin.email,
    hashSecret(rawToken),
    hashSecret(code),
    Date.now() + 15 * 60 * 1000
  );

  res.json({
    success: true,
    email: admin.email,
    message: 'Password recovery instructions dispatched.',
  });
});

router.post('/auth/reset-password', adminRateLimit(10, 60_000), (req, res) => {
  const schema = z.object({
    email: z.string().trim().email(),
    code: z.string().trim().min(6),
    newPassword: z
      .string()
      .min(10, 'Admin password must be at least 10 characters.')
      .refine((pw) => /[A-Za-z]/.test(pw) && /\d/.test(pw), 'Must include letters and numbers.'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset data.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT id, admin_id, code_hash, expires_at, attempts
       FROM admin_auth_tokens
       WHERE target_email = ? AND used_at = ''
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(parsed.data.email.toLowerCase().trim()) as
    | { id: string; admin_id: string; code_hash: string; expires_at: number; attempts: number }
    | undefined;

  if (!row || Date.now() > row.expires_at || row.attempts >= 5) {
    res.status(400).json({ error: 'Recovery code expired or invalid.' });
    return;
  }
  if (row.code_hash !== hashSecret(parsed.data.code)) {
    db.prepare(`UPDATE admin_auth_tokens SET attempts = attempts + 1 WHERE id = ?`).run(row.id);
    res.status(400).json({ error: 'Incorrect verification code.' });
    return;
  }

  db.prepare(`UPDATE admin_users SET password_hash = ? WHERE id = ?`).run(
    hashPassword(parsed.data.newPassword),
    row.admin_id
  );
  db.prepare(`UPDATE admin_auth_tokens SET used_at = datetime('now') WHERE id = ?`).run(row.id);
  revokeAllAdminSessions(row.admin_id);
  res.json({ success: true, message: 'Admin password updated securely.' });
});

router.post('/auth/logout', (req, res) => {
  const bearer = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7).trim()
    : undefined;
  const cookieToken = req.cookies?.[ADMIN_COOKIE_NAME] as string | undefined;
  const token = bearer || cookieToken;
  if (token) {
    const payload = verifyAdminToken(token);
    if (payload?.jti) {
      revokeAdminSession(payload.jti);
      logAdminAudit(
        { id: payload.adminId, email: payload.email, roleName: payload.roleName },
        'Admin Portal Logout',
        'AdminSession',
        payload.adminId,
        {},
        req.ip || ''
      );
    }
  }
  res.clearCookie(ADMIN_COOKIE_NAME, { path: '/' });
  res.json({ success: true });
});

router.get('/auth/me', requireAdminAuth, (req: AdminAuthedRequest, res) => {
  const a = req.adminAuth!;
  const row = db
    .prepare(`SELECT id, email, full_name, role_name, status, mfa_enabled, last_login_at, created_at FROM admin_users WHERE id = ?`)
    .get(a.adminId) as Record<string, unknown>;
  res.json({
    admin: {
      ...row,
      permissions: a.permissions,
    },
  });
});

// Protect all routes below with Admin Auth
router.use(requireAdminAuth);

// ==========================================
// 2. SUPER ADMIN OVERVIEW (Part 6)
// ==========================================
router.get('/overview', requireAdminPermission('viewOverview'), (_req, res) => {
  const totalUsers = (db.prepare(`SELECT COUNT(*) AS c FROM users`).get() as { c: number }).c;
  const activeUsers = (
    db.prepare(`SELECT COUNT(*) AS c FROM users WHERE COALESCE(account_status, 'active') = 'active'`).get() as { c: number }
  ).c;
  const totalWorkspaces = (db.prepare(`SELECT COUNT(*) AS c FROM workspaces`).get() as { c: number }).c;
  const newRegistrations = (
    db
      .prepare(`SELECT COUNT(*) AS c FROM users WHERE datetime(created_at) >= datetime('now', '-7 days')`)
      .get() as { c: number }
  ).c;
  const activeSubscriptions = (
    db.prepare(`SELECT COUNT(*) AS c FROM subscription_records WHERE status = 'active'`).get() as { c: number }
  ).c;
  const trialAccounts = (
    db.prepare(`SELECT COUNT(*) AS c FROM subscription_records WHERE status = 'trialing'`).get() as { c: number }
  ).c;
  const pendingTickets = (
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM support_tickets WHERE status IN ('Open', 'In Progress', 'Waiting for Customer', 'Escalated')`
      )
      .get() as { c: number }
  ).c;
  const apiErrors = (
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM api_monitoring_logs WHERE is_error = 1 AND datetime(created_at) >= datetime('now', '-24 hours')`
      )
      .get() as { c: number }
  ).c;
  const openSystemAlerts = (
    db.prepare(`SELECT COUNT(*) AS c FROM system_events WHERE status != 'resolved' AND severity IN ('error','critical','warning')`).get() as { c: number }
  ).c;
  const totalPosts = (db.prepare(`SELECT COUNT(*) AS c FROM posts`).get() as { c: number }).c;
  const totalAiCalls = (db.prepare(`SELECT COUNT(*) AS c FROM ai_generations`).get() as { c: number }).c;

  // Build actual DB daily registration & workspace series for last 14 days
  const userGrowthRaw = db
    .prepare(
      `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count
       FROM users
       WHERE datetime(created_at) >= datetime('now', '-14 days')
       GROUP BY day ORDER BY day ASC`
    )
    .all() as Array<{ day: string; count: number }>;
  const wsGrowthRaw = db
    .prepare(
      `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count
       FROM workspaces
       WHERE datetime(created_at) >= datetime('now', '-14 days')
       GROUP BY day ORDER BY day ASC`
    )
    .all() as Array<{ day: string; count: number }>;

  const userMap = new Map(userGrowthRaw.map((r) => [r.day, r.count]));
  const wsMap = new Map(wsGrowthRaw.map((r) => [r.day, r.count]));
  const growthSeries: Array<{ date: string; users: number; workspaces: number }> = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    growthSeries.push({ date: d.slice(5), users: userMap.get(d) || 0, workspaces: wsMap.get(d) || 0 });
  }

  const subscriptionDist = db
    .prepare(`SELECT plan_name AS plan, status, COUNT(*) AS count FROM subscription_records GROUP BY plan_name, status`)
    .all();

  const recentAudit = db
    .prepare(`SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 12`)
    .all();

  const systemAlerts = db
    .prepare(`SELECT * FROM system_events WHERE status != 'resolved' ORDER BY created_at DESC LIMIT 8`)
    .all();

  const recentActivity = db
    .prepare(
      `SELECT al.id, al.action, al.entity_type, al.created_at, w.name AS workspace_name
       FROM activity_logs al
       JOIN workspaces w ON w.id = al.workspace_id
       ORDER BY al.created_at DESC LIMIT 10`
    )
    .all();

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
      systemHealthStatus: apiErrors > 10 ? 'Degraded' : openSystemAlerts > 0 ? 'Attention' : 'Healthy',
      platformUsage: { totalPosts, totalAiCalls },
    },
    growthSeries,
    subscriptionDist,
    recentAudit,
    systemAlerts,
    recentActivity,
  });
});

// ==========================================
// 3. USER MANAGEMENT (Part 7)
// ==========================================
router.get('/users', requireAdminPermission('manageUsers'), (req, res) => {
  const q = String(req.query.q || '').toLowerCase().trim();
  const statusFilter = String(req.query.status || 'all');

  const rows = db
    .prepare(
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
    )
    .all() as Array<Record<string, unknown>>;

  const filtered = rows.filter((u) => {
    if (statusFilter !== 'all' && u.account_status !== statusFilter) return false;
    if (q) {
      const hay = `${u.full_name} ${u.email} ${u.job_title || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  res.json({ users: filtered });
});

router.get('/users/:id', requireAdminPermission('manageUsers'), (req, res) => {
  const user = db
    .prepare(
      `SELECT id, email, full_name, avatar_url, job_title, email_verified, email_verified_at,
              COALESCE(account_status, 'active') AS account_status, suspended_reason,
              two_factor_enabled, last_login_at, created_at
       FROM users WHERE id = ?`
    )
    .get(String(req.params.id));
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const workspaces = db
    .prepare(
      `SELECT DISTINCT w.id, w.name, w.slug, w.industry, COALESCE(w.status, 'active') AS status,
              tm.role, sr.plan_name, sr.status AS subscription_status
       FROM workspaces w
       LEFT JOIN team_members tm ON tm.workspace_id = w.id AND (tm.user_id = ? OR tm.email = ?)
       LEFT JOIN subscription_records sr ON sr.workspace_id = w.id
       WHERE w.owner_id = ? OR tm.user_id = ?`
    )
    .all(String(req.params.id), (user as { email: string }).email, String(req.params.id), String(req.params.id));

  // Non-sensitive activity metadata only
  const activeSessionCount = (
    db
      .prepare(`SELECT COUNT(*) AS c FROM sessions WHERE user_id = ? AND revoked_at = '' AND expires_at > ?`)
      .get(String(req.params.id), Date.now()) as { c: number }
  ).c;

  const tickets = db
    .prepare(
      `SELECT id, subject, category, priority, status, created_at FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC LIMIT 10`
    )
    .all(String(req.params.id));

  res.json({ user, workspaces, activeSessionCount, tickets });
});

router.patch('/users/:id/status', requireAdminPermission('manageUsers'), (req: AdminAuthedRequest, res) => {
  const schema = z.object({
    accountStatus: z.enum(['active', 'suspended']),
    reason: z.string().max(300).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status payload.' });
    return;
  }

  const target = db.prepare(`SELECT id, email, full_name FROM users WHERE id = ?`).get(String(req.params.id)) as
    | { id: string; email: string; full_name: string }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  db.prepare(`UPDATE users SET account_status = ?, suspended_reason = ? WHERE id = ?`).run(
    parsed.data.accountStatus,
    parsed.data.accountStatus === 'suspended' ? parsed.data.reason.trim() : '',
    target.id
  );

  if (parsed.data.accountStatus === 'suspended') {
    db.prepare(`UPDATE sessions SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at = ''`).run(
      target.id
    );
  }

  const a = req.adminAuth!;
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    parsed.data.accountStatus === 'suspended' ? 'Suspended User Account' : 'Reactivated User Account',
    'User',
    target.id,
    { userEmail: target.email, reason: parsed.data.reason },
    a.ipAddress
  );

  res.json({ success: true, accountStatus: parsed.data.accountStatus });
});

router.post('/users/:id/revoke-sessions', requireAdminPermission('manageUsers'), (req: AdminAuthedRequest, res) => {
  const target = db.prepare(`SELECT id, email FROM users WHERE id = ?`).get(String(req.params.id)) as
    | { id: string; email: string }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  db.prepare(`UPDATE sessions SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at = ''`).run(
    target.id
  );
  const a = req.adminAuth!;
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    'Forced User Session Sign-Out',
    'User',
    target.id,
    { userEmail: target.email },
    a.ipAddress
  );
  res.json({ success: true });
});

// ==========================================
// 4. WORKSPACE MANAGEMENT (Part 8 - Privacy Preserving)
// ==========================================
router.get('/workspaces', requireAdminPermission('manageWorkspaces'), (req, res) => {
  const q = String(req.query.q || '').toLowerCase().trim();
  const rows = db
    .prepare(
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
    )
    .all() as Array<Record<string, unknown>>;

  const filtered = q
    ? rows.filter((w) =>
        `${w.name} ${w.owner_name} ${w.owner_email} ${w.industry}`.toLowerCase().includes(q)
      )
    : rows;
  res.json({ workspaces: filtered });
});

router.get('/workspaces/:id', requireAdminPermission('manageWorkspaces'), (req, res) => {
  const ws = db
    .prepare(
      `SELECT w.id, w.name, w.slug, w.industry, w.timezone, w.monthly_goal, w.weekly_goal,
              COALESCE(w.status, 'active') AS status, w.restriction_note, w.created_at,
              u.id AS owner_id, u.full_name AS owner_name, u.email AS owner_email
       FROM workspaces w
       JOIN users u ON u.id = w.owner_id
       WHERE w.id = ?`
    )
    .get(String(req.params.id));
  if (!ws) {
    res.status(404).json({ error: 'Workspace not found.' });
    return;
  }

  const members = db
    .prepare(`SELECT id, full_name, email, role, status, invited_at FROM team_members WHERE workspace_id = ?`)
    .all(String(req.params.id));
  const subscription = db
    .prepare(`SELECT * FROM subscription_records WHERE workspace_id = ?`)
    .get(String(req.params.id));
  const tickets = db
    .prepare(
      `SELECT id, subject, category, priority, status, created_at, updated_at FROM support_tickets WHERE workspace_id = ? ORDER BY updated_at DESC`
    )
    .all(String(req.params.id));

  // Auto-expire elapsed support sessions
  db.prepare(
    `UPDATE authorized_support_sessions SET status = 'expired', ended_at = datetime('now')
     WHERE workspace_id = ? AND status = 'active' AND expires_at <= ?`
  ).run(String(req.params.id), Date.now());
  const supportSessions = db
    .prepare(`SELECT * FROM authorized_support_sessions WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 10`)
    .all(String(req.params.id));

  // Aggregate counts only (no private post content exposed by default)
  const postCounts = db
    .prepare(`SELECT status, COUNT(*) AS count FROM posts WHERE workspace_id = ? GROUP BY status`)
    .all(String(req.params.id));

  res.json({ workspace: ws, members, subscription, tickets, supportSessions, postCounts });
});

router.patch('/workspaces/:id/status', requireAdminPermission('manageWorkspaces'), (req: AdminAuthedRequest, res) => {
  const schema = z.object({
    status: z.enum(['active', 'restricted', 'suspended']),
    restrictionNote: z.string().max(400).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid workspace status.' });
    return;
  }

  const ws = db.prepare(`SELECT id, name FROM workspaces WHERE id = ?`).get(String(req.params.id)) as
    | { id: string; name: string }
    | undefined;
  if (!ws) {
    res.status(404).json({ error: 'Workspace not found.' });
    return;
  }

  db.prepare(`UPDATE workspaces SET status = ?, restriction_note = ? WHERE id = ?`).run(
    parsed.data.status,
    parsed.data.restrictionNote.trim(),
    ws.id
  );

  const a = req.adminAuth!;
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    `Workspace Status Set to ${parsed.data.status}`,
    'Workspace',
    ws.id,
    { workspaceName: ws.name, note: parsed.data.restrictionNote },
    a.ipAddress
  );
  res.json({ success: true });
});

// ==========================================
// 5. SUPPORT CENTER & ASSISTANCE TOOLS (Parts 9 & 10)
// ==========================================
router.get('/support/tickets', requireAdminPermission('manageSupport'), (req, res) => {
  const status = String(req.query.status || 'All');
  const category = String(req.query.category || 'All');
  const priority = String(req.query.priority || 'All');
  const q = String(req.query.q || '').toLowerCase().trim();

  const rows = db
    .prepare(
      `SELECT st.*, w.name AS workspace_name
       FROM support_tickets st
       JOIN workspaces w ON w.id = st.workspace_id
       ORDER BY st.updated_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const filtered = rows.filter((t) => {
    if (status !== 'All' && t.status !== status) return false;
    if (category !== 'All' && t.category !== category) return false;
    if (priority !== 'All' && t.priority !== priority) return false;
    if (q) {
      const hay = `${t.subject} ${t.user_email} ${t.user_name} ${t.workspace_name}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const agents = db
    .prepare(`SELECT id, full_name, email, role_name FROM admin_users WHERE status = 'active'`)
    .all();

  res.json({ tickets: filtered, agents, statuses: SUPPORT_STATUSES });
});

router.get('/support/tickets/:id', requireAdminPermission('manageSupport'), (req, res) => {
  const ticket = db
    .prepare(
      `SELECT st.*, w.name AS workspace_name
       FROM support_tickets st
       JOIN workspaces w ON w.id = st.workspace_id
       WHERE st.id = ?`
    )
    .get(String(req.params.id));
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }

  const messages = db
    .prepare(`SELECT * FROM support_messages WHERE ticket_id = ? ORDER BY created_at ASC`)
    .all(String(req.params.id));
  const assignments = db
    .prepare(`SELECT * FROM support_assignments WHERE ticket_id = ? ORDER BY created_at DESC`)
    .all(String(req.params.id));

  res.json({ ticket, messages, assignments });
});

router.post('/support/tickets/:id/reply', requireAdminPermission('manageSupport'), (req: AdminAuthedRequest, res) => {
  const schema = z.object({
    body: z.string().trim().min(1).max(4000),
    isInternalNote: z.boolean().optional().default(false),
    nextStatus: z.enum(SUPPORT_STATUSES).optional(),
    resolutionSummary: z.string().max(1000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Message content is required.' });
    return;
  }

  const ticket = db
    .prepare(`SELECT id, workspace_id, user_id, subject FROM support_tickets WHERE id = ?`)
    .get(String(req.params.id)) as { id: string; workspace_id: string; user_id: string; subject: string } | undefined;
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }

  const a = req.adminAuth!;
  const senderType = parsed.data.isInternalNote ? 'internal_note' : 'admin';
  const msgId = `smsg_${crypto.randomUUID().slice(0, 10)}`;
  db.prepare(
    `INSERT INTO support_messages (id, ticket_id, sender_type, sender_id, sender_name, body)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(msgId, ticket.id, senderType, a.adminId, a.fullName, parsed.data.body);

  if (parsed.data.nextStatus) {
    db.prepare(
      `UPDATE support_tickets SET status = ?, resolution_summary = COALESCE(NULLIF(?, ''), resolution_summary), updated_at = datetime('now') WHERE id = ?`
    ).run(parsed.data.nextStatus, parsed.data.resolutionSummary || '', ticket.id);
  } else if (!parsed.data.isInternalNote) {
    db.prepare(
      `UPDATE support_tickets SET status = CASE WHEN status = 'Open' THEN 'Waiting for Customer' ELSE status END, updated_at = datetime('now') WHERE id = ?`
    ).run(ticket.id);
  }

  if (!parsed.data.isInternalNote) {
    createNotification(
      ticket.workspace_id,
      'Support Team Replied',
      `${a.fullName} replied on ticket "${ticket.subject}".`,
      'info',
      ticket.user_id
    );
  }

  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    parsed.data.isInternalNote ? 'Added Internal Ticket Note' : 'Replied to Support Ticket',
    'SupportTicket',
    ticket.id,
    { nextStatus: parsed.data.nextStatus || null },
    a.ipAddress
  );

  const msg = db.prepare(`SELECT * FROM support_messages WHERE id = ?`).get(msgId);
  res.status(201).json({ message: msg });
});

router.patch('/support/tickets/:id', requireAdminPermission('manageSupport'), (req: AdminAuthedRequest, res) => {
  const schema = z.object({
    status: z.enum(SUPPORT_STATUSES).optional(),
    priority: z.enum(['Low', 'Medium', 'High', 'Urgent']).optional(),
    assignedAdminId: z.string().optional(),
    resolutionSummary: z.string().max(1000).optional(),
    assignmentNote: z.string().max(300).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid ticket update payload.' });
    return;
  }

  const ticket = db.prepare(`SELECT * FROM support_tickets WHERE id = ?`).get(String(req.params.id)) as
    | Record<string, string>
    | undefined;
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }

  const a = req.adminAuth!;
  let assignedId = ticket.assigned_admin_id;
  let assignedName = ticket.assigned_admin_name;
  if (parsed.data.assignedAdminId) {
    const agent = db
      .prepare(`SELECT id, full_name FROM admin_users WHERE id = ? AND status = 'active'`)
      .get(parsed.data.assignedAdminId) as { id: string; full_name: string } | undefined;
    if (agent) {
      assignedId = agent.id;
      assignedName = agent.full_name;
      db.prepare(
        `INSERT INTO support_assignments (id, ticket_id, assigned_to_admin_id, assigned_to_name, assigned_by_admin_id, notes)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        `sass_${crypto.randomUUID().slice(0, 10)}`,
        ticket.id,
        agent.id,
        agent.full_name,
        a.adminId,
        parsed.data.assignmentNote || ''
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
    'Updated Support Ticket',
    'SupportTicket',
    ticket.id,
    parsed.data,
    a.ipAddress
  );

  const updated = db.prepare(`SELECT * FROM support_tickets WHERE id = ?`).get(ticket.id);
  res.json({ ticket: updated });
});

// Assistance Tools Diagnostics (Non-sensitive workspace telemetry + Authorized support session)
router.get('/support/workspaces/:workspaceId/diagnostics', requireAdminPermission('manageSupport'), (req, res) => {
  const ws = db
    .prepare(
      `SELECT id, name, industry, timezone, monthly_goal, weekly_goal, COALESCE(status, 'active') AS status, restriction_note
       FROM workspaces WHERE id = ?`
    )
    .get(String(req.params.workspaceId));
  if (!ws) {
    res.status(404).json({ error: 'Workspace not found.' });
    return;
  }

  // Non-sensitive channel connection status (never return tokens or secrets!)
  const accounts = db
    .prepare(
      `SELECT id, platform, account_name, handle, connection_mode, status, permissions_note, token_expires_at
       FROM social_accounts WHERE workspace_id = ?`
    )
    .all(String(req.params.workspaceId));

  const postStatuses = db
    .prepare(`SELECT status, COUNT(*) AS count FROM posts WHERE workspace_id = ? GROUP BY status`)
    .all(String(req.params.workspaceId));

  const recentActivity = db
    .prepare(
      `SELECT id, action, entity_type, created_at FROM activity_logs WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 12`
    )
    .all(String(req.params.workspaceId));

  const recentApiErrors = db
    .prepare(
      `SELECT id, provider, endpoint, status_code, error_message, created_at FROM api_monitoring_logs WHERE is_error = 1 ORDER BY created_at DESC LIMIT 8`
    )
    .all();

  res.json({
    workspace: ws,
    socialAccounts: accounts,
    postStatuses,
    recentActivity,
    recentApiErrors,
  });
});

router.post('/support/workspaces/:workspaceId/notify', requireAdminPermission('manageSupport'), (req: AdminAuthedRequest, res) => {
  const schema = z.object({
    title: z.string().trim().min(2).max(120),
    message: z.string().trim().min(4).max(500),
    kind: z.enum(['info', 'success', 'warning']).optional().default('info'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Notification title and message required.' });
    return;
  }
  const ws = db.prepare(`SELECT id, owner_id FROM workspaces WHERE id = ?`).get(String(req.params.workspaceId)) as
    | { id: string; owner_id: string }
    | undefined;
  if (!ws) {
    res.status(404).json({ error: 'Workspace not found.' });
    return;
  }

  createNotification(ws.id, parsed.data.title, parsed.data.message, parsed.data.kind, ws.owner_id);
  const a = req.adminAuth!;
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    'Sent Support Notification to Workspace',
    'Workspace',
    ws.id,
    { title: parsed.data.title },
    a.ipAddress
  );
  res.json({ success: true });
});

router.post('/support/workspaces/:workspaceId/request-access', requireAdminPermission('requestSupportAccess'), (req: AdminAuthedRequest, res) => {
  const schema = z.object({
    reason: z.string().trim().min(8, 'Provide a clear diagnostic reason (8+ chars).').max(300),
    durationMinutes: z.number().int().min(10).max(120).optional().default(30),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid access request.' });
    return;
  }

  const ws = db.prepare(`SELECT id, name, owner_id FROM workspaces WHERE id = ?`).get(String(req.params.workspaceId)) as
    | { id: string; name: string; owner_id: string }
    | undefined;
  if (!ws) {
    res.status(404).json({ error: 'Workspace not found.' });
    return;
  }

  const a = req.adminAuth!;
  const id = `supp_${crypto.randomUUID().slice(0, 10)}`;
  db.prepare(
    `INSERT INTO authorized_support_sessions (id, workspace_id, requested_by_admin_id, requested_by_name, reason, duration_minutes, status)
     VALUES (?, ?, ?, ?, ?, ?, 'pending_customer')`
  ).run(id, ws.id, a.adminId, a.fullName, parsed.data.reason, parsed.data.durationMinutes);

  createNotification(
    ws.id,
    'Support Access Requested',
    `${a.fullName} requested ${parsed.data.durationMinutes}-minute diagnostic access ("${parsed.data.reason}"). Review in Support Center.`,
    'warning',
    ws.owner_id
  );

  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    'Requested Customer-Authorized Support Session',
    'Workspace',
    ws.id,
    { sessionId: id, reason: parsed.data.reason, durationMinutes: parsed.data.durationMinutes },
    a.ipAddress
  );

  const session = db.prepare(`SELECT * FROM authorized_support_sessions WHERE id = ?`).get(id);
  res.status(201).json({ session });
});

router.get('/support/workspaces/:workspaceId/authorized-view', requireAdminPermission('requestSupportAccess'), (req: AdminAuthedRequest, res) => {
  const wsId = String(req.params.workspaceId);
  db.prepare(
    `UPDATE authorized_support_sessions SET status = 'expired', ended_at = datetime('now')
     WHERE workspace_id = ? AND status = 'active' AND expires_at <= ?`
  ).run(wsId, Date.now());

  const activeSession = db
    .prepare(
      `SELECT * FROM authorized_support_sessions
       WHERE workspace_id = ? AND status = 'active' AND expires_at > ?
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(wsId, Date.now()) as { id: string; expires_at: number; reason: string } | undefined;

  if (!activeSession) {
    res.status(403).json({
      error: 'Customer authorization is required before viewing workspace schedule items.',
    });
    return;
  }

  const schedules = db
    .prepare(
      `SELECT p.id, p.title, p.platform, p.status, sp.scheduled_date, sp.scheduled_time
       FROM posts p
       LEFT JOIN scheduled_posts sp ON sp.post_id = p.id
       WHERE p.workspace_id = ?
       ORDER BY p.updated_at DESC LIMIT 20`
    )
    .all(wsId);

  const a = req.adminAuth!;
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    'Accessed Customer-Authorized Diagnostic View',
    'AuthorizedSupportSession',
    activeSession.id,
    { workspaceId: wsId, reason: activeSession.reason },
    a.ipAddress
  );

  res.json({ session: activeSession, schedules });
});

// ==========================================
// 6. SUBSCRIPTION MANAGEMENT (Part 11)
// ==========================================
router.get('/subscriptions', requireAdminPermission('manageSubscriptions'), (_req, res) => {
  const subscriptions = db
    .prepare(
      `SELECT sr.*, w.name AS workspace_name, w.industry, u.email AS owner_email, u.full_name AS owner_name
       FROM subscription_records sr
       JOIN workspaces w ON w.id = sr.workspace_id
       JOIN users u ON u.id = w.owner_id
       ORDER BY sr.updated_at DESC`
    )
    .all();
  const history = db
    .prepare(
      `SELECT se.*, w.name AS workspace_name
       FROM subscription_events se
       JOIN workspaces w ON w.id = se.workspace_id
       ORDER BY se.created_at DESC LIMIT 40`
    )
    .all();
  res.json({ subscriptions, history, plans: PLAN_CATALOG });
});

router.patch('/subscriptions/:workspaceId', requireAdminPermission('manageSubscriptions'), (req: AdminAuthedRequest, res) => {
  const schema = z.object({
    planName: z.enum(['Free', 'Starter', 'Professional', 'Agency', 'Enterprise']),
    status: z.enum(['trialing', 'active', 'past_due', 'expired', 'canceled']),
    billingCycle: z.enum(['monthly', 'annual']).optional().default('monthly'),
    seatsLimit: z.number().int().min(1).optional(),
    accountsLimit: z.number().int().min(1).optional(),
    aiCreditsLimit: z.number().int().min(10).optional(),
    storageLimitMb: z.number().int().min(100).optional(),
    notes: z.string().max(400).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid subscription details.' });
    return;
  }

  ensureWorkspaceSubscription(String(req.params.workspaceId));
  const existing = db
    .prepare(`SELECT id FROM subscription_records WHERE workspace_id = ?`)
    .get(String(req.params.workspaceId)) as { id: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Workspace subscription not found.' });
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

  const a = req.adminAuth!;
  db.prepare(
    `INSERT INTO subscription_events (id, workspace_id, subscription_id, event_type, plan_name, amount_display, notes, actor)
     VALUES (?, ?, ?, 'Plan Entitlement Updated', ?, ?, ?, ?)`
  ).run(
    `subev_${crypto.randomUUID().slice(0, 10)}`,
    String(req.params.workspaceId),
    existing.id,
    d.planName,
    spec.priceLabel,
    d.notes || `Status set to ${d.status} (administrative update; no payment gateway charge)`,
    a.email
  );

  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    'Updated Workspace Subscription',
    'Subscription',
    String(req.params.workspaceId),
    { planName: d.planName, status: d.status },
    a.ipAddress
  );

  const updated = db
    .prepare(`SELECT * FROM subscription_records WHERE workspace_id = ?`)
    .get(String(req.params.workspaceId));
  res.json({ subscription: updated });
});

// ==========================================
// 7. INTERNAL ADMIN TEAM MANAGEMENT (Part 16)
// ==========================================
router.get('/team', requireAdminPermission('manageAdminTeam'), (_req, res) => {
  const admins = db
    .prepare(
      `SELECT id, email, full_name, role_name, status, mfa_enabled, last_login_at, created_at
       FROM admin_users ORDER BY created_at ASC`
    )
    .all();
  const roles = db.prepare(`SELECT * FROM admin_roles`).all();
  res.json({ admins, roles, permissionMatrix: ADMIN_ROLE_PERMISSIONS });
});

router.post('/team', requireAdminPermission('manageAdminTeam'), (req: AdminAuthedRequest, res) => {
  const schema = z.object({
    fullName: z.string().trim().min(2).max(100),
    email: z.string().trim().email(),
    roleName: z.enum(['Super Admin', 'Support Admin', 'Technical Admin', 'Billing Admin']),
    password: z
      .string()
      .min(10, 'Admin password must be at least 10 characters.')
      .refine((pw) => /[A-Za-z]/.test(pw) && /\d/.test(pw), 'Must include letters and numbers.'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid admin user payload.' });
    return;
  }

  const email = parsed.data.email.toLowerCase().trim();
  const exists = db.prepare(`SELECT id FROM admin_users WHERE email = ?`).get(email);
  if (exists) {
    res.status(409).json({ error: 'An internal administrator with that email already exists.' });
    return;
  }

  const roleId = `arole_${parsed.data.roleName.toLowerCase().replace(/\s+/g, '_')}`;
  const id = `adm_${crypto.randomUUID().slice(0, 10)}`;
  db.prepare(
    `INSERT INTO admin_users (id, email, password_hash, full_name, role_id, role_name, status, mfa_enabled)
     VALUES (?, ?, ?, ?, ?, ?, 'active', 1)`
  ).run(id, email, hashPassword(parsed.data.password), parsed.data.fullName, roleId, parsed.data.roleName);

  const a = req.adminAuth!;
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    'Created Internal Admin Account',
    'AdminUser',
    id,
    { email, roleName: parsed.data.roleName },
    a.ipAddress
  );

  const created = db
    .prepare(`SELECT id, email, full_name, role_name, status, mfa_enabled, created_at FROM admin_users WHERE id = ?`)
    .get(id);
  res.status(201).json({ admin: created });
});

router.patch('/team/:id', requireAdminPermission('manageAdminTeam'), (req: AdminAuthedRequest, res) => {
  const schema = z.object({
    roleName: z.enum(['Super Admin', 'Support Admin', 'Technical Admin', 'Billing Admin']).optional(),
    status: z.enum(['active', 'suspended']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid admin update payload.' });
    return;
  }

  const a = req.adminAuth!;
  if (String(req.params.id) === a.adminId && parsed.data.status === 'suspended') {
    res.status(400).json({ error: 'You cannot suspend your own Super Admin account.' });
    return;
  }

  const target = db.prepare(`SELECT * FROM admin_users WHERE id = ?`).get(String(req.params.id)) as
    | { id: string; email: string; role_id: string; role_name: string; status: string }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'Admin user not found.' });
    return;
  }

  const nextRole = parsed.data.roleName || target.role_name;
  const nextRoleId = `arole_${nextRole.toLowerCase().replace(/\s+/g, '_')}`;
  const nextStatus = parsed.data.status || target.status;

  db.prepare(`UPDATE admin_users SET role_id = ?, role_name = ?, status = ? WHERE id = ?`).run(
    nextRoleId,
    nextRole,
    nextStatus,
    target.id
  );
  if (nextStatus === 'suspended') {
    revokeAllAdminSessions(target.id);
  }

  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    'Updated Internal Admin Role/Status',
    'AdminUser',
    target.id,
    { roleName: nextRole, status: nextStatus },
    a.ipAddress
  );

  res.json({ success: true });
});

// ==========================================
// 8. PLATFORM ANALYTICS (Part 12)
// ==========================================
router.get('/analytics', requireAdminPermission('viewPlatformAnalytics'), (req, res) => {
  const days = Math.min(90, Math.max(7, Number(req.query.days || 30)));
  const since = `-${days} days`;

  const dau = (
    db
      .prepare(`SELECT COUNT(DISTINCT user_id) AS c FROM sessions WHERE datetime(created_at) >= datetime('now', '-1 day')`)
      .get() as { c: number }
  ).c;
  const mau = (
    db
      .prepare(`SELECT COUNT(DISTINCT user_id) AS c FROM sessions WHERE datetime(created_at) >= datetime('now', '-30 days')`)
      .get() as { c: number }
  ).c;
  const newUsers = (
    db
      .prepare(`SELECT COUNT(*) AS c FROM users WHERE datetime(created_at) >= datetime('now', ?)`)
      .get(since) as { c: number }
  ).c;
  const newWorkspaces = (
    db
      .prepare(`SELECT COUNT(*) AS c FROM workspaces WHERE datetime(created_at) >= datetime('now', ?)`)
      .get(since) as { c: number }
  ).c;
  const aiGenerations = (
    db
      .prepare(`SELECT COUNT(*) AS c FROM ai_generations WHERE datetime(created_at) >= datetime('now', ?)`)
      .get(since) as { c: number }
  ).c;
  const postsCreated = (
    db
      .prepare(`SELECT COUNT(*) AS c FROM posts WHERE datetime(created_at) >= datetime('now', ?)`)
      .get(since) as { c: number }
  ).c;
  const scheduledPosts = (
    db.prepare(`SELECT COUNT(*) AS c FROM scheduled_posts`).get() as { c: number }
  ).c;
  const storageBytes = (
    db.prepare(`SELECT COALESCE(SUM(size_bytes), 0) AS s FROM media_assets`).get() as { s: number }
  ).s;
  const apiTotal = (
    db
      .prepare(`SELECT COUNT(*) AS c FROM api_monitoring_logs WHERE datetime(created_at) >= datetime('now', ?)`)
      .get(since) as { c: number }
  ).c;
  const apiErrors = (
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM api_monitoring_logs WHERE is_error = 1 AND datetime(created_at) >= datetime('now', ?)`
      )
      .get(since) as { c: number }
  ).c;

  const dailyPosts = db
    .prepare(
      `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS posts
       FROM posts WHERE datetime(created_at) >= datetime('now', ?) GROUP BY day`
    )
    .all(since) as Array<{ day: string; posts: number }>;
  const dailyAi = db
    .prepare(
      `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS ai
       FROM ai_generations WHERE datetime(created_at) >= datetime('now', ?) GROUP BY day`
    )
    .all(since) as Array<{ day: string; ai: number }>;

  const pMap = new Map(dailyPosts.map((r) => [r.day, r.posts]));
  const aMap = new Map(dailyAi.map((r) => [r.day, r.ai]));
  const activitySeries: Array<{ date: string; posts: number; aiGenerations: number }> = [];
  for (let i = Math.min(days, 30) - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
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
      errorRate: apiTotal > 0 ? Number(((apiErrors / apiTotal) * 100).toFixed(2)) : 0,
    },
    activitySeries,
  });
});

router.get('/analytics/export.csv', requireAdminPermission('viewPlatformAnalytics'), (_req, res) => {
  const rows = db
    .prepare(
      `SELECT substr(created_at, 1, 10) AS date, COUNT(*) AS posts FROM posts GROUP BY date ORDER BY date DESC LIMIT 60`
    )
    .all() as Array<{ date: string; posts: number }>;
  const csv = ['date,posts_created', ...rows.map((r) => `${r.date},${r.posts}`)].join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="socialflow-platform-analytics.csv"');
  res.send(csv);
});

// ==========================================
// 9. API & INTEGRATION MONITORING (Part 13 - Zero Secret Exposure)
// ==========================================
router.get('/integrations', requireAdminPermission('viewIntegrations'), (_req, res) => {
  const providers = [
    { name: 'Gemini API', configured: Boolean(process.env.GEMINI_API_KEY?.trim()) },
    {
      name: 'Supabase',
      configured: Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
    },
    { name: 'Instagram API', configured: Boolean(process.env.META_CLIENT_ID?.trim()) },
    { name: 'Facebook API', configured: Boolean(process.env.META_CLIENT_ID?.trim()) },
    { name: 'LinkedIn API', configured: Boolean(process.env.LINKEDIN_CLIENT_ID?.trim()) },
    { name: 'YouTube API', configured: Boolean(process.env.GOOGLE_CLIENT_ID?.trim()) },
    { name: 'TikTok API', configured: Boolean(process.env.TIKTOK_CLIENT_KEY?.trim()) },
    { name: 'Pinterest API', configured: Boolean(process.env.PINTEREST_CLIENT_ID?.trim()) },
  ];

  const stats = db
    .prepare(
      `SELECT provider, COUNT(*) AS requests, SUM(is_error) AS errors,
              ROUND(AVG(latency_ms), 1) AS avg_latency_ms,
              MIN(rate_limit_remaining) AS min_rate_remaining,
              MAX(created_at) AS last_sync
       FROM api_monitoring_logs
       GROUP BY provider`
    )
    .all() as Array<{
    provider: string;
    requests: number;
    errors: number;
    avg_latency_ms: number;
    min_rate_remaining: number;
    last_sync: string;
  }>;
  const statMap = new Map(stats.map((s) => [s.provider, s]));

  const integrations = providers.map((p) => {
    const s = statMap.get(p.name);
    const rateWarn = (s?.min_rate_remaining ?? 1000) < 100;
    return {
      provider: p.name,
      configured: p.configured,
      connectionStatus: p.configured ? 'Configured (Live Key)' : 'Not Configured (Planning/Fallback)',
      requests: s?.requests || 0,
      errors: s?.errors || 0,
      avgLatencyMs: s?.avg_latency_ms || 0,
      rateLimitWarning: rateWarn ? 'Approaching Quota' : 'Normal',
      lastSync: s?.last_sync || 'No recent calls',
      apiResponseStatus: (s?.errors || 0) > 5 ? 'Degraded' : 'Operational',
    };
  });

  const errorLogs = db
    .prepare(`SELECT * FROM api_monitoring_logs WHERE is_error = 1 ORDER BY created_at DESC LIMIT 25`)
    .all();

  res.json({ integrations, errorLogs });
});

// ==========================================
// 10. SYSTEM HEALTH (Part 14)
// ==========================================
router.get('/system-health', requireAdminPermission('manageSystemHealth'), (_req, res) => {
  const dbPath = path.resolve(process.cwd(), 'data', 'socialflow.db');
  let dbSizeMb = 0;
  try {
    dbSizeMb = Number((fs.statSync(dbPath).size / (1024 * 1024)).toFixed(2));
  } catch {
    dbSizeMb = 0;
  }

  let uploadsWritable = true;
  try {
    fs.accessSync(UPLOADS_DIR, fs.constants.W_OK);
  } catch {
    uploadsWritable = false;
  }

  const openErrors = db
    .prepare(`SELECT COUNT(*) AS c FROM system_events WHERE status != 'resolved' AND severity IN ('error','critical')`)
    .get() as { c: number };
  const scheduledDue = (
    db.prepare(`SELECT COUNT(*) AS c FROM scheduled_posts WHERE scheduled_date >= date('now')`).get() as { c: number }
  ).c;

  const events = db
    .prepare(`SELECT * FROM system_events ORDER BY created_at DESC LIMIT 40`)
    .all();

  const memMb = Math.round(process.memoryUsage().rss / (1024 * 1024));

  res.json({
    services: [
      { name: 'Backend API', status: 'Healthy', detail: `Uptime ${Math.round(process.uptime())}s • RSS ${memMb} MB` },
      { name: 'SQLite Database (WAL)', status: 'Healthy', detail: `${dbSizeMb} MB on disk` },
      { name: 'Media Storage', status: uploadsWritable ? 'Healthy' : 'Degraded', detail: uploadsWritable ? 'Uploads directory writable' : 'Storage write error' },
      { name: 'Publishing Scheduler', status: 'Healthy', detail: `${scheduledDue} upcoming scheduled items` },
      { name: 'Application Error Queue', status: openErrors.c > 0 ? 'Attention' : 'Healthy', detail: `${openErrors.c} unresolved errors` },
    ],
    events,
  });
});

router.patch('/system-health/events/:id', requireAdminPermission('manageSystemHealth'), (req: AdminAuthedRequest, res) => {
  const schema = z.object({ status: z.enum(['open', 'investigating', 'resolved']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }
  const a = req.adminAuth!;
  db.prepare(
    `UPDATE system_events
     SET status = ?, resolved_by = CASE WHEN ? = 'resolved' THEN ? ELSE '' END,
         resolved_at = CASE WHEN ? = 'resolved' THEN datetime('now') ELSE '' END
     WHERE id = ?`
  ).run(parsed.data.status, parsed.data.status, a.email, parsed.data.status, String(req.params.id));

  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    `System Event Marked ${parsed.data.status}`,
    'SystemEvent',
    String(req.params.id),
    {},
    a.ipAddress
  );
  res.json({ success: true });
});

// ==========================================
// 11. FEATURE MANAGEMENT (Part 15)
// ==========================================
router.get('/features', requireAdminPermission('manageFeatures'), (_req, res) => {
  const flags = db.prepare(`SELECT * FROM feature_flags ORDER BY name ASC`).all();
  res.json({ flags, plans: Object.keys(PLAN_CATALOG) });
});

router.patch('/features/:id', requireAdminPermission('manageFeatures'), (req: AdminAuthedRequest, res) => {
  const schema = z.object({
    isEnabled: z.boolean().optional(),
    isBeta: z.boolean().optional(),
    rolloutPercentage: z.number().int().min(0).max(100).optional(),
    allowedPlans: z.array(z.enum(['Free', 'Starter', 'Professional', 'Agency', 'Enterprise'])).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid feature flag payload.' });
    return;
  }

  const existing = db.prepare(`SELECT * FROM feature_flags WHERE id = ?`).get(String(req.params.id)) as
    | {
        id: string;
        key: string;
        is_enabled: number;
        is_beta: number;
        rollout_percentage: number;
        allowed_plans_json: string;
      }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Feature flag not found.' });
    return;
  }

  db.prepare(
    `UPDATE feature_flags
     SET is_enabled = ?, is_beta = ?, rollout_percentage = ?, allowed_plans_json = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    parsed.data.isEnabled !== undefined ? (parsed.data.isEnabled ? 1 : 0) : existing.is_enabled,
    parsed.data.isBeta !== undefined ? (parsed.data.isBeta ? 1 : 0) : existing.is_beta,
    parsed.data.rolloutPercentage ?? existing.rollout_percentage,
    parsed.data.allowedPlans ? JSON.stringify(parsed.data.allowedPlans) : existing.allowed_plans_json,
    existing.id
  );

  const a = req.adminAuth!;
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    'Updated Feature Flag',
    'FeatureFlag',
    existing.key,
    parsed.data,
    a.ipAddress
  );

  const updated = db.prepare(`SELECT * FROM feature_flags WHERE id = ?`).get(existing.id);
  res.json({ flag: updated });
});

// ==========================================
// 12. AUDIT LOGS & ADMIN SECURITY (Parts 16 & 17)
// ==========================================
router.get('/audit-logs', requireAdminPermission('viewAuditLogs'), (req, res) => {
  const q = String(req.query.q || '').toLowerCase().trim();
  const rows = db
    .prepare(`SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 200`)
    .all() as Array<Record<string, unknown>>;
  const logs = q
    ? rows.filter((l) =>
        `${l.admin_email} ${l.action} ${l.target_type} ${l.target_id} ${l.details_json}`
          .toLowerCase()
          .includes(q)
      )
    : rows;
  res.json({ logs });
});

router.get('/audit-logs/export.csv', requireAdminPermission('viewAuditLogs'), (_req, res) => {
  const rows = db.prepare(`SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 500`).all() as Array<
    Record<string, string>
  >;
  const escape = (v: string) => `"${String(v || '').replace(/"/g, '""')}"`;
  const csv = [
    'created_at,admin_email,admin_role,action,target_type,target_id',
    ...rows.map((r) =>
      [r.created_at, r.admin_email, r.admin_role, r.action, r.target_type, r.target_id]
        .map(escape)
        .join(',')
    ),
  ].join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="socialflow-admin-audit-logs.csv"');
  res.send(csv);
});

router.get('/security', (req: AdminAuthedRequest, res) => {
  const a = req.adminAuth!;
  const sessions = db
    .prepare(
      `SELECT id, token_jti, user_agent, ip_address, expires_at, created_at
       FROM admin_sessions WHERE admin_id = ? AND revoked_at = '' AND expires_at > ?
       ORDER BY created_at DESC`
    )
    .all(a.adminId, Date.now()) as Array<Record<string, unknown>>;

  const adminRow = db
    .prepare(`SELECT mfa_enabled, last_login_at FROM admin_users WHERE id = ?`)
    .get(a.adminId);

  res.json({
    adminRow,
    sessions: sessions.map((s) => ({ ...s, isCurrent: s.token_jti === a.sessionJti })),
    rolePermissions: ADMIN_ROLE_PERMISSIONS,
  });
});

router.patch('/security/password', (req: AdminAuthedRequest, res) => {
  const a = req.adminAuth!;
  const schema = z.object({
    currentPassword: z.string().min(1),
    newPassword: z
      .string()
      .min(10, 'Admin password must be at least 10 characters.')
      .refine((pw) => /[A-Za-z]/.test(pw) && /\d/.test(pw), 'Must include letters and numbers.'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password.' });
    return;
  }

  const row = db.prepare(`SELECT password_hash FROM admin_users WHERE id = ?`).get(a.adminId) as {
    password_hash: string;
  };
  if (!verifyPassword(parsed.data.currentPassword, row.password_hash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }

  db.prepare(`UPDATE admin_users SET password_hash = ? WHERE id = ?`).run(
    hashPassword(parsed.data.newPassword),
    a.adminId
  );
  revokeAllAdminSessions(a.adminId, a.sessionJti);
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    'Updated Personal Admin Password',
    'AdminUser',
    a.adminId,
    {},
    a.ipAddress
  );
  res.json({ success: true });
});

router.patch('/security/mfa', (req: AdminAuthedRequest, res) => {
  const a = req.adminAuth!;
  const schema = z.object({ mfaEnabled: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid MFA setting.' });
    return;
  }
  db.prepare(`UPDATE admin_users SET mfa_enabled = ? WHERE id = ?`).run(
    parsed.data.mfaEnabled ? 1 : 0,
    a.adminId
  );
  logAdminAudit(
    { id: a.adminId, email: a.email, roleName: a.roleName },
    parsed.data.mfaEnabled ? 'Enabled Admin MFA' : 'Disabled Admin MFA',
    'AdminUser',
    a.adminId,
    {},
    a.ipAddress
  );
  res.json({ success: true });
});

router.delete('/security/sessions/:jti', (req: AdminAuthedRequest, res) => {
  const a = req.adminAuth!;
  if (String(req.params.jti) === a.sessionJti) {
    res.status(400).json({ error: 'Use Logout to end your current session.' });
    return;
  }
  db.prepare(
    `UPDATE admin_sessions SET revoked_at = datetime('now') WHERE admin_id = ? AND token_jti = ?`
  ).run(a.adminId, String(req.params.jti));
  res.json({ success: true });
});

// Log non-fatal system event helper reference
void recordSystemEvent;

export default router;
