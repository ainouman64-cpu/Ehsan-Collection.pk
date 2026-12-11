import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ActivityLog,
  AdminNotification,
  BackupRecord,
  BrandColors,
  Category,
  CollectionConfig,
  ContactMessage,
  Coupon,
  CustomerAddress,
  HeaderConfig,
  HeroSlide,
  HomepageSectionConfig,
  InventoryLog,
  LoginAttemptRecord,
  MediaFile,
  Order,
  Product,
  PublicUser,
  Review,
  ShippingConfig,
  StoreSettings,
  TypographySettings,
  UserRole,
  WebsitePage,
} from '../src/types.ts';

export const dbEvents = new EventEmitter();
dbEvents.setMaxListeners(100);

export interface StoredUser extends PublicUser {
  passwordHash: string;
  recoveryKeyHash?: string;
  tokenVersion?: number;
  mustChangeAccessCode?: boolean;
}

export interface DatabaseState {
  dbInitialized?: boolean;
  dataVersion?: number;
  users: StoredUser[];
  categories: Category[];
  products: Product[];
  orders: Order[];
  inventoryLogs: InventoryLog[];
  wishlists: Record<string, string[]>;
  reviews: Review[];
  newsletter: { id: string; email: string; createdAt: string }[];
  contactMessages: ContactMessage[];
  coupons: Coupon[];
  pages: WebsitePage[];
  mediaLibrary: MediaFile[];
  notifications: AdminNotification[];
  activityLogs: ActivityLog[];
  loginHistory: LoginAttemptRecord[];
  backups: BackupRecord[];
  settings: StoreSettings;
  orderSequence: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'ehsan-db.json');
export const BACKUPS_DIR = path.resolve(DATA_DIR, 'backups');
export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

function ensureDirs(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86400000).toISOString();
}

function createDefaultCategories(): Category[] {
  const now = new Date().toISOString();
  const defs: { name: string; gender: 'men' | 'women'; description: string; imageUrl: string }[] = [
    {
      name: "Men's Unstitched Suits",
      gender: 'men',
      description: 'Long-staple Egyptian Giza cottons and seasonal unstitched suiting.',
      imageUrl: '/src/assets/images/men_ivory_kurta_1794846849691.jpg',
    },
    {
      name: "Men's Stitched Clothing",
      gender: 'men',
      description: 'Precision ready-to-wear stitched shalwar kameez sets.',
      imageUrl: '/src/assets/images/men_ivory_kurta_1794846849691.jpg',
    },
    {
      name: "Men's Casual Wear",
      gender: 'men',
      description: 'Everyday textured slub cotton kurtas crafted for breathability.',
      imageUrl: '/src/assets/images/men_charcoal_kurta_1794846851424.jpg',
    },
    {
      name: "Men's Formal Wear",
      gender: 'men',
      description: 'Raw silk Prince coats, sherwanis, and ceremonial tailoring.',
      imageUrl: '/src/assets/images/men_emerald_coat_1794846850512.jpg',
    },
    {
      name: "Men's Premium Collection",
      gender: 'men',
      description: 'Heirloom boski silk paired with woven jamawar waistcoats.',
      imageUrl: '/src/assets/images/men_boski_waistcoat_1794846851748.jpg',
    },
    {
      name: "Women's Unstitched Suits",
      gender: 'women',
      description: 'Three-piece Swiss voile lawn and embroidered chiffon ensembles.',
      imageUrl: '/src/assets/images/women_ivory_lawn_1794846852101.jpg',
    },
    {
      name: "Women's Stitched Suits",
      gender: 'women',
      description: 'Tailored velvet and pashmina shawl winter ensembles.',
      imageUrl: '/src/assets/images/women_velvet_shawl_1794846853718.jpg',
    },
    {
      name: "Women's Casual Wear",
      gender: 'women',
      description: 'Refined daytime cambric and tonal botanical pret.',
      imageUrl: '/src/assets/images/women_ivory_lawn_1794846852101.jpg',
    },
    {
      name: "Women's Formal Wear",
      gender: 'women',
      description: 'Paneled silk organza pishwas with handcrafted dabka and zari.',
      imageUrl: '/src/assets/images/women_gold_formal_1794846853408.jpg',
    },
    {
      name: "Women's Luxury Collection",
      gender: 'women',
      description: 'Handloom chanderi silk couture adorned with antique gold tilla.',
      imageUrl: '/src/assets/images/women_emerald_suit_1794846851933.jpg',
    },
  ];

  return defs.map((d, idx) => ({
    id: `cat-default-${idx + 1}`,
    name: d.name,
    slug: slugify(d.name),
    gender: d.gender,
    parentId: null,
    description: d.description,
    imageUrl: d.imageUrl,
    displayOrder: idx + 1,
    isActive: true,
    seoTitle: `${d.name} | EHSAN COLLECTION`,
    seoDescription: d.description,
    createdAt: now,
    updatedAt: now,
  }));
}

function createDefaultHomepageSections(settings?: Partial<StoreSettings>): HomepageSectionConfig[] {
  return [
    {
      id: 'sec-hero',
      type: 'hero',
      title: 'Discover Elegance. Experience Quality.',
      subtitle:
        "Handcrafted Pakistani men's suiting, heritage unstitched cottons, and luxurious women's couture – tailored with integrity.",
      enabled: true,
      displayOrder: 1,
      ctaText: 'SHOP MEN',
      ctaPath: '/men',
      imageUrl: '/src/assets/images/hero_palace_couple_1795364815886.jpg',
    },
    {
      id: 'sec-men',
      type: 'mens_collection',
      title: "Men's Collection",
      subtitle: 'Tailored sherwanis, jamawar waistcoats, and heritage unstitched Giza cottons.',
      enabled: true,
      displayOrder: 2,
      ctaText: "VIEW ALL MEN'S",
      ctaPath: '/men',
    },
    {
      id: 'sec-women',
      type: 'womens_collection',
      title: "Women's Collection",
      subtitle:
        'Embroidered chanderi silks, breathable Swiss voile unstitched suits, velvet shawls, and festive couture.',
      enabled: true,
      displayOrder: 3,
      ctaText: "VIEW ALL WOMEN'S",
      ctaPath: '/women',
    },
    {
      id: 'sec-curated',
      type: 'curated_collections',
      title: 'Curated Atelier Releases',
      subtitle: 'Featured ensembles, new arrivals, house best sellers, and seasonal edits.',
      enabled: true,
      displayOrder: 4,
      ctaText: 'VIEW COMPLETE CATALOG',
      ctaPath: '/shop',
    },
    {
      id: 'sec-categories',
      type: 'categories',
      title: 'Signature Departments',
      subtitle: 'Explore unstitched fabrics, ready-to-wear pret, and formal craftsmanship.',
      enabled: false,
      displayOrder: 5,
      ctaText: 'BROWSE ALL',
      ctaPath: '/shop',
    },
    {
      id: 'sec-promo',
      type: 'promo_banner',
      title: settings?.promoBanner?.title || 'The Atelier Craftsmanship Edit',
      subtitle:
        settings?.promoBanner?.subtitle ||
        'Every meter of Giza cotton, raw silk, and organza is milled and inspected in-house before reaching your wardrobe.',
      enabled: true,
      displayOrder: 6,
      ctaText: 'OUR HERITAGE & CRAFT',
      ctaPath: '/about',
      imageUrl: settings?.promoBanner?.imageUrl || '/src/assets/images/atelier_fabric_banner_1794846854530.jpg',
    },
    {
      id: 'sec-reviews',
      type: 'reviews',
      title: 'Trusted Across Pakistan',
      subtitle: 'Verified feedback from our Lahore, Karachi & Islamabad clientele.',
      enabled: true,
      displayOrder: 7,
    },
    {
      id: 'sec-lookbook',
      type: 'lookbook',
      title: 'The House Lookbook',
      subtitle: 'Select any editorial frame to inspect garment specifications and sizing.',
      enabled: true,
      displayOrder: 8,
    },
    {
      id: 'sec-newsletter',
      type: 'newsletter',
      title: 'Receive Private Collection Previews',
      subtitle:
        'Be the first to know when limited-edition bridal formals, unstitched seasonal drops, and festive edits arrive.',
      enabled: true,
      displayOrder: 9,
      ctaText: 'SUBSCRIBE',
    },
  ];
}

