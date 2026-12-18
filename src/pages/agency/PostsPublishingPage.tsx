import { useEffect, useState } from 'react';
import {
  Send,
  Save,
  Clock3,
  Trash2,
  Edit3,
  CheckSquare,
  Image as ImageIcon,
  Calendar,
  Copy,
  Hash,
  FileCheck2,
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import { LivePostPreview } from '../../components/LivePostPreview';
import type { Platform } from '../../types';
import type {
  AgencyContentType,
  AgencyPost,
  AgencyPostStatus,
  SocialChannel,
} from '../../types/agency';

const CHANNELS: SocialChannel[] = [
  'Instagram',
  'Facebook',
  'LinkedIn',
  'YouTube',
  'Twitter/X',
  'Threads',
  'Pinterest',
  'TikTok',
];

const CONTENT_TYPES: AgencyContentType[] = [
  'Reels',
  'Stories',
  'Carousels',
  'Single Images',
  'Videos',
  'Promotional Posts',
  'Educational Posts',
];

const CATEGORIES: AgencyPost['category'][] = [
  'Promotional',
  'Educational',
  'Behind the Scenes',
  'Festival',
  'Testimonial',
];

const STATUSES: AgencyPostStatus[] = [
  'Draft',
  'Internal Review',
  'Pending Approval',
  'Changes Requested',
  'Approved',
  'Ready to Publish',
  'Scheduled',
  'Published',
  'Rejected',
];

function toPreviewPlatform(channel: SocialChannel): Platform {
  if (channel === 'Twitter/X') return 'X';
  return channel as Platform;
}

export function PostsPublishingPage({
  initialPost,
  initialDate,
  prefillDraft,
  onClearPrefill,
  onOpenApprovals,
  notify,
}: {
  initialPost?: AgencyPost | null;
  initialDate?: string;
  prefillDraft?: {
    title: string;
    caption: string;
    hashtags: string[];
    platform: SocialChannel;
    mediaUrl?: string;
  } | null;
  onClearPrefill: () => void;
  onOpenApprovals: () => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const {
    state,
    currentUser,
    activeClient,
    activeClientPosts,
    activeClientCampaigns,
    activeClientMedia,
    upsertPost,
    duplicatePost,
    deletePost,
  } = useAgency();

  const [tab, setTab] = useState<'composer' | 'queue'>('composer');
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState('');
  const [platform, setPlatform] = useState<SocialChannel>(
    activeClient.socialPlatforms[0] || 'Instagram'
  );
  const [contentType, setContentType] = useState<AgencyContentType>('Reels');
  const [category, setCategory] = useState<AgencyPost['category']>('Promotional');
  const [status, setStatus] = useState<AgencyPostStatus>('Draft');
  const [scheduledDate, setScheduledDate] = useState(
    initialDate || new Date().toISOString().slice(0, 10)
  );
  const [scheduledTime, setScheduledTime] = useState('18:00');
  const [assignedMemberId, setAssignedMemberId] = useState(currentUser.id);
  const [campaignId, setCampaignId] = useState('');
  const [caption, setCaption] = useState('');
  const [hashtagsText, setHashtagsText] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [queueFilter, setQueueFilter] = useState<'All' | AgencyPostStatus>('All');

  useEffect(() => {
    if (initialPost && initialPost.clientId === activeClient.id) {
      setTab('composer');
      setEditingId(initialPost.id);
      setTitle(initialPost.title);
      setPlatform(initialPost.platform);
      setContentType(initialPost.contentType);
      setCategory(initialPost.category);
      setStatus(initialPost.status);
      setScheduledDate(initialPost.scheduledDate);
      setScheduledTime(initialPost.scheduledTime);
      setAssignedMemberId(initialPost.assignedMemberId);
      setCampaignId(initialPost.campaignId);
      setCaption(initialPost.caption);
      setHashtagsText(initialPost.hashtags.join(' '));
      setMediaUrl(initialPost.mediaUrl);
      setNotes(initialPost.notes);
    }
  }, [initialPost, activeClient.id]);

  useEffect(() => {
    if (prefillDraft) {
      setTab('composer');
      setEditingId(undefined);
      setTitle(prefillDraft.title || '');
      setCaption(prefillDraft.caption || '');
      setHashtagsText((prefillDraft.hashtags || []).join(' '));
      setPlatform(prefillDraft.platform || activeClient.socialPlatforms[0] || 'Instagram');
      if (prefillDraft.mediaUrl) setMediaUrl(prefillDraft.mediaUrl);
    }
  }, [prefillDraft, activeClient.socialPlatforms]);

  useEffect(() => {
    if (initialDate) {
      setTab('composer');
      setScheduledDate(initialDate);
    }
  }, [initialDate]);

  function resetComposer() {
    setEditingId(undefined);
    setTitle('');
    setCaption('');
    setHashtagsText('');
    setMediaUrl('');
    setNotes('');
    setStatus('Draft');
    setCampaignId('');
    onClearPrefill();
  }

  function loadPostIntoComposer(post: AgencyPost) {
    setTab('composer');
    setEditingId(post.id);
    setTitle(post.title);
    setPlatform(post.platform);
    setContentType(post.contentType);
    setCategory(post.category);
    setStatus(post.status);
    setScheduledDate(post.scheduledDate);
    setScheduledTime(post.scheduledTime);
    setAssignedMemberId(post.assignedMemberId);
    setCampaignId(post.campaignId);
    setCaption(post.caption);
    setHashtagsText(post.hashtags.join(' '));
    setMediaUrl(post.mediaUrl);
    setNotes(post.notes);
  }

  async function handleSave(targetStatus: AgencyPostStatus) {
    if (!currentUser.permissions.createPosts && !editingId) {
      notify('error', 'Your role does not have permission to create posts.');
      return;
    }
    if (editingId && !currentUser.permissions.editPosts) {
      notify('error', 'Your role does not have permission to edit posts.');
      return;
    }
    if (targetStatus === 'Scheduled' && !currentUser.permissions.schedulePosts) {
      notify('error', 'Your role does not have permission to schedule posts.');
      return;
    }
    if (!title.trim() || !caption.trim()) {
      notify('error', 'Post title and caption are required.');
      return;
    }

    const hashtags = hashtagsText
      .split(/\s+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (t.startsWith('#') ? t : `#${t}`));

    try {
      const saved = await upsertPost({
        id: editingId,
        clientId: activeClient.id,
        title: title.trim(),
        caption: caption.trim(),
        hashtags,
        platform,
        contentType,
        category,
        status: targetStatus,
        scheduledDate,
        scheduledTime,
        assignedMemberId,
        mediaUrl: mediaUrl.trim(),
        notes: notes.trim(),
        campaignId,
      });

      notify('success', `${saved.title} saved as ${targetStatus} for ${activeClient.businessName}.`);
      resetComposer();
      setTab('queue');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save post.');
    }
  }

  const parsedHashtags = hashtagsText
    .split(/\s+/)
    .map((h) => h.trim())
    .filter(Boolean)
    .map((h) => (h.startsWith('#') ? h : `#${h}`));

  const queuePosts = activeClientPosts.filter((p) =>
    queueFilter === 'All' ? true : p.status === queueFilter
  );

  const clientTeam = state.team.filter(
    (m) => m.isPermanentOwner || m.assignedClientIds.includes(activeClient.id)
  );

  return (
    <div className="space-y-5">
      <div className="lux-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div>
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#3730A3]">
            Client Publishing Workspace • {activeClient.businessName}
          </div>
          <p className="text-xs text-[#64748B]">
            Compose, preview, submit for client approval, and manage {activeClient.businessName}&apos;s queue.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setTab('composer')}
              className={`rounded-[6px] px-3 py-1.5 font-semibold ${
                tab === 'composer' ? 'bg-white text-[#0F172A] shadow-2xs' : 'text-[#64748B]'
              }`}
            >
              {editingId ? 'Edit Post' : 'Post Composer'}
            </button>
            <button
              type="button"
              onClick={() => setTab('queue')}
              className={`rounded-[6px] px-3 py-1.5 font-semibold ${
                tab === 'queue' ? 'bg-white text-[#0F172A] shadow-2xs' : 'text-[#64748B]'
              }`}
            >
              Queue ({activeClientPosts.length})
            </button>
          </div>
          <button
            type="button"
            onClick={onOpenApprovals}
            className="lux-btn-secondary inline-flex items-center gap-1.5 text-xs"
          >
            <CheckSquare className="h-3.5 w-3.5 text-[#3730A3]" />
            Client Approvals
          </button>
        </div>
      </div>

      {tab === 'composer' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Form */}
          <div className="lux-card space-y-4 p-5 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                {editingId ? 'Editing Scheduled / Draft Post' : 'Create Client Post'}
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={resetComposer}
                  className="text-xs font-semibold text-[#3730A3] hover:underline"
                >
                  + New Post
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">
                  Post Title *
                </label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={`e.g. ${activeClient.businessName} Reel Launch`}
                  className="lux-input"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">
                  Platform
                </label>
                <select
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value as SocialChannel)}
                  className="lux-input"
                >
                  {CHANNELS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">
                  Content Type
                </label>
                <select
                  value={contentType}
                  onChange={(e) => setContentType(e.target.value as AgencyContentType)}
                  className="lux-input"
                >
                  {CONTENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as AgencyPost['category'])}
                  className="lux-input"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">
                  Assigned Team Member
                </label>
                <select
                  value={assignedMemberId}
                  onChange={(e) => setAssignedMemberId(e.target.value)}
                  className="lux-input"
                >
                  {clientTeam.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({m.role})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">
                  <Calendar className="mr-1 inline h-3 w-3" /> Scheduled Date
                </label>
                <input
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="lux-input"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">
                  <Clock3 className="mr-1 inline h-3 w-3" /> Scheduled Time
                </label>
                <input
                  type="time"
                  value={scheduledTime}
                  onChange={(e) => setScheduledTime(e.target.value)}
                  className="lux-input"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">
                  Campaign (Optional)
                </label>
                <select
                  value={campaignId}
                  onChange={(e) => setCampaignId(e.target.value)}
                  className="lux-input"
                >
                  <option value="">No Campaign</option>
                  {activeClientCampaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">
                  Workflow Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as AgencyPostStatus)}
                  className="lux-input"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">
                Caption / Script Copy *
              </label>
              <textarea
                rows={6}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder={`Write post copy matching ${activeClient.businessName}'s tone (${activeClient.contentTone})...`}
                className="lux-input"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">
                <Hash className="mr-1 inline h-3 w-3" /> Hashtags (space separated)
              </label>
              <input
                value={hashtagsText}
                onChange={(e) => setHashtagsText(e.target.value)}
                placeholder="#ZENVIO #Growth #Marketing"
                className="lux-input"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-[11px] font-semibold text-[#64748B]">
                <ImageIcon className="mr-1 inline h-3 w-3" /> Creative / Media URL
              </label>
              <input
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                placeholder="Paste image/video URL or pick from client library below"
                className="lux-input"
              />
              {activeClientMedia.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-[11px] text-[#64748B]">Pick from Media Library:</span>
                  {activeClientMedia.slice(0, 5).map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => setMediaUrl(asset.url)}
                      className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                        mediaUrl === asset.url
                          ? 'border-[#3730A3] bg-[#EEF2FF] text-[#0F172A]'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      {asset.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">
                Internal / Designer / Editor Notes
              </label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Audio track instructions, brand color callouts, CTA sticker..."
                className="lux-input"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-4">
              <button
                type="button"
                onClick={() => void handleSave('Draft')}
                className="lux-btn-secondary inline-flex items-center gap-1.5 text-xs"
              >
                <Save className="h-3.5 w-3.5" /> Save Draft
              </button>
              <button
                type="button"
                onClick={() => void handleSave('Internal Review')}
                className="lux-btn-secondary inline-flex items-center gap-1.5 text-xs"
              >
                <Clock3 className="h-3.5 w-3.5 text-[#64748B]" /> Internal Review
              </button>
              <button
                type="button"
                onClick={() => void handleSave('Pending Approval')}
                className="lux-btn-secondary inline-flex items-center gap-1.5 text-xs"
              >
                <FileCheck2 className="h-3.5 w-3.5 text-[#3730A3]" /> Send for Client Approval
              </button>
              <button
                type="button"
                onClick={() => void handleSave('Ready to Publish')}
                className="lux-btn-secondary inline-flex items-center gap-1.5 text-xs"
              >
                <CheckSquare className="h-3.5 w-3.5 text-[#15803D]" /> Ready to Publish
              </button>
              <button
                type="button"
                onClick={() => void handleSave(status === 'Published' ? 'Published' : 'Scheduled')}
                className="lux-btn-primary inline-flex items-center gap-1.5 text-xs"
              >
                <Send className="h-3.5 w-3.5" />
                {status === 'Published' ? 'Save as Published' : 'Schedule Post'}
              </button>
            </div>
          </div>

          {/* Live Preview */}
          <div className="space-y-4 lg:col-span-5">
            <div className="lux-card p-5">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#3730A3]">
                  Live Feed Preview
                </span>
                <span className="text-[11px] text-[#64748B]">{platform} • {contentType}</span>
              </div>
              <LivePostPreview
                platform={toPreviewPlatform(platform)}
                accountName={activeClient.businessName}
                accountHandle={`@${activeClient.businessName.toLowerCase().replace(/[^a-z0-9]/g, '')}`}
                title={title || 'Untitled Draft'}
                caption={caption || 'Your post caption will appear here in real time.'}
                description={notes}
                hashtags={parsedHashtags}
                firstComment=""
                mediaUrls={mediaUrl ? [mediaUrl] : []}
                mediaType={
                  !mediaUrl
                    ? 'none'
                    : contentType === 'Reels' || contentType === 'Videos'
                      ? 'video'
                      : 'image'
                }
              />
            </div>

            <div className="lux-card space-y-2 p-4 text-xs">
              <div className="font-semibold text-[#0F172A]">
                Brand Guidelines Reminder ({activeClient.businessName})
              </div>
              <p className="text-[#64748B]">
                <strong className="text-[#0F172A]">Tone:</strong> {activeClient.contentTone}
              </p>
              <p className="text-[#64748B]">
                <strong className="text-[#0F172A]">Avoid:</strong> {activeClient.wordsToAvoid || 'None specified'}
              </p>
              <p className="text-[#64748B]">
                <strong className="text-[#0F172A]">Instructions:</strong> {activeClient.brandInstructions || 'Follow brand kit'}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="lux-card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['All', ...STATUSES] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setQueueFilter(s)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    queueFilter === s
                      ? 'bg-[#0F172A] text-[#F8FAFC]'
                      : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                resetComposer();
                setTab('composer');
              }}
              className="lux-btn-primary text-xs"
            >
              + New Post
            </button>
          </div>

          {queuePosts.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-8 text-center text-xs text-[#64748B]">
              No posts match this filter for {activeClient.businessName}.
            </div>
          ) : (
            <div className="lux-table-wrap">
              <table className="lux-table">
                <thead>
                  <tr>
                    <th>Post</th>
                    <th>Platform &amp; Type</th>
                    <th>Schedule</th>
                    <th>Assignee</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {queuePosts.map((p) => {
                    const member = state.team.find((m) => m.id === p.assignedMemberId);
                    return (
                      <tr key={p.id}>
                        <td>
                          <div className="font-semibold text-[#0F172A]">{p.title}</div>
                          <div className="max-w-xs truncate text-[11px] text-[#64748B]">{p.caption}</div>
                        </td>
                        <td>
                          <div className="text-xs font-medium text-[#0F172A]">{p.platform}</div>
                          <div className="text-[11px] text-[#64748B]">{p.contentType} • {p.category}</div>
                        </td>
                        <td className="text-xs text-[#64748B]">
                          {p.scheduledDate} • {p.scheduledTime}
                        </td>
                        <td className="text-xs text-[#0F172A]">{member?.fullName || 'Unassigned'}</td>
                        <td>
                          <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F172A]">
                            {p.status}
                          </span>
                        </td>
                        <td>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => loadPostIntoComposer(p)}
                              className="rounded border border-[#E2E8F0] px-2 py-1 text-[11px] font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                            >
                              <Edit3 className="inline h-3 w-3" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await duplicatePost(p.id);
                                notify('success', `Duplicated "${p.title}" as a draft.`);
                              }}
                              className="rounded border border-[#E2E8F0] px-2 py-1 text-[11px] font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                              title="Duplicate post"
                            >
                              <Copy className="inline h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                deletePost(p.id);
                                notify('info', `Deleted "${p.title}".`);
                              }}
                              className="rounded border border-[#E2E8F0] px-2 py-1 text-[11px] font-medium text-[#B91C1C] hover:bg-[#F8FAFC]"
                            >
                              <Trash2 className="inline h-3 w-3" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
