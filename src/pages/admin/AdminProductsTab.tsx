import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckSquare,
  Copy,
  Edit3,
  FolderOpen,
  ImagePlus,
  Layers,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatPKR } from '../../lib/format';
import type {
  Category,
  MediaFile,
  Product,
  ProductColor,
  ProductGender,
  ProductStatus,
  ProductVariant,
} from '../../types';
import { CARD_CLS, fileToDataUrl, INPUT_CLS, SUBCARD_CLS, TH_CLS } from './adminUtils';

interface AdminProductsTabProps {
  products: Product[];
  categories: Category[];
  mediaLibrary: MediaFile[];
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const FALLBACK_MEN_CATEGORIES = [
  "Men's Unstitched Suits",
  "Men's Stitched Clothing",
  "Men's Casual Wear",
  "Men's Formal Wear",
  "Men's Premium Collection",
];

const FALLBACK_WOMEN_CATEGORIES = [
  "Women's Unstitched Suits",
  "Women's Stitched Suits",
  "Women's Casual Wear",
  "Women's Formal Wear",
  "Women's Luxury Collection",
];

const DEFAULT_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'Unstitched 4.5m', 'Unstitched 3-Piece'];

type EditorSection = 'basic' | 'pricing' | 'gallery' | 'variants' | 'seo';

