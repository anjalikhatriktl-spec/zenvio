import { useState } from 'react';
import {
  Shield,
  Lock,
  Mail,
  Eye,
  EyeOff,
  KeyRound,
  ArrowLeft,
  CheckCircle2,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';

export interface AdminProfile {
  id: string;
  email: string;
  full_name: string;
  role_name: 'Super Admin' | 'Support Admin' | 'Technical Admin' | 'Billing Admin';
  permissions: Record<string, boolean>;
  mfa_enabled?: number;
  last_login_at?: string;
}

export function SuperAdminAuth({
  onAuthenticated,
}: {
  onAuthenticated: (admin: AdminProfile) => void;
}) {
  const [view, setView] = useState<'login' | 'mfa' | 'forgot' | 'reset_done'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);

  const [mfaCode, setMfaCode] = useState('');
  const [previewMfa, setPreviewMfa] = useState('');

  const [recoveryCode, setRecoveryCode] = useState('');
  const [previewRecovery, setPreviewRecovery] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [recoveryStep, setRecoveryStep] = useState<'email' | 'reset'>('email');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{
        mfaRequired: boolean;
        previewMfaCode?: string;
        admin?: AdminProfile;
      }>('/api/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      });
      if (res.mfaRequired) {
        setPreviewMfa(res.previewMfaCode || '');
        setView('mfa');
      } else if (res.admin) {
        onAuthenticated(res.admin);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyMfa(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ admin: AdminProfile }>('/api/admin/auth/verify-mfa', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), code: mfaCode.trim() }),
      });
      onAuthenticated(res.admin);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid MFA verification code.');
    } finally {
      setLoading(false);
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ previewCode?: string }>('/api/admin/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      });
      setPreviewRecovery(res.previewCode || '');
      setRecoveryStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Recovery request failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await apiRequest('/api/admin/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          code: recoveryCode.trim(),
          newPassword,
        }),
      });
      setView('reset_done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] p-4 text-[#0F172A]">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-[10px] border border-[#E2E8F0] bg-[#0F172A] text-[#3730A3] shadow-xs">
            <Shield className="h-5 w-5" />
          </div>
          <div className="mt-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#3730A3]">
            Internal Operations
          </div>
          <h1 className="font-display mt-1 text-2xl font-bold text-[#0F172A]">
            ZENVIO — Super Admin Portal
          </h1>
          <p className="mt-1 text-xs text-[#64748B]">
            Restricted internal console for authorized ZENVIO staff only.
          </p>
        </div>

        <div className="lux-card p-6 sm:p-7">
          {view === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#0F172A]">
                  Internal Admin Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@zenvio.internal"
                    className="lux-input w-full py-2.5 pr-3.5 pl-9 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#0F172A]">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                  <input
                    type={showPw ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter administrator password"
                    className="lux-input w-full py-2.5 pr-10 pl-9 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((s) => !s)}
                    className="absolute top-1/2 right-3 -translate-y-1/2 text-[#64748B]"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setRecoveryStep('email');
                    setView('forgot');
                  }}
                  className="text-xs font-medium text-[#3730A3] hover:text-[#312E81]"
                >
                  Forgot Admin Password?
                </button>
              </div>

              {error && (
                <div className="rounded-[8px] border border-[#B91C1C]/40 bg-[#B91C1C]/10 px-3 py-2 text-xs font-medium text-[#B91C1C]">
                  {error}
                </div>
              )}

              <button type="submit" disabled={loading} className="lux-btn-primary w-full py-2.5 text-sm">
                {loading ? 'Verifying...' : 'Continue to MFA Verification'}
              </button>

              <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[11px] text-[#64748B]">
                <div className="font-semibold text-[#0F172A]">Seeded Internal Role Accounts:</div>
                <div className="mt-1 space-y-0.5 font-mono">
                  <div>Super Admin: admin@zenvio.internal / AdminVault2026!</div>
                  <div>Support Admin: support@zenvio.internal / SupportDesk2026!</div>
                  <div>Technical Admin: ops@zenvio.internal / TechOps2026!</div>
                  <div>Billing Admin: billing@zenvio.internal / BillingOps2026!</div>
                </div>
              </div>
            </form>
          )}

          {view === 'mfa' && (
            <form onSubmit={handleVerifyMfa} className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  setView('login');
                  setError('');
                }}
                className="inline-flex items-center gap-1 text-xs text-[#64748B] hover:text-[#0F172A]"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </button>
              <div>
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  Two-Step MFA Verification
                </h2>
                <p className="mt-1 text-xs text-[#64748B]">
                  Enter the 6-digit MFA code for <strong>{email}</strong>.
                </p>
              </div>

              {previewMfa && (
                <div className="flex items-center justify-between rounded-[8px] border border-[#3730A3]/35 bg-[#F8FAFC] px-3 py-2 text-xs">
                  <span className="text-[#64748B]">
                    Local MFA Code: <strong className="font-mono text-[#3730A3]">{previewMfa}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setMfaCode(previewMfa)}
                    className="font-semibold text-[#3730A3]"
                  >
                    Fill Code
                  </button>
                </div>
              )}

              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
                className="lux-input w-full py-2.5 text-center font-mono text-lg tracking-[0.4em]"
              />

              {error && (
                <div className="rounded-[8px] border border-[#B91C1C]/40 bg-[#B91C1C]/10 px-3 py-2 text-xs font-medium text-[#B91C1C]">
                  {error}
                </div>
              )}

              <button type="submit" disabled={loading} className="lux-btn-primary w-full py-2.5 text-sm">
                {loading ? 'Unlocking...' : 'Verify & Open Portal'}
              </button>
            </form>
          )}

          {view === 'forgot' && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  setView('login');
                  setError('');
                }}
                className="inline-flex items-center gap-1 text-xs text-[#64748B] hover:text-[#0F172A]"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Admin Login
              </button>
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#3730A3]" />
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  Admin Password Recovery
                </h2>
              </div>

              {recoveryStep === 'email' ? (
                <form onSubmit={handleForgot} className="space-y-3">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@zenvio.internal"
                    className="lux-input w-full px-3.5 py-2.5 text-sm"
                  />
                  {error && (
                    <div className="rounded-[8px] border border-[#B91C1C]/40 bg-[#B91C1C]/10 px-3 py-2 text-xs text-[#B91C1C]">
                      {error}
                    </div>
                  )}
                  <button type="submit" disabled={loading} className="lux-btn-primary w-full py-2.5 text-xs">
                    {loading ? 'Sending...' : 'Generate Recovery Code'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleReset} className="space-y-3">
                  {previewRecovery && (
                    <div className="flex items-center justify-between rounded-[8px] border border-[#3730A3]/35 bg-[#F8FAFC] px-3 py-2 text-xs">
                      <span>
                        Recovery Code:{' '}
                        <strong className="font-mono text-[#3730A3]">{previewRecovery}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setRecoveryCode(previewRecovery)}
                        className="font-semibold text-[#3730A3]"
                      >
                        Fill
                      </button>
                    </div>
                  )}
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={recoveryCode}
                    onChange={(e) => setRecoveryCode(e.target.value)}
                    placeholder="6-digit recovery code"
                    className="lux-input w-full px-3 py-2 text-center font-mono text-sm"
                  />
                  <input
                    type="password"
                    required
                    minLength={10}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (10+ chars, letters & numbers)"
                    className="lux-input w-full px-3 py-2 text-sm"
                  />
                  {error && (
                    <div className="rounded-[8px] border border-[#B91C1C]/40 bg-[#B91C1C]/10 px-3 py-2 text-xs text-[#B91C1C]">
                      {error}
                    </div>
                  )}
                  <button type="submit" disabled={loading} className="lux-btn-primary w-full py-2.5 text-xs">
                    Update Admin Password
                  </button>
                </form>
              )}
            </div>
          )}

          {view === 'reset_done' && (
            <div className="space-y-4 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-[#15803D]" />
              <h2 className="font-display text-base font-bold text-[#0F172A]">
                Admin Password Updated
              </h2>
              <button
                type="button"
                onClick={() => setView('login')}
                className="lux-btn-primary w-full py-2.5 text-xs"
              >
                Return to Admin Login
              </button>
            </div>
          )}
        </div>

        <p className="text-center text-[11px] text-[#64748B]">
          Customer workspace portal?{' '}
          <a href="/login" className="font-semibold text-[#3730A3] hover:underline">
            Return to ZENVIO Login
          </a>
        </p>
      </div>
    </div>
  );
}
