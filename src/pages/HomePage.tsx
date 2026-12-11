import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Star,
} from 'lucide-react';
import { motion } from 'motion/react';
import { ProductCard } from '../components/ProductCard';
import { useStore } from '../context/StoreContext';
import { formatPKR } from '../lib/format';
import type { HomepageSectionConfig, Product } from '../types';

type ShowcaseTab = 'bestsellers' | 'featured' | 'new' | 'seasonal';

function EditorialHeading({
  title,
  subtitle,
  variant = 'diamond',
}: {
  title: string;
  subtitle?: string;
  variant?: 'diamond' | 'rules' | 'underline';
}) {
  if (variant === 'rules') {
    return (
      <div className="text-center mb-8 sm:mb-10">
        <div className="flex items-center justify-center gap-4 sm:gap-6 max-w-lg mx-auto">
          <span className="flex-1 h-px bg-neutral-300" />
          <h2 className="font-serif text-2xl sm:text-3xl lg:text-[34px] font-bold tracking-[0.06em] uppercase text-[#171717] shrink-0">
            {title}
          </h2>
          <span className="flex-1 h-px bg-neutral-300" />
        </div>
        {subtitle && (
          <p className="font-serif italic text-sm sm:text-base text-neutral-500 mt-2">
            {subtitle}
          </p>
        )}
      </div>
    );
  }

  if (variant === 'underline') {
    return (
      <div className="text-center mb-8 sm:mb-10">
        <h2 className="font-serif text-2xl sm:text-3xl lg:text-[34px] font-bold tracking-[0.04em] text-[#171717]">
          {title}
        </h2>
        <div className="w-12 h-px bg-neutral-400 mx-auto mt-2.5" />
        {subtitle && (
          <p className="font-serif italic text-sm sm:text-base text-neutral-500 mt-2">
            {subtitle}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="text-center mb-8 sm:mb-10">
      <h2 className="font-serif text-2xl sm:text-3xl lg:text-[34px] font-bold tracking-[0.06em] uppercase text-[#171717]">
        {title}
      </h2>
      <div className="flex items-center justify-center gap-2 mt-2 text-neutral-400">
        <span className="w-8 h-px bg-neutral-300" />
        <span className="text-[10px]">❖</span>
        <span className="w-8 h-px bg-neutral-300" />
      </div>
      {subtitle && (
        <p className="font-serif italic text-sm sm:text-base text-neutral-500 mt-2">
          {subtitle}
        </p>
      )}
    </div>
  );
}

export function HomePage() {
  const { settings, products, categories, collections, reviews, navigate, addToCart } = useStore();
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('bestsellers');
  const [slideIndex, setSlideIndex] = useState(0);

  const nowMs = Date.now();
  const activeSlides = (settings?.heroSlides || [])
    .filter((s) => {
      if (s.enabled === false) return false;
      if (s.scheduleStart && new Date(s.scheduleStart).getTime() > nowMs) return false;
      if (s.scheduleEnd && new Date(s.scheduleEnd).getTime() < nowMs) return false;
      return true;
    })
    .sort((a, b) => (a.displayOrder ?? 1) - (b.displayOrder ?? 1));

  useEffect(() => {
    if (activeSlides.length <= 1) return;
    const timer = setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % activeSlides.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [activeSlides.length]);

  const currentSlide = activeSlides[slideIndex % Math.max(1, activeSlides.length)];

  const promo = settings?.promoBanner || {
    announcementText: '',
    title: 'The Atelier Craftsmanship Edit',
    subtitle:
      'Every meter of Giza cotton, raw silk, and organza is milled and inspected in-house before reaching your wardrobe.',
    imageUrl: '/src/assets/images/atelier_fabric_banner_1794846854530.jpg',
  };

  const mensShowcase = products.filter((p) => p.gender === 'men').slice(0, 4);
  const womensShowcase = products.filter((p) => p.gender === 'women').slice(0, 4);
  const newInShowcase = (
    products.filter((p) => p.isNewArrival).length >= 4
      ? products.filter((p) => p.isNewArrival)
      : products
  ).slice(0, 4);

  const watchAndBuyProducts: Product[] = products.slice(0, 5);

  const filteredShowcase = products
    .filter((p) => {
      if (activeTab === 'new') return p.isNewArrival;
      if (activeTab === 'bestsellers') return p.isBestSeller;
      if (activeTab === 'seasonal') return Boolean(p.seasonalTag);
      return p.isFeatured;
    })
    .slice(0, 4);

  const galleryProducts = products.slice(0, 6);

  const triptychLeftImages = [
    mensShowcase[0]?.images[0] || products[0]?.images[0],
    mensShowcase[1]?.images[0] || products[1]?.images[0],
    mensShowcase[2]?.images[0] || products[2]?.images[0],
  ].filter(Boolean) as string[];

  const triptychRightImages = [
    womensShowcase[0]?.images[0] || products[3]?.images[0],
    womensShowcase[1]?.images[0] || products[4]?.images[0],
    womensShowcase[2]?.images[0] || products[5]?.images[0] || products[0]?.images[0],
  ].filter(Boolean) as string[];

  const handleWatchQuickAdd = (e: React.MouseEvent, product: Product) => {
    e.stopPropagation();
    addToCart(
      product,
      product.sizes[0] || 'Standard',
      product.colors[0]?.name || 'Default',
      1,
      true,
    );
  };

  const defaultSections: HomepageSectionConfig[] = [
    { id: 'sec-hero', type: 'hero', title: 'Discover Elegance. Experience Quality.', enabled: true, displayOrder: 1 },
    { id: 'sec-men', type: 'mens_collection', title: 'NEW IN', enabled: true, displayOrder: 2 },
    { id: 'sec-women', type: 'womens_collection', title: 'NEW COLLECTION', enabled: true, displayOrder: 3 },
    { id: 'sec-categories', type: 'categories', title: 'Collections list', enabled: true, displayOrder: 4 },
    { id: 'sec-curated', type: 'curated_collections', title: 'BEST SELLER', enabled: true, displayOrder: 5 },
    { id: 'sec-promo', type: 'promo_banner', title: promo.title, enabled: true, displayOrder: 6 },
    { id: 'sec-reviews', type: 'reviews', title: 'Trusted Across Pakistan', enabled: true, displayOrder: 7 },
    { id: 'sec-lookbook', type: 'lookbook', title: 'The House Lookbook', enabled: true, displayOrder: 8 },
  ];

  const orderedSections = (
    Array.isArray(settings?.homepageSections)
      ? settings.homepageSections
      : defaultSections
  )
    .filter((s) => s.enabled)
    .sort((a, b) => a.displayOrder - b.displayOrder);

  const renderSection = (sec: HomepageSectionConfig) => {
    switch (sec.type) {
      case 'hero': {
        const heroImage =
          currentSlide?.imageUrl ||
          sec.imageUrl ||
          '/src/assets/images/hero_palace_couple_1795364815886.jpg';
        const heroAlt =
          currentSlide?.alt ||
          'EHSAN COLLECTION luxury Pakistani men and women fashion campaign';

        return (
          <section
            key={sec.id}
            aria-label="EHSAN COLLECTION Flagship Campaign Hero"
            className="bg-transparent"
          >
            <div
              onClick={() => navigate(currentSlide?.targetPath || sec.ctaPath || '/shop')}
              className="group relative w-full h-[360px] sm:h-[500px] lg:h-[620px] bg-neutral-900 overflow-hidden cursor-pointer"
            >
              <motion.img
                key={currentSlide?.id || 'hero'}
                src={heroImage}
                alt={heroAlt}
                referrerPolicy="no-referrer"
                initial={{ opacity: 0.8 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="w-full h-full object-cover object-[center_18%]"
              />

              {activeSlides.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous campaign slide"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSlideIndex((prev) => (prev - 1 + activeSlides.length) % activeSlides.length);
                    }}
                    className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/85 hover:bg-white text-[#171717] items-center justify-center shadow-md opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next campaign slide"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSlideIndex((prev) => (prev + 1) % activeSlides.length);
                    }}
                    className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/85 hover:bg-white text-[#171717] items-center justify-center shadow-md opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>

                  {/* Centered White Pagination Dots matching Reference */}
                  <div
                    className="absolute bottom-5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {activeSlides.map((slide, idx) => {
                      const active = idx === slideIndex % activeSlides.length;
                      return (
                        <button
                          key={slide.id}
                          type="button"
                          aria-label={`View slide ${idx + 1}`}
                          onClick={() => setSlideIndex(idx)}
                          className={`h-2 rounded-full transition-all ${
                            active ? 'w-5 bg-white' : 'w-2 bg-white/55 hover:bg-white/80'
                          }`}
                        />
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </section>
        );
      }

      case 'mens_collection': {
        const gridItems = newInShowcase.length > 0 ? newInShowcase : mensShowcase;
        return (
          <React.Fragment key={sec.id}>
            {/* NEW IN 4-Column Editorial Grid */}
            <motion.section
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.08 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 py-12 lg:py-16 bg-transparent"
            >
              <EditorialHeading
                title={sec.title === "Men's Collection" ? 'NEW IN' : sec.title || 'NEW IN'}
                variant="diamond"
              />

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
                {gridItems.map((product, idx) => (
                  <ProductCard key={product.id} product={product} index={idx} />
                ))}
              </div>

              <div className="mt-9 text-center">
                <button
                  type="button"
                  onClick={() => navigate(sec.ctaPath || '/shop?filter=new')}
                  className="px-8 py-2.5 rounded-full border border-neutral-400 bg-white hover:bg-[#111111] hover:text-white hover:border-[#111111] text-xs sm:text-sm font-medium text-[#171717] transition-colors"
                >
                  {sec.ctaText || 'View All'}
                </button>
              </div>
            </motion.section>

            {/* Watch and Buy 5-Column Vertical Shoppable Showcase */}
            {watchAndBuyProducts.length > 0 && (
              <motion.section
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.08 }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 pb-14 bg-transparent"
              >
                <div className="text-center mb-8">
                  <h2 className="font-serif text-2xl sm:text-3xl lg:text-[34px] font-bold tracking-[0.02em] text-[#171717]">
                    Watch and Buy
                  </h2>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 sm:gap-4">
                  {watchAndBuyProducts.map((product) => {
                    const price = product.discountPrice ?? product.price;
                    const outOfStock = product.stockQuantity <= 0;
                    return (
                      <div key={product.id} className="flex flex-col gap-2">
                        <div
                          onClick={() => navigate(`/product/${product.slug}`)}
                          className="group relative aspect-[9/14] rounded-xl overflow-hidden bg-neutral-100 cursor-pointer shadow-sm"
                        >
                          {product.images[0] && (
                            <img
                              src={product.images[0]}
                              alt={product.name}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
                            />
                          )}

                          {/* Bottom Dark Overlay Card inside Reel */}
                          <div className="absolute inset-x-2 bottom-2 rounded-lg bg-black/78 backdrop-blur-xs p-2.5 text-white flex items-center gap-2.5">
                            <div className="w-9 h-11 rounded overflow-hidden bg-white shrink-0">
                              {product.images[0] && (
                                <img
                                  src={product.images[0]}
                                  alt=""
                                  className="w-full h-full object-cover object-top"
                                />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-medium truncate">{product.name}</p>
                              <p className="text-sm font-bold tabular-nums text-white mt-0.5">
                                {formatPKR(price)}
                              </p>
                            </div>
                            <ArrowUpRight className="w-4 h-4 text-white/85 shrink-0" />
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={(e) => handleWatchQuickAdd(e, product)}
                          className={`w-full py-2.5 rounded-md text-xs sm:text-sm font-medium transition-colors ${
                            outOfStock
                              ? 'bg-neutral-500 text-white cursor-not-allowed'
                              : 'bg-[#1C1917] hover:bg-[#650B19] text-white'
                          }`}
                        >
                          {outOfStock ? 'Sold out' : 'Add to cart'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </motion.section>
            )}
          </React.Fragment>
        );
      }

      case 'womens_collection': {
        const displayItems = womensShowcase.length > 0 ? womensShowcase : products.slice(0, 4);
        return (
          <motion.section
            key={sec.id}
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.08 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 py-10 lg:py-14 bg-transparent"
          >
            <EditorialHeading
              title={sec.title === "Women's Collection" ? 'NEW COLLECTION' : sec.title || 'NEW COLLECTION'}
              subtitle={sec.subtitle || "Women's & Seasonal Couture"}
              variant="underline"
            />

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {displayItems.map((product, idx) => (
                <ProductCard key={product.id} product={product} index={idx} />
              ))}
            </div>

            <div className="mt-9 text-center">
              <button
                type="button"
                onClick={() => navigate(sec.ctaPath || '/women')}
                className="px-8 py-2.5 rounded-full border border-neutral-400 bg-white hover:bg-[#111111] hover:text-white hover:border-[#111111] text-xs sm:text-sm font-medium text-[#171717] transition-colors"
              >
                {sec.ctaText || 'View All'}
              </button>
            </div>
          </motion.section>
        );
      }

      case 'categories': {
        const displayCollections = collections.filter((c) => c.isActive);
        const showCollections = displayCollections.length > 0 && sec.title.toLowerCase().includes('collection');
        return showCollections || categories.length > 0 ? (
          <motion.section
            key={sec.id}
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.08 }}
            transition={{ duration: 0.4 }}
            className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 py-12 lg:py-16 bg-transparent"
          >
            <EditorialHeading
              title={sec.title === 'Signature Departments' ? 'Collections list' : sec.title || 'Collections list'}
              subtitle={sec.subtitle}
              variant="underline"
            />

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {showCollections
                ? displayCollections.slice(0, 8).map((col) => (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() =>
                        navigate(
                          col.slug === 'men'
                            ? '/men'
                            : col.slug === 'women'
                              ? '/women'
                              : col.slug === 'all-products'
                                ? '/shop'
                                : `/collection/${col.slug}`,
                        )
                      }
                      className="group flex flex-col overflow-hidden bg-white border border-neutral-100 hover:border-neutral-300 transition-colors text-center"
                    >
                      <div className="aspect-[3/4] w-full bg-[#F7F7F7] overflow-hidden">
                        {col.imageUrl && (
                          <img
                            src={col.imageUrl}
                            alt={col.name}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                          />
                        )}
                      </div>
                      <div className="py-4 px-2 bg-[#FAF9F6] w-full">
                        <span className="font-serif text-base sm:text-lg font-medium text-[#171717] group-hover:text-[#650B19] transition-colors">
                          {col.name}
                        </span>
                      </div>
                    </button>
                  ))
                : categories.slice(0, 8).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() =>
                        navigate(
                          cat.gender === 'men'
                            ? `/men?category=${encodeURIComponent(cat.name)}`
                            : cat.gender === 'women'
                              ? `/women?category=${encodeURIComponent(cat.name)}`
                              : `/shop?category=${encodeURIComponent(cat.name)}`,
                        )
                      }
                      className="group flex flex-col overflow-hidden bg-white border border-neutral-100 hover:border-neutral-300 transition-colors text-center"
                    >
                      <div className="aspect-[3/4] w-full bg-[#F7F7F7] overflow-hidden">
                        {cat.imageUrl && (
                          <img
                            src={cat.imageUrl}
                            alt={cat.name}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                          />
                        )}
                      </div>
                      <div className="py-4 px-2 bg-[#FAF9F6] w-full">
                        <span className="font-serif text-base sm:text-lg font-medium text-[#171717] group-hover:text-[#650B19] transition-colors">
                          {cat.name}
                        </span>
                      </div>
                    </button>
                  ))}
            </div>
          </motion.section>
        ) : null;
      }

      case 'curated_collections':
        return (
          <motion.section
            key={sec.id}
            id="collections-showcase"
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.08 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 py-12 lg:py-16 bg-transparent"
          >
            <EditorialHeading
              title={sec.title === 'Curated Atelier Releases' ? 'BEST SELLER' : sec.title || 'BEST SELLER'}
              variant="rules"
            />

            <div className="flex flex-wrap items-center justify-center gap-2 mb-8">
              {(
                [
                  { id: 'bestsellers', label: 'Best Sellers' },
                  { id: 'featured', label: 'Featured' },
                  { id: 'new', label: 'New Arrivals' },
                  { id: 'seasonal', label: 'Seasonal Edit' },
                ] as { id: ShowcaseTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-5 py-2 rounded-full text-xs sm:text-sm font-medium transition-colors ${
                    activeTab === tab.id
                      ? 'bg-[#111111] text-white'
                      : 'bg-neutral-100 text-[#171717] hover:bg-neutral-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {filteredShowcase.map((product, idx) => (
                <ProductCard key={product.id} product={product} index={idx} />
              ))}
            </div>

            <div className="mt-9 text-center">
              <button
                type="button"
                onClick={() => navigate(sec.ctaPath || '/shop?filter=bestsellers')}
                className="px-8 py-2.5 rounded-full border border-neutral-400 bg-white hover:bg-[#111111] hover:text-white hover:border-[#111111] text-xs sm:text-sm font-medium text-[#171717] transition-colors"
              >
                {sec.ctaText || 'View All'}
              </button>
            </div>
          </motion.section>
        );

      case 'promo_banner':
      case 'brand_story':
        return (
          <motion.section
            key={sec.id}
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.08 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-10 py-14 lg:py-20 bg-transparent"
          >
            {/* Dual 3-Slice Staggered Editorial Triptych matching Reference */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-12 lg:gap-16">
              {/* Left Triptych: Best Seller */}
              <div className="flex flex-col items-center gap-7">
                <div
                  onClick={() => navigate('/men')}
                  className="grid grid-cols-3 gap-2.5 w-full max-w-[380px] items-center cursor-pointer group"
                >
                  <div className="aspect-[2/5] bg-neutral-100 overflow-hidden mt-8">
                    {triptychLeftImages[0] && (
                      <img
                        src={triptychLeftImages[0]}
                        alt="Men's signature tailoring"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                      />
                    )}
                  </div>
                  <div className="aspect-[2/5] bg-neutral-100 overflow-hidden -mt-4 shadow-sm">
                    {triptychLeftImages[1] && (
                      <img
                        src={triptychLeftImages[1]}
                        alt="Ehsan Collection men's formal wear"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                      />
                    )}
                  </div>
                  <div className="aspect-[2/5] bg-neutral-100 overflow-hidden mt-6">
                    {triptychLeftImages[2] && (
                      <img
                        src={triptychLeftImages[2]}
                        alt="Men's unstitched fabrics"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                      />
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/shop?filter=bestsellers')}
                  className="px-10 py-3 rounded-full bg-[#1C1917] hover:bg-[#650B19] text-white text-xs sm:text-sm font-medium tracking-wide transition-colors shadow-sm"
                >
                  Best Seller
                </button>
              </div>

              {/* Right Triptych: Trend of The Week */}
              <div className="flex flex-col items-center gap-7">
                <div
                  onClick={() => navigate('/women')}
                  className="grid grid-cols-3 gap-2.5 w-full max-w-[380px] items-center cursor-pointer group"
                >
                  <div className="aspect-[2/5] bg-neutral-100 overflow-hidden mt-8">
                    {triptychRightImages[0] && (
                      <img
                        src={triptychRightImages[0]}
                        alt="Women's luxury couture"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                      />
                    )}
                  </div>
                  <div className="aspect-[2/5] bg-neutral-100 overflow-hidden -mt-4 shadow-sm">
                    {triptychRightImages[1] && (
                      <img
                        src={triptychRightImages[1]}
                        alt="Ehsan Collection embroidered formal"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                      />
                    )}
                  </div>
                  <div className="aspect-[2/5] bg-neutral-100 overflow-hidden mt-6">
                    {triptychRightImages[2] && (
                      <img
                        src={triptychRightImages[2]}
                        alt="Seasonal festive arrivals"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                      />
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/shop?filter=new')}
                  className="px-10 py-3 rounded-full bg-[#1C1917] hover:bg-[#650B19] text-white text-xs sm:text-sm font-medium tracking-wide transition-colors shadow-sm"
                >
                  Trend of The Week
                </button>
              </div>
            </div>
          </motion.section>
        );

      case 'reviews':
        return reviews.length > 0 ? (
          <motion.section
            key={sec.id}
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.08 }}
            transition={{ duration: 0.4 }}
            className="border-t border-neutral-100 py-14 bg-transparent"
          >
            <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10">
              <EditorialHeading
                title={sec.title || 'Client Impressions'}
                subtitle={sec.subtitle || 'Verified feedback from our Lahore, Karachi & Islamabad clientele.'}
                variant="underline"
              />

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {reviews.slice(0, 3).map((rev) => (
                  <blockquote
                    key={rev.id}
                    className="p-6 bg-[#FAF9F6] border border-neutral-200 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center gap-1 text-[#C99A35]" aria-label={`${rev.rating} out of 5 stars`}>
                        {Array.from({ length: rev.rating }).map((_, i) => (
                          <Star key={i} className="w-3.5 h-3.5 fill-[#C99A35]" />
                        ))}
                      </div>
                      <p className="text-sm sm:text-base text-[#35180F]/85 leading-relaxed">
                        &ldquo;{rev.comment}&rdquo;
                      </p>
                    </div>
                    <footer className="pt-3 border-t border-neutral-200 text-xs sm:text-sm">
                      <div className="font-semibold text-[#171717]">{rev.customerName}</div>
                      <div className="text-neutral-500 mt-0.5">
                        {rev.city} · {rev.productName}
                      </div>
                    </footer>
                  </blockquote>
                ))}
              </div>
            </div>
          </motion.section>
        ) : null;

      case 'lookbook':
        return (
          <motion.section
            key={sec.id}
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.08 }}
            transition={{ duration: 0.4 }}
            className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 py-12 bg-transparent"
          >
            <EditorialHeading
              title={sec.title || 'The House Lookbook'}
              subtitle={sec.subtitle || 'Select any editorial frame to inspect garment details and sizing.'}
              variant="underline"
            />

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
              {galleryProducts.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(`/product/${item.slug}`)}
                  className="group relative aspect-[3/4] overflow-hidden bg-[#F7F7F7] text-left"
                >
                  <img
                    src={item.images[0]}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors flex items-end p-3">
                    <span className="text-xs sm:text-sm font-medium text-white opacity-0 group-hover:opacity-100 transition-opacity line-clamp-2">
                      {item.name}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </motion.section>
        );

      case 'newsletter':
      default:
        return null;
    }
  };

  return (
    <div style={{ background: settings?.homepageBackground || '#FFFFFF' }}>
      {orderedSections.map(renderSection)}
    </div>
  );
}
