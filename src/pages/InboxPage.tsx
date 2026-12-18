import { useCallback, useEffect, useState } from 'react';
import {
  Inbox,
  Send,
  Search,
  Heart,
  CheckCircle2,
  MessageSquarePlus,
  Info,
  Bookmark,
  Plus,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { PLATFORMS } from '../lib/platforms';
import { PlatformIcon } from '../components/PlatformIcon';
import type { Platform, TeamMember } from '../types';

interface InboxMessage {
  id: string;
  sender_type: 'customer' | 'team';
  sender_name: string;
  body: string;
  created_at: string;
}

interface Conversation {
  id: string;
  platform: Platform;
  kind: string;
  sender_name: string;
  sender_handle: string;
  post_title: string;
  preview_text: string;
  status: string;
  priority: string;
  assigned_to: string;
  labels: string[];
  internal_notes: string;
  is_liked: number;
  api_supported: number;
  last_message_at: string;
  messages: InboxMessage[];
}

interface SavedReply {
  id: string;
  title: string;
  category: string;
  body: string;
}

const INBOX_FILTERS = ['All', 'Unread', 'Pending', 'Replied', 'Assigned', 'Priority'] as const;

export function InboxPage({
  notify,
}: {
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [savedReplies, setSavedReplies] = useState<SavedReply[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [apiNotice, setApiNotice] = useState('');
  const [filter, setFilter] = useState<string>('All');
  const [platformFilter, setPlatformFilter] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');
  const [replyBody, setReplyBody] = useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [newTplTitle, setNewTplTitle] = useState('');
  const [newTplBody, setNewTplBody] = useState('');
  const [showTplForm, setShowTplForm] = useState(false);

  const loadInbox = useCallback(async () => {
    try {
      const params = new URLSearchParams({ filter, platform: platformFilter });
      if (search.trim()) params.set('search', search.trim());
      const [inRes, teamRes] = await Promise.all([
        apiRequest<{
          conversations: Conversation[];
          savedReplies: SavedReply[];
          apiNotice: string;
        }>(`/api/inbox?${params.toString()}`),
        apiRequest<{ members: TeamMember[] }>('/api/team'),
      ]);
      setConversations(inRes.conversations);
      setSavedReplies(inRes.savedReplies);
      setApiNotice(inRes.apiNotice);
      setTeam(teamRes.members);
      if (inRes.conversations.length > 0 && !selectedId) {
        setSelectedId(inRes.conversations[0].id);
        setNotesDraft(inRes.conversations[0].internal_notes || '');
      }
    } catch {
      notify('error', 'Failed to load Unified Inbox.');
    }
  }, [filter, platformFilter, search, notify, selectedId]);

  useEffect(() => {
    loadInbox();
  }, [loadInbox]);

  const activeConv = conversations.find((c) => c.id === selectedId) || conversations[0];

  async function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeConv || !replyBody.trim()) return;
    try {
      const res = await apiRequest<{ dispatchedExternally: boolean }>(
        `/api/inbox/${activeConv.id}/reply`,
        {
          method: 'POST',
          body: JSON.stringify({ body: replyBody.trim() }),
        }
      );
      setReplyBody('');
      notify(
        res.dispatchedExternally ? 'success' : 'info',
        res.dispatchedExternally
          ? 'Reply sent via platform API.'
          : 'Reply saved in workspace thread (connect OAuth permissions to dispatch externally).'
      );
      loadInbox();
    } catch {
      notify('error', 'Could not send reply.');
    }
  }

  async function updateConv(patch: Record<string, unknown>, msg: string) {
    if (!activeConv) return;
    try {
      await apiRequest(`/api/inbox/${activeConv.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      notify('success', msg);
      loadInbox();
    } catch {
      notify('error', 'Failed to update conversation.');
    }
  }

  async function createSavedReply(e: React.FormEvent) {
    e.preventDefault();
    if (!newTplTitle.trim() || !newTplBody.trim()) return;
    try {
      await apiRequest('/api/inbox/saved-replies', {
        method: 'POST',
        body: JSON.stringify({ title: newTplTitle.trim(), body: newTplBody.trim() }),
      });
      setNewTplTitle('');
      setNewTplBody('');
      setShowTplForm(false);
      notify('success', 'Saved response template created.');
      loadInbox();
    } catch {
      notify('error', 'Could not save reply template.');
    }
  }

  return (
    <div className="space-y-4">
      {apiNotice && (
        <div className="lux-card flex items-start gap-2.5 p-3.5 text-xs text-[#64748B]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#3730A3]" />
          <span>{apiNotice}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="lux-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap gap-1.5">
          {INBOX_FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-[8px] px-3 py-1.5 text-xs font-semibold transition ${
                filter === f
                  ? 'bg-[#3730A3] text-white'
                  : 'bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute top-2 left-2.5 h-3.5 w-3.5 text-[#64748B]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search conversations..."
              className="lux-input py-1.5 pr-3 pl-8 text-xs"
            />
          </div>
          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            className="lux-input px-3 py-1.5 text-xs"
          >
            <option value="All">All Platforms</option>
            {PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Inbox Split View */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Conversation List */}
        <div className="lux-card divide-y divide-[#E2E8F0] overflow-hidden lg:col-span-4">
          {conversations.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#64748B]">
              <Inbox className="mx-auto mb-2 h-8 w-8 text-[#CBD5E1]" />
              No conversations match this filter.
            </div>
          ) : (
            conversations.map((c) => {
              const selected = activeConv?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(c.id);
                    setNotesDraft(c.internal_notes || '');
                  }}
                  className={`w-full p-4 text-left transition ${
                    selected ? 'bg-[#F1F5F9]/55' : 'hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <PlatformIcon platform={c.platform} size="sm" />
                      <div>
                        <div className="text-xs font-semibold text-[#0F172A]">{c.sender_name}</div>
                        <div className="text-[10px] text-[#64748B]">
                          {c.kind} • {c.sender_handle}
                        </div>
                      </div>
                    </div>
                    <span className="rounded bg-[#F8FAFC] px-1.5 py-0.5 text-[10px] font-semibold text-[#64748B]">
                      {c.status}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs text-[#64748B]">{c.preview_text}</p>
                </button>
              );
            })
          )}
        </div>

        {/* Thread Detail + Actions */}
        <div className="lux-card flex flex-col justify-between p-5 lg:col-span-8">
          {!activeConv ? (
            <div className="py-16 text-center text-xs text-[#64748B]">
              Select a conversation to view messages and reply.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3.5">
                <div className="flex items-center gap-3">
                  <PlatformIcon platform={activeConv.platform} />
                  <div>
                    <div className="text-sm font-bold text-[#0F172A]">
                      {activeConv.sender_name} ({activeConv.sender_handle})
                    </div>
                    <div className="text-xs text-[#64748B]">
                      {activeConv.kind} on &ldquo;{activeConv.post_title || 'Channel'}&rdquo;
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!activeConv.api_supported}
                    onClick={() => updateConv({ isLiked: !activeConv.is_liked }, 'Toggled like')}
                    title={
                      activeConv.api_supported
                        ? 'Like comment'
                        : 'Requires connected platform OAuth API'
                    }
                    className="lux-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs disabled:opacity-45"
                  >
                    <Heart className="h-3.5 w-3.5 text-[#B91C1C]" /> Like
                  </button>
                  <select
                    value={activeConv.assigned_to}
                    onChange={(e) => updateConv({ assignedTo: e.target.value }, 'Assigned conversation')}
                    className="lux-input px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Assign Member...</option>
                    {team.map((m) => (
                      <option key={m.id} value={m.full_name}>
                        {m.full_name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => updateConv({ status: 'Resolved' }, 'Marked as resolved')}
                    className="inline-flex items-center gap-1 rounded-[9px] bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Resolve
                  </button>
                </div>
              </div>

              {/* Message Thread */}
              <div className="max-h-64 space-y-2.5 overflow-y-auto rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                {activeConv.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`max-w-[85%] rounded-[10px] p-3 text-xs ${
                      m.sender_type === 'team'
                        ? 'ml-auto bg-[#F1F5F9] text-[#0F172A]'
                        : 'border border-[#E2E8F0] bg-white text-[#0F172A]'
                    }`}
                  >
                    <div className="mb-1 text-[10px] font-semibold text-[#64748B]">
                      {m.sender_name}
                    </div>
                    <p>{m.body}</p>
                  </div>
                ))}
              </div>

              {/* Reply Box + Saved Templates */}
              <form onSubmit={handleSendReply} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#64748B]">
                      <Bookmark className="h-3 w-3 text-[#3730A3]" /> Saved Replies:
                    </span>
                    {savedReplies.map((sr) => (
                      <button
                        key={sr.id}
                        type="button"
                        onClick={() => setReplyBody(sr.body)}
                        className="rounded-[7px] border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#0F172A] hover:border-[#3730A3]"
                      >
                        {sr.title}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowTplForm((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3730A3]"
                  >
                    <Plus className="h-3 w-3" /> New Template
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    placeholder={`Reply to ${activeConv.sender_name}...`}
                    className="lux-input flex-1 px-3.5 py-2 text-sm"
                  />
                  <button type="submit" className="lux-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs">
                    <Send className="h-3.5 w-3.5" /> Reply
                  </button>
                </div>
              </form>

              {showTplForm && (
                <form
                  onSubmit={createSavedReply}
                  className="space-y-2 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                >
                  <input
                    value={newTplTitle}
                    onChange={(e) => setNewTplTitle(e.target.value)}
                    placeholder="Template Title"
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                  <textarea
                    rows={2}
                    value={newTplBody}
                    onChange={(e) => setNewTplBody(e.target.value)}
                    placeholder="Template response message..."
                    className="lux-input w-full bg-white px-3 py-1.5 text-xs"
                  />
                  <button type="submit" className="lux-btn-primary px-3 py-1.5 text-xs">
                    Save Template
                  </button>
                </form>
              )}

              {/* Internal Notes */}
              <div className="border-t border-[#E2E8F0] pt-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F172A]">
                    <MessageSquarePlus className="h-3.5 w-3.5 text-[#3730A3]" /> Internal Team Notes
                  </span>
                  <button
                    type="button"
                    onClick={() => updateConv({ internalNotes: notesDraft }, 'Saved internal note')}
                    className="text-xs font-semibold text-[#3730A3]"
                  >
                    Save Note
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Private notes visible only to your workspace team..."
                  className="lux-input w-full px-3 py-2 text-xs"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