export function AdminProductsTab({
  products,
  categories,
  mediaLibrary,
  canCreate = true,
  canEdit = true,
  canDelete = true,
  onRefresh,
  onNotify,
}: AdminProductsTabProps) {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<'all' | 'men' | 'women'>('all');
  const [catFilter, setCatFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ProductStatus>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'price_asc' | 'price_desc' | 'stock_asc' | 'name_asc'>('newest');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [editorTab, setEditorTab] = useState<EditorSection>('basic');
  const [showMediaPicker, setShowMediaPicker] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#111111');
  const [customSize, setCustomSize] = useState('');
  const [tagsInput, setTagsInput] = useState('');

  const allCategoryNames = useMemo(() => {
    const names = new Set<string>([
      ...categories.map((c) => c.name),
      ...products.map((p) => p.category),
    ]);
    return Array.from(names).sort();
  }, [categories, products]);

  const getCategoryOptionsForGender = (gender: ProductGender) => {
    const dynamic = categories
      .filter((c) => c.gender === gender || c.gender === 'unisex')
      .map((c) => c.name);
    const fallback = gender === 'men' ? FALLBACK_MEN_CATEGORIES : FALLBACK_WOMEN_CATEGORIES;
    return Array.from(new Set([...dynamic, ...fallback]));
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      const effectiveStatus: ProductStatus =
        p.status || (p.isPublished ? (p.stockQuantity <= 0 ? 'Out of Stock' : 'Active') : 'Draft');
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q) ||
        (p.tags || []).some((t) => t.toLowerCase().includes(q));
      const matchDept = deptFilter === 'all' || p.gender === deptFilter;
      const matchCat = catFilter === 'all' || p.category === catFilter;
      const matchStatus = statusFilter === 'all' || effectiveStatus === statusFilter;
      const matchStock =
        stockFilter === 'all'
          ? true
          : stockFilter === 'out'
            ? p.stockQuantity <= 0
            : p.stockQuantity > 0 && p.stockQuantity <= p.lowStockThreshold;
      return matchSearch && matchDept && matchCat && matchStatus && matchStock;
    });

    const sorted = [...list];
    if (sortBy === 'price_asc') {
      sorted.sort((a, b) => (a.discountPrice ?? a.price) - (b.discountPrice ?? b.price));
    } else if (sortBy === 'price_desc') {
      sorted.sort((a, b) => (b.discountPrice ?? b.price) - (a.discountPrice ?? a.price));
    } else if (sortBy === 'stock_asc') {
      sorted.sort((a, b) => a.stockQuantity - b.stockQuantity);
    } else if (sortBy === 'name_asc') {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    } else {
      sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return sorted;
  }, [products, search, deptFilter, catFilter, statusFilter, stockFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const openCreateModal = () => {
    setIsNew(true);
    setEditorTab('basic');
    setTagsInput('Luxury, Heritage');
    const defaultCat = getCategoryOptionsForGender('women')[0] || "Women's Luxury Collection";
    setEditing({
      name: '',
      slug: '',
      sku: `EC-${Math.floor(100 + Math.random() * 900)}`,
      brand: 'EHSAN COLLECTION',
      shortDescription: '',
      description: '',
      gender: 'women',
      category: defaultCat,
      subcategory: '',
      tags: ['Luxury', 'Heritage'],
      status: 'Active',
      price: 15000,
      discountPrice: null,
      costPrice: null,
      images: [],
      sizes: ['S', 'M', 'L'],
      colors: [{ name: 'Obsidian Black', hex: '#111111' }],
      variants: [],
      relatedProductIds: [],
      fabricDetails: '100% Pure Silk & Cotton',
      stockQuantity: 10,
      lowStockThreshold: 5,
      isPublished: true,
      isFeatured: false,
      isNewArrival: true,
      isBestSeller: false,
      seasonalTag: 'New Season',
      seoTitle: '',
      seoDescription: '',
      ogImage: '',
    });
  };

  const openEditModal = (product: Product) => {
    setIsNew(false);
    setEditorTab('basic');
    setTagsInput((product.tags || []).join(', '));
    setEditing({
      ...product,
      variants: product.variants ? product.variants.map((v) => ({ ...v })) : [],
      relatedProductIds: product.relatedProductIds ? [...product.relatedProductIds] : [],
      status: product.status || (product.isPublished ? 'Active' : 'Draft'),
    });
  };

  const handleDuplicate = async (product: Product) => {
    try {
      const res = await apiRequest<{ product: Product }>(`/api/admin/products/${product.id}/duplicate`, {
        method: 'POST',
        authMode: 'admin',
      });
      onNotify(`Created draft duplicate: ${res.product.sku}`);
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    }
  };

  const handleBulkAction = async (action: string) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await apiRequest<{ affected: number }>('/api/admin/products/bulk', {
        method: 'POST',
        authMode: 'admin',
        body: JSON.stringify({ ids: selectedIds, action }),
      });
      onNotify(`Bulk action applied to ${res.affected} product(s).`);
      setSelectedIds([]);
      setConfirmBulkDelete(false);
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, replaceIndex?: number) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !editing) return;
    setUploading(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of Array.from(files)) {
        const dataUrl = await fileToDataUrl(file);
        const res = await apiRequest<{ url: string }>('/api/admin/upload', {
          method: 'POST',
          authMode: 'admin',
          body: JSON.stringify({ dataUrl, category: 'product', alt: editing.name || file.name }),
        });
        uploadedUrls.push(res.url);
      }

      const currentImages = [...(editing.images || [])];
      if (replaceIndex !== undefined && uploadedUrls[0]) {
        currentImages[replaceIndex] = uploadedUrls[0];
      } else {
        currentImages.push(...uploadedUrls);
      }
      setEditing({ ...editing, images: currentImages, isSampleVisual: false });
      onNotify('Image uploaded to server & added to Media Library.');
    } catch (err: unknown) {
      onNotify((err as Error).message || 'Image upload failed.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleOgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    setUploading(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await apiRequest<{ url: string }>('/api/admin/upload', {
        method: 'POST',
        authMode: 'admin',
        body: JSON.stringify({ dataUrl, category: 'product', alt: `${editing.name || 'Product'} OG` }),
      });
      setEditing({ ...editing, ogImage: res.url });
      onNotify('OpenGraph image uploaded.');
    } catch (err: unknown) {
      onNotify((err as Error).message || 'Upload failed.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const toggleSize = (sz: string) => {
    if (!editing) return;
    const current = editing.sizes || [];
    const next = current.includes(sz) ? current.filter((s) => s !== sz) : [...current, sz];
    setEditing({ ...editing, sizes: next });
  };

  const addColor = () => {
    if (!editing || !newColorName.trim()) return;
    const next: ProductColor[] = [
      ...(editing.colors || []),
      { name: newColorName.trim(), hex: newColorHex },
    ];
    setEditing({ ...editing, colors: next });
    setNewColorName('');
  };

  const generateVariantMatrix = () => {
    if (!editing) return;
    const sizes = editing.sizes && editing.sizes.length > 0 ? editing.sizes : ['Standard'];
    const colors = editing.colors && editing.colors.length > 0 ? editing.colors : [{ name: 'Default', hex: '#650B19' }];
    const baseSku = (editing.sku || 'EC-ITEM').toUpperCase();
    const existing = editing.variants || [];
    const matrix: ProductVariant[] = [];
    for (const sz of sizes) {
      for (const col of colors) {
        const match = existing.find((v) => v.size === sz && v.color === col.name);
        if (match) {
          matrix.push(match);
        } else {
          const szCode = sz.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'STD';
          const colCode = col.name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'CLR';
          matrix.push({
            id: `var-${szCode}-${colCode}-${Math.random().toString(36).slice(2, 6)}`,
            sku: `${baseSku}-${szCode}-${colCode}`,
            size: sz,
            color: col.name,
            stockQuantity: Math.max(1, Math.floor((editing.stockQuantity ?? 5) / Math.max(1, sizes.length * colors.length)) || 5),
            priceOverride: null,
          });
        }
      }
    }
    const total = matrix.reduce((sum, v) => sum + v.stockQuantity, 0);
    setEditing({ ...editing, variants: matrix, stockQuantity: total });
    onNotify(`Generated ${matrix.length} size/color variations.`, 'info');
  };

  const addSingleVariant = () => {
    if (!editing) return;
    const baseSku = (editing.sku || 'EC').toUpperCase();
    const nextVar: ProductVariant = {
      id: `var-${Date.now().toString(36)}`,
      sku: `${baseSku}-V${(editing.variants?.length || 0) + 1}`,
      size: editing.sizes?.[0] || 'M',
      color: editing.colors?.[0]?.name || 'Burgundy',
      stockQuantity: 5,
      priceOverride: null,
    };
    const nextList = [...(editing.variants || []), nextVar];
    setEditing({
      ...editing,
      variants: nextList,
      stockQuantity: nextList.reduce((sum, v) => sum + v.stockQuantity, 0),
    });
  };

  const moveImage = (idx: number, dir: -1 | 1) => {
    if (!editing) return;
    const imgs = [...(editing.images || [])];
    const target = idx + dir;
    if (target < 0 || target >= imgs.length) return;
    [imgs[idx], imgs[target]] = [imgs[target], imgs[idx]];
    setEditing({ ...editing, images: imgs });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (editing.discountPrice && editing.price && editing.discountPrice >= editing.price) {
      onNotify('Discount price must be lower than the regular price.', 'error');
      return;
    }

    const parsedTags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const payload = {
      ...editing,
      tags: parsedTags,
      isPublished: editing.status === 'Active' || editing.status === 'Out of Stock',
    };

    setSaving(true);
    try {
      if (isNew) {
        await apiRequest('/api/admin/products', {
          method: 'POST',
          authMode: 'admin',
          body: JSON.stringify(payload),
        });
        onNotify('Product created.');
      } else {
        await apiRequest(`/api/admin/products/${editing.id}`, {
          method: 'PUT',
          authMode: 'admin',
          body: JSON.stringify(payload),
        });
        onNotify('Product updated.');
      }
      setEditing(null);
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const executeDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/admin/products/${confirmDelete.id}`, {
        method: 'DELETE',
        authMode: 'admin',
      });
      onNotify(`Deleted "${confirmDelete.name}".`, 'info');
      setConfirmDelete(null);
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setDeleting(false);
    }
  };

  const togglePublish = async (product: Product) => {
    if (!canEdit) return;
    const nextPub = !product.isPublished;
    try {
      await apiRequest(`/api/admin/products/${product.id}`, {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify({
          isPublished: nextPub,
          status: nextPub ? (product.stockQuantity <= 0 ? 'Out of Stock' : 'Active') : 'Draft',
        }),
      });
      await onRefresh();
      onNotify(nextPub ? 'Product published.' : 'Product moved to Draft.', 'info');
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    }
  };

  const allOnPageSelected =
    paginated.length > 0 && paginated.every((p) => selectedIds.includes(p.id));

  const toggleSelectAllPage = () => {
    if (allOnPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !paginated.some((p) => p.id === id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...paginated.map((p) => p.id)])));
    }
  };

  const variantStockTotal =
    editing?.variants && editing.variants.length > 0
      ? editing.variants.reduce((sum, v) => sum + Math.max(0, Number(v.stockQuantity || 0)), 0)
      : null;

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className={`${CARD_CLS} p-4 space-y-3`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#111111]/40 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, SKU, category, brand, tags..."
              className={`${INPUT_CLS} pl-9`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canCreate && (
              <button
                type="button"
                onClick={openCreateModal}
                className="px-5 py-2.5 bg-[#111111] hover:bg-[#222222] text-[#C69A43] rounded-xl transition-colors text-xs font-semibold tracking-wider inline-flex items-center gap-2 shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> ADD NEW PRODUCT
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by department"
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value as 'all' | 'men' | 'women');
              setPage(1);
            }}
            className={`${INPUT_CLS} w-auto text-xs font-medium`}
          >
            <option value="all">All Departments</option>
            <option value="men">Men&apos;s Collection</option>
            <option value="women">Women&apos;s Collection</option>
          </select>

          <select
            aria-label="Filter by category"
            value={catFilter}
            onChange={(e) => {
              setCatFilter(e.target.value);
              setPage(1);
            }}
            className={`${INPUT_CLS} w-auto text-xs font-medium`}
          >
            <option value="all">All Categories</option>
            {allCategoryNames.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by product status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | ProductStatus);
              setPage(1);
            }}
            className={`${INPUT_CLS} w-auto text-xs font-medium`}
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Draft">Draft</option>
            <option value="Archived">Archived</option>
            <option value="Out of Stock">Out of Stock</option>
          </select>

          <select
            aria-label="Filter by stock level"
            value={stockFilter}
            onChange={(e) => {
              setStockFilter(e.target.value as 'all' | 'low' | 'out');
              setPage(1);
            }}
            className={`${INPUT_CLS} w-auto text-xs font-medium`}
          >
            <option value="all">All Stock Levels</option>
            <option value="low">Low Stock Alerts</option>
            <option value="out">Out of Stock</option>
          </select>

          <select
            aria-label="Sort products"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className={`${INPUT_CLS} w-auto text-xs font-medium`}
          >
            <option value="newest">Sort: Newest</option>
            <option value="name_asc">Sort: Name A–Z</option>
            <option value="price_asc">Sort: Price Low–High</option>
            <option value="price_desc">Sort: Price High–Low</option>
            <option value="stock_asc">Sort: Lowest Stock</option>
          </select>
        </div>

        {/* Bulk Action Bar */}
        {selectedIds.length > 0 && canEdit && (
          <div className={`${SUBCARD_CLS} p-3 flex flex-wrap items-center justify-between gap-3`}>
            <span className="text-xs font-semibold text-[#111111] inline-flex items-center gap-1.5">
              <CheckSquare className="w-4 h-4 text-[#C69A43]" />
              {selectedIds.length} product(s) selected
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => handleBulkAction('publish')}
                className="px-3 py-1.5 rounded-lg bg-[#111111] text-[#C69A43] text-xs font-semibold hover:bg-[#222222]"
              >
                Publish
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => handleBulkAction('draft')}
                className="px-3 py-1.5 rounded-lg bg-white border border-[#EAE7E1] text-xs font-medium hover:border-[#C69A43]"
              >
                Move to Draft
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => handleBulkAction('archive')}
                className="px-3 py-1.5 rounded-lg bg-white border border-[#EAE7E1] text-xs font-medium hover:border-[#C69A43]"
              >
                Archive
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => handleBulkAction('featured_on')}
                className="px-3 py-1.5 rounded-lg bg-white border border-[#EAE7E1] text-xs font-medium hover:border-[#C69A43]"
              >
                Mark Featured
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => handleBulkAction('featured_off')}
                className="px-3 py-1.5 rounded-lg bg-white border border-[#EAE7E1] text-xs font-medium hover:border-[#C69A33]"
              >
                Unfeature
              </button>
              {canDelete && (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => setConfirmBulkDelete(true)}
                  className="px-3 py-1.5 rounded-lg bg-red-700 text-white text-xs font-medium hover:bg-red-800"
                >
                  Delete Selected
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-2.5 py-1.5 text-xs text-[#111111]/65 hover:underline"
              >
                Clear
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Product Catalog Table */}
      <div className={`${CARD_CLS} overflow-x-auto`}>
        <table className="w-full text-left text-sm">
          <thead className={TH_CLS}>
            <tr>
              <th className="py-3.5 px-4 w-10">
                <input
                  type="checkbox"
                  aria-label="Select all products on page"
                  checked={allOnPageSelected}
                  onChange={toggleSelectAllPage}
                  className="accent-[#650B19]"
                />
              </th>
              <th className="py-3.5 px-4">Product</th>
              <th className="py-3.5 px-4">SKU</th>
              <th className="py-3.5 px-4">Category</th>
              <th className="py-3.5 px-4 text-right">Price</th>
              <th className="py-3.5 px-4 text-right">Stock</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAE7E1]">
            {paginated.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-xs text-[#111111]/60">
                  No garments match the current filter.
                </td>
              </tr>
            ) : (
              paginated.map((p) => {
                const statusLabel: ProductStatus =
                  p.status || (p.isPublished ? (p.stockQuantity <= 0 ? 'Out of Stock' : 'Active') : 'Draft');
                const sellPrice = p.discountPrice ?? p.price;
                const marginPct =
                  p.costPrice != null && p.costPrice > 0 && sellPrice > 0
                    ? Math.round(((sellPrice - p.costPrice) / sellPrice) * 100)
                    : null;
                return (
                  <tr key={p.id} className="hover:bg-[#F8F5EF]/70 transition-colors">
                    <td className="py-3 px-4">
                      <input
                        type="checkbox"
                        aria-label={`Select ${p.name}`}
                        checked={selectedIds.includes(p.id)}
                        onChange={() =>
                          setSelectedIds((prev) =>
                            prev.includes(p.id) ? prev.filter((i) => i !== p.id) : [...prev, p.id],
                          )
                        }
                        className="accent-[#111111]"
                      />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-12 rounded-md bg-[#F8F5EF] border border-[#EAE7E1] shrink-0 overflow-hidden">
                          {p.images[0] && (
                            <img
                              src={p.images[0]}
                              alt={p.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover object-top"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-[#111111] truncate max-w-[230px]">
                            {p.name}
                          </p>
                          <p className="text-[11px] text-[#111111]/55">
                            {p.gender === 'men' ? 'Men' : 'Women'}
                            {p.variants && p.variants.length > 0 && ` · ${p.variants.length} Variants`}
                            {p.isFeatured && ' · Featured'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs">{p.sku}</td>
                    <td className="py-3 px-4 text-xs text-[#111111]/75">
                      {p.category}
                      {p.subcategory && (
                        <span className="block text-[10px] text-[#111111]/50">
                          {p.subcategory}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      <span className="font-semibold text-[#111111]">
                        {formatPKR(sellPrice)}
                      </span>
                      {p.discountPrice && (
                        <span className="block text-[11px] text-[#111111]/45 line-through">
                          {formatPKR(p.price)}
                        </span>
                      )}
                      {marginPct !== null && (
                        <span className="block text-[10px] font-mono text-emerald-700">
                          Margin {marginPct}%
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums font-medium">
                      <span
                        className={
                          p.stockQuantity <= 0
                            ? 'text-red-700'
                            : p.stockQuantity <= p.lowStockThreshold
                              ? 'text-amber-700'
                              : 'text-[#111111]'
                        }
                      >
                        {p.stockQuantity}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => togglePublish(p)}
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-lg border ${
                          statusLabel === 'Active'
                            ? 'border-[#C69A43]/40 text-[#9E741E] bg-[#C69A43]/10'
                            : statusLabel === 'Out of Stock'
                              ? 'border-red-300 text-red-700 bg-red-50'
                              : 'border-[#EAE7E1] text-[#111111]/60 bg-[#F8F5EF]'
                        }`}
                      >
                        {statusLabel}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            aria-label={`Edit ${p.name}`}
                            title="Edit Product"
                            className="p-1.5 text-[#111111]/70 hover:text-[#C69A43] cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        {canCreate && (
                          <button
                            type="button"
                            onClick={() => handleDuplicate(p)}
                            aria-label={`Duplicate ${p.name}`}
                            title="Duplicate to Draft"
                            className="p-1.5 text-[#111111]/60 hover:text-[#C69A43] cursor-pointer"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(p)}
                            aria-label={`Delete ${p.name}`}
                            title="Delete Product"
                            className="p-1.5 text-[#111111]/45 hover:text-red-700 cursor-pointer"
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

        {/* Pagination Footer */}
        <div className="px-4 py-3 border-t border-[#EAE7E1] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-[#111111]/65">
            <span>
              Showing {filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
              {Math.min(safePage * pageSize, filtered.length)} of {filtered.length} products
            </span>
            <select
              aria-label="Products per page"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="rounded border border-[#EAE7E1] bg-white px-2 py-1 text-xs"
            >
              <option value={10}>10 / page</option>
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded border border-[#EAE7E1] disabled:opacity-40"
            >
              Previous
            </button>
            <span className="px-2 font-mono">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded border border-[#EAE7E1] disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Bulk Delete Confirmation */}
      {confirmBulkDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => !bulkBusy && setConfirmBulkDelete(false)}
        >
          <div
            className={`${CARD_CLS} max-w-md w-full p-6 space-y-4`}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-serif text-2xl font-semibold">Confirm Bulk Deletion</h3>
            <p className="text-sm text-[#35180F]/75 dark:text-[#F8E8C8]/75">
              Permanently remove <strong>{selectedIds.length} selected product(s)</strong> from the catalog? Existing order history will remain intact.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => setConfirmBulkDelete(false)}
                className="px-4 py-2 rounded-lg border border-[#35180F]/20 dark:border-[#C99A35]/30 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => handleBulkAction('delete')}
                className="px-5 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold"
              >
                {bulkBusy ? 'DELETING...' : 'DELETE SELECTED'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Single Delete Confirmation Modal */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => !deleting && setConfirmDelete(null)}
        >
          <div
            className={`${CARD_CLS} max-w-md w-full p-6 space-y-4`}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-serif text-2xl font-semibold">Confirm Product Removal</h3>
            <p className="text-sm text-[#35180F]/75 dark:text-[#F8E8C8]/75">
              Are you sure you want to permanently remove <strong>{confirmDelete.name}</strong> ({confirmDelete.sku}) from the catalog?
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-lg border border-[#35180F]/20 dark:border-[#C99A35]/30 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={executeDelete}
                className="px-5 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold disabled:opacity-60"
              >
                {deleting ? 'DELETING...' : 'DELETE PRODUCT'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Enterprise Product Studio Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className={`${CARD_CLS} w-full max-w-4xl max-h-[92vh] overflow-y-auto p-6 sm:p-8 space-y-5`}>
            <div className="flex items-center justify-between pb-3 border-b border-[#35180F]/10 dark:border-[#C99A35]/20">
              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-[#C99A35] font-semibold">
                  Enterprise Product Studio
                </p>
                <h2 className="font-serif text-2xl font-semibold">
                  {isNew ? 'Add New Garment' : `Edit ${editing.name}`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 text-[#35180F]/60 dark:text-[#F8E8C8]/60 hover:text-[#650B19]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Editor Sub-tabs */}
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'basic', label: '1. Details & Categories' },
                  { id: 'pricing', label: '2. Pricing, Cost & Stock' },
                  { id: 'gallery', label: '3. Gallery & Media' },
                  { id: 'variants', label: '4. Sizes, Colors & Variations' },
                  { id: 'seo', label: '5. Related & SEO' },
                ] as { id: EditorSection; label: string }[]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setEditorTab(t.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    editorTab === t.id
                      ? 'bg-[#111111] text-[#C69A43] border-[#111111]'
                      : 'bg-white border-[#EAE7E1] hover:border-[#C69A43]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSave} className="space-y-5">
              {editorTab === 'basic' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium mb-1">Product Name *</label>
                      <input
                        type="text"
                        required
                        value={editing.name || ''}
                        onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">SKU *</label>
                      <input
                        type="text"
                        required
                        value={editing.sku || ''}
                        onChange={(e) => setEditing({ ...editing, sku: e.target.value })}
                        className={`${INPUT_CLS} font-mono`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium mb-1">URL Slug (auto if blank)</label>
                      <input
                        type="text"
                        value={editing.slug || ''}
                        onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                        placeholder="e.g. royal-zari-sherwani"
                        className={`${INPUT_CLS} font-mono text-xs`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Brand</label>
                      <input
                        type="text"
                        value={editing.brand || 'EHSAN COLLECTION'}
                        onChange={(e) => setEditing({ ...editing, brand: e.target.value })}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Catalog Status</label>
                      <select
                        value={editing.status || 'Active'}
                        onChange={(e) => {
                          const st = e.target.value as ProductStatus;
                          setEditing({
                            ...editing,
                            status: st,
                            isPublished: st === 'Active' || st === 'Out of Stock',
                          });
                        }}
                        className={INPUT_CLS}
                      >
                        <option value="Active">Active (Published)</option>
                        <option value="Draft">Draft (Hidden)</option>
                        <option value="Archived">Archived</option>
                        <option value="Out of Stock">Out of Stock</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium mb-1">Department</label>
                      <select
                        value={editing.gender || 'women'}
                        onChange={(e) => {
                          const g = e.target.value as ProductGender;
                          const opts = getCategoryOptionsForGender(g);
                          setEditing({ ...editing, gender: g, category: opts[0] || editing.category });
                        }}
                        className={INPUT_CLS}
                      >
                        <option value="men">Men&apos;s Collection</option>
                        <option value="women">Women&apos;s Collection</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Category</label>
                      <select
                        value={editing.category || ''}
                        onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                        className={INPUT_CLS}
                      >
                        {getCategoryOptionsForGender((editing.gender as ProductGender) || 'women').map(
                          (c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ),
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Subcategory</label>
                      <input
                        type="text"
                        value={editing.subcategory || ''}
                        onChange={(e) => setEditing({ ...editing, subcategory: e.target.value })}
                        placeholder="e.g. Bridal, Velvet, Cotton"
                        className={INPUT_CLS}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium mb-1">Fabric Details</label>
                      <input
                        type="text"
                        value={editing.fabricDetails || ''}
                        onChange={(e) => setEditing({ ...editing, fabricDetails: e.target.value })}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Seasonal Tag</label>
                      <input
                        type="text"
                        value={editing.seasonalTag || ''}
                        onChange={(e) => setEditing({ ...editing, seasonalTag: e.target.value })}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Tags (comma separated)</label>
                      <input
                        type="text"
                        value={tagsInput}
                        onChange={(e) => setTagsInput(e.target.value)}
                        placeholder="Festive, Silk, Eid"
                        className={INPUT_CLS}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">Short Summary</label>
                    <input
                      type="text"
                      value={editing.shortDescription || ''}
                      onChange={(e) => setEditing({ ...editing, shortDescription: e.target.value })}
                      placeholder="Concise one-line luxury highlight"
                      className={INPUT_CLS}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">Full Description</label>
                    <textarea
                      rows={3}
                      value={editing.description || ''}
                      onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                      className={INPUT_CLS}
                    />
                  </div>

                  <div className="flex flex-wrap gap-5 pt-2 text-xs">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(editing.isFeatured)}
                        onChange={(e) => setEditing({ ...editing, isFeatured: e.target.checked })}
                        className="accent-[#650B19]"
                      />
                      Featured
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(editing.isNewArrival)}
                        onChange={(e) => setEditing({ ...editing, isNewArrival: e.target.checked })}
                        className="accent-[#650B19]"
                      />
                      New Arrival
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(editing.isBestSeller)}
                        onChange={(e) => setEditing({ ...editing, isBestSeller: e.target.checked })}
                        className="accent-[#650B19]"
                      />
                      Best Seller
                    </label>
                  </div>
                </div>
              )}

              {editorTab === 'pricing' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                    <div>
                      <label className="block text-xs font-medium mb-1">Regular Price (PKR) *</label>
                      <input
                        type="number"
                        required
                        min={1}
                        value={editing.price ?? ''}
                        onChange={(e) => setEditing({ ...editing, price: Number(e.target.value) })}
                        className={`${INPUT_CLS} tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Discount / Sale Price</label>
                      <input
                        type="number"
                        min={0}
                        value={editing.discountPrice ?? ''}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            discountPrice: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        placeholder="Optional"
                        className={`${INPUT_CLS} tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Cost Price (PKR)</label>
                      <input
                        type="number"
                        min={0}
                        value={editing.costPrice ?? ''}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            costPrice: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        placeholder="Optional COGS"
                        className={`${INPUT_CLS} tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">
                        Stock Qty {variantStockTotal !== null && '(Auto)'} *
                      </label>
                      <input
                        type="number"
                        required
                        min={0}
                        readOnly={variantStockTotal !== null}
                        value={variantStockTotal !== null ? variantStockTotal : (editing.stockQuantity ?? 0)}
                        onChange={(e) => setEditing({ ...editing, stockQuantity: Number(e.target.value) })}
                        className={`${INPUT_CLS} tabular-nums ${variantStockTotal !== null ? 'opacity-70' : ''}`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Low Stock Threshold</label>
                      <input
                        type="number"
                        min={1}
                        value={editing.lowStockThreshold ?? 5}
                        onChange={(e) =>
                          setEditing({ ...editing, lowStockThreshold: Number(e.target.value) })
                        }
                        className={`${INPUT_CLS} tabular-nums`}
                      />
                    </div>
                  </div>

                  {/* Live Margin Preview (shown honestly only when costPrice > 0) */}
                  <div className={`${SUBCARD_CLS} p-4 flex flex-wrap items-center justify-between gap-3 text-xs`}>
                    <div>
                      <p className="font-semibold text-[#111111]">Unit Economics &amp; Margin Preview</p>
                      <p className="text-[#111111]/65 mt-0.5">
                        {editing.costPrice && editing.costPrice > 0
                          ? 'Calculated directly from your entered selling price and unit cost.'
                          : 'Enter an optional Cost Price (PKR) above to unlock exact unit margin & Analytics profit reports.'}
                      </p>
                    </div>
                    {editing.costPrice && editing.costPrice > 0 ? (
                      (() => {
                        const effectiveSell = editing.discountPrice || editing.price || 0;
                        const unitProfit = effectiveSell - editing.costPrice;
                        const margin = effectiveSell > 0 ? Math.round((unitProfit / effectiveSell) * 1000) / 10 : 0;
                        return (
                          <div className="flex items-center gap-4">
                            <div className="text-right">
                              <span className="block text-[10px] uppercase text-[#111111]/55">Net Unit Profit</span>
                              <span className={`font-bold tabular-nums ${unitProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                                {formatPKR(unitProfit)}
                              </span>
                            </div>
                            <div className="px-3 py-1.5 rounded-lg bg-[#111111] text-[#C69A43] font-mono font-bold tabular-nums">
                              {margin}% Margin
                            </div>
                          </div>
                        );
                      })()
                    ) : (
                      <span className="px-3 py-1.5 rounded-lg border border-[#EAE7E1] bg-white text-[#111111]/55 font-mono">
                        Cost Not Set
                      </span>
                    )}
                  </div>
                </div>
              )}

              {editorTab === 'gallery' && (
                <div className={`${SUBCARD_CLS} p-4 space-y-4`}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider">
                        Product Photography Gallery
                      </p>
                      <p className="text-[11px] text-[#35180F]/60 dark:text-[#F8E8C8]/60">
                        First image is the primary catalog cover; reorder arrows change display sequence.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setShowMediaPicker((prev) => !prev)}
                        className="px-3.5 py-2 rounded-lg border border-[#35180F]/20 dark:border-[#C99A35]/30 bg-white dark:bg-[#1E1514] text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-[#C99A35]" />
                        {showMediaPicker ? 'Hide Media Library' : 'Pick from Media Library'}
                      </button>
                      <label className="px-3.5 py-2 bg-[#111111] hover:bg-[#222222] text-[#C69A43] rounded-lg transition-colors text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
                        <ImagePlus className="w-3.5 h-3.5" />
                        {uploading ? 'Uploading...' : 'Upload Images'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          disabled={uploading}
                          onChange={(e) => handleFileUpload(e)}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  {showMediaPicker && (
                    <div className="p-3 bg-white dark:bg-[#1E1514] rounded-lg border border-[#35180F]/15 dark:border-[#C99A35]/25 space-y-2">
                      <p className="text-xs font-semibold">Click any Media Library image to add to this product:</p>
                      <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-48 overflow-y-auto">
                        {mediaLibrary
                          .filter((m) => m.mimeType.startsWith('image/'))
                          .map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                const current = editing.images || [];
                                if (!current.includes(m.url)) {
                                  setEditing({ ...editing, images: [...current, m.url] });
                                }
                              }}
                              className="aspect-square rounded border border-[#35180F]/15 overflow-hidden hover:border-[#650B19]"
                            >
                              <img src={m.url} alt={m.alt || m.filename} className="w-full h-full object-cover" />
                            </button>
                          ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {(editing.images || []).map((imgUrl, idx) => (
                      <div
                        key={`${imgUrl}-${idx}`}
                        className="relative aspect-[3/4] rounded-lg bg-white dark:bg-[#1E1514] border border-[#35180F]/15 dark:border-[#C99A35]/25 overflow-hidden group"
                      >
                        <img
                          src={imgUrl}
                          alt={`Product ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-top"
                        />
                        {idx === 0 && (
                          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 bg-[#650B19] text-white text-[10px] font-medium rounded">
                            Primary
                          </span>
                        )}
                        <div className="absolute top-1.5 right-1.5 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() => moveImage(idx, -1)}
                              title="Move Left"
                              className="p-1 rounded bg-white/95 text-[#35180F]"
                            >
                              <ArrowLeft className="w-3 h-3" />
                            </button>
                          )}
                          {idx < (editing.images?.length || 0) - 1 && (
                            <button
                              type="button"
                              onClick={() => moveImage(idx, 1)}
                              title="Move Right"
                              className="p-1 rounded bg-white/95 text-[#35180F]"
                            >
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                        <div className="absolute inset-x-1 bottom-1 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          {idx !== 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const imgs = [...(editing.images || [])];
                                const [chosen] = imgs.splice(idx, 1);
                                setEditing({ ...editing, images: [chosen, ...imgs] });
                              }}
                              title="Make Primary"
                              className="flex-1 py-1 bg-white/95 text-[10px] font-medium text-[#650B19] flex items-center justify-center gap-0.5 rounded"
                            >
                              <Star className="w-3 h-3" /> Main
                            </button>
                          )}
                          <label
                            title="Replace Image"
                            className="flex-1 py-1 bg-white/95 text-[10px] font-medium text-[#35180F] flex items-center justify-center gap-0.5 cursor-pointer rounded"
                          >
                            <Upload className="w-3 h-3" /> Replace
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={(e) => handleFileUpload(e, idx)}
                              className="hidden"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setEditing({
                                ...editing,
                                images: (editing.images || []).filter((_, i) => i !== idx),
                              })
                            }
                            title="Remove Image"
                            className="px-2 py-1 bg-red-600 text-white text-[10px] rounded"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {editorTab === 'variants' && (
                <div className="space-y-5">
                  {/* Sizes */}
                  <div className="space-y-2">
                    <span className="block text-xs font-medium">Available Sizes</span>
                    <div className="flex flex-wrap gap-2">
                      {Array.from(new Set([...DEFAULT_SIZES, ...(editing.sizes || [])])).map((sz) => {
                        const selected = (editing.sizes || []).includes(sz);
                        return (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => toggleSize(sz)}
                            className={`px-3 py-1.5 text-xs rounded border ${
                              selected
                                ? 'bg-[#111111] text-[#C69A43] border-[#111111]'
                                : 'bg-white border-[#EAE7E1]'
                            }`}
                          >
                            {sz}
                          </button>
                        );
                      })}
                      <div className="inline-flex">
                        <input
                          type="text"
                          value={customSize}
                          onChange={(e) => setCustomSize(e.target.value)}
                          placeholder="Custom size"
                          className="w-28 rounded-l border border-[#35180F]/20 dark:border-[#C99A35]/30 bg-white dark:bg-[#140E0D] px-2 py-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (customSize.trim()) {
                              toggleSize(customSize.trim());
                              setCustomSize('');
                            }
                          }}
                          className="px-2.5 py-1 rounded-r bg-[#35180F] text-white text-xs"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Colors */}
                  <div className="space-y-2">
                    <span className="block text-xs font-medium">Available Colors</span>
                    <div className="flex flex-wrap gap-2">
                      {(editing.colors || []).map((c, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#35180F]/15 dark:border-[#C99A35]/25 text-xs"
                        >
                          <span
                            className="w-3 h-3 rounded-full border border-black/15"
                            style={{ backgroundColor: c.hex }}
                          />
                          {c.name}
                          <button
                            type="button"
                            onClick={() =>
                              setEditing({
                                ...editing,
                                colors: (editing.colors || []).filter((_, i) => i !== idx),
                              })
                            }
                            className="text-red-600 ml-1"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                      <div className="inline-flex items-center gap-1.5">
                        <input
                          type="color"
                          value={newColorHex}
                          onChange={(e) => setNewColorHex(e.target.value)}
                          className="w-7 h-7 border border-[#35180F]/20 cursor-pointer"
                        />
                        <input
                          type="text"
                          value={newColorName}
                          onChange={(e) => setNewColorName(e.target.value)}
                          placeholder="Color name"
                          className="w-32 rounded border border-[#35180F]/20 dark:border-[#C99A35]/30 bg-white dark:bg-[#140E0D] px-2 py-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={addColor}
                          className="px-2.5 py-1 rounded bg-[#35180F] text-white text-xs"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Variant SKU & Stock Matrix */}
                  <div className={`${SUBCARD_CLS} p-4 space-y-3`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold flex items-center gap-1.5">
                          <Layers className="w-4 h-4 text-[#C99A35]" />
                          Size / Color Variation SKU &amp; Stock Matrix
                        </p>
                        <p className="text-[11px] text-[#35180F]/60 dark:text-[#F8E8C8]/60">
                          Optional per-variant inventory tracking &amp; price overrides. Leave empty to track stock at the product level.
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={generateVariantMatrix}
                          className="px-3 py-1.5 rounded-lg bg-[#111111] text-[#C69A43] text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Sparkles className="w-3.5 h-3.5" /> Generate Combinations
                        </button>
                        <button
                          type="button"
                          onClick={addSingleVariant}
                          className="px-3 py-1.5 rounded-lg border border-[#35180F]/20 dark:border-[#C99A35]/30 bg-white dark:bg-[#1E1514] text-xs font-medium"
                        >
                          + Add Row
                        </button>
                      </div>
                    </div>

                    {(editing.variants || []).length > 0 && (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-[#35180F]/15 dark:border-[#C99A35]/20 text-[11px] uppercase">
                            <tr>
                              <th className="py-2 pr-2">Variant SKU</th>
                              <th className="py-2 px-2">Size</th>
                              <th className="py-2 px-2">Color</th>
                              <th className="py-2 px-2">Stock</th>
                              <th className="py-2 px-2">Price Override (PKR)</th>
                              <th className="py-2 pl-2 text-right">Remove</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#35180F]/10 dark:divide-[#C99A35]/15">
                            {(editing.variants || []).map((v, idx) => (
                              <tr key={v.id}>
                                <td className="py-2 pr-2">
                                  <input
                                    type="text"
                                    value={v.sku}
                                    onChange={(e) => {
                                      const next = [...(editing.variants || [])];
                                      next[idx] = { ...v, sku: e.target.value.toUpperCase() };
                                      setEditing({ ...editing, variants: next });
                                    }}
                                    className="w-32 rounded border border-[#35180F]/20 dark:border-[#C99A35]/30 bg-white dark:bg-[#1E1514] px-2 py-1 font-mono text-xs"
                                  />
                                </td>
                                <td className="py-2 px-2">
                                  <input
                                    type="text"
                                    value={v.size}
                                    onChange={(e) => {
                                      const next = [...(editing.variants || [])];
                                      next[idx] = { ...v, size: e.target.value };
                                      setEditing({ ...editing, variants: next });
                                    }}
                                    className="w-24 rounded border border-[#35180F]/20 dark:border-[#C99A35]/30 bg-white dark:bg-[#1E1514] px-2 py-1 text-xs"
                                  />
                                </td>
                                <td className="py-2 px-2">
                                  <input
                                    type="text"
                                    value={v.color}
                                    onChange={(e) => {
                                      const next = [...(editing.variants || [])];
                                      next[idx] = { ...v, color: e.target.value };
                                      setEditing({ ...editing, variants: next });
                                    }}
                                    className="w-28 rounded border border-[#35180F]/20 dark:border-[#C99A35]/30 bg-white dark:bg-[#1E1514] px-2 py-1 text-xs"
                                  />
                                </td>
                                <td className="py-2 px-2">
                                  <input
                                    type="number"
                                    min={0}
                                    value={v.stockQuantity}
                                    onChange={(e) => {
                                      const next = [...(editing.variants || [])];
                                      next[idx] = { ...v, stockQuantity: Math.max(0, Number(e.target.value)) };
                                      const total = next.reduce((sum, item) => sum + item.stockQuantity, 0);
                                      setEditing({ ...editing, variants: next, stockQuantity: total });
                                    }}
                                    className="w-20 rounded border border-[#35180F]/20 dark:border-[#C99A35]/30 bg-white dark:bg-[#1E1514] px-2 py-1 text-xs tabular-nums"
                                  />
                                </td>
                                <td className="py-2 px-2">
                                  <input
                                    type="number"
                                    min={0}
                                    value={v.priceOverride ?? ''}
                                    placeholder="Default"
                                    onChange={(e) => {
                                      const next = [...(editing.variants || [])];
                                      next[idx] = {
                                        ...v,
                                        priceOverride: e.target.value ? Number(e.target.value) : null,
                                      };
                                      setEditing({ ...editing, variants: next });
                                    }}
                                    className="w-28 rounded border border-[#35180F]/20 dark:border-[#C99A35]/30 bg-white dark:bg-[#1E1514] px-2 py-1 text-xs tabular-nums"
                                  />
                                </td>
                                <td className="py-2 pl-2 text-right">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = (editing.variants || []).filter((_, i) => i !== idx);
                                      setEditing({
                                        ...editing,
                                        variants: next,
                                        stockQuantity:
                                          next.length > 0
                                            ? next.reduce((sum, item) => sum + item.stockQuantity, 0)
                                            : editing.stockQuantity,
                                      });
                                    }}
                                    className="text-red-600 hover:underline"
                                  >
                                    Remove
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {editorTab === 'seo' && (
                <div className="space-y-5">
                  <div className="space-y-3">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#650B19] dark:text-[#C99A35]">
                      Related Products (Cross-Sell)
                    </h4>
                    <div className="max-h-44 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded-lg border border-[#35180F]/15 dark:border-[#C99A35]/25">
                      {products
                        .filter((p) => p.id !== editing.id)
                        .map((p) => {
                          const checked = (editing.relatedProductIds || []).includes(p.id);
                          return (
                            <label key={p.id} className="inline-flex items-center gap-2 text-xs cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  const cur = editing.relatedProductIds || [];
                                  const next = e.target.checked
                                    ? [...cur, p.id]
                                    : cur.filter((id) => id !== p.id);
                                  setEditing({ ...editing, relatedProductIds: next });
                                }}
                                className="accent-[#650B19]"
                              />
                              <span className="truncate">
                                {p.name} ({p.sku})
                              </span>
                            </label>
                          );
                        })}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#650B19] dark:text-[#C99A35]">
                      Product Search Engine Optimization (SEO)
                    </h4>
                    <div>
                      <label className="block text-xs font-medium mb-1">SEO Meta Title</label>
                      <input
                        type="text"
                        value={editing.seoTitle || ''}
                        onChange={(e) => setEditing({ ...editing, seoTitle: e.target.value })}
                        placeholder={`${editing.name || 'Product Name'} | EHSAN COLLECTION`}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">SEO Meta Description</label>
                      <textarea
                        rows={2}
                        value={editing.seoDescription || ''}
                        onChange={(e) => setEditing({ ...editing, seoDescription: e.target.value })}
                        placeholder="Describe fabric, silhouette, and luxury craftsmanship..."
                        className={INPUT_CLS}
                      />
                    </div>
                    <div className="flex flex-wrap items-end gap-3">
                      <div className="flex-1 min-w-[240px]">
                        <label className="block text-xs font-medium mb-1">Social / OpenGraph Image URL</label>
                        <input
                          type="text"
                          value={editing.ogImage || ''}
                          onChange={(e) => setEditing({ ...editing, ogImage: e.target.value })}
                          placeholder="/uploads/..."
                          className={`${INPUT_CLS} font-mono text-xs`}
                        />
                      </div>
                      <label className="px-3.5 py-2 rounded-lg border border-[#35180F]/20 dark:border-[#C99A35]/30 text-xs font-medium cursor-pointer inline-flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5" /> Upload OG Image
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleOgUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-4 border-t border-[#EAE7E1]">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-5 py-2.5 rounded-lg border border-[#EAE7E1] text-xs font-medium hover:bg-[#F8F5EF]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 bg-[#111111] hover:bg-[#222222] text-[#C69A43] rounded-lg transition-colors text-xs font-semibold tracking-wider disabled:opacity-60"
                >
                  {saving ? 'SAVING...' : isNew ? 'CREATE PRODUCT' : 'SAVE CHANGES'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
