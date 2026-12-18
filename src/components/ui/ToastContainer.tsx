import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed right-4 bottom-4 z-50 flex max-w-sm flex-col gap-2">
      {toasts.map((t) => {
        const style =
          t.type === 'error'
            ? 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
            : 'border-[#E2E8F0] bg-white text-[#0F172A]';
        const Icon =
          t.type === 'success' ? CheckCircle2 : t.type === 'error' ? AlertCircle : Info;
        const iconColor =
          t.type === 'success'
            ? 'text-[#15803D]'
            : t.type === 'error'
              ? 'text-[#B91C1C]'
              : 'text-[#3730A3]';

        return (
          <div
            key={t.id}
            className={`flex items-start gap-3 rounded-[8px] border px-4 py-3 shadow-md transition-all ${style}`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
            <p className="flex-1 text-xs font-medium">{t.message}</p>
            <button
              onClick={() => onDismiss(t.id)}
              className="text-[#64748B] hover:text-[#0F172A]"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
