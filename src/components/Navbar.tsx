import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Heart,
  Menu,
  Search,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatPKR } from '../lib/format';
import { BrandLogo } from './BrandLogo';

export function Navbar() {
  const {
    route,
    navigate,
    settings,
    products,
    cartCount,
    setCartOpen,
    wishlistIds,
    customerUser,
    searchOpen,
    setSearchOpen,
  } = useStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const social = settings?.socialLinks || {
    facebook: 'https://facebook.com',
    instagram: 'https://instagram.com',
    tiktok: 'https://tiktok.com',
    youtube: 'https://youtube.com',
  };

  const announcementText =
    settings?.promoBanner?.announcementText ||
    `Complimentary Nationwide Delivery · Orders Above PKR ${(settings?.freeDeliveryThreshold ?? 15000).toLocaleString()}`;

  const currentPath = route.split('?')[0];

  const headerConfig = settings?.headerConfig;
  const showAnnouncement = headerConfig?.showAnnouncement !== false;
  const showSearch = headerConfig?.showSearch !== false;
  const showAccount = headerConfig?.showAccount !== false;
  const showWishlist = headerConfig?.showWishlist !== false;
  const showCart = headerConfig?.showCart !== false;
  const isClassicLayout = headerConfig?.layout === 'classic';

  const navLinks: { label: string; path: string; badge?: string }[] = useMemo(() => {
    if (headerConfig && Array.isArray(headerConfig.navItems)) {
      return [...headerConfig.navItems]
        .filter((item) => item.enabled !== false && item.label.trim() && item.to.trim())
        .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
        .map((item) => ({
          label: item.label,
          path: item.to,
          badge: item.highlight ? 'NEW' : undefined,
        }));
    }
    return [
      { label: 'New Arrivals', path: '/shop?filter=new', badge: 'NEW' },
      { label: 'Men', path: '/men' },
      { label: 'Women', path: '/women' },
      { label: 'Best Sellers', path: '/shop?filter=bestsellers' },
      { label: 'All Products', path: '/shop' },
    ];
  }, [headerConfig]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && searchOpen) {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, setSearchOpen]);

  const liveResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products.slice(0, 6);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.fabricDetails.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.seasonalTag.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [products, searchQuery]);

  const handleLinkClick = (path: string) => {
    setMobileMenuOpen(false);
    navigate(path);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    setSearchOpen(false);
    navigate(q ? `/shop?search=${encodeURIComponent(q)}` : '/shop');
  };

  const handleResultClick = (slug: string) => {
    setSearchOpen(false);
    setSearchQuery('');
    navigate(`/product/${slug}`);
  };

  return (
    <div className="sticky top-0 z-40 bg-white border-b border-neutral-200">
      {/* Top Luxury Obsidian & Champagne Gold Announcement Bar */}
      {showAnnouncement && announcementText && (
        <div className="bg-gradient-to-r from-[#0B0B0B] via-[#1A150E] to-[#0B0B0B] border-b border-[#C69A43]/40 text-[#F8F5EF]">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-center gap-3 sm:gap-5">
            <span
              aria-hidden="true"
              className="hidden sm:inline-block w-10 md:w-16 h-px bg-gradient-to-r from-transparent to-[#C69A43]/75"
            />
            <span aria-hidden="true" className="text-[#D4AF37] text-[10px] leading-none shrink-0">
              ✦
            </span>
            <p className="text-center text-[10px] sm:text-[11px] font-medium tracking-[0.14em] sm:tracking-[0.22em] uppercase leading-snug text-[#F8F5EF]">
              {announcementText}
            </p>
            <span aria-hidden="true" className="text-[#D4AF37] text-[10px] leading-none shrink-0">
              ✦
            </span>
            <span
              aria-hidden="true"
              className="hidden sm:inline-block w-10 md:w-16 h-px bg-gradient-to-l from-transparent to-[#C69A43]/75"
            />
          </div>
        </div>
      )}

      {/* Main White Luxury Header */}
      <header className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 bg-white">
        {/* Tier 1: Social/Menu Left · Brand Logo · Actions Right */}
        <div
          className={`h-[70px] sm:h-[78px] lg:h-[88px] grid ${
            isClassicLayout ? 'grid-cols-2 lg:grid-cols-12' : 'grid-cols-3'
          } items-center gap-4 bg-white`}
        >
          {/* Left: Mobile Menu Button + Desktop Monochrome Social Icons (or Logo in classic layout) */}
          <div className={`flex items-center gap-3.5 ${isClassicLayout ? 'lg:col-span-3' : ''}`}>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-[#171717] hover:text-[#650B19] transition-colors"
            >
              <Menu className="w-5 h-5 stroke-[1.75]" />
            </button>

            {isClassicLayout ? (
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  handleLinkClick('/');
                }}
                className="hidden lg:inline-flex focus-visible:outline-2 focus-visible:outline-[#171717] rounded"
              >
                <BrandLogo variant="compact" />
              </a>
            ) : (
              <div className="hidden lg:flex items-center gap-3.5 text-[#171717]" aria-label="Social Media">
                <a
                  href={social.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook"
                  className="hover:text-[#650B19] transition-colors"
                >
                  <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current" aria-hidden="true">
                    <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.87.24-1.46 1.5-1.46h1.6V4.94c-.28-.04-1.23-.12-2.34-.12-2.31 0-3.9 1.41-3.9 4V11H7.7v3h2.66v8h3.14z" />
                  </svg>
                </a>
                <a
                  href={social.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  className="hover:text-[#650B19] transition-colors"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="w-3.5 h-3.5 stroke-current fill-none"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                  </svg>
                </a>
                <a
                  href={social.tiktok}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="TikTok"
                  className="hover:text-[#650B19] transition-colors"
                >
                  <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current" aria-hidden="true">
                    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.31 0 .61.05.9.14V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66 6.34 6.34 0 0 0 9.34 22a6.34 6.34 0 0 0 6.34-6.34V8.73a8.19 8.19 0 0 0 4.78 1.52V6.8a4.85 4.85 0 0 1-.87-.11z" />
                  </svg>
                </a>
                <a
                  href={social.youtube}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="YouTube"
                  className="hover:text-[#650B19] transition-colors"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
                    <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.2 31.2 0 0 0 0 12a31.2 31.2 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1c.5-1.9.5-5.8.5-5.8s0-3.9-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z" />
                  </svg>
                </a>
              </div>
            )}
          </div>

          {/* Center: Centered Brand Logo (or inline nav in classic layout) */}
          {isClassicLayout ? (
            <nav
              aria-label="Main navigation"
              className="hidden lg:flex lg:col-span-6 items-center justify-center gap-5 xl:gap-7"
            >
              {navLinks.map((item) => {
                const isActive =
                  route === item.path ||
                  (item.path !== '/' && currentPath === item.path && !item.path.includes('?'));
                return (
                  <a
                    key={`${item.label}-${item.path}`}
                    href={item.path}
                    onClick={(e) => {
                      e.preventDefault();
                      handleLinkClick(item.path);
                    }}
                    className={`relative text-[11px] font-medium tracking-[0.12em] uppercase whitespace-nowrap transition-colors ${
                      isActive
                        ? 'text-[#650B19] font-semibold'
                        : 'text-[#35180F] hover:text-[#650B19]'
                    }`}
                  >
                    {item.label}
                    {item.badge && (
                      <span className="ml-1 inline-block px-1.5 py-0.5 text-[8px] font-bold tracking-wider bg-[#C81E1E] text-white rounded-sm align-top -mt-1">
                        {item.badge}
                      </span>
                    )}
                  </a>
                );
              })}
            </nav>
          ) : (
            <div className="flex items-center justify-center">
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  handleLinkClick('/');
                }}
                className="focus-visible:outline-2 focus-visible:outline-[#171717] rounded"
              >
                <span className="hidden sm:inline-flex">
                  <BrandLogo variant="compact" />
                </span>
                <span className="sm:hidden inline-flex">
                  <BrandLogo variant="mobile" />
                </span>
              </a>
            </div>
          )}

          {/* Right: Search, Admin, Wishlist, Bag */}
          <div className={`flex items-center justify-end gap-1 sm:gap-2 ${isClassicLayout ? 'lg:col-span-3' : ''}`}>
            {showSearch && (
              <button
                type="button"
                onClick={() => setSearchOpen(!searchOpen)}
                aria-label="Search catalog"
                className="p-2 text-[#171717] hover:text-[#650B19] transition-colors"
              >
                <Search className="w-[18px] h-[18px] stroke-[1.6]" />
              </button>
            )}

            {showAccount && (
              <button
                type="button"
                onClick={() => handleLinkClick('/admin')}
                aria-label="Admin Dashboard"
                title="Admin Dashboard"
                className="p-2 text-[#171717] hover:text-[#650B19] transition-colors flex items-center cursor-pointer"
              >
                <User className="w-[18px] h-[18px] stroke-[1.6]" />
              </button>
            )}

            {showWishlist && (
              <button
                type="button"
                onClick={() => navigate('/account?tab=wishlist')}
                aria-label="Wishlist"
                className="relative p-2 text-[#171717] hover:text-[#650B19] transition-colors"
              >
                <Heart className="w-[18px] h-[18px] stroke-[1.6]" />
                <span className="absolute top-1 right-0.5 min-w-[15px] h-[15px] px-1 bg-[#111111] text-white text-[9px] font-semibold flex items-center justify-center rounded-full tabular-nums">
                  {wishlistIds.length}
                </span>
              </button>
            )}

            {showCart && (
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                aria-label="Shopping bag"
                className="relative p-2 text-[#171717] hover:text-[#650B19] transition-colors"
              >
                <ShoppingBag className="w-[18px] h-[18px] stroke-[1.6]" />
                <span className="absolute top-1 right-0.5 min-w-[15px] h-[15px] px-1 bg-[#111111] text-white text-[9px] font-semibold flex items-center justify-center rounded-full tabular-nums">
                  {cartCount}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Tier 2: Centered Desktop Navigation Strip (Centered Layout) */}
        {!isClassicLayout && (
          <nav
            aria-label="Main navigation"
            className="hidden lg:flex items-center justify-center gap-6 xl:gap-8 py-2.5 border-t border-neutral-100"
          >
            {navLinks.map((item) => {
              const isActive =
                route === item.path ||
                (item.path !== '/' && currentPath === item.path && !item.path.includes('?'));
              return (
                <a
                  key={`${item.label}-${item.path}`}
                  href={item.path}
                  onClick={(e) => {
                    e.preventDefault();
                    handleLinkClick(item.path);
                  }}
                  className={`relative text-[11px] font-medium tracking-[0.12em] uppercase whitespace-nowrap transition-colors ${
                    isActive
                      ? 'text-[#650B19] font-semibold'
                      : 'text-[#35180F] hover:text-[#650B19]'
                  }`}
                >
                  {item.label}
                  {item.badge && (
                    <span className="ml-1 inline-block px-1.5 py-0.5 text-[8px] font-bold tracking-wider bg-[#C81E1E] text-white rounded-sm align-top -mt-1">
                      {item.badge}
                    </span>
                  )}
                </a>
              );
            })}
          </nav>
        )}
      </header>

      {/* Instant Live Predictive Search Overlay */}
      {searchOpen && (
        <div className="border-t border-neutral-200 bg-white shadow-xl">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 space-y-4">
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-3">
              <Search className="w-4 h-4 text-[#171717] shrink-0" />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search sherwanis, Giza cotton, chanderi silk, organza, or SKU..."
                className="w-full rounded-full bg-neutral-50 border border-neutral-300 px-4 py-2.5 text-sm text-[#171717] focus:outline-none focus:border-[#111111]"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-full bg-[#111111] hover:bg-[#650B19] text-white text-xs font-semibold tracking-wider transition-colors whitespace-nowrap shrink-0"
              >
                Search All
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close predictive search"
                className="p-2 text-neutral-500 hover:text-[#171717]"
              >
                <X className="w-4 h-4" />
              </button>
            </form>

            {/* Live Predictive Results */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-neutral-500">
                <span>
                  {searchQuery.trim()
                    ? `Matching Ensembles (${liveResults.length})`
                    : 'Featured Quick Suggestions'}
                </span>
                {searchQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      const q = searchQuery.trim();
                      setSearchOpen(false);
                      navigate(`/shop?search=${encodeURIComponent(q)}`);
                    }}
                    className="text-[#650B19] font-semibold inline-flex items-center gap-1 hover:underline"
                  >
                    View all results <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>

              {liveResults.length === 0 ? (
                <p className="py-6 text-center text-sm text-neutral-500 bg-neutral-50 border border-neutral-200">
                  No garments matched &ldquo;{searchQuery}&rdquo;. Try searching cotton, silk, velvet, or bridal.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[55vh] overflow-y-auto pr-1">
                  {liveResults.map((item) => {
                    const price = item.discountPrice ?? item.price;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleResultClick(item.slug)}
                        className="flex items-center gap-3.5 p-2.5 text-left bg-neutral-50 hover:bg-white border border-neutral-200 hover:border-[#111111] transition-colors group"
                      >
                        <div className="w-14 aspect-[3/4] bg-white border border-neutral-200 shrink-0 overflow-hidden">
                          {item.images[0] ? (
                            <img
                              src={item.images[0]}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover object-top"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center font-serif text-xs text-[#650B19]">
                              EC
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] text-neutral-500 font-medium uppercase tracking-wide truncate">
                            {item.gender === 'men' ? "Men's" : "Women's"} · {item.category}
                          </p>
                          <p className="text-sm font-medium text-[#171717] group-hover:text-[#650B19] truncate mt-0.5">
                            {item.name}
                          </p>
                          <div className="flex items-center gap-2 mt-1 tabular-nums">
                            <span className="text-xs font-semibold text-[#C81E1E]">
                              {formatPKR(price)}
                            </span>
                            {item.discountPrice !== null && item.discountPrice < item.price && (
                              <span className="text-[11px] text-neutral-400 line-through">
                                {formatPKR(item.price)}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-80 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col justify-between p-6 overflow-y-auto border-r border-neutral-200">
            <div>
              <div className="flex items-center justify-between pb-5 border-b border-neutral-200">
                <BrandLogo variant="mobile" />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="p-2 text-[#171717]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="mt-6 flex flex-col gap-1">
                {navLinks.map((item) => (
                  <a
                    key={item.path}
                    href={item.path}
                    onClick={(e) => {
                      e.preventDefault();
                      handleLinkClick(item.path);
                    }}
                    className="py-3 px-2 text-xs font-semibold tracking-widest uppercase text-[#171717] hover:text-[#650B19] border-b border-neutral-100"
                  >
                    {item.label}
                  </a>
                ))}
                <a
                  href="/about"
                  onClick={(e) => {
                    e.preventDefault();
                    handleLinkClick('/about');
                  }}
                  className="py-3 px-2 text-xs font-semibold tracking-widest uppercase text-[#171717] hover:text-[#650B19] border-b border-neutral-100"
                >
                  About Us
                </a>
                <a
                  href="/track-order"
                  onClick={(e) => {
                    e.preventDefault();
                    handleLinkClick('/track-order');
                  }}
                  className="py-3 px-2 text-xs font-semibold tracking-widest uppercase text-[#650B19] border-b border-neutral-100"
                >
                  Track Your Order
                </a>
              </nav>
            </div>
            <div className="pt-6 border-t border-neutral-200 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => handleLinkClick('/account')}
                className="w-full py-2.5 px-4 rounded-full bg-[#111111] hover:bg-[#650B19] text-white text-xs font-semibold tracking-wider"
              >
                {customerUser ? `Account (${customerUser.name})` : 'Sign In / Register'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