function createDefaultPages(cms: ReturnType<typeof createDefaultCmsSections>): WebsitePage[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'page-about',
      title: 'About Us',
      slug: 'about',
      kicker: 'About EHSAN COLLECTION',
      content: cms.aboutContent.brandIntroduction,
      sections: [
        { heading: 'Brand Introduction', body: cms.aboutContent.brandIntroduction },
        { heading: 'Our Story', body: cms.aboutContent.ourStory },
        { heading: 'Our Mission', body: cms.aboutContent.ourMission },
        { heading: 'Our Vision', body: cms.aboutContent.ourVision },
        { heading: 'Commitment to Quality', body: cms.aboutContent.commitmentToQuality },
        { heading: 'Customer Satisfaction', body: cms.aboutContent.customerSatisfaction },
      ],
      status: 'Published',
      isSystemDefault: true,
      seoTitle: 'About Us | EHSAN COLLECTION',
      seoDescription: 'Discover the heritage, craftsmanship, and motto of EHSAN COLLECTION.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'page-contact',
      title: 'Contact Us',
      slug: 'contact',
      kicker: 'Client Concierge',
      content: 'Connect with our studio for garment inquiries, order tracking, or bespoke sizing guidance.',
      sections: [],
      status: 'Published',
      isSystemDefault: true,
      seoTitle: 'Contact Us | EHSAN COLLECTION',
      seoDescription: 'Reach EHSAN COLLECTION client concierge via WhatsApp, phone, or email.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'page-faq',
      title: 'Frequently Asked Questions',
      slug: 'faq',
      kicker: 'Customer Service',
      content: 'Answers regarding ordering, nationwide COD delivery, sizing, and returns.',
      sections: [],
      status: 'Published',
      isSystemDefault: true,
      seoTitle: 'FAQ | EHSAN COLLECTION',
      seoDescription: 'Frequently asked questions for ordering and delivery at EHSAN COLLECTION.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'page-shipping',
      title: 'Shipping Policy',
      slug: 'policy/shipping',
      kicker: 'Customer Service Policy',
      content: cms.shippingPolicy.orderProcessing,
      sections: [
        { heading: 'Order Processing', body: cms.shippingPolicy.orderProcessing },
        { heading: 'Shipping Information', body: cms.shippingPolicy.shippingInformation },
        { heading: 'Delivery Areas', body: cms.shippingPolicy.deliveryAreas },
        { heading: 'Estimated Delivery Time', body: cms.shippingPolicy.estimatedDeliveryTime },
        { heading: 'Tracking Information', body: cms.shippingPolicy.trackingInformation },
        { heading: 'Delayed Orders', body: cms.shippingPolicy.delayedOrders },
      ],
      status: 'Published',
      isSystemDefault: true,
      seoTitle: 'Shipping Policy | EHSAN COLLECTION',
      seoDescription: 'Nationwide shipping timelines and charges for EHSAN COLLECTION.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'page-returns',
      title: 'Return Policy',
      slug: 'policy/returns',
      kicker: 'Customer Service Policy',
      content: cms.returnPolicy.returnEligibility,
      sections: [
        { heading: 'Return Eligibility', body: cms.returnPolicy.returnEligibility },
        { heading: 'Exchange Conditions', body: cms.returnPolicy.exchangeConditions },
        { heading: 'Damaged Products', body: cms.returnPolicy.damagedProducts },
        { heading: 'Incorrect Products', body: cms.returnPolicy.incorrectProducts },
        { heading: 'Refund Process', body: cms.returnPolicy.refundProcess },
      ],
      status: 'Published',
      isSystemDefault: true,
      seoTitle: 'Return & Refund Policy | EHSAN COLLECTION',
      seoDescription: 'Return, refund, and inspection guidelines at EHSAN COLLECTION.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'page-exchange',
      title: 'Exchange Policy',
      slug: 'policy/exchange',
      kicker: 'Customer Service Policy',
      content: cms.returnPolicy.exchangeConditions,
      sections: [
        { heading: 'Exchange Conditions', body: cms.returnPolicy.exchangeConditions },
        { heading: 'Return Request Process', body: cms.returnPolicy.returnRequestProcess },
        { heading: 'Non-Returnable Items', body: cms.returnPolicy.nonReturnableItems },
      ],
      status: 'Published',
      isSystemDefault: true,
      seoTitle: 'Exchange Policy | EHSAN COLLECTION',
      seoDescription: 'Size and article exchange conditions at EHSAN COLLECTION.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'page-privacy',
      title: 'Privacy Policy',
      slug: 'policy/privacy',
      kicker: 'Legal & Privacy',
      content: cms.privacyPolicy.informationCollection,
      sections: [
        { heading: 'Customer Information Collection', body: cms.privacyPolicy.informationCollection },
        { heading: 'Data Usage', body: cms.privacyPolicy.dataUsage },
        { heading: 'Data Protection', body: cms.privacyPolicy.dataProtection },
        { heading: 'Customer Privacy Rights', body: cms.privacyPolicy.customerRights },
      ],
      status: 'Published',
      isSystemDefault: true,
      seoTitle: 'Privacy Policy | EHSAN COLLECTION',
      seoDescription: 'How EHSAN COLLECTION collects, protects, and uses customer data.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'page-terms',
      title: 'Terms & Conditions',
      slug: 'policy/terms',
      kicker: 'Legal & Store Terms',
      content: cms.termsPolicy.websiteUsage,
      sections: [
        { heading: 'Website Usage', body: cms.termsPolicy.websiteUsage },
        { heading: 'Pricing & Orders', body: cms.termsPolicy.orders },
        { heading: 'Cash on Delivery', body: cms.termsPolicy.cashOnDelivery },
        { heading: 'Cancellations', body: cms.termsPolicy.cancellations },
      ],
      status: 'Published',
      isSystemDefault: true,
      seoTitle: 'Terms & Conditions | EHSAN COLLECTION',
      seoDescription: 'Store terms and ordering conditions for EHSAN COLLECTION.',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function seedMediaLibraryFromAssets(products: Product[], settings: StoreSettings): MediaFile[] {
  const seen = new Set<string>();
  const list: MediaFile[] = [];
  const now = new Date().toISOString();

  const pushAsset = (url: string, category: MediaFile['category'], alt: string) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    const filename = url.split('/').pop() || 'asset.jpg';
    const ext = filename.split('.').pop()?.toLowerCase() || 'jpg';
    const mimeType =
      ext === 'png'
        ? 'image/png'
        : ext === 'webp'
          ? 'image/webp'
          : ext === 'mp4'
            ? 'video/mp4'
            : ext === 'webm'
              ? 'video/webm'
              : 'image/jpeg';
    list.push({
      id: createId('med'),
      filename,
      url,
      mimeType,
      category,
      sizeBytes: 0,
      alt,
      createdAt: now,
    });
  };

  pushAsset('/src/assets/images/hero_palace_couple_1795364815886.jpg', 'banner', 'Palace Campaign Hero');
  if (settings.heroBanner?.imageUrl) {
    pushAsset(settings.heroBanner.imageUrl, 'banner', settings.heroBanner.title);
  }
  if (settings.promoBanner?.imageUrl) {
    pushAsset(settings.promoBanner.imageUrl, 'banner', settings.promoBanner.title);
  }
  (settings.heroSlides || []).forEach((s) => pushAsset(s.imageUrl, 'banner', s.alt));
  products.forEach((p) => {
    p.images.forEach((img) => pushAsset(img, 'product', p.name));
  });

  if (fs.existsSync(UPLOADS_DIR)) {
    try {
      for (const file of fs.readdirSync(UPLOADS_DIR)) {
        const url = `/uploads/${file}`;
        if (!seen.has(url)) {
          const stat = fs.statSync(path.join(UPLOADS_DIR, file));
          const ext = file.split('.').pop()?.toLowerCase() || 'jpg';
          const mimeType =
            ext === 'png'
              ? 'image/png'
              : ext === 'webp'
                ? 'image/webp'
                : ext === 'mp4'
                  ? 'video/mp4'
                  : ext === 'webm'
                    ? 'video/webm'
                    : 'image/jpeg';
          list.push({
            id: createId('med'),
            filename: file,
            url,
            mimeType,
            category: mimeType.startsWith('video/') ? 'video' : 'general',
            sizeBytes: stat.size,
            alt: file,
            createdAt: stat.mtime.toISOString(),
          });
          seen.add(url);
        }
      }
    } catch {
      // ignore fs error
    }
  }

  return list;
}

