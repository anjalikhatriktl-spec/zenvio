import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Delete',
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#252525]/40 p-4 backdrop-blur-[1px]">
      <div className="lux-card w-full max-w-md p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[7px] bg-[#FAF1F0] text-[#A34B45]">
              <AlertTriangle className="h-4.5 w-4.5 stroke-[1.75]" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#252525]">{title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#77736C]">{description}</p>
            </div>
          </div>
          <button
            onClick={onCancel}
            className="rounded-md p-1 text-[#77736C] hover:bg-[#EFECE5] hover:text-[#252525]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="lux-btn-secondary px-4 py-2 text-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="rounded-[6px] bg-[#A34B45] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#893A35] disabled:opacity-50"
          >
            {loading ? 'Deleting...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
