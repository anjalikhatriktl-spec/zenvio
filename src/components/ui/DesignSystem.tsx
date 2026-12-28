import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight, ArrowUpDown } from 'lucide-react';

export function PageHeader({
  title,
  subtitle,
  meta,
  actions,
}: {
  title: string;
  subtitle?: string;
  meta?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E9E3D9] pb-4">
      <div className="min-w-0">
        {meta && (
          <div className="mb-0.5 text-[11px] font-medium text-[#77736C]">{meta}</div>
        )}
        <h2 className="font-display text-[18px] font-medium tracking-tight text-[#252525]">
          {title}
        </h2>
        {subtitle && <p className="mt-0.5 text-xs text-[#77736C]">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

type BadgeTone = 'success' | 'warning' | 'error' | 'bronze' | 'neutral' | 'info';

const TONE_MAP: Record<BadgeTone, string> = {
  success: 'bg-[#F1F6F2] text-[#3D6B4F] border-[#C7DBC9]',
  warning: 'bg-[#FBF7EE] text-[#9E6E2E] border-[#EAD8B8]',
  error: 'bg-[#FAF1F0] text-[#A34B45] border-[#E7C9C6]',
  bronze: 'bg-[#F5F0E7] text-[#8A6A3E] border-[#DFD1BA]',
  info: 'bg-[#F5F0E7] text-[#8A6A3E] border-[#DFD1BA]',
  neutral: 'bg-[#F3EFE8] text-[#66615A] border-[#E9E3D9]',
};

function inferStatusTone(status: string): BadgeTone {
  const s = status.toLowerCase();
  if (
    s.includes('paid') ||
    s.includes('completed') ||
    s.includes('approved') ||
    s.includes('published') ||
    s.includes('accepted') ||
    s === 'connected' ||
    s === 'active' ||
    s === 'active retainer' ||
    s === 'enabled'
  ) {
    return 'success';
  }
  if (
    s.includes('overdue') ||
    s.includes('rejected') ||
    s.includes('urgent') ||
    s.includes('revoked') ||
    s.includes('expired') ||
    s.includes('deactivated')
  ) {
    return 'error';
  }
  if (
    s.includes('pending') ||
    s.includes('review') ||
    s.includes('changes') ||
    s.includes('high') ||
    s.includes('paused') ||
    s.includes('suspended')
  ) {
    return 'warning';
  }
  if (s.includes('scheduled') || s.includes('planning') || s.includes('in progress')) {
    return 'info';
  }
  if (s.includes('expansion') || s.includes('onboarding')) {
    return 'bronze';
  }
  return 'neutral';
}

export function StatusBadge({
  label,
  tone,
}: {
  label: string;
  tone?: BadgeTone;
}) {
  const resolved = tone || inferStatusTone(label);
  return (
    <span
      className={`inline-flex items-center rounded-[5px] border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${TONE_MAP[resolved]}`}
    >
      {label}
    </span>
  );
}

export function SortHeader({
  label,
  active,
  direction,
  onClick,
}: {
  label: string;
  active: boolean;
  direction: 'asc' | 'desc';
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1 uppercase transition-colors hover:text-[#252525] ${
        active ? 'text-[#252525]' : 'text-[#77736C]'
      }`}
    >
      <span>{label}</span>
      <ArrowUpDown className={`h-3 w-3 ${active ? 'text-[#A98555]' : 'opacity-60'}`} />
      {active && <span className="text-[9px] text-[#A98555]">{direction === 'asc' ? '↑' : '↓'}</span>}
    </button>
  );
}

export function PaginationBar({
  totalItems,
  page,
  pageSize,
  onPageChange,
}: {
  totalItems: number;
  page: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E9E3D9] bg-[#FAF8F4] px-4 py-2.5 text-xs text-[#77736C]">
      <span className="tabular-nums">
        Showing <strong className="font-medium text-[#252525]">{start}–{end}</strong> of{' '}
        <strong className="font-medium text-[#252525]">{totalItems}</strong>
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="inline-flex items-center gap-1 rounded-[5px] border border-[#E9E3D9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#252525] hover:bg-[#FAF8F4] disabled:opacity-45"
        >
          <ChevronLeft className="h-3 w-3" /> Prev
        </button>
        <span className="px-2 text-[11px] tabular-nums">
          Page {safePage} of {totalPages}
        </span>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          className="inline-flex items-center gap-1 rounded-[5px] border border-[#E9E3D9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#252525] hover:bg-[#FAF8F4] disabled:opacity-45"
        >
          Next <ChevronRight className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[8px] border border-dashed border-[#E9E3D9] bg-[#FAF8F4] px-6 py-10 text-center">
      {icon && (
        <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-[6px] border border-[#E9E3D9] bg-white text-[#A98555]">
          {icon}
        </div>
      )}
      <div className="font-display text-sm font-medium text-[#252525]">{title}</div>
      <p className="mt-1 max-w-sm text-xs text-[#77736C]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
