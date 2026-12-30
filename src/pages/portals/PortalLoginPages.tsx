import { useState } from 'react';
import {
  Eye,
  EyeOff,
  ArrowRight,
  Shield,
  Building2,
  Users,
  Briefcase,
  CheckCircle2,
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import { ZenvioLogo } from '../../components/ZenvioLogo';
import { PasswordStrengthMeter } from '../../components/PasswordStrengthMeter';
import type { PortalLoginKind } from '../../types/agency';

interface PortalMeta {
  title: string;
  subtitle: string;
  badge: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PORTAL_META: Record<PortalLoginKind, PortalMeta> = {
  'super-admin': {
    title: 'Platform Administration Sign In',
    subtitle: 'Restricted console for the authorized ZENVIO Super Admin.',
    badge: 'Internal Platform Control',
    icon: Shield,
  },
  agency: {
    title: 'Agency Workspace Sign In',
    subtitle: 'Sign in with your authorized Admin credentials to manage your workspace.',
    badge: 'Private Admin Workspace',
    icon: Building2,
  },
  employee: {
    title: 'Agency Workspace Sign In',
    subtitle: 'Sign in with your authorized Admin credentials to manage your workspace.',
    badge: 'Private Admin Workspace',
    icon: Users,
  },
  client: {
    title: 'Agency Workspace Sign In',
    subtitle: 'Sign in with your authorized Admin credentials to manage your workspace.',
    badge: 'Private Admin Workspace',
    icon: Briefcase,
  },
};

export function PortalLoginScreen({
  portalKind,
  onSwitchPortalPath,
  onAuthenticated,
  notify,
}: {
  portalKind: PortalLoginKind;
  onSwitchPortalPath: (path: string) => void;
  onAuthenticated: (dashboardPath: string) => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const { authConfig, signInToPortal, requestPasswordReset, completePasswordReset } = useAgency();
  const effectivePortal: PortalLoginKind =
    authConfig.adminOnlyMode && portalKind !== 'super-admin' ? 'agency' : portalKind;
  const meta = PORTAL_META[effectivePortal];
  const BadgeIcon = meta.icon;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetStage, setResetStage] = useState<'request' | 'confirm'>('request');
  const [resetTokenInput, setResetTokenInput] = useState('');
  const [resetNewPw, setResetNewPw] = useState('');
  const [resetConfirmPw, setResetConfirmPw] = useState('');
  const [resetCompletedMsg, setResetCompletedMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setResetCompletedMsg('');
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    if (forgotMode && authConfig.passwordRecoveryConfigured) {
      if (resetStage === 'request') {
        setLoading(true);
        const res = await requestPasswordReset(effectivePortal, email.trim());
        setLoading(false);
        if (!res.ok) {
          setError(res.error || 'Could not initiate password reset.');
          return;
        }
        setResetStage('confirm');
        notify('info', 'If eligible, recovery instructions were sent to your email.');
        return;
      }

      if (!resetTokenInput.trim()) {
        setError('Enter the verification token sent for password recovery.');
        return;
      }
      if (resetNewPw !== resetConfirmPw) {
        setError('New password and confirmation do not match.');
        return;
      }
      setLoading(true);
      const res = await completePasswordReset(email.trim(), resetTokenInput.trim(), resetNewPw);
      setLoading(false);
      if (!res.ok) {
        setError(res.error || 'Could not reset password.');
        return;
      }
      setForgotMode(false);
      setResetStage('request');
      setResetTokenInput('');
      setResetNewPw('');
      setResetConfirmPw('');
      setPassword('');
      setResetCompletedMsg('Password reset complete. Sign in with your new password.');
      notify('success', 'Password updated securely via reset token.');
      return;
    }

    if (password.trim().length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    const res = await signInToPortal(effectivePortal, email, password, rememberMe);
    setLoading(false);
    if (!res.ok) {
      setError(res.error || 'Authentication failed.');
      return;
    }
    notify('success', 'Signed in to ZENVIO.');
    const target =
      effectivePortal === 'super-admin' ? '/super-admin/dashboard' : '/agency/dashboard';
    onAuthenticated(target);
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-between bg-[#F6F4EF] px-4 py-8 text-[#252525]">
      <div />

      <div className="w-full max-w-[440px] space-y-5">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <ZenvioLogo size="lg" showTagline />
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-[5px] border border-[#E9E3D9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#77736C]">
            <BadgeIcon className="h-3.5 w-3.5 text-[#A98555]" />
            <span>{meta.badge}</span>
          </div>
        </div>

        {/* Auth Card */}
        <div className="lux-card space-y-5 p-6 sm:p-7">
          <div>
            <h1 className="font-display text-lg font-semibold text-[#252525]">{meta.title}</h1>
            <p className="mt-1 text-xs leading-relaxed text-[#77736C]">{meta.subtitle}</p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[6px] border border-[#E7C9C6] bg-[#FAF1F0] px-3 py-2.5 text-xs font-medium text-[#A34B45]"
            >
              {error}
            </div>
          )}

          {resetCompletedMsg && !forgotMode && (
            <div className="flex items-center gap-2 rounded-[6px] border border-[#C7DBC9] bg-[#F1F6F2] px-3 py-2.5 text-xs text-[#3D6B4F]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{resetCompletedMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="zenvio-login-email"
                className="mb-1.5 block text-xs font-medium text-[#252525]"
              >
                Email Address
              </label>
              <input
                id="zenvio-login-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="h-[44px] w-full rounded-[7px] border border-[#E9E3D9] bg-[#F6F4EF] px-3.5 text-[13.5px] leading-normal text-[#252525] placeholder:text-[#9A958C] transition focus:border-[#A98555] focus:ring-2 focus:ring-[#A98555]/15 focus:outline-none"
              />
            </div>

            {!forgotMode && (
              <div>
                <label
                  htmlFor="zenvio-login-password"
                  className="mb-1.5 block text-xs font-medium text-[#252525]"
                >
                  Password
                </label>
                <div className="flex h-[44px] w-full items-center rounded-[7px] border border-[#E9E3D9] bg-[#F6F4EF] pl-3.5 pr-2 transition focus-within:border-[#A98555] focus-within:ring-2 focus-within:ring-[#A98555]/15">
                  <input
                    id="zenvio-login-password"
                    name="password"
                    type={showPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="h-full min-w-0 flex-1 bg-transparent text-[13.5px] leading-normal text-[#252525] placeholder:text-[#9A958C] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    className="ml-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] text-[#77736C] transition-colors hover:bg-[#F5F0E7] hover:text-[#252525]"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            {forgotMode && resetStage === 'confirm' && (
              <div className="space-y-3 border-t border-[#E9E3D9] pt-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#252525]">
                    Reset Verification Token
                  </label>
                  <input
                    type="text"
                    required
                    value={resetTokenInput}
                    onChange={(e) => setResetTokenInput(e.target.value)}
                    placeholder="ZNV-XXXXXX-XXXX"
                    className="h-[44px] w-full rounded-[7px] border border-[#E9E3D9] bg-[#F6F4EF] px-3.5 font-mono text-[13px] uppercase text-[#252525] placeholder:text-[#9A958C] transition focus:border-[#A98555] focus:ring-2 focus:ring-[#A98555]/15 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#252525]">
                    New Password
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    value={resetNewPw}
                    onChange={(e) => setResetNewPw(e.target.value)}
                    placeholder="Min 8 chars, letters + numbers"
                    className="h-[44px] w-full rounded-[7px] border border-[#E9E3D9] bg-[#F6F4EF] px-3.5 text-[13.5px] text-[#252525] placeholder:text-[#9A958C] transition focus:border-[#A98555] focus:ring-2 focus:ring-[#A98555]/15 focus:outline-none"
                  />
                  <div className="mt-2">
                    <PasswordStrengthMeter password={resetNewPw} />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#252525]">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    value={resetConfirmPw}
                    onChange={(e) => setResetConfirmPw(e.target.value)}
                    placeholder="Re-enter new password"
                    className="h-[44px] w-full rounded-[7px] border border-[#E9E3D9] bg-[#F6F4EF] px-3.5 text-[13.5px] text-[#252525] placeholder:text-[#9A958C] transition focus:border-[#A98555] focus:ring-2 focus:ring-[#A98555]/15 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between text-xs">
              {!forgotMode ? (
                <label className="inline-flex cursor-pointer items-center gap-2 text-[#77736C]">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#A98555]"
                  />
                  <span>Remember me</span>
                </label>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(false);
                    setResetStage('request');
                    setError('');
                  }}
                  className="font-medium text-[#A98555] hover:underline"
                >
                  ← Back to Sign In
                </button>
              )}

              {!forgotMode && authConfig.passwordRecoveryConfigured && (
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(true);
                    setResetStage('request');
                    setError('');
                  }}
                  className="font-medium text-[#A98555] hover:underline"
                >
                  Forgot password?
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="lux-btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-xs font-medium"
            >
              <span>
                {loading
                  ? 'Please wait...'
                  : forgotMode
                    ? resetStage === 'request'
                      ? 'Send Recovery Email'
                      : 'Verify Token & Update Password'
                    : 'Sign In to ZENVIO'}
              </span>
              {!loading && <ArrowRight className="h-3.5 w-3.5" />}
            </button>
          </form>
        </div>

        {effectivePortal === 'super-admin' && (
          <div className="text-center text-xs text-[#77736C]">
            <button
              type="button"
              onClick={() => onSwitchPortalPath('/agency/login')}
              className="font-medium text-[#A98555] hover:underline"
            >
              Go to Agency Login
            </button>
          </div>
        )}
      </div>

      <footer className="mt-6 text-center text-[11px] text-[#77736C]">
        <span className="font-display font-semibold tracking-[0.14em] text-[#252525]">ZENVIO</span>{' '}
        • One Platform. Total Control.
      </footer>
    </div>
  );
}
