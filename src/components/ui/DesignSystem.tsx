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
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
      <div className="min-w-0">
        {meta && (
          <div className="mb-0.5 text-[11px] font-medium text-[#64748B]">{meta}</div>
        )}
        <h2 className="font-display text-[18px] font-semibold tracking-tight text-[#0F172A]">
          {title}
        </h2>
        {subtitle && <p className="mt-0.5 text-xs text-[#64748B]">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

type BadgeTone = 'success' | 'warning' | 'error' | 'bronze' | 'neutral' | 'info';

const TONE_MAP: Record<BadgeTone, string> = {
  success: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]',
  warning: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  error: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  bronze: 'bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE]',
  info: 'bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE]',
  neutral: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]',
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
      className={`inline-flex items-center gap-1 uppercase transition-colors hover:text-[#0F172A] ${
        active ? 'text-[#0F172A]' : 'text-[#64748B]'
      }`}
    >
      <span>{label}</span>
      <ArrowUpDown className={`h-3 w-3 ${active ? 'text-[#3730A3]' : 'opacity-60'}`} />
      {active && <span className="text-[9px] text-[#3730A3]">{direction === 'asc' ? '↑' : '↓'}</span>}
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
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs text-[#64748B]">
      <span className="tabular-nums">
        Showing <strong className="font-medium text-[#0F172A]">{start}–{end}</strong> of{' '}
        <strong className="font-medium text-[#0F172A]">{totalItems}</strong>
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="inline-flex items-center gap-1 rounded-[5px] border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-45"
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
          className="inline-flex items-center gap-1 rounded-[5px] border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-45"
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
    <div className="flex flex-col items-center justify-center rounded-[8px] border border-dashed border-[#E2E8F0] bg-[#F8FAFC] px-6 py-10 text-center">
      {icon && (
        <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-[6px] border border-[#E2E8F0] bg-white text-[#3730A3]">
          {icon}
        </div>
      )}
      <div className="font-display text-sm font-semibold text-[#0F172A]">{title}</div>
      <p className="mt-1 max-w-sm text-xs text-[#64748B]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
