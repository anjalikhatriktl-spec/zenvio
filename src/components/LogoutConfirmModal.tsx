import { LogOut, X } from 'lucide-react';

interface LogoutConfirmModalProps {
  open: boolean;
  loading?: boolean;
  userEmail?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function LogoutConfirmModal({
  open,
  loading = false,
  userEmail,
  onCancel,
  onConfirm,
}: LogoutConfirmModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4 backdrop-blur-[2px]"
      onClick={() => {
        if (!loading) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="logout-confirm-title"
        className="lux-card w-full max-w-sm space-y-4 p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F1F5F9]/70 text-[#3730A3]">
              <LogOut className="h-4 w-4 stroke-[1.75]" />
            </div>
            <div>
              <h3
                id="logout-confirm-title"
                className="font-display text-base font-bold text-[#0F172A]"
              >
                Are you sure you want to log out?
              </h3>
              {userEmail && (
                <p className="mt-0.5 text-xs text-[#64748B]">Signed in as {userEmail}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            aria-label="Close modal"
            className="rounded-lg p-1 text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-[#64748B]">
          Your active session will be terminated securely and you will return to the Sign In page.
        </p>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="lux-btn-secondary px-4 py-2 text-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#3E3C36] disabled:opacity-60"
          >
            <LogOut className="h-3.5 w-3.5" />
            {loading ? 'Logging out...' : 'Logout'}
          </button>
        </div>
      </div>
    </div>
  );
}
