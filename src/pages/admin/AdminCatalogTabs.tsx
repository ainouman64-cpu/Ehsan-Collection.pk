import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Edit3,
  Eye,
  Film,
  Image as ImageIcon,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatPKR, formatShortDate } from '../../lib/format';
import type { Category, CollectionConfig, Coupon, MediaFile, Product, ProductGender } from '../../types';
import { CARD_CLS, fileToDataUrl, formatBytes, INPUT_CLS, SUBCARD_CLS, TH_CLS } from './adminUtils';

export interface AdminCategoryItem extends Category {
  productCount?: number;
}

export interface AdminMediaItem extends MediaFile {
  usedBy?: string[];
}

// ============================================================================
// 1. CATEGORY MANAGEMENT TAB
// ============================================================================
export function AdminCategoriesTab({
  categories,
  canCreate = true,
  canEdit = true,
  canDelete = true,
  onRefresh,
  onNotify,
}: {
  categories: AdminCategoryItem[];
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Partial<AdminCategoryItem> | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [deletingCat, setDeletingCat] = useState<AdminCategoryItem | null>(null);
  const [reassignTargetId, setReassignTargetId] = useState('');
  const [deleting, setDeleting] = useState(false);

  const sorted = useMemo(
    () => [...categories].sort((a, b) => a.displayOrder - b.displayOrder),
    [categories],
  );

  const filtered = sorted.filter((c) => {
    const q = search.trim().toLowerCase();
    return !q || c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q);
  });

  const openCreate = () => {
    setIsNew(true);
    setEditing({
      name: '',
      slug: '',
      gender: 'women',
      parentId: null,
      description: '',
      imageUrl: '',
      displayOrder: sorted.length + 1,
      isActive: true,
      seoTitle: '',
      seoDescription: '',
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    setUploading(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await apiRequest<{ url: string }>('/api/admin/upload', {
        method: 'POST',
        authMode: 'admin',
        body: JSON.stringify({ dataUrl, category: 'category', alt: editing.name || file.name }),
      });
      setEditing({ ...editing, imageUrl: res.url });
      onNotify('Category banner uploaded.');
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      if (isNew) {
        await apiRequest('/api/admin/categories', {
          method: 'POST',
          authMode: 'admin',
          body: JSON.stringify(editing),
        });
        onNotify('Category created.');
      } else {
        await apiRequest(`/api/admin/categories/${editing.id}`, {
          method: 'PUT',
          authMode: 'admin',
          body: JSON.stringify(editing),
        });
        onNotify('Category updated.');
      }
      setEditing(null);
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const moveOrder = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= sorted.length) return;
    const next = [...sorted];
    [next[index], next[target]] = [next[target], next[index]];
    try {
      await apiRequest('/api/admin/categories/reorder', {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify({ orderedIds: next.map((c) => c.id) }),
      });
      await onRefresh();
      onNotify('Category display sequence updated.');
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    }
  };

  const toggleActive = async (cat: AdminCategoryItem) => {
    try {
      await apiRequest(`/api/admin/categories/${cat.id}`, {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify({ isActive: !cat.isActive }),
      });
      await onRefresh();
      onNotify(cat.isActive ? 'Category hidden from storefront.' : 'Category activated.', 'info');
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    }
  };

  const executeDelete = async (forceWithoutReassign: boolean) => {
    if (!deletingCat) return;
    setDeleting(true);
    try {
      const params = new URLSearchParams();
      if ((deletingCat.productCount || 0) > 0) {
        if (!forceWithoutReassign && reassignTargetId) {
          params.set('reassignTo', reassignTargetId);
        } else {
          params.set('confirmForce', 'true');
        }
      }
      const q = params.toString() ? `?${params.toString()}` : '';
      await apiRequest(`/api/admin/categories/${deletingCat.id}${q}`, {
        method: 'DELETE',
        authMode: 'admin',
      });
      onNotify(`Category "${deletingCat.name}" deleted.`, 'info');
      setDeletingCat(null);
      setReassignTargetId('');
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#35180F]/40 dark:text-[#F8E8C8]/45 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search categories or slugs..."
            className={`${INPUT_CLS} pl-9`}
          />
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={openCreate}
            className="px-5 py-2.5 bg-[#111111] hover:bg-[#222222] text-[#C69A43] rounded-xl text-xs font-semibold tracking-wider inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> ADD CATEGORY
          </button>
        )}
      </div>

      <div className={`${CARD_CLS} overflow-x-auto`}>
        <table className="w-full text-left text-sm">
          <thead className={TH_CLS}>
            <tr>
              <th className="py-3.5 px-4">Order</th>
              <th className="py-3.5 px-4">Category</th>
              <th className="py-3.5 px-4">Department</th>
              <th className="py-3.5 px-4">Parent</th>
              <th className="py-3.5 px-4 text-right">Products</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#35180F]/10 dark:divide-[#C99A35]/15">
            {filtered.map((cat) => {
              const globalIdx = sorted.findIndex((c) => c.id === cat.id);
              const parentName = cat.parentId
                ? sorted.find((p) => p.id === cat.parentId)?.name || '—'
                : 'Top Level';
              return (
                <tr key={cat.id} className="hover:bg-[#FFF5E4]/60 dark:hover:bg-[#140E0D]/70">
                  <td className="py-3 px-4">
                    <div className="inline-flex items-center gap-1">
                      <span className="font-mono text-xs w-5">{cat.displayOrder}</span>
                      {canEdit && search.trim() === '' && (
                        <>
                          <button
                            type="button"
                            disabled={globalIdx === 0}
                            onClick={() => moveOrder(globalIdx, -1)}
                            aria-label="Move up"
                            className="p-1 rounded border border-[#35180F]/15 dark:border-[#C99A35]/20 disabled:opacity-30"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={globalIdx === sorted.length - 1}
                            onClick={() => moveOrder(globalIdx, 1)}
                            aria-label="Move down"
                            className="p-1 rounded border border-[#35180F]/15 dark:border-[#C99A35]/20 disabled:opacity-30"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-md bg-[#FFF5E4] dark:bg-[#140E0D] border border-[#35180F]/10 overflow-hidden shrink-0">
                        {cat.imageUrl && (
                          <img src={cat.imageUrl} alt={cat.name} className="w-full h-full object-cover" />
                        )}
                      </div>
                      <div>
                        <p className="font-medium">{cat.name}</p>
                        <p className="text-[11px] font-mono text-[#35180F]/55 dark:text-[#F8E8C8]/55">
                          /{cat.slug}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs capitalize">{cat.gender}</td>
                  <td className="py-3 px-4 text-xs text-[#35180F]/70 dark:text-[#F8E8C8]/70">
                    {parentName}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                    {cat.productCount ?? 0}
                  </td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => toggleActive(cat)}
                      className={`px-2 py-0.5 rounded border text-xs font-semibold ${
                        cat.isActive
                          ? 'border-[#C69A43]/40 text-[#9E741E] bg-[#C69A43]/10'
                          : 'border-[#EAE7E1] text-[#111111]/50 bg-[#F8F5EF]'
                      }`}
                    >
                      {cat.isActive ? 'Active' : 'Hidden'}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsNew(false);
                            setEditing({ ...cat });
                          }}
                          className="p-1.5 text-[#111111]/70 hover:text-[#C69A43]"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeletingCat(cat);
                            const fallbackTarget = sorted.find((c) => c.id !== cat.id)?.id || '';
                            setReassignTargetId(fallbackTarget);
                          }}
                          className="p-1.5 text-[#35180F]/45 dark:text-[#F8E8C8]/45 hover:text-red-700"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Category Create / Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className={`${CARD_CLS} max-w-xl w-full p-6 sm:p-7 space-y-4 max-h-[90vh] overflow-y-auto`}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#35180F]/10 dark:border-[#C99A35]/20">
              <h3 className="font-serif text-2xl font-semibold">
                {isNew ? 'Create Category' : `Edit ${editing.name}`}
              </h3>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Category Name *</label>
                <input
                  type="text"
                  required
                  value={editing.name || ''}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Slug (auto if blank)</label>
                <input
                  type="text"
                  value={editing.slug || ''}
                  onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                  className={`${INPUT_CLS} font-mono text-xs`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Department</label>
                <select
                  value={editing.gender || 'women'}
                  onChange={(e) =>
                    setEditing({ ...editing, gender: e.target.value as ProductGender | 'unisex' })
                  }
                  className={INPUT_CLS}
                >
                  <option value="men">Men</option>
                  <option value="women">Women</option>
                  <option value="unisex">Unisex / Shared</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Parent Category (Optional)</label>
                <select
                  value={editing.parentId || ''}
                  onChange={(e) => setEditing({ ...editing, parentId: e.target.value || null })}
                  className={INPUT_CLS}
                >
                  <option value="">None (Top-Level Category)</option>
                  {sorted
                    .filter((c) => c.id !== editing.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Description</label>
              <textarea
                rows={2}
                value={editing.description || ''}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className={INPUT_CLS}
              />
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[200px]">
                <label className="block text-xs font-medium mb-1">Category Banner Image URL</label>
                <input
                  type="text"
                  value={editing.imageUrl || ''}
                  onChange={(e) => setEditing({ ...editing, imageUrl: e.target.value })}
                  className={`${INPUT_CLS} font-mono text-xs`}
                />
              </div>
              <label className="px-3.5 py-2 rounded-lg border border-[#35180F]/20 dark:border-[#C99A35]/30 text-xs font-medium cursor-pointer inline-flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" /> {uploading ? 'Uploading...' : 'Upload Image'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">SEO Title</label>
                <input
                  type="text"
                  value={editing.seoTitle || ''}
                  onChange={(e) => setEditing({ ...editing, seoTitle: e.target.value })}
                  className={INPUT_CLS}
                />
              </div>
              <div className="flex items-center pt-5">
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.isActive !== false}
                    onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
                    className="accent-[#650B19]"
                  />
                  Active on Storefront Navigation
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">SEO Meta Description</label>
              <textarea
                rows={2}
                value={editing.seoDescription || ''}
                onChange={(e) => setEditing({ ...editing, seoDescription: e.target.value })}
                className={INPUT_CLS}
              />
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-[#35180F]/10 dark:border-[#C99A35]/20">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg border border-[#35180F]/20 dark:border-[#C99A35]/30 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2 bg-[#111111] text-[#C69A43] rounded-lg text-xs font-semibold"
              >
                {saving ? 'SAVING...' : 'SAVE CATEGORY'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Deletion Guard Modal (Handles Product Reassignment) */}
      {deletingCat && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => !deleting && setDeletingCat(null)}
        >
          <div
            className={`${CARD_CLS} max-w-md w-full p-6 space-y-4`}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-serif text-2xl font-semibold">Delete Category</h3>
            {(deletingCat.productCount || 0) > 0 ? (
              <div className="space-y-3 text-sm">
                <p className="text-[#35180F]/80 dark:text-[#F8E8C8]/80">
                  <strong>{deletingCat.name}</strong> currently contains{' '}
                  <strong>{deletingCat.productCount} product(s)</strong>. Select a target category to reassign those products safely before deletion:
                </p>
                <div>
                  <label className="block text-xs font-medium mb-1">Reassign Products To</label>
                  <select
                    value={reassignTargetId}
                    onChange={(e) => setReassignTargetId(e.target.value)}
                    className={INPUT_CLS}
                  >
                    {sorted
                      .filter((c) => c.id !== deletingCat.id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => setDeletingCat(null)}
                    className="px-4 py-2 rounded-lg border border-[#35180F]/20 dark:border-[#C99A35]/30 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => executeDelete(true)}
                    className="px-4 py-2 rounded-lg border border-red-300 text-red-700 text-xs font-medium"
                  >
                    Force Delete Only
                  </button>
                  {reassignTargetId && (
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => executeDelete(false)}
                      className="px-5 py-2 rounded-lg bg-[#650B19] text-[#F8E8C8] text-xs font-semibold"
                    >
                      Reassign &amp; Delete
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                <p className="text-sm text-[#35180F]/75 dark:text-[#F8E8C8]/75">
                  Are you sure you want to delete <strong>{deletingCat.name}</strong>?
                </p>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => setDeletingCat(null)}
                    className="px-4 py-2 rounded-lg border border-[#35180F]/20 dark:border-[#C99A35]/30 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => executeDelete(true)}
                    className="px-5 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold"
                  >
                    {deleting ? 'DELETING...' : 'DELETE'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 2. MEDIA LIBRARY TAB
// ============================================================================
export function AdminMediaTab({
  media,
  canCreate = true,
  canEdit = true,
  canDelete = true,
  onRefresh,
  onNotify,
}: {
  media: AdminMediaItem[];
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [catFilter, setCatFilter] = useState<'all' | MediaFile['category']>('all');
  const [uploadCat, setUploadCat] = useState<MediaFile['category']>('general');
  const [search, setSearch] = useState('');
  const [uploading, setUploading] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const [previewItem, setPreviewItem] = useState<AdminMediaItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AdminMediaItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const filtered = media.filter((m) => {
    if (catFilter !== 'all' && m.category !== catFilter) return false;
    const q = search.trim().toLowerCase();
    return (
      !q ||
      m.filename.toLowerCase().includes(q) ||
      (m.alt || '').toLowerCase().includes(q) ||
      m.url.toLowerCase().includes(q)
    );
  });

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const dataUrl = await fileToDataUrl(file);
        await apiRequest('/api/admin/media/upload', {
          method: 'POST',
          authMode: 'admin',
          body: JSON.stringify({ dataUrl, category: uploadCat, alt: file.name }),
        });
      }
      onNotify(`${files.length} media asset(s) uploaded.`);
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleReplace = async (id: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      await apiRequest(`/api/admin/media/${id}/replace`, {
        method: 'POST',
        authMode: 'admin',
        body: JSON.stringify({ dataUrl }),
      });
      onNotify('Asset replaced & all active product/banner references updated.');
      setPreviewItem(null);
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const executeDelete = async (force: boolean) => {
    if (!confirmDelete) return;
    setDeleteBusy(true);
    try {
      const q = force ? '?force=true' : '';
      await apiRequest(`/api/admin/media/${confirmDelete.id}${q}`, {
        method: 'DELETE',
        authMode: 'admin',
      });
      onNotify(`Removed ${confirmDelete.filename}`, 'info');
      setConfirmDelete(null);
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  const copyUrl = (item: AdminMediaItem) => {
    navigator.clipboard?.writeText(item.url);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(''), 1600);
    onNotify('Asset URL copied to clipboard.', 'info');
  };

  return (
    <div className="space-y-5">
      <div className={`${CARD_CLS} p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4`}>
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-[#35180F]/40 dark:text-[#F8E8C8]/45 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search filenames or alt text..."
              className={`${INPUT_CLS} pl-9`}
            />
          </div>
          <select
            aria-label="Filter media category"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value as typeof catFilter)}
            className={`${INPUT_CLS} w-auto text-xs font-medium`}
          >
            <option value="all">All Assets ({media.length})</option>
            <option value="product">Products</option>
            <option value="banner">Banners &amp; Hero</option>
            <option value="category">Categories</option>
            <option value="logo">Branding &amp; Logos</option>
            <option value="video">Videos (MP4 / WebM)</option>
            <option value="general">General</option>
          </select>
        </div>

        {canCreate && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Upload destination category"
              value={uploadCat}
              onChange={(e) => setUploadCat(e.target.value as MediaFile['category'])}
              className={`${INPUT_CLS} w-auto text-xs`}
            >
              <option value="product">Category: Product</option>
              <option value="banner">Category: Banner</option>
              <option value="category">Category: Category</option>
              <option value="logo">Category: Logo</option>
              <option value="general">Category: General</option>
            </select>
            <label className="px-4 py-2.5 bg-[#111111] hover:bg-[#222222] text-[#C69A43] rounded-xl text-xs font-semibold cursor-pointer inline-flex items-center gap-2">
              <Upload className="w-4 h-4" />
              {uploading ? 'UPLOADING...' : 'UPLOAD MEDIA (MAX 15MB)'}
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                disabled={uploading}
                onChange={handleUpload}
                className="hidden"
              />
            </label>
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className={`${CARD_CLS} p-12 text-center text-sm text-[#35180F]/60 dark:text-[#F8E8C8]/60`}>
          No media assets match the current filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {filtered.map((item) => {
            const isVideo = item.mimeType.startsWith('video/');
            return (
              <div key={item.id} className={`${CARD_CLS} overflow-hidden flex flex-col`}>
                <div className="relative aspect-[4/3] bg-[#FFF5E4] dark:bg-[#140E0D] overflow-hidden group">
                  {isVideo ? (
                    <video src={item.url} className="w-full h-full object-cover" muted />
                  ) : (
                    <img
                      src={item.url}
                      alt={item.alt || item.filename}
                      className="w-full h-full object-cover object-top"
                    />
                  )}
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] font-medium uppercase inline-flex items-center gap-1">
                    {isVideo ? <Film className="w-3 h-3" /> : <ImageIcon className="w-3 h-3" />}
                    {item.category}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    className="absolute bottom-2 right-2 px-2.5 py-1 rounded bg-white/95 text-[#35180F] text-[11px] font-medium opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1"
                  >
                    <Eye className="w-3 h-3" /> Inspect
                  </button>
                </div>

                <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-xs font-semibold truncate">{item.filename}</p>
                    <p className="text-[11px] text-[#35180F]/60 dark:text-[#F8E8C8]/60 flex justify-between mt-0.5">
                      <span>{formatBytes(item.sizeBytes)}</span>
                      <span>
                        {item.usedBy && item.usedBy.length > 0
                          ? `Used in ${item.usedBy.length} place(s)`
                          : 'Unlinked'}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 pt-2 border-t border-[#35180F]/10 dark:border-[#C99A35]/20">
                    <button
                      type="button"
                      onClick={() => copyUrl(item)}
                      className="flex-1 py-1.5 rounded border border-[#35180F]/15 dark:border-[#C99A35]/25 text-[11px] font-medium inline-flex items-center justify-center gap-1 hover:border-[#650B19]"
                    >
                      {copiedId === item.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      {copiedId === item.id ? 'Copied' : 'Copy URL'}
                    </button>
                    {canEdit && (
                      <label
                        title="Replace file seamlessly"
                        className="px-2.5 py-1.5 rounded border border-[#35180F]/15 dark:border-[#C99A35]/25 text-[11px] cursor-pointer hover:border-[#650B19]"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                          onChange={(e) => handleReplace(item.id, e)}
                          className="hidden"
                        />
                      </label>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(item)}
                        className="px-2.5 py-1.5 rounded border border-[#35180F]/15 dark:border-[#C99A35]/25 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Preview Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className={`${CARD_CLS} max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-semibold truncate">{previewItem.filename}</h3>
              <button type="button" onClick={() => setPreviewItem(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="rounded-lg overflow-hidden bg-black/5 max-h-[50vh] flex items-center justify-center">
              {previewItem.mimeType.startsWith('video/') ? (
                <video src={previewItem.url} controls className="max-h-[48vh] w-full" />
              ) : (
                <img src={previewItem.url} alt={previewItem.alt || previewItem.filename} className="max-h-[48vh] object-contain" />
              )}
            </div>
            <div className={`${SUBCARD_CLS} p-3 text-xs space-y-1.5`}>
              <p className="font-mono break-all">URL: {previewItem.url}</p>
              <p>
                Uploaded: {formatShortDate(previewItem.createdAt)} · {formatBytes(previewItem.sizeBytes)} ·{' '}
                {previewItem.mimeType}
              </p>
              {previewItem.usedBy && previewItem.usedBy.length > 0 && (
                <div>
                  <span className="font-semibold">Active References:</span>
                  <ul className="list-disc list-inside mt-1">
                    {previewItem.usedBy.map((ref) => (
                      <li key={ref}>{ref}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Warning Modal */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            className={`${CARD_CLS} max-w-md w-full p-6 space-y-4`}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-serif text-2xl font-semibold">Delete Media File</h3>
            {confirmDelete.usedBy && confirmDelete.usedBy.length > 0 ? (
              <div className="space-y-2 text-xs">
                <p className="text-red-700 dark:text-red-300 font-semibold">
                  Warning: This asset is actively used in {confirmDelete.usedBy.length} location(s):
                </p>
                <ul className="list-disc list-inside max-h-32 overflow-y-auto">
                  {confirmDelete.usedBy.map((loc) => (
                    <li key={loc}>{loc}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-sm text-[#35180F]/75 dark:text-[#F8E8C8]/75">
                Permanently remove <strong>{confirmDelete.filename}</strong> from server storage?
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-lg border border-[#35180F]/20 dark:border-[#C99A35]/30 text-xs disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => executeDelete(Boolean(confirmDelete.usedBy?.length))}
                className="px-5 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {deleteBusy ? 'DELETING...' : confirmDelete.usedBy?.length ? 'FORCE DELETE' : 'DELETE'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 3. COUPONS & PROMOTIONS TAB
// ============================================================================
export function AdminCouponsTab({
  coupons,
  products,
  categories,
  canCreate = true,
  canEdit = true,
  canDelete = true,
  onRefresh,
  onNotify,
}: {
  coupons: Coupon[];
  products: Product[];
  categories: AdminCategoryItem[];
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [editing, setEditing] = useState<Partial<Coupon> | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Coupon | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const openCreate = () => {
    setIsNew(true);
    setEditing({
      code: '',
      description: '',
      discountType: 'percentage',
      discountValue: 10,
      maxDiscountAmount: null,
      minOrderValue: 0,
      maxUses: null,
      expiresAt: null,
      isActive: true,
      applicableCategories: [],
      applicableProductIds: [],
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      if (isNew) {
        await apiRequest('/api/admin/coupons', {
          method: 'POST',
          authMode: 'admin',
          body: JSON.stringify(editing),
        });
        onNotify('Promo code created.');
      } else {
        await apiRequest(`/api/admin/coupons/${editing.id}`, {
          method: 'PUT',
          authMode: 'admin',
          body: JSON.stringify(editing),
        });
        onNotify('Promo code updated.');
      }
      setEditing(null);
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c: Coupon) => {
    try {
      await apiRequest(`/api/admin/coupons/${c.id}`, {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify({ isActive: !c.isActive }),
      });
      await onRefresh();
      onNotify(c.isActive ? `Paused ${c.code}` : `Activated ${c.code}`, 'info');
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    }
  };

  const executeDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await apiRequest(`/api/admin/coupons/${deleting.id}`, {
        method: 'DELETE',
        authMode: 'admin',
      });
      onNotify(`Deleted coupon ${deleting.code}.`, 'info');
      setDeleting(null);
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#111111]/65">
          Promotional codes are validated live at storefront checkout &amp; enforced server-side on order placement.
        </p>
        {canCreate && (
          <button
            type="button"
            onClick={openCreate}
            className="px-5 py-2.5 bg-[#111111] hover:bg-[#222222] text-[#C69A43] rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> CREATE PROMO CODE
          </button>
        )}
      </div>

      <div className={`${CARD_CLS} overflow-x-auto`}>
        <table className="w-full text-left text-sm">
          <thead className={TH_CLS}>
            <tr>
              <th className="py-3.5 px-4">Code</th>
              <th className="py-3.5 px-4">Discount</th>
              <th className="py-3.5 px-4">Min Spend</th>
              <th className="py-3.5 px-4">Usage</th>
              <th className="py-3.5 px-4">Expiry</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#35180F]/10 dark:divide-[#C99A35]/15">
            {coupons.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-xs text-[#35180F]/60 dark:text-[#F8E8C8]/60">
                  No promo codes configured yet.
                </td>
              </tr>
            ) : (
              coupons.map((c) => {
                const isExpired = c.expiresAt ? new Date(c.expiresAt).getTime() < Date.now() : false;
                return (
                  <tr key={c.id} className="hover:bg-[#F8F5EF]/70">
                    <td className="py-3 px-4">
                      <span className="font-mono font-bold text-[#111111] inline-flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5 text-[#C69A43]" /> {c.code}
                      </span>
                      {c.description && (
                        <p className="text-[11px] text-[#111111]/60">
                          {c.description}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 font-semibold tabular-nums">
                      <span>{c.discountType === 'percentage' ? `${c.discountValue}% OFF` : formatPKR(c.discountValue)}</span>
                      {c.maxDiscountAmount != null && c.maxDiscountAmount > 0 && (
                        <span className="block text-[10px] font-normal text-[#111111]/60">
                          Max Cap: {formatPKR(c.maxDiscountAmount)}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs tabular-nums">
                      {c.minOrderValue > 0 ? formatPKR(c.minOrderValue) : 'No Minimum'}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums">
                      {c.usedCount} / {c.maxUses ?? '∞'}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {c.expiresAt ? (
                        <span className={isExpired ? 'text-red-600 font-semibold' : ''}>
                          {formatShortDate(c.expiresAt)}
                        </span>
                      ) : (
                        'Never'
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => toggleActive(c)}
                        className={`px-2 py-0.5 rounded border text-xs font-semibold ${
                          c.isActive && !isExpired
                            ? 'border-[#C69A43]/40 text-[#9E741E] bg-[#C69A43]/10'
                            : 'border-[#EAE7E1] text-[#111111]/50 bg-[#F8F5EF]'
                        }`}
                      >
                        {isExpired ? 'Expired' : c.isActive ? 'Active' : 'Paused'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex gap-2">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsNew(false);
                              setEditing({ ...c });
                            }}
                            className="p-1.5 text-[#111111]/70 hover:text-[#C69A43]"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleting(c)}
                            className="p-1.5 text-[#35180F]/45 dark:text-[#F8E8C8]/45 hover:text-red-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Create / Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className={`${CARD_CLS} max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto`}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#35180F]/10 dark:border-[#C99A35]/20">
              <h3 className="font-serif text-2xl font-semibold">
                {isNew ? 'New Promotional Coupon' : `Edit ${editing.code}`}
              </h3>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Coupon Code *</label>
                <input
                  type="text"
                  required
                  value={editing.code || ''}
                  onChange={(e) => setEditing({ ...editing, code: e.target.value.toUpperCase() })}
                  placeholder="EID2026"
                  className={`${INPUT_CLS} font-mono uppercase`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Discount Type</label>
                <select
                  value={editing.discountType || 'percentage'}
                  onChange={(e) =>
                    setEditing({ ...editing, discountType: e.target.value as 'percentage' | 'fixed' })
                  }
                  className={INPUT_CLS}
                >
                  <option value="percentage">Percentage (%)</option>
                  <option value="fixed">Fixed PKR Amount</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  Discount Value ({editing.discountType === 'percentage' ? '%' : 'PKR'}) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={editing.discountType === 'percentage' ? 95 : undefined}
                  value={editing.discountValue ?? 10}
                  onChange={(e) => setEditing({ ...editing, discountValue: Number(e.target.value) })}
                  className={`${INPUT_CLS} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Max Discount Cap (PKR, optional)</label>
                <input
                  type="number"
                  min={0}
                  value={editing.maxDiscountAmount ?? ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      maxDiscountAmount: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  placeholder="e.g. 5000 cap"
                  className={`${INPUT_CLS} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Minimum Order Value (PKR)</label>
                <input
                  type="number"
                  min={0}
                  value={editing.minOrderValue ?? 0}
                  onChange={(e) => setEditing({ ...editing, minOrderValue: Number(e.target.value) })}
                  className={`${INPUT_CLS} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Max Redemptions (blank = unlimited)</label>
                <input
                  type="number"
                  min={1}
                  value={editing.maxUses ?? ''}
                  onChange={(e) =>
                    setEditing({ ...editing, maxUses: e.target.value ? Number(e.target.value) : null })
                  }
                  className={`${INPUT_CLS} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Expiry Date (Optional)</label>
                <input
                  type="date"
                  value={editing.expiresAt ? editing.expiresAt.slice(0, 10) : ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      expiresAt: e.target.value ? `${e.target.value}T23:59:59.000Z` : null,
                    })
                  }
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Campaign Description</label>
              <input
                type="text"
                value={editing.description || ''}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                placeholder="Complimentary Eid Festive Welcome Offer"
                className={INPUT_CLS}
              />
            </div>

            {/* Category Scope */}
            <div>
              <span className="block text-xs font-medium mb-1">
                Restrict to Specific Categories (leave unchecked for storewide)
              </span>
              <div className="max-h-28 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2.5 rounded border border-[#35180F]/15 dark:border-[#C99A35]/25 text-xs">
                {categories.map((cat) => {
                  const checked = (editing.applicableCategories || []).includes(cat.name);
                  return (
                    <label key={cat.id} className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const cur = editing.applicableCategories || [];
                          setEditing({
                            ...editing,
                            applicableCategories: e.target.checked
                              ? [...cur, cat.name]
                              : cur.filter((x) => x !== cat.name),
                          });
                        }}
                        className="accent-[#650B19]"
                      />
                      <span className="truncate">{cat.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Product Scope */}
            <div>
              <span className="block text-xs font-medium mb-1">
                Restrict to Specific Products (optional)
              </span>
              <div className="max-h-28 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2.5 rounded border border-[#35180F]/15 dark:border-[#C99A35]/25 text-xs">
                {products.map((p) => {
                  const checked = (editing.applicableProductIds || []).includes(p.id);
                  return (
                    <label key={p.id} className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const cur = editing.applicableProductIds || [];
                          setEditing({
                            ...editing,
                            applicableProductIds: e.target.checked
                              ? [...cur, p.id]
                              : cur.filter((x) => x !== p.id),
                          });
                        }}
                        className="accent-[#650B19]"
                      />
                      <span className="truncate">{p.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={editing.isActive !== false}
                onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
                className="accent-[#650B19]"
              />
              Coupon is Active
            </label>

            <div className="flex justify-end gap-3 pt-3 border-t border-[#EAE7E1]">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg border border-[#EAE7E1] text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2 bg-[#111111] text-[#C69A43] rounded-lg text-xs font-semibold"
              >
                {saving ? 'SAVING...' : 'SAVE PROMO CODE'}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleting && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setDeleting(null)}
        >
          <div className={`${CARD_CLS} max-w-md w-full p-6 space-y-4`} onClick={(e) => e.stopPropagation()}>
            <h3 className="font-serif text-2xl font-semibold">Delete Promo Code</h3>
            <p className="text-sm">
              Delete coupon <strong>{deleting.code}</strong>? Past orders that used this code remain unaffected.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setDeleting(null)}
                className="px-4 py-2 rounded-lg border border-[#35180F]/20 dark:border-[#C99A35]/30 text-xs disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={executeDelete}
                className="px-5 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {deleteBusy ? 'DELETING...' : 'DELETE COUPON'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 4. COLLECTIONS MANAGEMENT TAB
// ============================================================================
const COLLECTION_FILTER_LABELS: Record<CollectionConfig['filterType'], string> = {
  all: 'All Products',
  gender: 'By Department (Men / Women)',
  new_arrivals: 'New Arrivals',
  best_sellers: 'Best Sellers',
  ready_made: 'Ready Made',
  categories: 'Selected Categories',
};

export function AdminCollectionsTab({
  collections,
  categories,
  canCreate = true,
  canEdit = true,
  canDelete = true,
  onRefresh,
  onNotify,
}: {
  collections: CollectionConfig[];
  categories: AdminCategoryItem[];
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Partial<CollectionConfig> | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingCol, setDeletingCol] = useState<CollectionConfig | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');

  const sorted = useMemo(
    () => [...collections].sort((a, b) => a.displayOrder - b.displayOrder),
    [collections],
  );

  const filtered = sorted.filter((c) => {
    const q = search.trim().toLowerCase();
    return !q || c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q);
  });

  const openCreate = () => {
    setErrorBanner('');
    setIsNew(true);
    setEditing({
      name: '',
      slug: '',
      description: '',
      imageUrl: '',
      filterType: 'categories',
      gender: 'women',
      categoryNames: [],
      displayOrder: sorted.length + 1,
      isActive: true,
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    setUploading(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await apiRequest<{ url: string }>('/api/admin/upload', {
        method: 'POST',
        authMode: 'admin',
        body: JSON.stringify({ dataUrl, category: 'banner', alt: editing.name || file.name }),
      });
      setEditing({ ...editing, imageUrl: res.url });
      onNotify('Collection banner image uploaded.');
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setErrorBanner('');
    try {
      if (isNew) {
        await apiRequest('/api/admin/collections', {
          method: 'POST',
          authMode: 'admin',
          body: JSON.stringify(editing),
        });
        onNotify(`Collection "${editing.name}" created and synced.`);
      } else {
        await apiRequest(`/api/admin/collections/${editing.id}`, {
          method: 'PUT',
          authMode: 'admin',
          body: JSON.stringify(editing),
        });
        onNotify(`Collection "${editing.name}" saved.`);
      }
      setEditing(null);
      await onRefresh();
    } catch (err: unknown) {
      const msg = (err as Error).message || 'Could not save collection.';
      setErrorBanner(msg);
      onNotify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const moveOrder = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= sorted.length) return;
    const next = [...sorted];
    [next[index], next[target]] = [next[target], next[index]];
    setErrorBanner('');
    try {
      await apiRequest('/api/admin/collections/reorder', {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify({ orderedIds: next.map((c) => c.id) }),
      });
      await onRefresh();
      onNotify('Collection ordering saved.');
    } catch (err: unknown) {
      const msg = (err as Error).message || 'Unable to reorder collections.';
      setErrorBanner(msg);
      onNotify(msg, 'error');
    }
  };

  const toggleActive = async (col: CollectionConfig) => {
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/collections/${col.id}`, {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify({ isActive: !col.isActive }),
      });
      await onRefresh();
      onNotify(col.isActive ? `"${col.name}" hidden from storefront.` : `"${col.name}" published live.`, 'info');
    } catch (err: unknown) {
      const msg = (err as Error).message || 'Failed to toggle collection visibility.';
      setErrorBanner(msg);
      onNotify(msg, 'error');
    }
  };

  const executeDelete = async () => {
    if (!deletingCol) return;
    setDeleteBusy(true);
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/collections/${deletingCol.id}`, {
        method: 'DELETE',
        authMode: 'admin',
      });
      onNotify(`Collection "${deletingCol.name}" permanently deleted.`, 'info');
      setDeletingCol(null);
      await onRefresh();
    } catch (err: unknown) {
      const msg = (err as Error).message || 'Failed to delete collection.';
      setErrorBanner(msg);
      onNotify(msg, 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {errorBanner && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-center justify-between gap-3">
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => onRefresh()}
            className="px-3 py-1 rounded bg-rose-700 text-white font-semibold shrink-0"
          >
            Retry Sync
          </button>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#111111]/40 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search collections or slugs..."
            className={`${INPUT_CLS} pl-9`}
          />
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={openCreate}
            className="px-5 py-2.5 bg-[#111111] hover:bg-[#222222] text-[#C69A43] rounded-xl text-xs font-semibold tracking-wider inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> ADD COLLECTION
          </button>
        )}
      </div>

      <div className={`${CARD_CLS} overflow-x-auto`}>
        <table className="w-full text-left text-sm">
          <thead className={TH_CLS}>
            <tr>
              <th className="py-3.5 px-4">Order</th>
              <th className="py-3.5 px-4">Collection</th>
              <th className="py-3.5 px-4">Filter Rule</th>
              <th className="py-3.5 px-4">Storefront Route</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAE7E1]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-xs text-[#111111]/60">
                  No collections match your search.
                </td>
              </tr>
            ) : (
              filtered.map((col) => {
                const globalIdx = sorted.findIndex((c) => c.id === col.id);
                return (
                  <tr key={col.id} className="hover:bg-[#F8F5EF]/70">
                    <td className="py-3 px-4">
                      <div className="inline-flex items-center gap-1">
                        <span className="font-mono text-xs w-5">{col.displayOrder}</span>
                        {canEdit && search.trim() === '' && (
                          <>
                            <button
                              type="button"
                              disabled={globalIdx === 0}
                              onClick={() => moveOrder(globalIdx, -1)}
                              aria-label={`Move ${col.name} up`}
                              className="p-1 rounded border border-[#EAE7E1] disabled:opacity-30"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={globalIdx === sorted.length - 1}
                              onClick={() => moveOrder(globalIdx, 1)}
                              aria-label={`Move ${col.name} down`}
                              className="p-1 rounded border border-[#EAE7E1] disabled:opacity-30"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-md bg-[#F8F5EF] border border-[#EAE7E1] overflow-hidden shrink-0 flex items-center justify-center">
                          {col.imageUrl ? (
                            <img src={col.imageUrl} alt={col.name} className="w-full h-full object-cover" />
                          ) : (
                            <Layers className="w-4 h-4 text-[#C69A43]" />
                          )}
                        </div>
                        <div>
                          <p className="font-medium text-[#111111]">{col.name}</p>
                          {col.description && (
                            <p className="text-[11px] text-[#111111]/60 line-clamp-1 max-w-xs">
                              {col.description}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span className="font-medium">{COLLECTION_FILTER_LABELS[col.filterType]}</span>
                      {col.filterType === 'gender' && col.gender && (
                        <span className="block text-[11px] text-[#9E741E] capitalize">{col.gender}</span>
                      )}
                      {col.filterType === 'categories' && col.categoryNames && col.categoryNames.length > 0 && (
                        <span className="block text-[11px] text-[#111111]/60">
                          {col.categoryNames.join(', ')}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#9E741E]">
                      /collection/{col.slug}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => toggleActive(col)}
                        className={`px-2 py-0.5 rounded border text-xs font-semibold ${
                          col.isActive
                            ? 'border-[#C69A43]/40 text-[#9E741E] bg-[#C69A43]/10'
                            : 'border-[#EAE7E1] text-[#111111]/50 bg-[#F8F5EF]'
                        }`}
                      >
                        {col.isActive ? 'Published' : 'Hidden'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsNew(false);
                              setErrorBanner('');
                              setEditing({ ...col, categoryNames: [...(col.categoryNames || [])] });
                            }}
                            aria-label={`Edit ${col.name}`}
                            className="p-1.5 text-[#111111]/70 hover:text-[#C69A43]"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeletingCol(col)}
                            aria-label={`Delete ${col.name}`}
                            className="p-1.5 text-[#111111]/45 hover:text-red-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Collection Create / Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className={`${CARD_CLS} max-w-xl w-full p-6 sm:p-7 space-y-4 max-h-[90vh] overflow-y-auto`}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EAE7E1]">
              <h3 className="font-serif text-2xl font-semibold">
                {isNew ? 'Create Collection' : `Edit ${editing.name}`}
              </h3>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Collection Name *</label>
                <input
                  type="text"
                  required
                  value={editing.name || ''}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  placeholder="e.g. Festive Couture"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">URL Slug (auto if blank)</label>
                <input
                  type="text"
                  value={editing.slug || ''}
                  onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                  placeholder="festive-couture"
                  className={`${INPUT_CLS} font-mono text-xs`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Collection Product Rule</label>
                <select
                  value={editing.filterType || 'categories'}
                  onChange={(e) =>
                    setEditing({ ...editing, filterType: e.target.value as CollectionConfig['filterType'] })
                  }
                  className={INPUT_CLS}
                >
                  <option value="categories">Specific Categories</option>
                  <option value="gender">Department (Men / Women)</option>
                  <option value="new_arrivals">New Arrivals</option>
                  <option value="best_sellers">Best Sellers</option>
                  <option value="ready_made">Ready Made / Stitched</option>
                  <option value="all">All Products</option>
                </select>
              </div>
              {editing.filterType === 'gender' && (
                <div>
                  <label className="block text-xs font-medium mb-1">Department</label>
                  <select
                    value={editing.gender || 'women'}
                    onChange={(e) => setEditing({ ...editing, gender: e.target.value as 'men' | 'women' })}
                    className={INPUT_CLS}
                  >
                    <option value="men">Men&apos;s Collection</option>
                    <option value="women">Women&apos;s Collection</option>
                  </select>
                </div>
              )}
            </div>

            {editing.filterType === 'categories' && (
              <div>
                <span className="block text-xs font-medium mb-1">Included Categories</span>
                <div className="max-h-32 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2.5 rounded-lg border border-[#EAE7E1] text-xs">
                  {categories.map((cat) => {
                    const checked = (editing.categoryNames || []).includes(cat.name);
                    return (
                      <label key={cat.id} className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const cur = editing.categoryNames || [];
                            setEditing({
                              ...editing,
                              categoryNames: e.target.checked
                                ? [...cur, cat.name]
                                : cur.filter((x) => x !== cat.name),
                            });
                          }}
                          className="accent-[#111111]"
                        />
                        <span className="truncate">{cat.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium mb-1">Collection Description</label>
              <textarea
                rows={2}
                value={editing.description || ''}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className={INPUT_CLS}
              />
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[200px]">
                <label className="block text-xs font-medium mb-1">Banner Image URL</label>
                <input
                  type="text"
                  value={editing.imageUrl || ''}
                  onChange={(e) => setEditing({ ...editing, imageUrl: e.target.value })}
                  className={`${INPUT_CLS} font-mono text-xs`}
                />
              </div>
              <label className="px-3.5 py-2 rounded-lg border border-[#EAE7E1] bg-[#F8F5EF] text-xs font-medium cursor-pointer inline-flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" /> {uploading ? 'Uploading...' : 'Upload Image'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={editing.isActive !== false}
                onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
                className="accent-[#111111]"
              />
              Published on Storefront
            </label>

            <div className="flex justify-end gap-3 pt-3 border-t border-[#EAE7E1]">
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg border border-[#EAE7E1] text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2 bg-[#111111] text-[#C69A43] rounded-lg text-xs font-semibold disabled:opacity-60"
              >
                {saving ? 'SAVING...' : 'SAVE COLLECTION'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Permanent Delete Confirmation Modal */}
      {deletingCol && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => !deleteBusy && setDeletingCol(null)}
        >
          <div className={`${CARD_CLS} max-w-md w-full p-6 space-y-4`} onClick={(e) => e.stopPropagation()}>
            <h3 className="font-serif text-2xl font-semibold">Permanently Delete Collection</h3>
            <p className="text-sm text-[#111111]/80">
              Permanently remove <strong>{deletingCol.name}</strong> (<code>/collection/{deletingCol.slug}</code>)? Any navigation or footer links pointing to this collection will also be cleaned up automatically.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setDeletingCol(null)}
                className="px-4 py-2 rounded-lg border border-[#EAE7E1] text-xs disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={executeDelete}
                className="px-5 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {deleteBusy ? 'DELETING...' : 'DELETE COLLECTION'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

