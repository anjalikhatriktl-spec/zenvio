import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../../db.ts';
import type {
  AgencyPermissions,
  AgencyRole,
  PortalLoginKind,
  UserAccountStatus,
} from '../../../src/types/agency.ts';
import {
  isClientRole,
  isPermanentSuperAdminOwner,
  isPlatformAdminRole,
  PERMANENT_OWNER_EMAIL,
} from '../../../src/services/rbac.ts';

export const ZENVIO_COOKIE_NAME = 'zenvio_session';

function getJwtSecret(): string {
  return (
    process.env.JWT_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    'zenvio-dev-secret-change-in-production-2026'
  );
}

function parseJwtTtlMs(rememberMe: boolean): number {
  if (!rememberMe) return 12 * 60 * 60 * 1000;
  const raw = (process.env.JWT_EXPIRES_IN || '30d').trim().toLowerCase();
  const match = raw.match(/^(\d+)([dhm])$/);
  if (!match) return 30 * 24 * 60 * 60 * 1000;
  const val = Number(match[1]);
  const unit = match[2];
  if (unit === 'd') return val * 24 * 60 * 60 * 1000;
  if (unit === 'h') return val * 60 * 60 * 1000;
  return val * 60 * 1000;
}

export interface ZenvioJwtPayload {
  sub: string;
  portalType: PortalLoginKind;
  role: string;
  exp: number;
}

export interface ZenvioUserRecord {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string;
  role: AgencyRole;
  jobTitle: string;
  isPermanentOwner: boolean;
  invitationStatus: string;
  accountStatus: UserAccountStatus;
  assignedClientIds: string[];
  assignedProjectIds: string[];
  permissions: AgencyPermissions;
  joinedAt: string;
  lastLoginAt: string;
  mustChangePassword: boolean;
  tempPasswordExpiresAt?: string;
}

export interface ZenvioAuthedRequest extends Request {
  zAuth?: {
    portalType: PortalLoginKind;
    user: ZenvioUserRecord;
    platformAdmin?: {
      id: string;
      fullName: string;
      email: string;
      role: 'Platform Super Admin' | 'Platform Support Admin';
      isPermanentPlatformOwner: boolean;
      status: UserAccountStatus;
      lastLoginAt: string;
      mustChangePassword: boolean;
    };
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

export function signZenvioJwt(payload: ZenvioJwtPayload): string {
  const header = b64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64UrlEncode(JSON.stringify(payload));
  const sig = b64UrlEncode(
    crypto.createHmac('sha256', getJwtSecret()).update(`${header}.${body}`).digest()
  );
  return `${header}.${body}.${sig}`;
}

export function verifyZenvioJwt(token: string): ZenvioJwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = b64UrlEncode(
      crypto.createHmac('sha256', getJwtSecret()).update(`${header}.${body}`).digest()
    );
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const parsed = JSON.parse(b64UrlDecode(body)) as ZenvioJwtPayload;
    if (!parsed.exp || Date.now() > parsed.exp || !parsed.sub) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setZenvioSessionCookie(
  res: Response,
  payload: Omit<ZenvioJwtPayload, 'exp'>,
  rememberMe = true
): string {
  const ttlMs = parseJwtTtlMs(rememberMe);
  const jwt = signZenvioJwt({ ...payload, exp: Date.now() + ttlMs });
  res.cookie(ZENVIO_COOKIE_NAME, jwt, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    ...(rememberMe ? { maxAge: ttlMs } : {}),
  });
  return jwt;
}

export function clearZenvioSessionCookie(res: Response): void {
  res.clearCookie(ZENVIO_COOKIE_NAME, { path: '/' });
}

export function mapDbUserRow(row: Record<string, unknown>): ZenvioUserRecord {
  const parseArr = (raw: unknown): string[] => {
    try {
      return JSON.parse(String(raw || '[]')) as string[];
    } catch {
      return [];
    }
  };
  const parsePerms = (raw: unknown): AgencyPermissions => {
    try {
      return JSON.parse(String(raw || '{}')) as AgencyPermissions;
    } catch {
      return {} as AgencyPermissions;
    }
  };
  return {
    id: String(row.id),
    fullName: String(row.full_name),
    email: String(row.email),
    avatarUrl: String(row.avatar_url || ''),
    role: String(row.role) as AgencyRole,
    jobTitle: String(row.job_title || ''),
    isPermanentOwner: Boolean(row.is_permanent_owner),
    invitationStatus: String(row.invitation_status || 'Accepted'),
    accountStatus: String(row.account_status || 'Active') as UserAccountStatus,
    assignedClientIds: parseArr(row.assigned_client_ids_json),
    assignedProjectIds: parseArr(row.assigned_project_ids_json),
    permissions: parsePerms(row.permissions_json),
    joinedAt: String(row.joined_at),
    lastLoginAt: String(row.last_login_at || 'Never'),
    mustChangePassword: Boolean(row.must_change_password),
    tempPasswordExpiresAt: String(row.temp_password_expires_at || '') || undefined,
  };
}

// Sliding-window rate limiter for auth endpoints
const authRateBuckets = new Map<string, { count: number; resetAt: number }>();

export function zenvioRateLimit(maxAttempts = 30, windowMs = 60_000) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (process.env.VITEST === 'true' && req.headers['x-enforce-ratelimit'] !== 'true') {
      next();
      return;
    }
    const key = `${req.ip || 'local'}:${req.path}`;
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
        error: 'Too many authentication requests. Please wait a minute before retrying.',
      });
      return;
    }
    next();
  };
}

