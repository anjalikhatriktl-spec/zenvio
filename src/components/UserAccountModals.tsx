import { useState } from 'react';
import {
  X,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  Mail,
} from 'lucide-react';
import {
  ALL_PERMISSION_LABELS,
  ROLE_PERMISSION_PRESETS,
} from '../services/rbac';
import {
  evaluatePasswordStrength,
  PasswordStrengthMeter,
} from './PasswordStrengthMeter';
import type {
  AgencyPermissions,
  AgencyRole,
  ClientAccount,
  PortalLoginKind,
  UserAccountStatus,
} from '../types/agency';

export type CreatableRoleOption =
  | AgencyRole
  | 'Platform Support Admin'
  | 'Agency Owner'
  | 'Agency Admin';

function generateStrongTempPassword(): string {
  const num = Math.floor(100 + Math.random() * 899);
  const tag = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `Znv!${tag}${num}`;
}

export function CreateUserAccountModal({
  open,
  title,
  subtitle,
  availableRoles,
  clients,
  defaultRole,
  allowAgencyNameField = false,
  onClose,
  onCreate,
}: {
  open: boolean;
  title: string;
  subtitle: string;
  availableRoles: CreatableRoleOption[];
  clients: ClientAccount[];
  defaultRole: CreatableRoleOption;
  allowAgencyNameField?: boolean;
  onClose: () => void;
  onCreate: (payload: {
    fullName: string;
    email: string;
    role: CreatableRoleOption;
    agencyName?: string;
    assignedClientIds: string[];
    permissions: AgencyPermissions;
    temporaryPassword: string;
    tempExpiryHours: number;
    accountStatus: UserAccountStatus;
  }) => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string };
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<CreatableRoleOption>(defaultRole);
  const [agencyName, setAgencyName] = useState('');
  const [assignedClientIds, setAssignedClientIds] = useState<string[]>(
    clients[0]?.id ? [clients[0].id] : []
  );
  const [permissions, setPermissions] = useState<AgencyPermissions>({
    ...(ROLE_PERMISSION_PRESETS[defaultRole] || ROLE_PERMISSION_PRESETS['Content Creator']),
  });
  const [tempPassword, setTempPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [tempExpiryHours, setTempExpiryHours] = useState(48);
  const [accountStatus, setAccountStatus] = useState<UserAccountStatus>('Pending Activation');
  const [error, setError] = useState('');

  if (!open) return null;

  const isPlatformRole = role === 'Platform Support Admin' || role === 'Platform Super Admin';
  const strength = evaluatePasswordStrength(tempPassword);

  function handleRoleChange(nextRole: CreatableRoleOption) {
    setRole(nextRole);
    const preset = ROLE_PERMISSION_PRESETS[nextRole];
    if (preset) {
      setPermissions({ ...preset });
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!fullName.trim() || !email.trim().includes('@')) {
      setError('Enter a valid full name and email address.');
      return;
    }
    if (!strength.isAcceptable) {
      setError('Temporary password must be at least 8 characters with letters and numbers.');
      return;
    }
    if (tempPassword !== confirmPassword) {
      setError('Temporary password and Confirm Password do not match.');
      return;
    }
    const res = await onCreate({
      fullName: fullName.trim(),
      email: email.trim().toLowerCase(),
      role,
      agencyName: agencyName.trim() || undefined,
      assignedClientIds: isPlatformRole ? [] : assignedClientIds,
      permissions,
      temporaryPassword: tempPassword,
      tempExpiryHours,
      accountStatus,
    });
    if (!res.ok) {
      setError(res.error || 'Could not create user account.');
      return;
    }
    setFullName('');
    setEmail('');
    setAgencyName('');
    setTempPassword('');
    setConfirmPassword('');
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[2px]">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="lux-card max-h-[92vh] w-full max-w-2xl space-y-4 overflow-y-auto p-6 shadow-xl"
      >
        <div className="flex items-start justify-between border-b border-[#E2E8F0] pb-3">
          <div>
            <h3 className="flex items-center gap-2 font-display text-base font-semibold text-[#0F172A]">
              <UserPlus className="h-4 w-4 text-[#3730A3]" />
              {title}
            </h3>
            <p className="mt-0.5 text-xs text-[#64748B]">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#64748B] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-[6px] border border-[#EFD2D0] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#B91C1C]"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#0F172A]">Full Name *</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Aarohi Sharma"
              className="lux-input text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#0F172A]">Email Address *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="lux-input text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#0F172A]">User Role *</label>
            <select
              value={role}
              onChange={(e) => handleRoleChange(e.target.value as CreatableRoleOption)}
              className="lux-input text-xs"
            >
              {availableRoles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#0F172A]">
              Account Status *
            </label>
            <select
              value={accountStatus}
              onChange={(e) => setAccountStatus(e.target.value as UserAccountStatus)}
              className="lux-input text-xs"
            >
              <option value="Pending Activation">Pending Activation (First Login Required)</option>
              <option value="Active">Active</option>
              <option value="Suspended">Suspended</option>
            </select>
          </div>
        </div>

        {allowAgencyNameField && (role === 'Agency Owner' || role === 'Agency Admin') && (
          <div>
            <label className="mb-1 block text-xs font-medium text-[#0F172A]">
              Agency Workspace Name (Optional — creates platform agency record)
            </label>
            <input
              type="text"
              value={agencyName}
              onChange={(e) => setAgencyName(e.target.value)}
              placeholder="e.g., Solstice Creative Agency"
              className="lux-input text-xs"
            />
          </div>
        )}

        {/* Temporary Password & Expiry */}
        <div className="space-y-3 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#3730A3]" />
              Temporary Onboarding Password (Hashed &amp; Never Logged)
            </div>
            <button
              type="button"
              onClick={() => {
                const gen = generateStrongTempPassword();
                setTempPassword(gen);
                setConfirmPassword(gen);
                setShowPw(true);
              }}
              className="inline-flex items-center gap-1 rounded-[5px] border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-[#3730A3] hover:bg-[#F8FAFC]"
            >
              <RefreshCw className="h-3 w-3" /> Generate Temporary Password
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#64748B]">
                Temporary Password *
              </label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  value={tempPassword}
                  onChange={(e) => setTempPassword(e.target.value)}
                  placeholder="Min 8 chars, A-Z & 0-9"
                  className="lux-input pr-8 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute top-2 right-2 text-[#64748B]"
                >
                  {showPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#64748B]">
                Confirm Password *
              </label>
              <input
                type={showPw ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter temporary password"
                className="lux-input text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#64748B]">
                Expires In
              </label>
              <select
                value={tempExpiryHours}
                onChange={(e) => setTempExpiryHours(Number(e.target.value))}
                className="lux-input text-xs"
              >
                <option value={24}>24 hours</option>
                <option value={48}>48 hours (Recommended)</option>
                <option value={72}>72 hours</option>
                <option value={168}>7 days</option>
              </select>
            </div>
          </div>

          <PasswordStrengthMeter password={tempPassword} />
          <p className="text-[11px] text-[#64748B]">
            User will be forced to replace this temporary password immediately upon first successful login.
          </p>
        </div>

        {/* Assigned Clients */}
        {!isPlatformRole && clients.length > 0 && (
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#0F172A]">
              Assigned Clients ({assignedClientIds.length} selected)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {clients.map((c) => {
                const selected = assignedClientIds.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      setAssignedClientIds((prev) =>
                        selected ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                      )
                    }
                    className={`rounded-[6px] border px-2.5 py-1 text-xs transition ${
                      selected
                        ? 'border-[#3730A3] bg-[#F8FAFC] font-medium text-[#0F172A]'
                        : 'border-[#E2E8F0] bg-white text-[#64748B]'
                    }`}
                  >
                    {c.businessName}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Assigned Permissions */}
        {!isPlatformRole && (
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#0F172A]">
              Assigned Permissions (Prefilled from {role})
            </label>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {ALL_PERMISSION_LABELS.map((p) => (
                <label
                  key={p.key}
                  className="flex cursor-pointer items-center gap-2 rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-[11.5px]"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(permissions[p.key])}
                    onChange={(e) =>
                      setPermissions((prev) => ({ ...prev, [p.key]: e.target.checked }))
                    }
                    className="accent-[#3730A3]"
                  />
                  <span className="truncate">{p.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
          <button type="button" onClick={onClose} className="lux-btn-secondary text-xs">
            Cancel
          </button>
          <button type="submit" className="lux-btn-primary text-xs">
            Create User Account
          </button>
        </div>
      </form>
    </div>
  );
}

export function AdminPasswordResetModal({
  open,
  targetName,
  targetEmail,
  portalScope,
  onClose,
  onIssueTemporaryPassword,
  onSendResetToken,
}: {
  open: boolean;
  targetName: string;
  targetEmail: string;
  portalScope: PortalLoginKind;
  onClose: () => void;
  onIssueTemporaryPassword: (
    tempPw: string,
    expiryHours: number
  ) => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string };
  onSendResetToken: (
    portalScope: PortalLoginKind,
    email: string
  ) =>
    | Promise<{ ok: boolean; error?: string; previewToken?: string; expiresAt?: string }>
    | { ok: boolean; error?: string; previewToken?: string; expiresAt?: string };
}) {
  const [mode, setMode] = useState<'temp' | 'token'>('temp');
  const [tempPw, setTempPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [expiryHours, setExpiryHours] = useState(24);
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [tokenInfo, setTokenInfo] = useState<{ token: string; expiresAt: string } | null>(null);

  if (!open) return null;

  async function handleTempSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (tempPw !== confirmPw) {
      setError('Temporary password and confirmation do not match.');
      return;
    }
    const res = await onIssueTemporaryPassword(tempPw, expiryHours);
    if (!res.ok) {
      setError(res.error || 'Could not issue temporary password.');
      return;
    }
    setTempPw('');
    setConfirmPw('');
    onClose();
  }

  async function handleGenerateToken() {
    setError('');
    const res = await onSendResetToken(portalScope, targetEmail);
    if (!res.ok) {
      setError(res.error || 'Could not generate reset token.');
      return;
    }
    setTokenInfo(
      res.previewToken ? { token: res.previewToken, expiresAt: res.expiresAt || '' } : null
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[2px]">
      <div className="lux-card w-full max-w-md space-y-4 p-5 shadow-xl">
        <div className="flex items-start justify-between border-b border-[#E2E8F0] pb-3">
          <div>
            <h3 className="flex items-center gap-1.5 font-display text-sm font-semibold text-[#0F172A]">
              <KeyRound className="h-4 w-4 text-[#3730A3]" />
              Reset Password — {targetName}
            </h3>
            <p className="mt-0.5 text-[11px] text-[#64748B]">
              {targetEmail} • Existing passwords are never visible to administrators.
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-[#64748B] hover:text-[#0F172A]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMode('temp')}
            className={`flex-1 rounded-[5px] py-1.5 font-medium ${
              mode === 'temp' ? 'bg-white text-[#0F172A] shadow-2xs' : 'text-[#64748B]'
            }`}
          >
            Issue Temporary Password
          </button>
          <button
            type="button"
            onClick={() => setMode('token')}
            className={`flex-1 rounded-[5px] py-1.5 font-medium ${
              mode === 'token' ? 'bg-white text-[#0F172A] shadow-2xs' : 'text-[#64748B]'
            }`}
          >
            Send Reset Token
          </button>
        </div>

        {error && (
          <div className="rounded-[6px] border border-[#EFD2D0] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]">
            {error}
          </div>
        )}

        {mode === 'temp' ? (
          <form onSubmit={handleTempSubmit} className="space-y-3">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  const gen = generateStrongTempPassword();
                  setTempPw(gen);
                  setConfirmPw(gen);
                  setShowPw(true);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#3730A3] hover:underline"
              >
                <RefreshCw className="h-3 w-3" /> Generate Secure Temp Password
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">New Temporary Password *</label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  value={tempPw}
                  onChange={(e) => setTempPw(e.target.value)}
                  className="lux-input pr-8 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute top-2 right-2 text-[#64748B]"
                >
                  {showPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
              <div className="mt-2">
                <PasswordStrengthMeter password={tempPw} />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Confirm Password *</label>
              <input
                type={showPw ? 'text' : 'password'}
                required
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                className="lux-input text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Expiration Window</label>
              <select
                value={expiryHours}
                onChange={(e) => setExpiryHours(Number(e.target.value))}
                className="lux-input text-xs"
              >
                <option value={24}>24 hours</option>
                <option value={48}>48 hours</option>
                <option value={72}>72 hours</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={onClose} className="lux-btn-secondary text-xs">
                Cancel
              </button>
              <button type="submit" className="lux-btn-primary text-xs">
                Set Temporary Password
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-3 text-xs">
            <p className="text-[#64748B]">
              Generate an expiring single-use reset verification token for <strong>{targetEmail}</strong>.
            </p>
            {tokenInfo && (
              <div className="rounded-[6px] border border-[#CBE3D5] bg-[#F0FDF4] p-3 text-[#15803D]">
                <div className="font-semibold">Reset Token Dispatched (Mock Prototype)</div>
                <div className="mt-1 font-mono text-xs text-[#0F172A]">{tokenInfo.token}</div>
                <div className="mt-0.5 text-[11px]">Expires at {tokenInfo.expiresAt}</div>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={onClose} className="lux-btn-secondary text-xs">
                Close
              </button>
              <button
                type="button"
                onClick={handleGenerateToken}
                className="lux-btn-primary inline-flex items-center gap-1.5 text-xs"
              >
                <Mail className="h-3.5 w-3.5" /> Issue Reset Token
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
