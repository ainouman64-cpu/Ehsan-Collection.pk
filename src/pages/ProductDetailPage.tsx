import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronDown,
  Expand,
  Heart,
  MessageCircle,
  Minus,
  Plus,
  Ruler,
  ShoppingBag,
  Star,
  X,
} from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { buildWhatsAppUrl, formatPKR, formatShortDate } from '../lib/format';
import type { Product, Review } from '../types';

interface ProductDetailPageProps {
  slug: string;
}

const MEN_SIZE_ROWS = [
  { size: 'XS', chest: 38, shoulder: 17, waist: 36, hip: 40, length: 39 },
  { size: 'S', chest: 40, shoulder: 17.5, waist: 38, hip: 42, length: 40 },
  { size: 'M', chest: 42, shoulder: 18.5, waist: 40, hip: 44, length: 41.5 },
  { size: 'L', chest: 44, shoulder: 19.5, waist: 42, hip: 46, length: 43 },
  { size: 'XL', chest: 47, shoulder: 20.5, waist: 45, hip: 49, length: 44 },
];

const WOMEN_SIZE_ROWS = [
  { size: 'XS', chest: 34, shoulder: 13.5, waist: 28, hip: 37, length: 38 },
  { size: 'S', chest: 36, shoulder: 14, waist: 30, hip: 39, length: 39.5 },
  { size: 'M', chest: 38.5, shoulder: 14.5, waist: 33, hip: 41.5, length: 41 },
  { size: 'L', chest: 41, shoulder: 15.5, waist: 36, hip: 44, length: 42.5 },
  { size: 'XL', chest: 44, shoulder: 16, waist: 39, hip: 47, length: 43.5 },
];

