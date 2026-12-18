import { useEffect, useMemo, useState } from 'react';
import {
  Upload,
  Hash,
  Sparkles,
  Calendar,
  Clock,
  Image as ImageIcon,
  X,
  FolderOpen,
  Info,
  Bold,
  Italic,
  Smile,
  Link2,
  AtSign,
  AlertTriangle,
  Copy,
  Bookmark,
  MapPin,
  Globe2,
  Check,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  PLATFORMS,
  CONTENT_CATEGORIES,
  CONTENT_FORMATS,
  PLATFORM_META,
} from '../lib/platforms';
import { LivePostPreview } from '../components/LivePostPreview';
import type {
  AIResult,
  Campaign,
  ContentFormat,
  Hashtag,
  HashtagGroup,
  MediaAsset,
  Platform,
  Post,
  PostStatus,
  SocialAccount,
} from '../types';

const QUICK_EMOJIS = ['✨', '🚀', '📌', '💡', '🎯', '🔥', '👇', '✅', '🎥', '📈', '💬', '👏'];
const TIMEZONES = ['Asia/Kolkata', 'UTC', 'America/New_York', 'Europe/London', 'Asia/Dubai', 'Asia/Singapore'];

interface CreatePostPageProps {
  initialPost?: Post | null;
  initialDate?: string;
  prefillAI?: {
    platform?: Platform;
    caption?: string;
    hashtags?: string[];
    title?: string;
    mediaUrls?: string[];
    mediaType?: 'none' | 'image' | 'video' | 'mixed';
  } | null;
  onSaved: (post: Post) => void;
  onCancelEdit?: () => void;
  onOpenAIGenerator: () => void;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function CreatePostPage({
  initialPost,
  initialDate,
  prefillAI,
  onSaved,
  onCancelEdit,
  onOpenAIGenerator,
  notify,
}: CreatePostPageProps) {
  const [title, setTitle] = useState(initialPost?.title || prefillAI?.title || '');
  const [caption, setCaption] = useState(initialPost?.caption || prefillAI?.caption || '');
  const [description, setDescription] = useState(initialPost?.description || '');
  const [platform, setPlatform] = useState<Platform>(
    initialPost?.platform || prefillAI?.platform || 'Instagram'
  );
  const [contentFormat, setContentFormat] = useState<ContentFormat>(
    (initialPost?.contentFormat as ContentFormat) || 'Single Image'
  );
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>(
    initialPost?.targetAccounts?.length
      ? initialPost.targetAccounts
      : initialPost?.socialAccountId
        ? [initialPost.socialAccountId]
        : []
  );
  const [platformCaptions, setPlatformCaptions] = useState<Record<string, string>>(
    initialPost?.platformCaptions || {}
  );
  const [activeCaptionTab, setActiveCaptionTab] = useState<Platform>(
    initialPost?.platform || prefillAI?.platform || 'Instagram'
  );
  const [scheduledDate, setScheduledDate] = useState(
    initialPost?.scheduledDate || initialDate || new Date().toISOString().slice(0, 10)
  );
  const [scheduledTime, setScheduledTime] = useState(initialPost?.scheduledTime || '10:30');
  const [timezone, setTimezone] = useState(initialPost?.timezone || 'Asia/Kolkata');
  const [category, setCategory] = useState(initialPost?.category || 'Educational');
  const [campaignId, setCampaignId] = useState(initialPost?.campaignId || '');
  const [linkUrl, setLinkUrl] = useState(initialPost?.linkUrl || '');
  const [location, setLocation] = useState(initialPost?.location || '');
  const [thumbnailUrl, setThumbnailUrl] = useState(initialPost?.thumbnailUrl || '');
  const [firstComment, setFirstComment] = useState(initialPost?.firstComment || '');
  const [hashtags, setHashtags] = useState<string[]>(
    initialPost?.hashtags || prefillAI?.hashtags || []
  );
  const [tagInput, setTagInput] = useState('');
  const [mediaUrls, setMediaUrls] = useState<string[]>(
    initialPost?.mediaUrls || prefillAI?.mediaUrls || []
  );
  const [mediaType, setMediaType] = useState<'none' | 'image' | 'video' | 'mixed'>(
    initialPost?.mediaType || prefillAI?.mediaType || 'none'
  );

  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [hashtagGroups, setHashtagGroups] = useState<HashtagGroup[]>([]);
  const [savedHashtags, setSavedHashtags] = useState<Hashtag[]>([]);
  const [mediaLibrary, setMediaLibrary] = useState<MediaAsset[]>([]);
  const [templates, setTemplates] = useState<Post[]>([]);

  const [showEmoji, setShowEmoji] = useState(false);
  const [showHashtagPicker, setShowHashtagPicker] = useState(false);
  const [showMediaPicker, setShowMediaPicker] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [generatingVariations, setGeneratingVariations] = useState(false);

  useEffect(() => {
    Promise.all([
      apiRequest<{ accounts: SocialAccount[] }>('/api/accounts'),
      apiRequest<{ groups: HashtagGroup[]; hashtags: Hashtag[] }>('/api/hashtags'),
      apiRequest<{ assets: MediaAsset[] }>('/api/media'),
      apiRequest<{ campaigns: Campaign[] }>('/api/campaigns'),
      apiRequest<{ posts: Post[] }>('/api/posts?templatesOnly=true'),
    ])
      .then(([accRes, hashRes, mediaRes, campRes, tplRes]) => {
        setAccounts(accRes.accounts);
        setHashtagGroups(hashRes.groups);
        setSavedHashtags(hashRes.hashtags);
        setMediaLibrary(mediaRes.assets);
        setCampaigns(campRes.campaigns);
        setTemplates(tplRes.posts);
      })
      .catch(() => {});
  }, []);

  function toggleAccount(acc: SocialAccount) {
    setSelectedAccountIds((prev) => {
      const exists = prev.includes(acc.id);
      const next = exists ? prev.filter((id) => id !== acc.id) : [...prev, acc.id];
      return next;
    });
    setPlatform(acc.platform);
    setActiveCaptionTab(acc.platform);
  }

  const selectedAccounts = accounts.filter((a) => selectedAccountIds.includes(a.id));
  const selectedPlatforms = useMemo(() => {
    const set = new Set<Platform>([platform]);
    selectedAccounts.forEach((a) => set.add(a.platform));
    return Array.from(set);
  }, [platform, selectedAccounts]);

  const currentTabCaption = platformCaptions[activeCaptionTab] ?? caption;

  function setActiveTabCaption(val: string) {
    if (activeCaptionTab === platform && Object.keys(platformCaptions).length === 0) {
      setCaption(val);
    } else {
      setPlatformCaptions((prev) => ({ ...prev, [activeCaptionTab]: val }));
      if (activeCaptionTab === platform) setCaption(val);
    }
  }

  function appendToCaption(snippet: string) {
    setActiveTabCaption(`${currentTabCaption}${snippet}`);
  }

  function applyFormatting(kind: 'bold' | 'italic' | 'link' | 'mention') {
    if (kind === 'bold') appendToCaption(' **highlight**');
    else if (kind === 'italic') appendToCaption(' _emphasis_');
    else if (kind === 'mention') appendToCaption(' @partner');
    else if (kind === 'link') {
      const url = linkUrl.trim() || 'https://zenvio.app';
      appendToCaption(` ${url}`);
    }
  }

  // Platform validation warnings
  const validationWarnings = useMemo(() => {
    const warnings: string[] = [];
    selectedPlatforms.forEach((p) => {
      const text = platformCaptions[p] ?? caption;
      const limit = PLATFORM_META[p].maxChars;
      if (text.length > limit) {
        warnings.push(`${p}: Caption exceeds ${limit}-character limit (${text.length} chars).`);
      }
      if ((p === 'TikTok' || p === 'YouTube') && mediaType !== 'video') {
        warnings.push(`${p}: Typically requires a video asset attached before publishing.`);
      }
      if (p === 'Pinterest' && mediaUrls.length === 0) {
        warnings.push('Pinterest: Pin posts require at least one image or video asset.');
      }
    });
    return warnings;
  }, [selectedPlatforms, platformCaptions, caption, mediaType, mediaUrls]);

  async function handleGenerateVariations() {
    if (!caption.trim() && !title.trim()) {
      notify('error', 'Write a base caption or title first.');
      return;
    }
    setGeneratingVariations(true);
    try {
      const nextMap: Record<string, string> = { ...platformCaptions };
      for (const p of selectedPlatforms) {
        const res = await apiRequest<{ result: AIResult }>('/api/ai/generate', {
          method: 'POST',
          body: JSON.stringify({
            mode: 'repurpose',
            contentType: `${p} Post`,
            businessName: 'ZENVIO Studio',
            industry: category,
            targetAudience: 'Brand Audience',
            platform: p,
            topic: title || caption.slice(0, 80),
            sourceContent: caption || title,
            repurposeTarget: `${p} ${contentFormat}`,
            tone: 'Professional',
            language: 'English',
          }),
        });
        nextMap[p] = res.result.content;
      }
      setPlatformCaptions(nextMap);
      notify('success', `Generated tailored captions for ${selectedPlatforms.length} platform(s).`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to generate variations.');
    } finally {
      setGeneratingVariations(false);
    }
  }

  function addHashtag(raw: string) {
    const clean = raw.trim().replace(/\s+/g, '');
    if (!clean) return;
    const formatted = clean.startsWith('#') ? clean : `#${clean}`;
    if (!hashtags.includes(formatted)) setHashtags((prev) => [...prev, formatted]);
    setTagInput('');
  }

  function applyHashtagGroup(groupId: string) {
    const groupTags = savedHashtags.filter((h) => h.group_id === groupId).map((h) => h.tag);
    setHashtags((prev) => Array.from(new Set([...prev, ...groupTags])));
    notify('success', `Added ${groupTags.length} hashtags from group.`);
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>, asThumb = false) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('folder', 'Post Uploads');
      const res = await apiRequest<{ asset: MediaAsset }>('/api/media/upload', {
        method: 'POST',
        body: fd,
      });
      if (asThumb) {
        setThumbnailUrl(res.asset.url);
      } else {
        setMediaUrls((prev) => [...prev, res.asset.url]);
        setMediaType(res.asset.media_kind === 'video' ? 'video' : 'image');
      }
      setMediaLibrary((prev) => [res.asset, ...prev]);
      notify('success', `Uploaded ${res.asset.original_name}`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Media upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function submitPost(targetStatus: PostStatus, saveAsTemplate = false) {
    if (!title.trim()) {
      notify('error', 'Please enter a Post Title.');
      return;
    }
    if (targetStatus === 'Scheduled' && !scheduledDate) {
      notify('error', 'Please select a Publishing Date to schedule.');
      return;
    }

    setSaving(true);
    try {
      const primaryAccount = selectedAccounts[0]?.id || null;
      const payload = {
        title: title.trim(),
        caption: caption || currentTabCaption,
        description,
        platform,
        socialAccountId: primaryAccount,
        status: targetStatus,
        category,
        hashtags,
        firstComment,
        mediaUrls,
        mediaType,
        scheduledDate: targetStatus === 'Draft' && !scheduledDate ? '' : scheduledDate,
        scheduledTime,
        contentFormat,
        campaignId,
        linkUrl,
        location,
        thumbnailUrl,
        timezone,
        targetAccounts: selectedAccountIds,
        platformCaptions,
        isTemplate: saveAsTemplate,
      };

      const res = initialPost
        ? await apiRequest<{ post: Post }>(`/api/posts/${initialPost.id}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : await apiRequest<{ post: Post }>('/api/posts', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      if (saveAsTemplate) {
        notify('success', `Saved "${res.post.title}" as reusable template.`);
      } else if (targetStatus === 'Published') {
        notify(
          'info',
          `Recorded "${res.post.title}" internally. Connect platform OAuth in Social Accounts for live external API publishing.`
        );
      } else {
        notify('success', `Saved "${res.post.title}" (${targetStatus})`);
      }
      onSaved(res.post);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save post.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDuplicateCurrent() {
    if (!initialPost) {
      notify('info', 'Save the post first, or click Schedule/Draft.');
      return;
    }
    try {
      const res = await apiRequest<{ post: Post }>(`/api/posts/${initialPost.id}/duplicate`, {
        method: 'POST',
      });
      notify('success', `Duplicated "${res.post.title}"`);
      onSaved(res.post);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Duplicate failed.');
    }
  }

  const previewAccount =
    selectedAccounts.find((a) => a.platform === activeCaptionTab) ||
    accounts.find((a) => a.platform === activeCaptionTab);

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Left Multi-Platform Composer */}
      <div className="lux-card space-y-5 p-6 xl:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              {initialPost ? 'Edit Multi-Platform Post' : 'Multi-Platform Post Composer'}
            </h2>
            <p className="text-xs text-[#64748B]">
              Select multiple accounts, customize platform captions, and validate before scheduling.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {templates.length > 0 && (
              <select
                onChange={(e) => {
                  const tpl = templates.find((t) => t.id === e.target.value);
                  if (tpl) {
                    setTitle(`${tpl.title} (From Template)`);
                    setCaption(tpl.caption);
                    setHashtags(tpl.hashtags);
                    setCategory(tpl.category);
                    notify('info', `Loaded template "${tpl.title}"`);
                  }
                }}
                defaultValue=""
                className="lux-input px-2.5 py-1.5 text-xs"
              >
                <option value="" disabled>
                  Load Template...
                </option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={onOpenAIGenerator}
              className="lux-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#3730A3]" />
              AI Studio
            </button>
            {onCancelEdit && (
              <button type="button" onClick={onCancelEdit} className="lux-btn-secondary px-3 py-1.5 text-xs">
                Cancel
              </button>
            )}
          </div>
        </div>

        {/* Multi-Account Selector */}
        <div>
          <label className="mb-2 block text-xs font-semibold text-[#0F172A]">
            1. Select Target Social Accounts ({selectedAccountIds.length} selected)
          </label>
          <div className="flex flex-wrap gap-2">
            {accounts.map((acc) => {
              const checked = selectedAccountIds.includes(acc.id);
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => toggleAccount(acc)}
                  className={`inline-flex items-center gap-2 rounded-[10px] border px-3 py-1.5 text-xs font-medium transition ${
                    checked
                      ? 'border-[#3730A3] bg-[#F1F5F9]/80 text-[#0F172A]'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  <span className="font-semibold">{acc.platform}</span>
                  <span>{acc.handle}</span>
                  {checked && <Check className="h-3 w-3 text-[#3730A3]" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Primary Platform & Format */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#0F172A]">
              Primary Platform
            </label>
            <select
              value={platform}
              onChange={(e) => {
                const p = e.target.value as Platform;
                setPlatform(p);
                setActiveCaptionTab(p);
              }}
              className="lux-input w-full px-3 py-2 text-sm"
            >
              {PLATFORMS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#0F172A]">
              Content Format
            </label>
            <select
              value={contentFormat}
              onChange={(e) => setContentFormat(e.target.value as ContentFormat)}
              className="lux-input w-full px-3 py-2 text-sm"
            >
              {CONTENT_FORMATS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Title, Category, Campaign */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#0F172A]">Post Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Launch Carousel"
              className="lux-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#0F172A]">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="lux-input w-full px-3 py-2 text-sm"
            >
              {CONTENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#0F172A]">Campaign</label>
            <select
              value={campaignId}
              onChange={(e) => setCampaignId(e.target.value)}
              className="lux-input w-full px-3 py-2 text-sm"
            >
              <option value="">No Campaign</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Per-Platform Caption Customization Tabs + Rich Text Toolbar */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {selectedPlatforms.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setActiveCaptionTab(p)}
                  className={`rounded-[8px] px-2.5 py-1 text-xs font-semibold transition ${
                    activeCaptionTab === p
                      ? 'bg-[#3730A3] text-white'
                      : 'bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {p} Caption
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={generatingVariations}
              onClick={handleGenerateVariations}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#3730A3] hover:text-[#312E81]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {generatingVariations ? 'Generating...' : 'AI Platform Variations'}
            </button>
          </div>

          {/* Rich Text Toolbar */}
          <div className="relative flex flex-wrap items-center justify-between gap-2 rounded-t-[10px] border border-b-0 border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => applyFormatting('bold')}
                className="rounded p-1.5 text-[#64748B] hover:bg-[#F1F5F9]/60 hover:text-[#0F172A]"
                title="Bold emphasis"
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyFormatting('italic')}
                className="rounded p-1.5 text-[#64748B] hover:bg-[#F1F5F9]/60 hover:text-[#0F172A]"
                title="Italic emphasis"
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowEmoji((v) => !v)}
                className="rounded p-1.5 text-[#64748B] hover:bg-[#F1F5F9]/60 hover:text-[#0F172A]"
                title="Insert Emoji"
              >
                <Smile className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyFormatting('link')}
                className="rounded p-1.5 text-[#64748B] hover:bg-[#F1F5F9]/60 hover:text-[#0F172A]"
                title="Insert Link"
              >
                <Link2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyFormatting('mention')}
                className="rounded p-1.5 text-[#64748B] hover:bg-[#F1F5F9]/60 hover:text-[#0F172A]"
                title="Insert @Mention"
              >
                <AtSign className="h-3.5 w-3.5" />
              </button>
            </div>
            <span className="text-[11px] font-medium text-[#64748B]">
              {currentTabCaption.length} / {PLATFORM_META[activeCaptionTab].maxChars} chars
            </span>

            {showEmoji && (
              <div className="lux-card absolute top-9 left-2 z-20 flex flex-wrap gap-1 p-2 shadow-lg">
                {QUICK_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => {
                      appendToCaption(em);
                      setShowEmoji(false);
                    }}
                    className="rounded p-1 text-sm hover:bg-[#F8FAFC]"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}
          </div>

          <textarea
            rows={5}
            value={currentTabCaption}
            onChange={(e) => setActiveTabCaption(e.target.value)}
            placeholder={`Write your ${activeCaptionTab} caption...`}
            className="lux-input w-full rounded-t-none px-3.5 py-2.5 text-sm"
          />
          <p className="text-[11px] text-[#64748B]">{PLATFORM_META[activeCaptionTab].mediaHint}</p>
        </div>

        {/* Validation Warnings */}
        {validationWarnings.length > 0 && (
          <div className="space-y-1 rounded-[10px] border border-[#B45309]/40 bg-[#FDF9F2] p-3 text-xs text-[#312E81]">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4 text-[#3730A3]" /> Platform Validation Notices
            </div>
            {validationWarnings.map((w, i) => (
              <div key={i}>• {w}</div>
            ))}
          </div>
        )}

        {/* Description, Link, Location */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#0F172A]">Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Internal creative brief"
              className="lux-input w-full px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-medium text-[#0F172A]">
              <Link2 className="h-3 w-3 text-[#64748B]" /> Link URL
            </label>
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://..."
              className="lux-input w-full px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-medium text-[#0F172A]">
              <MapPin className="h-3 w-3 text-[#64748B]" /> Location Tag
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Mumbai, India"
              className="lux-input w-full px-3 py-2 text-xs"
            />
          </div>
        </div>

        {/* Multi-Media & Thumbnail Upload */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-medium text-[#0F172A]">
              Media Assets (Multiple Images / Video / Thumbnail)
            </label>
            <button
              type="button"
              onClick={() => setShowMediaPicker((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#3730A3]"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              Choose from Library
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:border-[#3730A3]">
              <Upload className="h-3.5 w-3.5 text-[#3730A3]" />
              {uploading ? 'Uploading...' : 'Upload Image / Video'}
              <input type="file" accept="image/*,video/*" onChange={(e) => handleFileUpload(e, false)} className="hidden" />
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#64748B] hover:text-[#0F172A]">
              <ImageIcon className="h-3.5 w-3.5 text-[#3730A3]" />
              {thumbnailUrl ? 'Change Thumbnail' : 'Add Thumbnail'}
              <input type="file" accept="image/*" onChange={(e) => handleFileUpload(e, true)} className="hidden" />
            </label>
            {mediaUrls.map((url, idx) => (
              <div
                key={url + idx}
                className="flex items-center gap-1.5 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs"
              >
                <span className="max-w-[110px] truncate">{url.split('/').pop()}</span>
                <button
                  type="button"
                  onClick={() => {
                    const next = mediaUrls.filter((_, i) => i !== idx);
                    setMediaUrls(next);
                    if (next.length === 0) setMediaType('none');
                  }}
                  className="text-[#64748B] hover:text-[#B91C1C]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          {showMediaPicker && (
            <div className="mt-3 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <div className="mb-2 flex justify-between text-xs font-semibold text-[#64748B]">
                <span>Select Media</span>
                <button type="button" onClick={() => setShowMediaPicker(false)}>
                  Close
                </button>
              </div>
              <div className="grid max-h-40 grid-cols-4 gap-2 overflow-y-auto">
                {mediaLibrary.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => {
                      setMediaUrls((prev) => [...prev, asset.url]);
                      setMediaType(asset.media_kind === 'video' ? 'video' : 'image');
                      setShowMediaPicker(false);
                    }}
                    className="overflow-hidden rounded-[8px] border border-[#E2E8F0] bg-white text-left hover:border-[#3730A3]"
                  >
                    {asset.media_kind === 'image' || asset.media_kind === 'gif' ? (
                      <img src={asset.url} alt={asset.original_name} className="h-14 w-full object-cover" />
                    ) : (
                      <div className="flex h-14 items-center justify-center bg-[#0F172A] text-[10px] text-white">
                        VIDEO
                      </div>
                    )}
                    <div className="truncate px-1 py-0.5 text-[10px] text-[#64748B]">
                      {asset.original_name}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Hashtags & First Comment */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-[#0F172A]">Hashtags</label>
            <button
              type="button"
              onClick={() => setShowHashtagPicker((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#3730A3]"
            >
              <Hash className="h-3.5 w-3.5" /> Insert Saved Group
            </button>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addHashtag(tagInput);
                }
              }}
              placeholder="Add hashtag and press Enter..."
              className="lux-input flex-1 px-3 py-1.5 text-sm"
            />
            <button type="button" onClick={() => addHashtag(tagInput)} className="lux-btn-secondary px-3 py-1.5 text-xs">
              Add
            </button>
          </div>
          {showHashtagPicker && (
            <div className="flex flex-wrap gap-1.5 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
              {hashtagGroups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => applyHashtagGroup(g.id)}
                  className="rounded-[7px] border border-[#E2E8F0] bg-white px-2 py-1 text-xs font-semibold text-[#3730A3]"
                >
                  + {g.name}
                </button>
              ))}
            </div>
          )}
          {hashtags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {hashtags.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1 rounded-[7px] border border-[#E2E8F0] bg-[#F1F5F9]/60 px-2 py-0.5 text-xs font-medium"
                >
                  {t}
                  <button type="button" onClick={() => setHashtags((p) => p.filter((x) => x !== t))}>
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
          <input
            type="text"
            value={firstComment}
            onChange={(e) => setFirstComment(e.target.value)}
            placeholder="First comment (optional)"
            className="lux-input w-full px-3 py-2 text-xs"
          />
        </div>

        {/* Date, Time & Timezone */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-medium text-[#0F172A]">
              <Calendar className="h-3.5 w-3.5 text-[#64748B]" /> Date
            </label>
            <input
              type="date"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              className="lux-input w-full px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-medium text-[#0F172A]">
              <Clock className="h-3.5 w-3.5 text-[#64748B]" /> Time
            </label>
            <input
              type="time"
              value={scheduledTime}
              onChange={(e) => setScheduledTime(e.target.value)}
              className="lux-input w-full px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-medium text-[#0F172A]">
              <Globe2 className="h-3.5 w-3.5 text-[#64748B]" /> Time Zone
            </label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="lux-input w-full px-3 py-2 text-xs"
            >
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Honest Publishing Notice */}
        <div className="flex items-start gap-2 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#64748B]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#3730A3]" />
          <span>
            <strong className="text-[#0F172A]">Publishing Integrity:</strong> Without connected
            official OAuth API tokens, scheduling &amp; &ldquo;Publish Now&rdquo; save internal
            workspace records only and never claim external delivery.
          </span>
        </div>

        {/* Complete Workflow Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => submitPost('Draft', true)}
              className="lux-btn-secondary inline-flex items-center gap-1 px-3 py-2 text-xs"
            >
              <Bookmark className="h-3.5 w-3.5 text-[#3730A3]" /> Save as Template
            </button>
            {initialPost && (
              <button
                type="button"
                onClick={handleDuplicateCurrent}
                className="lux-btn-secondary inline-flex items-center gap-1 px-3 py-2 text-xs"
              >
                <Copy className="h-3.5 w-3.5" /> Duplicate
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => submitPost('Draft')}
              className="lux-btn-secondary px-3.5 py-2 text-xs"
            >
              Save Draft
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => submitPost('In Review')}
              className="lux-btn-secondary px-3.5 py-2 text-xs text-[#312E81]"
            >
              Submit for Approval
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => submitPost('Scheduled')}
              className="lux-btn-primary px-4 py-2 text-xs"
            >
              {saving ? 'Saving...' : 'Approve & Schedule'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => submitPost('Published')}
              className="rounded-[10px] bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#52705A]"
            >
              Publish Now
            </button>
          </div>
        </div>
      </div>

      {/* Right Live Preview Column */}
      <div className="xl:col-span-5">
        <div className="sticky top-4">
          <LivePostPreview
            platform={activeCaptionTab}
            accountName={previewAccount?.account_name || 'ZENVIO Studio'}
            accountHandle={previewAccount?.handle || '@zenvio.studio'}
            title={title}
            caption={currentTabCaption}
            description={description}
            hashtags={hashtags}
            firstComment={firstComment}
            mediaUrls={mediaUrls}
            mediaType={mediaType}
          />
        </div>
      </div>
    </div>
  );
}
