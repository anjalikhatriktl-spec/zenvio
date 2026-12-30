import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db, ADMIN_ROLE_PERMISSIONS } from './db.ts';
import { isAdminOnlyMode, isAuthorizedPrimaryAdminEmail } from './zenvio/middleware/zenvioAuth.ts';

const ADMIN_SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET ||
  `${process.env.SESSION_SECRET || 'socialflow-dev-secret-change-in-production-2026'}::admin-portal`;

export const ADMIN_COOKIE_NAME = 'sf_admin_session';
export const ADMIN_SESSION_MS = 8 * 60 * 60 * 1000;

export interface AdminSessionPayload {
  adminId: string;
  email: string;
  roleName: string;
  jti: string;
  exp: number;
}

export interface AdminAuthedRequest extends Request {
  adminAuth?: {
    adminId: string;
    email: string;
    fullName: string;
    roleName: string;
    permissions: Record<string, boolean>;
    sessionJti: string;
    ipAddress: string;
  };
}

// In-memory sliding-window rate limiter for Admin Auth endpoints
const adminRateBuckets = new Map<string, { count: number; resetAt: number }>();

export function adminRateLimit(maxAttempts = 12, windowMs = 60_000) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip || 'local'}:${req.path}`;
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
        error: 'Too many authentication attempts. Please wait a minute before trying again.',
      });
      return;
    }
    next();
  };
}

function b64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function b64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

export function signAdminToken(payload: AdminSessionPayload): string {
  const header = b64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'ADMIN_JWT' }));
  const body = b64UrlEncode(JSON.stringify(payload));
  const sig = b64UrlEncode(
    crypto.createHmac('sha256', ADMIN_SESSION_SECRET).update(`${header}.${body}`).digest()
  );
  return `${header}.${body}.${sig}`;
}

export function verifyAdminToken(token: string): AdminSessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = b64UrlEncode(
      crypto.createHmac('sha256', ADMIN_SESSION_SECRET).update(`${header}.${body}`).digest()
    );
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
    const parsed = JSON.parse(b64UrlDecode(body)) as AdminSessionPayload;
    if (!parsed.exp || Date.now() > parsed.exp || !parsed.jti || !parsed.adminId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function createAdminSession(
  adminId: string,
  email: string,
  roleName: string,
  userAgent = '',
  ipAddress = ''
): { token: string; jti: string } {
  const id = `asess_${crypto.randomUUID()}`;
  const jti = crypto.randomUUID();
  const exp = Date.now() + ADMIN_SESSION_MS;

  db.prepare(
    `INSERT INTO admin_sessions (id, admin_id, token_jti, mfa_verified, user_agent, ip_address, expires_at)
     VALUES (?, ?, ?, 1, ?, ?, ?)`
  ).run(id, adminId, jti, userAgent.slice(0, 240), ipAddress.slice(0, 80), exp);

  const token = signAdminToken({ adminId, email, roleName, jti, exp });
  return { token, jti };
}

export function revokeAdminSession(jti?: string): void {
  if (!jti) return;
  db.prepare(`UPDATE admin_sessions SET revoked_at = datetime('now') WHERE token_jti = ? AND revoked_at = ''`).run(
    jti
  );
}

export function revokeAllAdminSessions(adminId: string, exceptJti?: string): void {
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

export function requireAdminAuth(req: AdminAuthedRequest, res: Response, next: NextFunction): void {
  const bearer = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7).trim()
    : undefined;
  const cookieToken = req.cookies?.[ADMIN_COOKIE_NAME] as string | undefined;
  const token = bearer || cookieToken;

  if (!token) {
    res.status(401).json({ error: 'Super Admin authentication required.' });
    return;
  }

  const payload = verifyAdminToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Admin session expired or invalid. Please sign in again.' });
    return;
  }

  const sess = db
    .prepare(
      `SELECT mfa_verified, expires_at, revoked_at FROM admin_sessions WHERE token_jti = ? AND admin_id = ?`
    )
    .get(payload.jti, payload.adminId) as
    | { mfa_verified: number; expires_at: number; revoked_at: string }
    | undefined;

  if (!sess || sess.revoked_at || !sess.mfa_verified || Date.now() > sess.expires_at) {
    res.status(401).json({ error: 'Admin session has been revoked or expired.' });
    return;
  }

  const admin = db
    .prepare(
      `SELECT au.id, au.email, au.full_name, au.role_name, au.status, ar.permissions_json
       FROM admin_users au
       JOIN admin_roles ar ON ar.id = au.role_id
       WHERE au.id = ?`
    )
    .get(payload.adminId) as
    | {
        id: string;
        email: string;
        full_name: string;
        role_name: string;
        status: string;
        permissions_json: string;
      }
    | undefined;

  if (!admin || admin.status !== 'active') {
    res.status(403).json({ error: 'Internal administrator account is suspended or inactive.' });
    return;
  }
  if (isAdminOnlyMode() && !isAuthorizedPrimaryAdminEmail(admin.email)) {
    res.status(403).json({
      error: 'Forbidden: ZENVIO is restricted to the authorized primary Admin.',
    });
    return;
  }

  let permissions = ADMIN_ROLE_PERMISSIONS[admin.role_name] || {};
  try {
    permissions = { ...permissions, ...JSON.parse(admin.permissions_json) };
  } catch {
    // keep defaults
  }

  req.adminAuth = {
    adminId: admin.id,
    email: admin.email,
    fullName: admin.full_name,
    roleName: admin.role_name,
    permissions,
    sessionJti: payload.jti,
    ipAddress: req.ip || '',
  };

  next();
}

export function requireAdminPermission(permission: string) {
  return (req: AdminAuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.adminAuth) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }
    if (!req.adminAuth.permissions[permission]) {
      res.status(403).json({
        error: `Access denied. Your role (${req.adminAuth.roleName}) lacks "${permission}" permission.`,
      });
      return;
    }
    next();
  };
}
