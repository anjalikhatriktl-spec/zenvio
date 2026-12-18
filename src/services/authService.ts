import type {
  ActiveSessionState,
  PlatformAdminAccount,
  PortalLoginKind,
  TeamMemberProfile,
  UserAccountStatus,
} from '../types/agency';
import {
  getAllowedPortalForRole,
  isPermanentSuperAdminOwner,
  PERMANENT_OWNER_EMAIL,
} from './rbac';

const SESSION_SALT = 'zenvio-mock-auth-v1-salt';
const PASSWORD_PEPPER = 'zenvio-local-prototype-pepper-2026';

function fnvMix(input: string): string {
  let h1 = 2166136261;
  let h2 = 3735928559;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 16777619);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 2246822519);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Frontend-only deterministic salted mock hash.
 * In production, replace with backend bcrypt / Argon2id hashing + constant-time verification.
 */
export function hashMockPassword(plainPassword: string, existingSalt?: string): string {
  const salt =
    existingSalt || `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const digest = fnvMix(`${salt}|${plainPassword}|${PASSWORD_PEPPER}`);
  return `mock_hash_v1:${salt}:${digest}`;
}

export function verifyMockPassword(plainPassword: string, storedHash?: string): boolean {
  if (!storedHash) {
    // Seeded mock accounts without custom hash accept DemoPass2026! (6+ chars) during frontend demo
    return plainPassword.trim().length >= 6;
  }
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'mock_hash_v1') return false;
  const [, salt] = parts;
  return hashMockPassword(plainPassword, salt) === storedHash;
}

export function generateMockResetToken(): string {
  const raw = Math.random().toString(36).slice(2, 8).toUpperCase();
  const raw2 = Date.now().toString(36).slice(-4).toUpperCase();
  return `ZNV-${raw}-${raw2}`;
}

export function hashResetToken(rawToken: string): string {
  return `tok_hash:${fnvMix(`${rawToken.trim().toUpperCase()}|${PASSWORD_PEPPER}`)}`;
}

export function computeExpiryTimestamp(hoursFromNow: number): string {
  const d = new Date(Date.now() + hoursFromNow * 60 * 60 * 1000);
  return d.toISOString().slice(0, 16).replace('T', ' ');
}

export function isTimestampExpired(isoMinuteStr?: string): boolean {
  if (!isoMinuteStr) return false;
  const parsed = Date.parse(isoMinuteStr.replace(' ', 'T') + ':00Z');
  if (Number.isNaN(parsed)) return false;
  return Date.now() > parsed;
}

export function resolveAccountStatus(member: TeamMemberProfile): UserAccountStatus {
  if (member.accountStatus) return member.accountStatus;
  if (member.invitationStatus === 'Revoked' || member.invitationStatus === 'Expired') {
    return 'Deactivated';
  }
  if (member.invitationStatus === 'Pending') return 'Pending Activation';
  return 'Active';
}

/**
 * Deterministic prototype session signature so editing `localStorage` or URL params
 * cannot arbitrarily switch a user's portalType or role.
 */
export function computeSessionIntegrityToken(
  memberId: string,
  portalType: PortalLoginKind,
  canonicalRole: string
): string {
  const digest = fnvMix(`${memberId}|${portalType}|${canonicalRole}|${SESSION_SALT}`);
  return `znv_${digest}`;
}

export function verifySessionIntegrity(
  session: ActiveSessionState | undefined,
  team: TeamMemberProfile[],
  platformAdmins: PlatformAdminAccount[]
): {
  valid: boolean;
  portalType: PortalLoginKind;
  resolvedMember?: TeamMemberProfile;
  resolvedPlatformAdmin?: PlatformAdminAccount;
} {
  if (!session || !session.isAuthenticated || !session.portalType) {
    return { valid: false, portalType: 'agency' };
  }

  if (session.portalType === 'super-admin') {
    const admin = platformAdmins.find((a) => a.id === session.memberId);
    if (!admin || admin.status === 'Suspended' || admin.status === 'Deactivated') {
      return { valid: false, portalType: 'super-admin' };
    }
    const expected = computeSessionIntegrityToken(admin.id, 'super-admin', admin.role);
    if (session.integrityToken && session.integrityToken !== expected) {
      return { valid: false, portalType: 'super-admin' };
    }
    const ownerMember =
      team.find((m) => m.email.toLowerCase() === PERMANENT_OWNER_EMAIL) || team[0];
    return {
      valid: true,
      portalType: 'super-admin',
      resolvedMember: ownerMember,
      resolvedPlatformAdmin: admin,
    };
  }

  const member = team.find((m) => m.id === session.memberId);
  if (!member) return { valid: false, portalType: session.portalType };
  const status = resolveAccountStatus(member);
  if (status === 'Suspended' || status === 'Deactivated') {
    return { valid: false, portalType: session.portalType };
  }

  const allowedPortal = getAllowedPortalForRole(member.role);
  const canEnterAgencyAsOwner =
    isPermanentSuperAdminOwner(member) && session.portalType === 'agency';
  if (allowedPortal !== session.portalType && !canEnterAgencyAsOwner) {
    return { valid: false, portalType: allowedPortal };
  }

  const expected = computeSessionIntegrityToken(member.id, session.portalType, member.role);
  if (session.integrityToken && session.integrityToken !== expected) {
    return { valid: false, portalType: allowedPortal };
  }

  return {
    valid: true,
    portalType: session.portalType,
    resolvedMember: member,
  };
}

export function validateMockPassword(password: string): boolean {
  return password.trim().length >= 6;
}
