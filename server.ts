import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import {
  ADMIN_IDLE_TIMEOUT_MS,
  clearAdminSessionCookie,
  emitAdminSessionCookie,
  generateHighEntropyCode,
  hashPassword,
  optionalAuth,
  requireAdmin,
  requireAuth,
  requirePermission,
  requireSuperAdmin,
  revokeAdminSession,
  signToken,
  touchAdminSession,
  verifyAdminRequest,
  verifyPassword,
} from './server/auth.ts';
import type { AuthRequest } from './server/auth.ts';
import {
  BACKUPS_DIR,
  createBackupSnapshot,
  createId,
  dbEvents,
  deleteUploadedFileSafe,
  pushNotification,
  readDb,
  recordActivity,
  restoreBackupSnapshot,
  sanitizeUser,
  saveUploadedImageDataUrl,
  saveUploadedMediaDataUrl,
  slugify,
  UPLOADS_DIR,
  verifyBackupFile,
  writeDb,
} from './server/db.ts';
import type { DatabaseState, StoredUser } from './server/db.ts';
import {
  ADMIN_ROLES,
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_ACTIONS,
  PERMISSION_MODULES,
  resolveEffectivePermissions,
} from './server/rbac.ts';
import type {
  AdminPermissionMatrix,
  AdminRoleName,
  Category,
  CollectionConfig,
  Coupon,
  InquiryStatus,
  InventoryLog,
  MediaFile,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PermissionAction,
  PermissionModule,
  Product,
  ProductStatus,
  ProductVariant,
  ReviewStatus,
  StoreSettings,
  WebsitePage,
} from './src/types.ts';

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '22mb' }));
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});
app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isStrongAccessCode(code: string): boolean {
  const trimmed = code.trim();
  return trimmed.length >= 10 && /[A-Za-z]/.test(trimmed) && /\d/.test(trimmed);
}

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '').slice(-10);
}

function sanitizeAccessCodeInput(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').trim();
}

// ============================================================================
// SLIDING-WINDOW IN-MEMORY RATE LIMITER
// ============================================================================
const rateBuckets = new Map<string, number[]>();

function createRateLimiter(bucketName: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${bucketName}:${ip}`;
    const now = Date.now();
    const recent = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({
        error: 'Too many requests in a short period. Please wait briefly before trying again.',
      });
      return;
    }
    recent.push(now);
    rateBuckets.set(key, recent);
    next();
  };
}

const authRateLimit = createRateLimiter('auth', 25, 10 * 60 * 1000);
const publicPostLimit = createRateLimiter('public_post', 30, 10 * 60 * 1000);

// ============================================================================
// COUPON EVALUATION HELPER (SHARED BY /api/coupons/validate & /api/orders)
// ============================================================================
function evaluateCouponForCart(
  db: DatabaseState,
  rawCode: string,
  items: { product: Product; quantity: number; effectivePrice: number }[],
): { valid: true; coupon: Coupon; discountAmount: number } | { valid: false; error: string } {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return { valid: false, error: 'Please enter a promo code.' };
  }
  const coupon = db.coupons.find((c) => c.code.toUpperCase() === code);
  if (!coupon || !coupon.isActive) {
    return { valid: false, error: 'This promo code is invalid or inactive.' };
  }
  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) {
    return { valid: false, error: 'This promo code has expired.' };
  }
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
    return { valid: false, error: 'This promo code has reached its maximum usage limit.' };
  }

  const cartNet = items.reduce((sum, it) => sum + it.effectivePrice * it.quantity, 0);
  if (coupon.minOrderValue > 0 && cartNet < coupon.minOrderValue) {
    return {
      valid: false,
      error: `Minimum order subtotal of PKR ${coupon.minOrderValue.toLocaleString()} is required for code ${coupon.code}.`,
    };
  }

  const hasProductScope = coupon.applicableProductIds.length > 0;
  const hasCategoryScope = coupon.applicableCategories.length > 0;
  const eligibleItems = items.filter((it) => {
    if (!hasProductScope && !hasCategoryScope) return true;
    const matchProd = hasProductScope && coupon.applicableProductIds.includes(it.product.id);
    const matchCat =
      hasCategoryScope &&
      coupon.applicableCategories.some((c) => c.toLowerCase() === it.product.category.toLowerCase());
    return matchProd || matchCat;
  });

  if (eligibleItems.length === 0) {
    return {
      valid: false,
      error: `Promo code ${coupon.code} does not apply to the items currently in your bag.`,
    };
  }

  const eligibleNet = eligibleItems.reduce((sum, it) => sum + it.effectivePrice * it.quantity, 0);
  let discountAmount = 0;
  if (coupon.discountType === 'percentage') {
    discountAmount = Math.round((eligibleNet * Math.min(100, Math.max(0, coupon.discountValue))) / 100);
  } else {
    discountAmount = Math.min(eligibleNet, Math.max(0, Math.round(coupon.discountValue)));
  }
  if (coupon.maxDiscountAmount && coupon.maxDiscountAmount > 0) {
    discountAmount = Math.min(discountAmount, coupon.maxDiscountAmount);
  }
  discountAmount = Math.min(eligibleNet, Math.max(0, discountAmount));

  return { valid: true, coupon, discountAmount };
}

function getStockNotificationTriggers(
  db: DatabaseState,
  product: Product,
  previousStock: number,
  newStock: number,
): void {
  if (newStock <= 0 && previousStock > 0) {
    pushNotification(db, {
      type: 'out_of_stock',
      title: 'Out of Stock Alert',
      message: `${product.name} (${product.sku}) has reached 0 units in inventory.`,
      linkTab: 'inventory',
      recordId: product.id,
    });
  } else if (newStock > 0 && newStock <= product.lowStockThreshold && previousStock > product.lowStockThreshold) {
    pushNotification(db, {
      type: 'low_stock',
      title: 'Low Stock Warning',
      message: `${product.name} (${product.sku}) dropped to ${newStock} remaining units.`,
      linkTab: 'inventory',
      recordId: product.id,
    });
  }
}

function findMediaReferences(db: DatabaseState, url: string): string[] {
  const refs: string[] = [];
  for (const p of db.products) {
    if (p.images.includes(url) || p.ogImage === url) {
      refs.push(`Product: ${p.name}`);
    }
  }
  for (const c of db.categories) {
    if (c.imageUrl === url) refs.push(`Category: ${c.name}`);
  }
  for (const s of db.settings.heroSlides || []) {
    if (s.imageUrl === url) refs.push(`Hero Slide: ${s.heading || s.alt || s.id}`);
  }
  for (const sec of db.settings.homepageSections || []) {
    if (sec.imageUrl === url) refs.push(`Homepage Section: ${sec.title}`);
  }
  for (const col of db.settings.collections || []) {
    if (col.imageUrl === url) refs.push(`Collection: ${col.name}`);
  }
  if (db.settings.heroBanner?.imageUrl === url) refs.push('Hero Banner');
  if (db.settings.promoBanner?.imageUrl === url) refs.push('Promo Banner');
  if (db.settings.logoUrl === url) refs.push('Store Logo');
  if (db.settings.faviconUrl === url) refs.push('Store Favicon');
  if (db.settings.footerContent?.logoUrl === url) refs.push('Footer Logo');
  if (db.settings.seo?.ogImage === url) refs.push('Homepage SEO OG Image');
  return refs;
}

function scrubDeletedProductReferences(db: DatabaseState, deletedIds: Set<string>): void {
  if (deletedIds.size === 0) return;
  for (const [uid, list] of Object.entries(db.wishlists || {})) {
    if (Array.isArray(list)) {
      db.wishlists[uid] = list.filter((pid) => !deletedIds.has(pid));
    }
  }
  db.products = db.products.map((p) =>
    Array.isArray(p.relatedProductIds) && p.relatedProductIds.some((id) => deletedIds.has(id))
      ? { ...p, relatedProductIds: p.relatedProductIds.filter((id) => !deletedIds.has(id)) }
      : p,
  );
  db.coupons = db.coupons.map((c) =>
    Array.isArray(c.applicableProductIds) && c.applicableProductIds.some((id) => deletedIds.has(id))
      ? { ...c, applicableProductIds: c.applicableProductIds.filter((id) => !deletedIds.has(id)) }
      : c,
  );
}

// ============================================================================
// SEO: ROBOTS.TXT & DYNAMIC SITEMAP.XML
// ============================================================================
app.get('/robots.txt', (req, res) => {
  const db = readDb();
  const seo = db.settings.seo;
  const baseUrl = (
    seo?.canonicalBaseUrl ||
    process.env.APP_URL ||
    `${req.protocol}://${req.get('host')}`
  ).replace(/\/$/, '');

  const allowRule = seo?.robotsIndex === false ? 'Disallow: /' : 'Allow: /';
  const customLines = seo?.robotsCustom?.trim() ? `\n${seo.robotsCustom.trim()}\n` : '';
  res.type('text/plain').send(
    `User-agent: *\n${allowRule}\nDisallow: /admin\nDisallow: /api/${customLines}\nSitemap: ${baseUrl}/sitemap.xml\n`,
  );
});