export function ProductDetailPage({ slug }: ProductDetailPageProps) {
  const {
    navigate,
    addToCart,
    wishlistIds,
    toggleWishlist,
    settings,
    customerUser,
    refreshStorefront,
    showToast,
  } = useStore();

  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [productReviews, setProductReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoomPos, setZoomPos] = useState<{ x: number; y: number } | null>(null);

  // Size Guide Modal
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [sizeGuideTab, setSizeGuideTab] = useState<'men' | 'women'>('women');
  const [sizeUnit, setSizeUnit] = useState<'in' | 'cm'>('in');

  // Product FAQs Accordion
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Write a Review Form
  const [reviewFormOpen, setReviewFormOpen] = useState(false);
  const [revName, setRevName] = useState('');
  const [revCity, setRevCity] = useState('Lahore');
  const [revRating, setRevRating] = useState(5);
  const [revFit, setRevFit] = useState<'Runs Small' | 'True to Size' | 'Relaxed Fit'>('True to Size');
  const [revComment, setRevComment] = useState('');
  const [revPhotoData, setRevPhotoData] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    if (customerUser && !revName) {
      setRevName(customerUser.name);
    }
  }, [customerUser, revName]);

  useEffect(() => {
    let active = true;
    const loadProduct = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await apiRequest<{
          product: Product;
          related: Product[];
          reviews?: Review[];
        }>(`/api/products/${encodeURIComponent(slug)}`);
        if (!active) return;
        setProduct(res.product);
        setRelated(res.related);
        setProductReviews(res.reviews || []);
        setSelectedImage(0);
        setSelectedSize(res.product.sizes[0] || 'Standard');
        setSelectedColor(res.product.colors[0]?.name || 'Default');
        setSizeGuideTab(res.product.gender);
        setQuantity(1);
        document.title = res.product.seoTitle || `${res.product.name} | EHSAN COLLECTION`;
      } catch (err: unknown) {
        if (active) setError((err as Error).message || 'Product unavailable');
      } finally {
        if (active) setLoading(false);
      }
    };
    loadProduct();
    return () => {
      active = false;
      document.title = "EHSAN COLLECTION — Luxury Pakistani Men's & Women's Fashion";
    };
  }, [slug]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setZoomPos({ x, y });
  };

  const handleReviewPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      showToast('Review photo must be under 3 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setRevPhotoData(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;
    setSubmittingReview(true);
    try {
      const res = await apiRequest<{ review: Review; message?: string }>('/api/reviews', {
        method: 'POST',
        authMode: customerUser ? 'customer' : 'none',
        body: JSON.stringify({
          customerName: revName,
          city: revCity,
          rating: revRating,
          fitFeedback: revFit,
          comment: revComment,
          productId: product.id,
          productSlug: product.slug,
          productName: product.name,
          photoDataUrl: revPhotoData || undefined,
        }),
      });
      if (res.review.status === 'Approved') {
        setProductReviews((prev) => [res.review, ...prev]);
      }
      setRevComment('');
      setRevPhotoData('');
      setReviewFormOpen(false);
      await refreshStorefront();
      showToast(res.message || 'Thank you! Your review has been submitted for moderation.', 'info');
    } catch (err: unknown) {
      showToast((err as Error).message || 'Could not submit review.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  const avgRating = useMemo(() => {
    if (productReviews.length === 0) return '5.0';
    const sum = productReviews.reduce((acc, r) => acc + r.rating, 0);
    return (sum / productReviews.length).toFixed(1);
  }, [productReviews]);

  if (loading) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 animate-pulse">
        <div className="lg:col-span-7 aspect-[3/4] bg-white border border-[#35180F]/10" />
        <div className="lg:col-span-5 space-y-4">
          <div className="h-4 w-1/3 bg-white" />
          <div className="h-10 w-3/4 bg-white" />
          <div className="h-6 w-1/4 bg-white" />
          <div className="h-28 w-full bg-white" />
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="font-serif text-3xl font-semibold text-[#35180F]">
          Garment Not Found
        </h1>
        <p className="text-sm text-[#35180F]/65">{error || 'This piece is no longer available.'}</p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-6 py-3 bg-[#650B19] text-white text-xs font-semibold tracking-wider"
        >
          Return to Catalog
        </button>
      </div>
    );
  }

  const matchedVariant = (product.variants || []).find(
    (v) => v.size === selectedSize && v.color === selectedColor,
  );
  const effectivePrice =
    matchedVariant?.priceOverride != null
      ? matchedVariant.priceOverride
      : (product.discountPrice ?? product.price);
  const hasDiscount = product.discountPrice !== null && effectivePrice < product.price;
  const discountPct = hasDiscount
    ? Math.max(1, Math.round(((product.price - effectivePrice) / product.price) * 100))
    : 0;
  const isWishlisted = wishlistIds.includes(product.id);
  const availableStock = matchedVariant ? matchedVariant.stockQuantity : product.stockQuantity;
  const outOfStock = availableStock <= 0;
  const mainImage = product.images[selectedImage] || product.images[0] || '';
  const whatsappPhone = settings?.whatsappNumber || '+923331596574';

  const productUrl = typeof window !== 'undefined' ? window.location.href : '';
  const whatsappInquiryUrl = buildWhatsAppUrl(
    whatsappPhone,
    `Assalam-o-Alaikum EHSAN COLLECTION, I would like to inquire about:\n• Product Name: ${product.name}\n• Product Price: ${formatPKR(effectivePrice)}\n• SKU: ${product.sku}\n• Size: ${selectedSize}\n• Color: ${selectedColor}\n• Product Link: ${productUrl}`,
  );

  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    sku: product.sku,
    description: product.description,
    brand: { '@type': 'Brand', name: 'EHSAN COLLECTION' },
    offers: {
      '@type': 'Offer',
      priceCurrency: 'PKR',
      price: effectivePrice,
      availability: outOfStock
        ? 'https://schema.org/OutOfStock'
        : 'https://schema.org/InStock',
    },
  };

  const formatMeasurement = (inches: number) =>
    sizeUnit === 'in' ? `${inches}"` : `${Math.round(inches * 2.54)} cm`;

  const sizeRows = sizeGuideTab === 'men' ? MEN_SIZE_ROWS : WOMEN_SIZE_ROWS;

  const pdpFaqs = [
    {
      title: 'Fabric & Care Instructions',
      body: `${product.fabricDetails}. Dry clean recommended for embroidered raw silk, chanderi, organza, and velvet ensembles; gentle cold hand wash inside-out for 100% Giza and cambric cottons. Steam press lightly on reverse.`,
    },
    {
      title: 'Stitching & Dispatch Timeline (3–5 Business Days)',
      body: settings?.shippingPolicy?.estimatedDeliveryTime ||
        'Ready-to-wear and unstitched articles dispatch within 24–48 hours. Standard nationwide delivery across Pakistan takes 3–5 business days.',
    },
    {
      title: 'Cash on Delivery (COD) Across Pakistan',
      body: `Cash on Delivery is available across Lahore, Karachi, Islamabad, Rawalpindi, Faisalabad, Multan, Peshawar, Quetta, and over 150 cities nationwide. Standard shipping is ${formatPKR(settings?.deliveryCharges ?? 350)} and complimentary on orders above ${formatPKR(settings?.freeDeliveryThreshold ?? 5000)}.`,
    },
    {
      title: '7-Day Exchange & Return Policy',
      body: settings?.returnPolicy?.returnEligibility ||
        'Unused, unwashed items with original tags and packaging intact qualify for size exchange or review within 7 days of delivery. Contact our WhatsApp concierge with your Order Number.',
    },
  ];

  return (
    <div className="bg-white pb-24 lg:pb-16">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-8 lg:py-14">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />

        {/* Breadcrumb Back Action */}
        <div className="flex items-center gap-3 text-xs text-[#35180F]/65 mb-8">
          <button
            type="button"
            onClick={() => navigate(product.gender === 'men' ? '/men' : '/women')}
            className="inline-flex items-center gap-1.5 hover:text-[#650B19] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to {product.gender === 'men' ? "Men's Collection" : "Women's Collection"}
          </button>
          <span aria-hidden="true">/</span>
          <span>{product.category}</span>
        </div>

        {/* Contiguous Two-Column Gallery + Editorial Purchase Module */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left: Vertical Thumbnail Rail + Sticky Main Image */}
          <div className="lg:col-span-7 lg:sticky lg:top-28 flex flex-col-reverse sm:flex-row gap-3.5 items-start">
            {product.images.length > 1 && (
              <div className="flex sm:flex-col gap-2.5 w-full sm:w-20 shrink-0 overflow-x-auto sm:overflow-visible pb-1 sm:pb-0">
                {product.images.map((img, i) => (
                  <button
                    key={`${img}-${i}`}
                    type="button"
                    onClick={() => setSelectedImage(i)}
                    className={`w-16 sm:w-full aspect-[3/4] shrink-0 bg-[#F7F7F7] overflow-hidden border transition-all ${
                      selectedImage === i
                        ? 'border-[#171717] opacity-100'
                        : 'border-neutral-200 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={img}
                      alt={`${product.name} view ${i + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  </button>
                ))}
              </div>
            )}

            <div
              onMouseMove={handleMouseMove}
              onMouseLeave={() => setZoomPos(null)}
              onClick={() => setLightboxOpen(true)}
              className="relative flex-1 w-full aspect-[3/4] bg-[#F7F7F7] overflow-hidden cursor-zoom-in"
            >
              {mainImage ? (
                <img
                  src={mainImage}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  style={
                    zoomPos
                      ? {
                          transformOrigin: `${zoomPos.x}% ${zoomPos.y}%`,
                          transform: 'scale(1.65)',
                        }
                      : undefined
                  }
                  className="w-full h-full object-cover object-top transition-transform duration-150 ease-out"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center font-serif text-4xl text-[#650B19]">
                  EC
                </div>
              )}

              {/* Top-Right Black Discount / Sold Out Badge */}
              {(outOfStock || hasDiscount) && (
                <span className="absolute top-3 right-3 px-2.5 py-1 bg-[#111111] text-white text-xs font-medium tracking-wide tabular-nums">
                  {outOfStock ? 'Sold Out' : `-${discountPct}%`}
                </span>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxOpen(true);
                }}
                aria-label="Open full-screen image viewer"
                className="absolute bottom-3.5 right-3.5 px-3 py-1.5 bg-white/95 hover:bg-white text-[#171717] text-xs font-medium inline-flex items-center gap-1.5 border border-neutral-200 shadow-sm"
              >
                <Expand className="w-3.5 h-3.5" />
                Full View
              </button>
            </div>
          </div>

          {/* Right: Clean White Editorial Purchase & Article Info Column */}
          <div className="lg:col-span-5 space-y-5 bg-white">
            {/* SKU, Title, Rating & Pricing */}
            <div className="space-y-2 pb-4 border-b border-neutral-200">
              <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                <span className="font-mono font-bold text-[#171717] text-sm tracking-wide">
                  {product.sku}
                </span>
                <span aria-hidden="true">·</span>
                <span>{product.category}</span>
                {product.seasonalTag && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#650B19] font-medium">{product.seasonalTag}</span>
                  </>
                )}
              </div>

              <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#171717] leading-snug">
                {product.name}
              </h1>

              {/* Price Row matching Reference: Crossed Price + Red Sale Price + Black SAVE XX% Tag */}
              <div className="flex flex-wrap items-center gap-3 pt-1 tabular-nums">
                {hasDiscount ? (
                  <>
                    <span className="font-serif text-xl text-neutral-500 line-through">
                      {formatPKR(product.price)}
                    </span>
                    <span className="font-serif text-xl font-semibold text-[#C81E1E]">
                      {formatPKR(effectivePrice)}
                    </span>
                    <span className="px-2.5 py-0.5 bg-[#111111] text-white text-[10px] font-bold tracking-wider uppercase">
                      SAVE {discountPct}%
                    </span>
                  </>
                ) : (
                  <span className="font-serif text-xl font-semibold text-[#171717]">
                    {formatPKR(effectivePrice)}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <a
                  href="#customer-reviews"
                  className="inline-flex items-center gap-1.5 text-xs text-neutral-600 hover:text-[#171717]"
                >
                  <span className="inline-flex items-center gap-0.5 text-[#C99A35]">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} className="w-3.5 h-3.5 fill-[#C99A35]" />
                    ))}
                  </span>
                  <span className="font-semibold tabular-nums">{avgRating}</span>
                  <span>({productReviews.length} {productReviews.length === 1 ? 'review' : 'reviews'})</span>
                </a>

                <span className="text-xs font-medium">
                  {outOfStock ? (
                    <span className="text-[#C81E1E]">Out of Stock</span>
                  ) : product.stockQuantity <= product.lowStockThreshold ? (
                    <span className="text-amber-700 tabular-nums">
                      Only {product.stockQuantity} left
                    </span>
                  ) : (
                    <span className="text-neutral-600 tabular-nums">
                      In Stock ({product.stockQuantity})
                    </span>
                  )}
                </span>
              </div>
            </div>

            {/* Color Selector */}
            {product.colors.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold uppercase tracking-wider text-[#171717]">
                    Color
                  </span>
                  <span className="text-neutral-500">{selectedColor}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {product.colors.map((c) => {
                    const active = selectedColor === c.name;
                    return (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => setSelectedColor(c.name)}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs border transition-colors ${
                          active
                            ? 'border-[#171717] bg-neutral-100 font-semibold text-[#171717]'
                            : 'border-neutral-300 text-neutral-700 hover:border-[#171717]'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-black/15"
                          style={{ backgroundColor: c.hex }}
                        />
                        <span>{c.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Size Selector + Interactive Size Guide */}
            {product.sizes.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#171717]">
                    Size / Cut
                  </span>
                  <button
                    type="button"
                    onClick={() => setSizeGuideOpen(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-600 hover:text-[#171717] underline underline-offset-4 transition-colors"
                  >
                    <Ruler className="w-3.5 h-3.5" />
                    Size Guide
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {Array.from(new Set([...product.sizes, 'Custom Tailoring / Unstitched'])).map(
                    (sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setSelectedSize(sz)}
                        className={`min-w-[44px] px-3.5 py-2 rounded-full text-xs font-medium border transition-colors ${
                          selectedSize === sz
                            ? 'bg-[#171717] text-white border-[#171717]'
                            : 'bg-white text-[#171717] border-neutral-300 hover:border-[#171717]'
                        }`}
                      >
                        {sz}
                      </button>
                    ),
                  )}
                </div>
              </div>
            )}

            {/* Pill Quantity Stepper + Rosewood ADD TO CART + Circular Wishlist + Black BUY IT NOW */}
            <div className="space-y-3 pt-1">
              <div className="flex items-center gap-2.5">
                <div className="inline-flex items-center rounded-full border border-neutral-400 h-11 px-1">
                  <button
                    type="button"
                    disabled={outOfStock || quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="w-9 h-full flex items-center justify-center text-[#171717] hover:text-[#650B19] disabled:opacity-40"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-7 text-center text-sm font-semibold text-[#171717] tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    disabled={outOfStock || quantity >= product.stockQuantity}
                    onClick={() => setQuantity((q) => Math.min(product.stockQuantity, q + 1))}
                    aria-label="Increase quantity"
                    className="w-9 h-full flex items-center justify-center text-[#171717] hover:text-[#650B19] disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => addToCart(product, selectedSize, selectedColor, quantity, true)}
                  className="flex-1 h-11 rounded-full bg-[#966867] hover:bg-[#650B19] text-white text-xs font-bold tracking-[0.1em] uppercase transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <ShoppingBag className="w-4 h-4" />
                  {outOfStock ? 'OUT OF STOCK' : 'ADD TO CART'}
                </button>

                <button
                  type="button"
                  onClick={() => toggleWishlist(product.id)}
                  aria-label="Toggle wishlist"
                  className="w-11 h-11 rounded-full border border-neutral-400 hover:border-[#650B19] flex items-center justify-center shrink-0 transition-colors"
                >
                  <Heart
                    className={`w-4 h-4 ${
                      isWishlisted ? 'fill-[#650B19] text-[#650B19]' : 'text-[#171717]'
                    }`}
                  />
                </button>
              </div>

              <button
                type="button"
                disabled={outOfStock}
                onClick={() => {
                  addToCart(product, selectedSize, selectedColor, quantity, false);
                  navigate('/checkout');
                }}
                className="w-full h-11 rounded-full bg-[#1C1917] hover:bg-[#000000] text-white text-xs font-bold tracking-[0.1em] uppercase transition-colors disabled:opacity-50"
              >
                BUY IT NOW
              </button>

              <a
                href={whatsappInquiryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-10 rounded-full border border-neutral-300 hover:border-[#650B19] text-[#171717] hover:text-[#650B19] text-xs font-semibold tracking-wider transition-colors inline-flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4 text-[#16A34A]" />
                INQUIRE ON WHATSAPP
              </a>
            </div>

            {/* Article Info & Stuff Specification matching Reference */}
            <div className="pt-3 space-y-3 border-t border-neutral-200">
              <h2 className="font-serif text-lg font-bold text-[#171717]">Article Info:</h2>
              <p className="text-sm text-neutral-600 leading-relaxed">
                <span className="font-bold text-[#171717]">Stuff :</span> {product.fabricDetails}
              </p>
              <p className="text-sm font-serif text-neutral-600 leading-relaxed">
                {product.description}
              </p>
              <ul className="list-disc pl-5 space-y-1 text-sm font-serif text-neutral-600">
                <li>Department: {product.gender === 'men' ? "Men's Collection" : "Women's Collection"}</li>
                <li>Category: {product.category}</li>
                <li>Selected Cut / Size: {selectedSize}</li>
                <li>Available Color: {selectedColor}</li>
              </ul>
            </div>

            {/* Care Instruction matching Reference */}
            <div className="pt-3 space-y-2.5 border-t border-neutral-200">
              <h3 className="text-sm font-bold text-neutral-600">Care Instruction:</h3>
              <ul className="list-disc pl-5 space-y-1 text-sm font-serif text-neutral-600">
                <li>Iron At Medium Heat</li>
                <li>Shrink Fabric Before Stitching</li>
                <li>Do Not Dry in Direct Sunlight</li>
                <li>Wash &amp; Soak Dark And Light Colors Separately</li>
              </ul>
            </div>

            {/* Product & Shipping FAQs Collapsible Accordion */}
            <div className="pt-3 border-t border-neutral-200">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#171717] mb-2">
                Delivery &amp; Exchange Details
              </p>
              <div className="divide-y divide-neutral-200 border-y border-neutral-200">
                {pdpFaqs.map((faq, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div key={faq.title}>
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="w-full py-3 flex items-center justify-between gap-3 text-left text-xs font-semibold text-[#171717] hover:text-[#650B19]"
                      >
                        <span>{faq.title}</span>
                        <ChevronDown
                          className={`w-4 h-4 shrink-0 text-neutral-500 transition-transform duration-200 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <p className="pb-3 text-xs text-neutral-600 leading-relaxed">
                          {faq.body}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Verified Customer Reviews & Write a Review Module */}
        <section id="customer-reviews" className="mt-16 pt-14 border-t border-[#35180F]/10 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-2">
              <p className="text-xs tracking-[0.2em] text-[#650B19] uppercase font-semibold">
                Verified Client Impressions
              </p>
              <h2 className="font-serif text-3xl font-semibold text-[#35180F]">
                Customer Reviews &amp; Ratings
              </h2>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <span className="text-2xl font-semibold text-[#650B19] tabular-nums">
                  {avgRating} / 5
                </span>
                <span className="inline-flex items-center gap-0.5 text-[#C99A35]">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} className="w-4 h-4 fill-[#C99A35]" />
                  ))}
                </span>
                <span className="text-xs text-[#35180F]/65">
                  Based on {productReviews.length} {productReviews.length === 1 ? 'review' : 'reviews'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setReviewFormOpen(!reviewFormOpen)}
              className="px-6 py-3 bg-[#650B19] hover:bg-[#4A0712] text-white text-xs font-semibold tracking-wider self-start md:self-auto"
            >
              {reviewFormOpen ? 'CLOSE REVIEW FORM' : 'WRITE A REVIEW'}
            </button>
          </div>

          {reviewFormOpen && (
            <form
              onSubmit={handleSubmitReview}
              className="bg-white border border-[#35180F]/15 p-6 sm:p-8 space-y-5 max-w-2xl"
            >
              <h3 className="font-serif text-2xl font-semibold text-[#35180F]">
                Share Your Experience with {product.name}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Your Name *</label>
                  <input
                    type="text"
                    required
                    value={revName}
                    onChange={(e) => setRevName(e.target.value)}
                    placeholder="Full name"
                    className="w-full border border-[#35180F]/20 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">City</label>
                  <input
                    type="text"
                    value={revCity}
                    onChange={(e) => setRevCity(e.target.value)}
                    placeholder="Lahore"
                    className="w-full border border-[#35180F]/20 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Fit Feedback</label>
                  <select
                    value={revFit}
                    onChange={(e) =>
                      setRevFit(e.target.value as 'Runs Small' | 'True to Size' | 'Relaxed Fit')
                    }
                    className="w-full border border-[#35180F]/20 px-3 py-2 text-sm bg-white"
                  >
                    <option value="True to Size">True to Size</option>
                    <option value="Runs Small">Runs Small</option>
                    <option value="Relaxed Fit">Relaxed Fit</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5">Overall Rating</label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRevRating(n)}
                      aria-label={`Rate ${n} stars`}
                      className="p-1"
                    >
                      <Star
                        className={`w-6 h-6 ${
                          n <= revRating ? 'fill-[#C99A35] text-[#C99A35]' : 'text-[#35180F]/25'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">
                  Your Review (minimum 10 characters) *
                </label>
                <textarea
                  required
                  minLength={10}
                  rows={3}
                  value={revComment}
                  onChange={(e) => setRevComment(e.target.value)}
                  placeholder="Share thoughts on fabric quality, embroidery finish, and sizing..."
                  className="w-full border border-[#35180F]/20 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <label className="inline-flex items-center gap-2 px-4 py-2 border border-[#35180F]/20 text-xs font-medium cursor-pointer hover:border-[#650B19]">
                  <Camera className="w-4 h-4 text-[#650B19]" />
                  <span>{revPhotoData ? 'Photo Attached (Change)' : 'Attach Photo (Optional)'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleReviewPhoto}
                    className="hidden"
                  />
                </label>

                <button
                  type="submit"
                  disabled={submittingReview}
                  className="px-7 py-2.5 bg-[#650B19] hover:bg-[#4A0712] text-white text-xs font-semibold tracking-wider disabled:opacity-60"
                >
                  {submittingReview ? 'PUBLISHING...' : 'SUBMIT REVIEW'}
                </button>
              </div>
            </form>
          )}

          {productReviews.length === 0 ? (
            <div className="p-10 bg-white border border-[#35180F]/10 text-center space-y-2">
              <p className="font-serif text-xl font-semibold text-[#35180F]">
                Be the first client to review this piece
              </p>
              <p className="text-xs text-[#35180F]/65">
                Share your fit impression and craftsmanship feedback after receiving your garment.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {productReviews.map((rev) => (
                <article
                  key={rev.id}
                  className="bg-white border border-[#35180F]/10 p-6 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-0.5 text-[#C99A35]">
                        {Array.from({ length: rev.rating }).map((_, i) => (
                          <Star key={i} className="w-3.5 h-3.5 fill-[#C99A35]" />
                        ))}
                      </div>
                      {rev.verifiedPurchase && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#650B19]">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Verified Buyer
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-[#35180F]/85 leading-relaxed">
                      &ldquo;{rev.comment}&rdquo;
                    </p>

                    {rev.photoUrl && (
                      <div className="w-24 aspect-[3/4] overflow-hidden border border-[#35180F]/10">
                        <img
                          src={rev.photoUrl}
                          alt={`Client photo by ${rev.customerName}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-[#35180F]/10 flex items-center justify-between text-xs text-[#35180F]/65">
                    <div>
                      <span className="font-semibold text-[#35180F]">{rev.customerName}</span>
                      <span> · {rev.city}</span>
                    </div>
                    <div className="text-right">
                      {rev.fitFeedback && (
                        <span className="block text-[11px] text-[#650B19] font-medium">
                          Fit: {rev.fitFeedback}
                        </span>
                      )}
                      <span>{formatShortDate(rev.createdAt)}</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Related Products */}
        {related.length > 0 && (
          <section className="mt-16 pt-14 border-t border-[#35180F]/10">
            <h2 className="font-serif text-3xl font-semibold text-[#35180F] mb-8">
              Complementary Pieces
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {related.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Sticky Mobile Add-to-Bag Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#35180F]/15 px-3 py-2.5 shadow-2xl">
        <div className="flex items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#35180F] truncate">{product.name}</p>
            <p className="text-[11px] text-[#650B19] font-semibold tabular-nums">
              {formatPKR(effectivePrice)} · {selectedSize}
            </p>
          </div>
          <a
            href={whatsappInquiryUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-2.5 border border-[#650B19] text-[#650B19] text-[11px] font-semibold whitespace-nowrap shrink-0"
          >
            WhatsApp
          </a>
          <button
            type="button"
            disabled={outOfStock}
            onClick={() => addToCart(product, selectedSize, selectedColor, quantity, true)}
            className="px-4 py-2.5 bg-[#650B19] text-white text-[11px] font-semibold tracking-wider whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {outOfStock ? 'Sold Out' : 'Add to Bag'}
          </button>
        </div>
      </div>

      {/* Interactive Size Guide Modal */}
      {sizeGuideOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setSizeGuideOpen(false)}
        >
          <div
            className="bg-white max-w-2xl w-full p-6 sm:p-8 border border-[#35180F]/15 space-y-5 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#35180F]/10">
              <div>
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#650B19] font-semibold">
                  Atelier Tailoring Specifications
                </p>
                <h2 className="font-serif text-2xl font-semibold text-[#35180F]">
                  EHSAN COLLECTION Size Guide
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSizeGuideOpen(false)}
                aria-label="Close size guide"
                className="p-2 text-[#35180F]/65 hover:text-[#35180F]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex border border-neutral-300 p-1 bg-neutral-50">
                <button
                  type="button"
                  onClick={() => setSizeGuideTab('women')}
                  className={`px-4 py-1.5 text-xs font-semibold ${
                    sizeGuideTab === 'women' ? 'bg-[#171717] text-white' : 'text-neutral-600'
                  }`}
                >
                  Women&apos;s Cuts
                </button>
                <button
                  type="button"
                  onClick={() => setSizeGuideTab('men')}
                  className={`px-4 py-1.5 text-xs font-semibold ${
                    sizeGuideTab === 'men' ? 'bg-[#171717] text-white' : 'text-neutral-600'
                  }`}
                >
                  Men&apos;s Cuts
                </button>
              </div>

              <div className="inline-flex border border-neutral-300 p-1 bg-neutral-50">
                <button
                  type="button"
                  onClick={() => setSizeUnit('in')}
                  className={`px-3 py-1 text-xs font-medium ${
                    sizeUnit === 'in' ? 'bg-[#171717] text-white' : 'text-neutral-600'
                  }`}
                >
                  Inches
                </button>
                <button
                  type="button"
                  onClick={() => setSizeUnit('cm')}
                  className={`px-3 py-1 text-xs font-medium ${
                    sizeUnit === 'cm' ? 'bg-[#171717] text-white' : 'text-neutral-600'
                  }`}
                >
                  cm
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-neutral-200">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 uppercase text-[11px]">
                  <tr>
                    <th className="py-3 px-3.5">Size</th>
                    <th className="py-3 px-3.5 text-right">Chest</th>
                    <th className="py-3 px-3.5 text-right">Shoulder</th>
                    <th className="py-3 px-3.5 text-right">Waist</th>
                    <th className="py-3 px-3.5 text-right">Hip</th>
                    <th className="py-3 px-3.5 text-right">Shirt Length</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 tabular-nums">
                  {sizeRows.map((row) => (
                    <tr key={row.size} className="hover:bg-neutral-50">
                      <td className="py-2.5 px-3.5 font-semibold text-[#171717]">{row.size}</td>
                      <td className="py-2.5 px-3.5 text-right">{formatMeasurement(row.chest)}</td>
                      <td className="py-2.5 px-3.5 text-right">{formatMeasurement(row.shoulder)}</td>
                      <td className="py-2.5 px-3.5 text-right">{formatMeasurement(row.waist)}</td>
                      <td className="py-2.5 px-3.5 text-right">{formatMeasurement(row.hip)}</td>
                      <td className="py-2.5 px-3.5 text-right">{formatMeasurement(row.length)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-4 bg-neutral-50 border border-neutral-200 space-y-2 text-xs text-neutral-700">
              <p className="font-semibold text-[#171717]">
                Custom Tailoring &amp; Unstitched Fabric Cut
              </p>
              <p>
                Prefer bespoke stitching or continuous unstitched fabric? Select{' '}
                <strong>Custom Tailoring / Unstitched</strong> above and include your exact Chest,
                Shoulder, and Shirt Length inside your Shopping Bag Order Note, or message us directly
                on WhatsApp.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedSize('Custom Tailoring / Unstitched');
                  setSizeGuideOpen(false);
                }}
                className="mt-1 px-4 py-2 rounded-full bg-[#171717] text-white font-semibold tracking-wider"
              >
                SELECT CUSTOM TAILORING / UNSTITCHED
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Image Lightbox */}
      {lightboxOpen && mainImage && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close full-screen viewer"
            className="absolute top-5 right-5 p-2.5 bg-white/15 hover:bg-white/25 text-white"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={mainImage}
            alt={product.name}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[92vw] object-contain"
          />
        </div>
      )}
    </div>
  );
}
