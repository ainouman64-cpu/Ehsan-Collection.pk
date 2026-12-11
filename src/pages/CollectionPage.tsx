import { useEffect, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ProductCard } from '../components/ProductCard';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import type { Product } from '../types';

interface CollectionPageProps {
  mode: 'men' | 'women' | 'shop' | 'collection';
  collectionSlug?: string;
}

const FABRIC_OPTIONS = [
  'Chanderi',
  'Raw Silk',
  'Organza',
  'Cotton',
  'Boski',
  'Swiss Voile',
  'Velvet',
  'Karandi',
  'Jamawar',
];

const COLOR_OPTIONS = [
  'Emerald',
  'Ivory',
  'Gold',
  'Charcoal',
  'Crimson',
  'Midnight',
  'Navy',
  'Black',
];

function GridColsIcon({ cols, active }: { cols: number; active: boolean }) {
  const barColor = active ? '#111111' : '#C5C5C5';
  const widthPerBar = cols >= 4 ? 2.5 : 3.5;
  const gap = 2;
  const totalWidth = cols * widthPerBar + (cols - 1) * gap;
  return (
    <svg
      width={totalWidth}
      height={14}
      viewBox={`0 0 ${totalWidth} 14`}
      fill="none"
      aria-hidden="true"
    >
      {Array.from({ length: cols }).map((_, i) => (
        <rect
          key={i}
          x={i * (widthPerBar + gap)}
          y={0}
          width={widthPerBar}
          height={14}
          rx={0.5}
          fill={barColor}
        />
      ))}
    </svg>
  );
}