function createInitialData(): DatabaseState {
  const now = new Date().toISOString();

  const products: Product[] = [
    {
      id: 'prod-men-01',
      slug: 'royal-emerald-zardozi-sherwani',
      sku: 'EC-MF-101',
      name: 'Royal Emerald Silk Prince Coat & Kurta Set',
      shortDescription: 'Deep emerald raw silk Prince coat paired with ivory Egyptian cotton kurta.',
      description:
        'Tailored in deep emerald raw silk with hand-cast antique brass buttons and fine collar piping, paired with a crisp ivory Egyptian cotton inner kurta and straight-cut trousers.',
      gender: 'men',
      category: "Men's Formal Wear",
      brand: 'EHSAN COLLECTION',
      tags: ['Prince Coat', 'Raw Silk', 'Formal'],
      status: 'Active',
      price: 38500,
      discountPrice: 34500,
      images: [
        '/src/assets/images/men_emerald_coat_1794846850512.jpg',
        '/src/assets/images/atelier_fabric_banner_1794846854530.jpg',
      ],
      isSampleVisual: true,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: [
        { name: 'Emerald Green', hex: '#064E3B' },
        { name: 'Obsidian', hex: '#171717' },
      ],
      fabricDetails: '100% Pure Raw Silk Outer · 120-Thread Giza Cotton Inner',
      stockQuantity: 18,
      lowStockThreshold: 5,
      isPublished: true,
      isFeatured: true,
      isNewArrival: true,
      isBestSeller: true,
      seasonalTag: 'Festive Formal Edit',
      createdAt: daysAgoIso(22),
      updatedAt: now,
    },
    {
      id: 'prod-men-02',
      slug: 'ivory-giza-egyptian-unstitched-suit',
      sku: 'EC-MU-204',
      name: 'Alabaster Giza Cotton Unstitched Suit (4.5m)',
      shortDescription: '4.5m heirloom-boxed Egyptian Giza cotton suiting with engraved buttons.',
      description:
        'Extra-long-staple Egyptian cotton milled for breathable structure and luminous drape. Packaged in an heirloom presentation box with signature engraved matte gold buttons.',
      gender: 'men',
      category: "Men's Unstitched Suits",
      brand: 'EHSAN COLLECTION',
      tags: ['Unstitched', 'Giza Cotton', 'Heritage'],
      status: 'Active',
      price: 11800,
      discountPrice: null,
      images: [
        '/src/assets/images/men_ivory_kurta_1794846849691.jpg',
        '/src/assets/images/atelier_fabric_banner_1794846854530.jpg',
      ],
      isSampleVisual: true,
      sizes: ['Unstitched 4.5m'],
      colors: [
        { name: 'Warm Ivory', hex: '#F3EFE6' },
        { name: 'Pearl Sand', hex: '#E6DFD1' },
      ],
      fabricDetails: '100% Combed Egyptian Giza Cotton · 4.5 Meters Continuous Cut',
      stockQuantity: 42,
      lowStockThreshold: 8,
      isPublished: true,
      isFeatured: true,
      isNewArrival: false,
      isBestSeller: true,
      seasonalTag: 'Signature Heritage',
      createdAt: daysAgoIso(20),
      updatedAt: now,
    },
    {
      id: 'prod-men-03',
      slug: 'obsidian-jacquard-boski-waistcoat',
      sku: 'EC-MP-309',
      name: 'Cream Boski & Obsidian Jamawar Waistcoat',
      shortDescription: 'Spun silk boski kameez shalwar layered with charcoal-gold jamawar.',
      description:
        'Heritage spun silk boski kameez shalwar layered with an architectural charcoal-gold jamawar waistcoat. Designed for milestone celebrations and evening gatherings.',
      gender: 'men',
      category: "Men's Premium Collection",
      brand: 'EHSAN COLLECTION',
      tags: ['Boski', 'Waistcoat', 'Jamawar'],
      status: 'Active',
      price: 29500,
      discountPrice: 26900,
      images: [
        '/src/assets/images/men_boski_waistcoat_1794846851748.jpg',
        '/src/assets/images/atelier_fabric_banner_1794846854530.jpg',
      ],
      isSampleVisual: true,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: [
        { name: 'Cream & Obsidian', hex: '#262626' },
        { name: 'Emerald & Ivory', hex: '#064E3B' },
      ],
      fabricDetails: 'Pure Spun Boski Silk · Woven Gold-Thread Jamawar',
      stockQuantity: 12,
      lowStockThreshold: 4,
      isPublished: true,
      isFeatured: true,
      isNewArrival: true,
      isBestSeller: false,
      seasonalTag: 'Royal Atelier',
      createdAt: daysAgoIso(14),
      updatedAt: now,
    },
    {
      id: 'prod-men-04',
      slug: 'charcoal-slub-cotton-stitched-kurta',
      sku: 'EC-MC-115',
      name: 'Charcoal Textured Slub Cotton Kurta',
      shortDescription: 'Breathable organic slub cotton kurta with concealed modern placket.',
      description:
        'Minimalist everyday tailoring in breathable charcoal slub cotton featuring a concealed placket, side-seam pockets, and tailored cuffs for effortless modern wear.',
      gender: 'men',
      category: "Men's Casual Wear",
      brand: 'EHSAN COLLECTION',
      tags: ['Kurta', 'Slub Cotton', 'Casual'],
      status: 'Active',
      price: 7800,
      discountPrice: 6900,
      images: ['/src/assets/images/men_charcoal_kurta_1794846851424.jpg'],
      isSampleVisual: true,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: [
        { name: 'Charcoal Black', hex: '#27272A' },
        { name: 'Deep Slate', hex: '#334155' },
      ],
      fabricDetails: '100% Organic Slub Cotton · Pre-Shrunk Matte Finish',
      stockQuantity: 28,
      lowStockThreshold: 6,
      isPublished: true,
      isFeatured: false,
      isNewArrival: true,
      isBestSeller: true,
      seasonalTag: 'Everyday Luxury',
      createdAt: daysAgoIso(10),
      updatedAt: now,
    },
    {
      id: 'prod-men-05',
      slug: 'stitched-heritage-ivory-shalwar-kameez',
      sku: 'EC-MS-140',
      name: 'Tailored Ivory Stitched Shalwar Kameez',
      shortDescription: 'Ready-to-wear double-mercerized cotton with hand-finished collar.',
      description:
        'Ready-to-wear precision tailoring with hand-finished stiffened collar, French seams, and signature garment bag.',
      gender: 'men',
      category: "Men's Stitched Clothing",
      brand: 'EHSAN COLLECTION',
      tags: ['Shalwar Kameez', 'Stitched'],
      status: 'Active',
      price: 14500,
      discountPrice: null,
      images: ['/src/assets/images/men_ivory_kurta_1794846849691.jpg'],
      isSampleVisual: true,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: [{ name: 'Chalk Ivory', hex: '#FAF8F5' }],
      fabricDetails: 'Double-Mercerized Long-Staple Cotton',
      stockQuantity: 4,
      lowStockThreshold: 5,
      isPublished: true,
      isFeatured: false,
      isNewArrival: false,
      isBestSeller: false,
      seasonalTag: 'Signature Heritage',
      createdAt: daysAgoIso(18),
      updatedAt: now,
    },
    {
      id: 'prod-women-01',
      slug: 'emerald-chanderi-tilla-three-piece',
      sku: 'EC-WL-501',
      name: 'Noor Emerald Chanderi Tilla Three-Piece',
      shortDescription: 'Chanderi silk embroidered kurta with scalloped tissue organza dupatta.',
      description:
        'Signature deep emerald chanderi silk shirt adorned with antique gold tilla and resham botanical motifs, paired with tailored raw silk trousers and a scalloped organza dupatta.',
      gender: 'women',
      category: "Women's Luxury Collection",
      brand: 'EHSAN COLLECTION',
      tags: ['Chanderi', 'Tilla', 'Three-Piece'],
      status: 'Active',
      price: 26500,
      discountPrice: 23900,
      images: [
        '/src/assets/images/women_emerald_suit_1794846851933.jpg',
        '/src/assets/images/atelier_fabric_banner_1794846854530.jpg',
      ],
      isSampleVisual: true,
      sizes: ['XS', 'S', 'M', 'L'],
      colors: [
        { name: 'Emerald & Gold', hex: '#064E3B' },
        { name: 'Champagne Ivory', hex: '#EADBC8' },
      ],
      fabricDetails: 'Handloom Chanderi Silk · Embroidered Tissue Organza Dupatta',
      stockQuantity: 15,
      lowStockThreshold: 5,
      isPublished: true,
      isFeatured: true,
      isNewArrival: true,
      isBestSeller: true,
      seasonalTag: 'Festive Couture',
      createdAt: daysAgoIso(19),
      updatedAt: now,
    },
    {
      id: 'prod-women-02',
      slug: 'ivory-sage-swiss-voile-unstitched',
      sku: 'EC-WU-402',
      name: 'Sahar Ivory & Sage Swiss Voile Unstitched Suit',
      shortDescription: 'Three-piece unstitched Swiss voile lawn with crinkle chiffon dupatta.',
      description:
        'Airy three-piece unstitched ensemble featuring fine Chikankari-inspired floral embroidery on pure Swiss voile lawn with a featherlight embroidered chiffon dupatta.',
      gender: 'women',
      category: "Women's Unstitched Suits",
      brand: 'EHSAN COLLECTION',
      tags: ['Swiss Voile', 'Lawn', 'Unstitched'],
      status: 'Active',
      price: 9800,
      discountPrice: 8900,
      images: [
        '/src/assets/images/women_ivory_lawn_1794846852101.jpg',
        '/src/assets/images/atelier_fabric_banner_1794846854530.jpg',
      ],
      isSampleVisual: true,
      sizes: ['Unstitched 3-Piece'],
      colors: [
        { name: 'Ivory & Sage', hex: '#C8D3C5' },
        { name: 'Warm Cream', hex: '#F5F0E6' },
      ],
      fabricDetails: '100% Swiss Voile Lawn · Pure Crinkle Chiffon Dupatta · Cambric Trouser',
      stockQuantity: 36,
      lowStockThreshold: 8,
      isPublished: true,
      isFeatured: true,
      isNewArrival: true,
      isBestSeller: true,
      seasonalTag: 'Spring / Summer Edit',
      createdAt: daysAgoIso(12),
      updatedAt: now,
    },
    {
      id: 'prod-women-03',
      slug: 'champagne-gold-zari-organza-pishwas',
      sku: 'EC-WF-610',
      name: 'Zarina Champagne Gold Embellished Pishwas',
      shortDescription: 'Floor-sweeping paneled organza pishwas with hand-worked dabka and zari.',
      description:
        'Floor-sweeping paneled organza pishwas illuminated with hand-worked dabka, sitara, and antique zari borders, complete with a four-sided scalloped veil.',
      gender: 'women',
      category: "Women's Formal Wear",
      brand: 'EHSAN COLLECTION',
      tags: ['Pishwas', 'Bridal', 'Organza'],
      status: 'Active',
      price: 46000,
      discountPrice: null,
      images: [
        '/src/assets/images/women_gold_formal_1794846853408.jpg',
        '/src/assets/images/hero_ehsan_luxury_1794846850587.jpg',
      ],
      isSampleVisual: true,
      sizes: ['XS', 'S', 'M', 'L'],
      colors: [{ name: 'Champagne Gold', hex: '#D4AF37' }],
      fabricDetails: 'Pure Silk Organza · Handcrafted Zardozi & Dabka Work',
      stockQuantity: 7,
      lowStockThreshold: 3,
      isPublished: true,
      isFeatured: true,
      isNewArrival: false,
      isBestSeller: true,
      seasonalTag: 'Bridal & Formals',
      createdAt: daysAgoIso(16),
      updatedAt: now,
    },
    {
      id: 'prod-women-04',
      slug: 'forest-velvet-pashmina-winter-ensemble',
      sku: 'EC-WS-708',
      name: 'Maharani Forest Velvet & Pashmina Shawl Suit',
      shortDescription: '9000 micro-velvet kurta paired with woven zari pashmina shawl.',
      description:
        'Plush micro-velvet kurta accented with gilded neckline embroidery, paired with a finely woven antique gold pashmina-blend shawl for winter soirees.',
      gender: 'women',
      category: "Women's Stitched Suits",
      brand: 'EHSAN COLLECTION',
      tags: ['Velvet', 'Pashmina', 'Winter'],
      status: 'Active',
      price: 22500,
      discountPrice: 19800,
      images: ['/src/assets/images/women_velvet_shawl_1794846853718.jpg'],
      isSampleVisual: true,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: [{ name: 'Forest Emerald', hex: '#064E3B' }],
      fabricDetails: '9000 Micro-Velvet · Woven Zari Pashmina Shawl',
      stockQuantity: 3,
      lowStockThreshold: 5,
      isPublished: true,
      isFeatured: false,
      isNewArrival: true,
      isBestSeller: false,
      seasonalTag: 'Autumn / Winter Edit',
      createdAt: daysAgoIso(7),
      updatedAt: now,
    },
    {
      id: 'prod-women-05',
      slug: 'sage-everyday-stitched-kurta-set',
      sku: 'EC-WC-321',
      name: 'Amina Sage Botanical Pret Two-Piece',
      shortDescription: 'Tonal embroidered daytime pret two-piece in combed cambric cotton.',
      description:
        'Refined daytime pret set featuring subtle tonal embroidery along the neckline and hem in breathable cambric cotton.',
      gender: 'women',
      category: "Women's Casual Wear",
      brand: 'EHSAN COLLECTION',
      tags: ['Pret', 'Cambric', 'Casual'],
      status: 'Active',
      price: 8500,
      discountPrice: null,
      images: ['/src/assets/images/women_ivory_lawn_1794846852101.jpg'],
      isSampleVisual: true,
      sizes: ['XS', 'S', 'M', 'L', 'XL'],
      colors: [{ name: 'Soft Sage', hex: '#B7C4B4' }],
      fabricDetails: '100% Pure Combed Cambric',
      stockQuantity: 24,
      lowStockThreshold: 5,
      isPublished: true,
      isFeatured: false,
      isNewArrival: false,
      isBestSeller: false,
      seasonalTag: 'Everyday Luxury',
      createdAt: daysAgoIso(9),
      updatedAt: now,
    },
  ];

  const orders: Order[] = [
    {
      id: 'ord-seed-01',
      orderNumber: 'EC-2026-1001',
      userId: null,
      customerName: 'Hamza Tariq',
      customerPhone: '+923004128910',
      customerEmail: 'hamza.tariq@example.pk',
      city: 'Lahore',
      deliveryAddress: 'House 14-B, Street 6, DHA Phase 5, Lahore',
      paymentMethod: 'COD',
      paymentStatus: 'PAID',
      paymentNote: '',
      items: [
        {
          productId: 'prod-men-01',
          sku: 'EC-MF-101',
          name: 'Royal Emerald Silk Prince Coat & Kurta Set',
          image: '/src/assets/images/men_emerald_coat_1794846850512.jpg',
          size: 'L',
          color: 'Emerald Green',
          price: 34500,
          quantity: 1,
        },
      ],
      subtotal: 38500,
      discountTotal: 4000,
      deliveryCharges: 0,
      totalAmount: 34500,
      status: 'DELIVERED',
      stockDeducted: true,
      createdAt: daysAgoIso(15),
      updatedAt: daysAgoIso(12),
    },
    {
      id: 'ord-seed-02',
      orderNumber: 'EC-2026-1002',
      userId: null,
      customerName: 'Ayesha Siddiqui',
      customerPhone: '+923218904412',
      customerEmail: 'ayesha.siddiqui@example.pk',
      city: 'Karachi',
      deliveryAddress: 'Apartment 402, Clifton Block 4, Karachi',
      paymentMethod: 'BANK_TRANSFER',
      paymentStatus: 'PAID',
      paymentNote: 'HBL Transfer Ref #88412',
      items: [
        {
          productId: 'prod-women-01',
          sku: 'EC-WL-501',
          name: 'Noor Emerald Chanderi Tilla Three-Piece',
          image: '/src/assets/images/women_emerald_suit_1794846851933.jpg',
          size: 'M',
          color: 'Emerald & Gold',
          price: 23900,
          quantity: 1,
        },
        {
          productId: 'prod-women-02',
          sku: 'EC-WU-402',
          name: 'Sahar Ivory & Sage Swiss Voile Unstitched Suit',
          image: '/src/assets/images/women_ivory_lawn_1794846852101.jpg',
          size: 'Unstitched 3-Piece',
          color: 'Ivory & Sage',
          price: 8900,
          quantity: 1,
        },
      ],
      subtotal: 36300,
      discountTotal: 3500,
      deliveryCharges: 0,
      totalAmount: 32800,
      status: 'DELIVERED',
      stockDeducted: true,
      createdAt: daysAgoIso(9),
      updatedAt: daysAgoIso(6),
    },
    {
      id: 'ord-seed-03',
      orderNumber: 'EC-2026-1003',
      userId: null,
      customerName: 'Zainab Farooq',
      customerPhone: '+923339182204',
      customerEmail: '',
      city: 'Islamabad',
      deliveryAddress: 'House 22, Street 18, Sector F-7/2, Islamabad',
      paymentMethod: 'COD',
      paymentStatus: 'UNPAID',
      paymentNote: '',
      items: [
        {
          productId: 'prod-women-03',
          sku: 'EC-WF-610',
          name: 'Zarina Champagne Gold Embellished Pishwas',
          image: '/src/assets/images/women_gold_formal_1794846853408.jpg',
          size: 'S',
          color: 'Champagne Gold',
          price: 46000,
          quantity: 1,
        },
      ],
      subtotal: 46000,
      discountTotal: 0,
      deliveryCharges: 0,
      totalAmount: 46000,
      status: 'SHIPPED',
      stockDeducted: true,
      createdAt: daysAgoIso(4),
      updatedAt: daysAgoIso(2),
    },
    {
      id: 'ord-seed-04',
      orderNumber: 'EC-2026-1004',
      userId: null,
      customerName: 'Bilal Ahmed Khan',
      customerPhone: '+923455519033',
      customerEmail: 'bilal.khan@example.pk',
      city: 'Rawalpindi',
      deliveryAddress: 'Plot 9, Bahria Town Phase 7, Rawalpindi',
      paymentMethod: 'COD',
      paymentStatus: 'UNPAID',
      paymentNote: '',
      items: [
        {
          productId: 'prod-men-02',
          sku: 'EC-MU-204',
          name: 'Alabaster Giza Cotton Unstitched Suit (4.5m)',
          image: '/src/assets/images/men_ivory_kurta_1794846849691.jpg',
          size: 'Unstitched 4.5m',
          color: 'Warm Ivory',
          price: 11800,
          quantity: 1,
        },
      ],
      subtotal: 11800,
      discountTotal: 0,
      deliveryCharges: 350,
      totalAmount: 12150,
      status: 'PENDING',
      stockDeducted: true,
      createdAt: daysAgoIso(1),
      updatedAt: daysAgoIso(1),
    },
  ];

  const reviews: Review[] = [
    {
      id: 'rev-1',
      customerName: 'Sanaullah Khan',
      city: 'Lahore',
      rating: 5,
      comment:
        'The Egyptian Giza cotton has a crispness and sheen you rarely find online. Tailoring finish and luxury packaging felt genuinely bespoke.',
      productName: 'Alabaster Giza Cotton Unstitched Suit',
      productId: 'prod-men-02',
      productSlug: 'ivory-giza-egyptian-unstitched-suit',
      fitFeedback: 'True to Size',
      verifiedPurchase: true,
      status: 'Approved',
      createdAt: daysAgoIso(14),
    },
    {
      id: 'rev-2',
      customerName: 'Mehwish Hayat-Malik',
      city: 'Islamabad',
      rating: 5,
      comment:
        'Wore the Noor Emerald Chanderi Three-Piece to a family walima. The antique gold tilla work is delicate, balanced, and photographed beautifully.',
      productName: 'Noor Emerald Chanderi Tilla Three-Piece',
      productId: 'prod-women-01',
      productSlug: 'emerald-chanderi-tilla-three-piece',
      fitFeedback: 'True to Size',
      verifiedPurchase: true,
      status: 'Approved',
      createdAt: daysAgoIso(8),
    },
    {
      id: 'rev-3',
      customerName: 'Fawad Qureshi',
      city: 'Karachi',
      rating: 5,
      comment:
        'WhatsApp concierge confirmed my chest measurement before dispatch. Received my Prince Coat in Karachi within 48 hours.',
      productName: 'Royal Emerald Silk Prince Coat & Kurta Set',
      productId: 'prod-men-01',
      productSlug: 'royal-emerald-zardozi-sherwani',
      fitFeedback: 'True to Size',
      verifiedPurchase: true,
      status: 'Approved',
      createdAt: daysAgoIso(3),
    },
  ];

  const inventoryLogs: InventoryLog[] = products.slice(0, 4).map((p, idx) => ({
    id: `inv-seed-${idx + 1}`,
    productId: p.id,
    sku: p.sku,
    productName: p.name,
    type: 'STOCK_IN',
    quantityDelta: p.stockQuantity,
    previousStock: 0,
    newStock: p.stockQuantity,
    note: 'Initial atelier opening inventory',
    actorEmail: 'atelier@ehsancollection.pk',
    createdAt: daysAgoIso(22),
  }));

  const cms = createDefaultCmsSections();
  const settings: StoreSettings = {
    storeName: 'EHSAN COLLECTION',
    slogan: 'Quality, Beauty & Trust.',
    storeDescription:
      'A contemporary Pakistani luxury fashion house crafting heritage men’s suiting, bridal couture, and refined everyday ensembles.',
    logoUrl: '',
    faviconUrl: '',
    maintenanceMode: false,
    maintenanceMessage:
      'Our atelier storefront is undergoing scheduled refinement. Please check back shortly or message our concierge on WhatsApp.',
    homepageBackground: '#FFFFFF',
    footerBackground: '',
    faqItems: createDefaultFaqs(),
    whatsappNumber: '+923331596574',
    contactEmail: 'concierge@ehsancollection.pk',
    contactPhone: '+92 333 1596574',
    storeAddress: 'Flagship Atelier: 42-C MM Alam Road, Gulberg III, Lahore, Pakistan',
    currency: 'PKR',
    deliveryCharges: 350,
    freeDeliveryThreshold: 5000,
    manualPaymentOptions: [
      {
        id: 'pay-bank',
        method: 'BANK_TRANSFER',
        name: 'Bank Transfer (IBFT / Meezan Bank)',
        accountTitle: 'EHSAN COLLECTION STUDIO',
        accountNumber: 'PK42 MEZN 0002 8101 0492 1882',
        bankName: 'Meezan Bank Limited — Gulberg Branch',
        instructions: 'Please share transfer reference ID or screenshot on WhatsApp after placing order.',
        enabled: true,
      },
      {
        id: 'pay-wallet',
        method: 'JAZZCASH_EASYPAISA',
        name: 'JazzCash / Easypaisa',
        accountTitle: 'EHSAN COLLECTION',
        accountNumber: '0333-1596574',
        bankName: 'JazzCash & Easypaisa Merchant',
        instructions: 'Send payment to the merchant number and enter your Transaction ID below.',
        enabled: true,
      },
      {
        id: 'pay-card',
        method: 'CARD',
        name: 'Debit / Credit Card (PayFast / Bank Link)',
        accountTitle: 'EHSAN COLLECTION',
        accountNumber: 'Invoice Link Dispatched Upon Confirmation',
        bankName: 'Visa / Mastercard / PayPak',
        instructions: 'Our team sends a secure encrypted payment link via WhatsApp / Email once stock is verified.',
        enabled: true,
      },
    ],
    socialLinks: {
      facebook: 'https://facebook.com',
      instagram: 'https://instagram.com',
      tiktok: 'https://tiktok.com',
      youtube: 'https://youtube.com',
      other: '',
    },
    heroBanner: {
      title: 'Discover Elegance. Experience Quality.',
      subtitle:
        "Handcrafted Pakistani men's suiting, heritage unstitched cottons, and luxurious women's couture – tailored with integrity.",
      ctaPrimary: 'SHOP MEN',
      ctaSecondary: 'SHOP WOMEN',
      imageUrl: '/src/assets/images/hero_palace_couple_1795364815886.jpg',
    },
    heroSlides: createDefaultHeroSlides(),
    homepageSections: createDefaultHomepageSections(),
    promoBanner: {
      announcementText: 'Complimentary Nationwide Delivery on Orders Above PKR 5,000',
      title: 'The Atelier Craftsmanship Edit',
      subtitle:
        'Every meter of Giza cotton, raw silk, and organza is milled and inspected in-house before reaching your wardrobe.',
      imageUrl: '/src/assets/images/atelier_fabric_banner_1794846854530.jpg',
    },
    ...cms,
    brandColors: createDefaultBrandColors(),
    typography: createDefaultTypography(),
    headerConfig: createDefaultHeaderConfig(),
    collections: createDefaultCollections(),
    shippingConfig: createDefaultShippingConfig(350, 5000),
    rolePermissionsOverrides: {},
    dataVersion: 1,
    seo: {
      homeTitle: "EHSAN COLLECTION — Luxury Pakistani Men's & Women's Fashion",
      homeDescription:
        "Discover Elegance. Experience Quality. Shop luxury Pakistani men's and women's unstitched suits, stitched ensembles, and formal couture at EHSAN COLLECTION.",
      ogImage: '/src/assets/images/hero_palace_couple_1795364815886.jpg',
      canonicalBaseUrl: '',
      robotsIndex: true,
      robotsFollow: true,
      robotsCustom: '',
    },
    security: {
      sessionTtlHours: 168,
      maxFailedLogins: 5,
      lockoutMinutes: 15,
      requireStrongPasswords: true,
    },
    notificationPrefs: {
      onNewOrder: true,
      onNewCustomer: true,
      onNewInquiry: true,
      onLowStock: true,
      onNewReview: true,
      onSecurityEvent: true,
    },
  };

  return {
    dbInitialized: true,
    dataVersion: 1,
    users: [],
    categories: createDefaultCategories(),
    products,
    orders,
    inventoryLogs,
    wishlists: {},
    reviews,
    newsletter: [],
    contactMessages: [],
    coupons: [],
    pages: createDefaultPages(cms),
    mediaLibrary: seedMediaLibraryFromAssets(products, settings),
    notifications: [],
    activityLogs: [],
    loginHistory: [],
    backups: [],
    settings,
    orderSequence: 1004,
  };
}

