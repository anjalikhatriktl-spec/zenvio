import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Layers,
  Upload,
  Edit3,
  Save,
  X,
  GripVertical,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { STATUS_META } from '../lib/platforms';
import type { MediaAsset, Post, SocialAccount } from '../types';

export function InstagramGridPage({
  notify,
}: {
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [igPosts, setIgPosts] = useState<Post[]>([]);
  const [igAccount, setIgAccount] = useState<SocialAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [editCaption, setEditCaption] = useState('');
  const [savingOrder, setSavingOrder] = useState(false);

  const loadGrid = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, aRes] = await Promise.all([
        apiRequest<{ posts: Post[] }>('/api/posts?platform=Instagram'),
        apiRequest<{ accounts: SocialAccount[] }>('/api/accounts'),
      ]);
      const sorted = pRes.posts
        .slice()
        .sort((a, b) => (a.gridPosition || 999) - (b.gridPosition || 999));
      setIgPosts(sorted);
      setIgAccount(aRes.accounts.find((a) => a.platform === 'Instagram') || null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load Instagram grid.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadGrid();
  }, [loadGrid]);

  async function persistOrder(nextPosts: Post[]) {
    setIgPosts(nextPosts);
    setSavingOrder(true);
    try {
      await apiRequest('/api/posts/grid-reorder', {
        method: 'POST',
        body: JSON.stringify({ orderedIds: nextPosts.map((p) => p.id) }),
      });
      notify('success', 'Instagram feed order saved.');
    } catch {
      notify('error', 'Failed to save grid order.');
    } finally {
      setSavingOrder(false);
    }
  }

  function movePost(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= igPosts.length) return;
    const copy = igPosts.slice();
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    persistOrder(copy);
  }

  async function handleGridDrop(targetIndex: number) {
    if (dragIndex === null || dragIndex === targetIndex) {
      setDragIndex(null);
      return;
    }
    const copy = igPosts.slice();
    const [moved] = copy.splice(dragIndex, 1);
    copy.splice(targetIndex, 0, moved);
    setDragIndex(null);
    await persistOrder(copy);
  }

  async function handleTileImageUpload(post: Post, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('folder', 'Instagram Grid');
      const uploadRes = await apiRequest<{ asset: MediaAsset }>('/api/media/upload', {
        method: 'POST',
        body: fd,
      });
      const updated = await apiRequest<{ post: Post }>(`/api/posts/${post.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          mediaUrls: [uploadRes.asset.url],
          mediaType: uploadRes.asset.media_kind === 'video' ? 'video' : 'image',
        }),
      });
      setIgPosts((prev) => prev.map((p) => (p.id === post.id ? updated.post : p)));
      notify('success', 'Updated grid cover image.');
    } catch {
      notify('error', 'Image upload failed.');
    } finally {
      e.target.value = '';
    }
  }

  async function saveCaptionEdit() {
    if (!editingPost) return;
    try {
      const res = await apiRequest<{ post: Post }>(`/api/posts/${editingPost.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ caption: editCaption }),
      });
      setIgPosts((prev) => prev.map((p) => (p.id === editingPost.id ? res.post : p)));
      setEditingPost(null);
      notify('success', 'Updated Instagram caption.');
    } catch {
      notify('error', 'Failed to update caption.');
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Profile Preview Header */}
      <div className="lux-card p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#3730A3] bg-[#F1F5F9] font-display text-lg font-bold text-[#0F172A]">
              {(igAccount?.account_name || 'ZV').slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  {igAccount?.handle || '@zenvio.studio'}
                </h2>
                <span className="rounded bg-[#F1F5F9]/70 px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">
                  3-Column Feed Preview
                </span>
              </div>
              <p className="mt-1 text-xs text-[#64748B]">
                {igAccount?.bio || 'AI-powered content planning for modern editorial brands.'}
              </p>
              <div className="mt-2 flex gap-4 text-xs font-semibold text-[#0F172A]">
                <span>{igPosts.length} planned posts</span>
                <span>{(igAccount?.followers_count || 24800).toLocaleString()} followers</span>
              </div>
            </div>
          </div>
          <div className="text-xs text-[#64748B]">
            {savingOrder ? 'Saving order...' : 'Drag & drop tiles to rearrange your feed'}
          </div>
        </div>
      </div>

      {/* 3-Column Instagram Grid */}
      {loading ? (
        <div className="grid grid-cols-3 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="lux-card aspect-square animate-pulse" />
          ))}
        </div>
      ) : igPosts.length === 0 ? (
        <div className="lux-card p-12 text-center text-sm text-[#64748B]">
          No Instagram posts found. Create Instagram posts in the Post Composer to preview your grid.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {igPosts.map((post, idx) => {
            const st = STATUS_META[post.status] || STATUS_META.Draft;
            const thumb = post.mediaUrls[0] || post.thumbnailUrl;
            return (
              <div
                key={post.id}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleGridDrop(idx)}
                className={`lux-card group relative aspect-square overflow-hidden transition ${
                  dragIndex === idx ? 'opacity-50 ring-2 ring-[#3730A3]' : ''
                }`}
              >
                {thumb ? (
                  <img src={thumb} alt={post.title} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-[#F8FAFC] p-4 text-center">
                    <span className="text-xs font-semibold text-[#0F172A]">{post.title}</span>
                    <span className="mt-1 line-clamp-2 text-[11px] text-[#64748B]">
                      {post.caption}
                    </span>
                  </div>
                )}

                {/* Top Badges */}
                <div className="absolute top-2 right-2 left-2 flex items-center justify-between">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold backdrop-blur-xs ${st.bg} ${st.text} ${st.border}`}
                  >
                    {post.status}
                  </span>
                  <div className="flex items-center gap-1">
                    {post.contentFormat === 'Carousel' && (
                      <span className="rounded bg-[#0F172A]/75 p-1 text-white" title="Carousel">
                        <Layers className="h-3 w-3" />
                      </span>
                    )}
                    <span className="cursor-grab rounded bg-[#0F172A]/75 p-1 text-white">
                      <GripVertical className="h-3 w-3" />
                    </span>
                  </div>
                </div>

                {/* Hover Action Bar */}
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-[#0F172A]/85 px-2.5 py-2 text-white opacity-0 transition group-hover:opacity-100">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => movePost(idx, -1)}
                      disabled={idx === 0}
                      className="rounded p-1 hover:bg-white/15 disabled:opacity-30"
                      title="Move earlier"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => movePost(idx, 1)}
                      disabled={idx === igPosts.length - 1}
                      className="rounded p-1 hover:bg-white/15 disabled:opacity-30"
                      title="Move later"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label className="cursor-pointer rounded p-1 hover:bg-white/15" title="Upload cover">
                      <Upload className="h-3.5 w-3.5" />
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleTileImageUpload(post, e)}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPost(post);
                        setEditCaption(post.caption);
                      }}
                      className="rounded p-1 hover:bg-white/15"
                      title="Edit caption"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Caption Editor Modal */}
      {editingPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4 backdrop-blur-[2px]">
          <div className="lux-card w-full max-w-md space-y-4 p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="font-display text-sm font-bold text-[#0F172A]">
                Edit Grid Caption: {editingPost.title}
              </h3>
              <button onClick={() => setEditingPost(null)} className="text-[#64748B]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              rows={5}
              value={editCaption}
              onChange={(e) => setEditCaption(e.target.value)}
              className="lux-input w-full p-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setEditingPost(null)} className="lux-btn-secondary px-4 py-2 text-xs">
                Cancel
              </button>
              <button onClick={saveCaptionEdit} className="lux-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs">
                <Save className="h-3.5 w-3.5" /> Save Caption
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
