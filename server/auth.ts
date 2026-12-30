import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db, DEFAULT_ROLE_PERMISSIONS } from './db.ts';
import { isAdminOnlyMode, isAuthorizedPrimaryAdminEmail } from './zenvio/middleware/zenvioAuth.ts';

const SESSION_SECRET =
  process.env.SESSION_SECRET || 'socialflow-dev-secret-change-in-production-2026';
export const COOKIE_NAME = 'sf_session';

export interface SessionPayload {
  userId: string;
  workspaceId: string;
  email: string;
  jti?: string;
  exp: number;
}

export interface AuthedRequest extends Request {
  auth?: {
    userId: string;
    workspaceId: string;
    email: string;
    fullName: string;
    role: string;
    permissions: Record<string, boolean>;
    sessionJti?: string;
    rememberMe?: boolean;
  };
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

export function signToken(payload: SessionPayload): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(JSON.stringify(payload));
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', SESSION_SECRET).update(`${header}.${body}`).digest()
  );
  return `${header}.${body}.${signature}`;
}

export function verifyToken(token: string): SessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = base64UrlEncode(
      crypto.createHmac('sha256', SESSION_SECRET).update(`${header}.${body}`).digest()
    );
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const parsed = JSON.parse(base64UrlDecode(body)) as SessionPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export const SESSION_SHORT_MS = 24 * 60 * 60 * 1000;
export const SESSION_REMEMBER_MS = 30 * 24 * 60 * 60 * 1000;

export function createSession(
  userId: string,
  workspaceId: string,
  email: string,
  rememberMe = false,
  userAgent = ''
): { token: string; jti: string; maxAgeMs: number } {
  const id = `sess_${crypto.randomUUID()}`;
  const jti = crypto.randomUUID();
  const maxAgeMs = rememberMe ? SESSION_REMEMBER_MS : SESSION_SHORT_MS;
  const exp = Date.now() + maxAgeMs;

  db.prepare(
    `INSERT INTO sessions (id, user_id, workspace_id, token_jti, remember_me, user_agent, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, userId, workspaceId, jti, rememberMe ? 1 : 0, userAgent.slice(0, 240), exp);

  const token = signToken({ userId, workspaceId, email, jti, exp });
  return { token, jti, maxAgeMs };
}

export function revokeSession(jti?: string): void {
  if (!jti) return;
  db.prepare(`UPDATE sessions SET revoked_at = datetime('now') WHERE token_jti = ? AND revoked_at = ''`).run(jti);
}

export function revokeAllUserSessions(userId: string, exceptJti?: string): void {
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

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const bearer = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7).trim()
    : undefined;
  const cookieToken = req.cookies?.[COOKIE_NAME] as string | undefined;
  const token = bearer || cookieToken;

  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }

  let rememberMe = false;
  if (payload.jti) {
    const sess = db
      .prepare(`SELECT remember_me, expires_at, revoked_at FROM sessions WHERE token_jti = ? AND user_id = ?`)
      .get(payload.jti, payload.userId) as
      | { remember_me: number; expires_at: number; revoked_at: string }
      | undefined;
    if (!sess || sess.revoked_at || Date.now() > sess.expires_at) {
      res.status(401).json({ error: 'Your session has been signed out or expired. Please sign in again.' });
      return;
    }
    rememberMe = Boolean(sess.remember_me);
  }

  const user = db
    .prepare(`SELECT id, email, full_name, account_status FROM users WHERE id = ?`)
    .get(payload.userId) as
    | { id: string; email: string; full_name: string; account_status?: string }
    | undefined;

  if (!user) {
    res.status(401).json({ error: 'User account not found.' });
    return;
  }
  if (isAdminOnlyMode() && !isAuthorizedPrimaryAdminEmail(user.email)) {
    res.status(403).json({
      error: 'Forbidden: ZENVIO is restricted to the authorized primary Admin.',
    });
    return;
  }
  if (user.account_status === 'suspended') {
    res.status(403).json({
      error: 'Your account has been suspended. Please contact SocialFlow AI Support.',
    });
    return;
  }

  const membership = db
    .prepare(
      `SELECT role, permissions_json FROM team_members WHERE workspace_id = ? AND (user_id = ? OR email = ?)`
    )
    .get(payload.workspaceId, user.id, user.email) as
    | { role: string; permissions_json: string }
    | undefined;

  const workspace = db
    .prepare(`SELECT id, owner_id, status FROM workspaces WHERE id = ?`)
    .get(payload.workspaceId) as { id: string; owner_id: string; status?: string } | undefined;

  if (!workspace || (!membership && workspace.owner_id !== user.id)) {
    res.status(403).json({ error: 'Workspace access denied.' });
    return;
  }
  if (workspace.status === 'suspended') {
    res.status(403).json({
      error: 'This workspace is currently suspended. Contact support for assistance.',
    });
    return;
  }

  const role = membership?.role || 'Admin';
  let permissions = DEFAULT_ROLE_PERMISSIONS[role] || DEFAULT_ROLE_PERMISSIONS.Viewer;
  if (membership?.permissions_json) {
    try {
      permissions = { ...permissions, ...JSON.parse(membership.permissions_json) };
    } catch {
      // keep default role permissions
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
    rememberMe,
  };

  next();
}

export function requirePermission(permission: string) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (!req.auth.permissions[permission]) {
      res.status(403).json({
        error: `Your role (${req.auth.role}) does not have permission to perform this action.`,
      });
      return;
    }
    next();
  };
}