function createDefaultHeroSlides(): HeroSlide[] {
  return [
    {
      id: 'slide-1',
      imageUrl: '/src/assets/images/hero_palace_couple_1795364815886.jpg',
      alt: "Pakistani luxury fashion couple in cream sherwani and deep burgundy embroidered lehenga inside a Mughal heritage palace",
      targetPath: '/men',
      heading: 'Discover Elegance.\nExperience Quality.',
      subtitle:
        "Handcrafted Pakistani men's suiting, heritage unstitched cottons, and luxurious women's couture – tailored with integrity.",
      buttonText: 'SHOP MEN',
      enabled: true,
      displayOrder: 1,
    },
    {
      id: 'slide-2',
      imageUrl: '/src/assets/images/women_gold_formal_1794846853408.jpg',
      alt: "EHSAN COLLECTION Women's Luxury Couture Showcase",
      targetPath: '/women',
      heading: 'Luminous Couture.\nTimeless Heritage.',
      subtitle:
        'Embroidered chanderi silks, bridal pishwas silhouettes, and handloom Swiss voiles tailored for milestone celebrations.',
      buttonText: 'SHOP WOMEN',
      enabled: true,
      displayOrder: 2,
    },
    {
      id: 'slide-3',
      imageUrl: '/src/assets/images/men_emerald_coat_1794846850512.jpg',
      alt: "EHSAN COLLECTION Men's Festive Wear & Prince Coats",
      targetPath: '/shop',
      heading: 'Bespoke Tailoring.\nUnrivaled Craft.',
      subtitle:
        'Precision-cut Prince coats, spun silk boski, and Giza Egyptian cottons finished with integrity.',
      buttonText: 'EXPLORE CATALOG',
      enabled: true,
      displayOrder: 3,
    },
  ];
}

