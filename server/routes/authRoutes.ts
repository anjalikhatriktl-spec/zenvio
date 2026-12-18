import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import {
  db,
  hashPassword,
  verifyPassword,
  DEFAULT_ROLE_PERMISSIONS,
  createNotification,
  seedWorkspaceDefaults,
  ensureWorkspaceSubscription,
  logActivity,
} from '../db.ts';
import {
  COOKIE_NAME,
  SESSION_REMEMBER_MS,
  createSession,
  verifyToken,
  revokeSession,
  revokeAllUserSessions,
  requireAuth,
  type AuthedRequest,
} from '../auth.ts';

const router = Router();

function hashSecret(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function isStrongPassword(pw: string): boolean {
  return pw.length >= 8 && /[A-Za-z]/.test(pw) && /\d/.test(pw);
}

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(100),
  email: z.string().trim().email('Please enter a valid email address.').max(150),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(128)
    .refine(isStrongPassword, 'Password must include both letters and numbers.'),
  confirmPassword: z.string().optional(),
  acceptTerms: z.boolean().optional(),
  workspaceName: z.string().max(100).optional(),
  industry: z.string().max(100).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
  rememberMe: z.boolean().optional().default(false),
});

function setSessionCookie(
  res: import('express').Response,
  token: string,
  rememberMe = false
): void {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    ...(rememberMe ? { maxAge: SESSION_REMEMBER_MS } : {}),
    path: '/',
  });
}

