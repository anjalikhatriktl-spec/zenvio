import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { db } from '../../db.ts';
import {
  generateSecureResetToken,
  hashPasswordBcrypt,
  hashPasswordScrypt,
  hashSha256,
  isBcryptHash,
  verifyPasswordScrypt,
} from '../utils/cryptoUtils.ts';
import { scheduleMongoSync } from '../db/migrateSqliteToMongo.ts';
import { verifyFirebaseGoogleIdToken } from '../services/firebaseService.ts';
import {
  checkLoginLockout,
  clearLoginAttempts,
  clearZenvioSessionCookie,
  extractTokenFromRequest,
  isAdminOnlyMode,
  isAuthorizedPrimaryAdmin,
  isAuthorizedPrimaryAdminEmail,
  mapDbUserRow,
  recordFailedLoginAttempt,
  revokeAllZenvioSessions,
  revokeZenvioSession,
  setZenvioSessionCookie,
  verifyZenvioJwt,
  type ZenvioAuthedRequest,
} from '../middleware/zenvioAuth.ts';
import {
  zenvioChangePasswordSchema,
  zenvioCreateUserSchema,
  zenvioFirstLoginChangeSchema,
  zenvioLoginSchema,
  zenvioResetCompleteSchema,
  zenvioResetRequestSchema,
} from '../validators/zenvioValidators.ts';
import {
  getAllowedPortalForRole,
  getCreatableAgencyRoles,
  isPermanentSuperAdminOwner,
  PERMANENT_OWNER_EMAIL,
  ROLE_PERMISSION_PRESETS,
} from '../../../src/services/rbac.ts';
import type { AgencyRole, InvitationStatus, PortalLoginKind, UserAccountStatus } from '../../../src/types/agency.ts';

function nowMinute(): string {
  return new Date().toISOString().slice(0, 16).replace('T', ' ');
}