function createDefaultFaqs() {
  return [
    {
      id: 'faq-1',
      question: 'How do I place an order on EHSAN COLLECTION?',
      answer:
        'Select your preferred garment, size, and color, add it to your shopping bag, and proceed to checkout. You may check out as a guest or sign into your customer account.',
    },
    {
      id: 'faq-2',
      question: 'What payment methods are accepted?',
      answer:
        'We support Cash on Delivery (COD), Credit/Debit Card inquiry, Bank Transfer, and JazzCash / Easypaisa mobile wallets configured at checkout.',
    },
    {
      id: 'faq-3',
      question: 'What are the current delivery charges?',
      answer:
        'Standard nationwide delivery is PKR 350. Orders above PKR 5,000 qualify for complimentary delivery across Pakistan.',
    },
    {
      id: 'faq-4',
      question: 'How can I track my order status?',
      answer:
        'Visit the Track Your Order page using your Order Number and phone number or email, or sign in to your Client Account to follow real-time dispatch and courier tracking updates.',
    },
    {
      id: 'faq-5',
      question: 'Can I inquire about measurements or fabric details before buying?',
      answer:
        'Yes. Every product page includes a direct "Inquire on WhatsApp" button and a floating WhatsApp concierge button that pre-fills the product name, price, and link so our team can assist immediately.',
    },
    {
      id: 'faq-6',
      question: 'How do I request a return or exchange?',
      answer:
        'Please review our Return & Refund Policy page and reach out to our customer support via WhatsApp or the Contact page with your Order Number before sending back any parcel.',
    },
  ];
}

function createDefaultBrandColors(): BrandColors {
  return {
    primary: '#1A1A1A',
    accent: '#C59B38',
    background: '#FFFFFF',
    surface: '#FAF8F3',
    text: '#1A1A1A',
  };
}

function createDefaultTypography(): TypographySettings {
  return {
    headingFont: 'Cormorant Garamond',
    bodyFont: 'Plus Jakarta Sans',
  };
}

function createDefaultHeaderConfig(): HeaderConfig {
  return {
    showAnnouncement: true,
    showSearch: true,
    showAccount: true,
    showWishlist: true,
    showCart: true,
    layout: 'centered',
    navItems: [
      { id: 'nav-1', label: 'New Arrivals', to: '/shop?filter=new', enabled: true, displayOrder: 1, highlight: true },
      { id: 'nav-2', label: 'Men', to: '/men', enabled: true, displayOrder: 2 },
      { id: 'nav-3', label: 'Women', to: '/women', enabled: true, displayOrder: 3 },
      { id: 'nav-4', label: 'Best Sellers', to: '/shop?filter=bestsellers', enabled: true, displayOrder: 4 },
      { id: 'nav-5', label: 'All Products', to: '/shop', enabled: true, displayOrder: 5 },
    ],
  };
}

function createDefaultCollections(): CollectionConfig[] {
  return [
    {
      id: 'col-men',
      name: "Men's Collection",
      slug: 'men',
      description: 'Tailored sherwanis, spun boski waistcoats, and Giza Egyptian cotton unstitched suiting.',
      imageUrl: '/src/assets/images/men_emerald_coat_1794846850512.jpg',
      filterType: 'gender',
      gender: 'men',
      categoryNames: [],
      displayOrder: 1,
      isActive: true,
    },
    {
      id: 'col-women',
      name: "Women's Collection",
      slug: 'women',
      description: 'Hand-embellished chanderi silks, breathable Swiss voiles, and bridal formal wear.',
      imageUrl: '/src/assets/images/women_emerald_suit_1794846851933.jpg',
      filterType: 'gender',
      gender: 'women',
      categoryNames: [],
      displayOrder: 2,
      isActive: true,
    },
    {
      id: 'col-new',
      name: 'New Arrivals',
      slug: 'new-arrivals',
      description: 'Fresh seasonal editions crafted across Lahore and Karachi atelier looms.',
      imageUrl: '/src/assets/images/women_ivory_lawn_1794846852101.jpg',
      filterType: 'new_arrivals',
      categoryNames: [],
      displayOrder: 3,
      isActive: true,
    },
    {
      id: 'col-ready-made',
      name: 'Ready Made',
      slug: 'ready-made',
      description: 'Tailored pret, stitched suits, and signature ready-to-wear silhouettes.',
      imageUrl: '/src/assets/images/men_charcoal_kurta_1794846851424.jpg',
      filterType: 'ready_made',
      categoryNames: ["Men's Stitched Clothing", "Men's Casual Wear", "Women's Stitched Suits", "Women's Formal Wear"],
      displayOrder: 4,
      isActive: true,
    },
    {
      id: 'col-all',
      name: 'All Products',
      slug: 'all-products',
      description: 'Complete archive of men’s and women’s unstitched, pret, and bridal collections.',
      imageUrl: '/src/assets/images/hero_palace_couple_1795364815886.jpg',
      filterType: 'all',
      categoryNames: [],
      displayOrder: 5,
      isActive: true,
    },
  ];
}

