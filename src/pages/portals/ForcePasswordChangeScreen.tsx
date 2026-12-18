import { useState } from 'react';
import { Eye, EyeOff, ShieldCheck, ArrowRight, LogOut } from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import { ZenvioLogo } from '../../components/ZenvioLogo';
import {
  evaluatePasswordStrength,
  PasswordStrengthMeter,
} from '../../components/PasswordStrengthMeter';

export function ForcePasswordChangeScreen({
  userEmail,
  userName,
  roleLabel,
  onLogout,
  notify,
}: {
  userEmail: string;
  userName: string;
  roleLabel: string;
  onLogout: () => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const { completeFirstLoginPasswordChange } = useAgency();

  const [currentTempPw, setCurrentTempPw] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [error, setError] = useState('');

  const strength = evaluatePasswordStrength(newPassword);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!currentTempPw) {
      setError('Enter the temporary password issued by your administrator.');
      return;
    }
    if (!strength.isAcceptable) {
      setError('New password must be at least 8 characters with letters and numbers.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirm password do not match.');
      return;
    }
    const res = await completeFirstLoginPasswordChange(currentTempPw, newPassword);
    if (!res.ok) {
      setError(res.error || 'Could not update password.');
      return;
    }
    notify('success', 'Password updated securely. Your workspace is now active.');
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-between bg-[#F8FAFC] px-4 py-8 text-[#0F172A]">
      <div />

      <div className="w-full max-w-[460px] space-y-5">
        <div className="flex flex-col items-center text-center">
          <ZenvioLogo size="lg" showTagline />
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-[5px] border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#3730A3]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>First-Login Security Step</span>
          </div>
        </div>

        <div className="lux-card space-y-4 p-6 sm:p-7">
          <div>
            <h1 className="font-display text-lg font-semibold text-[#0F172A]">
              Update Temporary Password
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
              Welcome <strong className="text-[#0F172A]">{userName}</strong> ({roleLabel}). Before accessing <span className="font-medium text-[#0F172A]">{userEmail}</span>, please replace your administrator-issued temporary password with a private password.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[6px] border border-[#EFD2D0] bg-[#FEF2F2] px-3 py-2.5 text-xs font-medium text-[#B91C1C]"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#0F172A]">
                Temporary Password
              </label>
              <div className="flex h-[44px] w-full items-center rounded-[7px] border border-[#E2E8F0] bg-[#F8FAFC] pl-3.5 pr-2 transition focus-within:border-[#3730A3] focus-within:ring-2 focus-within:ring-[#3730A3]/15">
                <input
                  type={showCurrent ? 'text' : 'password'}
                  required
                  value={currentTempPw}
                  onChange={(e) => setCurrentTempPw(e.target.value)}
                  placeholder="Enter temporary password"
                  className="h-full min-w-0 flex-1 bg-transparent text-[13.5px] leading-normal text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((v) => !v)}
                  className="ml-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] text-[#64748B] hover:bg-[#EEF2FF] hover:text-[#0F172A]"
                >
                  {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#0F172A]">
                New Private Password
              </label>
              <div className="flex h-[44px] w-full items-center rounded-[7px] border border-[#E2E8F0] bg-[#F8FAFC] pl-3.5 pr-2 transition focus-within:border-[#3730A3] focus-within:ring-2 focus-within:ring-[#3730A3]/15">
                <input
                  type={showNew ? 'text' : 'password'}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters with letters & numbers"
                  className="h-full min-w-0 flex-1 bg-transparent text-[13.5px] leading-normal text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  className="ml-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] text-[#64748B] hover:bg-[#EEF2FF] hover:text-[#0F172A]"
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="mt-2">
                <PasswordStrengthMeter password={newPassword} />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#0F172A]">
                Confirm New Password
              </label>
              <input
                type={showNew ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="h-[44px] w-full rounded-[7px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-[13.5px] leading-normal text-[#0F172A] placeholder:text-[#94A3B8] transition focus:border-[#3730A3] focus:ring-2 focus:ring-[#3730A3]/15 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="lux-btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-xs font-medium"
            >
              <span>Save Password &amp; Enter Dashboard</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>

          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center justify-center gap-1.5 rounded-[6px] border border-[#E2E8F0] py-2 text-xs font-medium text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
          >
            <LogOut className="h-3.5 w-3.5" /> Cancel &amp; Return to Sign In
          </button>
        </div>
      </div>

      <footer className="mt-6 text-center text-[11px] text-[#64748B]">
        <span className="font-display font-semibold tracking-[0.14em] text-[#0F172A]">ZENVIO</span>{' '}
        • Mandatory Security Enforcement (Mock Prototype)
      </footer>
    </div>
  );
}
