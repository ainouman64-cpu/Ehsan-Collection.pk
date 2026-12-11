import React, { useState } from 'react';
import { Heart, ShoppingBag } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import { formatPKR } from '../lib/format';
import type { Product } from '../types';

interface ProductCardProps {
  product: Product;
  index?: number;
  variant?: 'default' | 'editorial';
}

export function ProductCard({ product, index = 0, variant = 'default' }: ProductCardProps) {
  const { navigate, wishlistIds, toggleWishlist, addToCart } = useStore();
  const [imgError, setImgError] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const isWishlisted = wishlistIds.includes(product.id);
  const effectivePrice = product.discountPrice ?? product.price;
  const hasDiscount = product.discountPrice !== null && product.discountPrice < product.price;
  const discountPct = hasDiscount
    ? Math.max(1, Math.round(((product.price - effectivePrice) / product.price) * 100))
    : 0;
  const outOfStock = product.stockQuantity <= 0;
  const primaryImage = product.images[0];
  const secondaryImage = product.images[1];

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    addToCart(
      product,
      product.sizes[0] || 'Standard',
      product.colors[0]?.name || 'Default',
      1,
      true,
    );
  };

  const handleWishlist = (e: React.MouseEvent) => {
    e.stopPropagation();
    toggleWishlist(product.id);
  };

  const staggerDelay = prefersReducedMotion ? 0 : Math.min((index % 6) * 0.055, 0.28);

  return (
    <motion.article
      initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{
        duration: prefersReducedMotion ? 0 : 0.48,
        delay: staggerDelay,
        ease: [0.16, 1, 0.3, 1],
      }}
      whileHover={prefersReducedMotion ? undefined : { y: -4 }}
      onClick={() => navigate(`/product/${product.slug}`)}
      className="group cursor-pointer flex flex-col bg-white"
    >
      {/* Sharp 3:4 Portrait Image Frame with Silky Editorial Motion */}
      <div className="relative aspect-[3/4] w-full bg-[#F6F5F2] overflow-hidden">
        {primaryImage && !imgError ? (
          <>
            <img
              src={primaryImage}
              alt={product.name}
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setImgError(true)}
              className={`w-full h-full object-cover object-top transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                secondaryImage
                  ? 'group-hover:opacity-0 group-hover:scale-[1.045]'
                  : 'group-hover:scale-[1.045]'
              }`}
            />
            {secondaryImage && (
              <img
                src={secondaryImage}
                alt={`${product.name} fabric detail`}
                referrerPolicy="no-referrer"
                loading="lazy"
                className="absolute inset-0 w-full h-full object-cover object-top opacity-0 group-hover:opacity-100 scale-100 group-hover:scale-[1.045] transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
              />
            )}
          </>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#F6F5F2]">
            <span className="font-serif text-2xl font-semibold text-[#650B19] tracking-widest">
              EC
            </span>
            <span className="mt-2 text-xs text-neutral-500">{product.name}</span>
          </div>
        )}

        {/* Subtle Luxury Bottom Gradient on Hover */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/30 via-black/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"
        />

        {/* Top-Right Black Discount / Sold Out / New Tag */}
        {(outOfStock || hasDiscount || product.isNewArrival) && (
          <span className="absolute top-3 right-3 px-2.5 py-1 bg-[#111111] text-white text-[11px] font-semibold tracking-wider tabular-nums">
            {outOfStock ? 'Sold Out' : hasDiscount ? `-${discountPct}%` : 'NEW'}
          </span>
        )}

        {/* Subtle Top-Left Wishlist Button */}
        <button
          type="button"
          onClick={handleWishlist}
          aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
          className={`absolute top-3 left-3 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-[#171717] flex items-center justify-center shadow-sm transition-all duration-200 cursor-pointer ${
            isWishlisted ? 'opacity-100 scale-100' : 'opacity-0 scale-95 group-hover:opacity-100 group-hover:scale-100'
          }`}
        >
          <Heart
            className={`w-3.5 h-3.5 transition-transform duration-200 group-hover:scale-105 ${
              isWishlisted ? 'fill-[#650B19] text-[#650B19]' : 'text-[#171717]'
            }`}
          />
        </button>

        {/* Subtle Hover Quick Add Bar */}
        {!outOfStock && (
          <div className="absolute inset-x-3 bottom-3 opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-250 ease-out">
            <button
              type="button"
              onClick={handleQuickAdd}
              className="w-full py-2.5 px-3 bg-[#111111]/92 hover:bg-[#650B19] text-white text-xs font-semibold tracking-wider uppercase flex items-center justify-center gap-1.5 backdrop-blur-xs transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Add to Bag</span>
            </button>
          </div>
        )}
      </div>

      {/* Editorial Centered Caption (Collection Pages) vs Bold Storefront Caption */}
      {variant === 'editorial' ? (
        <div className="pt-3.5 pb-1 px-2 text-center space-y-1">
          <h3 className="text-[13px] sm:text-sm font-medium tracking-[0.03em] text-[#171717] group-hover:text-[#650B19] transition-colors line-clamp-1">
            {product.name}
          </h3>
          <div className="flex flex-wrap items-baseline justify-center gap-2.5 tabular-nums">
            {hasDiscount ? (
              <>
                <span className="text-xs sm:text-[13px] text-neutral-500 line-through">
                  {formatPKR(product.price)}
                </span>
                <span className="text-sm sm:text-[15px] font-semibold text-[#C81E1E]">
                  {formatPKR(effectivePrice)}
                </span>
              </>
            ) : (
              <span className="text-sm sm:text-[15px] font-semibold text-[#171717]">
                {formatPKR(effectivePrice)}
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="pt-3.5 space-y-1">
          <p className="text-xs font-mono text-neutral-500 uppercase tracking-wide truncate">
            {product.sku}
          </p>
          <h3 className="text-sm sm:text-base font-medium text-[#171717] leading-snug group-hover:text-[#650B19] transition-colors line-clamp-1">
            {product.name}
          </h3>
          <div className="flex flex-wrap items-baseline gap-2.5 pt-0.5 tabular-nums">
            {hasDiscount ? (
              <>
                <span className="text-xs sm:text-sm text-neutral-500 line-through">
                  {formatPKR(product.price)}
                </span>
                <span className="text-[15px] sm:text-lg font-bold text-[#C81E1E]">
                  {formatPKR(effectivePrice)}
                </span>
              </>
            ) : (
              <span className="text-[15px] sm:text-lg font-bold text-[#171717]">
                {formatPKR(effectivePrice)}
              </span>
            )}
          </div>
        </div>
      )}
    </motion.article>
  );
}
