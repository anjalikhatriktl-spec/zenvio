import type { Platform } from '../types';
import { PLATFORM_META } from '../lib/platforms';

interface Props {
  platform: Platform;
  size?: 'sm' | 'md' | 'lg';
}

export function PlatformIcon({ platform, size = 'md' }: Props) {
  const dim =
    size === 'sm'
      ? 'w-6 h-6 text-[10px]'
      : size === 'lg'
        ? 'w-9 h-9 text-xs'
        : 'w-7 h-7 text-[11px]';
  const meta = PLATFORM_META[platform] || PLATFORM_META.Instagram;

  const glyphs: Record<Platform, string> = {
    Instagram: 'IG',
    Facebook: 'FB',
    LinkedIn: 'in',
    YouTube: '▶',
    TikTok: 'TT',
    Pinterest: 'P',
    X: '𝕏',
    Threads: '@',
  };

  return (
    <span
      className={`${dim} ${meta.badge} inline-flex shrink-0 items-center justify-center rounded-[8px] font-medium tracking-tight`}
      title={meta.label}
    >
      {glyphs[platform]}
    </span>
  );
}
