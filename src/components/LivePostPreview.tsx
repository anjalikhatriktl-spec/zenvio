import {
  Heart,
  MessageCircle,
  Send,
  Bookmark,
  ThumbsUp,
  Share2,
  Repeat2,
  MoreHorizontal,
  Play,
  Globe,
} from 'lucide-react';
import type { Platform } from '../types';
import { PLATFORM_META } from '../lib/platforms';

interface LivePostPreviewProps {
  platform: Platform;
  accountName: string;
  accountHandle: string;
  title: string;
  caption: string;
  description: string;
  hashtags: string[];
  firstComment: string;
  mediaUrls: string[];
  mediaType: 'none' | 'image' | 'video' | 'mixed';
}

export function LivePostPreview({
  platform,
  accountName,
  accountHandle,
  title,
  caption,
  description,
  hashtags,
  firstComment,
  mediaUrls,
  mediaType,
}: LivePostPreviewProps) {
  const displayAuthor = accountName || 'ZENVIO Studio';
  const displayHandle = accountHandle || '@zenvio.studio';
  const hashtagText = hashtags.join(' ');
  const fullCopy = [caption, hashtagText].filter(Boolean).join('\n\n');
  const firstMedia = mediaUrls[0];
  const isVideo =
    mediaType === 'video' || (firstMedia && /\.(mp4|webm|mov|m4v)$/i.test(firstMedia));

  const MediaBox = ({ aspect = 'aspect-square' }: { aspect?: string }) => {
    if (!firstMedia) {
      return (
        <div
          className={`${aspect} flex flex-col items-center justify-center bg-[#EFECE5]/55 text-[#77736C]`}
        >
          <span className="text-xs font-medium">Media Preview Area</span>
          <span className="mt-0.5 text-[11px]">Upload or select an image/video</span>
        </div>
      );
    }
    if (isVideo) {
      return (
        <div className={`${aspect} relative bg-[#252525]`}>
          <video src={firstMedia} controls className="h-full w-full object-cover" />
        </div>
      );
    }
    return (
      <div className={`${aspect} overflow-hidden bg-[#EFECE5]/40`}>
        <img src={firstMedia} alt={title || 'Post media'} className="h-full w-full object-cover" />
      </div>
    );
  };

  return (
    <div className="lux-card bg-[#F6F4EF] p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#77736C]">
          Live {PLATFORM_META[platform].label} Preview
        </span>
        <span className="rounded-[8px] border border-[#E9E3D9] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#77736C]">
          {caption.length} / {PLATFORM_META[platform].maxChars} chars
        </span>
      </div>

      {platform === 'Instagram' && (
        <div className="lux-card mx-auto max-w-sm overflow-hidden">
          <div className="flex items-center justify-between px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E9E3D9] bg-[#EFECE5]/70 text-[10px] font-bold text-[#252525]">
                {displayAuthor.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="text-xs font-semibold text-[#252525]">
                  {displayHandle.replace(/^@/, '')}
                </div>
                <div className="text-[10px] text-[#77736C]">Scheduled Preview</div>
              </div>
            </div>
            <MoreHorizontal className="h-4 w-4 text-[#77736C]" />
          </div>
          <MediaBox aspect="aspect-square" />
          <div className="space-y-2 p-3.5">
            <div className="flex items-center justify-between text-[#252525]">
              <div className="flex items-center gap-3">
                <Heart className="h-4 w-4" />
                <MessageCircle className="h-4 w-4" />
                <Send className="h-4 w-4" />
              </div>
              <Bookmark className="h-4 w-4" />
            </div>
            <div className="text-xs leading-relaxed whitespace-pre-line text-[#252525]">
              <span className="mr-1.5 font-semibold">{displayHandle.replace(/^@/, '')}</span>
              {caption || 'Your Instagram caption will appear here...'}
              {hashtagText && <span className="mt-1.5 block text-[#A98555]">{hashtagText}</span>}
            </div>
            {firstComment && (
              <div className="border-t border-[#E9E3D9] pt-2 text-[11px] text-[#77736C]">
                <span className="font-semibold text-[#252525]">First comment:</span> {firstComment}
              </div>
            )}
          </div>
        </div>
      )}

      {platform === 'LinkedIn' && (
        <div className="lux-card mx-auto max-w-md overflow-hidden">
          <div className="flex items-start justify-between p-4 pb-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#252525] text-xs font-bold text-white">
                {displayAuthor.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="text-xs font-semibold text-[#252525]">{displayAuthor}</div>
                <div className="text-[11px] text-[#77736C]">Company Page • Just now</div>
              </div>
            </div>
            <span className="text-xs font-semibold text-[#A98555]">+ Follow</span>
          </div>
          <div className="px-4 py-2 text-xs leading-relaxed whitespace-pre-line text-[#252525]">
            {fullCopy || 'Your LinkedIn post content will appear here...'}
          </div>
          {firstMedia && <MediaBox aspect="aspect-video" />}
          <div className="grid grid-cols-4 border-t border-[#E9E3D9] px-2 py-2 text-[11px] font-medium text-[#77736C]">
            <span className="flex items-center justify-center gap-1 py-1">
              <ThumbsUp className="h-3.5 w-3.5" /> Like
            </span>
            <span className="flex items-center justify-center gap-1 py-1">
              <MessageCircle className="h-3.5 w-3.5" /> Comment
            </span>
            <span className="flex items-center justify-center gap-1 py-1">
              <Repeat2 className="h-3.5 w-3.5" /> Repost
            </span>
            <span className="flex items-center justify-center gap-1 py-1">
              <Send className="h-3.5 w-3.5" /> Send
            </span>
          </div>
        </div>
      )}

      {platform === 'X' && (
        <div className="lux-card mx-auto max-w-md p-4">
          <div className="flex gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#252525] text-xs font-bold text-white">
              {displayAuthor.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center gap-1.5 text-xs">
                <span className="font-semibold text-[#252525]">{displayAuthor}</span>
                <span className="text-[#77736C]">{displayHandle} • 1m</span>
              </div>
              <p className="text-xs leading-relaxed whitespace-pre-line text-[#252525]">
                {fullCopy || 'Your X post will appear here (280 chars recommended)...'}
              </p>
              {caption.length > 280 && (
                <p className="text-[11px] font-semibold text-[#A34B45]">
                  Exceeds standard 280-character X limit by {caption.length - 280} chars.
                </p>
              )}
              {firstMedia && (
                <div className="overflow-hidden rounded-[10px] border border-[#E9E3D9]">
                  <MediaBox aspect="aspect-video" />
                </div>
              )}
              <div className="flex items-center justify-between pt-1 text-[#77736C]">
                <MessageCircle className="h-4 w-4" />
                <Repeat2 className="h-4 w-4" />
                <Heart className="h-4 w-4" />
                <Share2 className="h-4 w-4" />
              </div>
            </div>
          </div>
        </div>
      )}

      {platform === 'Facebook' && (
        <div className="lux-card mx-auto max-w-md overflow-hidden">
          <div className="flex items-center gap-2.5 p-4 pb-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#A98555] text-xs font-bold text-white">
              {displayAuthor.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="text-xs font-semibold text-[#252525]">{displayAuthor}</div>
              <div className="flex items-center gap-1 text-[11px] text-[#77736C]">
                <span>Scheduled</span> • <Globe className="h-3 w-3" />
              </div>
            </div>
          </div>
          <div className="px-4 py-2 text-xs leading-relaxed whitespace-pre-line text-[#252525]">
            {fullCopy || 'Your Facebook update will appear here...'}
          </div>
          {firstMedia && <MediaBox aspect="aspect-video" />}
          <div className="grid grid-cols-3 border-t border-[#E9E3D9] py-2 text-xs font-medium text-[#77736C]">
            <span className="flex items-center justify-center gap-1.5">
              <ThumbsUp className="h-3.5 w-3.5" /> Like
            </span>
            <span className="flex items-center justify-center gap-1.5">
              <MessageCircle className="h-3.5 w-3.5" /> Comment
            </span>
            <span className="flex items-center justify-center gap-1.5">
              <Share2 className="h-3.5 w-3.5" /> Share
            </span>
          </div>
        </div>
      )}

      {platform === 'Pinterest' && (
        <div className="lux-card mx-auto max-w-xs overflow-hidden">
          <div className="relative">
            <MediaBox aspect="aspect-[3/4]" />
            <span className="absolute top-3 right-3 rounded-[8px] bg-[#A98555] px-3 py-1 text-xs font-semibold text-white">
              Save
            </span>
          </div>
          <div className="space-y-1.5 p-3.5">
            <div className="text-sm font-semibold text-[#252525]">{title || 'Pin Title'}</div>
            <p className="line-clamp-3 text-xs text-[#77736C]">
              {caption || description || 'Pin description & keywords appear here...'}
            </p>
            <div className="pt-1 text-[11px] font-medium text-[#77736C]">{displayAuthor}</div>
          </div>
        </div>
      )}

      {platform === 'YouTube' && (
        <div className="lux-card mx-auto max-w-md overflow-hidden">
          <div className="relative">
            <MediaBox aspect="aspect-video" />
            {!firstMedia && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="flex h-11 w-14 items-center justify-center rounded-[10px] bg-[#252525] text-white shadow-sm">
                  <Play className="h-5 w-5 fill-white" />
                </div>
              </div>
            )}
          </div>
          <div className="space-y-2 p-4">
            <div className="text-sm font-semibold text-[#252525]">
              {title || 'YouTube Video Title'}
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#A98555] text-[10px] font-bold text-white">
                  {displayAuthor.slice(0, 2).toUpperCase()}
                </div>
                <span className="text-xs font-semibold text-[#252525]">{displayAuthor}</span>
              </div>
              <span className="rounded-[8px] bg-[#252525] px-3 py-1 text-[11px] font-semibold text-white">
                Subscribe
              </span>
            </div>
            <p className="rounded-[10px] border border-[#E9E3D9] bg-[#F6F4EF] p-2.5 text-xs whitespace-pre-line text-[#77736C]">
              {caption || description || 'YouTube description & chapters appear here...'}
              {hashtagText ? `\n\n${hashtagText}` : ''}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
