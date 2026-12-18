import { useCallback, useEffect, useMemo, useState } from 'react';
import { Hash, Plus, Search, Copy, Trash2, FolderPlus, Send } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import type { Hashtag, HashtagGroup, Post } from '../types';

interface HashtagManagerPageProps {
  onUseHashtagsInPost: (tags: string[]) => void;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function HashtagManagerPage({ onUseHashtagsInPost, notify }: HashtagManagerPageProps) {
  const [groups, setGroups] = useState<HashtagGroup[]>([]);
  const [hashtags, setHashtags] = useState<Hashtag[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');

  const [groupName, setGroupName] = useState('');
  const [groupCategory, setGroupCategory] = useState('Product Launch');
  const [groupTagsInput, setGroupTagsInput] = useState('');

  const [newTag, setNewTag] = useState('');
  const [newTagCategory, setNewTagCategory] = useState('General');
  const [newTagGroupId, setNewTagGroupId] = useState('');

  const [targetPostId, setTargetPostId] = useState('');

  const [deleteConfirm, setDeleteConfirm] = useState<{
    kind: 'group' | 'tag';
    id: string;
    label: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [hRes, pRes] = await Promise.all([
        apiRequest<{ groups: HashtagGroup[]; hashtags: Hashtag[] }>('/api/hashtags'),
        apiRequest<{ posts: Post[] }>('/api/posts'),
      ]);
      setGroups(hRes.groups);
      setHashtags(hRes.hashtags);
      setPosts(pRes.posts);
      if (pRes.posts.length > 0 && !targetPostId) {
        setTargetPostId(pRes.posts[0].id);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load hashtags.');
    } finally {
      setLoading(false);
    }
  }, [notify, targetPostId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    groups.forEach((g) => set.add(g.category));
    hashtags.forEach((h) => set.add(h.category));
    return Array.from(set);
  }, [groups, hashtags]);

  const filteredHashtags = useMemo(() => {
    return hashtags.filter((h) => {
      const matchCat = categoryFilter === 'All' || h.category === categoryFilter;
      const matchSearch = !search.trim() || h.tag.toLowerCase().includes(search.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [hashtags, categoryFilter, search]);

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!groupName.trim()) return;
    const tags = groupTagsInput
      .split(/[\s,]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    try {
      await apiRequest('/api/hashtags/groups', {
        method: 'POST',
        body: JSON.stringify({
          name: groupName.trim(),
          category: groupCategory,
          tags,
        }),
      });
      setGroupName('');
      setGroupTagsInput('');
      notify('success', 'Hashtag group created.');
      loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create group.');
    }
  }

  async function handleAddTag(e: React.FormEvent) {
    e.preventDefault();
    if (!newTag.trim()) return;
    try {
      await apiRequest('/api/hashtags', {
        method: 'POST',
        body: JSON.stringify({
          tag: newTag.trim(),
          category: newTagCategory,
          groupId: newTagGroupId || null,
        }),
      });
      setNewTag('');
      notify('success', 'Hashtag added.');
      loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to add hashtag.');
    }
  }

  async function copyTags(tags: string[]) {
    if (tags.length === 0) return;
    await navigator.clipboard.writeText(tags.join(' '));
    notify('success', `Copied ${tags.length} hashtags!`);
  }

  async function attachGroupToPost(tags: string[]) {
    if (!targetPostId || tags.length === 0) {
      notify('info', 'Select a post first to attach hashtags.');
      return;
    }
    const post = posts.find((p) => p.id === targetPostId);
    if (!post) return;
    const merged = Array.from(new Set([...post.hashtags, ...tags]));
    try {
      const res = await apiRequest<{ post: Post }>(`/api/posts/${post.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ hashtags: merged }),
      });
      setPosts((prev) => prev.map((p) => (p.id === post.id ? res.post : p)));
      notify('success', `Attached ${tags.length} hashtags to "${post.title}".`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to attach hashtags.');
    }
  }

  async function confirmDelete() {
    if (!deleteConfirm) return;
    try {
      const url =
        deleteConfirm.kind === 'group'
          ? `/api/hashtags/groups/${deleteConfirm.id}`
          : `/api/hashtags/${deleteConfirm.id}`;
      await apiRequest(url, { method: 'DELETE' });
      notify('success', `Deleted ${deleteConfirm.label}.`);
      setDeleteConfirm(null);
      loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to delete.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Forms */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <form onSubmit={handleCreateGroup} className="lux-card space-y-3 p-5">
          <div className="flex items-center gap-2">
            <FolderPlus className="h-4 w-4 text-[#3730A3]" />
            <h3 className="text-sm font-semibold text-[#0F172A]">Create Hashtag Group</h3>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Group name (e.g., Reels Discovery)"
              className="lux-input px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              value={groupCategory}
              onChange={(e) => setGroupCategory(e.target.value)}
              placeholder="Category"
              className="lux-input px-3 py-2 text-sm"
            />
          </div>
          <input
            type="text"
            value={groupTagsInput}
            onChange={(e) => setGroupTagsInput(e.target.value)}
            placeholder="Tags separated by spaces or commas: #SaaS #Growth #AI"
            className="lux-input w-full px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="lux-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5" /> Save Group
          </button>
        </form>

        <form onSubmit={handleAddTag} className="lux-card space-y-3 p-5">
          <div className="flex items-center gap-2">
            <Hash className="h-4 w-4 text-[#3730A3]" />
            <h3 className="text-sm font-semibold text-[#0F172A]">Add Custom Hashtag</h3>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              placeholder="#SocialGrowth"
              className="lux-input px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              value={newTagCategory}
              onChange={(e) => setNewTagCategory(e.target.value)}
              placeholder="Category"
              className="lux-input px-3 py-2 text-sm"
            />
            <select
              value={newTagGroupId}
              onChange={(e) => setNewTagGroupId(e.target.value)}
              className="lux-input px-3 py-2 text-sm"
            >
              <option value="">No Group</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="submit"
              className="lux-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
            >
              <Plus className="h-3.5 w-3.5 text-[#3730A3]" /> Add Hashtag
            </button>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#64748B]">Attach target post:</span>
              <select
                value={targetPostId}
                onChange={(e) => setTargetPostId(e.target.value)}
                className="lux-input max-w-[180px] px-2.5 py-1 text-xs"
              >
                {posts.length === 0 ? (
                  <option value="">No posts yet</option>
                ) : (
                  posts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>
        </form>
      </div>

      {/* Saved Hashtag Groups */}
      <div className="space-y-3">
        <h3 className="font-display text-sm font-bold text-[#0F172A]">Saved Hashtag Groups</h3>
        {loading ? (
          <div className="lux-card h-28 animate-pulse" />
        ) : groups.length === 0 ? (
          <div className="lux-card p-6 text-center text-sm text-[#64748B]">
            No hashtag groups created yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {groups.map((g) => {
              const gTags = hashtags.filter((h) => h.group_id === g.id).map((h) => h.tag);
              return (
                <div key={g.id} className="lux-card flex flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-semibold text-[#3730A3]">
                          {g.category}
                        </span>
                        <h4 className="mt-1.5 font-display text-sm font-bold text-[#0F172A]">
                          {g.name}
                        </h4>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteConfirm({ kind: 'group', id: g.id, label: g.name })
                        }
                        className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#B91C1C]/15 hover:text-[#B91C1C]"
                        title="Delete group"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {gTags.length === 0 ? (
                        <span className="text-xs text-[#64748B]">Empty group</span>
                      ) : (
                        gTags.map((t) => (
                          <span
                            key={t}
                            className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-xs font-medium text-[#0F172A]"
                          >
                            {t}
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2 border-t border-[#E2E8F0] pt-3">
                    <button
                      type="button"
                      onClick={() => copyTags(gTags)}
                      className="lux-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                    >
                      <Copy className="h-3.5 w-3.5" /> Copy Group
                    </button>
                    <button
                      type="button"
                      onClick={() => attachGroupToPost(gTags)}
                      className="lux-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[#3730A3]"
                    >
                      Attach to Post
                    </button>
                    <button
                      type="button"
                      onClick={() => onUseHashtagsInPost(gTags)}
                      className="lux-btn-primary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                    >
                      <Send className="h-3 w-3" /> New Post
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Search & Filter All Hashtags */}
      <div className="lux-card p-5">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <h3 className="font-display text-sm font-bold text-[#0F172A]">
            All Workspace Hashtags ({filteredHashtags.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute top-2.5 left-3 h-3.5 w-3.5 text-[#64748B]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search hashtags..."
                className="lux-input py-1.5 pr-3 pl-8 text-xs"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="lux-input px-3 py-1.5 text-xs font-medium"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {filteredHashtags.map((h) => (
            <div
              key={h.id}
              className="inline-flex items-center gap-2 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs"
            >
              <span className="font-semibold text-[#0F172A]">{h.tag}</span>
              <span className="text-[10px] text-[#64748B]">{h.category}</span>
              <button
                type="button"
                onClick={() => copyTags([h.tag])}
                className="text-[#64748B] hover:text-[#3730A3]"
                title="Copy hashtag"
              >
                <Copy className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => setDeleteConfirm({ kind: 'tag', id: h.id, label: h.tag })}
                className="text-[#64748B] hover:text-[#B91C1C]"
                title="Delete hashtag"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteConfirm)}
        title="Delete Hashtag Item?"
        description={`Remove "${deleteConfirm?.label}" from your workspace hashtag library?`}
        loading={false}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteConfirm(null)}
      />
    </div>
  );
}
