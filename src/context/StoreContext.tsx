import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiRequest, getCustomerToken, setAdminToken, setCustomerToken } from '../lib/api';
import type {
  CartItem,
  Category,
  CollectionConfig,
  Order,
  Product,
  PublicUser,
  Review,
  StoreSettings,
  WebsitePage,
} from '../types';

const CART_STORAGE_KEY = 'ec_shopping_cart_v1';
const GUEST_WISHLIST_KEY = 'ec_guest_wishlist_v1';
const SYNC_CHANNEL_NAME = 'ehsan_store_sync';

interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface StoreContextValue {
  route: string;
  navigate: (to: string) => void;
  settings: StoreSettings | null;
  products: Product[];
  categories: Category[];
  collections: CollectionConfig[];
  pages: WebsitePage[];
  reviews: Review[];
  loadingBootstrap: boolean;
  refreshStorefront: (options?: { broadcast?: boolean }) => Promise<void>;
  broadcastSync: () => void;

  cart: CartItem[];
  addToCart: (product: Product, size: string, color: string, quantity?: number, openDrawer?: boolean) => void;
  updateCartQuantity: (productId: string, size: string, color: string, quantity: number) => void;
  removeFromCart: (productId: string, size: string, color: string) => void;
  clearCart: () => void;
  cartSubtotal: number;
  cartDiscountTotal: number;
  cartNetSubtotal: number;
  deliveryFee: number;
  cartFinalTotal: number;
  cartCount: number;

  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  orderNote: string;
  setOrderNote: (note: string) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;

  customerUser: PublicUser | null;
  customerOrders: Order[];
  wishlistIds: string[];
  toggleWishlist: (productId: string) => Promise<void>;
  refreshCustomerSession: () => Promise<void>;
  isAdmin: boolean;
  needsAdminSetup: boolean;
  refreshAdminSession: () => Promise<void>;
  loginCustomer: (email: string, password: string) => Promise<void>;
  registerCustomer: (name: string, email: string, phone: string, password: string) => Promise<void>;
  logoutCustomer: () => void;

  showToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<string>(() => window.location.pathname + window.location.search);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [collections, setCollections] = useState<CollectionConfig[]>([]);
  const [pages, setPages] = useState<WebsitePage[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadingBootstrap, setLoadingBootstrap] = useState(true);
  const dataVersionRef = useRef<number>(0);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [wishlistIds, setWishlistIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(GUEST_WISHLIST_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [cartOpen, setCartOpen] = useState(false);
  const [orderNote, setOrderNote] = useState(() => {
    try {
      return localStorage.getItem('ec_order_note_v1') || '';
    } catch {
      return '';
    }
  });
  const [searchOpen, setSearchOpen] = useState(false);
  const [customerUser, setCustomerUser] = useState<PublicUser | null>(null);
  const [customerOrders, setCustomerOrders] = useState<Order[]>([]);
  const [hasAdminSession, setHasAdminSession] = useState(false);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const navigate = useCallback((to: string) => {
    if (to === window.location.pathname + window.location.search) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    window.history.pushState({}, '', to);
    setRoute(to);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(window.location.pathname + window.location.search);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const broadcastSync = useCallback(() => {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
        ch.postMessage({ type: 'SYNC_NOW', ts: Date.now() });
        ch.close();
      }
    } catch {
      // ignore channel unavailable
    }
  }, []);

  const refreshStorefront = useCallback(
    async (options?: { broadcast?: boolean }) => {
      try {
        const data = await apiRequest<{
          dataVersion?: number;
          settings: StoreSettings;
          products: Product[];
          categories?: Category[];
          collections?: CollectionConfig[];
          pages?: WebsitePage[];
          reviews: Review[];
        }>('/api/storefront/bootstrap');
        if (typeof data.dataVersion === 'number') {
          dataVersionRef.current = data.dataVersion;
        } else if (typeof data.settings?.dataVersion === 'number') {
          dataVersionRef.current = data.settings.dataVersion;
        }
        setSettings(data.settings);
        setProducts(data.products);
        setCategories(data.categories || []);
        setCollections(data.collections || data.settings?.collections?.filter((c) => c.isActive) || []);
        setPages(data.pages || []);
        setReviews(data.reviews);
        if (options?.broadcast) {
          broadcastSync();
        }
      } catch (err) {
        console.error('Failed to load storefront data:', err);
      } finally {
        setLoadingBootstrap(false);
      }
    },
    [broadcastSync],
  );

  // Real-time multi-tab and multi-session sync (SSE + BroadcastChannel + tab focus check)
  useEffect(() => {
    let es: EventSource | null = null;
    try {
      if (typeof EventSource !== 'undefined') {
        es = new EventSource('/api/storefront/stream');
        es.onmessage = (evt) => {
          try {
            const payload = JSON.parse(evt.data) as { dataVersion?: number };
            if (
              typeof payload.dataVersion === 'number' &&
              dataVersionRef.current > 0 &&
              payload.dataVersion !== dataVersionRef.current
            ) {
              void refreshStorefront();
            } else if (typeof payload.dataVersion === 'number' && dataVersionRef.current === 0) {
              dataVersionRef.current = payload.dataVersion;
            }
          } catch {
            // ignore keepalive/malformed frames
          }
        };
      }
    } catch {
      // ignore SSE fallback
    }

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
        channel.onmessage = () => {
          void refreshStorefront();
        };
      }
    } catch {
      // ignore
    }

    const checkVersionOnFocus = async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const res = await apiRequest<{ dataVersion: number }>('/api/storefront/version');
        if (dataVersionRef.current > 0 && res.dataVersion !== dataVersionRef.current) {
          void refreshStorefront();
        }
      } catch {
        // ignore offline check
      }
    };

    window.addEventListener('focus', checkVersionOnFocus);
    document.addEventListener('visibilitychange', checkVersionOnFocus);

    return () => {
      es?.close();
      channel?.close();
      window.removeEventListener('focus', checkVersionOnFocus);
      document.removeEventListener('visibilitychange', checkVersionOnFocus);
    };
  }, [refreshStorefront]);

  // Apply SEO, favicon, brand colors & typography CSS variables dynamically
  useEffect(() => {
    if (!settings) return;
    const rootStyle = document.documentElement.style;
    const pathOnly = route.split('?')[0];
    const isAdminRoute = pathOnly.startsWith('/admin');

    const colors = settings.brandColors;
    if (colors && !isAdminRoute) {
      rootStyle.setProperty('--brand-primary', colors.primary || '#1A1A1A');
      rootStyle.setProperty('--brand-accent', colors.accent || '#C59B38');
      rootStyle.setProperty('--brand-bg', colors.background || '#FFFFFF');
      rootStyle.setProperty('--brand-surface', colors.surface || '#FAF8F3');
      rootStyle.setProperty('--brand-text', colors.text || '#1A1A1A');
    } else if (isAdminRoute) {
      rootStyle.setProperty('--brand-primary', '#1A1A1A');
      rootStyle.setProperty('--brand-accent', '#C59B38');
      rootStyle.setProperty('--brand-bg', '#FFFFFF');
      rootStyle.setProperty('--brand-surface', '#FAF8F3');
      rootStyle.setProperty('--brand-text', '#1A1A1A');
    }

    const typo = settings.typography;
    if (typo && !isAdminRoute) {
      rootStyle.setProperty(
        '--brand-heading-font',
        typo.headingFont ? `"${typo.headingFont}", Georgia, serif` : '"Cormorant Garamond", Georgia, serif',
      );
      rootStyle.setProperty(
        '--brand-body-font',
        typo.bodyFont
          ? `"${typo.bodyFont}", system-ui, -apple-system, sans-serif`
          : '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
      );
    }

    if (settings.faviconUrl?.trim()) {
      let iconEl = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
      if (!iconEl) {
        iconEl = document.createElement('link');
        iconEl.rel = 'icon';
        document.head.appendChild(iconEl);
      }
      iconEl.href = settings.faviconUrl.trim();
    }

    if (!settings.seo || pathOnly.startsWith('/product/') || isAdminRoute) return;
    const seo = settings.seo;
    if (seo.homeTitle && pathOnly === '/') {
      document.title = seo.homeTitle;
    } else if (pathOnly === '/' && settings.storeName) {
      document.title = `${settings.storeName} — ${settings.slogan || 'Luxury Fashion'}`;
    }
    const setMeta = (selector: string, attr: 'name' | 'property', key: string, content: string) => {
      if (!content) return;
      let el = document.querySelector(selector) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.content = content;
    };
    setMeta('meta[name="description"]', 'name', 'description', seo.homeDescription || settings.storeDescription || '');
    setMeta('meta[property="og:title"]', 'property', 'og:title', seo.homeTitle || settings.storeName || '');
    setMeta('meta[property="og:description"]', 'property', 'og:description', seo.homeDescription || settings.storeDescription || '');
    const robotsValue = `${seo.robotsIndex !== false ? 'index' : 'noindex'}, ${seo.robotsFollow !== false ? 'follow' : 'nofollow'}`;
    setMeta('meta[name="robots"]', 'name', 'robots', robotsValue);
  }, [settings, route]);

  const refreshCustomerSession = useCallback(async () => {
    const token = getCustomerToken();
    if (!token) {
      setCustomerUser(null);
      setCustomerOrders([]);
      return;
    }
    try {
      const data = await apiRequest<{
        user: PublicUser;
        wishlistIds: string[];
        orders: Order[];
      }>('/api/auth/me', { authMode: 'customer' });
      setCustomerUser(data.user);
      setWishlistIds(data.wishlistIds);
      setCustomerOrders(data.orders);
    } catch {
      setCustomerToken(null);
      setCustomerUser(null);
      setCustomerOrders([]);
    }
  }, []);

  const refreshAdminSession = useCallback(async () => {
    try {
      const status = await apiRequest<{
        needsInitialSetup: boolean;
        authenticated?: boolean;
      }>('/api/admin/auth/status', { authMode: 'admin' });
      setNeedsAdminSetup(Boolean(status.needsInitialSetup));
      if (status.authenticated) {
        setHasAdminSession(true);
      } else {
        setAdminToken(null);
        setHasAdminSession(false);
      }
    } catch {
      setHasAdminSession(false);
    }
  }, []);

  useEffect(() => {
    refreshStorefront();
    refreshCustomerSession();
  }, [refreshStorefront, refreshCustomerSession]);

  useEffect(() => {
    refreshAdminSession();
  }, [route, refreshAdminSession]);

  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.altKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        navigate('/admin');
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [navigate]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem('ec_order_note_v1', orderNote);
    } catch {
      // ignore
    }
  }, [orderNote]);

  useEffect(() => {
    if (!customerUser) {
      try {
        localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(wishlistIds));
      } catch {
        // ignore
      }
    }
  }, [wishlistIds, customerUser]);

  const addToCart = useCallback(
    (product: Product, size: string, color: string, quantity = 1, openDrawer = true) => {
      if (product.stockQuantity <= 0) {
        showToast('This garment is currently out of stock.', 'error');
        return;
      }
      const effectivePrice = product.discountPrice ?? product.price;
      setCart((prev) => {
        const idx = prev.findIndex(
          (i) => i.productId === product.id && i.size === size && i.color === color,
        );
        if (idx !== -1) {
          const updated = [...prev];
          const nextQty = Math.min(product.stockQuantity, updated[idx].quantity + quantity);
          updated[idx] = { ...updated[idx], quantity: nextQty, maxStock: product.stockQuantity };
          return updated;
        }
        return [
          ...prev,
          {
            productId: product.id,
            sku: product.sku,
            slug: product.slug,
            name: product.name,
            image: product.images[0] || '',
            size,
            color,
            price: effectivePrice,
            originalPrice: product.price,
            quantity: Math.min(product.stockQuantity, quantity),
            maxStock: product.stockQuantity,
          },
        ];
      });
      showToast(`Added "${product.name}" to your bag.`);
      if (openDrawer) setCartOpen(true);
    },
    [showToast],
  );

  const updateCartQuantity = useCallback(
    (productId: string, size: string, color: string, quantity: number) => {
      if (quantity <= 0) {
        setCart((prev) =>
          prev.filter((i) => !(i.productId === productId && i.size === size && i.color === color)),
        );
        return;
      }
      setCart((prev) =>
        prev.map((i) =>
          i.productId === productId && i.size === size && i.color === color
            ? { ...i, quantity: Math.min(i.maxStock, quantity) }
            : i,
        ),
      );
    },
    [],
  );

  const removeFromCart = useCallback((productId: string, size: string, color: string) => {
    setCart((prev) =>
      prev.filter((i) => !(i.productId === productId && i.size === size && i.color === color)),
    );
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    setOrderNote('');
  }, []);

  const toggleWishlist = useCallback(
    async (productId: string) => {
      if (customerUser) {
        try {
          const res = await apiRequest<{ wishlistIds: string[]; added: boolean }>(
            '/api/account/wishlist/toggle',
            {
              method: 'POST',
              authMode: 'customer',
              body: JSON.stringify({ productId }),
            },
          );
          setWishlistIds(res.wishlistIds);
          showToast(res.added ? 'Saved to your wishlist.' : 'Removed from your wishlist.', 'info');
        } catch (err: unknown) {
          showToast((err as Error).message || 'Unable to update wishlist', 'error');
        }
      } else {
        setWishlistIds((prev) => {
          const exists = prev.includes(productId);
          showToast(exists ? 'Removed from wishlist.' : 'Saved to wishlist.', 'info');
          return exists ? prev.filter((id) => id !== productId) : [...prev, productId];
        });
      }
    },
    [customerUser, showToast],
  );

  const loginCustomer = useCallback(
    async (email: string, password: string) => {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setCustomerToken(res.token);
      await refreshCustomerSession();
      showToast(`Welcome back, ${res.user.name}.`);
    },
    [refreshCustomerSession, showToast],
  );

  const registerCustomer = useCallback(
    async (name: string, email: string, phone: string, password: string) => {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, phone, password }),
      });
      setCustomerToken(res.token);
      await refreshCustomerSession();
      showToast(`Welcome to EHSAN COLLECTION, ${res.user.name}.`);
    },
    [refreshCustomerSession, showToast],
  );

  const logoutCustomer = useCallback(() => {
    setCustomerToken(null);
    setCustomerUser(null);
    setCustomerOrders([]);
    showToast('Signed out of your account.', 'info');
  }, [showToast]);

  const cartSubtotal = cart.reduce((sum, i) => sum + i.originalPrice * i.quantity, 0);
  const cartNetSubtotal = cart.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const cartDiscountTotal = Math.max(0, cartSubtotal - cartNetSubtotal);
  const baseDelivery = settings?.deliveryCharges ?? 350;
  const freeThreshold = settings?.freeDeliveryThreshold ?? 5000;
  const deliveryFee =
    cart.length === 0 ? 0 : cartNetSubtotal >= freeThreshold ? 0 : baseDelivery;
  const cartFinalTotal = cartNetSubtotal + deliveryFee;
  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <StoreContext.Provider
      value={{
        route,
        navigate,
        settings,
        products,
        categories,
        collections,
        pages,
        reviews,
        loadingBootstrap,
        refreshStorefront,
        broadcastSync,
        cart,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        cartSubtotal,
        cartDiscountTotal,
        cartNetSubtotal,
        deliveryFee,
        cartFinalTotal,
        cartCount,
        cartOpen,
        setCartOpen,
        orderNote,
        setOrderNote,
        searchOpen,
        setSearchOpen,
        customerUser,
        customerOrders,
        wishlistIds,
        toggleWishlist,
        refreshCustomerSession,
        isAdmin: hasAdminSession,
        needsAdminSetup,
        refreshAdminSession,
        loginCustomer,
        registerCustomer,
        logoutCustomer,
        showToast,
      }}
    >
      {children}

      {/* Minimal Toast Stack */}
      <div
        aria-live="polite"
        className="fixed bottom-5 left-5 z-50 flex flex-col gap-2 max-w-sm pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto px-4 py-3 text-sm font-medium shadow-lg border rounded-md transition-all ${
              t.tone === 'error'
                ? 'bg-[#35180F] text-[#FFF5E4] border-red-400/50'
                : t.tone === 'info'
                  ? 'bg-[#FFF5E4] text-[#35180F] border-[#35180F]/20'
                  : 'bg-[#650B19] text-[#F8E8C8] border-[#C99A35]/60'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