function createDefaultShippingConfig(deliveryCharges = 350, freeDeliveryThreshold = 5000): ShippingConfig {
  return {
    deliveryCharges,
    freeDeliveryThreshold,
    estimatedDeliveryDays: '3–5 Business Days',
    deliveryLocations: [
      'Lahore',
      'Karachi',
      'Islamabad',
      'Rawalpindi',
      'Faisalabad',
      'Multan',
      'Peshawar',
      'Quetta',
      'Sialkot',
      'Gujranwala',
      'Hyderabad',
      'Bahawalpur',
    ],
    codEnabled: true,
    enabledOrderStatuses: [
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
    ],
  };
}

function createDefaultCmsSections(): Pick<
  StoreSettings,
  | 'footerContent'
  | 'aboutContent'
  | 'shippingPolicy'
  | 'returnPolicy'
  | 'privacyPolicy'
  | 'termsPolicy'
> {
  return {
    footerContent: {
      logoUrl: '',
      brandBlurb:
        'A luxury Pakistani men’s and women’s clothing house guided by Quality, Beauty & Trust.',
      serviceHours: 'Client Concierge available Monday to Saturday, 10:00 AM – 8:00 PM PKT.',
      copyrightText: '© 2026 EHSAN COLLECTION. Quality, Beauty & Trust.',
      showNewsletter: true,
      newsletterHeading: 'Get the latest updates',
      newsletterSubtitle: 'Subscribe for private collection previews and seasonal releases.',
      footerDesign: 'editorial',
      infoLinks: [
        { id: 'f-info-1', label: 'About Us', to: '/about', enabled: true },
        { id: 'f-info-2', label: 'Shipping Policy', to: '/policy/shipping', enabled: true },
        { id: 'f-info-3', label: 'Return & Refund Policy', to: '/policy/returns', enabled: true },
        { id: 'f-info-4', label: 'Exchange Policy', to: '/policy/exchange', enabled: true },
        { id: 'f-info-5', label: 'Privacy Policy', to: '/policy/privacy', enabled: true },
        { id: 'f-info-6', label: 'Terms & Conditions', to: '/policy/terms', enabled: true },
      ],
      quickLinks: [
        { id: 'f-quick-1', label: "Men's Collection", to: '/men', enabled: true },
        { id: 'f-quick-2', label: "Women's Collection", to: '/women', enabled: true },
        { id: 'f-quick-3', label: 'Track Your Order', to: '/track-order', enabled: true },
        { id: 'f-quick-4', label: 'FAQ', to: '/faq', enabled: true },
        { id: 'f-quick-5', label: 'Contact Us', to: '/contact', enabled: true },
        { id: 'f-quick-6', label: 'Client Account', to: '/account', enabled: true },
      ],
    },
    aboutContent: {
      heading: 'Quality, Beauty & Trust.',
      brandIntroduction:
        'EHSAN COLLECTION is a men’s and women’s clothing house dedicated to refined Pakistani attire—spanning unstitched cottons, ready-to-wear ensembles, formal sherwanis, and festive couture.',
      ourStory:
        'Built around the founding motto "Quality, Beauty & Trust," EHSAN COLLECTION was established to offer customers dependable fabric quality and thoughtful silhouettes across everyday and occasion wear without compromise.',
      ourMission:
        'Our mission is to deliver thoughtfully crafted men’s and women’s garments with honest fabric descriptions, clear pricing in PKR, and attentive client care from selection to doorstep delivery.',
      ourVision:
        'Our vision is to be a trusted wardrobe destination for discerning households seeking timeless Pakistani elegance, disciplined tailoring, and consistent service.',
      commitmentToQuality:
        'Every unstitched meter and stitched piece goes through careful visual and material checks—from thread feel and drape to buttons, embroidery finish, and packaging—before dispatch.',
      customerSatisfaction:
        'We value transparent communication at every step. Through direct WhatsApp assistance and clear order confirmation updates, our team stays accessible before and after your purchase.',
      brandImages: [
        '/src/assets/images/men_emerald_coat_1794846850512.jpg',
        '/src/assets/images/women_emerald_suit_1794846851933.jpg',
      ],
    },
    shippingPolicy: {
      orderProcessing:
        'Orders are reviewed and prepared for dispatch according to our active store schedule (configurable in Admin Settings). Once verified, items are packed carefully before handover to the courier.',
      shippingInformation:
        'Shipments are dispatched to the delivery address and phone number provided at checkout. Please ensure your contact number remains reachable for courier coordination.',
      deliveryAreas:
        'Delivery coverage includes major cities and towns across Pakistan (editable by the store owner in Admin Settings as service zones expand).',
      estimatedDeliveryTime:
        'Standard delivery takes 3–5 business days depending on destination city and courier schedule. Once confirmed, expected dispatch details are shared with the customer.',
      trackingInformation:
        'After your order moves to SHIPPED status, tracking or courier reference details can be requested via your Customer Account or directly through our WhatsApp support line using your Order Number.',
      delayedOrders:
        'Unexpected weather, public holidays, or courier route disruptions may occasionally extend transit times. If an order is delayed, please reach out to our support team with your Order Number for an update.',
      contactSupport:
        'For any shipping question, address correction prior to dispatch, or parcel inquiry, contact our support team via phone, email, or WhatsApp.',
    },
    returnPolicy: {
      returnEligibility:
        'Items eligible for return or exchange must be unused, unwashed, unworn, and in their original packaging with all tags and unstitched pieces intact within 7 days of delivery.',
      exchangeConditions:
        'Size or article exchanges are subject to current stock availability. Please contact support with your Order Number before sending any parcel back.',
      damagedProducts:
        'If an order arrives visibly damaged in transit or has a manufacturing defect, please contact our support team promptly with your Order Number and clear photographs of the issue so we can inspect and resolve it.',
      incorrectProducts:
        'If you receive an item, size, or color different from what was confirmed in your order, notify us with your Order Number and photos so we can arrange an appropriate correction.',
      returnRequestProcess:
        'To initiate a return or exchange request, contact our customer support via WhatsApp or email with your Order Number, full name, and reason for request. Wait for confirmation instructions before dispatching the parcel.',
      refundProcess:
        'Approved refunds or store credits are processed after the returned parcel is received and inspected by our team, using the method agreed with the customer.',
      nonReturnableItems:
        'Items that have been washed, altered, custom-tailored to specific measurements, stained, or returned without original packaging are not eligible for return or exchange.',
      customerSupport:
        'Our support team is available during store hours to walk you through return eligibility and exchange options.',
    },
    privacyPolicy: {
      informationCollection:
        'When you browse, create an account, submit a contact inquiry, or place an order on EHSAN COLLECTION, we collect only the information needed to operate the store and fulfill your request.',
      nameAndPhone:
        'Your full name and phone number are collected at checkout or account registration so we can confirm orders, coordinate delivery with couriers, and respond to inquiries.',
      deliveryAddress:
        'Your city and complete street delivery address are collected solely to ship your parcels accurately and may be saved in your account address book if you choose to store them.',
      orderInformation:
        'We store order items, quantities, selected sizes/colors, payment method, optional payment reference notes, and order status history to process and track purchases.',
      dataUsage:
        'Collected information is used strictly for order fulfillment, customer support, inventory management, and—only if you opt in—sending newsletter updates.',
      dataProtection:
        'Account passwords are stored using salted scrypt cryptographic hashing, and authenticated sessions use signed tokens. Administrative endpoints enforce server-side role verification.',
      thirdPartyServices:
        'When you choose to initiate a WhatsApp chat or open an external map/social link, you interact directly with those external platforms under their respective privacy terms.',
      cookies:
        'We use browser storage (such as localStorage for preserving your shopping bag and sessionStorage for active login tokens) so your cart and session persist cleanly while navigating the store.',
      customerRights:
        'You may update your profile and saved addresses anytime from your Customer Account, or contact us to request corrections or removal of your contact details from our records.',
      contactInformation:
        'For any privacy-related question or data request, please reach out using the store email, phone, or WhatsApp details listed on our Contact page.',
    },
    termsPolicy: {
      websiteUsage:
        'By accessing and placing orders on the EHSAN COLLECTION website, you agree to use the platform lawfully and provide accurate, truthful details.',
      productInformation:
        'We strive to present accurate fabric descriptions, colors, and measurements. Minor visual variations may occur due to studio lighting or individual screen calibration.',
      pricing:
        'All prices are displayed in the store currency (PKR) alongside any active product discounts and applicable delivery charges prior to checkout confirmation.',
      orders:
        'Submitting the checkout form creates an order record with a unique Order Number. Orders remain subject to stock verification and confirmation by our team.',
      payments:
        'Supported payment methods include Cash on Delivery (COD) and any manual bank transfer or mobile wallet options enabled by the store administrator at checkout.',
      cashOnDelivery:
        'For Cash on Delivery orders, payment is collected in cash at the time of parcel delivery. Customers are requested to keep the exact payable amount ready upon courier arrival.',
      cancellations:
        'Order cancellation requests may be submitted by contacting customer support before the order has been dispatched. Cancelled orders restore reserved stock back into inventory.',
      productAvailability:
        'All items are subject to live inventory availability. Our checkout validates available quantities so items cannot be ordered beyond current stock.',
      customerResponsibilities:
        'Customers are responsible for providing an accurate phone number, complete delivery address, and ensuring someone is available to receive the parcel during delivery.',
    },
  };
}

