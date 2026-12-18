import { useCallback, useEffect, useState } from 'react';
import {
  Upload,
  Search,
  Folder,
  Trash2,
  Eye,
  X,
  Send,
  Tag,
  Film,
  Image as ImageIcon,
  Star,
  Edit2,
  LayoutGrid,
  List,
  Plus,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import type { MediaAsset } from '../types';

const PRESET_FOLDERS = [
  'All',
  'Brand Assets',
  'Logos',
  'Templates',
  'Product Images',
  'Video Library',
  'General',
];

interface MediaLibraryPageProps {
  canUpload: boolean;
  onUseMediaInPost: (asset: MediaAsset) => void;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function MediaLibraryPage({
  canUpload,
  onUseMediaInPost,
  notify,
}: MediaLibraryPageProps) {
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [folders, setFolders] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [showUploader, setShowUploader] = useState(true);

  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState('All');
  const [kindFilter, setKindFilter] = useState<'all' | 'image' | 'video' | 'gif'>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const [uploadFolder, setUploadFolder] = useState('Brand Assets');
  const [uploadTags, setUploadTags] = useState('brand, editorial');
  const [uploadDescription, setUploadDescription] = useState('');

  const [previewAsset, setPreviewAsset] = useState<MediaAsset | null>(null);
  const [editingAsset, setEditingAsset] = useState<MediaAsset | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<MediaAsset | null>(null);

  const loadMedia = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (folderFilter !== 'All') params.set('folder', folderFilter);
      if (kindFilter !== 'all') params.set('kind', kindFilter);
      if (favoritesOnly) params.set('favorites', 'true');
      if (search.trim()) params.set('search', search.trim());
      const res = await apiRequest<{ assets: MediaAsset[]; folders: string[] }>(
        `/api/media?${params.toString()}`
      );
      setAssets(res.assets);
      setFolders(Array.from(new Set([...PRESET_FOLDERS.filter((f) => f !== 'All'), ...res.folders])));
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load media library.');
    } finally {
      setLoading(false);
    }
  }, [folderFilter, kindFilter, favoritesOnly, search, notify]);

  useEffect(() => {
    loadMedia();
  }, [loadMedia]);

  async function uploadFile(file: File) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('folder', uploadFolder.trim() || 'General');
      fd.append('tags', uploadTags);
      fd.append('description', uploadDescription);
      await apiRequest('/api/media/upload', { method: 'POST', body: fd });
      notify('success', `Uploaded "${file.name}" to ${uploadFolder || 'General'}`);
      loadMedia();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) uploadFile(file);
    e.target.value = '';
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file && canUpload) uploadFile(file);
  }

  async function toggleFavorite(asset: MediaAsset) {
    await apiRequest(`/api/media/${asset.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isFavorite: !asset.is_favorite }),
    });
    setAssets((prev) =>
      prev.map((a) => (a.id === asset.id ? { ...a, is_favorite: !a.is_favorite } : a))
    );
  }

  async function saveAssetRename() {
    if (!editingAsset) return;
    await apiRequest(`/api/media/${editingAsset.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ originalName: editName, description: editDesc }),
    });
    setEditingAsset(null);
    notify('success', 'Asset details updated.');
    loadMedia();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/api/media/${deleteTarget.id}`, { method: 'DELETE' });
      setAssets((prev) => prev.filter((a) => a.id !== deleteTarget.id));
      notify('success', `Deleted "${deleteTarget.original_name}"`);
      setDeleteTarget(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to delete media.');
    }
  }

  function formatBytes(bytes: number) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  return (
    <div className="space-y-5">
      {/* Compact Header & Upload Manager Toggle */}
      <div className="lux-card flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
        <div>
          <h2 className="font-display text-sm font-bold text-[#0F172A]">Media Asset Library</h2>
          <p className="text-xs text-[#64748B]">
            {assets.length} files stored in workspace folders
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Grid view"
              className={`rounded-[6px] p-1.5 ${
                viewMode === 'grid' ? 'bg-white text-[#3730A3] shadow-2xs' : 'text-[#64748B]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              title="List view"
              className={`rounded-[6px] p-1.5 ${
                viewMode === 'list' ? 'bg-white text-[#3730A3] shadow-2xs' : 'text-[#64748B]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
          {canUpload && (
            <button
              type="button"
              onClick={() => setShowUploader((v) => !v)}
              className="lux-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" /> {showUploader ? 'Hide Uploader' : 'Upload Media'}
            </button>
          )}
        </div>
      </div>

      {/* Drag & Drop Upload Zone */}
      {canUpload && showUploader && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`lux-card space-y-4 p-5 transition ${
            dragActive ? 'border-[#3730A3] bg-[#F8FAFC]' : ''
          }`}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[#0F172A]">
                <Folder className="h-3.5 w-3.5 text-[#3730A3]" /> Folder
              </label>
              <input
                type="text"
                value={uploadFolder}
                onChange={(e) => setUploadFolder(e.target.value)}
                list="preset-folders"
                className="lux-input w-full px-3 py-2 text-sm"
              />
              <datalist id="preset-folders">
                {PRESET_FOLDERS.filter((f) => f !== 'All').map((f) => (
                  <option key={f} value={f} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[#0F172A]">
                <Tag className="h-3.5 w-3.5 text-[#3730A3]" /> Tags
              </label>
              <input
                type="text"
                value={uploadTags}
                onChange={(e) => setUploadTags(e.target.value)}
                className="lux-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#0F172A]">Description</label>
              <input
                type="text"
                value={uploadDescription}
                onChange={(e) => setUploadDescription(e.target.value)}
                placeholder="Optional asset note"
                className="lux-input w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-col items-center justify-between gap-3 rounded-[10px] border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-5 py-4 sm:flex-row">
            <div className="text-xs text-[#64748B]">
              Drag and drop <strong className="text-[#0F172A]">Images, GIFs, or Videos</strong> here, or browse from disk (up to 50MB).
            </div>
            <label className="lux-btn-primary inline-flex cursor-pointer items-center gap-2 px-5 py-2 text-xs">
              <Upload className="h-4 w-4" />
              {uploading ? 'Uploading...' : 'Select Media File'}
              <input type="file" accept="image/*,video/*" onChange={handleUpload} className="hidden" />
            </label>
          </div>
        </div>
      )}

      {/* Search & Folder Filters */}
      <div className="lux-card flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFolderFilter('All')}
            className={`rounded-[9px] px-3 py-1.5 text-xs font-semibold ${
              folderFilter === 'All' ? 'bg-[#3730A3] text-white' : 'bg-[#F8FAFC] text-[#64748B]'
            }`}
          >
            All
          </button>
          {folders.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFolderFilter(f)}
              className={`rounded-[9px] px-3 py-1.5 text-xs font-semibold ${
                folderFilter === f ? 'bg-[#3730A3] text-white' : 'bg-[#F8FAFC] text-[#64748B]'
              }`}
            >
              {f}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setFavoritesOnly((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-[9px] px-3 py-1.5 text-xs font-semibold ${
              favoritesOnly ? 'bg-[#F1F5F9] text-[#0F172A]' : 'bg-[#F8FAFC] text-[#64748B]'
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${favoritesOnly ? 'fill-[#3730A3] text-[#3730A3]' : ''}`} />
            Favorites
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute top-2.5 left-3 h-3.5 w-3.5 text-[#64748B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search files or tags..."
              className="lux-input py-1.5 pr-3 pl-8 text-xs"
            />
          </div>
          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as typeof kindFilter)}
            className="lux-input px-3 py-1.5 text-xs font-medium"
          >
            <option value="all">All Types</option>
            <option value="image">Images</option>
            <option value="gif">GIFs</option>
            <option value="video">Videos</option>
          </select>
        </div>
      </div>

      {/* Asset Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="lux-card h-56 animate-pulse" />
          ))}
        </div>
      ) : assets.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-[#CBD5E1] bg-white p-12 text-center">
          <ImageIcon className="mx-auto h-10 w-10 text-[#CBD5E1]" />
          <h3 className="mt-3 font-display text-sm font-bold text-[#0F172A]">No media assets found</h3>
          <p className="mt-1 text-xs text-[#64748B]">
            Upload images, GIFs, or videos above to organize your brand asset library.
          </p>
        </div>
      ) : viewMode === 'list' ? (
        <div className="lux-table-wrap">
          <table className="lux-table">
            <thead>
              <tr>
                <th>Asset</th>
                <th>Folder</th>
                <th>Type</th>
                <th>Size</th>
                <th>Uploaded</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {assets.map((asset) => (
                <tr key={asset.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      {asset.media_kind === 'image' || asset.media_kind === 'gif' ? (
                        <img
                          src={asset.url}
                          alt={asset.original_name}
                          className="h-9 w-9 rounded-[6px] border border-[#E2E8F0] object-cover"
                        />
                      ) : (
                        <div className="flex h-9 w-9 items-center justify-center rounded-[6px] bg-[#0F172A] text-[#3730A3]">
                          <Film className="h-4 w-4" />
                        </div>
                      )}
                      <div>
                        <div className="font-semibold text-[#0F172A]">{asset.original_name}</div>
                        {asset.description && (
                          <div className="text-[11px] text-[#64748B]">{asset.description}</div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="rounded bg-[#F1F5F9]/70 px-2 py-0.5 text-[11px] font-medium text-[#0F172A]">
                      {asset.folder}
                    </span>
                  </td>
                  <td className="uppercase text-xs text-[#64748B]">{asset.media_kind}</td>
                  <td className="tabular-nums text-xs text-[#64748B]">{formatBytes(asset.size_bytes)}</td>
                  <td className="text-xs text-[#64748B]">{asset.created_at.slice(0, 10)}</td>
                  <td className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        onClick={() => toggleFavorite(asset)}
                        className="rounded p-1.5 text-[#64748B] hover:bg-[#F8FAFC]"
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${
                            asset.is_favorite ? 'fill-[#3730A3] text-[#3730A3]' : ''
                          }`}
                        />
                      </button>
                      <button
                        onClick={() => setPreviewAsset(asset)}
                        className="rounded p-1.5 text-[#64748B] hover:bg-[#F8FAFC]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      {canUpload && (
                        <button
                          onClick={() => setDeleteTarget(asset)}
                          className="rounded p-1.5 text-[#64748B] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => onUseMediaInPost(asset)}
                        className="lux-btn-secondary ml-1 inline-flex items-center gap-1 px-2.5 py-1 text-xs text-[#3730A3]"
                      >
                        <Send className="h-3 w-3" /> Use
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {assets.map((asset) => (
            <div key={asset.id} className="lux-card group overflow-hidden">
              <div className="relative h-44 bg-[#F1F5F9]/45">
                {asset.media_kind === 'image' || asset.media_kind === 'gif' ? (
                  <img src={asset.url} alt={asset.original_name} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-[#0F172A] text-white">
                    <Film className="h-8 w-8 text-[#3730A3]" />
                    <span className="mt-1 text-xs font-medium">Video Asset</span>
                  </div>
                )}
                <span className="absolute top-2.5 left-2.5 rounded-md bg-[#0F172A]/80 px-2 py-0.5 text-[10px] font-semibold text-white">
                  {asset.folder}
                </span>
                <button
                  type="button"
                  onClick={() => toggleFavorite(asset)}
                  className="absolute top-2.5 right-2.5 rounded-md bg-white/90 p-1 text-[#64748B] hover:text-[#3730A3]"
                >
                  <Star className={`h-3.5 w-3.5 ${asset.is_favorite ? 'fill-[#3730A3] text-[#3730A3]' : ''}`} />
                </button>
              </div>

              <div className="space-y-2 p-4">
                <div>
                  <div className="truncate text-xs font-semibold text-[#0F172A]">{asset.original_name}</div>
                  <div className="text-[11px] text-[#64748B]">
                    {asset.media_kind.toUpperCase()} • {formatBytes(asset.size_bytes)} •{' '}
                    {asset.created_at.slice(0, 10)}
                  </div>
                </div>
                {asset.description && <p className="line-clamp-1 text-[11px] text-[#64748B]">{asset.description}</p>}
                <div className="flex items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2.5">
                  <div className="flex items-center gap-1">
                    <button onClick={() => setPreviewAsset(asset)} className="rounded p-1.5 text-[#64748B] hover:bg-[#F8FAFC]">
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    {canUpload && (
                      <>
                        <button
                          onClick={() => {
                            setEditingAsset(asset);
                            setEditName(asset.original_name);
                            setEditDesc(asset.description || '');
                          }}
                          className="rounded p-1.5 text-[#64748B] hover:bg-[#F8FAFC]"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => setDeleteTarget(asset)} className="rounded p-1.5 text-[#64748B] hover:text-[#B91C1C]">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                  <button
                    onClick={() => onUseMediaInPost(asset)}
                    className="lux-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-xs text-[#3730A3]"
                  >
                    <Send className="h-3 w-3" /> Use
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Rename Modal */}
      {editingAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4 backdrop-blur-[2px]">
          <div className="lux-card w-full max-w-md space-y-4 p-6">
            <h3 className="font-display text-sm font-bold text-[#0F172A]">Rename &amp; Describe Asset</h3>
            <input value={editName} onChange={(e) => setEditName(e.target.value)} className="lux-input w-full px-3 py-2 text-sm" />
            <input value={editDesc} onChange={(e) => setEditDesc(e.target.value)} placeholder="Asset description" className="lux-input w-full px-3 py-2 text-sm" />
            <div className="flex justify-end gap-2">
              <button onClick={() => setEditingAsset(null)} className="lux-btn-secondary px-4 py-2 text-xs">Cancel</button>
              <button onClick={saveAssetRename} className="lux-btn-primary px-4 py-2 text-xs">Save</button>
            </div>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/75 p-4 backdrop-blur-[2px]">
          <div className="lux-card w-full max-w-2xl overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
              <span className="truncate text-sm font-semibold text-[#0F172A]">{previewAsset.original_name}</span>
              <button onClick={() => setPreviewAsset(null)} className="rounded-lg p-1 text-[#64748B]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex max-h-[75vh] items-center justify-center bg-[#1E1D1A] p-4">
              {previewAsset.media_kind === 'video' ? (
                <video src={previewAsset.url} controls autoPlay className="max-h-[65vh] rounded-lg" />
              ) : (
                <img src={previewAsset.url} alt={previewAsset.original_name} className="max-h-[65vh] rounded-lg object-contain" />
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Media Asset?"
        description={`Permanently delete "${deleteTarget?.original_name}" from your workspace library?`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