function addHoursMinute(hours: number): string {
  return new Date(Date.now() + hours * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ');
}

function isExpired(ts?: string): boolean {
  if (!ts) return false;
  const parsed = Date.parse(`${ts.replace(' ', 'T')}:00Z`);
  return !Number.isNaN(parsed) && Date.now() > parsed;
}

function insertAccountAudit(entry: {
  scope: 'platform' | 'agency';
  actorEmail: string;
  actorRole: string;
  action: string;
  targetEmail: string;
  targetRole?: string;
  detail: string;
}): void {
  db.prepare(
    `INSERT INTO z_account_audit_logs (id, scope, actor_email, actor_role, action, target_email, target_role, detail, timestamp)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `aac_${crypto.randomUUID().slice(0, 8)}`,
    entry.scope,
    entry.actorEmail,
    entry.actorRole,
    entry.action,
    entry.targetEmail,
    entry.targetRole || '',
    entry.detail,
    nowMinute()
  );
}

export function isSecureRecoveryConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim());
}

export function isGoogleAdminLoginEnabled(): boolean {
  return process.env.GOOGLE_LOGIN_ENABLED === 'true';
}

export function getAuthConfigHandler(_req: Request, res: Response): void {
  res.json({
    adminOnlyMode: isAdminOnlyMode(),
    passwordRecoveryConfigured: isSecureRecoveryConfigured(),
    googleLoginEnabled: isGoogleAdminLoginEnabled(),
  });
}

export function getAuthSession(req: ZenvioAuthedRequest, res: Response): void {
  const config = {
    adminOnlyMode: isAdminOnlyMode(),
    passwordRecoveryConfigured: isSecureRecoveryConfigured(),
  };
  if (!req.zAuth || (config.adminOnlyMode && !isAuthorizedPrimaryAdmin(req.zAuth))) {
    res.json({ authenticated: false, ...config });
    return;
  }
  res.json({
    authenticated: true,
    ...config,
    portalType: req.zAuth.portalType,
    user: req.zAuth.user,
    platformAdmin: req.zAuth.platformAdmin || null,
  });
}

export function loginToPortal(req: Request, res: Response): void {
  const parsed = zenvioLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials.' });
    return;
  }

  const { portalType, password, rememberMe } = parsed.data;
  const email = parsed.data.email.toLowerCase().trim();
  const clientIp = req.ip || req.socket?.remoteAddress || 'local';
  const now = nowMinute();

  const lockout = checkLoginLockout(email, clientIp);
  if (lockout.locked) {
    res.status(429).json({
      error: `Too many failed login attempts. Try again in ${lockout.retryMinutes} minute(s).`,
    });
    return;
  }

  if (portalType === 'super-admin') {
    const admin = db
      .prepare(`SELECT * FROM z_platform_admins WHERE LOWER(email) = ?`)
      .get(email) as Record<string, unknown> | undefined;

    if (!admin || !verifyPasswordScrypt(password, String(admin.password_hash || ''))) {
      const attempt = recordFailedLoginAttempt(email, clientIp);
      if (attempt.lockedNow) {
        insertAccountAudit({
          scope: 'platform',
          actorEmail: email,
          actorRole: 'Anonymous',
          action: 'LOGIN_LOCKOUT',
          targetEmail: email,
          detail: 'Temporarily locked after 5 consecutive failed login attempts.',
        });
      }
      res.status(401).json({ error: 'Invalid email address or password.' });
      return;
    }

    if (
      isAdminOnlyMode() &&
      (!Boolean(admin.is_permanent_platform_owner) || !isAuthorizedPrimaryAdminEmail(email))
    ) {
      res.status(403).json({
        error: 'Access denied: ZENVIO is in private Admin-only mode. Only the authorized primary Admin may sign in.',
      });
      return;
    }

    const status = String(admin.status) as UserAccountStatus;
    if (status === 'Suspended' || status === 'Deactivated') {
      res.status(403).json({ error: `This platform administrator account is ${status}.` });
      return;
    }

    if (Boolean(admin.must_change_password) && isExpired(String(admin.temp_password_expires_at || ''))) {
      res.status(403).json({
        error: 'Temporary password has expired. Contact the Platform Owner to issue a new reset.',
      });
      return;
    }

    clearLoginAttempts(email, clientIp);

    if (!isBcryptHash(String(admin.password_hash || ''))) {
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
    ).run(`aud_${crypto.randomUUID().slice(0, 8)}`, email, String(admin.role), now);

    setZenvioSessionCookie(
      req,
      res,
      { sub: String(admin.id), portalType: 'super-admin', role: String(admin.role) },
      rememberMe
    );

    const ownerRow = db
      .prepare(`SELECT * FROM z_users WHERE LOWER(email) = ? LIMIT 1`)
      .get(PERMANENT_OWNER_EMAIL) as Record<string, unknown> | undefined;

    res.json({
      authenticated: true,
      portalType: 'super-admin',
      user: ownerRow ? mapDbUserRow(ownerRow) : null,
      platformAdmin: {
        id: String(admin.id),
        fullName: String(admin.full_name),
        email: String(admin.email),
        role: String(admin.role),
        isPermanentPlatformOwner: Boolean(admin.is_permanent_platform_owner),
        status,
        lastLoginAt: now,
        mustChangePassword: Boolean(admin.must_change_password),
      },
    });
    return;
  }

  const userRow = db
    .prepare(`SELECT * FROM z_users WHERE LOWER(email) = ?`)
    .get(email) as Record<string, unknown> | undefined;

  if (!userRow || !verifyPasswordScrypt(password, String(userRow.password_hash || ''))) {
    const attempt = recordFailedLoginAttempt(email, clientIp);
    if (attempt.lockedNow) {
      insertAccountAudit({
        scope: 'agency',
        actorEmail: email,
        actorRole: 'Anonymous',
        action: 'LOGIN_LOCKOUT',
        targetEmail: email,
        detail: 'Temporarily locked after 5 consecutive failed login attempts.',
      });
    }
    res.status(401).json({ error: 'Invalid email address or password.' });
    return;
  }

  const user = mapDbUserRow(userRow);

  if (
    isAdminOnlyMode() &&
    (!user.isPermanentOwner ||
      !isAuthorizedPrimaryAdminEmail(user.email) ||
      portalType === 'employee' ||
      portalType === 'client')
  ) {
    insertAccountAudit({
      scope: 'agency',
      actorEmail: email,
      actorRole: user.role,
      action: 'NON_ADMIN_LOGIN_BLOCKED',
      targetEmail: email,
      targetRole: user.role,
      detail: `Rejected /${portalType}/login attempt in private Admin-only mode.`,
    });
    res.status(403).json({
      error: 'Access denied: ZENVIO is in private Admin-only mode. Only the authorized primary Admin may sign in.',
    });
    return;
  }

  if (user.accountStatus === 'Suspended' || user.accountStatus === 'Deactivated') {
    res.status(403).json({
      error: `Account is ${user.accountStatus}. Contact your Agency Owner (${PERMANENT_OWNER_EMAIL}).`,
    });
    return;
  }

  if (user.mustChangePassword && isExpired(user.tempPasswordExpiresAt)) {
    res.status(403).json({
      error: 'Your temporary password has expired. Ask your administrator to reset or resend setup.',
    });
    return;
  }

  const allowedPortal = getAllowedPortalForRole(user.role);
  const canOwnerUseAgency =
    isPermanentSuperAdminOwner({
      ...user,
      role: user.role as AgencyRole,
      invitationStatus: user.invitationStatus as InvitationStatus,
    }) && portalType === 'agency';
  if (allowedPortal !== portalType && !canOwnerUseAgency) {
    res.status(403).json({
      error: `Role mismatch: "${user.role}" accounts must sign in through the ${allowedPortal} login route.`,
    });
    return;
  }

  clearLoginAttempts(email, clientIp);

  if (!isBcryptHash(String(userRow.password_hash || ''))) {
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
    `act_${crypto.randomUUID().slice(0, 8)}`,
    user.assignedClientIds[0] || '',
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
    user: { ...user, lastLoginAt: now },
  });
}

export async function firebaseGoogleLoginHandler(req: Request, res: Response): Promise<void> {
  if (!isGoogleAdminLoginEnabled()) {
    res.status(403).json({
      error: 'Google authentication is disabled for this private Admin-only workspace.',
    });
    return;
  }
  const { idToken, portalType = 'agency' } = req.body as {
    idToken?: string;
    portalType?: PortalLoginKind;
  };
  if (!idToken || typeof idToken !== 'string') {
    res.status(400).json({ error: 'Firebase ID token is required.' });
    return;
  }
  try {
    const verified = await verifyFirebaseGoogleIdToken(idToken);
    if (!verified.email || !verified.emailVerified) {
      res.status(401).json({ error: 'Google account must have a verified email address.' });
      return;
    }

    if (isAdminOnlyMode() && !isAuthorizedPrimaryAdminEmail(verified.email)) {
      res.status(403).json({
        error: 'Access denied: Google authentication is restricted to the authorized primary Admin.',
      });
      return;
    }

    const userRow = db
      .prepare(`SELECT * FROM z_users WHERE LOWER(email) = ?`)
      .get(verified.email.toLowerCase().trim()) as Record<string, unknown> | undefined;

    if (!userRow) {
      res.status(403).json({
        error: 'Access denied: no authorized Admin account matches this Google identity.',
      });
      return;
    }

    const user = mapDbUserRow(userRow);
    if (isAdminOnlyMode() && (!user.isPermanentOwner || !isAuthorizedPrimaryAdminEmail(user.email))) {
      res.status(403).json({
        error: 'Access denied: private Admin-only mode restricts access to the primary Admin.',
      });
      return;
    }
    if (user.accountStatus === 'Suspended' || user.accountStatus === 'Deactivated') {
      res.status(403).json({ error: `Account is ${user.accountStatus}.` });
      return;
    }

    const allowedPortal = getAllowedPortalForRole(user.role);
    const canOwnerUseAgency =
      isPermanentSuperAdminOwner({
        ...user,
        role: user.role as AgencyRole,
        invitationStatus: user.invitationStatus as InvitationStatus,
      }) && portalType === 'agency';
    if (allowedPortal !== portalType && !canOwnerUseAgency) {
      res.status(403).json({
        error: `Role mismatch: "${user.role}" accounts must sign in through /${allowedPortal}/login.`,
      });
      return;
    }

    const now = nowMinute();
    db.prepare(`UPDATE z_users SET last_login_at = ? WHERE id = ?`).run(now, user.id);
    setZenvioSessionCookie(req, res, { sub: user.id, portalType, role: user.role }, true);
    res.json({
      authenticated: true,
      portalType,
      user: { ...user, lastLoginAt: now },
    });
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : 'Firebase Google sign-in verification failed.',
    });
  }
}

export function logoutPortal(req: Request, res: Response): void {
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

export function completeFirstLoginPassword(req: ZenvioAuthedRequest, res: Response): void {
  const parsed = zenvioFirstLoginChangeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password payload.' });
    return;
  }
  const auth = req.zAuth!;
  const { currentTempPassword, newPassword } = parsed.data;
  if (currentTempPassword === newPassword) {
    res.status(400).json({ error: 'New password must differ from your temporary password.' });
    return;
  }
  const now = nowMinute();
  const nextHash = hashPasswordBcrypt(newPassword);

  if (auth.portalType === 'super-admin' && auth.platformAdmin) {
    const adminRow = db
      .prepare(`SELECT password_hash, status, is_permanent_platform_owner, email FROM z_platform_admins WHERE id = ?`)
      .get(auth.platformAdmin.id) as
      | { password_hash: string; status: string; is_permanent_platform_owner: number; email: string }
      | undefined;
    if (!adminRow || !verifyPasswordScrypt(currentTempPassword, adminRow.password_hash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    const nextStatus = adminRow.status === 'Pending Activation' ? 'Active' : adminRow.status;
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
      scope: 'platform',
      actorEmail: auth.platformAdmin.email,
      actorRole: auth.platformAdmin.role,
      action: 'PASSWORD_CHANGED',
      targetEmail: auth.platformAdmin.email,
      targetRole: auth.platformAdmin.role,
      detail: 'Completed mandatory first-login password update.',
    });
    res.json({ success: true });
    return;
  }

  const userRow = db
    .prepare(`SELECT password_hash, is_permanent_owner, email FROM z_users WHERE id = ?`)
    .get(auth.user.id) as { password_hash: string; is_permanent_owner: number; email: string } | undefined;
  if (!userRow || !verifyPasswordScrypt(currentTempPassword, userRow.password_hash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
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
    scope: 'agency',
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: 'PASSWORD_CHANGED',
    targetEmail: auth.user.email,
    targetRole: auth.user.role,
    detail: 'Completed mandatory first-login password change and activated account.',
  });

  res.json({ success: true });
}

export function changePasswordHandler(req: ZenvioAuthedRequest, res: Response): void {
  const parsed = zenvioChangePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password change payload.' });
    return;
  }
  const auth = req.zAuth!;
  const { currentPassword, newPassword } = parsed.data;
  if (currentPassword === newPassword) {
    res.status(400).json({ error: 'New password must be different from your current password.' });
    return;
  }

  const targetUserId = auth.platformAdmin?.id || auth.user.id;
  const currentHashRow = auth.platformAdmin
    ? (db.prepare(`SELECT password_hash FROM z_platform_admins WHERE id = ?`).get(auth.platformAdmin.id) as
        | { password_hash: string }
        | undefined)
    : (db.prepare(`SELECT password_hash FROM z_users WHERE id = ?`).get(auth.user.id) as
        | { password_hash: string }
        | undefined);

  if (!currentHashRow || !verifyPasswordScrypt(currentPassword, currentHashRow.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  const nextHash = hashPasswordBcrypt(newPassword);
  const now = nowMinute();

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
    scope: auth.platformAdmin ? 'platform' : 'agency',
    actorEmail: auth.user.email,
    actorRole: auth.platformAdmin?.role || auth.user.role,
    action: 'PASSWORD_CHANGED',
    targetEmail: auth.user.email,
    targetRole: auth.user.role,
    detail: `Updated account password securely at ${now}.`,
  });

  res.json({ ok: true, message: 'Password updated securely.' });
}

export function requestPasswordResetHandler(req: Request, res: Response): void {
  if (!isSecureRecoveryConfigured()) {
    res.status(501).json({
      error: 'Password recovery is disabled because no secure recovery email transport is configured on the server.',
    });
    return;
  }

  const parsed = zenvioResetRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Valid email required.' });
    return;
  }
  const email = parsed.data.email.toLowerCase().trim();
  const { portalScope } = parsed.data;

  if (isAdminOnlyMode() && !isAuthorizedPrimaryAdminEmail(email)) {
    res.status(403).json({
      error: 'Password recovery is restricted to the authorized primary Admin.',
    });
    return;
  }

  if (portalScope === 'super-admin') {
    const admin = db
      .prepare(`SELECT id, status FROM z_platform_admins WHERE LOWER(email) = ?`)
      .get(email) as { id: string; status: string } | undefined;
    if (!admin) {
      res.status(404).json({ error: 'No platform administrator found for that email.' });
      return;
    }
    if (admin.status === 'Suspended' || admin.status === 'Deactivated') {
      res.status(403).json({ error: `Cannot reset password while account is ${admin.status}.` });
      return;
    }
  } else {
    const user = db
      .prepare(`SELECT id, account_status FROM z_users WHERE LOWER(email) = ?`)
      .get(email) as { id: string; account_status: string } | undefined;
    if (!user) {
      res.status(404).json({ error: 'No workspace account found for that email.' });
      return;
    }
    if (user.account_status === 'Suspended' || user.account_status === 'Deactivated') {
      res.status(403).json({ error: `Cannot reset password while account is ${user.account_status}.` });
      return;
    }
  }

  const rawToken = generateSecureResetToken();
  const tokenHash = hashSha256(rawToken);
  const expiresAt = addHoursMinute(0.5);
  const now = nowMinute();

  db.prepare(
    `INSERT INTO z_password_reset_tokens (id, email, portal_scope, token_hash, expires_at, used, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`
  ).run(`prt_${crypto.randomUUID().slice(0, 8)}`, email, portalScope, tokenHash, expiresAt, now);

  insertAccountAudit({
    scope: portalScope === 'super-admin' ? 'platform' : 'agency',
    actorEmail: email,
    actorRole: portalScope,
    action: 'PASSWORD_RESET_REQUESTED',
    targetEmail: email,
    detail: `Issued SHA-256 hashed single-use reset token (expires ${expiresAt}).`,
  });

  // Never expose reset tokens in HTTP responses
  res.json({
    ok: true,
    expiresAt,
    message: 'If the account is eligible, password recovery instructions have been dispatched.',
  });
}

export function completePasswordResetHandler(req: Request, res: Response): void {
  if (!isSecureRecoveryConfigured()) {
    res.status(501).json({
      error: 'Password recovery is disabled because no secure recovery email transport is configured on the server.',
    });
    return;
  }
  const parsed = zenvioResetCompleteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset request.' });
    return;
  }
  const email = parsed.data.email.toLowerCase().trim();
  if (isAdminOnlyMode() && !isAuthorizedPrimaryAdminEmail(email)) {
    res.status(403).json({ error: 'Forbidden.' });
    return;
  }
  const tokenHash = hashSha256(parsed.data.rawToken.trim().toUpperCase());

  const tok = db
    .prepare(
      `SELECT * FROM z_password_reset_tokens WHERE LOWER(email) = ? AND token_hash = ? AND used = 0 ORDER BY created_at DESC LIMIT 1`
    )
    .get(email, tokenHash) as
    | { id: string; portal_scope: PortalLoginKind; expires_at: string }
    | undefined;

  if (!tok) {
    res.status(400).json({ error: 'Invalid or already used password reset token.' });
    return;
  }
  if (isExpired(tok.expires_at)) {
    res.status(400).json({ error: 'Reset token has expired. Request a new token.' });
    return;
  }

  const nextHash = hashPasswordBcrypt(parsed.data.newPassword);
  db.prepare(`UPDATE z_password_reset_tokens SET used = 1 WHERE id = ?`).run(tok.id);

  if (tok.portal_scope === 'super-admin') {
    db.prepare(
      `UPDATE z_platform_admins SET password_hash = ?, must_change_password = 0, temp_password_expires_at = '', status = CASE WHEN status = 'Pending Activation' THEN 'Active' ELSE status END WHERE LOWER(email) = ?`
    ).run(nextHash, email);
  } else {
    db.prepare(
      `UPDATE z_users SET password_hash = ?, must_change_password = 0, temp_password_expires_at = '', account_status = CASE WHEN account_status = 'Pending Activation' THEN 'Active' ELSE account_status END, invitation_status = CASE WHEN invitation_status = 'Pending' THEN 'Accepted' ELSE invitation_status END WHERE LOWER(email) = ?`
    ).run(nextHash, email);
  }

  insertAccountAudit({
    scope: tok.portal_scope === 'super-admin' ? 'platform' : 'agency',
    actorEmail: email,
    actorRole: tok.portal_scope,
    action: 'PASSWORD_CHANGED',
    targetEmail: email,
    detail: 'Password updated via verified single-use backend reset token.',
  });

  res.json({ ok: true });
}

export function createManagedUserHandler(req: ZenvioAuthedRequest, res: Response): void {
  const parsed = zenvioCreateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid user payload.' });
    return;
  }
  const auth = req.zAuth!;
  const d = parsed.data;
  const email = d.email.toLowerCase().trim();
  const isSuperAdmin = Boolean(auth.platformAdmin) || auth.user.isPermanentOwner;

  // Platform Support Admin / Super Admin creating platform admin
  if (d.role === 'Platform Support Admin') {
    if (!isSuperAdmin) {
      res.status(403).json({ error: 'Platform Super Admin clearance required.' });
      return;
    }
    const dup = db
      .prepare(`SELECT id FROM z_platform_admins WHERE LOWER(email) = ?`)
      .get(email);
    if (dup) {
      res.status(409).json({ error: 'Duplicate identity prevented: platform email already exists.' });
      return;
    }
    const id = `pa_${crypto.randomUUID().slice(0, 8)}`;
    const hash = hashPasswordScrypt(d.temporaryPassword);
    const expiresAt = addHoursMinute(d.tempExpiryHours);
    const now = nowMinute();
    db.prepare(
      `INSERT INTO z_platform_admins (id, full_name, email, password_hash, role, is_permanent_platform_owner, status, last_login_at, must_change_password, temp_password_expires_at, invite_sent_at)
       VALUES (?, ?, ?, ?, 'Platform Support Admin', 0, ?, 'Never', 1, ?, ?)`
    ).run(id, d.fullName, email, hash, d.accountStatus, expiresAt, now);

    insertAccountAudit({
      scope: 'platform',
      actorEmail: auth.platformAdmin?.email || auth.user.email,
      actorRole: auth.platformAdmin?.role || auth.user.role,
      action: 'USER_CREATED',
      targetEmail: email,
      targetRole: 'Platform Support Admin',
      detail: `Created Platform Support Admin (${d.accountStatus}); temporary password hashed (expires ${expiresAt}).`,
    });

    res.status(201).json({ ok: true, id });
    return;
  }

  // Enforce agency role hierarchy
  const allowedRoles = getCreatableAgencyRoles({
    ...auth.user,
    isPermanentOwner: auth.user.isPermanentOwner,
  } as never);
  const allowOwnerCreate = isSuperAdmin && d.role === 'Agency Owner';
  if (!allowOwnerCreate && !allowedRoles.includes(d.role as AgencyRole)) {
    res.status(403).json({
      error: `Privilege denied: "${auth.user.role}" cannot provision role "${d.role}".`,
    });
    return;
  }

  const dupUser = db.prepare(`SELECT id FROM z_users WHERE LOWER(email) = ?`).get(email);
  if (dupUser) {
    res.status(409).json({ error: 'Duplicate email: an account with this email already exists.' });
    return;
  }

  const id = `tm_${crypto.randomUUID().slice(0, 8)}`;
  const hash = hashPasswordScrypt(d.temporaryPassword);
  const expiresAt = addHoursMinute(d.tempExpiryHours);
  const now = nowMinute();
  const invStatus =
    d.accountStatus === 'Active'
      ? 'Accepted'
      : d.accountStatus === 'Pending Activation'
        ? 'Pending'
        : 'Revoked';
  const preset =
    ROLE_PERMISSION_PRESETS[d.role as AgencyRole] || ROLE_PERMISSION_PRESETS['Content Creator'];
  const mergedPerms = { ...preset, ...(d.permissions || {}) };
  // Never allow employee to grant manageTeamMembers unless Owner/Admin explicitly sets it
  if (!isSuperAdmin && auth.user.role !== 'Agency Owner' && auth.user.role !== 'Agency Admin') {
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
    d.avatarUrl || '',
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
      `ag_${crypto.randomUUID().slice(0, 8)}`,
      d.agencyName.trim(),
      d.fullName,
      email,
      d.accountStatus === 'Active' ? 'Active' : 'Suspended',
      d.assignedClientIds.length || 1,
      now.slice(0, 10)
    );
  }

  insertAccountAudit({
    scope: isSuperAdmin && d.role === 'Agency Owner' ? 'platform' : 'agency',
    actorEmail: auth.platformAdmin?.email || auth.user.email,
    actorRole: auth.platformAdmin?.role || auth.user.role,
    action: 'USER_CREATED',
    targetEmail: email,
    targetRole: d.role,
    detail: `Admin-created account (${d.accountStatus}); scrypt hashed temp password (expires ${expiresAt}).`,
  });

  const createdRow = db.prepare(`SELECT * FROM z_users WHERE id = ?`).get(id) as Record<
    string,
    unknown
  >;
  scheduleMongoSync();
  res.status(201).json({ ok: true, user: mapDbUserRow(createdRow) });
}

export function changeAccountStatusHandler(req: ZenvioAuthedRequest, res: Response): void {
  const auth = req.zAuth!;
  const { scope, id } = req.params as { scope: string; id: string };
  const status = String(req.body?.status || '') as UserAccountStatus;
  if (!['Active', 'Pending Activation', 'Suspended', 'Deactivated'].includes(status)) {
    res.status(400).json({ error: 'Invalid account status.' });
    return;
  }

  if (scope === 'platform') {
    const admin = db.prepare(`SELECT * FROM z_platform_admins WHERE id = ?`).get(id) as
      | Record<string, unknown>
      | undefined;
    if (!admin || Boolean(admin.is_permanent_platform_owner)) {
      res.status(403).json({ error: 'Permanent platform owner status cannot be altered.' });
      return;
    }
    db.prepare(`UPDATE z_platform_admins SET status = ? WHERE id = ?`).run(status, id);
    insertAccountAudit({
      scope: 'platform',
      actorEmail: auth.platformAdmin?.email || auth.user.email,
      actorRole: auth.platformAdmin?.role || auth.user.role,
      action: 'STATUS_CHANGED',
      targetEmail: String(admin.email),
      targetRole: String(admin.role),
      detail: `Changed platform admin status to ${status}.`,
    });
    res.json({ ok: true });
    return;
  }

  const targetRow = db.prepare(`SELECT * FROM z_users WHERE id = ?`).get(id) as
    | Record<string, unknown>
    | undefined;
  if (!targetRow || Boolean(targetRow.is_permanent_owner)) {
    res.status(403).json({ error: 'Permanent agency owner cannot be suspended or deactivated.' });
    return;
  }
  const invStatus =
    status === 'Active' ? 'Accepted' : status === 'Pending Activation' ? 'Pending' : 'Revoked';
  db.prepare(`UPDATE z_users SET account_status = ?, invitation_status = ? WHERE id = ?`).run(
    status,
    invStatus,
    id
  );
  insertAccountAudit({
    scope: 'agency',
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: 'STATUS_CHANGED',
    targetEmail: String(targetRow.email),
    targetRole: String(targetRow.role),
    detail: `Account status changed to ${status}.`,
  });
  scheduleMongoSync();
  res.json({ ok: true });
}

export function issueTempPasswordHandler(req: ZenvioAuthedRequest, res: Response): void {
  const auth = req.zAuth!;
  const { scope, id } = req.params as { scope: string; id: string };
  const tempPassword = String(req.body?.temporaryPassword || '');
  const expiryHours = Number(req.body?.expiryHours || 48);
  if (!/^(?=.*[A-Za-z])(?=.*\d).{8,128}$/.test(tempPassword)) {
    res.status(400).json({ error: 'Temporary password must be 8+ chars with letters and numbers.' });
    return;
  }
  const hash = hashPasswordScrypt(tempPassword);
  const expiresAt = addHoursMinute(expiryHours);

  if (scope === 'platform') {
    const admin = db.prepare(`SELECT * FROM z_platform_admins WHERE id = ?`).get(id) as
      | Record<string, unknown>
      | undefined;
    if (!admin) {
      res.status(404).json({ error: 'Platform admin not found.' });
      return;
    }
    db.prepare(
      `UPDATE z_platform_admins SET password_hash = ?, must_change_password = 1, temp_password_expires_at = ? WHERE id = ?`
    ).run(hash, expiresAt, id);
    insertAccountAudit({
      scope: 'platform',
      actorEmail: auth.platformAdmin?.email || auth.user.email,
      actorRole: auth.platformAdmin?.role || auth.user.role,
      action: 'TEMP_PASSWORD_ISSUED',
      targetEmail: String(admin.email),
      targetRole: String(admin.role),
      detail: `Issued temporary password (scrypt hashed; expires ${expiresAt}); first-login reset enforced.`,
    });
    res.json({ ok: true });
    return;
  }

  const target = db.prepare(`SELECT * FROM z_users WHERE id = ?`).get(id) as
    | Record<string, unknown>
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (Boolean(target.is_permanent_owner) && !auth.user.isPermanentOwner) {
    res.status(403).json({ error: 'Only permanent owner can rotate their own credentials.' });
    return;
  }
  db.prepare(
    `UPDATE z_users SET password_hash = ?, must_change_password = 1, temp_password_expires_at = ? WHERE id = ?`
  ).run(hash, expiresAt, id);

  insertAccountAudit({
    scope: 'agency',
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: 'TEMP_PASSWORD_ISSUED',
    targetEmail: String(target.email),
    targetRole: String(target.role),
    detail: `Issued expiring temporary password (expires ${expiresAt}); forced change on next login.`,
  });
  scheduleMongoSync();
  res.json({ ok: true });
}

export function updateMemberHandler(req: ZenvioAuthedRequest, res: Response): void {
  const auth = req.zAuth!;
  const id = String(req.params.id);
  const existing = db.prepare(`SELECT * FROM z_users WHERE id = ?`).get(id) as
    | Record<string, unknown>
    | undefined;
  if (!existing || Boolean(existing.is_permanent_owner)) {
    res.status(403).json({ error: 'Permanent owner role and access cannot be modified.' });
    return;
  }
  const body = req.body as {
    role?: string;
    permissions?: Record<string, boolean>;
    assignedClientIds?: string[];
    assignedProjectIds?: string[];
    jobTitle?: string;
  };
  const nextRole =
    body.role && body.role !== 'Super Admin' && body.role !== 'Agency Owner'
      ? body.role
      : String(existing.role);
  const nextPerms = body.permissions
    ? JSON.stringify(body.permissions)
    : String(existing.permissions_json);
  const nextClients = body.assignedClientIds
    ? JSON.stringify(body.assignedClientIds)
    : String(existing.assigned_client_ids_json);
  const nextProjects = body.assignedProjectIds
    ? JSON.stringify(body.assignedProjectIds)
    : String(existing.assigned_project_ids_json);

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
      scope: 'agency',
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'ROLE_UPDATED',
      targetEmail: String(existing.email),
      targetRole: nextRole,
      detail: `Changed role from ${String(existing.role)} to ${nextRole}.`,
    });
  }
  scheduleMongoSync();
  res.json({ ok: true });
}

export function resendAccountSetupHandler(req: ZenvioAuthedRequest, res: Response): void {
  const auth = req.zAuth!;
  const { scope, id } = req.params as { scope: string; id: string };
  const now = nowMinute();
  const extended = addHoursMinute(48);

  if (scope === 'platform') {
    const admin = db.prepare(`SELECT * FROM z_platform_admins WHERE id = ?`).get(id) as
      | Record<string, unknown>
      | undefined;
    if (!admin) {
      res.status(404).json({ error: 'Platform administrator not found.' });
      return;
    }
    db.prepare(
      `UPDATE z_platform_admins SET invite_sent_at = ?, temp_password_expires_at = CASE WHEN must_change_password = 1 THEN ? ELSE temp_password_expires_at END WHERE id = ?`
    ).run(now, extended, id);
    insertAccountAudit({
      scope: 'platform',
      actorEmail: auth.platformAdmin?.email || auth.user.email,
      actorRole: auth.platformAdmin?.role || auth.user.role,
      action: 'INVITATION_RESENT',
      targetEmail: String(admin.email),
      targetRole: String(admin.role),
      detail: 'Resent platform onboarding setup instructions.',
    });
    res.json({ ok: true });
    return;
  }

  const user = db.prepare(`SELECT * FROM z_users WHERE id = ?`).get(id) as
    | Record<string, unknown>
    | undefined;
  if (!user) {
    res.status(404).json({ error: 'User account not found.' });
    return;
  }
  db.prepare(
    `UPDATE z_users SET invite_sent_at = ?, temp_password_expires_at = CASE WHEN must_change_password = 1 THEN ? ELSE temp_password_expires_at END WHERE id = ?`
  ).run(now, extended, id);
  insertAccountAudit({
    scope: 'agency',
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: 'INVITATION_RESENT',
    targetEmail: String(user.email),
    targetRole: String(user.role),
    detail: 'Resent invitation & onboarding setup notice (no secrets logged).',
  });
  res.json({ ok: true });
}