let cachedState: DatabaseState | null = null;

export function readDb(): DatabaseState {
  ensureDirs();
  if (cachedState) return cachedState;

  if (!fs.existsSync(DB_PATH)) {
    const initial = createInitialData();
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf8');
    cachedState = initial;
    return cachedState;
  }

  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseState>;
    const cmsDefaults = createDefaultCmsSections();

    const existingSlides = Array.isArray(parsed.settings?.heroSlides)
      ? parsed.settings.heroSlides.map((s, idx) => ({
          ...s,
          enabled: s.enabled !== false,
          displayOrder: s.displayOrder ?? idx + 1,
        }))
      : createDefaultHeroSlides();

    const existingPayments = Array.isArray(parsed.settings?.manualPaymentOptions)
      ? parsed.settings.manualPaymentOptions
      : [];

    const hydratedProducts: Product[] = Array.isArray(parsed.products)
      ? parsed.products.map((p) => ({
          ...p,
          status:
            p.status ||
            (p.stockQuantity <= 0
              ? 'Out of Stock'
              : p.isPublished
                ? 'Active'
                : 'Draft'),
          tags: Array.isArray(p.tags) ? p.tags : [],
          variants: Array.isArray(p.variants) ? p.variants : [],
          relatedProductIds: Array.isArray(p.relatedProductIds) ? p.relatedProductIds : [],
        }))
      : [];

    const hydratedOrders: Order[] = Array.isArray(parsed.orders)
      ? parsed.orders.map((o) => ({
          ...o,
          stockDeducted:
            o.stockDeducted !== undefined
              ? o.stockDeducted
              : !['CANCELLED', 'RETURNED', 'REFUNDED'].includes(o.status),
          paymentStatus:
            o.paymentStatus ||
            (o.status === 'DELIVERED' ? 'PAID' : 'UNPAID'),
          internalNotes: Array.isArray(o.internalNotes) ? o.internalNotes : [],
          statusHistory: Array.isArray(o.statusHistory) ? o.statusHistory : [],
        }))
      : [];

    const hydratedReviews: Review[] = Array.isArray(parsed.reviews)
      ? parsed.reviews.map((r) => ({
          ...r,
          status: r.status || 'Approved',
        }))
      : [];

    const hydratedMessages: ContactMessage[] = Array.isArray(parsed.contactMessages)
      ? parsed.contactMessages.map((m) => ({
          ...m,
          inquiryStatus: m.inquiryStatus || (m.read ? 'Read' : 'New'),
        }))
      : [];

    const hydratedUsers: StoredUser[] = Array.isArray(parsed.users)
      ? parsed.users.map((u) => ({
          ...u,
          isActive: u.isActive !== false,
          adminRole: u.role === 'admin' ? u.adminRole || 'Super Admin' : undefined,
          customerStatus: u.role === 'customer' ? u.customerStatus || 'Active' : undefined,
        }))
      : [];

    const defaultHeader = createDefaultHeaderConfig();
    const defaultShipping = createDefaultShippingConfig(
      parsed.settings?.deliveryCharges ?? 350,
      parsed.settings?.freeDeliveryThreshold ?? 5000,
    );
    const dataVersion = parsed.dataVersion || parsed.settings?.dataVersion || 1;

    const hydratedSettings: StoreSettings = {
      ...(parsed.settings as StoreSettings),
      logoUrl: parsed.settings?.logoUrl || '',
      faviconUrl: parsed.settings?.faviconUrl || '',
      maintenanceMode: Boolean(parsed.settings?.maintenanceMode),
      maintenanceMessage:
        parsed.settings?.maintenanceMessage ||
        'Our atelier storefront is undergoing scheduled refinement. Please check back shortly or message our concierge on WhatsApp.',
      homepageBackground: parsed.settings?.homepageBackground || '#FFFFFF',
      footerBackground: parsed.settings?.footerBackground || '',
      faqItems: Array.isArray(parsed.settings?.faqItems)
        ? parsed.settings.faqItems
        : createDefaultFaqs(),
      manualPaymentOptions: existingPayments,
      heroSlides: existingSlides,
      homepageSections: Array.isArray(parsed.settings?.homepageSections)
        ? parsed.settings.homepageSections
        : createDefaultHomepageSections(parsed.settings),
      footerContent: {
        ...cmsDefaults.footerContent,
        ...(parsed.settings?.footerContent || {}),
        quickLinks: Array.isArray(parsed.settings?.footerContent?.quickLinks)
          ? parsed.settings.footerContent.quickLinks
          : cmsDefaults.footerContent.quickLinks,
        infoLinks: Array.isArray(parsed.settings?.footerContent?.infoLinks)
          ? parsed.settings.footerContent.infoLinks
          : cmsDefaults.footerContent.infoLinks,
      },
      aboutContent: { ...cmsDefaults.aboutContent, ...(parsed.settings?.aboutContent || {}) },
      shippingPolicy: { ...cmsDefaults.shippingPolicy, ...(parsed.settings?.shippingPolicy || {}) },
      returnPolicy: { ...cmsDefaults.returnPolicy, ...(parsed.settings?.returnPolicy || {}) },
      privacyPolicy: { ...cmsDefaults.privacyPolicy, ...(parsed.settings?.privacyPolicy || {}) },
      termsPolicy: { ...cmsDefaults.termsPolicy, ...(parsed.settings?.termsPolicy || {}) },
      brandColors: {
        ...createDefaultBrandColors(),
        ...(parsed.settings?.brandColors || {}),
      },
      typography: {
        ...createDefaultTypography(),
        ...(parsed.settings?.typography || {}),
      },
      headerConfig: {
        ...defaultHeader,
        ...(parsed.settings?.headerConfig || {}),
        navItems: Array.isArray(parsed.settings?.headerConfig?.navItems)
          ? parsed.settings.headerConfig.navItems
          : defaultHeader.navItems,
      },
      collections: Array.isArray(parsed.settings?.collections)
        ? parsed.settings.collections
        : createDefaultCollections(),
      shippingConfig: {
        ...defaultShipping,
        ...(parsed.settings?.shippingConfig || {}),
        deliveryCharges:
          parsed.settings?.shippingConfig?.deliveryCharges ??
          parsed.settings?.deliveryCharges ??
          defaultShipping.deliveryCharges,
        freeDeliveryThreshold:
          parsed.settings?.shippingConfig?.freeDeliveryThreshold ??
          parsed.settings?.freeDeliveryThreshold ??
          defaultShipping.freeDeliveryThreshold,
        deliveryLocations: Array.isArray(parsed.settings?.shippingConfig?.deliveryLocations)
          ? parsed.settings.shippingConfig.deliveryLocations
          : defaultShipping.deliveryLocations,
        enabledOrderStatuses: Array.isArray(parsed.settings?.shippingConfig?.enabledOrderStatuses)
          ? parsed.settings.shippingConfig.enabledOrderStatuses
          : defaultShipping.enabledOrderStatuses,
      },
      rolePermissionsOverrides: parsed.settings?.rolePermissionsOverrides || {},
      dataVersion,
      seo: {
        homeTitle:
          parsed.settings?.seo?.homeTitle ||
          "EHSAN COLLECTION — Luxury Pakistani Men's & Women's Fashion",
        homeDescription:
          parsed.settings?.seo?.homeDescription ||
          "Discover Elegance. Experience Quality. Shop luxury Pakistani men's and women's unstitched suits, stitched ensembles, and formal couture at EHSAN COLLECTION.",
        ogImage:
          parsed.settings?.seo?.ogImage ||
          '/src/assets/images/hero_palace_couple_1795364815886.jpg',
        canonicalBaseUrl: parsed.settings?.seo?.canonicalBaseUrl || '',
        robotsIndex: parsed.settings?.seo?.robotsIndex !== false,
        robotsFollow: parsed.settings?.seo?.robotsFollow !== false,
        robotsCustom: parsed.settings?.seo?.robotsCustom || '',
      },
      security: {
        sessionTtlHours: parsed.settings?.security?.sessionTtlHours ?? 168,
        maxFailedLogins: parsed.settings?.security?.maxFailedLogins ?? 5,
        lockoutMinutes: parsed.settings?.security?.lockoutMinutes ?? 15,
        requireStrongPasswords: parsed.settings?.security?.requireStrongPasswords !== false,
      },
      notificationPrefs: {
        onNewOrder: parsed.settings?.notificationPrefs?.onNewOrder !== false,
        onNewCustomer: parsed.settings?.notificationPrefs?.onNewCustomer !== false,
        onNewInquiry: parsed.settings?.notificationPrefs?.onNewInquiry !== false,
        onLowStock: parsed.settings?.notificationPrefs?.onLowStock !== false,
        onNewReview: parsed.settings?.notificationPrefs?.onNewReview !== false,
        onSecurityEvent: parsed.settings?.notificationPrefs?.onSecurityEvent !== false,
      },
    };

    const hydratedCategories = Array.isArray(parsed.categories)
      ? parsed.categories
      : createDefaultCategories();

    const hydratedPages = Array.isArray(parsed.pages)
      ? parsed.pages
      : createDefaultPages(cmsDefaults);

    const hydratedMedia = Array.isArray(parsed.mediaLibrary)
      ? parsed.mediaLibrary
      : seedMediaLibraryFromAssets(hydratedProducts, hydratedSettings);

    cachedState = {
      dbInitialized: true,
      dataVersion,
      users: hydratedUsers,
      categories: hydratedCategories,
      products: hydratedProducts,
      orders: hydratedOrders,
      inventoryLogs: Array.isArray(parsed.inventoryLogs) ? parsed.inventoryLogs : [],
      wishlists: parsed.wishlists || {},
      reviews: hydratedReviews,
      newsletter: Array.isArray(parsed.newsletter) ? parsed.newsletter : [],
      contactMessages: hydratedMessages,
      coupons: Array.isArray(parsed.coupons) ? parsed.coupons : [],
      pages: hydratedPages,
      mediaLibrary: hydratedMedia,
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      activityLogs: Array.isArray(parsed.activityLogs) ? parsed.activityLogs : [],
      loginHistory: Array.isArray(parsed.loginHistory) ? parsed.loginHistory : [],
      backups: Array.isArray(parsed.backups) ? parsed.backups : [],
      settings: hydratedSettings,
      orderSequence: parsed.orderSequence || 1004,
    };
    return cachedState;
  } catch (err) {
    console.error('[readDb] Failed to parse database file:', err);
    const initial = createInitialData();
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf8');
    cachedState = initial;
    return cachedState;
  }
}

