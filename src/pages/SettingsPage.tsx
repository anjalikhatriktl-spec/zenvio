import { useEffect, useRef, useState } from 'react';
import {
  Save,
  Server,
  User,
  Building2,
  Palette,
  Bell,
  Shield,
  CreditCard,
  Sun,
  Moon,
  Sparkles,
  Upload,
  Trash2,
  LogOut,
  Mail,
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Monitor,
  Zap,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { AutomationsPage } from './AutomationsPage';
import { UserAvatar } from '../components/UserAvatar';
import {
  PasswordStrengthMeter,
  evaluatePasswordStrength,
} from '../components/PasswordStrengthMeter';
import type { AuthState, NavSection } from '../types';

type SettingsTab =
  | 'profile'
  | 'workspace'
  | 'brand'
  | 'notifications'
  | 'integrations'
  | 'automations'
  | 'security'
  | 'theme'
  | 'billing';

export function SettingsPage({
  auth,
  initialTab,
  themeMode,
  onSetTheme,
  onNavigate,
  onUpdated,
  onLogout,
  notify,
}: {
  auth: AuthState;
  initialTab?: SettingsTab;
  themeMode: 'light' | 'dark';
  onSetTheme: (mode: 'light' | 'dark') => void;
  onNavigate: (section: NavSection) => void;
  onUpdated: () => void;
  onLogout: () => void;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [tab, setTab] = useState<SettingsTab>(initialTab || 'profile');
  const [fullName, setFullName] = useState(auth.user.full_name);
  const [jobTitle, setJobTitle] = useState(auth.user.job_title || 'Marketing Lead');
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Email Verification & Email Change state
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyPreviewCode, setVerifyPreviewCode] = useState('');
  const [emailChangeOpen, setEmailChangeOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [emailChangeStep, setEmailChangeStep] = useState<'form' | 'confirm'>('form');
  const [emailChangeCode, setEmailChangeCode] = useState('');
  const [emailChangePreviewCode, setEmailChangePreviewCode] = useState('');

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  // Active sessions state
  const [sessions, setSessions] = useState<
    Array<{
      id: string;
      token_jti: string;
      remember_me: number;
      user_agent: string;
      expires_at: number;
      created_at: string;
      isCurrent: boolean;
    }>
  >([]);
  const [wsName, setWsName] = useState(auth.workspace.name);
  const [industry, setIndustry] = useState(auth.workspace.industry);
  const [monthlyGoal, setMonthlyGoal] = useState(auth.workspace.monthly_goal);
  const [timezone, setTimezone] = useState(auth.workspace.timezone);
  const [defaultTone, setDefaultTone] = useState(auth.workspace.default_tone || 'Professional');
  const [planTier, setPlanTier] = useState(auth.workspace.plan_tier || 'Growth Agency');
  const [twoFactor, setTwoFactor] = useState(Boolean(auth.user.two_factor_enabled));

  // Brand & Notifications
  const [whiteLabelName, setWhiteLabelName] = useState('ZENVIO');
  const [reportFooter, setReportFooter] = useState('Prepared exclusively for client review.');
  const [notifPrefs, setNotifPrefs] = useState<Record<string, boolean>>({
    upcoming_posts: true,
    publish_success: true,
    publish_failed: true,
    pending_approvals: true,
    new_comments: true,
    new_messages: true,
    assigned_tasks: true,
    expired_connections: true,
    campaign_deadlines: true,
  });

  const [systemStatus, setSystemStatus] = useState<{
    geminiConfigured: boolean;
    geminiModel: string;
    databaseEngine: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setFullName(auth.user.full_name);
    setJobTitle(auth.user.job_title || 'Marketing Lead');
    setTwoFactor(Boolean(auth.user.two_factor_enabled));
  }, [auth.user.full_name, auth.user.job_title, auth.user.two_factor_enabled]);

  useEffect(() => {
    apiRequest<{ geminiConfigured: boolean; geminiModel: string; databaseEngine: string }>('/api/system/status')
      .then(setSystemStatus)
      .catch(() => {});
    apiRequest<{
      notificationPreferences: Record<string, number> | null;
      brandSettings: { white_label_name: string; report_footer: string } | null;
    }>('/api/settings/preferences')
      .then((res) => {
        if (res.notificationPreferences) {
          const next: Record<string, boolean> = {};
          Object.entries(res.notificationPreferences).forEach(([k, v]) => {
            if (k !== 'workspace_id') next[k] = Boolean(v);
          });
          setNotifPrefs(next);
        }
        if (res.brandSettings) {
          setWhiteLabelName(res.brandSettings.white_label_name || 'ZENVIO');
          setReportFooter(res.brandSettings.report_footer || '');
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (tab === 'security') {
      apiRequest<{ sessions: typeof sessions }>('/api/profile/sessions')
        .then((res) => setSessions(res.sessions))
        .catch(() => {});
    }
  }, [tab]);

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const form = new FormData();
      form.append('avatar', file);
      await apiRequest('/api/profile/avatar', { method: 'POST', body: form });
      notify('success', 'Profile picture updated.');
      onUpdated();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to upload profile picture.');
    } finally {
      setUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  }

  async function handleAvatarRemove() {
    setUploadingAvatar(true);
    try {
      await apiRequest('/api/profile/avatar', { method: 'DELETE' });
      notify('success', 'Profile picture removed.');
      onUpdated();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to remove profile picture.');
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleResendEmailVerification() {
    setSaving(true);
    try {
      const res = await apiRequest<{ previewCode?: string }>('/api/auth/resend-verification', {
        method: 'POST',
      });
      setVerifyPreviewCode(res.previewCode || '');
      setVerifyOpen(true);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not send verification code.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmEmailVerification(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ code: verifyCode.trim() }),
      });
      notify('success', 'Email verified successfully.');
      setVerifyOpen(false);
      setVerifyCode('');
      setVerifyPreviewCode('');
      onUpdated();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRequestEmailChange(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ previewCode?: string; pendingEmail: string }>(
        '/api/profile/email-change/request',
        {
          method: 'POST',
          body: JSON.stringify({
            newEmail: newEmail.trim(),
            currentPassword: emailPassword,
          }),
        }
      );
      setEmailChangePreviewCode(res.previewCode || '');
      setEmailChangeStep('confirm');
      notify('info', `Verification code generated for ${res.pendingEmail}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not initiate email change.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmEmailChange(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/profile/email-change/confirm', {
        method: 'POST',
        body: JSON.stringify({ code: emailChangeCode.trim() }),
      });
      notify('success', 'Email address updated and verified.');
      setEmailChangeOpen(false);
      setEmailChangeStep('form');
      setNewEmail('');
      setEmailPassword('');
      setEmailChangeCode('');
      setEmailChangePreviewCode('');
      onUpdated();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to confirm email change.');
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    const strength = evaluatePasswordStrength(newPassword);
    if (!strength.isAcceptable) {
      notify('error', 'New password must be at least 8 characters and include letters and numbers.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      notify('error', 'New passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/profile/password', {
        method: 'PATCH',
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword: confirmNewPassword,
        }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      notify('success', 'Password changed successfully.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not change password.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRevokeSession(jti: string) {
    try {
      await apiRequest(`/api/profile/sessions/${encodeURIComponent(jti)}`, {
        method: 'DELETE',
      });
      setSessions((prev) => prev.filter((s) => s.token_jti !== jti));
      notify('success', 'Session signed out.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to revoke session.');
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullName, jobTitle, twoFactorEnabled: twoFactor }),
      });
      notify('success', 'Profile & security settings saved.');
      onUpdated();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  }

  async function saveWorkspace(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/workspace', {
        method: 'PATCH',
        body: JSON.stringify({
          name: wsName,
          industry,
          monthlyGoal: Number(monthlyGoal),
          timezone,
          defaultTone,
          planTier,
        }),
      });
      notify('success', 'Workspace preferences updated.');
      onUpdated();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update workspace.');
    } finally {
      setSaving(false);
    }
  }

  async function saveBrand(e: React.FormEvent) {
    e.preventDefault();
    await apiRequest('/api/settings/brand', {
      method: 'PATCH',
      body: JSON.stringify({ whiteLabelName, reportFooter }),
    });
    notify('success', 'White-label & brand settings saved.');
  }

  async function saveNotifPrefs() {
    await apiRequest('/api/settings/notifications', {
      method: 'PATCH',
      body: JSON.stringify(notifPrefs),
    });
    notify('success', 'Notification preferences saved.');
  }

  const TABS: Array<{ id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'workspace', label: 'Workspace', icon: Building2 },
    { id: 'brand', label: 'Brand & White-Label', icon: Sparkles },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'integrations', label: 'API Integrations', icon: Server },
    { id: 'automations', label: 'Automation Center', icon: Zap },
    { id: 'security', label: 'Security', icon: Shield },
    { id: 'theme', label: 'Theme', icon: Palette },
    { id: 'billing', label: 'Billing & Plan', icon: CreditCard },
  ];

  return (
    <div className="space-y-6">
      {/* Settings Navigation Tabs + Shortcuts to Social Accounts / Team Permissions */}
      <div className="lux-card flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-xs font-semibold transition ${
                  tab === t.id ? 'bg-[#A98555] text-white' : 'bg-[#F6F4EF] text-[#77736C] hover:text-[#252525]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {t.label}
              </button>
            );
          })}
        </div>
        <div className="flex gap-2">
          <button onClick={() => onNavigate('social-accounts')} className="lux-btn-secondary px-3 py-1.5 text-xs">
            Social Accounts
          </button>
          <button onClick={() => onNavigate('team')} className="lux-btn-secondary px-3 py-1.5 text-xs">
            Team Permissions
          </button>
        </div>
      </div>

      {tab === 'profile' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Profile Details & Avatar Card */}
          <form onSubmit={saveProfile} className="lux-card space-y-5 p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E9E3D9] pb-5">
              <div className="flex items-center gap-4">
                <UserAvatar
                  fullName={fullName || auth.user.full_name}
                  avatarUrl={auth.user.avatar_url}
                  size="lg"
                />
                <div>
                  <h3 className="font-display text-sm font-bold text-[#252525]">
                    {auth.user.full_name}
                  </h3>
                  <p className="text-xs text-[#77736C]">{auth.user.email}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={() => avatarInputRef.current?.click()}
                      className="lux-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px]"
                    >
                      <Upload className="h-3 w-3" />
                      {uploadingAvatar ? 'Uploading...' : 'Upload Photo'}
                    </button>
                    {auth.user.avatar_url && (
                      <button
                        type="button"
                        disabled={uploadingAvatar}
                        onClick={handleAvatarRemove}
                        className="inline-flex items-center gap-1 rounded-[8px] border border-[#E9E3D9] px-2.5 py-1 text-[11px] font-medium text-[#A34B45] hover:bg-[#A34B45]/10"
                      >
                        <Trash2 className="h-3 w-3" /> Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <span className="rounded-full border border-[#E9E3D9] bg-[#F6F4EF] px-3 py-1 text-[11px] font-semibold text-[#A98555]">
                {auth.role}
              </span>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#252525]">Full Name</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="lux-input w-full px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#252525]">Job Title</label>
              <input
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                className="lux-input w-full px-3.5 py-2 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="lux-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
              >
                <Save className="h-3.5 w-3.5" /> Save Profile Changes
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#A34B45]/40 px-3.5 py-2 text-xs font-semibold text-[#A34B45] transition hover:bg-[#A34B45]/10"
              >
                <LogOut className="h-3.5 w-3.5" /> Log Out
              </button>
            </div>
          </form>

          {/* Email Address & Verification Card */}
          <div className="lux-card space-y-4 p-6 lg:col-span-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-[#A98555]" />
                <h3 className="font-display text-sm font-bold text-[#252525]">
                  Email &amp; Verification
                </h3>
              </div>
              {auth.user.email_verified ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#3D6B4F]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#3D6B4F]">
                  <CheckCircle2 className="h-3 w-3" /> Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#9E6E2E]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#9A7132]">
                  <AlertCircle className="h-3 w-3" /> Unverified
                </span>
              )}
            </div>

            <div className="rounded-[10px] border border-[#E9E3D9] bg-[#F6F4EF] p-3.5">
              <div className="text-[11px] text-[#77736C]">Account Email Address</div>
              <div className="mt-0.5 font-medium text-[#252525]">{auth.user.email}</div>
            </div>

            {!auth.user.email_verified && !verifyOpen && (
              <button
                type="button"
                disabled={saving}
                onClick={handleResendEmailVerification}
                className="lux-btn-secondary w-full py-2 text-xs"
              >
                Verify Email Address
              </button>
            )}

            {verifyOpen && (
              <form
                onSubmit={handleConfirmEmailVerification}
                className="space-y-3 rounded-[10px] border border-[#E9E3D9] bg-[#F6F4EF] p-3.5"
              >
                {verifyPreviewCode && (
                  <div className="flex items-center justify-between rounded-[8px] border border-[#A98555]/30 bg-white px-3 py-2 text-xs">
                    <span className="text-[#77736C]">
                      Local verification code:{' '}
                      <strong className="font-mono text-[#A98555]">{verifyPreviewCode}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setVerifyCode(verifyPreviewCode)}
                      className="font-semibold text-[#A98555]"
                    >
                      Fill
                    </button>
                  </div>
                )}
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-digit code"
                  className="lux-input w-full px-3 py-2 text-center font-mono text-sm tracking-widest"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setVerifyOpen(false)}
                    className="lux-btn-secondary px-3 py-1.5 text-xs"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={saving} className="lux-btn-primary flex-1 py-1.5 text-xs">
                    Confirm Code
                  </button>
                </div>
              </form>
            )}

            {!emailChangeOpen ? (
              <button
                type="button"
                onClick={() => {
                  setEmailChangeOpen(true);
                  setEmailChangeStep('form');
                }}
                className="lux-btn-secondary w-full py-2 text-xs"
              >
                Change Email Address
              </button>
            ) : emailChangeStep === 'form' ? (
              <form
                onSubmit={handleRequestEmailChange}
                className="space-y-3 rounded-[10px] border border-[#E9E3D9] bg-[#F6F4EF] p-4"
              >
                <div className="text-xs font-semibold text-[#252525]">Update Email Address</div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#252525]">
                    New Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="new-email@company.com"
                    className="lux-input w-full px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#252525]">
                    Current Password
                  </label>
                  <input
                    type="password"
                    required
                    value={emailPassword}
                    onChange={(e) => setEmailPassword(e.target.value)}
                    placeholder="Confirm your password"
                    className="lux-input w-full px-3 py-2 text-xs"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEmailChangeOpen(false)}
                    className="lux-btn-secondary px-3 py-1.5 text-xs"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={saving} className="lux-btn-primary flex-1 py-1.5 text-xs">
                    Send Verification Code
                  </button>
                </div>
              </form>
            ) : (
              <form
                onSubmit={handleConfirmEmailChange}
                className="space-y-3 rounded-[10px] border border-[#E9E3D9] bg-[#F6F4EF] p-4"
              >
                <div className="text-xs font-semibold text-[#252525]">
                  Verify New Email ({newEmail})
                </div>
                {emailChangePreviewCode && (
                  <div className="flex items-center justify-between rounded-[8px] border border-[#A98555]/30 bg-white px-3 py-2 text-xs">
                    <span className="text-[#77736C]">
                      Code:{' '}
                      <strong className="font-mono text-[#A98555]">{emailChangePreviewCode}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setEmailChangeCode(emailChangePreviewCode)}
                      className="font-semibold text-[#A98555]"
                    >
                      Fill
                    </button>
                  </div>
                )}
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={emailChangeCode}
                  onChange={(e) => setEmailChangeCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="6-digit verification code"
                  className="lux-input w-full px-3 py-2 text-center font-mono text-sm tracking-widest"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEmailChangeStep('form')}
                    className="lux-btn-secondary px-3 py-1.5 text-xs"
                  >
                    Back
                  </button>
                  <button type="submit" disabled={saving} className="lux-btn-primary flex-1 py-1.5 text-xs">
                    Confirm Email Update
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {tab === 'workspace' && (
        <form onSubmit={saveWorkspace} className="lux-card max-w-2xl space-y-4 p-6">
          <h3 className="font-display text-sm font-bold text-[#252525]">Workspace Configuration</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#252525]">Workspace Name</label>
              <input required disabled={!auth.permissions.manageWorkspace} value={wsName} onChange={(e) => setWsName(e.target.value)} className="lux-input w-full px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#252525]">Industry</label>
              <input disabled={!auth.permissions.manageWorkspace} value={industry} onChange={(e) => setIndustry(e.target.value)} className="lux-input w-full px-3.5 py-2 text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#252525]">Monthly Post Goal</label>
              <input type="number" min={1} disabled={!auth.permissions.manageWorkspace} value={monthlyGoal} onChange={(e) => setMonthlyGoal(Number(e.target.value))} className="lux-input w-full px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#252525]">Timezone</label>
              <input disabled={!auth.permissions.manageWorkspace} value={timezone} onChange={(e) => setTimezone(e.target.value)} className="lux-input w-full px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#252525]">Default AI Tone</label>
              <select disabled={!auth.permissions.manageWorkspace} value={defaultTone} onChange={(e) => setDefaultTone(e.target.value)} className="lux-input w-full px-3 py-2 text-sm">
                {['Professional', 'Friendly', 'Funny', 'Educational', 'Promotional', 'Conversational'].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>
          {auth.permissions.manageWorkspace && (
            <button type="submit" disabled={saving} className="lux-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs">
              <Save className="h-3.5 w-3.5" /> Update Workspace
            </button>
          )}
        </form>
      )}

      {tab === 'brand' && (
        <form onSubmit={saveBrand} className="lux-card max-w-xl space-y-4 p-6">
          <h3 className="font-display text-sm font-bold text-[#252525]">Brand &amp; White-Label Reporting</h3>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#252525]">White-Label Agency Name</label>
            <input value={whiteLabelName} onChange={(e) => setWhiteLabelName(e.target.value)} className="lux-input w-full px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#252525]">Report Footer Note</label>
            <input value={reportFooter} onChange={(e) => setReportFooter(e.target.value)} className="lux-input w-full px-3.5 py-2 text-sm" />
          </div>
          <button type="submit" className="lux-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs">
            <Save className="h-3.5 w-3.5" /> Save Brand Settings
          </button>
        </form>
      )}

      {tab === 'notifications' && (
        <div className="lux-card max-w-xl space-y-4 p-6">
          <h3 className="font-display text-sm font-bold text-[#252525]">Notification &amp; Reminder Preferences</h3>
          <div className="space-y-2.5 text-xs">
            {[
              ['upcoming_posts', 'Upcoming scheduled post reminders'],
              ['publish_success', 'Successful publishing alerts'],
              ['publish_failed', 'Failed publishing alerts'],
              ['pending_approvals', 'Pending post approval notifications'],
              ['new_comments', 'New social comments in Inbox'],
              ['new_messages', 'New direct messages in Inbox'],
              ['assigned_tasks', 'Assigned team tasks'],
              ['expired_connections', 'Expired social OAuth connection alerts'],
              ['campaign_deadlines', 'Campaign deadline reminders'],
            ].map(([k, label]) => (
              <label key={k} className="flex items-center justify-between rounded-[9px] border border-[#E9E3D9] bg-[#F6F4EF] px-3.5 py-2.5">
                <span className="font-medium text-[#252525]">{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(notifPrefs[k])}
                  onChange={(e) => setNotifPrefs((prev) => ({ ...prev, [k]: e.target.checked }))}
                  className="h-4 w-4 accent-[#A98555]"
                />
              </label>
            ))}
          </div>
          <button type="button" onClick={saveNotifPrefs} className="lux-btn-primary px-4 py-2 text-xs">
            Save Notification Preferences
          </button>
        </div>
      )}

      {tab === 'integrations' && (
        <div className="lux-card space-y-4 p-6">
          <h3 className="font-display text-sm font-bold text-[#252525]">API Integrations &amp; Diagnostics</h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-[10px] border border-[#E9E3D9] bg-[#F6F4EF] p-4 text-xs">
              <div className="flex items-center justify-between font-semibold text-[#252525]">
                <span>Gemini AI Server Integration</span>
                <span className="rounded bg-[#EFECE5] px-2 py-0.5 text-[10px]">
                  {systemStatus?.geminiConfigured ? 'GEMINI_API_KEY Active' : 'Smart Studio Fallback'}
                </span>
              </div>
              <p className="mt-2 text-[#77736C]">
                Keys remain server-side only in <code className="font-mono">.env</code>. Model: <code className="font-mono">{systemStatus?.geminiModel || 'gemini-2.5-flash'}</code>.
              </p>
            </div>
            <div className="rounded-[10px] border border-[#E9E3D9] bg-[#F6F4EF] p-4 text-xs">
              <div className="flex items-center justify-between font-semibold text-[#252525]">
                <span>Database Engine</span>
                <span className="rounded bg-[#3D6B4F]/15 px-2 py-0.5 text-[10px] text-[#3D6B4F]">Connected</span>
              </div>
              <p className="mt-2 text-[#77736C]">{systemStatus?.databaseEngine || 'SQLite local persistence'}</p>
            </div>
          </div>
        </div>
      )}

      {tab === 'security' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form onSubmit={handleChangePassword} className="lux-card space-y-4 p-6 lg:col-span-6">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#A98555]" />
              <h3 className="font-display text-sm font-bold text-[#252525]">Change Password</h3>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#252525]">
                Current Password
              </label>
              <div className="relative">
                <input
                  type={showCurrentPw ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="lux-input w-full py-2 pr-10 pl-3.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPw((s) => !s)}
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-[#77736C]"
                >
                  {showCurrentPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#252525]">New Password</label>
              <div className="relative">
                <input
                  type={showNewPw ? 'text' : 'password'}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="lux-input w-full py-2 pr-10 pl-3.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPw((s) => !s)}
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-[#77736C]"
                >
                  {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <PasswordStrengthMeter password={newPassword} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#252525]">
                Confirm New Password
              </label>
              <div className="relative">
                <input
                  type={showConfirmPw ? 'text' : 'password'}
                  required
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="lux-input w-full py-2 pr-10 pl-3.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPw((s) => !s)}
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-[#77736C]"
                >
                  {showConfirmPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <button type="submit" disabled={saving} className="lux-btn-primary px-4 py-2 text-xs">
              Update Password
            </button>
          </form>

          <div className="space-y-6 lg:col-span-6">
            <form onSubmit={saveProfile} className="lux-card space-y-4 p-6">
              <h3 className="font-display text-sm font-bold text-[#252525]">Security Controls</h3>
              <label className="flex items-center justify-between rounded-[10px] border border-[#E9E3D9] bg-[#F6F4EF] p-4 text-xs">
                <div>
                  <div className="font-semibold text-[#252525]">
                    Two-Factor Authentication Preference
                  </div>
                  <div className="text-[#77736C]">
                    Require verification step for sensitive workspace actions
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={twoFactor}
                  onChange={(e) => setTwoFactor(e.target.checked)}
                  className="h-4 w-4 accent-[#A98555]"
                />
              </label>
              <p className="text-xs text-[#77736C]">
                Passwords are hashed using Node.js <code className="font-mono">scrypt</code> with
                per-user salts, and sessions use revocable HttpOnly cookies.
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button type="submit" disabled={saving} className="lux-btn-primary px-4 py-2 text-xs">
                  Save Security Settings
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#A34B45]/40 px-3.5 py-2 text-xs font-semibold text-[#A34B45] hover:bg-[#A34B45]/10"
                >
                  <LogOut className="h-3.5 w-3.5" /> Log Out
                </button>
              </div>
            </form>

            <div className="lux-card space-y-3 p-6">
              <div className="flex items-center gap-2">
                <Monitor className="h-4 w-4 text-[#A98555]" />
                <h3 className="font-display text-sm font-bold text-[#252525]">Active Sessions</h3>
              </div>
              <div className="space-y-2">
                {sessions.length === 0 ? (
                  <p className="text-xs text-[#77736C]">Current session active.</p>
                ) : (
                  sessions.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-3 rounded-[10px] border border-[#E9E3D9] bg-[#F6F4EF] px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 font-semibold text-[#252525]">
                          <span className="truncate">{s.user_agent || 'Browser Session'}</span>
                          {s.isCurrent && (
                            <span className="rounded bg-[#3D6B4F]/15 px-1.5 py-0.5 text-[10px] text-[#3D6B4F]">
                              Current
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#77736C]">
                          {s.remember_me ? 'Remember Me (30d)' : 'Browser Session'} • Started{' '}
                          {s.created_at}
                        </div>
                      </div>
                      {!s.isCurrent && (
                        <button
                          type="button"
                          onClick={() => handleRevokeSession(s.token_jti)}
                          className="shrink-0 rounded-[8px] border border-[#E9E3D9] px-2.5 py-1 text-[11px] font-medium text-[#A34B45] hover:bg-[#A34B45]/10"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'theme' && (
        <div className="lux-card max-w-xl space-y-4 p-6">
          <h3 className="font-display text-sm font-bold text-[#252525]">Appearance &amp; Theme</h3>
          <p className="text-xs text-[#77736C]">
            Elegant Minimal Luxury (Warm Ivory &amp; Muted Bronze) is the default experience. Switch between Light and Dark Luxury modes anytime.
          </p>
          <div className="grid grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => onSetTheme('light')}
              className={`flex items-center gap-3 rounded-[12px] border p-4 text-left transition ${
                themeMode === 'light' ? 'border-[#A98555] bg-[#F6F4EF]' : 'border-[#E9E3D9] bg-white'
              }`}
            >
              <Sun className="h-5 w-5 text-[#A98555]" />
              <div>
                <div className="text-xs font-bold text-[#252525]">Light Luxury (Default)</div>
                <div className="text-[11px] text-[#77736C]">Warm Ivory #F6F4EF</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onSetTheme('dark')}
              className={`flex items-center gap-3 rounded-[12px] border p-4 text-left transition ${
                themeMode === 'dark' ? 'border-[#A98555] bg-[#24221E]' : 'border-[#E9E3D9] bg-white'
              }`}
            >
              <Moon className="h-5 w-5 text-[#A98555]" />
              <div>
                <div className="text-xs font-bold text-[#252525]">Dark Luxury</div>
                <div className="text-[11px] text-[#77736C]">Obsidian Charcoal</div>
              </div>
            </button>
          </div>
        </div>
      )}

      {tab === 'automations' && <AutomationsPage auth={auth} notify={notify} />}

      {tab === 'billing' && (
        <div className="lux-card max-w-2xl space-y-4 p-6">
          <h3 className="font-display text-sm font-bold text-[#252525]">Billing &amp; Subscription</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              { tier: 'Starter Solo', price: '$19/mo', desc: '1 Workspace, 5 Social Channels' },
              { tier: 'Growth Agency', price: '$59/mo', desc: '5 Brand Workspaces, Team Approvals, AI Studio' },
              { tier: 'Enterprise', price: '$149/mo', desc: 'Unlimited Brands, White-Label Reports, Priority SLA' },
            ].map((p) => (
              <div
                key={p.tier}
                className={`rounded-[11px] border p-4 ${
                  planTier === p.tier ? 'border-[#A98555] bg-[#F6F4EF]' : 'border-[#E9E3D9] bg-white'
                }`}
              >
                <div className="text-xs font-bold text-[#252525]">{p.tier}</div>
                <div className="mt-1 font-display text-lg font-bold text-[#A98555]">{p.price}</div>
                <p className="mt-1 text-[11px] text-[#77736C]">{p.desc}</p>
                <button
                  type="button"
                  onClick={() => {
                    setPlanTier(p.tier);
                    apiRequest('/api/workspace', {
                      method: 'PATCH',
                      body: JSON.stringify({ planTier: p.tier }),
                    }).then(() => {
                      notify('success', `Plan updated to ${p.tier}`);
                      onUpdated();
                    });
                  }}
                  className={`mt-3 w-full py-1.5 text-xs ${
                    planTier === p.tier ? 'lux-btn-primary' : 'lux-btn-secondary'
                  }`}
                >
                  {planTier === p.tier ? 'Current Plan' : 'Select Plan'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
