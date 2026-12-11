export type UserRole = 'customer' | 'admin';

export type AdminRoleName =
  | 'Super Admin'
  | 'Administrator'
  | 'Store Manager'
  | 'Product Manager'
  | 'Order Manager'
  | 'Inventory Manager'
  | 'Content Manager'
  | 'Customer Support';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  | 'export'
  | 'publish'
  | 'manageSettings';

export type PermissionModule =
  | 'dashboard'
  | 'products'
  | 'categories'
  | 'collections'
  | 'orders'
  | 'inventory'
  | 'customers'
  | 'inquiries'
  | 'reviews'
  | 'homepage'
  | 'media'
  | 'pages'
  | 'coupons'
  | 'seo'
  | 'settings'
  | 'users'
  | 'notifications'
  | 'logs'
  | 'backups'
  | 'security';

export type AdminPermissionMatrix = Record<PermissionModule, PermissionAction[]>;

export type OrderStatus =
  | 'NEW'
  | 'PENDING'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'PACKED'
  | 'SHIPPED'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'RETURNED'
  | 'REFUNDED';

export type PaymentStatus = 'UNPAID' | 'PENDING_VERIFICATION' | 'PAID' | 'REFUNDED';

export type PaymentMethod = 'COD' | 'BANK_TRANSFER' | 'JAZZCASH_EASYPAISA' | 'CARD';

export type ProductGender = 'men' | 'women';

export type ProductStatus = 'Active' | 'Draft' | 'Archived' | 'Out of Stock';

export interface ProductColor {
  name: string;
  hex: string;
}

export interface ProductVariant {
  id: string;
  sku: string;
  size: string;
  color: string;
  stockQuantity: number;
  priceOverride?: number | null;
}