export function saveUploadedImageDataUrl(dataUrl: string, prefix = 'ec', maxBytes = 5 * 1024 * 1024): string {
  const saved = saveUploadedMediaDataUrl(dataUrl, { prefix, maxBytes, allowVideo: false });
  return saved.url;
}

export function saveUploadedMediaDataUrl(
  dataUrl: string,
  options: { prefix?: string; maxBytes?: number; allowVideo?: boolean } = {},
): { url: string; filename: string; mimeType: string; sizeBytes: number } {
  const { prefix = 'ec', maxBytes = 12 * 1024 * 1024, allowVideo = true } = options;
  const match = dataUrl.match(
    /^data:(image\/(?:jpeg|jpg|png|webp)|video\/(?:mp4|webm));base64,([A-Za-z0-9+/=]+)$/,
  );
  if (!match) {
    throw new Error('Only JPEG, PNG, WebP images or MP4/WebM videos are permitted.');
  }

  const mime = match[1];
  const isVideo = mime.startsWith('video/');
  if (isVideo && !allowVideo) {
    throw new Error('Only valid JPEG, PNG, or WebP images are permitted.');
  }

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > maxBytes) {
    throw new Error(`File size must not exceed ${Math.round(maxBytes / (1024 * 1024))} MB.`);
  }

  if (!isVideo) {
    const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isPng =
      buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    const isWebp =
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    if (!isJpeg && !isPng && !isWebp) {
      throw new Error('Invalid image file signature.');
    }
  } else {
    const isMp4 = buffer.subarray(4, 8).toString('ascii') === 'ftyp';
    const isWebm =
      buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3;
    if (!isMp4 && !isWebm) {
      throw new Error('Invalid video file signature.');
    }
  }

  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '') || 'ec';
  const ext =
    mime === 'image/png'
      ? 'png'
      : mime === 'image/webp'
        ? 'webp'
        : mime === 'video/mp4'
          ? 'mp4'
          : mime === 'video/webm'
            ? 'webm'
            : 'jpg';
  const fileName = `${safePrefix}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const filePath = path.resolve(UPLOADS_DIR, fileName);

  if (!filePath.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid upload target path.');
  }

  ensureDirs();
  fs.writeFileSync(filePath, buffer);
  return {
    url: `/uploads/${fileName}`,
    filename: fileName,
    mimeType: mime,
    sizeBytes: buffer.length,
  };
}

export function deleteUploadedFileSafe(url: string): boolean {
  if (!url.startsWith('/uploads/')) return false;
  const relativeName = url.slice('/uploads/'.length);
  const resolved = path.resolve(UPLOADS_DIR, relativeName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return false;
  }
  if (fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
    return true;
  }
  return false;
}

export function writeDb(nextState: DatabaseState): void {
  ensureDirs();
  const nextVersion = (nextState.dataVersion || nextState.settings?.dataVersion || 0) + 1;
  nextState.dbInitialized = true;
  nextState.dataVersion = nextVersion;
  if (nextState.settings) {
    nextState.settings.dataVersion = nextVersion;
    if (nextState.settings.shippingConfig) {
      nextState.settings.deliveryCharges = nextState.settings.shippingConfig.deliveryCharges;
      nextState.settings.freeDeliveryThreshold =
        nextState.settings.shippingConfig.freeDeliveryThreshold;
    }
  }
  const serialized = JSON.stringify(nextState, null, 2);
  const tmpPath = `${DB_PATH}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, serialized, 'utf8');
    fs.renameSync(tmpPath, DB_PATH);
    cachedState = nextState;
    dbEvents.emit('change', nextVersion);
  } catch (err) {
    cachedState = null;
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup failure
    }
    throw err;
  }
}

export function recordActivity(
  db: DatabaseState,
  entry: Omit<ActivityLog, 'id' | 'createdAt'>,
): void {
  db.activityLogs.unshift({
    id: createId('act'),
    createdAt: new Date().toISOString(),
    ...entry,
  });
  if (db.activityLogs.length > 500) {
    db.activityLogs = db.activityLogs.slice(0, 500);
  }
}

export function pushNotification(
  db: DatabaseState,
  entry: Omit<AdminNotification, 'id' | 'read' | 'createdAt'>,
): void {
  const prefs = db.settings.notificationPrefs;
  if (prefs) {
    if (entry.type === 'order' && !prefs.onNewOrder) return;
    if (entry.type === 'customer' && !prefs.onNewCustomer) return;
    if (entry.type === 'inquiry' && !prefs.onNewInquiry) return;
    if ((entry.type === 'low_stock' || entry.type === 'out_of_stock') && !prefs.onLowStock) return;
    if (entry.type === 'review' && !prefs.onNewReview) return;
    if (entry.type === 'security' && !prefs.onSecurityEvent) return;
  }

  db.notifications.unshift({
    id: createId('ntf'),
    read: false,
    createdAt: new Date().toISOString(),
    ...entry,
  });
  if (db.notifications.length > 250) {
    db.notifications = db.notifications.slice(0, 250);
  }
}

export function createBackupSnapshot(
  db: DatabaseState,
  actorEmail: string,
  type: BackupRecord['type'] = 'manual',
): BackupRecord {
  ensureDirs();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `ehsan-backup-${stamp}.json`;
  const targetPath = path.resolve(BACKUPS_DIR, filename);
  if (!targetPath.startsWith(BACKUPS_DIR + path.sep)) {
    throw new Error('Invalid backup path.');
  }

  const snapshotPayload = JSON.stringify(db, null, 2);
  fs.writeFileSync(targetPath, snapshotPayload, 'utf8');
  const checksum = crypto.createHash('sha256').update(snapshotPayload).digest('hex');

  const record: BackupRecord = {
    id: createId('bak'),
    filename,
    type,
    status: 'COMPLETED',
    sizeBytes: Buffer.byteLength(snapshotPayload, 'utf8'),
    checksum,
    counts: {
      products: db.products.length,
      orders: db.orders.length,
      customers: db.users.filter((u) => u.role === 'customer').length,
      categories: db.categories.length,
      pages: db.pages.length,
      coupons: db.coupons.length,
    },
    createdBy: actorEmail,
    createdAt: new Date().toISOString(),
  };

  db.backups.unshift(record);
  writeDb(db);
  return record;
}

export function verifyBackupFile(record: BackupRecord): { valid: boolean; error?: string } {
  ensureDirs();
  const targetPath = path.resolve(BACKUPS_DIR, path.basename(record.filename));
  if (!targetPath.startsWith(BACKUPS_DIR + path.sep) || !fs.existsSync(targetPath)) {
    return { valid: false, error: 'Backup file not found on server disk.' };
  }
  const raw = fs.readFileSync(targetPath, 'utf8');
  const checksum = crypto.createHash('sha256').update(raw).digest('hex');
  if (checksum !== record.checksum) {
    return { valid: false, error: 'Checksum mismatch — backup file may be corrupted.' };
  }
  JSON.parse(raw);
  return { valid: true };
}

export function restoreBackupSnapshot(backupId: string, actorEmail: string): BackupRecord {
  const currentDb = readDb();
  const targetRecord = currentDb.backups.find((b) => b.id === backupId);
  if (!targetRecord) {
    throw new Error('Backup record not found.');
  }

  const verification = verifyBackupFile(targetRecord);
  if (!verification.valid) {
    throw new Error(verification.error || 'Backup verification failed.');
  }

  // Create pre-restore safety snapshot before overwriting
  const safetyRecord = createBackupSnapshot(currentDb, actorEmail, 'auto-pre-restore');

  const targetPath = path.resolve(BACKUPS_DIR, path.basename(targetRecord.filename));
  const raw = fs.readFileSync(targetPath, 'utf8');
  const restoredState = JSON.parse(raw) as DatabaseState;

  // Preserve backup history & pre-restore snapshot in restored state
  const mergedBackups = [
    safetyRecord,
    ...currentDb.backups.filter((b) => b.id !== safetyRecord.id),
  ];

  cachedState = null;
  writeDb({
    ...restoredState,
    backups: mergedBackups,
  });
  const finalDb = readDb();
  recordActivity(finalDb, {
    actorEmail,
    actorRole: 'Super Admin',
    action: 'RESTORE_BACKUP',
    module: 'backups',
    recordId: targetRecord.id,
    summary: `Restored database snapshot ${targetRecord.filename} (pre-restore snapshot saved as ${safetyRecord.filename})`,
    result: 'SUCCESS',
  });
  writeDb(finalDb);
  return safetyRecord;
}

export function sanitizeUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    adminRole: user.adminRole,
    permissions: user.permissions,
    isActive: user.isActive !== false,
    customerStatus: user.customerStatus,
    adminNotes: user.adminNotes,
    mustChangeAccessCode: Boolean(user.mustChangeAccessCode),
    lastLoginAt: user.lastLoginAt,
    addresses: user.addresses,
    createdAt: user.createdAt,
  };
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

export type { CustomerAddress, UserRole };
