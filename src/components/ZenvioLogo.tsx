interface ZenvioLogoProps {
  collapsed?: boolean;
  showTagline?: boolean;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function ZenvioLogo({
  collapsed = false,
  showTagline = false,
  subtitle,
  size = 'md',
}: ZenvioLogoProps) {
  const iconBox =
    size === 'lg'
      ? 'h-9 w-9 rounded-[8px]'
      : size === 'sm'
        ? 'h-7 w-7 rounded-[6px]'
        : 'h-8 w-8 rounded-[7px]';

  const svgSize = size === 'lg' ? 'h-5 w-5' : size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';
  const wordmarkText =
    size === 'lg'
      ? 'text-[18px] tracking-[0.16em]'
      : size === 'sm'
        ? 'text-[13px] tracking-[0.12em]'
        : 'text-[15px] tracking-[0.14em]';

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <div
        className={`${iconBox} relative flex shrink-0 items-center justify-center bg-[#0F172A] text-white`}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={svgSize}
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M6.5 7.5H17.5L6.5 16.5H17.5"
            stroke="#818CF8"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {!collapsed && (
        <div className="min-w-0">
          <div className={`truncate font-display font-bold uppercase text-[#0F172A] ${wordmarkText}`}>
            ZENVIO
          </div>
          {showTagline ? (
            <div className="truncate text-[10px] font-medium tracking-wide text-[#64748B]">
              One Platform. Total Control.
            </div>
          ) : subtitle ? (
            <div className="truncate text-[10px] font-medium text-[#64748B]">{subtitle}</div>
          ) : null}
        </div>
      )}
    </div>
  );
}