export function CollectionPage({ mode, collectionSlug }: CollectionPageProps) {
  const { route, categories, collections, products: storeProducts } = useStore();
  const prefersReducedMotion = useReducedMotion();

  const searchParams = new URLSearchParams(route.split('?')[1] || '');
  const initialSearch = searchParams.get('search') || '';
  const initialFilter = searchParams.get('filter') || '';
  const initialCategory = searchParams.get('category') || 'all';

  const activeCollection = collectionSlug
    ? collections.find((c) => c.slug.toLowerCase() === collectionSlug.toLowerCase())
    : mode === 'men'
      ? collections.find((c) => c.slug === 'men')
      : mode === 'women'
        ? collections.find((c) => c.slug === 'women')
        : undefined;

  const [gender, setGender] = useState<'all' | 'men' | 'women'>(
    mode === 'men' || mode === 'women' ? mode : 'all',
  );
  const [category, setCategory] = useState<string>(initialCategory);
  const [search, setSearch] = useState(initialSearch);
  const [size, setSize] = useState('all');
  const [fabric, setFabric] = useState('all');
  const [color, setColor] = useState('all');
  const [availability, setAvailability] = useState('all');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [onlyNew, setOnlyNew] = useState(initialFilter === 'new');
  const [onlyBest, setOnlyBest] = useState(initialFilter === 'bestsellers');
  const [sort, setSort] = useState('featured');
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Editorial 2-column portrait default matching reference layout, switchable up to 4 columns
  const [desktopCols, setDesktopCols] = useState<2 | 3 | 4>(2);
  const [mobileCols, setMobileCols] = useState<1 | 2>(1);

  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setGender(mode === 'men' || mode === 'women' ? mode : 'all');
    const params = new URLSearchParams(route.split('?')[1] || '');
    setCategory(params.get('category') || 'all');
  }, [mode, collectionSlug]);

  useEffect(() => {
    const params = new URLSearchParams(route.split('?')[1] || '');
    const s = params.get('search') || '';
    const f = params.get('filter') || '';
    const cat = params.get('category') || 'all';
    setSearch(s);
    setCategory(cat);
    if (f === 'new') {
      setOnlyNew(true);
      setOnlyBest(false);
    } else if (f === 'bestsellers') {
      setOnlyBest(true);
      setOnlyNew(false);
    } else {
      setOnlyNew(false);
      setOnlyBest(false);
    }
  }, [route]);

  useEffect(() => {
    let active = true;
    const fetchProducts = async () => {
      setLoading(true);
      try {
        const q = new URLSearchParams();
        if (collectionSlug) q.set('collection', collectionSlug);
        if (gender !== 'all') q.set('gender', gender);
        if (category !== 'all') q.set('category', category);
        if (search.trim()) q.set('search', search.trim());
        if (size !== 'all') q.set('size', size);
        if (fabric !== 'all') q.set('fabric', fabric);
        if (color !== 'all') q.set('color', color);
        if (availability !== 'all') q.set('availability', availability);
        if (minPrice) q.set('minPrice', minPrice);
        if (maxPrice) q.set('maxPrice', maxPrice);
        if (onlyNew) q.set('newArrival', 'true');
        if (onlyBest) q.set('bestSeller', 'true');
        q.set('sort', sort);

        const res = await apiRequest<{ products?: Product[] }>(`/api/products?${q.toString()}`);
        if (active) setItems(Array.isArray(res?.products) ? res.products : []);
      } catch (err) {
        console.error(err);
        if (active) setItems([]);
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchProducts();
    return () => {
      active = false;
    };
  }, [
    collectionSlug,
    gender,
    category,
    search,
    size,
    fabric,
    color,
    availability,
    minPrice,
    maxPrice,
    onlyNew,
    onlyBest,
    sort,
    storeProducts,
  ]);

  const categoryOptions = categories
    .filter((c) => c.isActive && (gender === 'all' || c.gender === gender || c.gender === 'unisex'))
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((c) => c.name);

  const pageHeading = activeCollection
    ? activeCollection.name
    : onlyNew
      ? 'New Arrivals'
      : onlyBest
        ? 'Best Sellers'
        : mode === 'men'
          ? "Men's Collection"
          : mode === 'women'
            ? "Women's Collection"
            : collectionSlug
              ? collectionSlug.replace(/-/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase())
              : 'All Collections';

  const activeFilterCount = [
    category !== 'all',
    Boolean(search.trim()),
    size !== 'all',
    fabric !== 'all',
    color !== 'all',
    availability !== 'all',
    Boolean(minPrice),
    Boolean(maxPrice),
    onlyNew,
    onlyBest,
    mode === 'shop' && gender !== 'all',
  ].filter(Boolean).length;

  const resetFilters = () => {
    setGender(mode === 'men' || mode === 'women' ? mode : 'all');
    setCategory('all');
    setSearch('');
    setSize('all');
    setFabric('all');
    setColor('all');
    setAvailability('all');
    setMinPrice('');
    setMaxPrice('');
    setOnlyNew(false);
    setOnlyBest(false);
    setSort('featured');
  };

  const gridClass =
    desktopCols === 2
      ? `${mobileCols === 2 ? 'grid-cols-2' : 'grid-cols-1'} sm:grid-cols-2 gap-x-3 sm:gap-x-5 lg:gap-x-6 gap-y-10 sm:gap-y-12`
      : desktopCols === 3
        ? `${mobileCols === 2 ? 'grid-cols-2' : 'grid-cols-1'} sm:grid-cols-2 lg:grid-cols-3 gap-x-3 sm:gap-x-5 gap-y-10`
        : `${mobileCols === 2 ? 'grid-cols-2' : 'grid-cols-1'} sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3 sm:gap-x-4 gap-y-9`;

  return (
    <div className="bg-white min-h-screen">
      {/* Clean Minimal Editorial Header & Subcategory Strip */}
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="border-b border-neutral-100 bg-white"
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-5 pb-4 text-center">
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[#171717]">
            {pageHeading}
          </h1>
          {activeCollection?.description && (
            <p className="text-xs sm:text-sm text-neutral-500 mt-1.5 max-w-2xl mx-auto">
              {activeCollection.description}
            </p>
          )}
        </div>
      </motion.section>

      {/* Reference-Style 3-Zone Editorial Utility Toolbar: Filter Left | Grid Switcher Center | Sort Right */}
      <section className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-3 py-3.5 border-b border-neutral-100">
          {/* Left: Minimal Filter Trigger + Count */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setFiltersOpen(!filtersOpen)}
              className="inline-flex items-center gap-2 py-1.5 px-1 text-xs sm:text-[13px] font-medium text-[#171717] hover:text-[#650B19] transition-colors cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal className="w-4 h-4 stroke-[1.5]" />
              <span>Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
            </button>
            <span className="hidden md:inline text-xs text-neutral-400 tabular-nums">
              {items.length} {items.length === 1 ? 'item' : 'items'}
            </span>
          </div>

          {/* Center: Column Layout Switcher Icons (Matching Reference Screenshot) */}
          <div className="flex items-center justify-center gap-1 sm:gap-2">
            {/* Mobile Switcher: 1 or 2 columns */}
            <div className="flex sm:hidden items-center gap-1">
              {([1, 2] as const).map((cols) => (
                <button
                  key={cols}
                  type="button"
                  onClick={() => setMobileCols(cols)}
                  aria-label={`${cols} column view`}
                  className="p-2 transition-opacity cursor-pointer"
                >
                  <GridColsIcon cols={cols} active={mobileCols === cols} />
                </button>
              ))}
            </div>

            {/* Desktop Switcher: 2, 3, or 4 columns */}
            <div className="hidden sm:flex items-center gap-1.5">
              {([2, 3, 4] as const).map((cols) => (
                <button
                  key={cols}
                  type="button"
                  onClick={() => setDesktopCols(cols)}
                  aria-label={`${cols} column grid`}
                  title={`${cols} Columns`}
                  className="p-2 hover:opacity-80 transition-opacity cursor-pointer"
                >
                  <GridColsIcon cols={cols} active={desktopCols === cols} />
                </button>
              ))}
            </div>
          </div>

          {/* Right: Clean Pill Sort Dropdown matching Reference */}
          <div className="flex items-center justify-end">
            <select
              aria-label="Sort products"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="rounded-full bg-white border border-neutral-300 px-3.5 sm:px-4 py-1.5 text-xs font-medium text-[#171717] focus:outline-none focus:border-[#111111] cursor-pointer"
            >
              <option value="featured">Most relevant</option>
              <option value="best_selling">Best selling</option>
              <option value="newest">Newest arrivals</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>
        </div>

        {/* Smooth Animated Expandable Filter Drawer */}
        <AnimatePresence initial={false}>
          {filtersOpen && (
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden border-b border-neutral-200 bg-[#FAFAFA]"
            >
              <div className="p-4 sm:p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="sm:col-span-2 lg:col-span-1">
                    <label className="block text-[11px] font-medium uppercase tracking-wider text-neutral-500 mb-1.5">
                      Search
                    </label>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Title, fabric, or SKU..."
                        className="w-full bg-white border border-neutral-300 pl-9 pr-3 py-2 text-xs text-[#171717] focus:outline-none focus:border-[#111111]"
                      />
                    </div>
                  </div>

                  {mode === 'shop' && (
                    <div>
                      <label className="block text-[11px] font-medium uppercase tracking-wider text-neutral-500 mb-1.5">
                        Collection
                      </label>
                      <select
                        value={gender}
                        onChange={(e) => {
                          setGender(e.target.value as 'all' | 'men' | 'women');
                          setCategory('all');
                        }}
                        className="w-full bg-white border border-neutral-300 px-3 py-2 text-xs text-[#171717]"
                      >
                        <option value="all">All (Men &amp; Women)</option>
                        <option value="men">Men&apos;s Clothing</option>
                        <option value="women">Women&apos;s Clothing</option>
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-medium uppercase tracking-wider text-neutral-500 mb-1.5">
                      Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full bg-white border border-neutral-300 px-3 py-2 text-xs text-[#171717]"
                    >
                      <option value="all">All Categories</option>
                      {categoryOptions.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium uppercase tracking-wider text-neutral-500 mb-1.5">
                      Size / Cut
                    </label>
                    <select
                      value={size}
                      onChange={(e) => setSize(e.target.value)}
                      className="w-full bg-white border border-neutral-300 px-3 py-2 text-xs text-[#171717]"
                    >
                      <option value="all">All Sizes</option>
                      <option value="XS">XS</option>
                      <option value="S">S</option>
                      <option value="M">M</option>
                      <option value="L">L</option>
                      <option value="XL">XL</option>
                      <option value="Unstitched 4.5m">Unstitched 4.5m</option>
                      <option value="Unstitched 3-Piece">Unstitched 3-Piece</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium uppercase tracking-wider text-neutral-500 mb-1.5">
                      Fabric
                    </label>
                    <select
                      value={fabric}
                      onChange={(e) => setFabric(e.target.value)}
                      className="w-full bg-white border border-neutral-300 px-3 py-2 text-xs text-[#171717]"
                    >
                      <option value="all">All Fabrics</option>
                      {FABRIC_OPTIONS.map((fab) => (
                        <option key={fab} value={fab.toLowerCase()}>
                          {fab}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium uppercase tracking-wider text-neutral-500 mb-1.5">
                      Color Palette
                    </label>
                    <select
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="w-full bg-white border border-neutral-300 px-3 py-2 text-xs text-[#171717]"
                    >
                      <option value="all">All Colors</option>
                      {COLOR_OPTIONS.map((col) => (
                        <option key={col} value={col.toLowerCase()}>
                          {col}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium uppercase tracking-wider text-neutral-500 mb-1.5">
                      Min Price (PKR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={minPrice}
                      onChange={(e) => setMinPrice(e.target.value)}
                      placeholder="e.g. 5000"
                      className="w-full bg-white border border-neutral-300 px-3 py-2 text-xs tabular-nums text-[#171717]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium uppercase tracking-wider text-neutral-500 mb-1.5">
                      Max Price (PKR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={maxPrice}
                      onChange={(e) => setMaxPrice(e.target.value)}
                      placeholder="e.g. 45000"
                      className="w-full bg-white border border-neutral-300 px-3 py-2 text-xs tabular-nums text-[#171717]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium uppercase tracking-wider text-neutral-500 mb-1.5">
                      Availability
                    </label>
                    <select
                      value={availability}
                      onChange={(e) => setAvailability(e.target.value)}
                      className="w-full bg-white border border-neutral-300 px-3 py-2 text-xs text-[#171717]"
                    >
                      <option value="all">All Items</option>
                      <option value="in_stock">In Stock Only</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-neutral-200">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setOnlyNew(!onlyNew)}
                      className={`px-3.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                        onlyNew
                          ? 'bg-[#111111] text-white border-[#111111]'
                          : 'bg-white text-[#171717] border-neutral-300 hover:border-[#111111]'
                      }`}
                    >
                      New Arrivals
                    </button>
                    <button
                      type="button"
                      onClick={() => setOnlyBest(!onlyBest)}
                      className={`px-3.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                        onlyBest
                          ? 'bg-[#111111] text-white border-[#111111]'
                          : 'bg-white text-[#171717] border-neutral-300 hover:border-[#111111]'
                      }`}
                    >
                      Best Sellers
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={resetFilters}
                    className="px-4 py-1.5 text-xs font-medium text-[#171717] hover:text-[#650B19] inline-flex items-center gap-1.5 border border-neutral-300 bg-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" /> Clear All Filters
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Animated Editorial Product Showcase Grid */}
        <div className="pt-5 pb-16">
          {loading ? (
            <div className={`grid ${gridClass}`}>
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="space-y-3 animate-pulse">
                  <div className="aspect-[3/4] bg-neutral-100" />
                  <div className="h-3.5 w-1/2 mx-auto bg-neutral-100" />
                  <div className="h-3.5 w-1/3 mx-auto bg-neutral-100" />
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="py-20 text-center bg-white border border-neutral-200 px-6">
              <p className="font-serif text-2xl font-semibold text-[#171717]">
                No matching garments found
              </p>
              <p className="text-sm text-neutral-500 mt-2">
                Try clearing one of your active filters or explore our full collection.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-5 px-6 py-2.5 bg-[#111111] hover:bg-[#650B19] text-white text-xs font-semibold tracking-wider uppercase cursor-pointer"
              >
                Clear All Filters
              </button>
            </div>
          ) : (
            <motion.div
              key={`${mode}-${category}-${desktopCols}-${mobileCols}-${sort}`}
              initial={prefersReducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className={`grid ${gridClass}`}
            >
              {items.map((product, idx) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  index={idx}
                  variant="editorial"
                />
              ))}
            </motion.div>
          )}
        </div>
      </section>
    </div>
  );
}