function issueAuthToken(
  userId: string,
  purpose: 'password_reset' | 'email_verify' | 'email_change',
  targetEmail: string,
  ttlMinutes = 15
): { rawToken: string; code: string; expiresAt: number } {
  db.prepare(
    `UPDATE auth_tokens SET used_at = datetime('now') WHERE user_id = ? AND purpose = ? AND used_at = ''`
  ).run(userId, purpose);

  const rawToken = crypto.randomBytes(32).toString('hex');
  const code = String(crypto.randomInt(100000, 1000000));
  const expiresAt = Date.now() + ttlMinutes * 60 * 1000;

  db.prepare(
    `INSERT INTO auth_tokens (id, user_id, purpose, target_email, token_hash, code_hash, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `tok_${crypto.randomUUID()}`,
    userId,
    purpose,
    targetEmail.toLowerCase().trim(),
    hashSecret(rawToken),
    hashSecret(code),
    expiresAt
  );

  return { rawToken, code, expiresAt };
}

function buildAuthResponse(userId: string, workspaceId: string) {
  const user = db
    .prepare(
      `SELECT id, email, full_name, avatar_url, job_title, theme_preference, two_factor_enabled, email_verified, created_at FROM users WHERE id = ?`
    )
    .get(userId) as Record<string, unknown>;
  const workspace = db
    .prepare(
      `SELECT id, name, slug, industry, monthly_goal, weekly_goal, timezone, default_tone, brand_color, plan_tier FROM workspaces WHERE id = ?`
    )
    .get(workspaceId) as Record<string, unknown>;
  const member = db
    .prepare(
      `SELECT role, permissions_json FROM team_members WHERE workspace_id = ? AND (user_id = ? OR email = ?)`
    )
    .get(workspaceId, userId, String(user.email || '')) as
    | { role: string; permissions_json: string }
    | undefined;

  const role = member?.role || 'Workspace Owner';
  let permissions = DEFAULT_ROLE_PERMISSIONS[role] || DEFAULT_ROLE_PERMISSIONS.Admin;
  if (member?.permissions_json) {
    try {
      permissions = { ...permissions, ...JSON.parse(member.permissions_json) };
    } catch {
      // ignore
    }
  }

  const workspaces = db
    .prepare(
      `SELECT DISTINCT w.id, w.name, w.slug, w.industry, w.plan_tier
       FROM workspaces w
       LEFT JOIN team_members tm ON tm.workspace_id = w.id
       WHERE w.owner_id = ? OR tm.user_id = ? OR tm.email = ?
       ORDER BY w.created_at ASC`
    )
    .all(userId, userId, String(user.email || ''));

  return { user, workspace, workspaces, role, permissions };
}

router.post('/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
    return;
  }

  if (parsed.data.confirmPassword !== undefined && parsed.data.password !== parsed.data.confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  if (parsed.data.acceptTerms === false) {
    res.status(400).json({ error: 'Please accept the Terms and Conditions to create an account.' });
    return;
  }

  const email = parsed.data.email.toLowerCase().trim();
  const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const userId = `usr_${crypto.randomUUID()}`;
  const workspaceId = `ws_${crypto.randomUUID()}`;
  const wsName =
    parsed.data.workspaceName?.trim() || `${parsed.data.fullName.split(' ')[0]}'s Workspace`;
  const slugBase =
    wsName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'workspace';
  const slug = `${slugBase}-${crypto.randomBytes(3).toString('hex')}`;

  db.prepare(
    `INSERT INTO users (id, email, password_hash, full_name, job_title, email_verified) VALUES (?, ?, ?, ?, ?, 0)`
  ).run(
    userId,
    email,
    hashPassword(parsed.data.password),
    parsed.data.fullName.trim(),
    'Workspace Owner'
  );

  db.prepare(
    `INSERT INTO workspaces (id, name, slug, industry, owner_id) VALUES (?, ?, ?, ?, ?)`
  ).run(
    workspaceId,
    wsName,
    slug,
    parsed.data.industry?.trim() || 'SaaS & Digital Marketing',
    userId
  );

  db.prepare(
    `INSERT INTO team_members (id, workspace_id, user_id, email, full_name, role, status, permissions_json) VALUES (?, ?, ?, ?, ?, 'Workspace Owner', 'Active', ?)`
  ).run(
    `tm_${crypto.randomUUID()}`,
    workspaceId,
    userId,
    email,
    parsed.data.fullName.trim(),
    JSON.stringify(DEFAULT_ROLE_PERMISSIONS['Workspace Owner'])
  );

  seedWorkspaceDefaults(workspaceId);
  ensureWorkspaceSubscription(workspaceId, 'Starter', 'trialing');

  const starterGroupId = `hg_${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO hashtag_groups (id, workspace_id, name, category, description) VALUES (?, ?, ?, ?, ?)`
  ).run(starterGroupId, workspaceId, 'Brand Essentials', 'Educational', 'Starter hashtag collection');
  for (const tag of ['#BrandGrowth', '#ContentStrategy', '#SocialFlowAI']) {
    db.prepare(
      `INSERT INTO hashtags (id, workspace_id, group_id, tag, category, usage_count) VALUES (?, ?, ?, ?, 'Educational', 0)`
    ).run(`ht_${crypto.randomUUID()}`, workspaceId, starterGroupId, tag);
  }

  createNotification(
    workspaceId,
    'Workspace Created',
    `Welcome to ${wsName}! Add a social planning profile or create your first post.`,
    'success',
    userId
  );

  const verifyInfo = issueAuthToken(userId, 'email_verify', email, 60);
  const { token } = createSession(
    userId,
    workspaceId,
    email,
    true,
    req.get('user-agent') || ''
  );

  setSessionCookie(res, token, true);
  res.status(201).json({
    token,
    emailVerification: {
      verified: false,
      deliveryMode: 'local_preview',
      previewCode: verifyInfo.code,
      previewToken: verifyInfo.rawToken,
    },
    ...buildAuthResponse(userId, workspaceId),
  });
});