export interface Product {
  id: string;
  slug: string;
  sku: string;
  name: string;
  shortDescription?: string;
  description: string;
  gender: ProductGender;
  category: string;
  subcategory?: string;
  brand?: string;
  tags?: string[];
  status?: ProductStatus;
  price: number;
  discountPrice: number | null;
  costPrice?: number | null;
  images: string[];
  isSampleVisual: boolean;
  sizes: string[];
  colors: ProductColor[];
  variants?: ProductVariant[];
  relatedProductIds?: string[];
  fabricDetails: string;
  stockQuantity: number;
  lowStockThreshold: number;
  isPublished: boolean;
  isFeatured: boolean;
  isNewArrival: boolean;
  isBestSeller: boolean;
  seasonalTag: string;
  seoTitle?: string;
  seoDescription?: string;
  ogImage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  gender: ProductGender | 'unisex';
  parentId: string | null;
  description: string;
  imageUrl: string;
  displayOrder: number;
  isActive: boolean;
  seoTitle?: string;
  seoDescription?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerAddress {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  city: string;
  address: string;
  isDefault: boolean;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  adminRole?: AdminRoleName;
  permissions?: Partial<AdminPermissionMatrix>;
  isActive?: boolean;
  customerStatus?: 'Active' | 'VIP' | 'Suspended';
  adminNotes?: string;
  mustChangeAccessCode?: boolean;
  lastLoginAt?: string;
  addresses: CustomerAddress[];
  createdAt: string;
}

export interface OrderItem {
  productId: string;
  sku: string;
  name: string;
  image: string;
  size: string;
  color: string;
  price: number;
  quantity: number;
}

export interface OrderNoteEntry {
  id: string;
  note: string;
  actorEmail: string;
  createdAt: string;
}

export interface OrderStatusHistoryEntry {
  id: string;
  fromStatus: string;
  toStatus: string;
  note: string;
  actorEmail: string;
  createdAt: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  city: string;
  deliveryAddress: string;
  paymentMethod: PaymentMethod;
  paymentStatus?: PaymentStatus;
  paymentNote: string;
  orderNote?: string;
  trackingNumber?: string;
  couponCode?: string;
  couponDiscount?: number;
  items: OrderItem[];
  subtotal: number;
  discountTotal: number;
  deliveryCharges: number;
  totalAmount: number;
  status: OrderStatus;
  stockDeducted?: boolean;
  internalNotes?: OrderNoteEntry[];
  statusHistory?: OrderStatusHistoryEntry[];
  clientOrderKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryLog {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  variantSku?: string;
  type: 'STOCK_IN' | 'STOCK_OUT' | 'ORDER_DEDUCTION' | 'ORDER_RESTORE' | 'ADJUSTMENT';
  quantityDelta: number;
  previousStock: number;
  newStock: number;
  note: string;
  actorEmail: string;
  createdAt: string;
}

export type ReviewStatus = 'Approved' | 'Pending' | 'Rejected' | 'Hidden';

export interface Review {
  id: string;
  customerName: string;
  city: string;
  rating: number;
  comment: string;
  productName: string;
  productId?: string;
  productSlug?: string;
  fitFeedback?: 'Runs Small' | 'True to Size' | 'Relaxed Fit';
  photoUrl?: string;
  verifiedPurchase: boolean;
  status?: ReviewStatus;
  moderatedBy?: string;
  moderatedAt?: string;
  createdAt: string;
}

export type InquiryStatus = 'New' | 'Read' | 'In Progress' | 'Replied' | 'Closed';

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  read?: boolean;
  inquiryStatus?: InquiryStatus;
  adminReplyNote?: string;
  updatedAt?: string;
  createdAt: string;
}

export interface HeroSlide {
  id: string;
  imageUrl: string;
  alt: string;
  targetPath: string;
  heading?: string;
  subtitle?: string;
  buttonText?: string;
  enabled?: boolean;
  displayOrder?: number;
  scheduleStart?: string;
  scheduleEnd?: string;
}

export interface HomepageSectionConfig {
  id: string;
  type:
    | 'hero'
    | 'mens_collection'
    | 'womens_collection'
    | 'curated_collections'
    | 'categories'
    | 'promo_banner'
    | 'brand_story'
    | 'reviews'
    | 'lookbook'
    | 'newsletter';
  title: string;
  subtitle?: string;
  enabled: boolean;
  displayOrder: number;
  ctaText?: string;
  ctaPath?: string;
  imageUrl?: string;
}

export interface WebsitePage {
  id: string;
  title: string;
  slug: string;
  kicker?: string;
  content: string;
  sections?: { heading: string; body: string }[];
  status: 'Published' | 'Draft';
  isSystemDefault?: boolean;
  seoTitle?: string;
  seoDescription?: string;
  updatedAt: string;
  createdAt: string;
}

export interface MediaFile {
  id: string;
  filename: string;
  url: string;
  mimeType: string;
  category: 'product' | 'banner' | 'logo' | 'category' | 'video' | 'general';
  sizeBytes: number;
  alt?: string;
  createdAt: string;
}

export interface Coupon {
  id: string;
  code: string;
  description: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  maxDiscountAmount?: number | null;
  minOrderValue: number;
  maxUses: number | null;
  usedCount: number;
  expiresAt: string | null;
  isActive: boolean;
  applicableProductIds: string[];
  applicableCategories: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AdminNotification {
  id: string;
  type:
    | 'order'
    | 'customer'
    | 'inquiry'
    | 'low_stock'
    | 'out_of_stock'
    | 'review'
    | 'payment'
    | 'security'
    | 'system';
  title: string;
  message: string;
  linkTab?: string;
  recordId?: string;
  read: boolean;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  module: string;
  recordId?: string;
  summary: string;
  changes?: Record<string, unknown>;
  result: 'SUCCESS' | 'FAILURE' | 'DENIED';
  createdAt: string;
}

export interface LoginAttemptRecord {
  id: string;
  email: string;
  role: string;
  status: 'SUCCESS' | 'FAILED' | 'LOCKED';
  ip: string;
  userAgent: string;
  reason?: string;
  createdAt: string;
}

export interface BackupRecord {
  id: string;
  filename: string;
  type: 'manual' | 'auto-pre-restore';
  status: 'COMPLETED' | 'VERIFIED' | 'FAILED';
  sizeBytes: number;
  checksum: string;
  counts: {
    products: number;
    orders: number;
    customers: number;
    categories: number;
    pages: number;
    coupons: number;
  };
  createdBy: string;
  createdAt: string;
}

export interface ManualPaymentOption {
  id: string;
  method: Exclude<PaymentMethod, 'COD'>;
  name: string;
  accountTitle: string;
  accountNumber: string;
  bankName: string;
  instructions: string;
  enabled: boolean;
}

export interface PolicySectionContent {
  heading: string;
  body: string;
}

export interface AboutContent {
  heading?: string;
  brandIntroduction: string;
  ourStory: string;
  ourMission: string;
  ourVision: string;
  commitmentToQuality: string;
  customerSatisfaction: string;
  brandImages?: string[];
}

export interface ShippingPolicyContent {
  orderProcessing: string;
  shippingInformation: string;
  deliveryAreas: string;
  estimatedDeliveryTime: string;
  trackingInformation: string;
  delayedOrders: string;
  contactSupport: string;
}

export interface ReturnPolicyContent {
  returnEligibility: string;
  exchangeConditions: string;
  damagedProducts: string;
  incorrectProducts: string;
  returnRequestProcess: string;
  refundProcess: string;
  nonReturnableItems: string;
  customerSupport: string;
}

export interface PrivacyPolicyContent {
  informationCollection: string;
  nameAndPhone: string;
  deliveryAddress: string;
  orderInformation: string;
  dataUsage: string;
  dataProtection: string;
  thirdPartyServices: string;
  cookies: string;
  customerRights: string;
  contactInformation: string;
}

export interface TermsPolicyContent {
  websiteUsage: string;
  productInformation: string;
  pricing: string;
  orders: string;
  payments: string;
  cashOnDelivery: string;
  cancellations: string;
  productAvailability: string;
  customerResponsibilities: string;
}

export interface FooterLinkItem {
  id: string;
  label: string;
  to: string;
  enabled: boolean;
}

export interface FooterContent {
  logoUrl?: string;
  brandBlurb: string;
  serviceHours: string;
  copyrightText: string;
  showNewsletter?: boolean;
  newsletterHeading?: string;
  newsletterSubtitle?: string;
  quickLinks?: FooterLinkItem[];
  infoLinks?: FooterLinkItem[];
  footerDesign?: 'editorial' | 'minimal';
}

export interface BrandColors {
  primary: string;
  accent: string;
  background: string;
  surface: string;
  text: string;
}

export interface TypographySettings {
  headingFont: string;
  bodyFont: string;
}

export interface HeaderNavItem {
  id: string;
  label: string;
  to: string;
  enabled: boolean;
  displayOrder: number;
  highlight?: boolean;
}

export interface HeaderConfig {
  showAnnouncement: boolean;
  showSearch: boolean;
  showAccount: boolean;
  showWishlist: boolean;
  showCart: boolean;
  layout: 'centered' | 'classic';
  navItems: HeaderNavItem[];
}

export interface CollectionConfig {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  filterType: 'all' | 'gender' | 'new_arrivals' | 'best_sellers' | 'ready_made' | 'categories';
  gender?: ProductGender;
  categoryNames?: string[];
  displayOrder: number;
  isActive: boolean;
}

export interface ShippingConfig {
  deliveryCharges: number;
  freeDeliveryThreshold: number;
  estimatedDeliveryDays: string;
  deliveryLocations: string[];
  codEnabled: boolean;
  enabledOrderStatuses: OrderStatus[];
}

export interface SeoSettings {
  homeTitle: string;
  homeDescription: string;
  ogImage: string;
  canonicalBaseUrl: string;
  robotsIndex: boolean;
  robotsFollow: boolean;
  robotsCustom?: string;
}

export interface SecuritySettings {
  sessionTtlHours: number;
  maxFailedLogins: number;
  lockoutMinutes: number;
  requireStrongPasswords: boolean;
}

export interface NotificationPrefs {
  onNewOrder: boolean;
  onNewCustomer: boolean;
  onNewInquiry: boolean;
  onLowStock: boolean;
  onNewReview: boolean;
  onSecurityEvent: boolean;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface StoreSettings {
  storeName: string;
  slogan: string;
  storeDescription: string;
  logoUrl?: string;
  faviconUrl?: string;
  maintenanceMode?: boolean;
  maintenanceMessage?: string;
  homepageBackground?: string;
  footerBackground?: string;
  faqItems?: FaqItem[];
  whatsappNumber: string;
  contactEmail: string;
  contactPhone: string;
  storeAddress: string;
  currency: string;
  deliveryCharges: number;
  freeDeliveryThreshold: number;
  manualPaymentOptions: ManualPaymentOption[];
  socialLinks: {
    facebook: string;
    instagram: string;
    tiktok: string;
    youtube: string;
    other?: string;
  };
  heroBanner: {
    title: string;
    subtitle: string;
    ctaPrimary: string;
    ctaSecondary: string;
    imageUrl: string;
  };
  heroSlides?: HeroSlide[];
  homepageSections?: HomepageSectionConfig[];
  promoBanner: {
    announcementText: string;
    title: string;
    subtitle: string;
    imageUrl: string;
  };
  footerContent: FooterContent;
  aboutContent: AboutContent;
  shippingPolicy: ShippingPolicyContent;
  returnPolicy: ReturnPolicyContent;
  privacyPolicy: PrivacyPolicyContent;
  termsPolicy: TermsPolicyContent;
  seo?: SeoSettings;
  security?: SecuritySettings;
  notificationPrefs?: NotificationPrefs;
  brandColors?: BrandColors;
  typography?: TypographySettings;
  headerConfig?: HeaderConfig;
  collections?: CollectionConfig[];
  shippingConfig?: ShippingConfig;
  rolePermissionsOverrides?: Partial<Record<AdminRoleName, Partial<AdminPermissionMatrix>>>;
  dataVersion?: number;
}

export interface CartItem {
  productId: string;
  sku: string;
  slug: string;
  name: string;
  image: string;
  size: string;
  color: string;
  price: number;
  originalPrice: number;
  quantity: number;
  maxStock: number;
}
