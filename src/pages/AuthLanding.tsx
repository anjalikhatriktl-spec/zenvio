import { useEffect, useState } from 'react';
import {
  Sparkles,
  CalendarDays,
  BarChart3,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  Users,
  Wand2,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  KeyRound,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  PasswordStrengthMeter,
  evaluatePasswordStrength,
} from '../components/PasswordStrengthMeter';
import type { AuthState } from '../types';

export type AuthRouteView = 'login' | 'signup' | 'forgot-password' | 'reset-password';

interface AuthLandingProps {
  route: AuthRouteView;
  onRouteChange: (nextRoute: AuthRouteView) => void;
  initialResetToken?: string;
  onSuccess: (auth: AuthState, meta?: { isSignup?: boolean }) => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AuthLanding({
  route,
  onRouteChange,
  initialResetToken = '',
  onSuccess,
}: AuthLandingProps) {
  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // Signup state
  const [fullName, setFullName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [termsModalOpen, setTermsModalOpen] = useState(false);
  const [workspaceName, setWorkspaceName] = useState('');
  const [industry, setIndustry] = useState('SaaS & Technology');

  // Forgot / Reset Password state
  const [recoveryStep, setRecoveryStep] = useState<'email' | 'verify' | 'reset' | 'done'>(
    initialResetToken ? 'reset' : 'email'
  );
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [previewRecoveryCode, setPreviewRecoveryCode] = useState('');
  const [resetToken, setResetToken] = useState(initialResetToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    setError('');
    setInfoMsg('');
    if (route === 'reset-password' && initialResetToken) {
      setResetToken(initialResetToken);
      setRecoveryStep('verify');
      apiRequest<{ valid: boolean; email: string; resetToken: string }>('/api/auth/verify-reset-code', {
        method: 'POST',
        body: JSON.stringify({ token: initialResetToken }),
      })
        .then((res) => {
          setRecoveryEmail(res.email);
          setResetToken(res.resetToken);
          setRecoveryStep('reset');
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : 'Reset link expired or invalid.');
          setRecoveryStep('email');
        });
    } else if (route === 'forgot-password') {
      setRecoveryStep('email');
    }
  }, [route, initialResetToken]);

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const trimmedEmail = loginEmail.trim();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!loginPassword) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<AuthState>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: trimmedEmail,
          password: loginPassword,
          rememberMe,
        }),
      });
      onSuccess(res, { isSignup: false });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSignupSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (fullName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!EMAIL_REGEX.test(signupEmail.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    const strength = evaluatePasswordStrength(signupPassword);
    if (!strength.isAcceptable) {
      setError('Password must be at least 8 characters and include both letters and numbers.');
      return;
    }
    if (signupPassword !== confirmPassword) {
      setError('Passwords do not match. Please verify both password fields.');
      return;
    }
    if (!acceptTerms) {
      setError('Please agree to the Terms and Conditions to create your account.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<AuthState>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: signupEmail.trim(),
          password: signupPassword,
          confirmPassword,
          acceptTerms,
          workspaceName: workspaceName.trim() || undefined,
          industry: industry.trim() || undefined,
        }),
      });
      onSuccess(res, { isSignup: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your account.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSendResetLink(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    if (!EMAIL_REGEX.test(recoveryEmail.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{
        success: boolean;
        email: string;
        previewCode?: string;
        resetToken?: string;
        message: string;
      }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: recoveryEmail.trim() }),
      });
      setPreviewRecoveryCode(res.previewCode || '');
      if (res.resetToken) setResetToken(res.resetToken);
      setInfoMsg(res.message);
      setRecoveryStep('verify');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset link.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyResetCode(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    if (recoveryCode.trim().length < 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ valid: boolean; email: string; resetToken: string }>(
        '/api/auth/verify-reset-code',
        {
          method: 'POST',
          body: JSON.stringify({
            email: recoveryEmail.trim(),
            code: recoveryCode.trim(),
          }),
        }
      );
      setResetToken(res.resetToken);
      setRecoveryStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification code could not be confirmed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    const strength = evaluatePasswordStrength(newPassword);
    if (!strength.isAcceptable) {
      setError('New password must be at least 8 characters and include both letters and numbers.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          token: resetToken,
          newPassword,
          confirmPassword: confirmNewPassword,
        }),
      });
      setLoginEmail(recoveryEmail.trim());
      setLoginPassword('');
      setRecoveryStep('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin() {
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<AuthState>('/api/auth/demo', { method: 'POST' });
      onSuccess(res, { isSignup: false });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start demo session.');
    } finally {
      setLoading(false);
    }
  }

  const isRecoveryRoute = route === 'forgot-password' || route === 'reset-password';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Top Navbar */}
      <header className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => onRouteChange('login')}
            className="flex items-center gap-3 text-left"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#E2E8F0] bg-[#F1F5F9]/70 text-[#3730A3]">
              <Sparkles className="h-4 w-4 stroke-[1.75]" />
            </div>
            <div>
              <div className="font-display text-base font-bold tracking-[0.16em] text-[#0F172A]">
                ZENVIO
              </div>
              <div className="text-[11px] font-medium text-[#64748B]">
                One Platform. Total Control.
              </div>
            </div>
          </button>
          <div className="flex items-center gap-2.5">
            {route !== 'login' && (
              <button
                type="button"
                onClick={() => onRouteChange('login')}
                className="lux-btn-secondary hidden px-3.5 py-2 text-xs sm:inline-flex"
              >
                Sign In
              </button>
            )}
            <button
              onClick={handleDemoLogin}
              disabled={loading}
              className="lux-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm"
            >
              Launch Demo Workspace
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Hero + Auth Card */}
      <main className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-14">
        <div className="space-y-8 lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#64748B]">
            <Sparkles className="h-3.5 w-3.5 text-[#3730A3]" />
            Your All-in-One Agency Management &amp; Social Media Workspace.
          </div>

          <div className="space-y-4">
            <h1 className="font-display text-4xl font-bold leading-tight tracking-tight text-[#0F172A] sm:text-5xl">
              One Platform.{' '}
              <span className="text-[#3730A3]">Total Control.</span>
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-[#64748B] sm:text-lg">
              Orchestrate Instagram, LinkedIn, X, Facebook, Pinterest, TikTok, Threads, and YouTube
              campaigns from one calm, structured workspace—paired with AI content generation, team
              approvals, and workspace-isolated analytics.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[
              {
                icon: CalendarDays,
                title: 'Drag-and-Drop Calendar',
                desc: 'Month, Week, Day, List, and Timeline views with instant status & platform filtering.',
              },
              {
                icon: Wand2,
                title: 'AI Content Studio',
                desc: 'Craft captions, Reels scripts, hooks, and CTAs tailored to your brand voice.',
              },
              {
                icon: Users,
                title: 'Role-Based Collaboration',
                desc: 'Granular workspace permissions for Owners, Managers, Creators, Reviewers, and Clients.',
              },
              {
                icon: BarChart3,
                title: 'Workspace Isolation',
                desc: 'Every user and brand maintains private posts, media assets, accounts, and analytics.',
              },
            ].map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="lux-card p-5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#F1F5F9]/70 text-[#3730A3]">
                      <Icon className="h-4 w-4 stroke-[1.6]" />
                    </div>
                    <h3 className="text-sm font-semibold text-[#0F172A]">{f.title}</h3>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#64748B]">{f.desc}</p>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[#64748B]">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-[#15803D]" /> Encrypted scrypt password security
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#3730A3]" /> HttpOnly session revocation & RBAC
            </span>
          </div>
        </div>

        {/* Auth Form Card */}
        <div className="lg:col-span-5">
          <div className="lux-card p-6 sm:p-8">
            {!isRecoveryRoute && (
              <div className="mb-6 grid grid-cols-2 rounded-[10px] bg-[#F1F5F9]/60 p-1">
                <button
                  type="button"
                  onClick={() => onRouteChange('login')}
                  className={`rounded-[8px] py-2 text-xs font-semibold transition ${
                    route === 'login' ? 'bg-white text-[#0F172A] shadow-2xs' : 'text-[#64748B]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => onRouteChange('signup')}
                  className={`rounded-[8px] py-2 text-xs font-semibold transition ${
                    route === 'signup' ? 'bg-white text-[#0F172A] shadow-2xs' : 'text-[#64748B]'
                  }`}
                >
                  Create Account
                </button>
              </div>
            )}

            {/* LOGIN VIEW */}
            {route === 'login' && (
              <div>
                <div className="mb-5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#3730A3]">
                    ZENVIO
                  </p>
                  <h2 className="font-display mt-1 text-2xl font-bold text-[#0F172A]">
                    Welcome back!
                  </h2>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Sign in to manage your social media workspace.
                  </p>
                </div>

                <form onSubmit={handleLoginSubmit} noValidate className="space-y-4">
                  <div>
                    <label
                      htmlFor="login-email"
                      className="mb-1.5 block text-xs font-medium text-[#0F172A]"
                    >
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                      <input
                        id="login-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="lux-input w-full py-2.5 pr-3.5 pl-10 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      className="mb-1.5 block text-xs font-medium text-[#0F172A]"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                      <input
                        id="login-password"
                        type={showLoginPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="lux-input w-full py-2.5 pr-10 pl-10 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((s) => !s)}
                        aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                        className="absolute top-1/2 right-3 -translate-y-1/2 rounded p-1 text-[#64748B] hover:text-[#0F172A]"
                      >
                        {showLoginPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-[#0F172A]">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-[#3730A3]"
                      />
                      <span>Remember me for 30 days</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setRecoveryEmail(loginEmail);
                        onRouteChange('forgot-password');
                      }}
                      className="font-medium text-[#3730A3] transition hover:text-[#312E81]"
                    >
                      Forgot Password?
                    </button>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-[10px] border border-[#B91C1C]/40 bg-[#B91C1C]/10 px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]"
                    >
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="lux-btn-primary w-full py-2.5 text-sm"
                  >
                    {loading ? 'Signing in...' : 'Login'}
                  </button>
                </form>

                <p className="mt-4 text-center text-xs text-[#64748B]">
                  New to ZENVIO?{' '}
                  <button
                    type="button"
                    onClick={() => onRouteChange('signup')}
                    className="font-semibold text-[#3730A3] hover:text-[#312E81]"
                  >
                    Create New Account
                  </button>
                </p>
              </div>
            )}

            {/* SIGNUP VIEW */}
            {route === 'signup' && (
              <div>
                <div className="mb-5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#3730A3]">
                    ZENVIO
                  </p>
                  <h2 className="font-display mt-1 text-2xl font-bold text-[#0F172A]">
                    Create your account
                  </h2>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Set up your private social media planning workspace in seconds.
                  </p>
                </div>

                <form onSubmit={handleSignupSubmit} noValidate className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="signup-fullname"
                      className="mb-1 block text-xs font-medium text-[#0F172A]"
                    >
                      Full Name
                    </label>
                    <input
                      id="signup-fullname"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Anjali Khatri"
                      className="lux-input w-full px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="signup-email"
                      className="mb-1 block text-xs font-medium text-[#0F172A]"
                    >
                      Email Address
                    </label>
                    <input
                      id="signup-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      placeholder="you@company.com"
                      className="lux-input w-full px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#0F172A]">
                        Workspace Name <span className="text-[#64748B]">(Optional)</span>
                      </label>
                      <input
                        type="text"
                        value={workspaceName}
                        onChange={(e) => setWorkspaceName(e.target.value)}
                        placeholder="Studio Editorial"
                        className="lux-input w-full px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#0F172A]">
                        Industry <span className="text-[#64748B]">(Optional)</span>
                      </label>
                      <input
                        type="text"
                        value={industry}
                        onChange={(e) => setIndustry(e.target.value)}
                        placeholder="SaaS, Fashion..."
                        className="lux-input w-full px-3 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="signup-password"
                      className="mb-1 block text-xs font-medium text-[#0F172A]"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="signup-password"
                        type={showSignupPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        value={signupPassword}
                        onChange={(e) => setSignupPassword(e.target.value)}
                        placeholder="Create a strong password"
                        className="lux-input w-full py-2.5 pr-10 pl-3.5 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSignupPassword((s) => !s)}
                        aria-label={showSignupPassword ? 'Hide password' : 'Show password'}
                        className="absolute top-1/2 right-3 -translate-y-1/2 rounded p-1 text-[#64748B] hover:text-[#0F172A]"
                      >
                        {showSignupPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    <PasswordStrengthMeter password={signupPassword} />
                  </div>

                  <div>
                    <label
                      htmlFor="signup-confirm-password"
                      className="mb-1 block text-xs font-medium text-[#0F172A]"
                    >
                      Confirm Password
                    </label>
                    <div className="relative">
                      <input
                        id="signup-confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your password"
                        className="lux-input w-full py-2.5 pr-10 pl-3.5 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((s) => !s)}
                        aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute top-1/2 right-3 -translate-y-1/2 rounded p-1 text-[#64748B] hover:text-[#0F172A]"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    {confirmPassword && (
                      <p
                        className={`mt-1 text-[11px] font-medium ${
                          signupPassword === confirmPassword ? 'text-[#15803D]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {signupPassword === confirmPassword
                          ? 'Passwords match'
                          : 'Passwords do not match'}
                      </p>
                    )}
                  </div>

                  <label className="flex cursor-pointer items-start gap-2.5 pt-1 text-xs text-[#64748B]">
                    <input
                      type="checkbox"
                      checked={acceptTerms}
                      onChange={(e) => setAcceptTerms(e.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5 rounded accent-[#3730A3]"
                    />
                    <span>
                      I agree to the{' '}
                      <button
                        type="button"
                        onClick={() => setTermsModalOpen(true)}
                        className="font-semibold text-[#3730A3] underline-offset-2 hover:underline"
                      >
                        Terms and Conditions
                      </button>{' '}
                      and workspace privacy guidelines.
                    </span>
                  </label>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-[10px] border border-[#B91C1C]/40 bg-[#B91C1C]/10 px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]"
                    >
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="lux-btn-primary w-full py-2.5 text-sm"
                  >
                    {loading ? 'Creating account...' : 'Create Account'}
                  </button>
                </form>

                <p className="mt-4 text-center text-xs text-[#64748B]">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => onRouteChange('login')}
                    className="font-semibold text-[#3730A3] hover:text-[#312E81]"
                  >
                    Sign In
                  </button>
                </p>
              </div>
            )}

            {/* FORGOT & RESET PASSWORD VIEW */}
            {isRecoveryRoute && (
              <div>
                <button
                  type="button"
                  onClick={() => onRouteChange('login')}
                  className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#0F172A]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Login
                </button>

                <div className="mb-5">
                  <div className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#E2E8F0] bg-[#F1F5F9]/70 text-[#3730A3]">
                    <KeyRound className="h-4 w-4" />
                  </div>
                  <h2 className="font-display text-xl font-bold text-[#0F172A]">
                    {recoveryStep === 'done'
                      ? 'Password Reset Complete'
                      : recoveryStep === 'reset'
                        ? 'Set a New Password'
                        : recoveryStep === 'verify'
                          ? 'Verify Your Email'
                          : 'Forgot Password'}
                  </h2>
                  <p className="mt-1 text-xs text-[#64748B]">
                    {recoveryStep === 'email' &&
                      'Enter your account email address to receive a verification code and reset link.'}
                    {recoveryStep === 'verify' &&
                      `Enter the 6-digit verification code issued for ${recoveryEmail}.`}
                    {recoveryStep === 'reset' &&
                      'Choose a strong new password for your ZENVIO account.'}
                    {recoveryStep === 'done' &&
                      'Your password has been updated securely and older sessions were signed out.'}
                  </p>
                </div>

                {recoveryStep !== 'done' && (
                  <div className="mb-5 grid grid-cols-3 gap-2 text-center text-[11px]">
                    {[
                      { id: 'email', label: '1. Email' },
                      { id: 'verify', label: '2. Verify' },
                      { id: 'reset', label: '3. New Password' },
                    ].map((s, idx) => {
                      const activeIndex =
                        recoveryStep === 'email' ? 0 : recoveryStep === 'verify' ? 1 : 2;
                      const isDone = idx < activeIndex;
                      const isCurrent = idx === activeIndex;
                      return (
                        <div
                          key={s.id}
                          className={`rounded-[8px] border px-2 py-1.5 font-medium ${
                            isCurrent
                              ? 'border-[#3730A3] bg-[#F1F5F9]/60 text-[#0F172A]'
                              : isDone
                                ? 'border-[#15803D]/30 bg-[#15803D]/10 text-[#15803D]'
                                : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                          }`}
                        >
                          {s.label}
                        </div>
                      );
                    })}
                  </div>
                )}

                {recoveryStep === 'email' && (
                  <form onSubmit={handleSendResetLink} noValidate className="space-y-4">
                    <div>
                      <label
                        htmlFor="forgot-email"
                        className="mb-1.5 block text-xs font-medium text-[#0F172A]"
                      >
                        Email Address
                      </label>
                      <input
                        id="forgot-email"
                        type="email"
                        required
                        value={recoveryEmail}
                        onChange={(e) => setRecoveryEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="lux-input w-full px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    {error && (
                      <div
                        role="alert"
                        className="rounded-[10px] border border-[#B91C1C]/40 bg-[#B91C1C]/10 px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]"
                      >
                        {error}
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={loading}
                      className="lux-btn-primary w-full py-2.5 text-sm"
                    >
                      {loading ? 'Sending...' : 'Send Reset Link'}
                    </button>
                  </form>
                )}

                {recoveryStep === 'verify' && (
                  <form onSubmit={handleVerifyResetCode} noValidate className="space-y-4">
                    {previewRecoveryCode && (
                      <div className="rounded-[10px] border border-[#3730A3]/40 bg-[#F8FAFC] p-3 text-xs">
                        <div className="font-semibold text-[#0F172A]">
                          Local Recovery Verification Code
                        </div>
                        <p className="mt-1 text-[#64748B]">
                          {infoMsg || 'No external SMTP server is configured in this local workspace.'}
                        </p>
                        <div className="mt-2 flex items-center justify-between rounded-[8px] border border-[#E2E8F0] bg-white px-3 py-2">
                          <span className="font-mono text-sm font-bold tracking-widest text-[#3730A3]">
                            {previewRecoveryCode}
                          </span>
                          <button
                            type="button"
                            onClick={() => setRecoveryCode(previewRecoveryCode)}
                            className="text-xs font-semibold text-[#3730A3] hover:text-[#312E81]"
                          >
                            Fill Code
                          </button>
                        </div>
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="recovery-code"
                        className="mb-1.5 block text-xs font-medium text-[#0F172A]"
                      >
                        6-Digit Verification Code
                      </label>
                      <input
                        id="recovery-code"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={recoveryCode}
                        onChange={(e) => setRecoveryCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="123456"
                        className="lux-input w-full px-3.5 py-2.5 text-center font-mono text-base tracking-[0.35em]"
                      />
                    </div>

                    {error && (
                      <div
                        role="alert"
                        className="rounded-[10px] border border-[#B91C1C]/40 bg-[#B91C1C]/10 px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]"
                      >
                        {error}
                      </div>
                    )}

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setRecoveryStep('email')}
                        className="lux-btn-secondary px-4 py-2.5 text-xs"
                      >
                        Change Email
                      </button>
                      <button
                        type="submit"
                        disabled={loading}
                        className="lux-btn-primary flex-1 py-2.5 text-sm"
                      >
                        {loading ? 'Verifying...' : 'Verify Email'}
                      </button>
                    </div>
                  </form>
                )}

                {recoveryStep === 'reset' && (
                  <form onSubmit={handleResetPassword} noValidate className="space-y-4">
                    <div>
                      <label
                        htmlFor="reset-new-password"
                        className="mb-1.5 block text-xs font-medium text-[#0F172A]"
                      >
                        New Password
                      </label>
                      <div className="relative">
                        <input
                          id="reset-new-password"
                          type={showNewPassword ? 'text' : 'password'}
                          required
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Create a new strong password"
                          className="lux-input w-full py-2.5 pr-10 pl-3.5 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword((s) => !s)}
                          aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                          className="absolute top-1/2 right-3 -translate-y-1/2 rounded p-1 text-[#64748B] hover:text-[#0F172A]"
                        >
                          {showNewPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                      <PasswordStrengthMeter password={newPassword} />
                    </div>

                    <div>
                      <label
                        htmlFor="reset-confirm-password"
                        className="mb-1.5 block text-xs font-medium text-[#0F172A]"
                      >
                        Confirm New Password
                      </label>
                      <div className="relative">
                        <input
                          id="reset-confirm-password"
                          type={showConfirmNewPassword ? 'text' : 'password'}
                          required
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                          placeholder="Confirm new password"
                          className="lux-input w-full py-2.5 pr-10 pl-3.5 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmNewPassword((s) => !s)}
                          aria-label={
                            showConfirmNewPassword ? 'Hide confirm password' : 'Show confirm password'
                          }
                          className="absolute top-1/2 right-3 -translate-y-1/2 rounded p-1 text-[#64748B] hover:text-[#0F172A]"
                        >
                          {showConfirmNewPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                      {confirmNewPassword && (
                        <p
                          className={`mt-1 text-[11px] font-medium ${
                            newPassword === confirmNewPassword
                              ? 'text-[#15803D]'
                              : 'text-[#B91C1C]'
                          }`}
                        >
                          {newPassword === confirmNewPassword
                            ? 'Passwords match'
                            : 'Passwords do not match'}
                        </p>
                      )}
                    </div>

                    {error && (
                      <div
                        role="alert"
                        className="rounded-[10px] border border-[#B91C1C]/40 bg-[#B91C1C]/10 px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]"
                      >
                        {error}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="lux-btn-primary w-full py-2.5 text-sm"
                    >
                      {loading ? 'Updating Password...' : 'Reset Password'}
                    </button>
                  </form>
                )}

                {recoveryStep === 'done' && (
                  <div className="space-y-4">
                    <div className="rounded-[10px] border border-[#15803D]/35 bg-[#15803D]/10 p-4 text-xs text-[#3F5C47]">
                      <div className="flex items-center gap-2 font-semibold">
                        <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
                        Password updated successfully
                      </div>
                      <p className="mt-1">
                        You can now sign in to ZENVIO using your new password.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRouteChange('login')}
                      className="lux-btn-primary w-full py-2.5 text-sm"
                    >
                      Return to Login
                    </button>
                  </div>
                )}
              </div>
            )}

            {!isRecoveryRoute && (
              <>
                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-[#E2E8F0]" />
                  <span className="text-[11px] font-medium text-[#64748B]">OR</span>
                  <div className="h-px flex-1 bg-[#E2E8F0]" />
                </div>

                <button
                  type="button"
                  onClick={handleDemoLogin}
                  disabled={loading}
                  className="lux-btn-secondary flex w-full items-center justify-center gap-2 py-2.5 text-sm"
                >
                  <Sparkles className="h-4 w-4 text-[#3730A3]" />
                  Explore Pre-Seeded Demo Workspace
                </button>
                <p className="mt-2.5 text-center text-[11px] text-[#64748B]">
                  Demo credentials: <span className="font-mono">anjalikhatri@gmail.com</span> /{' '}
                  <span className="font-mono">DemoPass123!</span>
                </p>
              </>
            )}
          </div>
        </div>
      </main>

      {termsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4 backdrop-blur-[2px]">
          <div className="lux-card w-full max-w-md space-y-4 p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="font-display text-sm font-bold text-[#0F172A]">
                Terms & Workspace Privacy
              </h3>
              <button
                type="button"
                onClick={() => setTermsModalOpen(false)}
                className="text-[#64748B] hover:text-[#0F172A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs leading-relaxed text-[#64748B]">
              <p>
                Each ZENVIO account maintains isolated workspaces, calendars, media assets,
                connected social planning profiles, and analytics.
              </p>
              <p>
                Passwords are stored exclusively using salted <code className="font-mono">scrypt</code>{' '}
                hashes, and sessions use revocable HttpOnly cookies.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTermsModalOpen(false)}
                className="lux-btn-secondary px-4 py-2 text-xs"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setAcceptTerms(true);
                  setTermsModalOpen(false);
                }}
                className="lux-btn-primary px-4 py-2 text-xs"
              >
                Agree & Continue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