router.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Valid email and password are required.' });
    return;
  }

  const email = parsed.data.email.toLowerCase().trim();
  const rememberMe = Boolean(parsed.data.rememberMe);
  let user = db
    .prepare(`SELECT id, email, password_hash, account_status, suspended_reason FROM users WHERE email = ?`)
    .get(email) as
    | {
        id: string;
        email: string;
        password_hash: string;
        account_status?: string;
        suspended_reason?: string;
      }
    | undefined;

  if (!user && email === 'demo@socialflow.ai') {
    user = db
      .prepare(`SELECT id, email, password_hash, account_status, suspended_reason FROM users WHERE id = 'usr_demo_01'`)
      .get() as
      | {
          id: string;
          email: string;
          password_hash: string;
          account_status?: string;
          suspended_reason?: string;
        }
      | undefined;
  }

  if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email address or password. Please check your credentials and try again.' });
    return;
  }

  if (user.account_status === 'suspended') {
    res.status(403).json({
      error: user.suspended_reason
        ? `Account suspended: ${user.suspended_reason}`
        : 'Your account has been suspended. Please contact SocialFlow AI Support.',
    });
    return;
  }

  db.prepare(`UPDATE users SET last_login_at = datetime('now') WHERE id = ?`).run(user.id);

  const workspace = db
    .prepare(
      `SELECT w.id FROM workspaces w
       LEFT JOIN team_members tm ON tm.workspace_id = w.id
       WHERE w.owner_id = ? OR tm.user_id = ? OR tm.email = ?
       ORDER BY w.created_at ASC
       LIMIT 1`
    )
    .get(user.id, user.id, user.email) as { id: string } | undefined;

  if (!workspace) {
    res.status(404).json({ error: 'No workspace found for this user.' });
    return;
  }

  const { token } = createSession(
    user.id,
    workspace.id,
    user.email,
    rememberMe,
    req.get('user-agent') || ''
  );

  setSessionCookie(res, token, rememberMe);
  res.json({ token, rememberMe, ...buildAuthResponse(user.id, workspace.id) });
});

router.post('/demo', (req, res) => {
  const user = db
    .prepare(
      `SELECT id, email FROM users WHERE id = 'usr_demo_01' OR email IN ('anjalikhatri@gmail.com', 'demo@socialflow.ai')
       ORDER BY CASE WHEN id = 'usr_demo_01' THEN 0 ELSE 1 END LIMIT 1`
    )
    .get() as { id: string; email: string } | undefined;
  const workspace = db
    .prepare(`SELECT id FROM workspaces WHERE id = ?`)
    .get('ws_demo_01') as { id: string } | undefined;

  if (!user || !workspace) {
    res.status(500).json({ error: 'Demo workspace is not initialized.' });
    return;
  }

  const { token } = createSession(
    user.id,
    workspace.id,
    user.email,
    true,
    req.get('user-agent') || ''
  );

  setSessionCookie(res, token, true);
  res.json({ token, ...buildAuthResponse(user.id, workspace.id) });
});

router.post('/logout', (req, res) => {
  const bearer = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7).trim()
    : undefined;
  const cookieToken = req.cookies?.[COOKIE_NAME] as string | undefined;
  const token = bearer || cookieToken;
  if (token) {
    const payload = verifyToken(token);
    if (payload?.jti) {
      revokeSession(payload.jti);
    }
  }
  res.clearCookie(COOKIE_NAME, { path: '/' });
  res.json({ success: true });
});

