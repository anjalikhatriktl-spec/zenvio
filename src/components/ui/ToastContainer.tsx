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
            ? 'border-[#E7C9C6] bg-[#FAF1F0] text-[#A34B45]'
            : 'border-[#E9E3D9] bg-white text-[#252525]';
        const Icon =
          t.type === 'success' ? CheckCircle2 : t.type === 'error' ? AlertCircle : Info;
        const iconColor =
          t.type === 'success'
            ? 'text-[#3D6B4F]'
            : t.type === 'error'
              ? 'text-[#A34B45]'
              : 'text-[#A98555]';

        return (
          <div
            key={t.id}
            className={`flex items-start gap-3 rounded-[8px] border px-4 py-3 shadow-md transition-all ${style}`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
            <p className="flex-1 text-xs font-medium">{t.message}</p>
            <button
              onClick={() => onDismiss(t.id)}
              className="text-[#77736C] hover:text-[#252525]"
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
