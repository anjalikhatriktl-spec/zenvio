import { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  ArrowRight,
  Shield,
  Building2,
  Users,
  Briefcase,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import { zenvioApi } from '../../lib/zenvioApi';
import { ZenvioLogo } from '../../components/ZenvioLogo';
import { PasswordStrengthMeter } from '../../components/PasswordStrengthMeter';
import { PERMANENT_OWNER_EMAIL } from '../../services/rbac';
import type { PortalLoginKind } from '../../types/agency';

interface PortalMeta {
  title: string;
  subtitle: string;
  badge: string;
  defaultEmail: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PORTAL_META: Record<PortalLoginKind, PortalMeta> = {
  'super-admin': {
    title: 'Platform Administration Sign In',
    subtitle: 'Restricted console for authorized ZENVIO Super Admin & Platform Support staff.',
    badge: 'Internal Platform Control',
    defaultEmail: PERMANENT_OWNER_EMAIL,
    icon: Shield,
  },
  agency: {
    title: 'Agency Workspace Sign In',
    subtitle: 'Sign in as Agency Owner or Agency Administrator to manage clients, operations, and billing.',
    badge: 'Agency Owner & Admin Portal',
    defaultEmail: PERMANENT_OWNER_EMAIL,
    icon: Building2,
  },
  employee: {
    title: 'Employee Workspace Sign In',
    subtitle: 'Sign in with your team credentials to view assigned clients, tasks, and production schedules.',
    badge: 'Team Member Portal',
    defaultEmail: 'priya@zenvio.agency',
    icon: Users,
  },
  client: {
    title: 'Client Portal Sign In',
    subtitle: 'Access your dedicated workspace to review content, approve posts, download reports, and message your team.',
    badge: 'Private Client Workspace',
    defaultEmail: 'admissions@rksdskillcenter.example.in',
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
  const { signInToPortal, requestPasswordReset, completePasswordReset } = useAgency();
  const meta = PORTAL_META[portalKind];
  const BadgeIcon = meta.icon;

  const [email, setEmail] = useState(meta.defaultEmail);
  const [password, setPassword] = useState('DemoPass2026!');
  const [showPw, setShowPw] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetStage, setResetStage] = useState<'request' | 'confirm'>('request');
  const [resetTokenInput, setResetTokenInput] = useState('');
  const [resetNewPw, setResetNewPw] = useState('');
  const [resetConfirmPw, setResetConfirmPw] = useState('');
  const [mockDispatchNotice, setMockDispatchNotice] = useState<{
    token: string;
    expiresAt: string;
  } | null>(null);
  const [resetCompletedMsg, setResetCompletedMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [firebasePublic, setFirebasePublic] = useState<{
    enabled: boolean;
    googleSignInReady: boolean;
    webConfig: {
      apiKey: string;
      authDomain: string;
      projectId: string;
      storageBucket: string;
      appId: string;
    } | null;
  } | null>(null);

  useEffect(() => {
    let mounted = true;
    zenvioApi<typeof firebasePublic>('/integrations/firebase/public')
      .then((res) => {
        if (mounted) setFirebasePublic(res);
      })
      .catch(() => {
        // optional Firebase Google login stays hidden if unavailable
      });
    return () => {
      mounted = false;
    };
  }, []);

  async function handleFirebaseGoogleLogin() {
    if (!firebasePublic?.googleSignInReady || !firebasePublic.webConfig) return;
    setError('');
    setLoading(true);
    try {
      const { initializeApp, getApps } = await import('firebase/app');
      const { getAuth, GoogleAuthProvider, signInWithPopup } = await import('firebase/auth');
      const app =
        getApps().find((a) => a.name === 'zenvio-web') ||
        initializeApp(firebasePublic.webConfig, 'zenvio-web');
      const auth = getAuth(app);
      const cred = await signInWithPopup(auth, new GoogleAuthProvider());
      const idToken = await cred.user.getIdToken();
      await zenvioApi('/auth/firebase-google', {
        method: 'POST',
        body: JSON.stringify({ idToken, portalType: portalKind }),
      });
      const target =
        portalKind === 'super-admin'
          ? '/super-admin/dashboard'
          : portalKind === 'client'
            ? '/client/dashboard'
            : portalKind === 'employee'
              ? '/employee/dashboard'
              : '/agency/dashboard';
      window.location.assign(target);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
      setLoading(false);
    }
  }

  const portalDemoAccounts = (() => {
    if (portalKind === 'super-admin') {
      return [
        { label: 'Anjali Khatri (Platform Super Admin)', email: PERMANENT_OWNER_EMAIL },
        { label: 'Aarav Deshpande (Platform Support)', email: 'support@zenvio.internal' },
      ];
    }
    if (portalKind === 'agency') {
      return [
        { label: 'Anjali Khatri (Agency Owner)', email: PERMANENT_OWNER_EMAIL },
        { label: 'Vikramaditya Rao (Agency Admin)', email: 'vikram@zenvio.agency' },
      ];
    }
    if (portalKind === 'client') {
      return [
        { label: 'Rajeev Sharma (RKSD Client)', email: 'admissions@rksdskillcenter.example.in' },
        { label: 'Meera Malhotra (Luxe Atelier)', email: 'studio@luxeatelier.example.com' },
      ];
    }
    return [
      { label: 'Priya Nair (Account Manager)', email: 'priya@zenvio.agency' },
      { label: 'Rohan Kapoor (Content Creator)', email: 'rohan@zenvio.agency' },
      { label: 'Sanya Verma (Social Media Manager)', email: 'sanya@zenvio.agency' },
      { label: 'Meenakshi Iyer (Finance Manager)', email: 'meenakshi@zenvio.agency' },
    ];
  })();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setResetCompletedMsg('');
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    if (forgotMode) {
      if (resetStage === 'request') {
        setLoading(true);
        const res = await requestPasswordReset(portalKind, email.trim());
        setLoading(false);
        if (!res.ok) {
          setError(res.error || 'Could not initiate password reset.');
          return;
        }
        setMockDispatchNotice(
          res.previewToken
            ? { token: res.previewToken, expiresAt: res.expiresAt || '' }
            : null
        );
        setResetStage('confirm');
        notify('info', `Single-use reset token generated for ${email.trim()}.`);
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
      setMockDispatchNotice(null);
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
    const res = await signInToPortal(portalKind, email, password, rememberMe);
    setLoading(false);
    if (!res.ok) {
      setError(res.error || 'Authentication failed.');
      return;
    }
    notify('success', `Signed in to ZENVIO (${meta.badge}).`);
    const target =
      portalKind === 'super-admin'
        ? '/super-admin/dashboard'
        : portalKind === 'client'
          ? '/client/dashboard'
          : portalKind === 'employee'
            ? '/employee/dashboard'
            : '/agency/dashboard';
    onAuthenticated(target);
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-between bg-[#F8FAFC] px-4 py-8 text-[#0F172A]">
      <div />

      <div className="w-full max-w-[440px] space-y-5">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <ZenvioLogo size="lg" showTagline />
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-[5px] border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#64748B]">
            <BadgeIcon className="h-3.5 w-3.5 text-[#3730A3]" />
            <span>{meta.badge}</span>
          </div>
        </div>

        {/* Auth Card */}
        <div className="lux-card space-y-5 p-6 sm:p-7">
          <div>
            <h1 className="font-display text-lg font-semibold text-[#0F172A]">{meta.title}</h1>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B]">{meta.subtitle}</p>
          </div>

          <div className="flex items-start gap-2 rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[11px] text-[#64748B]">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3730A3]" />
            <span>
              <strong className="font-medium text-[#0F172A]">Server Session Auth:</strong> Express scrypt &amp; HttpOnly JWT cookie authentication. Demo password: <code className="font-mono text-[#0F172A]">DemoPass2026!</code>
            </span>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[6px] border border-[#EFD2D0] bg-[#FEF2F2] px-3 py-2.5 text-xs font-medium text-[#B91C1C]"
            >
              {error}
            </div>
          )}

          {resetCompletedMsg && !forgotMode && (
            <div className="flex items-center gap-2 rounded-[6px] border border-[#CBE3D5] bg-[#F0FDF4] px-3 py-2.5 text-xs text-[#15803D]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{resetCompletedMsg}</span>
            </div>
          )}

          {mockDispatchNotice && forgotMode && resetStage === 'confirm' && (
            <div className="space-y-1 rounded-[6px] border border-[#CBE3D5] bg-[#F0FDF4] px-3 py-2.5 text-xs text-[#15803D]">
              <div className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Reset Token Issued (Mock Email Preview)</span>
              </div>
              <p className="text-[11px]">
                Single-use token:{' '}
                <strong className="font-mono text-[#0F172A]">{mockDispatchNotice.token}</strong>{' '}
                (expires {mockDispatchNotice.expiresAt})
              </p>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="zenvio-login-email"
                className="mb-1.5 block text-xs font-medium text-[#0F172A]"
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
                className="h-[44px] w-full rounded-[7px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-[13.5px] leading-normal text-[#0F172A] placeholder:text-[#94A3B8] transition focus:border-[#3730A3] focus:ring-2 focus:ring-[#3730A3]/15 focus:outline-none"
              />
            </div>

            {!forgotMode && (
              <div>
                <label
                  htmlFor="zenvio-login-password"
                  className="mb-1.5 block text-xs font-medium text-[#0F172A]"
                >
                  Password
                </label>
                <div className="flex h-[44px] w-full items-center rounded-[7px] border border-[#E2E8F0] bg-[#F8FAFC] pl-3.5 pr-2 transition focus-within:border-[#3730A3] focus-within:ring-2 focus-within:ring-[#3730A3]/15">
                  <input
                    id="zenvio-login-password"
                    name="password"
                    type={showPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="h-full min-w-0 flex-1 bg-transparent text-[13.5px] leading-normal text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    className="ml-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] text-[#64748B] transition-colors hover:bg-[#EEF2FF] hover:text-[#0F172A]"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            {forgotMode && resetStage === 'confirm' && (
              <div className="space-y-3 border-t border-[#E2E8F0] pt-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#0F172A]">
                    Reset Verification Token
                  </label>
                  <input
                    type="text"
                    required
                    value={resetTokenInput}
                    onChange={(e) => setResetTokenInput(e.target.value)}
                    placeholder="ZNV-XXXXXX-XXXX"
                    className="h-[44px] w-full rounded-[7px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 font-mono text-[13px] uppercase text-[#0F172A] placeholder:text-[#94A3B8] transition focus:border-[#3730A3] focus:ring-2 focus:ring-[#3730A3]/15 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#0F172A]">
                    New Password
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    value={resetNewPw}
                    onChange={(e) => setResetNewPw(e.target.value)}
                    placeholder="Min 8 chars, letters + numbers"
                    className="h-[44px] w-full rounded-[7px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-[13.5px] text-[#0F172A] placeholder:text-[#94A3B8] transition focus:border-[#3730A3] focus:ring-2 focus:ring-[#3730A3]/15 focus:outline-none"
                  />
                  <div className="mt-2">
                    <PasswordStrengthMeter password={resetNewPw} />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#0F172A]">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    value={resetConfirmPw}
                    onChange={(e) => setResetConfirmPw(e.target.value)}
                    placeholder="Re-enter new password"
                    className="h-[44px] w-full rounded-[7px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-[13.5px] text-[#0F172A] placeholder:text-[#94A3B8] transition focus:border-[#3730A3] focus:ring-2 focus:ring-[#3730A3]/15 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between text-xs">
              {!forgotMode ? (
                <label className="inline-flex cursor-pointer items-center gap-2 text-[#64748B]">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#3730A3]"
                  />
                  <span>Remember me</span>
                </label>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(false);
                    setResetStage('request');
                    setMockDispatchNotice(null);
                    setError('');
                  }}
                  className="font-medium text-[#3730A3] hover:underline"
                >
                  ← Back to Sign In
                </button>
              )}

              {!forgotMode && (
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(true);
                    setResetStage('request');
                    setMockDispatchNotice(null);
                    setError('');
                  }}
                  className="font-medium text-[#3730A3] hover:underline"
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
                      ? 'Generate Reset Token'
                      : 'Verify Token & Update Password'
                    : 'Sign In to ZENVIO'}
              </span>
              {!loading && <ArrowRight className="h-3.5 w-3.5" />}
            </button>

            {!forgotMode && portalKind !== 'super-admin' && firebasePublic?.googleSignInReady && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleFirebaseGoogleLogin()}
                className="lux-btn-secondary flex w-full items-center justify-center gap-2 py-2.5 text-xs font-medium"
              >
                <span>Continue with Google (Firebase Auth)</span>
              </button>
            )}
          </form>

          {/* Portal-Scoped Mock Quick-Fill */}
          {portalDemoAccounts.length > 0 && !forgotMode && (
            <div className="border-t border-[#E2E8F0] pt-3.5">
              <div className="mb-2 text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B]">
                Demo Accounts ({meta.badge})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {portalDemoAccounts.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setError('');
                    }}
                    className={`rounded-[5px] border px-2 py-1 text-[11px] font-medium transition ${
                      email.toLowerCase() === acc.email.toLowerCase()
                        ? 'border-[#3730A3] bg-[#EEF2FF] text-[#0F172A]'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Public Login Switcher: Never exposes /super-admin/login on customer/employee/client screens */}
        {portalKind !== 'super-admin' ? (
          <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-[#64748B]">
            <span>Switch portal:</span>
            <button
              type="button"
              onClick={() => onSwitchPortalPath('/agency/login')}
              className={
                portalKind === 'agency'
                  ? 'font-semibold text-[#0F172A] underline'
                  : 'hover:text-[#0F172A]'
              }
            >
              Agency Login
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => onSwitchPortalPath('/employee/login')}
              className={
                portalKind === 'employee'
                  ? 'font-semibold text-[#0F172A] underline'
                  : 'hover:text-[#0F172A]'
              }
            >
              Employee Login
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => onSwitchPortalPath('/client/login')}
              className={
                portalKind === 'client'
                  ? 'font-semibold text-[#0F172A] underline'
                  : 'hover:text-[#0F172A]'
              }
            >
              Client Portal
            </button>
          </div>
        ) : (
          <div className="text-center text-xs text-[#64748B]">
            Looking for an agency workspace?{' '}
            <button
              type="button"
              onClick={() => onSwitchPortalPath('/agency/login')}
              className="font-medium text-[#3730A3] hover:underline"
            >
              Go to Agency Login
            </button>
          </div>
        )}
      </div>

      <footer className="mt-6 text-center text-[11px] text-[#64748B]">
        <span className="font-display font-semibold tracking-[0.14em] text-[#0F172A]">ZENVIO</span>{' '}
        • One Platform. Total Control.
      </footer>
    </div>
  );
}