router.post('/forgot-password', (req, res) => {
  const schema = z.object({
    email: z.string().trim().email('Please enter a valid email address.'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Valid email is required.' });
    return;
  }

  const email = parsed.data.email.toLowerCase().trim();
  const user = db
    .prepare(`SELECT id, email, full_name FROM users WHERE email = ?`)
    .get(email) as { id: string; email: string; full_name: string } | undefined;

  if (!user) {
    res.status(404).json({ error: 'No SocialFlow AI account was found with that email address.' });
    return;
  }

  const issued = issueAuthToken(user.id, 'password_reset', user.email, 15);
  res.json({
    success: true,
    email: user.email,
    expiresInMinutes: 15,
    deliveryMode: 'local_preview',
    previewCode: issued.code,
    resetToken: issued.rawToken,
    message:
      'Verification code & recovery link generated (local workspace mode — no external email server configured).',
  });
});

router.post('/verify-reset-code', (req, res) => {
  const schema = z.object({
    email: z.string().trim().email().optional(),
    code: z.string().trim().optional(),
    token: z.string().trim().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid verification payload.' });
    return;
  }

  const { email, code, token } = parsed.data;
  if (token) {
    const row = db
      .prepare(
        `SELECT t.id, t.target_email, t.expires_at, t.used_at
         FROM auth_tokens t
         WHERE t.token_hash = ? AND t.purpose = 'password_reset'`
      )
      .get(hashSecret(token)) as
      | { id: string; target_email: string; expires_at: number; used_at: string }
      | undefined;

    if (!row || row.used_at || Date.now() > row.expires_at) {
      res.status(400).json({ error: 'This password reset link has expired or already been used.' });
      return;
    }
    res.json({ valid: true, email: row.target_email, resetToken: token });
    return;
  }

  if (!email || !code) {
    res.status(400).json({ error: 'Email and 6-digit verification code are required.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT id, target_email, code_hash, expires_at, used_at, attempts
       FROM auth_tokens
       WHERE target_email = ? AND purpose = 'password_reset' AND used_at = ''
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(email.toLowerCase().trim()) as
    | {
        id: string;
        target_email: string;
        code_hash: string;
        expires_at: number;
        used_at: string;
        attempts: number;
      }
    | undefined;

  if (!row || Date.now() > row.expires_at) {
    res.status(400).json({ error: 'Verification code expired or not found. Please request a new code.' });
    return;
  }
  if (row.attempts >= 5) {
    res.status(429).json({ error: 'Too many invalid attempts. Please request a new reset code.' });
    return;
  }
  if (row.code_hash !== hashSecret(code)) {
    db.prepare(`UPDATE auth_tokens SET attempts = attempts + 1 WHERE id = ?`).run(row.id);
    res.status(400).json({ error: 'Incorrect verification code. Please try again.' });
    return;
  }

  // Issue a fresh verified single-use reset token for step 3
  const freshRawToken = crypto.randomBytes(32).toString('hex');
  db.prepare(`UPDATE auth_tokens SET token_hash = ? WHERE id = ?`).run(
    hashSecret(freshRawToken),
    row.id
  );

  res.json({ valid: true, email: row.target_email, resetToken: freshRawToken });
});

router.post('/reset-password', (req, res) => {
  const schema = z.object({
    token: z.string().trim().min(10, 'Reset token is missing or invalid.'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters long.')
      .max(128)
      .refine(isStrongPassword, 'New password must include both letters and numbers.'),
    confirmPassword: z.string(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password reset request.' });
    return;
  }
  if (parsed.data.newPassword !== parsed.data.confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT id, user_id, target_email, expires_at, used_at
       FROM auth_tokens
       WHERE token_hash = ? AND purpose = 'password_reset'`
    )
    .get(hashSecret(parsed.data.token)) as
    | { id: string; user_id: string; target_email: string; expires_at: number; used_at: string }
    | undefined;

  if (!row || row.used_at || Date.now() > row.expires_at) {
    res.status(400).json({ error: 'Reset token is invalid or has expired. Please start again.' });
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
    message: 'Your password has been updated. Please sign in with your new password.',
  });
});

router.post('/verify-email', (req, res) => {
  const schema = z.object({
    email: z.string().trim().email().optional(),
    code: z.string().trim().min(4),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Verification code is required.' });
    return;
  }

  let userId: string | undefined;
  const bearer = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7).trim()
    : undefined;
  const cookieToken = req.cookies?.[COOKIE_NAME] as string | undefined;
  const sessionTok = bearer || cookieToken;
  if (sessionTok) {
    const payload = verifyToken(sessionTok);
    userId = payload?.userId;
  }

  if (!userId && parsed.data.email) {
    const u = db
      .prepare(`SELECT id FROM users WHERE email = ?`)
      .get(parsed.data.email.toLowerCase().trim()) as { id: string } | undefined;
    userId = u?.id;
  }

  if (!userId) {
    res.status(400).json({ error: 'Unable to identify user for email verification.' });
    return;
  }

  const tok = db
    .prepare(
      `SELECT id, code_hash, expires_at, attempts FROM auth_tokens
       WHERE user_id = ? AND purpose = 'email_verify' AND used_at = ''
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(userId) as
    | { id: string; code_hash: string; expires_at: number; attempts: number }
    | undefined;

  if (!tok || Date.now() > tok.expires_at) {
    res.status(400).json({ error: 'Verification code expired. Request a fresh code.' });
    return;
  }
  if (tok.attempts >= 5) {
    res.status(429).json({ error: 'Too many invalid attempts. Request a fresh code.' });
    return;
  }
  if (tok.code_hash !== hashSecret(parsed.data.code)) {
    db.prepare(`UPDATE auth_tokens SET attempts = attempts + 1 WHERE id = ?`).run(tok.id);
    res.status(400).json({ error: 'Invalid verification code.' });
    return;
  }

  db.prepare(`UPDATE auth_tokens SET used_at = datetime('now') WHERE id = ?`).run(tok.id);
  db.prepare(`UPDATE users SET email_verified = 1, email_verified_at = datetime('now') WHERE id = ?`).run(
    userId
  );
  res.json({ success: true, email_verified: 1 });
});

router.post('/resend-verification', requireAuth, (req: AuthedRequest, res) => {
  const { userId, email } = req.auth!;
  const issued = issueAuthToken(userId, 'email_verify', email, 60);
  res.json({
    success: true,
    deliveryMode: 'local_preview',
    previewCode: issued.code,
  });
});

router.get('/me', requireAuth, (req: AuthedRequest, res) => {
  const auth = req.auth!;
  res.json(buildAuthResponse(auth.userId, auth.workspaceId));
});

// Multi-brand Workspace Creation & Switching (Module 19)
router.post('/workspaces', requireAuth, (req: AuthedRequest, res) => {
  const { userId, email, fullName } = req.auth!;
  const schema = z.object({
    name: z.string().min(2).max(100),
    industry: z.string().min(2).max(100).optional().default('Brand & Marketing'),
    timezone: z.string().optional().default('Asia/Kolkata'),
    defaultTone: z.string().optional().default('Professional'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid workspace name.' });
    return;
  }

  const workspaceId = `ws_${crypto.randomUUID()}`;
  const slugBase =
    parsed.data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'brand';
  const slug = `${slugBase}-${crypto.randomBytes(3).toString('hex')}`;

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
    `tm_${crypto.randomUUID()}`,
    workspaceId,
    userId,
    email,
    fullName,
    JSON.stringify(DEFAULT_ROLE_PERMISSIONS['Workspace Owner'])
  );

  seedWorkspaceDefaults(workspaceId);
  ensureWorkspaceSubscription(workspaceId, 'Starter', 'trialing');
  logActivity(workspaceId, fullName, 'Created Brand Workspace', 'Workspace', parsed.data.name.trim());

  const { token } = createSession(
    userId,
    workspaceId,
    email,
    Boolean(req.auth?.rememberMe),
    req.get('user-agent') || ''
  );
  if (req.auth?.sessionJti) revokeSession(req.auth.sessionJti);
  setSessionCookie(res, token, Boolean(req.auth?.rememberMe));
  res.status(201).json({ token, ...buildAuthResponse(userId, workspaceId) });
});

router.post('/switch-workspace', requireAuth, (req: AuthedRequest, res) => {
  const { userId, email } = req.auth!;
  const schema = z.object({ workspaceId: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Workspace ID is required.' });
    return;
  }

  const targetId = parsed.data.workspaceId;
  const hasAccess = db
    .prepare(
      `SELECT w.id FROM workspaces w
       LEFT JOIN team_members tm ON tm.workspace_id = w.id
       WHERE w.id = ? AND (w.owner_id = ? OR tm.user_id = ? OR tm.email = ?)
       LIMIT 1`
    )
    .get(targetId, userId, userId, email);

  if (!hasAccess) {
    res.status(403).json({ error: 'You do not have access to this workspace.' });
    return;
  }

  const { token } = createSession(
    userId,
    targetId,
    email,
    Boolean(req.auth?.rememberMe),
    req.get('user-agent') || ''
  );
  if (req.auth?.sessionJti) revokeSession(req.auth.sessionJti);
  setSessionCookie(res, token, Boolean(req.auth?.rememberMe));
  res.json({ token, ...buildAuthResponse(userId, targetId) });
});

export default router;