export function resolveSessionFromRequest(req: Request): ZenvioAuthedRequest['zAuth'] | null {
  const authHeader = String(req.headers.authorization || '');
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const token = (req.cookies?.[ZENVIO_COOKIE_NAME] as string | undefined) || bearerToken;
  if (!token) return null;
  const payload = verifyZenvioJwt(token);
  if (!payload) return null;

  if (payload.portalType === 'super-admin') {
    const adminRow = db
      .prepare(`SELECT * FROM z_platform_admins WHERE id = ?`)
      .get(payload.sub) as Record<string, unknown> | undefined;
    if (!adminRow) return null;
    const st = String(adminRow.status) as UserAccountStatus;
    if (st === 'Suspended' || st === 'Deactivated') return null;

    const ownerRow = db
      .prepare(`SELECT * FROM z_users WHERE LOWER(email) = ? LIMIT 1`)
      .get(PERMANENT_OWNER_EMAIL) as Record<string, unknown> | undefined;
    if (!ownerRow) return null;

    return {
      portalType: 'super-admin',
      user: mapDbUserRow(ownerRow),
      platformAdmin: {
        id: String(adminRow.id),
        fullName: String(adminRow.full_name),
        email: String(adminRow.email),
        role: String(adminRow.role) as 'Platform Super Admin' | 'Platform Support Admin',
        isPermanentPlatformOwner: Boolean(adminRow.is_permanent_platform_owner),
        status: st,
        lastLoginAt: String(adminRow.last_login_at || 'Never'),
        mustChangePassword: Boolean(adminRow.must_change_password),
      },
    };
  }

  const userRow = db.prepare(`SELECT * FROM z_users WHERE id = ?`).get(payload.sub) as
    | Record<string, unknown>
    | undefined;
  if (!userRow) return null;
  const user = mapDbUserRow(userRow);
  if (user.accountStatus === 'Suspended' || user.accountStatus === 'Deactivated') {
    return null;
  }
  return { portalType: payload.portalType, user };
}

export function requireZenvioAuth(
  req: ZenvioAuthedRequest,
  res: Response,
  next: NextFunction
): void {
  const resolved = resolveSessionFromRequest(req);
  if (!resolved) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.zAuth = resolved;
  next();
}

export function requirePasswordReady(
  req: ZenvioAuthedRequest,
  res: Response,
  next: NextFunction
): void {
  const auth = req.zAuth;
  if (!auth) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const mustChange = auth.platformAdmin
    ? auth.platformAdmin.mustChangePassword
    : auth.user.mustChangePassword;
  if (mustChange) {
    res.status(403).json({
      error: 'Password update required on first login before accessing workspace endpoints.',
      mustChangePassword: true,
    });
    return;
  }
  next();
}

export function requireSuperAdminClearance(
  req: ZenvioAuthedRequest,
  res: Response,
  next: NextFunction
): void {
  const auth = req.zAuth;
  if (!auth) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const allowed =
    Boolean(auth.platformAdmin && isPlatformAdminRole(auth.platformAdmin.role)) ||
    isPermanentSuperAdminOwner({
      ...auth.user,
      isPermanentOwner: auth.user.isPermanentOwner,
    } as never);
  if (!allowed) {
    res.status(403).json({ error: 'Forbidden: Platform Super Admin clearance required.' });
    return;
  }
  next();
}

export function requireZenvioPermission(perm: keyof AgencyPermissions) {
  return (req: ZenvioAuthedRequest, res: Response, next: NextFunction): void => {
    const auth = req.zAuth;
    if (!auth) {
      res.status(401).json({ error: 'Authentication required.' });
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

export function getAccessibleClientIds(auth: NonNullable<ZenvioAuthedRequest['zAuth']>): string[] {
  if (auth.platformAdmin || auth.user.isPermanentOwner || auth.user.role === 'Agency Owner') {
    const rows = db.prepare(`SELECT id FROM z_clients`).all() as Array<{ id: string }>;
    return rows.map((r) => r.id);
  }
  return auth.user.assignedClientIds || [];
}

export function canAccessClientId(
  auth: NonNullable<ZenvioAuthedRequest['zAuth']>,
  clientId: string
): boolean {
  if (!clientId) return false;
  if (auth.platformAdmin || auth.user.isPermanentOwner || auth.user.role === 'Agency Owner') {
    return true;
  }
  if (isClientRole(auth.user.role)) {
    return auth.user.assignedClientIds[0] === clientId;
  }
  return auth.user.assignedClientIds.includes(clientId);
}

export function assertClientScope(
  req: ZenvioAuthedRequest,
  res: Response,
  clientId: string
): boolean {
  if (!req.zAuth || !canAccessClientId(req.zAuth, clientId)) {
    res.status(403).json({ error: 'Forbidden: you are not assigned to this client workspace.' });
    return false;
  }
  return true;
}

export function forbidClientRole(
  req: ZenvioAuthedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.zAuth) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (isClientRole(req.zAuth.user.role)) {
    res.status(403).json({ error: 'Forbidden: Client accounts cannot access agency operations.' });
    return;
  }
  next();
}