app.get('/sitemap.xml', (req, res) => {
  const db = readDb();
  const seo = db.settings.seo;
  const baseUrl = (
    seo?.canonicalBaseUrl ||
    process.env.APP_URL ||
    `${req.protocol}://${req.get('host')}`
  ).replace(/\/$/, '');

  const staticRoutes = [
    '',
    '/men',
    '/women',
    '/shop',
    '/track-order',
    '/about',
    '/contact',
    '/faq',
    '/policy/shipping',
    '/policy/returns',
    '/policy/exchange',
    '/policy/privacy',
    '/policy/terms',
  ];

  const productRoutes = db.products
    .filter((p) => p.isPublished && p.status !== 'Draft' && p.status !== 'Archived')
    .map((p) => `/product/${p.slug}`);

  const customPageRoutes = db.pages
    .filter((pg) => pg.status === 'Published' && !pg.isSystemDefault)
    .map((pg) => `/page/${pg.slug}`);

  const urls = [...staticRoutes, ...productRoutes, ...customPageRoutes]
    .map(
      (route) =>
        `  <url>\n    <loc>${baseUrl}${route}</loc>\n    <changefreq>weekly</changefreq>\n    <priority>${route === '' ? '1.0' : '0.8'}</priority>\n  </url>`,
    )
    .join('\n');

  res
    .type('application/xml')
    .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`);
});

// ============================================================================
// PUBLIC STOREFRONT APIS & REAL-TIME SYNC STREAM
// ============================================================================
app.get('/api/storefront/version', (_req, res) => {
  const db = readDb();
  res.json({ dataVersion: db.dataVersion || db.settings.dataVersion || 1 });
});

app.get('/api/storefront/stream', (req, res) => {
  const db = readDb();
  const currentVersion = db.dataVersion || db.settings.dataVersion || 1;
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-store, no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`data: ${JSON.stringify({ dataVersion: currentVersion })}\n\n`);

  const onChange = (nextVersion: number) => {
    try {
      res.write(`data: ${JSON.stringify({ dataVersion: nextVersion })}\n\n`);
    } catch {
      // client disconnected
    }
  };

  dbEvents.on('change', onChange);
  const heartbeat = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    dbEvents.off('change', onChange);
  });
});

app.get('/api/storefront/bootstrap', (_req, res) => {
  const db = readDb();
  const publishedProducts = db.products.filter(
    (p) => p.isPublished && p.status !== 'Draft' && p.status !== 'Archived',
  );
  const approvedReviews = db.reviews
    .filter((r) => !r.status || r.status === 'Approved')
    .slice(0, 50);
  const activeCategories = db.categories
    .filter((c) => c.isActive)
    .sort((a, b) => a.displayOrder - b.displayOrder);
  const publishedPages = db.pages.filter((pg) => pg.status === 'Published');
  const activeCollections = (db.settings.collections || [])
    .filter((col) => col.isActive)
    .sort((a, b) => a.displayOrder - b.displayOrder);

  res.json({
    dataVersion: db.dataVersion || db.settings.dataVersion || 1,
    settings: db.settings,
    products: publishedProducts,
    reviews: approvedReviews,
    categories: activeCategories,
    collections: activeCollections,
    pages: publishedPages,
  });
});

app.get('/api/pages/:slug', (req, res) => {
  const db = readDb();
  const slug = String(req.params.slug || '').replace(/^\/+/, '');
  const page = db.pages.find((pg) => pg.slug === slug && pg.status === 'Published');
  if (!page) {
    res.status(404).json({ error: 'Page not found' });
    return;
  }
  res.json({ page });
});

app.get('/api/products', (req, res) => {
  const db = readDb();
  let list = db.products.filter((p) => p.isPublished && p.status !== 'Draft' && p.status !== 'Archived');

  const gender = typeof req.query.gender === 'string' ? req.query.gender : '';
  const collectionSlug = typeof req.query.collection === 'string' ? req.query.collection.trim().toLowerCase() : '';
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const fabric = typeof req.query.fabric === 'string' ? req.query.fabric.trim().toLowerCase() : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const size = typeof req.query.size === 'string' ? req.query.size : '';
  const color = typeof req.query.color === 'string' ? req.query.color.toLowerCase() : '';
  const availability = typeof req.query.availability === 'string' ? req.query.availability : '';
  const minPrice = Number(req.query.minPrice || 0);
  const maxPrice = Number(req.query.maxPrice || 0);
  const newArrival = req.query.newArrival === 'true';
  const bestSeller = req.query.bestSeller === 'true';
  const featured = req.query.featured === 'true';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'featured';

  if (collectionSlug) {
    const col = (db.settings.collections || []).find(
      (c) => c.isActive && c.slug.toLowerCase() === collectionSlug,
    );
    if (col) {
      if (col.filterType === 'gender' && col.gender) {
        list = list.filter((p) => p.gender === col.gender);
      } else if (col.filterType === 'new_arrivals') {
        list = list.filter((p) => p.isNewArrival);
      } else if (col.filterType === 'best_sellers') {
        list = list.filter((p) => p.isBestSeller);
      } else if (col.filterType === 'ready_made') {
        const names = (col.categoryNames || []).map((n) => n.toLowerCase());
        list = list.filter((p) => {
          const catLower = p.category.toLowerCase();
          if (names.length > 0 && names.includes(catLower)) return true;
          return !catLower.includes('unstitched') && (catLower.includes('stitched') || catLower.includes('casual') || catLower.includes('formal'));
        });
      } else if (col.filterType === 'categories' && col.categoryNames && col.categoryNames.length > 0) {
        const names = new Set(col.categoryNames.map((n) => n.toLowerCase()));
        list = list.filter((p) => names.has(p.category.toLowerCase()));
      }
    }
  }
  if (gender === 'men' || gender === 'women') {
    list = list.filter((p) => p.gender === gender);
  }
  if (category && category !== 'all') {
    list = list.filter((p) => p.category.toLowerCase() === category.toLowerCase());
  }
  if (fabric && fabric !== 'all') {
    list = list.filter((p) => p.fabricDetails.toLowerCase().includes(fabric));
  }
  if (search) {
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(search) ||
        p.description.toLowerCase().includes(search) ||
        p.category.toLowerCase().includes(search) ||
        p.sku.toLowerCase().includes(search) ||
        p.fabricDetails.toLowerCase().includes(search) ||
        (p.tags || []).some((t) => t.toLowerCase().includes(search)),
    );
  }
  if (size && size !== 'all') {
    list = list.filter((p) => p.sizes.includes(size));
  }
  if (color && color !== 'all') {
    list = list.filter((p) => p.colors.some((c) => c.name.toLowerCase().includes(color)));
  }
  if (availability === 'in_stock') {
    list = list.filter((p) => p.stockQuantity > 0);
  } else if (availability === 'out_of_stock') {
    list = list.filter((p) => p.stockQuantity <= 0);
  }
  if (minPrice > 0) {
    list = list.filter((p) => (p.discountPrice ?? p.price) >= minPrice);
  }
  if (maxPrice > 0) {
    list = list.filter((p) => (p.discountPrice ?? p.price) <= maxPrice);
  }
  if (newArrival) list = list.filter((p) => p.isNewArrival);
  if (bestSeller) list = list.filter((p) => p.isBestSeller);
  if (featured) list = list.filter((p) => p.isFeatured);

  if (sort === 'price_asc') {
    list.sort((a, b) => (a.discountPrice ?? a.price) - (b.discountPrice ?? b.price));
  } else if (sort === 'price_desc') {
    list.sort((a, b) => (b.discountPrice ?? b.price) - (a.discountPrice ?? a.price));
  } else if (sort === 'newest') {
    list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } else if (sort === 'best_selling' || sort === 'best-selling') {
    list.sort(
      (a, b) =>
        Number(b.isBestSeller) - Number(a.isBestSeller) || Number(b.isFeatured) - Number(a.isFeatured),
    );
  } else {
    list.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
  }

  res.json({ products: list });
});

app.get('/api/products/:slug', (req, res) => {
  const db = readDb();
  const product = db.products.find(
    (p) =>
      p.isPublished &&
      p.status !== 'Draft' &&
      p.status !== 'Archived' &&
      (p.slug === req.params.slug || p.id === req.params.slug),
  );
  if (!product) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }

  let related: Product[] = [];
  if (product.relatedProductIds && product.relatedProductIds.length > 0) {
    related = db.products.filter(
      (p) =>
        p.isPublished &&
        p.id !== product.id &&
        product.relatedProductIds?.includes(p.id),
    );
  }
  if (related.length < 4) {
    const extra = db.products.filter(
      (p) =>
        p.isPublished &&
        p.id !== product.id &&
        !related.some((r) => r.id === p.id) &&
        p.gender === product.gender,
    );
    related = [...related, ...extra].slice(0, 4);
  }

  const productReviews = db.reviews.filter(
    (r) =>
      (!r.status || r.status === 'Approved') &&
      (r.productId === product.id ||
        r.productSlug === product.slug ||
        r.productName.toLowerCase() === product.name.toLowerCase()),
  );
  res.json({ product, related, reviews: productReviews });
});

app.post('/api/newsletter', publicPostLimit, (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  const db = readDb();
  const exists = db.newsletter.some((n) => n.email === email);
  if (!exists) {
    db.newsletter.push({ id: createId('sub'), email, createdAt: new Date().toISOString() });
    writeDb(db);
  }
  res.json({ message: 'Subscribed to EHSAN COLLECTION Atelier dispatches.' });
});

app.post('/api/reviews', publicPostLimit, optionalAuth, (req: AuthRequest, res) => {
  const customerName = typeof req.body?.customerName === 'string' ? req.body.customerName.trim() : '';
  const city = typeof req.body?.city === 'string' ? req.body.city.trim() : 'Lahore';
  const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';
  const productName =
    typeof req.body?.productName === 'string' ? req.body.productName.trim() : 'EHSAN COLLECTION Ensemble';
  const productId = typeof req.body?.productId === 'string' ? req.body.productId.trim() : undefined;
  const productSlug = typeof req.body?.productSlug === 'string' ? req.body.productSlug.trim() : undefined;
  const fitRaw = typeof req.body?.fitFeedback === 'string' ? req.body.fitFeedback : 'True to Size';
  const fitFeedback = (
    ['Runs Small', 'True to Size', 'Relaxed Fit'].includes(fitRaw) ? fitRaw : 'True to Size'
  ) as 'Runs Small' | 'True to Size' | 'Relaxed Fit';
  const rating = Math.min(5, Math.max(1, Number(req.body?.rating || 5)));

  if (!customerName || comment.length < 10) {
    res.status(400).json({ error: 'Please provide your name and a review of at least 10 characters.' });
    return;
  }

  let photoUrl: string | undefined;
  if (typeof req.body?.photoDataUrl === 'string' && req.body.photoDataUrl.startsWith('data:image/')) {
    try {
      photoUrl = saveUploadedImageDataUrl(req.body.photoDataUrl, 'rev', 3 * 1024 * 1024);
    } catch (err: unknown) {
      res.status(400).json({ error: (err as Error).message });
      return;
    }
  }

  const db = readDb();
  const isVerifiedBuyer = Boolean(
    req.authUser &&
      db.orders.some(
        (o) =>
          (o.userId === req.authUser?.sub ||
            (o.customerEmail && o.customerEmail.toLowerCase() === req.authUser?.email)) &&
          (!productId || o.items.some((i) => i.productId === productId)),
      ),
  );

  const review = {
    id: createId('rev'),
    customerName,
    city: city || 'Lahore',
    rating,
    comment,
    productName,
    productId,
    productSlug,
    fitFeedback,
    photoUrl,
    verifiedPurchase: isVerifiedBuyer,
    status: 'Pending' as ReviewStatus,
    createdAt: new Date().toISOString(),
  };
  db.reviews.unshift(review);
  pushNotification(db, {
    type: 'review',
    title: 'New Review Pending Moderation',
    message: `${customerName} submitted a ${rating}-star review on ${productName}.`,
    linkTab: 'reviews',
    recordId: review.id,
  });
  writeDb(db);
  res.status(201).json({
    review,
    message: 'Thank you! Your review has been submitted for moderation.',
  });
});

app.post('/api/contact', publicPostLimit, (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
  const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : 'General Inquiry';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

  if (!name || (!email && !phone) || message.length < 10) {
    res.status(400).json({
      error: 'Please provide your name, an email or phone number, and a message of at least 10 characters.',
    });
    return;
  }

  const db = readDb();
  const now = new Date().toISOString();
  const entry = {
    id: createId('msg'),
    name,
    email,
    phone,
    subject: subject || 'General Inquiry',
    message,
    read: false,
    inquiryStatus: 'New' as InquiryStatus,
    createdAt: now,
    updatedAt: now,
  };
  db.contactMessages.unshift(entry);
  pushNotification(db, {
    type: 'inquiry',
    title: 'New Client Inquiry',
    message: `${name} (${phone || email}): ${entry.subject}`,
    linkTab: 'messages',
    recordId: entry.id,
  });
  writeDb(db);
  res.status(201).json({
    message: 'Thank you for contacting EHSAN COLLECTION. Your message has been received.',
    entry,
  });
});

app.post('/api/coupons/validate', publicPostLimit, (req, res) => {
  const code = typeof req.body?.code === 'string' ? req.body.code : '';
  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
  if (!code || rawItems.length === 0) {
    res.status(400).json({ error: 'Promo code and cart items are required.' });
    return;
  }

  const db = readDb();
  const resolved: { product: Product; quantity: number; effectivePrice: number }[] = [];
  for (const raw of rawItems) {
    const prod = db.products.find((p) => p.id === raw.productId && p.isPublished);
    if (!prod) continue;
    const qty = Math.max(1, Math.floor(Number(raw.quantity || 1)));
    const variant = (prod.variants || []).find(
      (v) => v.size === raw.size && v.color === raw.color,
    );
    const effectivePrice =
      variant?.priceOverride != null ? variant.priceOverride : (prod.discountPrice ?? prod.price);
    resolved.push({ product: prod, quantity: qty, effectivePrice });
  }

  const evaluation = evaluateCouponForCart(db, code, resolved);
  if (!evaluation.valid) {
    res.status(400).json({ error: evaluation.error });
    return;
  }

  res.json({
    valid: true,
    code: evaluation.coupon.code,
    discountType: evaluation.coupon.discountType,
    discountValue: evaluation.coupon.discountValue,
    discountAmount: evaluation.discountAmount,
    description: evaluation.coupon.description,
  });
});

// ============================================================================
// CUSTOMER AUTHENTICATION & ACCOUNT APIS
// ============================================================================
app.post('/api/auth/register', authRateLimit, (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!name || !isValidEmail(email) || password.length < 6) {
    res.status(400).json({ error: 'Name, valid email, and password (min 6 characters) are required.' });
    return;
  }

  const db = readDb();
  if (db.users.some((u) => u.email === email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const user: StoredUser = {
    id: createId('usr'),
    name,
    email,
    phone,
    role: 'customer',
    isActive: true,
    customerStatus: 'Active',
    addresses: [],
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };

  db.users.push(user);
  pushNotification(db, {
    type: 'customer',
    title: 'New Customer Registered',
    message: `${name} (${email}) created a client account.`,
    linkTab: 'customers',
    recordId: user.id,
  });
  writeDb(db);

  const token = signToken({ sub: user.id, email: user.email, role: user.role });
  res.status(201).json({ token, user: sanitizeUser(user) });
});

app.post('/api/auth/login', authRateLimit, (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const db = readDb();
  const user = db.users.find((u) => u.email === email && u.role !== 'admin');
  if (!user || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (user.isActive === false || user.customerStatus === 'Suspended') {
    res.status(403).json({ error: 'This customer account is currently suspended.' });
    return;
  }

  user.lastLoginAt = new Date().toISOString();
  writeDb(db);

  const token = signToken({ sub: user.id, email: user.email, role: user.role });
  res.json({ token, user: sanitizeUser(user) });
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  const db = readDb();
  const user = db.users.find((u) => u.id === req.authUser?.sub);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const wishlistIds = db.wishlists[user.id] || [];
  const orders = db.orders
    .filter((o) => o.userId === user.id || (o.customerEmail && o.customerEmail.toLowerCase() === user.email))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const adminRoleName = user.role === 'admin' ? user.adminRole || 'Super Admin' : undefined;
  const adminPermissions =
    user.role === 'admin' ? resolveEffectivePermissions(adminRoleName, user.permissions) : undefined;

  res.json({
    user: sanitizeUser(user),
    adminRoleName,
    adminPermissions,
    wishlistIds,
    orders,
  });
});

app.put('/api/account/profile', requireAuth, (req: AuthRequest, res) => {
  const db = readDb();
  const idx = db.users.findIndex((u) => u.id === req.authUser?.sub);
  if (idx === -1) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }

  const current = db.users[idx];
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : current.name;
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : current.phone;
  const addresses = Array.isArray(req.body?.addresses) ? req.body.addresses : current.addresses;

  db.users[idx] = { ...current, name: name || current.name, phone, addresses };
  writeDb(db);
  res.json({ user: sanitizeUser(db.users[idx]) });
});

app.post('/api/account/wishlist/toggle', requireAuth, (req: AuthRequest, res) => {
  const productId = typeof req.body?.productId === 'string' ? req.body.productId : '';
  if (!productId) {
    res.status(400).json({ error: 'productId is required' });
    return;
  }
  const db = readDb();
  const uid = req.authUser!.sub;
  const current = db.wishlists[uid] || [];
  const exists = current.includes(productId);
  const next = exists ? current.filter((id) => id !== productId) : [...current, productId];
  db.wishlists[uid] = next;
  writeDb(db);
  res.json({ wishlistIds: next, added: !exists });
});

// ============================================================================
// CHECKOUT & ORDER PLACEMENT (GUEST + AUTHENTICATED)
// ============================================================================
app.post('/api/orders', publicPostLimit, optionalAuth, (req: AuthRequest, res) => {
  const customerName = typeof req.body?.customerName === 'string' ? req.body.customerName.trim() : '';
  const customerPhone = typeof req.body?.customerPhone === 'string' ? req.body.customerPhone.trim() : '';
  const customerEmail = typeof req.body?.customerEmail === 'string' ? req.body.customerEmail.trim().toLowerCase() : '';
  const city = typeof req.body?.city === 'string' ? req.body.city.trim() : '';
  const deliveryAddress = typeof req.body?.deliveryAddress === 'string' ? req.body.deliveryAddress.trim() : '';
  const paymentMethod = (req.body?.paymentMethod || 'COD') as PaymentMethod;
  const paymentNote = typeof req.body?.paymentNote === 'string' ? req.body.paymentNote.trim() : '';
  const orderNote = typeof req.body?.orderNote === 'string' ? req.body.orderNote.trim() : '';
  const couponCodeInput = typeof req.body?.couponCode === 'string' ? req.body.couponCode.trim() : '';
  const clientOrderKey =
    typeof req.body?.clientOrderKey === 'string' ? req.body.clientOrderKey.trim().slice(0, 80) : '';
  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

  if (!customerName || !customerPhone || !city || !deliveryAddress) {
    res.status(400).json({ error: 'Please complete your full name, phone number, city, and delivery address.' });
    return;
  }
  if (rawItems.length === 0) {
    res.status(400).json({ error: 'Your shopping bag is empty.' });
    return;
  }

  const db = readDb();

  // Duplicate submission idempotency & 20-second burst guard
  if (clientOrderKey) {
    const existingByKey = db.orders.find((o) => o.clientOrderKey === clientOrderKey);
    if (existingByKey) {
      res.status(200).json({ order: existingByKey, duplicatePrevented: true });
      return;
    }
  }
  const incomingSig = rawItems
    .map((r: { productId?: string; size?: string; color?: string; quantity?: number }) =>
      `${r.productId || ''}:${r.size || ''}:${r.color || ''}:${Math.max(1, Math.floor(Number(r.quantity || 1)))}`,
    )
    .sort()
    .join('|');
  const normIncomingPhone = normalizePhone(customerPhone);
  const recentDuplicate = db.orders.find((o) => {
    const ageMs = Date.now() - new Date(o.createdAt).getTime();
    if (ageMs < 0 || ageMs > 20_000) return false;
    if (normalizePhone(o.customerPhone) !== normIncomingPhone) return false;
    const ordSig = o.items
      .map((i) => `${i.productId}:${i.size}:${i.color}:${i.quantity}`)
      .sort()
      .join('|');
    return ordSig === incomingSig;
  });
  if (recentDuplicate) {
    res.status(409).json({
      error: `Order ${recentDuplicate.orderNumber} with identical items was already submitted moments ago.`,
    });
    return;
  }

  const resolvedItems: OrderItem[] = [];
  const couponCheckItems: { product: Product; quantity: number; effectivePrice: number }[] = [];
  let originalSubtotal = 0;
  let netSubtotal = 0;

  for (const raw of rawItems) {
    const prod = db.products.find(
      (p) => p.id === raw.productId && p.isPublished && p.status !== 'Draft' && p.status !== 'Archived',
    );
    const qty = Math.max(1, Math.floor(Number(raw.quantity || 0)));
    if (!prod) {
      res.status(400).json({ error: 'One or more selected products are no longer available.' });
      return;
    }

    const chosenSize = typeof raw.size === 'string' && raw.size ? raw.size : prod.sizes[0] || 'Standard';
    const chosenColor =
      typeof raw.color === 'string' && raw.color ? raw.color : prod.colors[0]?.name || 'Default';
    const matchedVariant = (prod.variants || []).find(
      (v) => v.size === chosenSize && v.color === chosenColor,
    );

    if (matchedVariant && matchedVariant.stockQuantity < qty) {
      res.status(409).json({
        error: `Insufficient stock for "${prod.name}" (${chosenSize} / ${chosenColor}). Only ${matchedVariant.stockQuantity} available.`,
      });
      return;
    }
    if (prod.stockQuantity < qty) {
      res.status(409).json({
        error: `Insufficient stock for "${prod.name}". Only ${prod.stockQuantity} available.`,
      });
      return;
    }

    const effectivePrice =
      matchedVariant?.priceOverride != null
        ? matchedVariant.priceOverride
        : (prod.discountPrice ?? prod.price);
    originalSubtotal += prod.price * qty;
    netSubtotal += effectivePrice * qty;

    resolvedItems.push({
      productId: prod.id,
      sku: matchedVariant?.sku || prod.sku,
      name: prod.name,
      image: prod.images[0] || '',
      size: chosenSize,
      color: chosenColor,
      price: effectivePrice,
      quantity: qty,
    });
    couponCheckItems.push({ product: prod, quantity: qty, effectivePrice });
  }

  let appliedCouponCode: string | undefined;
  let couponDiscount = 0;
  if (couponCodeInput) {
    const evalRes = evaluateCouponForCart(db, couponCodeInput, couponCheckItems);
    if (!evalRes.valid) {
      res.status(400).json({ error: evalRes.error });
      return;
    }
    appliedCouponCode = evalRes.coupon.code;
    couponDiscount = evalRes.discountAmount;
    const cIdx = db.coupons.findIndex((c) => c.id === evalRes.coupon.id);
    if (cIdx !== -1) {
      db.coupons[cIdx].usedCount += 1;
      db.coupons[cIdx].updatedAt = new Date().toISOString();
    }
  }

  const productSavings = Math.max(0, originalSubtotal - netSubtotal);
  const netAfterCoupon = Math.max(0, netSubtotal - couponDiscount);
  const discountTotal = productSavings + couponDiscount;
  const deliveryCharges =
    netAfterCoupon >= db.settings.freeDeliveryThreshold ? 0 : db.settings.deliveryCharges;
  const totalAmount = netAfterCoupon + deliveryCharges;

  const now = new Date().toISOString();
  db.orderSequence += 1;
  const orderNumber = `EC-2026-${db.orderSequence}`;

  for (const item of resolvedItems) {
    const pIdx = db.products.findIndex((p) => p.id === item.productId);
    if (pIdx !== -1) {
      const prod = db.products[pIdx];
      const prev = prod.stockQuantity;
      const next = Math.max(0, prev - item.quantity);
      prod.stockQuantity = next;
      if (prod.variants && prod.variants.length > 0) {
        const vIdx = prod.variants.findIndex(
          (v) => v.size === item.size && v.color === item.color,
        );
        if (vIdx !== -1) {
          prod.variants[vIdx].stockQuantity = Math.max(0, prod.variants[vIdx].stockQuantity - item.quantity);
        }
      }
      if (next <= 0) {
        prod.status = 'Out of Stock';
      }
      prod.updatedAt = now;

      db.inventoryLogs.unshift({
        id: createId('inv'),
        productId: item.productId,
        sku: item.sku,
        variantSku: item.sku !== prod.sku ? item.sku : undefined,
        productName: item.name,
        type: 'ORDER_DEDUCTION',
        quantityDelta: -item.quantity,
        previousStock: prev,
        newStock: next,
        note: `Order ${orderNumber} placed by ${customerName}`,
        actorEmail: customerEmail || customerPhone,
        createdAt: now,
      });

      getStockNotificationTriggers(db, prod, prev, next);
    }
  }

  const order: Order = {
    id: createId('ord'),
    orderNumber,
    userId: req.authUser?.sub || null,
    customerName,
    customerPhone,
    customerEmail,
    city,
    deliveryAddress,
    paymentMethod,
    paymentStatus: paymentMethod === 'COD' ? 'UNPAID' : 'PENDING_VERIFICATION',
    paymentNote,
    orderNote,
    trackingNumber: '',
    couponCode: appliedCouponCode,
    couponDiscount,
    items: resolvedItems,
    subtotal: originalSubtotal,
    discountTotal,
    deliveryCharges,
    totalAmount,
    status: 'PENDING',
    stockDeducted: true,
    internalNotes: [],
    statusHistory: [
      {
        id: createId('hist'),
        fromStatus: 'NEW',
        toStatus: 'PENDING',
        note: appliedCouponCode ? `Order placed with promo ${appliedCouponCode}` : 'Order placed',
        actorEmail: customerEmail || customerPhone,
        createdAt: now,
      },
    ],
    ...(clientOrderKey ? { clientOrderKey } : {}),
    createdAt: now,
    updatedAt: now,
  };

  db.orders.unshift(order);
  pushNotification(db, {
    type: 'order',
    title: `New Order ${orderNumber}`,
    message: `${customerName} (${city}) placed an order for PKR ${totalAmount.toLocaleString()}.`,
    linkTab: 'orders',
    recordId: order.id,
  });
  writeDb(db);

  res.status(201).json({ order });
});

app.post('/api/orders/track', (req, res) => {
  const orderNumber = typeof req.body?.orderNumber === 'string' ? req.body.orderNumber.trim().toUpperCase() : '';
  const contact = typeof req.body?.contact === 'string' ? req.body.contact.trim().toLowerCase() : '';

  if (!orderNumber || !contact) {
    res.status(400).json({ error: 'Please enter both your Order Number and Phone Number or Email.' });
    return;
  }

  const db = readDb();
  const normalizedContactDigits = contact.replace(/\D/g, '');
  const order = db.orders.find((o) => {
    if (o.orderNumber.toUpperCase() !== orderNumber) return false;
    const emailMatches = o.customerEmail && o.customerEmail.toLowerCase() === contact;
    const orderDigits = o.customerPhone.replace(/\D/g, '');
    const phoneMatches =
      normalizedContactDigits.length >= 6 &&
      orderDigits.endsWith(normalizedContactDigits.slice(-9));
    return Boolean(emailMatches || phoneMatches);
  });

  if (!order) {
    res.status(404).json({
      error: 'No matching order was found. Please check your Order Number and Phone or Email.',
    });
    return;
  }

  res.json({
    order: {
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      city: order.city,
      status: order.status,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus || 'UNPAID',
      trackingNumber: order.trackingNumber || '',
      orderNote: order.orderNote || '',
      items: order.items,
      subtotal: order.subtotal,
      discountTotal: order.discountTotal,
      deliveryCharges: order.deliveryCharges,
      totalAmount: order.totalAmount,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    },
  });
});

// ============================================================================
// PROTECTED SINGLE-OWNER ADMIN AUTH, SETUP, LOCKOUT & SECURITY
// ============================================================================
app.get('/api/admin/auth/status', (req, res) => {
  const db = readDb();
  const hasAdmin = db.users.some((u) => u.role === 'admin');
  const verified = verifyAdminRequest(req);
  res.json({
    needsInitialSetup: !hasAdmin,
    authenticated: verified.ok,
    mustChangeAccessCode: verified.ok ? Boolean(verified.adminUser.mustChangeAccessCode) : false,
  });
});

app.post('/api/admin/auth/setup', authRateLimit, (req, res) => {
  const db = readDb();
  const hasAdmin = db.users.some((u) => u.role === 'admin');
  if (hasAdmin) {
    res.status(403).json({ error: 'Single Store Owner account has already been configured.' });
    return;
  }

  const customAccessCode = sanitizeAccessCodeInput(req.body?.accessCode);
  const name =
    typeof req.body?.name === 'string' && req.body.name.trim()
      ? req.body.name.trim()
      : 'Store Owner';
  const email =
    typeof req.body?.email === 'string' && req.body.email.trim()
      ? req.body.email.trim().toLowerCase()
      : 'owner@ehsancollection.pk';
  const phone =
    typeof req.body?.phone === 'string' && req.body.phone.trim()
      ? req.body.phone.trim()
      : db.settings.contactPhone;

  if (customAccessCode) {
    if (customAccessCode.length < 4) {
      res.status(400).json({ error: 'Admin Panel Code must be at least 4 characters.' });
      return;
    }
  } else if (!req.body?.name?.trim() || !isValidEmail(email)) {
    res.status(400).json({ error: 'Admin Panel Code is required.' });
    return;
  }

  if (db.users.some((u) => u.email === email && u.role !== 'admin')) {
    res.status(409).json({
      error: 'This email is already registered as a customer account. Please use a dedicated owner email.',
    });
    return;
  }

  const initialAccessCode = customAccessCode || generateHighEntropyCode('EC', 3, 4);
  const recoveryKey = generateHighEntropyCode('ECRK', 3, 4);
  const now = new Date().toISOString();

  const adminUser: StoredUser = {
    id: createId('own'),
    name,
    email,
    phone,
    role: 'admin',
    adminRole: 'Super Admin',
    isActive: true,
    addresses: [],
    passwordHash: hashPassword(initialAccessCode),
    recoveryKeyHash: hashPassword(recoveryKey),
    tokenVersion: 1,
    mustChangeAccessCode: !customAccessCode,
    createdAt: now,
  };
  db.users.push(adminUser);

  const sec = db.settings.security || { sessionTtlHours: 168 };
  const ttlSeconds = Math.max(3600, (sec.sessionTtlHours || 168) * 3600);
  const jti = crypto.randomUUID();
  touchAdminSession(jti);
  const token = signToken(
    {
      sub: adminUser.id,
      email: adminUser.email,
      role: 'admin',
      adminRole: 'Super Admin',
      tv: 1,
      jti,
    },
    ttlSeconds,
  );

  recordActivity(db, {
    actorEmail: adminUser.email,
    actorRole: 'Super Admin',
    action: 'INITIAL_OWNER_SETUP',
    module: 'security',
    recordId: adminUser.id,
    summary: `Initialized Single Store Owner vault for ${adminUser.name} (${adminUser.email})`,
    result: 'SUCCESS',
  });
  pushNotification(db, {
    type: 'security',
    title: 'Owner Vault Initialized',
    message: `Store Owner security profile initialized for ${adminUser.email}.`,
    linkTab: 'security',
  });
  writeDb(db);

  if (customAccessCode) {
    emitAdminSessionCookie(res, token, ttlSeconds);
  }

  res.status(201).json({
    setupComplete: true,
    initialAccessCode,
    recoveryKey,
    token: customAccessCode ? token : undefined,
    owner: sanitizeUser(adminUser),
  });
});

app.post('/api/admin/auth/login', authRateLimit, (req, res) => {
  const accessCode = sanitizeAccessCodeInput(req.body?.accessCode);
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const ua = String(req.headers['user-agent'] || 'Unknown').slice(0, 140);

  const db = readDb();
  const owner = db.users.find((u) => u.role === 'admin');
  if (!owner) {
    res.status(400).json({ error: 'Store Owner setup has not been completed yet.' });
    return;
  }

  const sec = db.settings.security || {
    sessionTtlHours: 168,
    maxFailedLogins: 5,
    lockoutMinutes: 15,
    requireStrongPasswords: true,
  };

  const maxFailed = Math.max(3, sec.maxFailedLogins || 5);
  const lockoutMinutes = Math.max(1, sec.lockoutMinutes || 15);
  const lockoutWindowMs = lockoutMinutes * 60 * 1000;

  const recentFailures = db.loginHistory.filter(
    (h) =>
      h.email === owner.email &&
      h.status !== 'SUCCESS' &&
      Date.now() - new Date(h.createdAt).getTime() < lockoutWindowMs,
  );
  const lastSuccess = db.loginHistory.find((h) => h.email === owner.email && h.status === 'SUCCESS');
  const activeFailures = lastSuccess
    ? recentFailures.filter((h) => h.createdAt > lastSuccess.createdAt)
    : recentFailures;

  if (activeFailures.length >= maxFailed) {
    db.loginHistory.unshift({
      id: createId('lgn'),
      email: owner.email,
      role: 'Super Admin',
      status: 'LOCKED',
      ip,
      userAgent: ua,
      reason: `Exceeded ${maxFailed} failed Access Code attempts`,
      createdAt: new Date().toISOString(),
    });
    db.loginHistory = db.loginHistory.slice(0, 300);
    pushNotification(db, {
      type: 'security',
      title: 'Owner Login Temporarily Locked',
      message: `Access Code entry locked for ${lockoutMinutes} minutes after ${maxFailed} consecutive failed attempts.`,
      linkTab: 'security',
    });
    writeDb(db);
    res.status(429).json({
      error: `Too many incorrect Access Code attempts. Login is temporarily locked for ${lockoutMinutes} minutes.`,
    });
    return;
  }

  if (!accessCode || !verifyPassword(accessCode, owner.passwordHash)) {
    db.loginHistory.unshift({
      id: createId('lgn'),
      email: owner.email,
      role: 'Super Admin',
      status: 'FAILED',
      ip,
      userAgent: ua,
      reason: 'Invalid Owner Access Code',
      createdAt: new Date().toISOString(),
    });
    db.loginHistory = db.loginHistory.slice(0, 300);
    writeDb(db);
    const remaining = Math.max(0, maxFailed - (activeFailures.length + 1));
    res.status(401).json({
      error:
        remaining > 0
          ? `Invalid Owner Access Code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining before temporary lockout.`
          : `Invalid Owner Access Code. Next failed attempt will lock login for ${lockoutMinutes} minutes.`,
    });
    return;
  }

  if (owner.isActive === false) {
    res.status(403).json({ error: 'This Store Owner account is currently deactivated.' });
    return;
  }

  const now = new Date().toISOString();
  owner.lastLoginAt = now;
  const adminRoleName: AdminRoleName = owner.adminRole || 'Super Admin';
  const jti = crypto.randomUUID();
  touchAdminSession(jti);

  db.loginHistory.unshift({
    id: createId('lgn'),
    email: owner.email,
    role: adminRoleName,
    status: 'SUCCESS',
    ip,
    userAgent: ua,
    createdAt: now,
  });
  db.loginHistory = db.loginHistory.slice(0, 300);
  recordActivity(db, {
    actorEmail: owner.email,
    actorRole: adminRoleName,
    action: 'OWNER_LOGIN',
    module: 'security',
    recordId: owner.id,
    summary: 'Store Owner authenticated via Access Code',
    result: 'SUCCESS',
  });
  writeDb(db);

  const ttlSeconds = Math.max(3600, (sec.sessionTtlHours || 24) * 3600);
  const token = signToken(
    {
      sub: owner.id,
      email: owner.email,
      role: 'admin',
      adminRole: adminRoleName,
      tv: owner.tokenVersion ?? 1,
      jti,
    },
    ttlSeconds,
  );

  emitAdminSessionCookie(res, token, ttlSeconds);
  res.json({
    token,
    user: sanitizeUser(owner),
    adminRoleName,
    adminPermissions: resolveEffectivePermissions(adminRoleName, owner.permissions),
    mustChangeAccessCode: Boolean(owner.mustChangeAccessCode),
  });
});

app.post('/api/admin/auth/logout', requireAdmin, (req: AuthRequest, res) => {
  revokeAdminSession(req.authUser?.jti);
  clearAdminSessionCookie(res);
  const db = readDb();
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Super Admin',
    action: 'OWNER_LOGOUT',
    module: 'security',
    recordId: req.authUser!.sub,
    summary: 'Store Owner signed out and ended active session',
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ loggedOut: true });
});

app.post('/api/admin/auth/recover', authRateLimit, (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
  const recoveryKey = typeof req.body?.recoveryKey === 'string' ? req.body.recoveryKey.trim() : '';
  const newAccessCode = typeof req.body?.newAccessCode === 'string' ? req.body.newAccessCode.trim() : '';
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const ua = String(req.headers['user-agent'] || 'Unknown').slice(0, 140);

  const db = readDb();
  const owner = db.users.find((u) => u.role === 'admin');
  if (!owner) {
    res.status(400).json({ error: 'No Store Owner account is initialized.' });
    return;
  }

  const sec = db.settings.security || {
    sessionTtlHours: 168,
    maxFailedLogins: 5,
    lockoutMinutes: 15,
    requireStrongPasswords: true,
  };
  const maxFailed = Math.max(3, sec.maxFailedLogins || 5);
  const lockoutMinutes = Math.max(1, sec.lockoutMinutes || 15);
  const lockoutWindowMs = lockoutMinutes * 60 * 1000;
  const recentRecoveryFails = db.loginHistory.filter(
    (h) =>
      h.email === owner.email &&
      h.status !== 'SUCCESS' &&
      Date.now() - new Date(h.createdAt).getTime() < lockoutWindowMs,
  );
  if (recentRecoveryFails.length >= maxFailed) {
    res.status(429).json({
      error: `Recovery temporarily locked due to repeated failed attempts. Try again after ${lockoutMinutes} minutes.`,
    });
    return;
  }

  const emailMatches = email && email === owner.email.toLowerCase();
  const phoneMatches =
    !owner.phone || (normalizePhone(phone) !== '' && normalizePhone(phone) === normalizePhone(owner.phone));
  const keyMatches = Boolean(owner.recoveryKeyHash && recoveryKey && verifyPassword(recoveryKey, owner.recoveryKeyHash));

  if (!emailMatches || !phoneMatches || !keyMatches) {
    db.loginHistory.unshift({
      id: createId('lgn'),
      email: owner.email,
      role: 'Super Admin',
      status: 'FAILED',
      ip,
      userAgent: ua,
      reason: 'Failed ownership recovery verification',
      createdAt: new Date().toISOString(),
    });
    db.loginHistory = db.loginHistory.slice(0, 300);
    writeDb(db);
    res.status(401).json({
      error: 'Ownership verification failed. Check your registered owner email, phone number, and Recovery Key.',
    });
    return;
  }

  if (!isStrongAccessCode(newAccessCode)) {
    res.status(400).json({
      error: 'New Access Code must be at least 10 characters and include both letters and numbers.',
    });
    return;
  }

  const nextRecoveryKey = generateHighEntropyCode('ECRK', 3, 4);
  const idx = db.users.findIndex((u) => u.id === owner.id);
  db.users[idx] = {
    ...owner,
    passwordHash: hashPassword(newAccessCode),
    recoveryKeyHash: hashPassword(nextRecoveryKey),
    tokenVersion: (owner.tokenVersion ?? 1) + 1,
    mustChangeAccessCode: false,
  };

  recordActivity(db, {
    actorEmail: owner.email,
    actorRole: 'Super Admin',
    action: 'OWNER_ACCESS_CODE_RECOVERED',
    module: 'security',
    recordId: owner.id,
    summary: 'Recovered Store Owner Access Code via verified ownership credentials and rotated Recovery Key',
    result: 'SUCCESS',
  });
  pushNotification(db, {
    type: 'security',
    title: 'Access Code Recovered',
    message: `Owner Access Code was reset via verified recovery for ${owner.email}. All previous sessions invalidated.`,
    linkTab: 'security',
  });
  writeDb(db);

  clearAdminSessionCookie(res);
  res.json({
    recovered: true,
    newRecoveryKey: nextRecoveryKey,
    message: 'Access Code reset cleanly and previous sessions invalidated. Save your new Recovery Key before signing in.',
  });
});

app.get('/api/admin/auth/me', requireAdmin, (req: AuthRequest, res) => {
  const db = readDb();
  const admin = db.users.find((u) => u.id === req.authUser?.sub && u.role === 'admin');
  if (!admin) {
    res.status(404).json({ error: 'Store Owner not found' });
    return;
  }
  res.json({
    user: sanitizeUser(admin),
    adminRoleName: req.adminRoleName,
    adminPermissions: req.adminPermissions,
    mustChangeAccessCode: Boolean(admin.mustChangeAccessCode),
  });
});

function handleUpdateOwnerAccessCode(req: AuthRequest, res: Response): void {
  const currentCode =
    sanitizeAccessCodeInput(req.body?.currentAccessCode) ||
    sanitizeAccessCodeInput(req.body?.currentPassword);
  const newCode =
    sanitizeAccessCodeInput(req.body?.newAccessCode) ||
    sanitizeAccessCodeInput(req.body?.newPassword);

  if (!currentCode || !isStrongAccessCode(newCode)) {
    res.status(400).json({
      error: 'Current Access Code and a strong New Access Code (min 10 chars with letters & numbers) are required.',
    });
    return;
  }
  if (currentCode === newCode) {
    res.status(400).json({ error: 'New Access Code must be different from your current Access Code.' });
    return;
  }

  const db = readDb();
  const idx = db.users.findIndex((u) => u.id === req.authUser?.sub && u.role === 'admin');
  if (idx === -1 || !verifyPassword(currentCode, db.users[idx].passwordHash)) {
    res.status(401).json({ error: 'Current Owner Access Code is incorrect.' });
    return;
  }

  db.users[idx] = {
    ...db.users[idx],
    passwordHash: hashPassword(newCode),
    tokenVersion: (db.users[idx].tokenVersion ?? 1) + 1,
    mustChangeAccessCode: false,
  };

  revokeAdminSession(req.authUser?.jti);
  clearAdminSessionCookie(res);

  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Super Admin',
    action: 'UPDATE_ACCESS_CODE',
    module: 'security',
    recordId: db.users[idx].id,
    summary: 'Updated Owner Access Code and invalidated all existing sessions',
    result: 'SUCCESS',
  });
  pushNotification(db, {
    type: 'security',
    title: 'Owner Access Code Changed',
    message: `Owner Access Code was updated for ${req.authUser!.email}. All prior sessions have been signed out.`,
    linkTab: 'security',
  });
  writeDb(db);

  res.json({
    requiresReauth: true,
    message: 'Owner Access Code updated. All prior sessions have been invalidated — please sign in with your new Access Code.',
  });
}

app.put('/api/admin/auth/password', requireAdmin, handleUpdateOwnerAccessCode);
app.put('/api/admin/auth/access-code', requireAdmin, handleUpdateOwnerAccessCode);

app.put('/api/admin/settings/admin-code', requireAdmin, requireSuperAdmin, (req: AuthRequest, res) => {
  const newCode = sanitizeAccessCodeInput(req.body?.newAccessCode);
  if (newCode.length < 4) {
    res.status(400).json({ error: 'Admin Panel Code must be at least 4 characters long.' });
    return;
  }

  const db = readDb();
  const idx = db.users.findIndex((u) => u.id === req.authUser?.sub && u.role === 'admin');
  if (idx === -1) {
    res.status(404).json({ error: 'Store Owner account not found.' });
    return;
  }

  const nextVersion = (db.users[idx].tokenVersion ?? 1) + 1;
  db.users[idx] = {
    ...db.users[idx],
    passwordHash: hashPassword(newCode),
    tokenVersion: nextVersion,
    mustChangeAccessCode: false,
  };

  revokeAdminSession(req.authUser?.jti);
  const sec = db.settings.security || { sessionTtlHours: 168 };
  const ttlSeconds = Math.max(3600, (sec.sessionTtlHours || 168) * 3600);
  const jti = crypto.randomUUID();
  touchAdminSession(jti);

  const token = signToken(
    {
      sub: db.users[idx].id,
      email: db.users[idx].email,
      role: 'admin',
      adminRole: db.users[idx].adminRole || 'Super Admin',
      tv: nextVersion,
      jti,
    },
    ttlSeconds,
  );

  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Super Admin',
    action: 'UPDATE_ADMIN_PANEL_CODE',
    module: 'settings',
    recordId: db.users[idx].id,
    summary: 'Updated Admin Panel Code from Store Settings',
    result: 'SUCCESS',
  });
  pushNotification(db, {
    type: 'security',
    title: 'Admin Panel Code Updated',
    message: 'Your Admin Panel Code was updated in Store Settings. Prior sessions have been invalidated.',
    linkTab: 'settings',
  });
  writeDb(db);

  emitAdminSessionCookie(res, token, ttlSeconds);
  res.json({
    updated: true,
    token,
    message: 'Admin Panel Code updated successfully.',
  });
});

app.post('/api/admin/auth/recovery-key/rotate', requireAdmin, (req: AuthRequest, res) => {
  const currentCode = typeof req.body?.currentAccessCode === 'string' ? req.body.currentAccessCode.trim() : '';
  const db = readDb();
  const idx = db.users.findIndex((u) => u.id === req.authUser?.sub && u.role === 'admin');
  if (idx === -1 || !currentCode || !verifyPassword(currentCode, db.users[idx].passwordHash)) {
    res.status(401).json({ error: 'Verify your current Owner Access Code to generate a new Recovery Key.' });
    return;
  }

  const nextRecoveryKey = generateHighEntropyCode('ECRK', 3, 4);
  db.users[idx] = {
    ...db.users[idx],
    recoveryKeyHash: hashPassword(nextRecoveryKey),
  };

  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Super Admin',
    action: 'ROTATE_RECOVERY_KEY',
    module: 'security',
    recordId: db.users[idx].id,
    summary: 'Generated a new Owner Recovery Key (previous key invalidated)',
    result: 'SUCCESS',
  });
  pushNotification(db, {
    type: 'security',
    title: 'Recovery Key Rotated',
    message: `A new Owner Recovery Key was generated for ${req.authUser!.email}.`,
    linkTab: 'security',
  });
  writeDb(db);
  res.json({ recoveryKey: nextRecoveryKey });
});

// ============================================================================
// ADMIN DASHBOARD & ANALYTICS
// ============================================================================
app.get('/api/admin/dashboard', requireAdmin, requirePermission('dashboard', 'view'), (req, res) => {
  const db = readDb();
  const period = typeof req.query.period === 'string' ? req.query.period : 'monthly';
  const preset = typeof req.query.preset === 'string' ? req.query.preset : 'all';
  let startDate = typeof req.query.startDate === 'string' ? req.query.startDate : '';
  let endDate = typeof req.query.endDate === 'string' ? req.query.endDate : '';

  const nowDate = new Date();
  const todayStr = nowDate.toISOString().slice(0, 10);
  const monthPrefix = todayStr.slice(0, 7);

  if (!startDate && !endDate && preset && preset !== 'all' && preset !== 'custom') {
    const startObj = new Date(Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate()));
    if (preset === 'today') {
      startDate = todayStr;
      endDate = todayStr;
    } else if (preset === 'yesterday') {
      startObj.setUTCDate(startObj.getUTCDate() - 1);
      const yStr = startObj.toISOString().slice(0, 10);
      startDate = yStr;
      endDate = yStr;
    } else if (preset === '7d') {
      startObj.setUTCDate(startObj.getUTCDate() - 6);
      startDate = startObj.toISOString().slice(0, 10);
      endDate = todayStr;
    } else if (preset === '30d') {
      startObj.setUTCDate(startObj.getUTCDate() - 29);
      startDate = startObj.toISOString().slice(0, 10);
      endDate = todayStr;
    } else if (preset === 'this_month') {
      startDate = `${monthPrefix}-01`;
      endDate = todayStr;
    } else if (preset === 'last_month') {
      const firstThisMonth = new Date(Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), 1));
      const lastPrevMonth = new Date(firstThisMonth.getTime() - 86400000);
      const firstPrevMonth = new Date(Date.UTC(lastPrevMonth.getUTCFullYear(), lastPrevMonth.getUTCMonth(), 1));
      startDate = firstPrevMonth.toISOString().slice(0, 10);
      endDate = lastPrevMonth.toISOString().slice(0, 10);
    }
  }

  let dateOrders = [...db.orders];
  if (startDate) {
    dateOrders = dateOrders.filter((o) => o.createdAt >= startDate);
  }
  if (endDate) {
    const endInclusive = `${endDate}T23:59:59.999Z`;
    dateOrders = dateOrders.filter((o) => o.createdAt <= endInclusive);
  }

  const revenueOrders = dateOrders.filter(
    (o) => !['CANCELLED', 'RETURNED', 'REFUNDED'].includes(o.status),
  );
  const allNonCancelled = db.orders.filter(
    (o) => !['CANCELLED', 'RETURNED', 'REFUNDED'].includes(o.status),
  );

  // Real equal-window previous-period comparison (null when All-Time or no prior baseline)
  let ordersDeltaPct: number | null = null;
  let revenueDeltaPct: number | null = null;
  if (startDate && endDate) {
    const startMs = new Date(`${startDate}T00:00:00.000Z`).getTime();
    const endMs = new Date(`${endDate}T23:59:59.999Z`).getTime();
    const spanMs = Math.max(86400000, endMs - startMs + 1);
    const prevStartIso = new Date(startMs - spanMs).toISOString();
    const prevEndIso = new Date(startMs - 1).toISOString();
    const prevOrders = db.orders.filter(
      (o) => o.createdAt >= prevStartIso && o.createdAt <= prevEndIso,
    );
    const prevRevOrders = prevOrders.filter(
      (o) => !['CANCELLED', 'RETURNED', 'REFUNDED'].includes(o.status),
    );
    const prevRevSum = prevRevOrders.reduce((s, o) => s + o.totalAmount, 0);
    if (prevOrders.length > 0) {
      ordersDeltaPct = Math.round(((dateOrders.length - prevOrders.length) / prevOrders.length) * 1000) / 10;
    }
    if (prevRevSum > 0) {
      const curRevSum = revenueOrders.reduce((s, o) => s + o.totalAmount, 0);
      revenueDeltaPct = Math.round(((curRevSum - prevRevSum) / prevRevSum) * 1000) / 10;
    }
  }

  const todayRevenue = allNonCancelled
    .filter((o) => o.createdAt.slice(0, 10) === todayStr)
    .reduce((acc, o) => acc + o.totalAmount, 0);
  const monthlyRevenue = allNonCancelled
    .filter((o) => o.createdAt.slice(0, 7) === monthPrefix)
    .reduce((acc, o) => acc + o.totalAmount, 0);

  const totalProducts = db.products.length;
  const activeProducts = db.products.filter((p) => p.isPublished && p.status !== 'Draft' && p.status !== 'Archived').length;
  const draftProducts = db.products.filter((p) => !p.isPublished || p.status === 'Draft').length;
  const bestSellersCount = db.products.filter((p) => p.isBestSeller && p.isPublished).length;
  const lowStockProducts = db.products.filter((p) => p.stockQuantity > 0 && p.stockQuantity <= p.lowStockThreshold);
  const outOfStockProducts = db.products.filter((p) => p.stockQuantity <= 0);

  const totalOrders = dateOrders.length;
  const newOrders = dateOrders.filter((o) => o.status === 'NEW').length;
  const pendingOrders = dateOrders.filter((o) => o.status === 'PENDING' || o.status === 'NEW').length;
  const processingOrders = dateOrders.filter((o) =>
    ['CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY'].includes(o.status),
  ).length;
  const confirmedOrders = processingOrders;
  const deliveredOrders = dateOrders.filter((o) => o.status === 'DELIVERED').length;
  const refundedOrders = dateOrders.filter((o) => o.status === 'REFUNDED').length;
  const cancelledOrders = dateOrders.filter((o) =>
    ['CANCELLED', 'RETURNED', 'REFUNDED'].includes(o.status),
  ).length;

  const totalRevenue = revenueOrders.reduce((acc, o) => acc + o.totalAmount, 0);
  const totalSalesUnits = revenueOrders.reduce(
    (acc, o) => acc + o.items.reduce((sum, item) => sum + item.quantity, 0),
    0,
  );

  // Unique customers
  const customerKeys = new Set<string>();
  db.users.filter((u) => u.role === 'customer').forEach((u) => customerKeys.add(u.email));
  db.orders.forEach((o) => customerKeys.add(o.customerEmail || o.customerPhone));

  const newCustomers = db.users.filter(
    (u) => u.role === 'customer' && u.createdAt.slice(0, 7) === monthPrefix,
  ).length;

  // Best selling products & top categories
  const productLookup = new Map(db.products.map((p) => [p.id, p]));
  const salesMap = new Map<
    string,
    {
      productId: string;
      name: string;
      sku: string;
      image: string;
      unitPrice: number;
      unitsSold: number;
      revenue: number;
    }
  >();
  const catMap = new Map<string, { category: string; unitsSold: number; revenue: number }>();

  for (const ord of revenueOrders) {
    for (const item of ord.items) {
      const prod = productLookup.get(item.productId);
      const existing = salesMap.get(item.productId) || {
        productId: item.productId,
        name: item.name,
        sku: item.sku,
        image: prod?.images?.[0] || item.image || '',
        unitPrice: prod ? (prod.discountPrice ?? prod.price) : item.price,
        unitsSold: 0,
        revenue: 0,
      };
      existing.unitsSold += item.quantity;
      existing.revenue += item.price * item.quantity;
      salesMap.set(item.productId, existing);

      const catName = prod?.category || 'General';
      const catEntry = catMap.get(catName) || { category: catName, unitsSold: 0, revenue: 0 };
      catEntry.unitsSold += item.quantity;
      catEntry.revenue += item.price * item.quantity;
      catMap.set(catName, catEntry);
    }
  }
  const bestSelling = Array.from(salesMap.values())
    .sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue)
    .slice(0, 6);
  const rawCats = Array.from(catMap.values()).sort((a, b) => b.revenue - a.revenue);
  const totalCatRev = rawCats.reduce((s, c) => s + c.revenue, 0);
  const topCategories = rawCats.slice(0, 6).map((c) => ({
    ...c,
    percentage: totalCatRev > 0 ? Math.round((c.revenue / totalCatRev) * 1000) / 10 : 0,
  }));

  // Sales chart series grouped by period
  const buckets = new Map<string, { label: string; revenue: number; orders: number }>();
  for (const ord of revenueOrders) {
    const d = new Date(ord.createdAt);
    let key = '';
    if (period === 'daily') {
      key = ord.createdAt.slice(0, 10);
    } else if (period === 'weekly') {
      const weekStart = new Date(d);
      weekStart.setDate(d.getDate() - d.getDay());
      key = `Wk ${weekStart.toISOString().slice(5, 10)}`;
    } else if (period === 'yearly') {
      key = `${d.getUTCFullYear()}`;
    } else {
      key = ord.createdAt.slice(0, 7);
    }
    const cur = buckets.get(key) || { label: key, revenue: 0, orders: 0 };
    cur.revenue += ord.totalAmount;
    cur.orders += 1;
    buckets.set(key, cur);
  }
  const salesSeries = Array.from(buckets.values()).sort((a, b) => a.label.localeCompare(b.label));

  const statusBreakdown = (
    [
      'NEW',
      'PENDING',
      'CONFIRMED',
      'PROCESSING',
      'PACKED',
      'SHIPPED',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
      'CANCELLED',
      'RETURNED',
      'REFUNDED',
    ] as OrderStatus[]
  ).map((status) => ({
    status,
    count: dateOrders.filter((o) => o.status === status).length,
  }));

  const recentCustomers = db.users
    .filter((u) => u.role === 'customer')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5)
    .map(sanitizeUser);

  res.json({
    metrics: {
      totalProducts,
      activeProducts,
      draftProducts,
      bestSellersCount,
      totalCategories: db.categories.length,
      totalOrders,
      totalCustomers: customerKeys.size,
      newCustomers,
      totalSalesUnits,
      totalRevenue,
      todayRevenue,
      monthlyRevenue,
      newOrders,
      pendingOrders,
      processingOrders,
      confirmedOrders,
      completedOrders: deliveredOrders,
      deliveredOrders,
      refundedOrders,
      cancelledOrders,
      lowStockCount: lowStockProducts.length + outOfStockProducts.length,
      outOfStockCount: outOfStockProducts.length,
      ordersDeltaPct,
      revenueDeltaPct,
    },
    lowStockProducts: [...outOfStockProducts, ...lowStockProducts],
    bestSelling,
    topCategories,
    salesSeries,
    statusBreakdown,
    recentOrders: dateOrders.slice(0, 8),
    recentCustomers,
    recentActivities: db.activityLogs.slice(0, 12),
  });
});

app.get('/api/admin/reports', requireAdmin, requirePermission('dashboard', 'view'), (req, res) => {
  const db = readDb();
  const period = typeof req.query.period === 'string' ? req.query.period : 'monthly';
  const preset = typeof req.query.preset === 'string' ? req.query.preset : 'all';
  let startDate = typeof req.query.startDate === 'string' ? req.query.startDate : '';
  let endDate = typeof req.query.endDate === 'string' ? req.query.endDate : '';

  const nowDate = new Date();
  const todayStr = nowDate.toISOString().slice(0, 10);
  const monthPrefix = todayStr.slice(0, 7);

  if (!startDate && !endDate && preset && preset !== 'all' && preset !== 'custom') {
    const startObj = new Date(Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate()));
    if (preset === 'today') {
      startDate = todayStr;
      endDate = todayStr;
    } else if (preset === 'yesterday') {
      startObj.setUTCDate(startObj.getUTCDate() - 1);
      const yStr = startObj.toISOString().slice(0, 10);
      startDate = yStr;
      endDate = yStr;
    } else if (preset === '7d') {
      startObj.setUTCDate(startObj.getUTCDate() - 6);
      startDate = startObj.toISOString().slice(0, 10);
      endDate = todayStr;
    } else if (preset === '30d') {
      startObj.setUTCDate(startObj.getUTCDate() - 29);
      startDate = startObj.toISOString().slice(0, 10);
      endDate = todayStr;
    } else if (preset === 'this_month') {
      startDate = `${monthPrefix}-01`;
      endDate = todayStr;
    } else if (preset === 'last_month') {
      const firstThisMonth = new Date(Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), 1));
      const lastPrevMonth = new Date(firstThisMonth.getTime() - 86400000);
      const firstPrevMonth = new Date(Date.UTC(lastPrevMonth.getUTCFullYear(), lastPrevMonth.getUTCMonth(), 1));
      startDate = firstPrevMonth.toISOString().slice(0, 10);
      endDate = lastPrevMonth.toISOString().slice(0, 10);
    }
  }

  let scopedOrders = [...db.orders];
  if (startDate) scopedOrders = scopedOrders.filter((o) => o.createdAt >= startDate);
  if (endDate) scopedOrders = scopedOrders.filter((o) => o.createdAt <= `${endDate}T23:59:59.999Z`);

  const validOrders = scopedOrders.filter(
    (o) => !['CANCELLED', 'RETURNED', 'REFUNDED'].includes(o.status),
  );
  const refundedOrders = scopedOrders.filter(
    (o) => o.status === 'REFUNDED' || o.paymentStatus === 'REFUNDED',
  );
  const cancelledOrders = scopedOrders.filter(
    (o) => o.status === 'CANCELLED' || o.status === 'RETURNED',
  );

  const grossSales = validOrders.reduce((s, o) => s + (o.subtotal || o.totalAmount), 0);
  const totalDiscounts = validOrders.reduce((s, o) => s + (o.discountTotal || 0), 0);
  const couponDiscounts = validOrders.reduce((s, o) => s + (o.couponDiscount || 0), 0);
  const productSavings = Math.max(0, totalDiscounts - couponDiscounts);
  const shippingCollected = validOrders.reduce((s, o) => s + (o.deliveryCharges || 0), 0);
  const netSales = validOrders.reduce((s, o) => s + o.totalAmount, 0);
  const refundedAmount = refundedOrders.reduce((s, o) => s + o.totalAmount, 0);
  const cancelledAmount = cancelledOrders.reduce((s, o) => s + o.totalAmount, 0);
  const averageOrderValue = validOrders.length > 0 ? Math.round(netSales / validOrders.length) : 0;

  const productLookup = new Map(db.products.map((p) => [p.id, p]));
  const buckets = new Map<
    string,
    { label: string; orders: number; units: number; revenue: number; discounts: number; shipping: number }
  >();
  const prodStats = new Map<
    string,
    {
      productId: string;
      name: string;
      sku: string;
      category: string;
      unitsSold: number;
      revenue: number;
      costTotal: number;
      hasCost: boolean;
      profit: number | null;
    }
  >();
  const catStats = new Map<string, { category: string; orderIds: Set<string>; unitsSold: number; revenue: number }>();
  const custStats = new Map<
    string,
    { key: string; name: string; phone: string; email: string; city: string; ordersCount: number; totalSpent: number }
  >();
  const couponUsage = new Map<string, { used: number; discountGiven: number; attributedRevenue: number }>();

  let totalUnits = 0;
  let costTrackedUnits = 0;
  let costTotal = 0;
  let costTrackedRevenue = 0;

  for (const ord of validOrders) {
    const d = new Date(ord.createdAt);
    let key = '';
    if (period === 'daily') key = ord.createdAt.slice(0, 10);
    else if (period === 'weekly') {
      const ws = new Date(d);
      ws.setDate(d.getDate() - d.getDay());
      key = `Wk ${ws.toISOString().slice(5, 10)}`;
    } else if (period === 'yearly') key = `${d.getUTCFullYear()}`;
    else key = ord.createdAt.slice(0, 7);

    const bucket = buckets.get(key) || { label: key, orders: 0, units: 0, revenue: 0, discounts: 0, shipping: 0 };
    bucket.orders += 1;
    bucket.revenue += ord.totalAmount;
    bucket.discounts += ord.discountTotal || 0;
    bucket.shipping += ord.deliveryCharges || 0;

    if (ord.couponCode) {
      const cu = couponUsage.get(ord.couponCode.toUpperCase()) || {
        used: 0,
        discountGiven: 0,
        attributedRevenue: 0,
      };
      cu.used += 1;
      cu.discountGiven += ord.couponDiscount || 0;
      cu.attributedRevenue += ord.totalAmount;
      couponUsage.set(ord.couponCode.toUpperCase(), cu);
    }

    const cKey = ord.customerEmail || ord.customerPhone;
    const ce = custStats.get(cKey) || {
      key: cKey,
      name: ord.customerName,
      phone: ord.customerPhone,
      email: ord.customerEmail || 'Guest Checkout',
      city: ord.city,
      ordersCount: 0,
      totalSpent: 0,
    };
    ce.ordersCount += 1;
    ce.totalSpent += ord.totalAmount;
    custStats.set(cKey, ce);

    for (const item of ord.items) {
      const prod = productLookup.get(item.productId);
      const lineRev = item.price * item.quantity;
      const unitCost = prod?.costPrice != null && prod.costPrice > 0 ? prod.costPrice : null;
      const lineCost = unitCost != null ? unitCost * item.quantity : 0;

      bucket.units += item.quantity;
      totalUnits += item.quantity;
      if (unitCost != null) {
        costTrackedUnits += item.quantity;
        costTotal += lineCost;
        costTrackedRevenue += lineRev;
      }

      const pe = prodStats.get(item.productId) || {
        productId: item.productId,
        name: item.name,
        sku: item.sku,
        category: prod?.category || 'General',
        unitsSold: 0,
        revenue: 0,
        costTotal: 0,
        hasCost: unitCost != null,
        profit: null,
      };
      pe.unitsSold += item.quantity;
      pe.revenue += lineRev;
      if (unitCost != null) {
        pe.hasCost = true;
        pe.costTotal += lineCost;
        pe.profit = pe.revenue - pe.costTotal;
      }
      prodStats.set(item.productId, pe);

      const catName = prod?.category || 'General';
      const catE = catStats.get(catName) || {
        category: catName,
        orderIds: new Set<string>(),
        unitsSold: 0,
        revenue: 0,
      };
      catE.orderIds.add(ord.id);
      catE.unitsSold += item.quantity;
      catE.revenue += lineRev;
      catStats.set(catName, catE);
    }

    buckets.set(key, bucket);
  }

  const byProduct = Array.from(prodStats.values()).sort((a, b) => b.revenue - a.revenue);
  const rawCats = Array.from(catStats.values()).sort((a, b) => b.revenue - a.revenue);
  const totalCatRev = rawCats.reduce((s, c) => s + c.revenue, 0);
  const byCategory = rawCats.map((c) => ({
    category: c.category,
    ordersCount: c.orderIds.size,
    unitsSold: c.unitsSold,
    revenue: c.revenue,
    percentage: totalCatRev > 0 ? Math.round((c.revenue / totalCatRev) * 1000) / 10 : 0,
  }));
  const byCustomer = Array.from(custStats.values())
    .sort((a, b) => b.totalSpent - a.totalSpent)
    .map((c) => ({
      ...c,
      averageOrder: c.ordersCount > 0 ? Math.round(c.totalSpent / c.ordersCount) : 0,
    }));

  const retailValuation = db.products.reduce(
    (s, p) => s + Math.max(0, p.stockQuantity) * (p.discountPrice ?? p.price),
    0,
  );
  const costTrackedProducts = db.products.filter((p) => p.costPrice != null && p.costPrice > 0);
  const costValuation = costTrackedProducts.reduce(
    (s, p) => s + Math.max(0, p.stockQuantity) * (p.costPrice || 0),
    0,
  );

  const inventoryReport = {
    totalSkus: db.products.length,
    totalUnits: db.products.reduce((s, p) => s + Math.max(0, p.stockQuantity), 0),
    retailValuation,
    costValuation: costTrackedProducts.length > 0 ? costValuation : null,
    costTrackedSkus: costTrackedProducts.length,
    lowStock: db.products
      .filter((p) => p.stockQuantity > 0 && p.stockQuantity <= p.lowStockThreshold)
      .map((p) => ({ id: p.id, sku: p.sku, name: p.name, category: p.category, stockQuantity: p.stockQuantity, threshold: p.lowStockThreshold })),
    outOfStock: db.products
      .filter((p) => p.stockQuantity <= 0)
      .map((p) => ({ id: p.id, sku: p.sku, name: p.name, category: p.category, stockQuantity: p.stockQuantity })),
  };

  const cancelledAndRefunded = scopedOrders
    .filter((o) => ['CANCELLED', 'RETURNED', 'REFUNDED'].includes(o.status) || o.paymentStatus === 'REFUNDED')
    .map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      customerName: o.customerName,
      customerPhone: o.customerPhone,
      city: o.city,
      status: o.status,
      paymentStatus: o.paymentStatus || 'UNPAID',
      totalAmount: o.totalAmount,
      updatedAt: o.updatedAt,
    }));

  const couponPerformance = db.coupons.map((c) => {
    const usage = couponUsage.get(c.code.toUpperCase());
    return {
      id: c.id,
      code: c.code,
      discountType: c.discountType,
      discountValue: c.discountValue,
      maxDiscountAmount: c.maxDiscountAmount ?? null,
      usedCount: usage ? usage.used : c.usedCount,
      totalDiscountGiven: usage ? usage.discountGiven : 0,
      attributedRevenue: usage ? usage.attributedRevenue : 0,
      isActive: c.isActive,
    };
  });

  res.json({
    summary: {
      totalOrders: scopedOrders.length,
      validOrdersCount: validOrders.length,
      grossSales,
      productSavings,
      couponDiscounts,
      totalDiscounts,
      shippingCollected,
      netSales,
      refundedCount: refundedOrders.length,
      refundedAmount,
      cancelledCount: cancelledOrders.length,
      cancelledAmount,
      totalUnits,
      costTrackedUnits,
      costTotal: costTrackedUnits > 0 ? costTotal : null,
      costTrackedRevenue,
      grossProfit: costTrackedUnits > 0 ? costTrackedRevenue - costTotal : null,
      profitCoveragePct: totalUnits > 0 ? Math.round((costTrackedUnits / totalUnits) * 100) : 0,
      averageOrderValue,
    },
    timeSeries: Array.from(buckets.values()).sort((a, b) => a.label.localeCompare(b.label)),
    byProduct,
    byCategory,
    byCustomer,
    inventoryReport,
    cancelledAndRefunded,
    couponPerformance,
  });
});

app.get('/api/admin/search', requireAdmin, (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  if (!q) {
    res.json({ orders: [], products: [] });
    return;
  }
  const db = readDb();
  const orders = db.orders
    .filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        o.city.toLowerCase().includes(q),
    )
    .slice(0, 5)
    .map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      customerName: o.customerName,
      totalAmount: o.totalAmount,
      status: o.status,
      createdAt: o.createdAt,
    }));
  const products = db.products
    .filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q),
    )
    .slice(0, 5)
    .map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      category: p.category,
      price: p.discountPrice ?? p.price,
      image: p.images[0] || '',
      stockQuantity: p.stockQuantity,
    }));
  res.json({ orders, products });
});

// ============================================================================
// ADMIN PRODUCTS & BULK MANAGEMENT
// ============================================================================
app.get('/api/admin/products', requireAdmin, requirePermission('products', 'view'), (_req, res) => {
  const db = readDb();
  res.json({ products: db.products });
});

app.post('/api/admin/upload', requireAdmin, requirePermission('media', 'create'), (req: AuthRequest, res) => {
  const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
  const category = (typeof req.body?.category === 'string' ? req.body.category : 'product') as MediaFile['category'];
  const alt = typeof req.body?.alt === 'string' ? req.body.alt.trim() : '';
  try {
    const saved = saveUploadedMediaDataUrl(dataUrl, { prefix: 'ec', maxBytes: 12 * 1024 * 1024, allowVideo: true });
    const db = readDb();
    const mediaItem: MediaFile = {
      id: createId('med'),
      filename: saved.filename,
      url: saved.url,
      mimeType: saved.mimeType,
      category: saved.mimeType.startsWith('video/') ? 'video' : category,
      sizeBytes: saved.sizeBytes,
      alt: alt || saved.filename,
      createdAt: new Date().toISOString(),
    };
    db.mediaLibrary.unshift(mediaItem);
    recordActivity(db, {
      actorEmail: req.authUser!.email,
      actorRole: req.adminRoleName || 'Admin',
      action: 'UPLOAD_MEDIA',
      module: 'media',
      recordId: mediaItem.id,
      summary: `Uploaded media file ${saved.filename}`,
      result: 'SUCCESS',
    });
    writeDb(db);
    res.status(201).json({ url: saved.url, media: mediaItem });
  } catch (err: unknown) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/admin/products', requireAdmin, requirePermission('products', 'create'), (req: AuthRequest, res) => {
  const b = req.body || {};
  const name = typeof b.name === 'string' ? b.name.trim() : '';
  const sku = typeof b.sku === 'string' ? b.sku.trim().toUpperCase() : '';
  const price = Number(b.price || 0);

  if (!name || !sku || price <= 0) {
    res.status(400).json({ error: 'Product name, SKU, and valid price are required.' });
    return;
  }

  const db = readDb();
  if (db.products.some((p) => p.sku === sku)) {
    res.status(409).json({ error: `SKU "${sku}" already exists.` });
    return;
  }

  const now = new Date().toISOString();
  const baseSlug = slugify(typeof b.slug === 'string' && b.slug.trim() ? b.slug : name);
  const slug = db.products.some((p) => p.slug === baseSlug)
    ? `${baseSlug}-${Date.now().toString().slice(-4)}`
    : baseSlug;

  const variants: ProductVariant[] = Array.isArray(b.variants) ? b.variants : [];
  const computedStock =
    variants.length > 0
      ? variants.reduce((sum, v) => sum + Math.max(0, Math.floor(Number(v.stockQuantity || 0))), 0)
      : Math.max(0, Math.floor(Number(b.stockQuantity || 0)));

  const statusVal: ProductStatus =
    b.status && ['Active', 'Draft', 'Archived', 'Out of Stock'].includes(b.status)
      ? b.status
      : b.isPublished === false
        ? 'Draft'
        : computedStock <= 0
          ? 'Out of Stock'
          : 'Active';

  const product: Product = {
    id: createId('prod'),
    slug,
    sku,
    name,
    shortDescription: typeof b.shortDescription === 'string' ? b.shortDescription.trim() : '',
    description: typeof b.description === 'string' ? b.description.trim() : '',
    gender: b.gender === 'women' ? 'women' : 'men',
    category: typeof b.category === 'string' ? b.category : "Men's Stitched Clothing",
    subcategory: typeof b.subcategory === 'string' ? b.subcategory.trim() : '',
    brand: typeof b.brand === 'string' && b.brand.trim() ? b.brand.trim() : 'EHSAN COLLECTION',
    tags: Array.isArray(b.tags) ? b.tags : [],
    status: statusVal,
    price,
    discountPrice: b.discountPrice ? Number(b.discountPrice) : null,
    costPrice:
      b.costPrice !== undefined && b.costPrice !== null && b.costPrice !== ''
        ? Math.max(0, Number(b.costPrice))
        : null,
    images: Array.isArray(b.images) && b.images.length > 0 ? b.images : [],
    isSampleVisual: false,
    sizes: Array.isArray(b.sizes) && b.sizes.length > 0 ? b.sizes : ['M', 'L'],
    colors: Array.isArray(b.colors) && b.colors.length > 0 ? b.colors : [{ name: 'Deep Burgundy', hex: '#650B19' }],
    variants,
    relatedProductIds: Array.isArray(b.relatedProductIds) ? b.relatedProductIds : [],
    fabricDetails: typeof b.fabricDetails === 'string' ? b.fabricDetails.trim() : '100% Pure Cotton',
    stockQuantity: computedStock,
    lowStockThreshold: Math.max(1, Number(b.lowStockThreshold || 5)),
    isPublished: statusVal === 'Active' || statusVal === 'Out of Stock' ? b.isPublished !== false : false,
    isFeatured: Boolean(b.isFeatured),
    isNewArrival: Boolean(b.isNewArrival),
    isBestSeller: Boolean(b.isBestSeller),
    seasonalTag: typeof b.seasonalTag === 'string' ? b.seasonalTag : 'Atelier Edition',
    seoTitle: typeof b.seoTitle === 'string' ? b.seoTitle.trim() : '',
    seoDescription: typeof b.seoDescription === 'string' ? b.seoDescription.trim() : '',
    ogImage: typeof b.ogImage === 'string' ? b.ogImage.trim() : '',
    createdAt: now,
    updatedAt: now,
  };

  db.products.unshift(product);
  if (computedStock > 0) {
    db.inventoryLogs.unshift({
      id: createId('inv'),
      productId: product.id,
      sku: product.sku,
      productName: product.name,
      type: 'STOCK_IN',
      quantityDelta: computedStock,
      previousStock: 0,
      newStock: computedStock,
      note: 'Initial product creation',
      actorEmail: req.authUser?.email || 'admin',
      createdAt: now,
    });
  }
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'CREATE_PRODUCT',
    module: 'products',
    recordId: product.id,
    summary: `Created product ${product.name} (${product.sku})`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.status(201).json({ product });
});

app.post('/api/admin/products/bulk', requireAdmin, requirePermission('products', 'edit'), (req: AuthRequest, res) => {
  const ids = Array.isArray(req.body?.ids) ? (req.body.ids as string[]) : [];
  const action = typeof req.body?.action === 'string' ? req.body.action : '';
  if (ids.length === 0 || !action) {
    res.status(400).json({ error: 'Select at least one product and a bulk action.' });
    return;
  }

  const db = readDb();
  const now = new Date().toISOString();
  let affected = 0;

  if (action === 'delete') {
    if (!req.adminPermissions?.products.includes('delete')) {
      res.status(403).json({ error: 'Delete permission required for bulk delete.' });
      return;
    }
    const idSet = new Set(ids);
    const before = db.products.length;
    db.products = db.products.filter((p) => !idSet.has(p.id));
    affected = before - db.products.length;
    scrubDeletedProductReferences(db, idSet);
  } else {
    db.products = db.products.map((p) => {
      if (!ids.includes(p.id)) return p;
      affected += 1;
      if (action === 'publish' || action === 'Active') {
        return { ...p, isPublished: true, status: p.stockQuantity <= 0 ? 'Out of Stock' : 'Active', updatedAt: now };
      }
      if (action === 'draft' || action === 'Draft') {
        return { ...p, isPublished: false, status: 'Draft', updatedAt: now };
      }
      if (action === 'archive' || action === 'Archived') {
        return { ...p, isPublished: false, status: 'Archived', updatedAt: now };
      }
      if (action === 'featured_on') {
        return { ...p, isFeatured: true, updatedAt: now };
      }
      if (action === 'featured_off') {
        return { ...p, isFeatured: false, updatedAt: now };
      }
      return p;
    });
  }

  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: `BULK_${action.toUpperCase()}`,
    module: 'products',
    summary: `Applied bulk action "${action}" to ${affected} product(s)`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ affected });
});

app.post('/api/admin/products/:id/duplicate', requireAdmin, requirePermission('products', 'create'), (req: AuthRequest, res) => {
  const db = readDb();
  const source = db.products.find((p) => p.id === req.params.id);
  if (!source) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }
  const now = new Date().toISOString();
  const suffix = Date.now().toString().slice(-4);
  const copy: Product = {
    ...source,
    id: createId('prod'),
    name: `${source.name} (Copy)`,
    slug: `${source.slug}-copy-${suffix}`,
    sku: `${source.sku}-C${suffix}`,
    status: 'Draft',
    isPublished: false,
    createdAt: now,
    updatedAt: now,
  };
  db.products.unshift(copy);
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'DUPLICATE_PRODUCT',
    module: 'products',
    recordId: copy.id,
    summary: `Duplicated ${source.sku} into draft ${copy.sku}`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.status(201).json({ product: copy });
});

app.put('/api/admin/products/:id', requireAdmin, requirePermission('products', 'edit'), (req: AuthRequest, res) => {
  const db = readDb();
  const idx = db.products.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }

  const current = db.products[idx];
  const b = req.body || {};
  const now = new Date().toISOString();

  const nextVariants: ProductVariant[] = Array.isArray(b.variants) ? b.variants : current.variants || [];
  const nextStock =
    Array.isArray(b.variants) && b.variants.length > 0
      ? nextVariants.reduce((sum, v) => sum + Math.max(0, Math.floor(Number(v.stockQuantity || 0))), 0)
      : b.stockQuantity !== undefined
        ? Math.max(0, Math.floor(Number(b.stockQuantity)))
        : current.stockQuantity;

  if (nextStock !== current.stockQuantity) {
    db.inventoryLogs.unshift({
      id: createId('inv'),
      productId: current.id,
      sku: current.sku,
      productName: current.name,
      type: 'ADJUSTMENT',
      quantityDelta: nextStock - current.stockQuantity,
      previousStock: current.stockQuantity,
      newStock: nextStock,
      note: 'Updated via Product Studio',
      actorEmail: req.authUser?.email || 'admin',
      createdAt: now,
    });
  }

  const nextImages = Array.isArray(b.images) ? b.images : current.images;
  const hasUploadedImage = nextImages.some((url: string) => url.startsWith('/uploads/'));
  let nextSlug = current.slug;
  if (typeof b.slug === 'string' && b.slug.trim()) {
    const candidate = slugify(b.slug);
    if (candidate && !db.products.some((p) => p.id !== current.id && p.slug === candidate)) {
      nextSlug = candidate;
    }
  }

  let nextStatus: ProductStatus = current.status || (current.isPublished ? 'Active' : 'Draft');
  if (b.status && ['Active', 'Draft', 'Archived', 'Out of Stock'].includes(b.status)) {
    nextStatus = b.status;
  } else if (b.isPublished !== undefined) {
    nextStatus = b.isPublished ? (nextStock <= 0 ? 'Out of Stock' : 'Active') : 'Draft';
  }
  const nextPublished =
    b.isPublished !== undefined
      ? Boolean(b.isPublished)
      : nextStatus === 'Active' || nextStatus === 'Out of Stock';

  db.products[idx] = {
    ...current,
    slug: nextSlug,
    name: typeof b.name === 'string' && b.name.trim() ? b.name.trim() : current.name,
    sku: typeof b.sku === 'string' && b.sku.trim() ? b.sku.trim().toUpperCase() : current.sku,
    shortDescription: typeof b.shortDescription === 'string' ? b.shortDescription.trim() : current.shortDescription,
    description: typeof b.description === 'string' ? b.description.trim() : current.description,
    gender: b.gender === 'women' || b.gender === 'men' ? b.gender : current.gender,
    category: typeof b.category === 'string' ? b.category : current.category,
    subcategory: typeof b.subcategory === 'string' ? b.subcategory.trim() : current.subcategory,
    brand: typeof b.brand === 'string' ? b.brand.trim() : current.brand,
    tags: Array.isArray(b.tags) ? b.tags : current.tags,
    status: nextStatus,
    price: b.price !== undefined ? Number(b.price) : current.price,
    discountPrice:
      b.discountPrice !== undefined ? (b.discountPrice ? Number(b.discountPrice) : null) : current.discountPrice,
    costPrice:
      b.costPrice !== undefined
        ? b.costPrice !== null && b.costPrice !== ''
          ? Math.max(0, Number(b.costPrice))
          : null
        : (current.costPrice ?? null),
    images: nextImages,
    isSampleVisual: hasUploadedImage
      ? false
      : b.isSampleVisual !== undefined
        ? Boolean(b.isSampleVisual)
        : current.isSampleVisual,
    sizes: Array.isArray(b.sizes) ? b.sizes : current.sizes,
    colors: Array.isArray(b.colors) ? b.colors : current.colors,
    variants: nextVariants,
    relatedProductIds: Array.isArray(b.relatedProductIds) ? b.relatedProductIds : current.relatedProductIds,
    fabricDetails: typeof b.fabricDetails === 'string' ? b.fabricDetails : current.fabricDetails,
    stockQuantity: nextStock,
    lowStockThreshold: b.lowStockThreshold !== undefined ? Number(b.lowStockThreshold) : current.lowStockThreshold,
    isPublished: nextPublished,
    isFeatured: b.isFeatured !== undefined ? Boolean(b.isFeatured) : current.isFeatured,
    isNewArrival: b.isNewArrival !== undefined ? Boolean(b.isNewArrival) : current.isNewArrival,
    isBestSeller: b.isBestSeller !== undefined ? Boolean(b.isBestSeller) : current.isBestSeller,
    seasonalTag: typeof b.seasonalTag === 'string' ? b.seasonalTag : current.seasonalTag,
    seoTitle: typeof b.seoTitle === 'string' ? b.seoTitle.trim() : current.seoTitle,
    seoDescription: typeof b.seoDescription === 'string' ? b.seoDescription.trim() : current.seoDescription,
    ogImage: typeof b.ogImage === 'string' ? b.ogImage.trim() : current.ogImage,
    updatedAt: now,
  };

  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'UPDATE_PRODUCT',
    module: 'products',
    recordId: current.id,
    summary: `Updated product ${db.products[idx].name} (${db.products[idx].sku})`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ product: db.products[idx] });
});

app.delete('/api/admin/products/:id', requireAdmin, requirePermission('products', 'delete'), (req: AuthRequest, res) => {
  const db = readDb();
  const target = db.products.find((p) => p.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }
  db.products = db.products.filter((p) => p.id !== req.params.id);
  scrubDeletedProductReferences(db, new Set([target.id]));
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'DELETE_PRODUCT',
    module: 'products',
    recordId: target.id,
    summary: `Permanently deleted product ${target.name} (${target.sku})`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ deleted: true });
});

// ============================================================================
// ADMIN CATEGORIES MANAGEMENT
// ============================================================================
app.get('/api/admin/categories', requireAdmin, requirePermission('categories', 'view'), (_req, res) => {
  const db = readDb();
  const categories = [...db.categories]
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((cat) => ({
      ...cat,
      productCount: db.products.filter((p) => p.category.toLowerCase() === cat.name.toLowerCase()).length,
    }));
  res.json({ categories });
});

app.post('/api/admin/categories', requireAdmin, requirePermission('categories', 'create'), (req: AuthRequest, res) => {
  const b = req.body || {};
  const name = typeof b.name === 'string' ? b.name.trim() : '';
  if (!name) {
    res.status(400).json({ error: 'Category name is required.' });
    return;
  }
  const db = readDb();
  if (db.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
    res.status(409).json({ error: `Category "${name}" already exists.` });
    return;
  }
  const now = new Date().toISOString();
  const cat: Category = {
    id: createId('cat'),
    name,
    slug: slugify(typeof b.slug === 'string' && b.slug.trim() ? b.slug : name),
    gender: b.gender === 'men' || b.gender === 'women' ? b.gender : 'unisex',
    parentId: typeof b.parentId === 'string' && b.parentId ? b.parentId : null,
    description: typeof b.description === 'string' ? b.description.trim() : '',
    imageUrl: typeof b.imageUrl === 'string' ? b.imageUrl.trim() : '',
    displayOrder: b.displayOrder !== undefined ? Number(b.displayOrder) : db.categories.length + 1,
    isActive: b.isActive !== false,
    seoTitle: typeof b.seoTitle === 'string' ? b.seoTitle.trim() : `${name} | EHSAN COLLECTION`,
    seoDescription: typeof b.seoDescription === 'string' ? b.seoDescription.trim() : '',
    createdAt: now,
    updatedAt: now,
  };
  db.categories.push(cat);
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'CREATE_CATEGORY',
    module: 'categories',
    recordId: cat.id,
    summary: `Created category "${cat.name}"`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.status(201).json({ category: cat });
});

app.put('/api/admin/categories/reorder', requireAdmin, requirePermission('categories', 'edit'), (req: AuthRequest, res) => {
  const orderedIds = Array.isArray(req.body?.orderedIds) ? (req.body.orderedIds as string[]) : [];
  const db = readDb();
  const now = new Date().toISOString();
  db.categories = db.categories.map((cat) => {
    const pos = orderedIds.indexOf(cat.id);
    return pos !== -1 ? { ...cat, displayOrder: pos + 1, updatedAt: now } : cat;
  });
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'REORDER_CATEGORIES',
    module: 'categories',
    summary: 'Reordered storefront category display sequence',
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ categories: db.categories.sort((a, b) => a.displayOrder - b.displayOrder) });
});

app.put('/api/admin/categories/:id', requireAdmin, requirePermission('categories', 'edit'), (req: AuthRequest, res) => {
  const db = readDb();
  const idx = db.categories.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Category not found' });
    return;
  }
  const current = db.categories[idx];
  const b = req.body || {};
  const nextName = typeof b.name === 'string' && b.name.trim() ? b.name.trim() : current.name;
  const now = new Date().toISOString();

  // Keep products, coupons & collections aligned if category renamed
  if (nextName !== current.name) {
    const oldLower = current.name.toLowerCase();
    db.products = db.products.map((p) =>
      p.category.toLowerCase() === oldLower ? { ...p, category: nextName } : p,
    );
    db.coupons = db.coupons.map((c) =>
      c.applicableCategories.some((catName) => catName.toLowerCase() === oldLower)
        ? {
            ...c,
            applicableCategories: c.applicableCategories.map((catName) =>
              catName.toLowerCase() === oldLower ? nextName : catName,
            ),
          }
        : c,
    );
    if (Array.isArray(db.settings.collections)) {
      db.settings.collections = db.settings.collections.map((col) =>
        Array.isArray(col.categoryNames) && col.categoryNames.some((n) => n.toLowerCase() === oldLower)
          ? {
              ...col,
              categoryNames: col.categoryNames.map((n) => (n.toLowerCase() === oldLower ? nextName : n)),
            }
          : col,
      );
    }
  }

  db.categories[idx] = {
    ...current,
    name: nextName,
    slug: typeof b.slug === 'string' && b.slug.trim() ? slugify(b.slug) : current.slug,
    gender: b.gender === 'men' || b.gender === 'women' || b.gender === 'unisex' ? b.gender : current.gender,
    parentId: b.parentId !== undefined ? (b.parentId || null) : current.parentId,
    description: typeof b.description === 'string' ? b.description : current.description,
    imageUrl: typeof b.imageUrl === 'string' ? b.imageUrl : current.imageUrl,
    displayOrder: b.displayOrder !== undefined ? Number(b.displayOrder) : current.displayOrder,
    isActive: b.isActive !== undefined ? Boolean(b.isActive) : current.isActive,
    seoTitle: typeof b.seoTitle === 'string' ? b.seoTitle : current.seoTitle,
    seoDescription: typeof b.seoDescription === 'string' ? b.seoDescription : current.seoDescription,
    updatedAt: now,
  };
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'UPDATE_CATEGORY',
    module: 'categories',
    recordId: current.id,
    summary: `Updated category "${db.categories[idx].name}"`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ category: db.categories[idx] });
});

app.delete('/api/admin/categories/:id', requireAdmin, requirePermission('categories', 'delete'), (req: AuthRequest, res) => {
  const db = readDb();
  const cat = db.categories.find((c) => c.id === req.params.id);
  if (!cat) {
    res.status(404).json({ error: 'Category not found' });
    return;
  }

  const catLower = cat.name.toLowerCase();
  const linkedProducts = db.products.filter((p) => p.category.toLowerCase() === catLower);
  const reassignToId = typeof req.query.reassignTo === 'string' ? req.query.reassignTo : '';
  const confirmForce = req.query.confirmForce === 'true';

  if (linkedProducts.length > 0 && !reassignToId && !confirmForce) {
    res.status(409).json({
      error: `Category "${cat.name}" contains ${linkedProducts.length} product(s). Reassign products before deleting or confirm forced removal.`,
      productCount: linkedProducts.length,
    });
    return;
  }

  if (linkedProducts.length > 0 && reassignToId) {
    const targetCat = db.categories.find((c) => c.id === reassignToId && c.id !== cat.id);
    if (!targetCat) {
      res.status(400).json({ error: 'Target reassignment category not found.' });
      return;
    }
    db.products = db.products.map((p) =>
      p.category.toLowerCase() === catLower ? { ...p, category: targetCat.name } : p,
    );
  } else if (linkedProducts.length > 0 && confirmForce) {
    db.products = db.products.map((p) =>
      p.category.toLowerCase() === catLower ? { ...p, category: 'Uncategorized' } : p,
    );
  }

  db.categories = db.categories.filter((c) => c.id !== cat.id);
  db.coupons = db.coupons.map((c) =>
    c.applicableCategories.some((n) => n.toLowerCase() === catLower)
      ? { ...c, applicableCategories: c.applicableCategories.filter((n) => n.toLowerCase() !== catLower) }
      : c,
  );
  if (Array.isArray(db.settings.collections)) {
    db.settings.collections = db.settings.collections.map((col) =>
      Array.isArray(col.categoryNames) && col.categoryNames.some((n) => n.toLowerCase() === catLower)
        ? { ...col, categoryNames: col.categoryNames.filter((n) => n.toLowerCase() !== catLower) }
        : col,
    );
  }

  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'DELETE_CATEGORY',
    module: 'categories',
    recordId: cat.id,
    summary: `Permanently deleted category "${cat.name}" (${linkedProducts.length} linked products)`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ deleted: true });
});

// ============================================================================
// ADMIN COLLECTIONS MANAGEMENT
// ============================================================================
app.get('/api/admin/collections', requireAdmin, requirePermission('collections', 'view'), (_req, res) => {
  const db = readDb();
  const collections = [...(db.settings.collections || [])].sort(
    (a, b) => a.displayOrder - b.displayOrder,
  );
  res.json({ collections });
});

app.post('/api/admin/collections', requireAdmin, requirePermission('collections', 'create'), (req: AuthRequest, res) => {
  const b = req.body || {};
  const name = typeof b.name === 'string' ? b.name.trim() : '';
  if (!name) {
    res.status(400).json({ error: 'Collection name is required.' });
    return;
  }
  const db = readDb();
  const list = db.settings.collections || [];
  const rawSlug = typeof b.slug === 'string' && b.slug.trim() ? b.slug : name;
  const slug = slugify(rawSlug);
  if (!slug || list.some((c) => c.slug.toLowerCase() === slug.toLowerCase())) {
    res.status(409).json({ error: `Collection with slug "${slug}" already exists.` });
    return;
  }
  const allowedFilters: CollectionConfig['filterType'][] = [
    'all',
    'gender',
    'new_arrivals',
    'best_sellers',
    'ready_made',
    'categories',
  ];
  const filterType: CollectionConfig['filterType'] = allowedFilters.includes(b.filterType)
    ? b.filterType
    : 'categories';
  const col: CollectionConfig = {
    id: createId('col'),
    name,
    slug,
    description: typeof b.description === 'string' ? b.description.trim() : '',
    imageUrl: typeof b.imageUrl === 'string' ? b.imageUrl.trim() : '',
    filterType,
    gender: b.gender === 'men' || b.gender === 'women' ? b.gender : undefined,
    categoryNames: Array.isArray(b.categoryNames) ? b.categoryNames : [],
    displayOrder: b.displayOrder !== undefined ? Number(b.displayOrder) : list.length + 1,
    isActive: b.isActive !== false,
  };
  db.settings.collections = [...list, col];
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'CREATE_COLLECTION',
    module: 'collections',
    recordId: col.id,
    summary: `Created collection "${col.name}" (/collection/${col.slug})`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.status(201).json({ collection: col });
});

app.put('/api/admin/collections/reorder', requireAdmin, requirePermission('collections', 'edit'), (req: AuthRequest, res) => {
  const orderedIds = Array.isArray(req.body?.orderedIds) ? (req.body.orderedIds as string[]) : [];
  const db = readDb();
  const list = db.settings.collections || [];
  db.settings.collections = list.map((col) => {
    const idx = orderedIds.indexOf(col.id);
    return idx !== -1 ? { ...col, displayOrder: idx + 1 } : col;
  });
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'REORDER_COLLECTIONS',
    module: 'collections',
    summary: 'Reordered storefront collections sequence',
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({
    collections: [...db.settings.collections].sort((a, b) => a.displayOrder - b.displayOrder),
  });
});

app.put('/api/admin/collections/:id', requireAdmin, requirePermission('collections', 'edit'), (req: AuthRequest, res) => {
  const db = readDb();
  const list = db.settings.collections || [];
  const idx = list.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Collection not found' });
    return;
  }
  const current = list[idx];
  const b = req.body || {};
  const nextSlug =
    typeof b.slug === 'string' && b.slug.trim() ? slugify(b.slug) : current.slug;
  if (nextSlug !== current.slug && list.some((c) => c.id !== current.id && c.slug === nextSlug)) {
    res.status(409).json({ error: `Collection slug "${nextSlug}" is already in use.` });
    return;
  }
  const allowedFilters: CollectionConfig['filterType'][] = [
    'all',
    'gender',
    'new_arrivals',
    'best_sellers',
    'ready_made',
    'categories',
  ];
  list[idx] = {
    ...current,
    name: typeof b.name === 'string' && b.name.trim() ? b.name.trim() : current.name,
    slug: nextSlug,
    description: typeof b.description === 'string' ? b.description : current.description,
    imageUrl: typeof b.imageUrl === 'string' ? b.imageUrl : current.imageUrl,
    filterType: allowedFilters.includes(b.filterType) ? b.filterType : current.filterType,
    gender:
      b.gender === 'men' || b.gender === 'women'
        ? b.gender
        : b.gender === ''
          ? undefined
          : current.gender,
    categoryNames: Array.isArray(b.categoryNames) ? b.categoryNames : current.categoryNames,
    displayOrder: b.displayOrder !== undefined ? Number(b.displayOrder) : current.displayOrder,
    isActive: b.isActive !== undefined ? Boolean(b.isActive) : current.isActive,
  };
  db.settings.collections = list;
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'UPDATE_COLLECTION',
    module: 'collections',
    recordId: current.id,
    summary: `Updated collection "${list[idx].name}"`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ collection: list[idx] });
});

app.delete('/api/admin/collections/:id', requireAdmin, requirePermission('collections', 'delete'), (req: AuthRequest, res) => {
  const db = readDb();
  const list = db.settings.collections || [];
  const target = list.find((c) => c.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Collection not found' });
    return;
  }
  db.settings.collections = list.filter((c) => c.id !== target.id);
  const deadPath = `/collection/${target.slug}`;
  if (db.settings.headerConfig?.navItems) {
    db.settings.headerConfig.navItems = db.settings.headerConfig.navItems.filter(
      (n) => n.to !== deadPath,
    );
  }
  if (db.settings.footerContent?.quickLinks) {
    db.settings.footerContent.quickLinks = db.settings.footerContent.quickLinks.filter(
      (l) => l.to !== deadPath,
    );
  }
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'DELETE_COLLECTION',
    module: 'collections',
    recordId: target.id,
    summary: `Permanently deleted collection "${target.name}"`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ deleted: true });
});

// ============================================================================
// ADMIN ORDERS MANAGEMENT (9 STATUSES, PAYMENT STATUS, PERMITTED EDITS, NOTES)
// ============================================================================
const ALL_ORDER_STATUSES: OrderStatus[] = [
  'NEW',
  'PENDING',
  'CONFIRMED',
  'PROCESSING',
  'PACKED',
  'SHIPPED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
  'RETURNED',
  'REFUNDED',
];

const NON_DEDUCTED_STATUSES: OrderStatus[] = ['CANCELLED', 'RETURNED', 'REFUNDED'];

app.get('/api/admin/orders', requireAdmin, requirePermission('orders', 'view'), (req, res) => {
  const db = readDb();
  let orders = [...db.orders];
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  if (status && status !== 'ALL') {
    orders = orders.filter((o) => o.status === status);
  }
  if (search) {
    orders = orders.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(search) ||
        o.customerName.toLowerCase().includes(search) ||
        o.customerPhone.toLowerCase().includes(search) ||
        o.city.toLowerCase().includes(search),
    );
  }
  res.json({ orders });
});

app.put('/api/admin/orders/:id', requireAdmin, requirePermission('orders', 'edit'), (req: AuthRequest, res) => {
  const db = readDb();
  const idx = db.orders.findIndex((o) => o.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }

  const current = db.orders[idx];
  const b = req.body || {};
  const now = new Date().toISOString();

  // Enforce immutability of confirmed order financial totals
  const validPaymentStatuses: PaymentStatus[] = ['UNPAID', 'PENDING_VERIFICATION', 'PAID', 'REFUNDED'];
  const nextPaymentStatus =
    b.paymentStatus && validPaymentStatuses.includes(b.paymentStatus)
      ? (b.paymentStatus as PaymentStatus)
      : current.paymentStatus || 'UNPAID';

  const prevPaymentStatus = current.paymentStatus || 'UNPAID';
  const alreadyRefunded = prevPaymentStatus === 'REFUNDED' || current.status === 'REFUNDED';
  if (
    alreadyRefunded &&
    (b.refundAction === true || (b.paymentStatus === 'REFUNDED' && prevPaymentStatus !== 'REFUNDED'))
  ) {
    res.status(409).json({ error: `Order ${current.orderNumber} has already been refunded.` });
    return;
  }

  db.orders[idx] = {
    ...current,
    customerName: typeof b.customerName === 'string' && b.customerName.trim() ? b.customerName.trim() : current.customerName,
    customerPhone: typeof b.customerPhone === 'string' && b.customerPhone.trim() ? b.customerPhone.trim() : current.customerPhone,
    customerEmail: typeof b.customerEmail === 'string' ? b.customerEmail.trim().toLowerCase() : current.customerEmail,
    city: typeof b.city === 'string' && b.city.trim() ? b.city.trim() : current.city,
    deliveryAddress: typeof b.deliveryAddress === 'string' && b.deliveryAddress.trim() ? b.deliveryAddress.trim() : current.deliveryAddress,
    trackingNumber: typeof b.trackingNumber === 'string' ? b.trackingNumber.trim() : current.trackingNumber,
    paymentStatus: nextPaymentStatus,
    paymentNote: typeof b.paymentNote === 'string' ? b.paymentNote.trim() : current.paymentNote,
    orderNote: typeof b.orderNote === 'string' ? b.orderNote.trim() : current.orderNote,
    updatedAt: now,
  };

  if (nextPaymentStatus !== prevPaymentStatus) {
    pushNotification(db, {
      type: 'payment',
      title: `Payment Status: ${nextPaymentStatus}`,
      message: `Order ${current.orderNumber} payment updated from ${prevPaymentStatus} to ${nextPaymentStatus}.`,
      linkTab: 'orders',
      recordId: current.id,
    });
  }

  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'UPDATE_ORDER_DETAILS',
    module: 'orders',
    recordId: current.id,
    summary: `Updated delivery/payment details on ${current.orderNumber}`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ order: db.orders[idx] });
});

app.post('/api/admin/orders/:id/notes', requireAdmin, requirePermission('orders', 'edit'), (req: AuthRequest, res) => {
  const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
  if (!note) {
    res.status(400).json({ error: 'Internal note text is required.' });
    return;
  }
  const db = readDb();
  const idx = db.orders.findIndex((o) => o.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }
  const entry = {
    id: createId('note'),
    note,
    actorEmail: req.authUser!.email,
    createdAt: new Date().toISOString(),
  };
  const notes = [entry, ...(db.orders[idx].internalNotes || [])];
  db.orders[idx] = { ...db.orders[idx], internalNotes: notes, updatedAt: new Date().toISOString() };
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'ADD_ORDER_NOTE',
    module: 'orders',
    recordId: db.orders[idx].id,
    summary: `Added internal note on ${db.orders[idx].orderNumber}`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.status(201).json({ order: db.orders[idx] });
});

app.put('/api/admin/orders/:id/status', requireAdmin, requirePermission('orders', 'edit'), (req: AuthRequest, res) => {
  const nextStatus = req.body?.status as OrderStatus;
  if (!ALL_ORDER_STATUSES.includes(nextStatus)) {
    res.status(400).json({ error: 'Invalid order status' });
    return;
  }

  const db = readDb();
  const idx = db.orders.findIndex((o) => o.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }

  const order = db.orders[idx];
  const prevStatus = order.status;
  if (nextStatus === 'REFUNDED' && (prevStatus === 'REFUNDED' || order.paymentStatus === 'REFUNDED')) {
    res.status(409).json({ error: `Order ${order.orderNumber} has already been refunded.` });
    return;
  }
  const now = new Date().toISOString();
  let stockDeducted = order.stockDeducted !== false && !NON_DEDUCTED_STATUSES.includes(prevStatus);

  // Idempotent stock restoration on CANCELLED/RETURNED and re-deduction on reactivation
  if (stockDeducted && NON_DEDUCTED_STATUSES.includes(nextStatus)) {
    for (const item of order.items) {
      const pIdx = db.products.findIndex((p) => p.id === item.productId);
      if (pIdx !== -1) {
        const prod = db.products[pIdx];
        const prev = prod.stockQuantity;
        const next = prev + item.quantity;
        prod.stockQuantity = next;
        if (prod.variants && prod.variants.length > 0) {
          const vIdx = prod.variants.findIndex(
            (v) => v.size === item.size && v.color === item.color,
          );
          if (vIdx !== -1) prod.variants[vIdx].stockQuantity += item.quantity;
        }
        if (prod.status === 'Out of Stock' && next > 0) {
          prod.status = 'Active';
        }
        db.inventoryLogs.unshift({
          id: createId('inv'),
          productId: item.productId,
          sku: item.sku,
          productName: item.name,
          type: 'ORDER_RESTORE',
          quantityDelta: item.quantity,
          previousStock: prev,
          newStock: next,
          note: `Stock restored (${nextStatus}) for ${order.orderNumber}`,
          actorEmail: req.authUser?.email || 'admin',
          createdAt: now,
        });
      }
    }
    stockDeducted = false;
  } else if (!stockDeducted && !NON_DEDUCTED_STATUSES.includes(nextStatus)) {
    for (const item of order.items) {
      const pIdx = db.products.findIndex((p) => p.id === item.productId);
      if (pIdx !== -1) {
        if (db.products[pIdx].stockQuantity < item.quantity) {
          res.status(409).json({ error: `Cannot reactivate order: insufficient stock for ${item.name}` });
          return;
        }
      }
    }
    for (const item of order.items) {
      const pIdx = db.products.findIndex((p) => p.id === item.productId);
      if (pIdx !== -1) {
        const prod = db.products[pIdx];
        const prev = prod.stockQuantity;
        const next = prev - item.quantity;
        prod.stockQuantity = next;
        if (prod.variants && prod.variants.length > 0) {
          const vIdx = prod.variants.findIndex(
            (v) => v.size === item.size && v.color === item.color,
          );
          if (vIdx !== -1) {
            prod.variants[vIdx].stockQuantity = Math.max(0, prod.variants[vIdx].stockQuantity - item.quantity);
          }
        }
        if (next <= 0) prod.status = 'Out of Stock';
        db.inventoryLogs.unshift({
          id: createId('inv'),
          productId: item.productId,
          sku: item.sku,
          productName: item.name,
          type: 'ORDER_DEDUCTION',
          quantityDelta: -item.quantity,
          previousStock: prev,
          newStock: next,
          note: `Order ${order.orderNumber} reactivated (${nextStatus})`,
          actorEmail: req.authUser?.email || 'admin',
          createdAt: now,
        });
      }
    }
    stockDeducted = true;
  }

  const trackingNumber =
    typeof req.body?.trackingNumber === 'string'
      ? req.body.trackingNumber.trim()
      : order.trackingNumber || '';
  const historyNote = typeof req.body?.note === 'string' ? req.body.note.trim() : '';

  const nextHistory = [...(order.statusHistory || [])];
  if (prevStatus !== nextStatus) {
    nextHistory.unshift({
      id: createId('hist'),
      fromStatus: prevStatus,
      toStatus: nextStatus,
      note: historyNote || `Status updated to ${nextStatus}`,
      actorEmail: req.authUser!.email,
      createdAt: now,
    });
  }

  db.orders[idx] = {
    ...order,
    status: nextStatus,
    paymentStatus: nextStatus === 'REFUNDED' ? 'REFUNDED' : order.paymentStatus,
    trackingNumber,
    stockDeducted,
    statusHistory: nextHistory,
    updatedAt: now,
  };
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'UPDATE_ORDER_STATUS',
    module: 'orders',
    recordId: order.id,
    summary: `${order.orderNumber}: ${prevStatus} → ${nextStatus}`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ order: db.orders[idx] });
});

// ============================================================================
// ADMIN INQUIRIES & REVIEWS MODERATION
// ============================================================================
app.get('/api/admin/messages', requireAdmin, requirePermission('inquiries', 'view'), (_req, res) => {
  const db = readDb();
  res.json({ messages: db.contactMessages || [] });
});

app.put('/api/admin/messages/:id/read', requireAdmin, requirePermission('inquiries', 'edit'), (req, res) => {
  const db = readDb();
  const idx = db.contactMessages.findIndex((m) => m.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Message not found' });
    return;
  }
  const nextRead = req.body?.read !== undefined ? Boolean(req.body.read) : true;
  db.contactMessages[idx] = {
    ...db.contactMessages[idx],
    read: nextRead,
    inquiryStatus: nextRead ? (db.contactMessages[idx].inquiryStatus === 'New' ? 'Read' : db.contactMessages[idx].inquiryStatus) : 'New',
    updatedAt: new Date().toISOString(),
  };
  writeDb(db);
  res.json({ message: db.contactMessages[idx] });
});

app.put('/api/admin/messages/:id', requireAdmin, requirePermission('inquiries', 'edit'), (req: AuthRequest, res) => {
  const db = readDb();
  const idx = db.contactMessages.findIndex((m) => m.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Inquiry not found' });
    return;
  }
  const validStatuses: InquiryStatus[] = ['New', 'Read', 'In Progress', 'Replied', 'Closed'];
  const nextStatus =
    req.body?.inquiryStatus && validStatuses.includes(req.body.inquiryStatus)
      ? (req.body.inquiryStatus as InquiryStatus)
      : db.contactMessages[idx].inquiryStatus || 'Read';
  const adminReplyNote =
    typeof req.body?.adminReplyNote === 'string'
      ? req.body.adminReplyNote.trim()
      : db.contactMessages[idx].adminReplyNote || '';

  db.contactMessages[idx] = {
    ...db.contactMessages[idx],
    inquiryStatus: nextStatus,
    adminReplyNote,
    read: nextStatus !== 'New',
    updatedAt: new Date().toISOString(),
  };
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'UPDATE_INQUIRY',
    module: 'inquiries',
    recordId: db.contactMessages[idx].id,
    summary: `Inquiry from ${db.contactMessages[idx].name} set to ${nextStatus}`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ message: db.contactMessages[idx] });
});

app.delete('/api/admin/messages/:id', requireAdmin, requirePermission('inquiries', 'delete'), (req: AuthRequest, res) => {
  const db = readDb();
  const target = db.contactMessages.find((m) => m.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Message not found' });
    return;
  }
  db.contactMessages = db.contactMessages.filter((m) => m.id !== req.params.id);
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'DELETE_INQUIRY',
    module: 'inquiries',
    recordId: target.id,
    summary: `Deleted inquiry from ${target.name}`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ deleted: true });
});

app.get('/api/admin/reviews', requireAdmin, requirePermission('reviews', 'view'), (_req, res) => {
  const db = readDb();
  res.json({ reviews: db.reviews || [] });
});

app.put('/api/admin/reviews/:id/status', requireAdmin, requirePermission('reviews', 'publish'), (req: AuthRequest, res) => {
  const status = req.body?.status as ReviewStatus;
  if (!['Approved', 'Pending', 'Rejected', 'Hidden'].includes(status)) {
    res.status(400).json({ error: 'Invalid review status.' });
    return;
  }
  const db = readDb();
  const idx = db.reviews.findIndex((r) => r.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Review not found' });
    return;
  }
  db.reviews[idx] = {
    ...db.reviews[idx],
    status,
    moderatedBy: req.authUser!.email,
    moderatedAt: new Date().toISOString(),
  };
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'MODERATE_REVIEW',
    module: 'reviews',
    recordId: db.reviews[idx].id,
    summary: `Set review by ${db.reviews[idx].customerName} on ${db.reviews[idx].productName} to ${status}`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ review: db.reviews[idx] });
});

app.delete('/api/admin/reviews/:id', requireAdmin, requirePermission('reviews', 'delete'), (req: AuthRequest, res) => {
  const db = readDb();
  const target = db.reviews.find((r) => r.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Review not found' });
    return;
  }
  db.reviews = db.reviews.filter((r) => r.id !== req.params.id);
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'DELETE_REVIEW',
    module: 'reviews',
    recordId: target.id,
    summary: `Deleted review by ${target.customerName}`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ deleted: true });
});

// ============================================================================
// ADMIN CUSTOMERS & INVENTORY
// ============================================================================
app.get('/api/admin/customers', requireAdmin, requirePermission('customers', 'view'), (req, res) => {
  const db = readDb();
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'ALL';

  const customerMap = new Map<
    string,
    {
      key: string;
      id: string | null;
      name: string;
      email: string;
      phone: string;
      city: string;
      primaryAddress: string;
      registered: boolean;
      registeredAt: string | null;
      customerStatus: 'Active' | 'VIP' | 'Suspended';
      adminNotes: string;
      createdAt: string | null;
      orderCount: number;
      totalSpent: number;
      lastOrderAt: string | null;
      orders: Order[];
    }
  >();

  for (const user of db.users.filter((u) => u.role === 'customer')) {
    customerMap.set(user.email, {
      key: user.email,
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      city: user.addresses[0]?.city || '—',
      primaryAddress: user.addresses[0]?.address || '—',
      registered: true,
      registeredAt: user.createdAt,
      customerStatus: user.customerStatus || 'Active',
      adminNotes: user.adminNotes || '',
      createdAt: user.createdAt,
      orderCount: 0,
      totalSpent: 0,
      lastOrderAt: null,
      orders: [],
    });
  }

  for (const ord of db.orders) {
    const key = ord.customerEmail || ord.customerPhone;
    const existing = customerMap.get(key) || {
      key,
      id: ord.userId,
      name: ord.customerName,
      email: ord.customerEmail || 'Guest Checkout',
      phone: ord.customerPhone,
      city: ord.city,
      primaryAddress: ord.deliveryAddress || '—',
      registered: Boolean(ord.userId),
      registeredAt: ord.createdAt,
      customerStatus: 'Active' as const,
      adminNotes: '',
      createdAt: ord.createdAt,
      orderCount: 0,
      totalSpent: 0,
      lastOrderAt: null,
      orders: [],
    };
    if (existing.primaryAddress === '—' && ord.deliveryAddress) {
      existing.primaryAddress = ord.deliveryAddress;
    }
    if (existing.city === '—' && ord.city) {
      existing.city = ord.city;
    }
    existing.orderCount += 1;
    if (!['CANCELLED', 'RETURNED', 'REFUNDED'].includes(ord.status)) {
      existing.totalSpent += ord.totalAmount;
    }
    if (!existing.lastOrderAt || ord.createdAt > existing.lastOrderAt) {
      existing.lastOrderAt = ord.createdAt;
    }
    existing.orders.push(ord);
    customerMap.set(key, existing);
  }

  let customers = Array.from(customerMap.values()).sort((a, b) => b.totalSpent - a.totalSpent);
  if (statusFilter !== 'ALL') {
    customers = customers.filter((c) => c.customerStatus === statusFilter);
  }
  if (search) {
    customers = customers.filter(
      (c) =>
        c.name.toLowerCase().includes(search) ||
        c.email.toLowerCase().includes(search) ||
        c.phone.toLowerCase().includes(search) ||
        c.city.toLowerCase().includes(search),
    );
  }

  res.json({ customers });
});

app.put('/api/admin/customers/:id', requireAdmin, requirePermission('customers', 'edit'), (req: AuthRequest, res) => {
  const db = readDb();
  const idx = db.users.findIndex((u) => u.id === req.params.id && u.role === 'customer');
  if (idx === -1) {
    res.status(404).json({ error: 'Registered customer account not found.' });
    return;
  }
  const b = req.body || {};
  const validStatuses = ['Active', 'VIP', 'Suspended'];
  const current = db.users[idx];
  const nextStatus =
    b.customerStatus && validStatuses.includes(b.customerStatus)
      ? (b.customerStatus as 'Active' | 'VIP' | 'Suspended')
      : current.customerStatus || 'Active';

  db.users[idx] = {
    ...current,
    name: typeof b.name === 'string' && b.name.trim() ? b.name.trim() : current.name,
    phone: typeof b.phone === 'string' ? b.phone.trim() : current.phone,
    customerStatus: nextStatus,
    adminNotes: typeof b.adminNotes === 'string' ? b.adminNotes.trim() : current.adminNotes,
  };
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'UPDATE_CUSTOMER',
    module: 'customers',
    recordId: current.id,
    summary: `Updated profile/status (${nextStatus}) for customer ${db.users[idx].name}`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ customer: sanitizeUser(db.users[idx]) });
});

app.get('/api/admin/inventory', requireAdmin, requirePermission('inventory', 'view'), (_req, res) => {
  const db = readDb();
  res.json({
    products: db.products.map((p) => ({
      id: p.id,
      sku: p.sku,
      name: p.name,
      category: p.category,
      stockQuantity: p.stockQuantity,
      lowStockThreshold: p.lowStockThreshold,
      isPublished: p.isPublished,
      variants: p.variants || [],
      image: p.images[0] || '',
    })),
    logs: db.inventoryLogs.slice(0, 120),
  });
});

app.post('/api/admin/inventory/adjust', requireAdmin, requirePermission('inventory', 'edit'), (req: AuthRequest, res) => {
  const productId = typeof req.body?.productId === 'string' ? req.body.productId : '';
  const variantSku = typeof req.body?.variantSku === 'string' ? req.body.variantSku.trim() : '';
  const type = req.body?.type as 'STOCK_IN' | 'STOCK_OUT' | 'ADJUSTMENT';
  const quantity = Math.floor(Number(req.body?.quantity || 0));
  const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';

  if (!productId || quantity < 0 || (type !== 'ADJUSTMENT' && quantity <= 0) || !['STOCK_IN', 'STOCK_OUT', 'ADJUSTMENT'].includes(type)) {
    res.status(400).json({ error: 'Valid product, adjustment type, and quantity are required.' });
    return;
  }

  const db = readDb();
  const idx = db.products.findIndex((p) => p.id === productId);
  if (idx === -1) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }

  const prod = db.products[idx];
  const prev = prod.stockQuantity;
  let next = prev;
  let delta = 0;

  if (variantSku && prod.variants && prod.variants.length > 0) {
    const vIdx = prod.variants.findIndex((v) => v.sku === variantSku);
    if (vIdx === -1) {
      res.status(404).json({ error: 'Variant SKU not found.' });
      return;
    }
    const vPrev = prod.variants[vIdx].stockQuantity;
    let vNext = vPrev;
    if (type === 'STOCK_IN') vNext = vPrev + quantity;
    else if (type === 'STOCK_OUT') vNext = Math.max(0, vPrev - quantity);
    else vNext = quantity;
    prod.variants[vIdx].stockQuantity = vNext;
    next = prod.variants.reduce((sum, v) => sum + v.stockQuantity, 0);
    delta = next - prev;
  } else {
    if (type === 'STOCK_IN') {
      next = prev + quantity;
      delta = quantity;
    } else if (type === 'STOCK_OUT') {
      next = Math.max(0, prev - quantity);
      delta = next - prev;
    } else {
      next = quantity;
      delta = next - prev;
    }
  }

  const now = new Date().toISOString();
  db.products[idx] = {
    ...prod,
    stockQuantity: next,
    status: next <= 0 ? 'Out of Stock' : prod.status === 'Out of Stock' ? 'Active' : prod.status,
    updatedAt: now,
  };

  const log: InventoryLog = {
    id: createId('inv'),
    productId: prod.id,
    sku: prod.sku,
    variantSku: variantSku || undefined,
    productName: prod.name,
    type,
    quantityDelta: delta,
    previousStock: prev,
    newStock: next,
    note: note || `${type.replace('_', ' ')} recorded by admin`,
    actorEmail: req.authUser?.email || 'admin',
    createdAt: now,
  };
  db.inventoryLogs.unshift(log);
  getStockNotificationTriggers(db, db.products[idx], prev, next);
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: `INVENTORY_${type}`,
    module: 'inventory',
    recordId: prod.id,
    summary: `${prod.sku}${variantSku ? ` (${variantSku})` : ''}: ${prev} → ${next} (${log.note})`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ product: db.products[idx], log });
});

// ============================================================================
// MEDIA LIBRARY ENDPOINTS
// ============================================================================
app.get('/api/admin/media', requireAdmin, requirePermission('media', 'view'), (req, res) => {
  const db = readDb();
  const category = typeof req.query.category === 'string' ? req.query.category : 'all';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  let items = db.mediaLibrary.map((m) => ({
    ...m,
    usedBy: findMediaReferences(db, m.url),
  }));
  if (category && category !== 'all') {
    items = items.filter((m) => m.category === category);
  }
  if (search) {
    items = items.filter(
      (m) =>
        m.filename.toLowerCase().includes(search) ||
        (m.alt || '').toLowerCase().includes(search) ||
        m.url.toLowerCase().includes(search),
    );
  }
  res.json({ media: items });
});

app.post('/api/admin/media/upload', requireAdmin, requirePermission('media', 'create'), (req: AuthRequest, res) => {
  const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
  const category = (typeof req.body?.category === 'string' ? req.body.category : 'general') as MediaFile['category'];
  const alt = typeof req.body?.alt === 'string' ? req.body.alt.trim() : '';
  try {
    const saved = saveUploadedMediaDataUrl(dataUrl, { prefix: 'med', maxBytes: 15 * 1024 * 1024, allowVideo: true });
    const db = readDb();
    const item: MediaFile = {
      id: createId('med'),
      filename: saved.filename,
      url: saved.url,
      mimeType: saved.mimeType,
      category: saved.mimeType.startsWith('video/') ? 'video' : category,
      sizeBytes: saved.sizeBytes,
      alt: alt || saved.filename,
      createdAt: new Date().toISOString(),
    };
    db.mediaLibrary.unshift(item);
    recordActivity(db, {
      actorEmail: req.authUser!.email,
      actorRole: req.adminRoleName || 'Admin',
      action: 'UPLOAD_MEDIA_ASSET',
      module: 'media',
      recordId: item.id,
      summary: `Uploaded ${item.filename} (${category})`,
      result: 'SUCCESS',
    });
    writeDb(db);
    res.status(201).json({ media: item });
  } catch (err: unknown) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/admin/media/:id/replace', requireAdmin, requirePermission('media', 'edit'), (req: AuthRequest, res) => {
  const db = readDb();
  const idx = db.mediaLibrary.findIndex((m) => m.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Media asset not found' });
    return;
  }
  const current = db.mediaLibrary[idx];
  const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
  try {
    const saved = saveUploadedMediaDataUrl(dataUrl, { prefix: 'med', maxBytes: 15 * 1024 * 1024, allowVideo: true });
    const oldUrl = current.url;
    // Update URL references across DB seamlessly
    db.products.forEach((p) => {
      p.images = p.images.map((u) => (u === oldUrl ? saved.url : u));
      if (p.ogImage === oldUrl) p.ogImage = saved.url;
    });
    db.categories.forEach((c) => {
      if (c.imageUrl === oldUrl) c.imageUrl = saved.url;
    });
    (db.settings.heroSlides || []).forEach((s) => {
      if (s.imageUrl === oldUrl) s.imageUrl = saved.url;
    });
    (db.settings.homepageSections || []).forEach((s) => {
      if (s.imageUrl === oldUrl) s.imageUrl = saved.url;
    });
    if (db.settings.promoBanner?.imageUrl === oldUrl) db.settings.promoBanner.imageUrl = saved.url;
    if (db.settings.seo?.ogImage === oldUrl) db.settings.seo.ogImage = saved.url;

    deleteUploadedFileSafe(oldUrl);

    db.mediaLibrary[idx] = {
      ...current,
      filename: saved.filename,
      url: saved.url,
      mimeType: saved.mimeType,
      sizeBytes: saved.sizeBytes,
    };
    recordActivity(db, {
      actorEmail: req.authUser!.email,
      actorRole: req.adminRoleName || 'Admin',
      action: 'REPLACE_MEDIA_ASSET',
      module: 'media',
      recordId: current.id,
      summary: `Replaced ${current.filename} with ${saved.filename}`,
      result: 'SUCCESS',
    });
    writeDb(db);
    res.json({ media: db.mediaLibrary[idx] });
  } catch (err: unknown) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.delete('/api/admin/media/:id', requireAdmin, requirePermission('media', 'delete'), (req: AuthRequest, res) => {
  const db = readDb();
  const asset = db.mediaLibrary.find((m) => m.id === req.params.id);
  if (!asset) {
    res.status(404).json({ error: 'Media item not found' });
    return;
  }
  const inUseBy = findMediaReferences(db, asset.url);
  if (inUseBy.length > 0 && req.query.force !== 'true') {
    res.status(409).json({
      error: `This file is currently used in ${inUseBy.length} location(s). Confirm removal to proceed.`,
      inUseBy,
    });
    return;
  }

  deleteUploadedFileSafe(asset.url);
  db.mediaLibrary = db.mediaLibrary.filter((m) => m.id !== asset.id);
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'DELETE_MEDIA_ASSET',
    module: 'media',
    recordId: asset.id,
    summary: `Deleted media ${asset.filename}`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ deleted: true });
});

// ============================================================================
// WEBSITE PAGES CMS
// ============================================================================
app.get('/api/admin/pages', requireAdmin, requirePermission('pages', 'view'), (_req, res) => {
  const db = readDb();
  res.json({ pages: db.pages });
});

app.post('/api/admin/pages', requireAdmin, requirePermission('pages', 'create'), (req: AuthRequest, res) => {
  const b = req.body || {};
  const title = typeof b.title === 'string' ? b.title.trim() : '';
  const rawSlug = typeof b.slug === 'string' && b.slug.trim() ? b.slug : title;
  const slug = rawSlug.toLowerCase().trim().replace(/^\/+/, '').replace(/[^a-z0-9/-]+/g, '-');
  if (!title || !slug) {
    res.status(400).json({ error: 'Page title and slug are required.' });
    return;
  }
  const db = readDb();
  if (db.pages.some((p) => p.slug === slug)) {
    res.status(409).json({ error: `A page with slug "/${slug}" already exists.` });
    return;
  }
  const now = new Date().toISOString();
  const page: WebsitePage = {
    id: createId('page'),
    title,
    slug,
    kicker: typeof b.kicker === 'string' ? b.kicker.trim() : 'EHSAN COLLECTION',
    content: typeof b.content === 'string' ? b.content : '',
    sections: Array.isArray(b.sections) ? b.sections : [],
    status: b.status === 'Draft' ? 'Draft' : 'Published',
    isSystemDefault: false,
    seoTitle: typeof b.seoTitle === 'string' ? b.seoTitle.trim() : `${title} | EHSAN COLLECTION`,
    seoDescription: typeof b.seoDescription === 'string' ? b.seoDescription.trim() : '',
    createdAt: now,
    updatedAt: now,
  };
  db.pages.push(page);
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'CREATE_PAGE',
    module: 'pages',
    recordId: page.id,
    summary: `Created CMS page "${page.title}" (/${page.slug})`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.status(201).json({ page });
});

app.put('/api/admin/pages/:id', requireAdmin, requirePermission('pages', 'edit'), (req: AuthRequest, res) => {
  const db = readDb();
  const idx = db.pages.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Page not found' });
    return;
  }
  const current = db.pages[idx];
  const b = req.body || {};
  const nextSlug =
    !current.isSystemDefault && typeof b.slug === 'string' && b.slug.trim()
      ? b.slug.toLowerCase().trim().replace(/^\/+/, '').replace(/[^a-z0-9/-]+/g, '-')
      : current.slug;

  db.pages[idx] = {
    ...current,
    title: typeof b.title === 'string' && b.title.trim() ? b.title.trim() : current.title,
    slug: nextSlug,
    kicker: typeof b.kicker === 'string' ? b.kicker.trim() : current.kicker,
    content: typeof b.content === 'string' ? b.content : current.content,
    sections: Array.isArray(b.sections) ? b.sections : current.sections,
    status: b.status === 'Draft' || b.status === 'Published' ? b.status : current.status,
    seoTitle: typeof b.seoTitle === 'string' ? b.seoTitle.trim() : current.seoTitle,
    seoDescription: typeof b.seoDescription === 'string' ? b.seoDescription.trim() : current.seoDescription,
    updatedAt: new Date().toISOString(),
  };

  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'UPDATE_PAGE',
    module: 'pages',
    recordId: current.id,
    summary: `Updated CMS page "${db.pages[idx].title}"`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ page: db.pages[idx] });
});

app.delete('/api/admin/pages/:id', requireAdmin, requirePermission('pages', 'delete'), (req: AuthRequest, res) => {
  const db = readDb();
  const page = db.pages.find((p) => p.id === req.params.id);
  if (!page) {
    res.status(404).json({ error: 'Page not found' });
    return;
  }
  if (page.isSystemDefault) {
    res.status(400).json({ error: 'Core system policy/info pages cannot be deleted, though their content may be edited.' });
    return;
  }
  db.pages = db.pages.filter((p) => p.id !== page.id);
  const pageRoute = `/page/${page.slug}`;
  if (db.settings.headerConfig?.navItems) {
    db.settings.headerConfig.navItems = db.settings.headerConfig.navItems.filter(
      (n) => n.to !== pageRoute,
    );
  }
  if (db.settings.footerContent?.quickLinks) {
    db.settings.footerContent.quickLinks = db.settings.footerContent.quickLinks.filter(
      (l) => l.to !== pageRoute,
    );
  }
  if (db.settings.footerContent?.infoLinks) {
    db.settings.footerContent.infoLinks = db.settings.footerContent.infoLinks.filter(
      (l) => l.to !== pageRoute,
    );
  }
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'DELETE_PAGE',
    module: 'pages',
    recordId: page.id,
    summary: `Permanently deleted custom page "${page.title}"`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ deleted: true });
});

// ============================================================================
// MARKETING & COUPONS
// ============================================================================
app.get('/api/admin/coupons', requireAdmin, requirePermission('coupons', 'view'), (_req, res) => {
  const db = readDb();
  res.json({ coupons: db.coupons });
});

app.post('/api/admin/coupons', requireAdmin, requirePermission('coupons', 'create'), (req: AuthRequest, res) => {
  const b = req.body || {};
  const code = typeof b.code === 'string' ? b.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') : '';
  const discountValue = Number(b.discountValue || 0);
  if (!code || discountValue <= 0) {
    res.status(400).json({ error: 'Valid coupon code and positive discount value are required.' });
    return;
  }
  const db = readDb();
  if (db.coupons.some((c) => c.code === code)) {
    res.status(409).json({ error: `Coupon code "${code}" already exists.` });
    return;
  }
  const now = new Date().toISOString();
  const coupon: Coupon = {
    id: createId('cpn'),
    code,
    description: typeof b.description === 'string' ? b.description.trim() : '',
    discountType: b.discountType === 'fixed' ? 'fixed' : 'percentage',
    discountValue,
    maxDiscountAmount: b.maxDiscountAmount ? Math.max(1, Number(b.maxDiscountAmount)) : null,
    minOrderValue: Math.max(0, Number(b.minOrderValue || 0)),
    maxUses: b.maxUses ? Math.max(1, Math.floor(Number(b.maxUses))) : null,
    usedCount: 0,
    expiresAt: typeof b.expiresAt === 'string' && b.expiresAt ? b.expiresAt : null,
    isActive: b.isActive !== false,
    applicableProductIds: Array.isArray(b.applicableProductIds) ? b.applicableProductIds : [],
    applicableCategories: Array.isArray(b.applicableCategories) ? b.applicableCategories : [],
    createdAt: now,
    updatedAt: now,
  };
  db.coupons.unshift(coupon);
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'CREATE_COUPON',
    module: 'coupons',
    recordId: coupon.id,
    summary: `Created coupon ${coupon.code} (${coupon.discountType === 'percentage' ? `${coupon.discountValue}%` : `PKR ${coupon.discountValue}`})`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.status(201).json({ coupon });
});

app.put('/api/admin/coupons/:id', requireAdmin, requirePermission('coupons', 'edit'), (req: AuthRequest, res) => {
  const db = readDb();
  const idx = db.coupons.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Coupon not found' });
    return;
  }
  const current = db.coupons[idx];
  const b = req.body || {};
  db.coupons[idx] = {
    ...current,
    code: typeof b.code === 'string' && b.code.trim() ? b.code.trim().toUpperCase() : current.code,
    description: typeof b.description === 'string' ? b.description.trim() : current.description,
    discountType: b.discountType === 'fixed' || b.discountType === 'percentage' ? b.discountType : current.discountType,
    discountValue: b.discountValue !== undefined ? Number(b.discountValue) : current.discountValue,
    maxDiscountAmount:
      b.maxDiscountAmount !== undefined
        ? b.maxDiscountAmount
          ? Math.max(1, Number(b.maxDiscountAmount))
          : null
        : (current.maxDiscountAmount ?? null),
    minOrderValue: b.minOrderValue !== undefined ? Number(b.minOrderValue) : current.minOrderValue,
    maxUses: b.maxUses !== undefined ? (b.maxUses ? Number(b.maxUses) : null) : current.maxUses,
    expiresAt: b.expiresAt !== undefined ? (b.expiresAt || null) : current.expiresAt,
    isActive: b.isActive !== undefined ? Boolean(b.isActive) : current.isActive,
    applicableProductIds: Array.isArray(b.applicableProductIds) ? b.applicableProductIds : current.applicableProductIds,
    applicableCategories: Array.isArray(b.applicableCategories) ? b.applicableCategories : current.applicableCategories,
    updatedAt: new Date().toISOString(),
  };
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'UPDATE_COUPON',
    module: 'coupons',
    recordId: current.id,
    summary: `Updated coupon ${db.coupons[idx].code}`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ coupon: db.coupons[idx] });
});

app.delete('/api/admin/coupons/:id', requireAdmin, requirePermission('coupons', 'delete'), (req: AuthRequest, res) => {
  const db = readDb();
  const target = db.coupons.find((c) => c.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Coupon not found' });
    return;
  }
  db.coupons = db.coupons.filter((c) => c.id !== target.id);
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'DELETE_COUPON',
    module: 'coupons',
    recordId: target.id,
    summary: `Deleted coupon ${target.code}`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ deleted: true });
});

// ============================================================================
// ADMIN HOMEPAGE BUILDER, SEO & STORE SETTINGS
// ============================================================================
app.get('/api/admin/settings', requireAdmin, (_req, res) => {
  const db = readDb();
  res.json({ settings: db.settings });
});

app.put('/api/admin/homepage', requireAdmin, requirePermission('homepage', 'edit'), (req: AuthRequest, res) => {
  const db = readDb();
  const b = req.body || {};
  if (Array.isArray(b.heroSlides)) {
    db.settings.heroSlides = b.heroSlides;
  }
  if (Array.isArray(b.homepageSections)) {
    db.settings.homepageSections = b.homepageSections;
  }
  if (b.promoBanner) {
    db.settings.promoBanner = { ...db.settings.promoBanner, ...b.promoBanner };
  }
  if (b.heroBanner) {
    db.settings.heroBanner = { ...db.settings.heroBanner, ...b.heroBanner };
  }
  if (typeof b.homepageBackground === 'string') {
    db.settings.homepageBackground = b.homepageBackground.trim() || '#FFFFFF';
  }
  if (typeof b.footerBackground === 'string') {
    db.settings.footerBackground = b.footerBackground.trim();
  }
  if (b.footerContent) {
    db.settings.footerContent = { ...db.settings.footerContent, ...b.footerContent };
  }
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'PUBLISH_HOMEPAGE_LAYOUT',
    module: 'homepage',
    summary: 'Updated homepage hero slides, section layout, and visual theme',
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ settings: db.settings });
});

app.put('/api/admin/seo', requireAdmin, requirePermission('seo', 'edit'), (req: AuthRequest, res) => {
  const db = readDb();
  const incoming = req.body || {};
  db.settings.seo = {
    homeTitle: db.settings.seo?.homeTitle || '',
    homeDescription: db.settings.seo?.homeDescription || '',
    ogImage: db.settings.seo?.ogImage || '',
    canonicalBaseUrl: db.settings.seo?.canonicalBaseUrl || '',
    robotsIndex: db.settings.seo?.robotsIndex !== false,
    robotsFollow: db.settings.seo?.robotsFollow !== false,
    robotsCustom: db.settings.seo?.robotsCustom || '',
    ...incoming,
  };
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'UPDATE_SEO_SETTINGS',
    module: 'seo',
    summary: 'Updated global SEO, OpenGraph, canonical & robots settings',
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ seo: db.settings.seo });
});

app.put('/api/admin/settings', requireAdmin, requirePermission('settings', 'manageSettings'), (req: AuthRequest, res) => {
  const db = readDb();
  const incoming = (req.body || {}) as Partial<StoreSettings>;
  const nextShippingConfig = incoming.shippingConfig
    ? {
        ...db.settings.shippingConfig!,
        ...incoming.shippingConfig,
        deliveryLocations: Array.isArray(incoming.shippingConfig.deliveryLocations)
          ? incoming.shippingConfig.deliveryLocations
          : db.settings.shippingConfig?.deliveryLocations || [],
        enabledOrderStatuses: Array.isArray(incoming.shippingConfig.enabledOrderStatuses)
          ? incoming.shippingConfig.enabledOrderStatuses
          : db.settings.shippingConfig?.enabledOrderStatuses || [],
      }
    : db.settings.shippingConfig;

  db.settings = {
    ...db.settings,
    ...incoming,
    socialLinks: {
      ...db.settings.socialLinks,
      ...(incoming.socialLinks || {}),
    },
    heroBanner: {
      ...db.settings.heroBanner,
      ...(incoming.heroBanner || {}),
    },
    promoBanner: {
      ...db.settings.promoBanner,
      ...(incoming.promoBanner || {}),
    },
    footerContent: {
      ...db.settings.footerContent,
      ...(incoming.footerContent || {}),
      quickLinks: Array.isArray(incoming.footerContent?.quickLinks)
        ? incoming.footerContent.quickLinks
        : db.settings.footerContent.quickLinks,
      infoLinks: Array.isArray(incoming.footerContent?.infoLinks)
        ? incoming.footerContent.infoLinks
        : db.settings.footerContent.infoLinks,
    },
    aboutContent: {
      ...db.settings.aboutContent,
      ...(incoming.aboutContent || {}),
    },
    shippingPolicy: {
      ...db.settings.shippingPolicy,
      ...(incoming.shippingPolicy || {}),
    },
    returnPolicy: {
      ...db.settings.returnPolicy,
      ...(incoming.returnPolicy || {}),
    },
    privacyPolicy: {
      ...db.settings.privacyPolicy,
      ...(incoming.privacyPolicy || {}),
    },
    termsPolicy: {
      ...db.settings.termsPolicy,
      ...(incoming.termsPolicy || {}),
    },
    brandColors: incoming.brandColors
      ? { ...db.settings.brandColors!, ...incoming.brandColors }
      : db.settings.brandColors,
    typography: incoming.typography
      ? { ...db.settings.typography!, ...incoming.typography }
      : db.settings.typography,
    headerConfig: incoming.headerConfig
      ? {
          ...db.settings.headerConfig!,
          ...incoming.headerConfig,
          navItems: Array.isArray(incoming.headerConfig.navItems)
            ? incoming.headerConfig.navItems
            : db.settings.headerConfig?.navItems || [],
        }
      : db.settings.headerConfig,
    collections: Array.isArray(incoming.collections)
      ? incoming.collections
      : db.settings.collections,
    shippingConfig: nextShippingConfig,
    deliveryCharges:
      incoming.shippingConfig?.deliveryCharges ??
      incoming.deliveryCharges ??
      db.settings.deliveryCharges,
    freeDeliveryThreshold:
      incoming.shippingConfig?.freeDeliveryThreshold ??
      incoming.freeDeliveryThreshold ??
      db.settings.freeDeliveryThreshold,
    manualPaymentOptions: Array.isArray(incoming.manualPaymentOptions)
      ? incoming.manualPaymentOptions
      : db.settings.manualPaymentOptions,
    faqItems: Array.isArray(incoming.faqItems)
      ? incoming.faqItems
      : db.settings.faqItems,
    heroSlides: Array.isArray(incoming.heroSlides)
      ? incoming.heroSlides
      : db.settings.heroSlides,
    homepageSections: Array.isArray(incoming.homepageSections)
      ? incoming.homepageSections
      : db.settings.homepageSections,
    seo: incoming.seo ? { ...db.settings.seo, ...incoming.seo } : db.settings.seo,
    security: incoming.security ? { ...db.settings.security, ...incoming.security } : db.settings.security,
    notificationPrefs: incoming.notificationPrefs
      ? { ...db.settings.notificationPrefs, ...incoming.notificationPrefs }
      : db.settings.notificationPrefs,
  };

  if (incoming.shippingPolicy || incoming.returnPolicy || incoming.privacyPolicy || incoming.termsPolicy || incoming.aboutContent) {
    for (const pg of db.pages) {
      if (pg.slug === 'policy/shipping' && incoming.shippingPolicy) {
        pg.content = db.settings.shippingPolicy.orderProcessing;
        pg.sections = [
          { heading: 'Order Processing', body: db.settings.shippingPolicy.orderProcessing },
          { heading: 'Shipping Information', body: db.settings.shippingPolicy.shippingInformation },
          { heading: 'Delivery Areas', body: db.settings.shippingPolicy.deliveryAreas },
          { heading: 'Estimated Delivery Time', body: db.settings.shippingPolicy.estimatedDeliveryTime },
          { heading: 'Tracking Information', body: db.settings.shippingPolicy.trackingInformation },
          { heading: 'Delayed Orders', body: db.settings.shippingPolicy.delayedOrders },
        ];
        pg.updatedAt = pg.createdAt;
      } else if (pg.slug === 'policy/returns' && incoming.returnPolicy) {
        pg.content = db.settings.returnPolicy.returnEligibility;
        pg.sections = [
          { heading: 'Return Eligibility', body: db.settings.returnPolicy.returnEligibility },
          { heading: 'Exchange Conditions', body: db.settings.returnPolicy.exchangeConditions },
          { heading: 'Damaged Products', body: db.settings.returnPolicy.damagedProducts },
          { heading: 'Incorrect Products', body: db.settings.returnPolicy.incorrectProducts },
          { heading: 'Refund Process', body: db.settings.returnPolicy.refundProcess },
        ];
        pg.updatedAt = pg.createdAt;
      } else if (pg.slug === 'policy/privacy' && incoming.privacyPolicy) {
        pg.content = db.settings.privacyPolicy.informationCollection;
        pg.sections = [
          { heading: 'Customer Information Collection', body: db.settings.privacyPolicy.informationCollection },
          { heading: 'Data Usage', body: db.settings.privacyPolicy.dataUsage },
          { heading: 'Data Protection', body: db.settings.privacyPolicy.dataProtection },
          { heading: 'Customer Privacy Rights', body: db.settings.privacyPolicy.customerRights },
        ];
        pg.updatedAt = pg.createdAt;
      } else if (pg.slug === 'policy/terms' && incoming.termsPolicy) {
        pg.content = db.settings.termsPolicy.websiteUsage;
        pg.sections = [
          { heading: 'Website Usage', body: db.settings.termsPolicy.websiteUsage },
          { heading: 'Pricing & Orders', body: db.settings.termsPolicy.orders },
          { heading: 'Cash on Delivery', body: db.settings.termsPolicy.cashOnDelivery },
          { heading: 'Cancellations', body: db.settings.termsPolicy.cancellations },
        ];
        pg.updatedAt = pg.createdAt;
      } else if (pg.slug === 'about' && incoming.aboutContent) {
        pg.content = db.settings.aboutContent.brandIntroduction;
        pg.sections = [
          { heading: 'Our Story', body: db.settings.aboutContent.ourStory },
          { heading: 'Our Mission', body: db.settings.aboutContent.ourMission },
          { heading: 'Our Vision', body: db.settings.aboutContent.ourVision },
        ];
        pg.updatedAt = pg.createdAt;
      }
    }
  }

  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'UPDATE_STORE_SETTINGS',
    module: 'settings',
    summary: 'Saved Store Settings configuration',
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ settings: db.settings });
});

// ============================================================================
// ADMIN USERS & ROLE PERMISSIONS (RBAC)
// ============================================================================
app.get('/api/admin/roles', requireAdmin, (_req, res) => {
  const db = readDb();
  res.json({
    roles: ADMIN_ROLES,
    modules: PERMISSION_MODULES,
    actions: PERMISSION_ACTIONS,
    defaultRolePermissions: DEFAULT_ROLE_PERMISSIONS,
    rolePermissionsOverrides: db.settings.rolePermissionsOverrides || {},
  });
});

app.put('/api/admin/roles/:roleName', requireAdmin, requireSuperAdmin, (req: AuthRequest, res) => {
  const roleName = decodeURIComponent(String(req.params.roleName || '')) as AdminRoleName;
  if (!ADMIN_ROLES.includes(roleName)) {
    res.status(404).json({ error: 'Unknown role name.' });
    return;
  }
  if (roleName === 'Super Admin') {
    res.status(400).json({ error: 'Super Admin retains unrestricted permissions and cannot be downgraded.' });
    return;
  }
  const incoming = req.body?.permissions as Partial<AdminPermissionMatrix> | undefined;
  if (!incoming || typeof incoming !== 'object') {
    res.status(400).json({ error: 'Valid permissions object is required.' });
    return;
  }

  const sanitized: Partial<AdminPermissionMatrix> = {};
  for (const mod of PERMISSION_MODULES) {
    if (Array.isArray(incoming[mod])) {
      sanitized[mod as PermissionModule] = incoming[mod]!.filter((act): act is PermissionAction =>
        PERMISSION_ACTIONS.includes(act as PermissionAction),
      );
    }
  }

  const db = readDb();
  db.settings.rolePermissionsOverrides = {
    ...(db.settings.rolePermissionsOverrides || {}),
    [roleName]: sanitized,
  };
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'UPDATE_ROLE_PERMISSIONS',
    module: 'users',
    recordId: roleName,
    summary: `Updated permission template for role "${roleName}"`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({
    roleName,
    rolePermissionsOverrides: db.settings.rolePermissionsOverrides,
  });
});

app.get('/api/admin/users', requireAdmin, requirePermission('users', 'view'), (_req, res) => {
  const db = readDb();
  const admins = db.users
    .filter((u) => u.role === 'admin')
    .map((u) => ({
      ...sanitizeUser(u),
      adminRole: u.adminRole || 'Super Admin',
      effectivePermissions: resolveEffectivePermissions(u.adminRole || 'Super Admin', u.permissions),
    }));
  res.json({ users: admins });
});

app.post('/api/admin/users', requireAdmin, requirePermission('users', 'create'), (_req: AuthRequest, res) => {
  res.status(403).json({
    error: 'Single Owner policy enforced: creating additional administrator accounts is prohibited.',
  });
});

app.post('/api/admin/users-disabled-legacy', requireAdmin, requirePermission('users', 'create'), (req: AuthRequest, res) => {
  const b = req.body || {};
  const name = typeof b.name === 'string' ? b.name.trim() : '';
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
  const phone = typeof b.phone === 'string' ? b.phone.trim() : '';
  const password = typeof b.password === 'string' ? b.password : '';
  const adminRole: AdminRoleName = ADMIN_ROLES.includes(b.adminRole) ? b.adminRole : 'Store Manager';

  if (adminRole === 'Super Admin' && req.adminRoleName !== 'Super Admin') {
    res.status(403).json({ error: 'Only a Super Admin can create another Super Admin.' });
    return;
  }
  if (!name || !isValidEmail(email) || password.length < 8) {
    res.status(400).json({ error: 'Name, valid email, and password (min 8 characters) are required.' });
    return;
  }

  const db = readDb();
  if (db.users.some((u) => u.email === email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const newUser: StoredUser = {
    id: createId('adm'),
    name,
    email,
    phone,
    role: 'admin',
    adminRole,
    permissions: b.permissions || undefined,
    isActive: b.isActive !== false,
    addresses: [],
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };

  db.users.push(newUser);
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'CREATE_ADMIN_USER',
    module: 'users',
    recordId: newUser.id,
    summary: `Created staff account ${newUser.email} with role ${adminRole}`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.status(201).json({
    user: {
      ...sanitizeUser(newUser),
      effectivePermissions: resolveEffectivePermissions(adminRole, newUser.permissions),
    },
  });
});

app.put('/api/admin/users/:id', requireAdmin, requirePermission('users', 'edit'), (req: AuthRequest, res) => {
  const db = readDb();
  const idx = db.users.findIndex((u) => u.id === req.params.id && u.role === 'admin');
  if (idx === -1) {
    res.status(404).json({ error: 'Admin user not found' });
    return;
  }
  const target = db.users[idx];
  const b = req.body || {};
  const currentRole: AdminRoleName = target.adminRole || 'Super Admin';
  const nextRole: AdminRoleName = b.adminRole && ADMIN_ROLES.includes(b.adminRole) ? b.adminRole : currentRole;
  const nextActive = b.isActive !== undefined ? Boolean(b.isActive) : target.isActive !== false;

  if (nextRole === 'Super Admin' && req.adminRoleName !== 'Super Admin') {
    res.status(403).json({ error: 'Only a Super Admin can assign Super Admin role.' });
    return;
  }

  const activeSuperAdmins = db.users.filter(
    (u) => u.role === 'admin' && (u.adminRole || 'Super Admin') === 'Super Admin' && u.isActive !== false,
  );
  if (
    currentRole === 'Super Admin' &&
    (nextRole !== 'Super Admin' || !nextActive) &&
    activeSuperAdmins.length <= 1
  ) {
    res.status(400).json({ error: 'Cannot demote or deactivate the sole active Super Admin.' });
    return;
  }

  const nextPasswordHash =
    typeof b.password === 'string' && b.password.length >= 8
      ? hashPassword(b.password)
      : target.passwordHash;

  db.users[idx] = {
    ...target,
    name: typeof b.name === 'string' && b.name.trim() ? b.name.trim() : target.name,
    phone: typeof b.phone === 'string' ? b.phone.trim() : target.phone,
    adminRole: nextRole,
    permissions: b.permissions !== undefined ? b.permissions : target.permissions,
    isActive: nextActive,
    passwordHash: nextPasswordHash,
  };

  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'UPDATE_ADMIN_USER',
    module: 'users',
    recordId: target.id,
    summary: `Updated staff account ${target.email} (${nextRole}, active=${nextActive})`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({
    user: {
      ...sanitizeUser(db.users[idx]),
      effectivePermissions: resolveEffectivePermissions(nextRole, db.users[idx].permissions),
    },
  });
});

app.delete('/api/admin/users/:id', requireAdmin, requirePermission('users', 'delete'), (req: AuthRequest, res) => {
  const db = readDb();
  const target = db.users.find((u) => u.id === req.params.id && u.role === 'admin');
  if (!target) {
    res.status(404).json({ error: 'Admin user not found' });
    return;
  }
  if (target.id === req.authUser?.sub) {
    res.status(400).json({ error: 'You cannot delete your own active session account.' });
    return;
  }
  const activeSuperAdmins = db.users.filter(
    (u) => u.role === 'admin' && (u.adminRole || 'Super Admin') === 'Super Admin' && u.isActive !== false,
  );
  if ((target.adminRole || 'Super Admin') === 'Super Admin' && activeSuperAdmins.length <= 1) {
    res.status(400).json({ error: 'Cannot delete the sole remaining Super Admin.' });
    return;
  }
  db.users = db.users.filter((u) => u.id !== target.id);
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'DELETE_ADMIN_USER',
    module: 'users',
    recordId: target.id,
    summary: `Removed staff account ${target.email}`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ deleted: true });
});

// ============================================================================
// NOTIFICATION CENTER, ACTIVITY LOGS, SECURITY CENTER & BACKUP/RESTORE
// ============================================================================
app.get('/api/admin/notifications', requireAdmin, requirePermission('notifications', 'view'), (_req, res) => {
  const db = readDb();
  const unreadCount = db.notifications.filter((n) => !n.read).length;
  res.json({
    notifications: db.notifications,
    unreadCount,
    prefs: db.settings.notificationPrefs,
  });
});

app.put('/api/admin/notifications/prefs', requireAdmin, requirePermission('notifications', 'edit'), (req: AuthRequest, res) => {
  const db = readDb();
  db.settings.notificationPrefs = {
    onNewOrder: true,
    onNewCustomer: true,
    onNewInquiry: true,
    onLowStock: true,
    onNewReview: true,
    onSecurityEvent: true,
    ...(db.settings.notificationPrefs || {}),
    ...(req.body || {}),
  };
  writeDb(db);
  res.json({ prefs: db.settings.notificationPrefs });
});

app.post('/api/admin/notifications/read-all', requireAdmin, requirePermission('notifications', 'edit'), (_req, res) => {
  const db = readDb();
  db.notifications = db.notifications.map((n) => ({ ...n, read: true }));
  writeDb(db);
  res.json({ unreadCount: 0 });
});

app.put('/api/admin/notifications/:id/read', requireAdmin, requirePermission('notifications', 'edit'), (req, res) => {
  const db = readDb();
  const idx = db.notifications.findIndex((n) => n.id === req.params.id);
  if (idx !== -1) {
    db.notifications[idx].read = req.body?.read !== undefined ? Boolean(req.body.read) : true;
    writeDb(db);
  }
  res.json({ unreadCount: db.notifications.filter((n) => !n.read).length });
});

app.delete('/api/admin/notifications', requireAdmin, requirePermission('notifications', 'edit'), (req, res) => {
  const db = readDb();
  const scope = req.query.scope === 'read' ? 'read' : 'all';
  db.notifications = scope === 'read' ? db.notifications.filter((n) => !n.read) : [];
  writeDb(db);
  res.json({ remaining: db.notifications.length });
});

app.get('/api/admin/activity-logs', requireAdmin, requirePermission('logs', 'view'), (req, res) => {
  const db = readDb();
  const mod = typeof req.query.module === 'string' ? req.query.module : 'all';
  const resultFilter = typeof req.query.result === 'string' ? req.query.result : 'all';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  let logs = [...db.activityLogs];
  if (mod && mod !== 'all') {
    logs = logs.filter((l) => l.module === mod);
  }
  if (resultFilter && resultFilter !== 'all') {
    logs = logs.filter((l) => l.result === resultFilter);
  }
  if (search) {
    logs = logs.filter(
      (l) =>
        l.actorEmail.toLowerCase().includes(search) ||
        l.action.toLowerCase().includes(search) ||
        l.summary.toLowerCase().includes(search),
    );
  }
  res.json({ logs });
});

app.get('/api/admin/security', requireAdmin, requirePermission('security', 'view'), (req: AuthRequest, res) => {
  const db = readDb();
  const owner = db.users.find((u) => u.role === 'admin');
  const lastSuccessfulLogin = db.loginHistory.find((h) => h.status === 'SUCCESS') || null;
  const securityActivities = db.activityLogs.filter((l) => l.module === 'security').slice(0, 40);
  res.json({
    owner: owner ? sanitizeUser(owner) : null,
    hasRecoveryKey: Boolean(owner?.recoveryKeyHash),
    lastSuccessfulLogin,
    securityActivities,
    loginHistory: db.loginHistory.slice(0, 150),
    security: db.settings.security,
    activeAdmins: db.users.filter((u) => u.role === 'admin' && u.isActive !== false).length,
    roles: ADMIN_ROLES,
    sessionInfo: {
      issuedAt: req.authUser?.iat ? new Date(req.authUser.iat * 1000).toISOString() : null,
      expiresAt: req.authUser?.exp ? new Date(req.authUser.exp * 1000).toISOString() : null,
      idleTimeoutMinutes: 15,
      serverIdleTimeoutMinutes: Math.round(ADMIN_IDLE_TIMEOUT_MS / 60000),
      tokenVersion: owner?.tokenVersion ?? 1,
    },
  });
});

app.put('/api/admin/security', requireAdmin, requirePermission('security', 'manageSettings'), (req: AuthRequest, res) => {
  const db = readDb();
  const b = req.body || {};
  db.settings.security = {
    sessionTtlHours: Math.min(720, Math.max(1, Number(b.sessionTtlHours || 168))),
    maxFailedLogins: Math.min(20, Math.max(3, Number(b.maxFailedLogins || 5))),
    lockoutMinutes: Math.min(120, Math.max(1, Number(b.lockoutMinutes || 15))),
    requireStrongPasswords: b.requireStrongPasswords !== false,
  };
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'UPDATE_SECURITY_POLICY',
    module: 'security',
    summary: `Updated session TTL (${db.settings.security.sessionTtlHours}h) & lockout rules`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ security: db.settings.security });
});

app.get('/api/admin/backups', requireAdmin, requirePermission('backups', 'view'), (_req, res) => {
  const db = readDb();
  res.json({ backups: db.backups });
});

app.post('/api/admin/backups', requireAdmin, requirePermission('backups', 'create'), (req: AuthRequest, res) => {
  const db = readDb();
  const record = createBackupSnapshot(db, req.authUser!.email, 'manual');
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'CREATE_BACKUP',
    module: 'backups',
    recordId: record.id,
    summary: `Generated full snapshot ${record.filename}`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.status(201).json({ backup: record });
});

app.post('/api/admin/backups/:id/verify', requireAdmin, requirePermission('backups', 'view'), (req: AuthRequest, res) => {
  const db = readDb();
  const idx = db.backups.findIndex((b) => b.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Backup record not found' });
    return;
  }
  const result = verifyBackupFile(db.backups[idx]);
  if (!result.valid) {
    db.backups[idx].status = 'FAILED';
    writeDb(db);
    res.status(400).json({ valid: false, error: result.error });
    return;
  }
  db.backups[idx].status = 'VERIFIED';
  recordActivity(db, {
    actorEmail: req.authUser!.email,
    actorRole: req.adminRoleName || 'Admin',
    action: 'VERIFY_BACKUP',
    module: 'backups',
    recordId: db.backups[idx].id,
    summary: `Verified SHA-256 integrity of ${db.backups[idx].filename}`,
    result: 'SUCCESS',
  });
  writeDb(db);
  res.json({ valid: true, backup: db.backups[idx] });
});

app.get('/api/admin/backups/:id/download', requireAdmin, requirePermission('backups', 'export'), (req, res) => {
  const db = readDb();
  const record = db.backups.find((b) => b.id === req.params.id);
  if (!record) {
    res.status(404).json({ error: 'Backup not found' });
    return;
  }
  const targetPath = path.resolve(BACKUPS_DIR, path.basename(record.filename));
  if (!targetPath.startsWith(BACKUPS_DIR + path.sep) || !fs.existsSync(targetPath)) {
    res.status(404).json({ error: 'Backup file missing from server storage.' });
    return;
  }
  res.download(targetPath, record.filename);
});

app.post('/api/admin/backups/:id/restore', requireAdmin, requireSuperAdmin, (req: AuthRequest, res) => {
  try {
    const safetyRecord = restoreBackupSnapshot(req.params.id, req.authUser!.email);
    res.json({
      restored: true,
      safetyBackup: safetyRecord,
      message: 'Database restored cleanly. Pre-restore safety snapshot was created.',
    });
  } catch (err: unknown) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// ============================================================================
// API 404 CATCH-ALL (PREVENT FALLTHROUGH TO SPA HTML)
// ============================================================================
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (req.path.startsWith('/api')) {
    console.error('[API Error]', req.method, req.path, err);
    if (!res.headersSent) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Database or server write failed.',
      });
    }
    return;
  }
  next(err);
});

// ============================================================================
// VITE DEV SERVER / PRODUCTION STATIC DIST FALLBACK
// ============================================================================
async function startServer(): Promise<void> {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EHSAN COLLECTION running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
