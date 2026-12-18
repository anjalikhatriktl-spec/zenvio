import type { ContentFormat, Platform, PostStatus } from '../types';

export const PLATFORMS: Platform[] = [
  'Instagram',
  'Facebook',
  'LinkedIn',
  'YouTube',
  'TikTok',
  'Pinterest',
  'X',
  'Threads',
];

export const POST_STATUSES: PostStatus[] = [
  'Idea',
  'Draft',
  'In Review',
  'Revision Required',
  'Approved',
  'Scheduled',
  'Published',
  'Rejected',
];

export const CONTENT_FORMATS: ContentFormat[] = [
  'Single Image',
  'Carousel',
  'Video',
  'Reel',
  'Story',
  'Short Video',
  'Text Post',
  'Link Post',
  'Poll',
  'YouTube Video',
];

export const CONTENT_CATEGORIES = [
  'Educational',
  'Promotional',
  'Entertaining',
  'Informational',
  'Testimonials',
  'Behind the Scenes',
  'Product Showcase',
  'Festival Posts',
  'Reels',
  'Stories',
];

export const PLATFORM_META: Record<
  Platform,
  {
    label: string;
    color: string;
    badge: string;
    maxChars: number;
    mediaHint: string;
  }
> = {
  Instagram: {
    label: 'Instagram',
    color: '#B08D57',
    badge: 'bg-[#EAE4D9] text-[#292824] border border-[#E8E3DA]',
    maxChars: 2200,
    mediaHint: 'Recommended: Image, Carousel, or Reel (MP4/MOV)',
  },
  Facebook: {
    label: 'Facebook',
    color: '#6685A8',
    badge: 'bg-[#EAE4D9] text-[#292824] border border-[#E8E3DA]',
    maxChars: 63206,
    mediaHint: 'Supports text, links, images, and videos',
  },
  LinkedIn: {
    label: 'LinkedIn',
    color: '#648C80',
    badge: 'bg-[#EAE4D9] text-[#292824] border border-[#E8E3DA]',
    maxChars: 3000,
    mediaHint: 'Supports text, carousels/documents, links, and videos',
  },
  YouTube: {
    label: 'YouTube',
    color: '#967448',
    badge: 'bg-[#EAE4D9] text-[#292824] border border-[#E8E3DA]',
    maxChars: 5000,
    mediaHint: 'Requires video file (16:9 or 9:16 Short) + thumbnail recommended',
  },
  TikTok: {
    label: 'TikTok',
    color: '#292824',
    badge: 'bg-[#292824] text-[#FCFBF8]',
    maxChars: 2200,
    mediaHint: 'Requires vertical 9:16 short video (MP4/WEBM)',
  },
  Pinterest: {
    label: 'Pinterest',
    color: '#BD7770',
    badge: 'bg-[#EAE4D9] text-[#292824] border border-[#E8E3DA]',
    maxChars: 500,
    mediaHint: 'Requires vertical 2:3 image or video Pin',
  },
  X: {
    label: 'X (Twitter)',
    color: '#292824',
    badge: 'bg-[#292824] text-[#FCFBF8]',
    maxChars: 280,
    mediaHint: 'Strict 280-char standard post limit; supports images, GIFs, polls',
  },
  Threads: {
    label: 'Threads',
    color: '#77746D',
    badge: 'bg-[#EAE4D9] text-[#292824] border border-[#E8E3DA]',
    maxChars: 500,
    mediaHint: '500-char limit; supports text, images, and short clips',
  },
};

export const STATUS_META: Record<
  PostStatus,
  {
    hex: string;
    bg: string;
    text: string;
    dot: string;
    border: string;
    calendarBg: string;
    calendarBorder: string;
  }
> = {
  Idea: {
    hex: '#77746D',
    bg: 'bg-[#F7F5F0]',
    text: 'text-[#77746D]',
    dot: 'bg-[#77746D]',
    border: 'border-[#E8E3DA]',
    calendarBg: '#FCFBF8',
    calendarBorder: '#B08D57',
  },
  Draft: {
    hex: '#89867F',
    bg: 'bg-[#89867F]/12',
    text: 'text-[#77746D]',
    dot: 'bg-[#89867F]',
    border: 'border-[#89867F]/25',
    calendarBg: '#F7F5F0',
    calendarBorder: '#89867F',
  },
  'In Review': {
    hex: '#C19551',
    bg: 'bg-[#C19551]/14',
    text: 'text-[#967448]',
    dot: 'bg-[#C19551]',
    border: 'border-[#C19551]/30',
    calendarBg: '#FDF9F2',
    calendarBorder: '#C19551',
  },
  'Revision Required': {
    hex: '#C19551',
    bg: 'bg-[#C19551]/18',
    text: 'text-[#876233]',
    dot: 'bg-[#B08D57]',
    border: 'border-[#C19551]/40',
    calendarBg: '#FDF6EA',
    calendarBorder: '#B08D57',
  },
  Approved: {
    hex: '#648C80',
    bg: 'bg-[#648C80]/14',
    text: 'text-[#4B6E64]',
    dot: 'bg-[#648C80]',
    border: 'border-[#648C80]/30',
    calendarBg: '#F4F8F6',
    calendarBorder: '#648C80',
  },
  Scheduled: {
    hex: '#6685A8',
    bg: 'bg-[#6685A8]/14',
    text: 'text-[#4D6989]',
    dot: 'bg-[#6685A8]',
    border: 'border-[#6685A8]/30',
    calendarBg: '#F4F7FA',
    calendarBorder: '#6685A8',
  },
  Published: {
    hex: '#63866C',
    bg: 'bg-[#63866C]/14',
    text: 'text-[#4A6952]',
    dot: 'bg-[#63866C]',
    border: 'border-[#63866C]/30',
    calendarBg: '#F4F8F5',
    calendarBorder: '#63866C',
  },
  Rejected: {
    hex: '#BD7770',
    bg: 'bg-[#BD7770]/14',
    text: 'text-[#9A5750]',
    dot: 'bg-[#BD7770]',
    border: 'border-[#BD7770]/35',
    calendarBg: '#FBF4F3',
    calendarBorder: '#BD7770',
  },
};
