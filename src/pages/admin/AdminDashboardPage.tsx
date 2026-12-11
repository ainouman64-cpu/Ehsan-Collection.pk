import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Bell,
  Boxes,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Copy,
  Crown,
  DatabaseBackup,
  Eye,
  EyeOff,
  FileText,
  FolderTree,
  Globe,
  History,
  Image as ImageIcon,
  KeyRound,
  Layers,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Maximize2,
  Menu,
  MessageSquare,
  Minimize2,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Star,
  Store,
  Tag,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { useStore } from '../../context/StoreContext';
import { apiRequest, getAdminToken, setAdminToken } from '../../lib/api';
import { formatPKR, formatShortDate } from '../../lib/format';
import type {
  ActivityLog,
  AdminNotification,
  BackupRecord,
  CollectionConfig,
  ContactMessage,
  Coupon,
  InventoryLog,
  LoginAttemptRecord,
  NotificationPrefs,
  Order,
  OrderStatus,
  Product,
  PublicUser,
  Review,
  SecuritySettings,
  StoreSettings,
  WebsitePage,
} from '../../types';
import { AdminCategoriesTab, AdminCollectionsTab, AdminCouponsTab, AdminMediaTab } from './AdminCatalogTabs';
import type { AdminCategoryItem, AdminMediaItem } from './AdminCatalogTabs';
import {
  AdminBannersTab,
  AdminHeaderNavTab,
  AdminHomepageTab,
  AdminPagesTab,
  AdminSeoTab,
} from './AdminExperienceTabs';
import {
  AdminActivityLogsTab,
  AdminBackupsTab,
  AdminNotificationsTab,
  AdminRolesTab,
  AdminSecurityTab,
} from './AdminGovernanceTabs';
import {
  AdminCustomersTab,
  AdminInventoryTab,
  AdminMessagesTab,
  AdminOrdersTab,
  AdminReportsTab,
  AdminReviewsTab,
  AdminSettingsTab,
} from './AdminOperationsTabs';
import type { CustomerRecord, InventoryProductItem } from './AdminOperationsTabs';
import { AdminProductsTab } from './AdminProductsTab';

const CLIENT_INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes automatic inactivity logout

type SidebarSectionId =
  | 'dashboard'
  | 'products'
  | 'orders'
  | 'customers'
  | 'inventory'
  | 'categories'
  | 'collections'
  | 'coupons'
  | 'cms'
  | 'analytics'
  | 'settings'
  | 'security';

type CmsSubTab = 'homepage' | 'header' | 'banners' | 'pages' | 'media' | 'reviews' | 'inquiries' | 'seo';
type SecuritySubTab = 'vault' | 'roles' | 'notifications' | 'audit' | 'backups';
type DashPreset = 'all' | 'today' | 'yesterday' | '7d' | '30d' | 'this_month' | 'last_month' | 'custom';

interface SidebarItemConfig {
  id: SidebarSectionId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SIDEBAR_ITEMS: SidebarItemConfig[] = [
  { id: 'dashboard', label: 'Dashboard', subtitle: 'Executive Command Center', icon: LayoutDashboard },
  { id: 'products', label: 'Products', subtitle: 'Atelier Catalog & Pricing', icon: Package },
  { id: 'orders', label: 'Orders', subtitle: 'Fulfillment, COD & Invoices', icon: ShoppingBag },
  { id: 'customers', label: 'Customers', subtitle: 'Clientele CRM & Lifetime Spend', icon: Users },
  { id: 'inventory', label: 'Inventory', subtitle: 'Stock Levels & Movement Ledger', icon: Boxes },
  { id: 'categories', label: 'Categories', subtitle: 'Department & Category Tree', icon: FolderTree },
  { id: 'collections', label: 'Collections', subtitle: 'Curated Storefront Collections', icon: Layers },
  { id: 'coupons', label: 'Discounts & Coupons', subtitle: 'Promo Codes & Spend Caps', icon: Tag },
  { id: 'cms', label: 'Website CMS', subtitle: 'Homepage, Header, Banners, Pages & SEO', icon: FileText },
  { id: 'analytics', label: 'Analytics & Reports', subtitle: 'Revenue, Profit Margins & Exports', icon: BarChart3 },
  { id: 'settings', label: 'Store Settings', subtitle: 'Branding, Shipping, Payments, Footer & Policies', icon: Settings },
  { id: 'security', label: 'Owner Security & Roles', subtitle: 'Vault, Permissions, Alerts, Audit & Backups', icon: ShieldCheck },
];

const DONUT_PALETTE = ['#111111', '#C69A43', '#D6D2C9', '#8C7355', '#4A4A4A', '#E5D29E'];

interface DashboardData {
  metrics: {
    totalProducts: number;
    activeProducts: number;
    draftProducts: number;
    bestSellersCount?: number;
    totalCategories: number;
    totalOrders: number;
    totalCustomers: number;
    newCustomers: number;
    totalSalesUnits: number;
    totalRevenue: number;
    todayRevenue: number;
    monthlyRevenue: number;
    newOrders?: number;
    pendingOrders: number;
    processingOrders?: number;
    confirmedOrders: number;
    completedOrders: number;
    deliveredOrders?: number;
    refundedOrders?: number;
    cancelledOrders: number;
    lowStockCount: number;
    outOfStockCount: number;
    ordersDeltaPct?: number | null;
    revenueDeltaPct?: number | null;
  };
  bestSelling: {
    productId: string;
    name: string;
    sku: string;
    image: string;
    unitPrice: number;
    unitsSold: number;
    revenue: number;
  }[];
  topCategories?: {
    category: string;
    unitsSold: number;
    revenue: number;
    percentage: number;
  }[];
  salesSeries: { label: string; revenue: number; orders: number }[];
  statusBreakdown: { status: OrderStatus; count: number }[];
  recentOrders: Order[];
  recentActivities: ActivityLog[];
}

interface SecurityCenterData {
  owner: PublicUser | null;
  hasRecoveryKey: boolean;
  lastSuccessfulLogin: LoginAttemptRecord | null;
  securityActivities: ActivityLog[];
  loginHistory: LoginAttemptRecord[];
  security?: SecuritySettings;
  sessionInfo: {
    issuedAt: string | null;
    expiresAt: string | null;
    idleTimeoutMinutes: number;
    serverIdleTimeoutMinutes: number;
    tokenVersion: number;
  };
}

interface SearchResults {
  orders: {
    id: string;
    orderNumber: string;
    customerName: string;
    totalAmount: number;
    status: OrderStatus;
    createdAt: string;
  }[];
  products: {
    id: string;
    name: string;
    sku: string;
    category: string;
    price: number;
    image: string;
    stockQuantity: number;
  }[];
}

type SalesPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-PK', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function getOrderStatusBadge(status: OrderStatus): string {
  switch (status) {
    case 'DELIVERED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'SHIPPED':
    case 'OUT_FOR_DELIVERY':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'CONFIRMED':
    case 'PROCESSING':
    case 'PACKED':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'CANCELLED':
    case 'RETURNED':
    case 'REFUNDED':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'NEW':
      return 'bg-[#F8F5EF] text-[#9E741E] border-[#C69A43]';
    default:
      return 'bg-[#F8F5EF] text-[#6E5636] border-[#C69A43]/40';
  }
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function AdminDashboardPage() {
  const { navigate, settings: contextSettings, needsAdminSetup, refreshAdminSession, refreshStorefront, showToast } = useStore();

  // Auth & Session state
  const [authReady, setAuthReady] = useState(false);
  const [ownerUser, setOwnerUser] = useState<PublicUser | null>(null);
  const [mustChangeCode, setMustChangeCode] = useState(false);

  // Setup & Login state (single Admin Panel Code only)
  const [authView, setAuthView] = useState<'login' | 'setup'>('login');
  const [accessCodeInput, setAccessCodeInput] = useState('');
  const [showAccessCode, setShowAccessCode] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // Dashboard shell & navigation state
  const [activeSection, setActiveSection] = useState<SidebarSectionId>('dashboard');
  const [cmsSubTab, setCmsSubTab] = useState<CmsSubTab>('homepage');
  const [securitySubTab, setSecuritySubTab] = useState<SecuritySubTab>('vault');
  const [focusedOrderId, setFocusedOrderId] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Top nav interactive popovers
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  // Real database payloads — Dashboard & Analytics
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [dashLoading, setDashLoading] = useState(false);
  const [dashPreset, setDashPreset] = useState<DashPreset>('all');
  const [salesPeriod, setSalesPeriod] = useState<SalesPeriod>('monthly');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [hoveredChartIdx, setHoveredChartIdx] = useState<number | null>(null);

  // Real database payloads — Enterprise Workspace Modules
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<AdminCategoryItem[]>([]);
  const [collections, setCollections] = useState<CollectionConfig[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [inventoryProducts, setInventoryProducts] = useState<InventoryProductItem[]>([]);
  const [inventoryLogs, setInventoryLogs] = useState<InventoryLog[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [pages, setPages] = useState<WebsitePage[]>([]);
  const [mediaFiles, setMediaFiles] = useState<AdminMediaItem[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings | null>(null);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [backups, setBackups] = useState<BackupRecord[]>([]);

  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>({
    onNewOrder: true,
    onNewCustomer: true,
    onNewInquiry: true,
    onLowStock: true,
    onNewReview: true,
    onSecurityEvent: true,
  });

  const [securityData, setSecurityData] = useState<SecurityCenterData | null>(null);
  const [secLoading, setSecLoading] = useState(false);

  // Owner Security interactive forms
  const [currentCodeForm, setCurrentCodeForm] = useState('');
  const [newCodeForm, setNewCodeForm] = useState('');
  const [confirmCodeForm, setConfirmCodeForm] = useState('');
  const [showSecCodes, setShowSecCodes] = useState(false);
  const [secBusy, setSecBusy] = useState(false);
  const [secMsg, setSecMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [rotateVerifyCode, setRotateVerifyCode] = useState('');
  const [rotatedKeyOnce, setRotatedKeyOnce] = useState('');
  const [rotateBusy, setRotateBusy] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [idleRemainingMs, setIdleRemainingMs] = useState(CLIENT_INACTIVITY_TIMEOUT_MS);
  const lastActivityRef = useRef<number>(Date.now());

  const handleCopyText = async (text: string, labelId: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(labelId);
      setTimeout(() => setCopiedId((prev) => (prev === labelId ? null : prev)), 2000);
    } catch {
      showToast('Copy failed — please copy manually.', 'error');
    }
  };

  const fetchOwnerProfile = useCallback(async () => {
    try {
      const status = await apiRequest<{
        needsInitialSetup: boolean;
        authenticated: boolean;
        mustChangeAccessCode?: boolean;
      }>('/api/admin/auth/status', { authMode: 'admin' });

      if (status.needsInitialSetup) {
        setOwnerUser(null);
        setAuthView('setup');
        setAuthReady(true);
        return;
      }

      if (!status.authenticated) {
        setOwnerUser(null);
        setAuthView('login');
        setAuthReady(true);
        return;
      }

      const me = await apiRequest<{
        user: PublicUser;
        mustChangeAccessCode?: boolean;
      }>('/api/admin/auth/me', { authMode: 'admin' });
      setOwnerUser(me.user);
      setMustChangeCode(Boolean(me.mustChangeAccessCode ?? me.user.mustChangeAccessCode));
      lastActivityRef.current = Date.now();
      setIdleRemainingMs(CLIENT_INACTIVITY_TIMEOUT_MS);
    } catch {
      setAdminToken(null);
      setOwnerUser(null);
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    fetchOwnerProfile();
  }, [fetchOwnerProfile]);

  useEffect(() => {
    if (needsAdminSetup && !ownerUser) {
      setAuthView('setup');
    }
  }, [needsAdminSetup, ownerUser]);

  const fetchDashboard = useCallback(async () => {
    if (!ownerUser) return;
    setDashLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('period', salesPeriod === 'custom' ? 'daily' : salesPeriod);
      params.set('preset', dashPreset);
      if (dashPreset === 'custom' || salesPeriod === 'custom') {
        if (customStart) params.set('startDate', customStart);
        if (customEnd) params.set('endDate', customEnd);
      }
      const data = await apiRequest<DashboardData>(`/api/admin/dashboard?${params.toString()}`, {
        authMode: 'admin',
      });
      setDashboard(data);
      setHoveredChartIdx(null);
    } catch (err: unknown) {
      showToast((err as Error).message || 'Unable to load dashboard metrics.', 'error');
    } finally {
      setDashLoading(false);
    }
  }, [ownerUser, dashPreset, salesPeriod, customStart, customEnd, showToast]);

  const fetchNotifications = useCallback(async () => {
    if (!ownerUser) return;
    try {
      const res = await apiRequest<{
        notifications: AdminNotification[];
        unreadCount: number;
        prefs?: NotificationPrefs;
      }>('/api/admin/notifications', { authMode: 'admin' });
      setNotifications(res.notifications || []);
      setUnreadCount(res.unreadCount || 0);
      if (res.prefs) setNotifPrefs(res.prefs);
    } catch {
      // ignore transient error
    }
  }, [ownerUser]);

  const fetchSecurity = useCallback(async () => {
    if (!ownerUser) return;
    setSecLoading(true);
    try {
      const res = await apiRequest<SecurityCenterData>('/api/admin/security', {
        authMode: 'admin',
      });
      setSecurityData(res);
    } catch (err: unknown) {
      showToast((err as Error).message || 'Unable to load security history.', 'error');
    } finally {
      setSecLoading(false);
    }
  }, [ownerUser, showToast]);

  const fetchAllWorkspaceData = useCallback(async () => {
    if (!ownerUser) return;
    setWorkspaceLoading(true);
    try {
      const [
        prodRes,
        catRes,
        colRes,
        ordRes,
        invRes,
        custRes,
        msgRes,
        revRes,
        pageRes,
        medRes,
        cpnRes,
        setRes,
        logRes,
        bkpRes,
      ] = await Promise.allSettled([
        apiRequest<{ products: Product[] }>('/api/admin/products', { authMode: 'admin' }),
        apiRequest<{ categories: AdminCategoryItem[] }>('/api/admin/categories', { authMode: 'admin' }),
        apiRequest<{ collections: CollectionConfig[] }>('/api/admin/collections', { authMode: 'admin' }),
        apiRequest<{ orders: Order[] }>('/api/admin/orders', { authMode: 'admin' }),
        apiRequest<{ products: InventoryProductItem[]; logs: InventoryLog[] }>('/api/admin/inventory', { authMode: 'admin' }),
        apiRequest<{ customers: CustomerRecord[] }>('/api/admin/customers', { authMode: 'admin' }),
        apiRequest<{ messages: ContactMessage[] }>('/api/admin/messages', { authMode: 'admin' }),
        apiRequest<{ reviews: Review[] }>('/api/admin/reviews', { authMode: 'admin' }),
        apiRequest<{ pages: WebsitePage[] }>('/api/admin/pages', { authMode: 'admin' }),
        apiRequest<{ media: AdminMediaItem[] }>('/api/admin/media', { authMode: 'admin' }),
        apiRequest<{ coupons: Coupon[] }>('/api/admin/coupons', { authMode: 'admin' }),
        apiRequest<{ settings: StoreSettings }>('/api/admin/settings', { authMode: 'admin' }),
        apiRequest<{ logs: ActivityLog[] }>('/api/admin/activity-logs', { authMode: 'admin' }),
        apiRequest<{ backups: BackupRecord[] }>('/api/admin/backups', { authMode: 'admin' }),
      ]);

      if (prodRes.status === 'fulfilled') setProducts(prodRes.value.products || []);
      if (catRes.status === 'fulfilled') setCategories(catRes.value.categories || []);
      if (colRes.status === 'fulfilled') setCollections(colRes.value.collections || []);
      if (ordRes.status === 'fulfilled') setOrders(ordRes.value.orders || []);
      if (invRes.status === 'fulfilled') {
        setInventoryProducts(invRes.value.products || []);
        setInventoryLogs(invRes.value.logs || []);
      }
      if (custRes.status === 'fulfilled') setCustomers(custRes.value.customers || []);
      if (msgRes.status === 'fulfilled') setMessages(msgRes.value.messages || []);
      if (revRes.status === 'fulfilled') setReviews(revRes.value.reviews || []);
      if (pageRes.status === 'fulfilled') setPages(pageRes.value.pages || []);
      if (medRes.status === 'fulfilled') setMediaFiles(medRes.value.media || []);
      if (cpnRes.status === 'fulfilled') setCoupons(cpnRes.value.coupons || []);
      if (setRes.status === 'fulfilled' && setRes.value.settings) setStoreSettings(setRes.value.settings);
      if (logRes.status === 'fulfilled') setActivityLogs(logRes.value.logs || []);
      if (bkpRes.status === 'fulfilled') setBackups(bkpRes.value.backups || []);
    } finally {
      setWorkspaceLoading(false);
    }
  }, [ownerUser]);

  const refreshWorkspaceAndDash = useCallback(async () => {
    await Promise.all([
      fetchOwnerProfile(),
      fetchAllWorkspaceData(),
      fetchDashboard(),
      fetchNotifications(),
      refreshStorefront({ broadcast: true }),
    ]);
  }, [fetchOwnerProfile, fetchAllWorkspaceData, fetchDashboard, fetchNotifications, refreshStorefront]);

  const navigateToNotificationTab = useCallback((linkTab?: string) => {
    if (!linkTab) {
      setActiveSection('security');
      setSecuritySubTab('notifications');
      return;
    }
    if (linkTab === 'reviews') {
      setActiveSection('cms');
      setCmsSubTab('reviews');
      return;
    }
    if (linkTab === 'inquiries') {
      setActiveSection('cms');
      setCmsSubTab('inquiries');
      return;
    }
    if (
      linkTab === 'homepage' ||
      linkTab === 'header' ||
      linkTab === 'banners' ||
      linkTab === 'pages' ||
      linkTab === 'media' ||
      linkTab === 'seo'
    ) {
      setActiveSection('cms');
      setCmsSubTab(linkTab);
      return;
    }
    if (linkTab === 'security' || linkTab === 'roles' || linkTab === 'backups' || linkTab === 'notifications') {
      setActiveSection('security');
      setSecuritySubTab(
        linkTab === 'backups'
          ? 'backups'
          : linkTab === 'notifications'
            ? 'notifications'
            : linkTab === 'roles'
              ? 'roles'
              : 'vault',
      );
      return;
    }
    const valid = SIDEBAR_ITEMS.some((s) => s.id === linkTab);
    if (valid) {
      setActiveSection(linkTab as SidebarSectionId);
    } else {
      setActiveSection('dashboard');
    }
  }, []);

  useEffect(() => {
    if (!ownerUser) return;
    fetchDashboard();
  }, [ownerUser, fetchDashboard]);

  useEffect(() => {
    if (!ownerUser) return;
    fetchNotifications();
    fetchAllWorkspaceData();
  }, [ownerUser, fetchNotifications, fetchAllWorkspaceData]);

  useEffect(() => {
    if (ownerUser && activeSection === 'security') {
      fetchSecurity();
    }
  }, [ownerUser, activeSection, fetchSecurity]);

  const performSecureLogout = useCallback(
    async (reason?: string) => {
      try {
        if (ownerUser || getAdminToken()) {
          await apiRequest('/api/admin/auth/logout', {
            method: 'POST',
            authMode: 'admin',
          });
        }
      } catch {
        // clear locally regardless
      }
      setAdminToken(null);
      setOwnerUser(null);
      setDashboard(null);
      setSecurityData(null);
      setAccessCodeInput('');
      setAuthView('login');
      await refreshAdminSession();
      showToast(reason || 'Signed out securely.', 'info');
    },
    [ownerUser, refreshAdminSession, showToast],
  );

  // Client-side inactivity auto-logout (15 minutes)
  useEffect(() => {
    if (!ownerUser) return;
    const markActive = () => {
      lastActivityRef.current = Date.now();
    };
    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'] as const;
    events.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));

    const timer = window.setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      const remaining = Math.max(0, CLIENT_INACTIVITY_TIMEOUT_MS - elapsed);
      setIdleRemainingMs(remaining);
      if (remaining === 0) {
        window.clearInterval(timer);
        performSecureLogout('Logged out automatically after 15 minutes of inactivity.');
      }
    }, 1000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, markActive));
      window.clearInterval(timer);
    };
  }, [ownerUser, performSecureLogout]);

  // Global Top Nav Search (debounced)
  useEffect(() => {
    if (!ownerUser) return;
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    const handle = window.setTimeout(async () => {
      setSearchBusy(true);
      try {
        const res = await apiRequest<SearchResults>(`/api/admin/search?q=${encodeURIComponent(q)}`, {
          authMode: 'admin',
        });
        setSearchResults(res);
      } catch {
        setSearchResults(null);
      } finally {
        setSearchBusy(false);
      }
    }, 220);
    return () => window.clearTimeout(handle);
  }, [ownerUser, searchQuery]);

  // Fullscreen state listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      showToast('Fullscreen mode is blocked by the browser frame.', 'info');
    }
  };

  // Initial Setup Handler
  // Single-Code Initial Setup Handler
  const handleInitialSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const code = accessCodeInput.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').trim();
    if (code.length < 4) {
      setAuthError('Admin Panel Code must be at least 4 characters.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await apiRequest<{
        setupComplete: boolean;
        token?: string;
        owner: PublicUser;
      }>('/api/admin/auth/setup', {
        method: 'POST',
        body: JSON.stringify({ accessCode: code }),
      });
      if (res.token) {
        setAdminToken(res.token);
      }
      setOwnerUser(res.owner);
      setMustChangeCode(false);
      setAccessCodeInput('');
      lastActivityRef.current = Date.now();
      setIdleRemainingMs(CLIENT_INACTIVITY_TIMEOUT_MS);
      await refreshAdminSession();
      showToast('Admin Panel Code saved. Welcome to your Dashboard.');
    } catch (err: unknown) {
      setAuthError((err as Error).message || 'Unable to set Admin Panel Code.');
    } finally {
      setAuthLoading(false);
    }
  };

  // Single-Code Admin Panel Login Handler
  const handleOwnerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const sanitizedCode = accessCodeInput.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').trim();
    if (!sanitizedCode) {
      setAuthError('Please enter your Admin Panel Code.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: PublicUser;
        mustChangeAccessCode?: boolean;
      }>('/api/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ accessCode: sanitizedCode }),
      });
      setAdminToken(res.token);
      setOwnerUser(res.user);
      setMustChangeCode(Boolean(res.mustChangeAccessCode));
      setAccessCodeInput('');
      lastActivityRef.current = Date.now();
      setIdleRemainingMs(CLIENT_INACTIVITY_TIMEOUT_MS);
      await refreshAdminSession();
      showToast('Authenticated as Store Owner.');
    } catch (err: unknown) {
      setAuthError((err as Error).message || 'Authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  // Change Access Code Handler (Inside Owner Security)
  const handleChangeAccessCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecMsg(null);
    if (newCodeForm.trim() !== confirmCodeForm.trim()) {
      setSecMsg({ tone: 'err', text: 'New Access Code and confirmation do not match.' });
      return;
    }
    setSecBusy(true);
    try {
      const res = await apiRequest<{ requiresReauth?: boolean; message: string }>('/api/admin/auth/access-code', {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify({
          currentAccessCode: currentCodeForm,
          newAccessCode: newCodeForm,
        }),
      });
      setCurrentCodeForm('');
      setNewCodeForm('');
      setConfirmCodeForm('');
      showToast(res.message, 'success');
      if (res.requiresReauth) {
        setAdminToken(null);
        setOwnerUser(null);
        setAuthView('login');
        await refreshAdminSession();
      }
    } catch (err: unknown) {
      setSecMsg({ tone: 'err', text: (err as Error).message || 'Could not update Access Code.' });
    } finally {
      setSecBusy(false);
    }
  };

  // Rotate Recovery Key Handler
  const handleRotateRecoveryKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecMsg(null);
    setRotateBusy(true);
    try {
      const res = await apiRequest<{ recoveryKey: string }>('/api/admin/auth/recovery-key/rotate', {
        method: 'POST',
        authMode: 'admin',
        body: JSON.stringify({ currentAccessCode: rotateVerifyCode }),
      });
      setRotatedKeyOnce(res.recoveryKey);
      setRotateVerifyCode('');
      showToast('New Owner Recovery Key generated. Save it securely now.');
      fetchSecurity();
    } catch (err: unknown) {
      setSecMsg({ tone: 'err', text: (err as Error).message || 'Could not rotate Recovery Key.' });
    } finally {
      setRotateBusy(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiRequest('/api/admin/notifications/read-all', { method: 'POST', authMode: 'admin' });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const handleMarkOneRead = async (id: string) => {
    try {
      const res = await apiRequest<{ unreadCount: number }>(`/api/admin/notifications/${id}/read`, {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify({ read: true }),
      });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
      setUnreadCount(res.unreadCount);
    } catch {
      // ignore
    }
  };

  // Derived order breakdown mapped to operational fulfillment stages
  const coreOrderOverview = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of dashboard?.statusBreakdown || []) {
      map.set(row.status, row.count);
    }
    const rows = [
      { label: 'New & Pending', count: (map.get('NEW') || 0) + (map.get('PENDING') || 0), bar: 'bg-[#C69A43]' },
      { label: 'Confirmed', count: map.get('CONFIRMED') || 0, bar: 'bg-[#9E741E]' },
      { label: 'Processing & Packed', count: (map.get('PROCESSING') || 0) + (map.get('PACKED') || 0), bar: 'bg-[#111111]' },
      { label: 'Shipped', count: (map.get('SHIPPED') || 0) + (map.get('OUT_FOR_DELIVERY') || 0), bar: 'bg-sky-600' },
      { label: 'Delivered', count: map.get('DELIVERED') || 0, bar: 'bg-emerald-600' },
      {
        label: 'Cancelled / Refunded',
        count: (map.get('CANCELLED') || 0) + (map.get('RETURNED') || 0) + (map.get('REFUNDED') || 0),
        bar: 'bg-rose-600',
      },
    ];
    const total = rows.reduce((s, r) => s + r.count, 0);
    return { rows, total };
  }, [dashboard]);

  // SVG Smooth Gold Area/Line chart coordinates (real DB revenue series)
  const salesChartGeo = useMemo(() => {
    const series = dashboard?.salesSeries || [];
    const width = 640;
    const height = 215;
    const padX = 36;
    const padTop = 26;
    const padBottom = 30;
    const innerW = width - padX * 2;
    const innerH = height - padTop - padBottom;
    const maxRev = Math.max(...series.map((s) => s.revenue), 0);
    const scaleMax = maxRev > 0 ? maxRev * 1.12 : 1;

    const points = series.map((pt, idx) => {
      const x = series.length <= 1 ? padX + innerW / 2 : padX + (idx / (series.length - 1)) * innerW;
      const y = padTop + innerH - (pt.revenue / scaleMax) * innerH;
      return { ...pt, x, y, idx };
    });

    let linePath = '';
    if (points.length === 1) {
      linePath = `M ${padX} ${points[0].y} L ${width - padX} ${points[0].y}`;
    } else if (points.length > 1) {
      linePath = points
        .map((p, idx) => {
          if (idx === 0) return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
          const prev = points[idx - 1];
          const cx = ((prev.x + p.x) / 2).toFixed(1);
          return `C ${cx} ${prev.y.toFixed(1)}, ${cx} ${p.y.toFixed(1)}, ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
        })
        .join(' ');
    }

    const baseLineY = padTop + innerH;
    const areaPath =
      points.length > 1
        ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${baseLineY} L ${points[0].x.toFixed(1)} ${baseLineY} Z`
        : points.length === 1
          ? `M ${padX} ${points[0].y} L ${width - padX} ${points[0].y} L ${width - padX} ${baseLineY} L ${padX} ${baseLineY} Z`
          : '';

    const yTicks = [1, 0.66, 0.33, 0].map((ratio) => ({
      y: padTop + innerH * (1 - ratio),
      val: Math.round(scaleMax * ratio),
    }));

    return { width, height, padX, baseLineY, points, linePath, areaPath, yTicks };
  }, [dashboard]);

  // SVG Donut chart arcs from real DB topCategories
  const donutArcs = useMemo(() => {
    const cats = dashboard?.topCategories || [];
    const total = cats.reduce((s, c) => s + c.revenue, 0);
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    let offsetAcc = 0;
    return cats.map((cat, idx) => {
      const fraction = total > 0 ? cat.revenue / total : 0;
      const dashLength = fraction * circumference;
      const dashOffset = -offsetAcc;
      offsetAcc += dashLength;
      return {
        ...cat,
        color: DONUT_PALETTE[idx % DONUT_PALETTE.length],
        dashArray: `${dashLength.toFixed(2)} ${(circumference - dashLength).toFixed(2)}`,
        dashOffset: dashOffset.toFixed(2),
      };
    });
  }, [dashboard]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#080706] flex items-center justify-center text-[#F5EAD3]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-[#C99A35]" />
          <p className="text-xs uppercase tracking-[0.25em] text-[#C99A35]">Verifying Owner Vault</p>
        </div>
      </div>
    );
  }

  // ============================================================================
  // UNAUTHENTICATED VIEW: LUXURY BLACK & CHAMPAGNE GOLD OWNER AUTH GATE
  // ============================================================================
  if (!ownerUser) {
    return (
      <div className="min-h-screen bg-[#080706] text-[#F7F1E5] relative overflow-hidden flex flex-col justify-between px-4 py-8 sm:py-12">
        {/* Subtle luxury texture & ambient radial gold illumination */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='64' viewBox='0 0 64 64' fill='none'%3E%3Cpath d='M32 4L40 24L60 32L40 40L32 60L24 40L4 32L24 24L32 4Z' stroke='%23D4AF37' stroke-width='0.9'/%3E%3Ccircle cx='32' cy='32' r='6' stroke='%23D4AF37' stroke-width='0.7'/%3E%3C/svg%3E\")",
            backgroundSize: '64px 64px',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top,rgba(201,154,53,0.16)_0%,rgba(8,7,6,0)_58%)]"
        />

        <div className="relative z-10 max-w-md w-full mx-auto flex items-center justify-between text-xs text-[#C9B99B]">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2 hover:text-[#D4AF37] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Return to Storefront
          </button>
          <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.2em] text-[#C99A35]">
            <Lock className="w-3 h-3" /> Private Access
          </span>
        </div>

        <main className="relative z-10 w-full max-w-md mx-auto my-8">
          <div className="bg-[#11100E]/95 border border-[#C99A35]/35 rounded-2xl shadow-[0_30px_90px_rgba(0,0,0,0.75)] p-6 sm:p-8 backdrop-blur-md">
            {/* Brand Crest */}
            <div className="flex flex-col items-center text-center mb-7">
              <div className="bg-[#FAF6EE] rounded-xl px-5 py-2.5 border border-[#C99A35]/40 shadow-md mb-4">
                <BrandLogo variant="footer" className="!shadow-none !border-0 !px-0 !py-0 !bg-transparent" />
              </div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#C99A35]">
                EHSAN COLLECTION
              </p>
              <p className="font-serif italic text-sm text-[#D9C8A9] mt-0.5">Fashion Beyond Trends.</p>
              <div className="w-16 h-px bg-gradient-to-r from-transparent via-[#C99A35]/70 to-transparent mt-3" />
            </div>

            {authError && (
              <div className="mb-5 rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-xs text-rose-200 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            {/* VIEW 1: SINGLE-CODE INITIAL SETUP (ONLY IF NO OWNER CONFIGURED YET) */}
            {authView === 'setup' && (
              <form onSubmit={handleInitialSetup} className="space-y-5">
                <div className="text-center">
                  <h1 className="font-serif text-2xl font-semibold text-[#FAF6EE]">
                    Set Admin Panel Code
                  </h1>
                  <p className="text-xs text-[#B5A58A] mt-1">
                    Create your Admin Panel Code. Only this code will be asked to enter the dashboard.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="setup-admin-code"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-[#D4AF37] mb-2"
                  >
                    Admin Panel Code
                  </label>
                  <div className="relative">
                    <input
                      id="setup-admin-code"
                      type={showAccessCode ? 'text' : 'password'}
                      dir="ltr"
                      autoComplete="off"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      required
                      minLength={4}
                      value={accessCodeInput}
                      onChange={(e) => setAccessCodeInput(e.target.value)}
                      placeholder="Enter Admin Panel Code"
                      className="w-full rounded-xl bg-[#1A1815] border border-[#C99A35]/35 pl-4 pr-12 py-3.5 text-sm font-mono tracking-wider text-[#FAF6EE] placeholder:font-sans placeholder:tracking-normal placeholder:text-[#7D715E] focus:outline-none focus:border-[#D4AF37]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAccessCode((v) => !v)}
                      aria-label={showAccessCode ? 'Hide Code' : 'Show Code'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#C99A35] hover:text-[#F5EAD3] p-1.5 cursor-pointer"
                    >
                      {showAccessCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#B88628] via-[#D4AF37] to-[#B88628] text-[#11100E] font-semibold text-sm py-3.5 shadow-lg hover:brightness-105 disabled:opacity-60 transition cursor-pointer"
                >
                  {authLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                  {authLoading ? 'Saving Code...' : 'Save Code & Open Dashboard'}
                </button>
              </form>
            )}

            {/* VIEW 2: SINGLE-CODE ADMIN PANEL LOGIN */}
            {authView === 'login' && (
              <form onSubmit={handleOwnerLogin} className="space-y-5">
                <div className="text-center">
                  <h1 className="font-serif text-2xl font-semibold text-[#FAF6EE]">
                    Admin Panel Login
                  </h1>
                  <p className="text-xs text-[#B5A58A] mt-1">
                    Enter your Admin Panel Code to open the dashboard.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="owner-access-code"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-[#D4AF37] mb-2"
                  >
                    Admin Panel Code
                  </label>
                  <div className="relative">
                    <input
                      id="owner-access-code"
                      type={showAccessCode ? 'text' : 'password'}
                      dir="ltr"
                      autoComplete="off"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      required
                      value={accessCodeInput}
                      onChange={(e) => setAccessCodeInput(e.target.value)}
                      placeholder="Enter Admin Panel Code"
                      className="w-full rounded-xl bg-[#1A1815] border border-[#C99A35]/35 pl-4 pr-12 py-3.5 text-sm font-mono tracking-wider text-[#FAF6EE] placeholder:font-sans placeholder:tracking-normal placeholder:text-[#7D715E] focus:outline-none focus:border-[#D4AF37]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAccessCode((v) => !v)}
                      aria-label={showAccessCode ? 'Hide Code' : 'Show Code'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#C99A35] hover:text-[#F5EAD3] p-1.5 cursor-pointer"
                    >
                      {showAccessCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#B88628] via-[#D4AF37] to-[#B88628] text-[#11100E] font-semibold text-sm py-3.5 shadow-lg hover:brightness-105 disabled:opacity-60 transition cursor-pointer"
                >
                  {authLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  {authLoading ? 'Verifying Code...' : 'Login to Admin Dashboard'}
                </button>
              </form>
            )}
          </div>
        </main>

        <footer className="relative z-10 text-center text-[11px] text-[#7D715E]">
          EHSAN COLLECTION · Private Store Owner Portal · Session-Protected
        </footer>
      </div>
    );
  }

  // ============================================================================
  // AUTHENTICATED VIEW: ENTERPRISE LUXURY OWNER DASHBOARD & MANAGEMENT CONSOLE
  // ============================================================================
  const activeItemConfig = SIDEBAR_ITEMS.find((i) => i.id === activeSection) || SIDEBAR_ITEMS[0];
  const m = dashboard?.metrics;
  const activeSettings: StoreSettings = storeSettings ||
    contextSettings || {
      storeName: 'EHSAN COLLECTION',
      slogan: 'Quality, Beauty & Trust.',
      storeDescription: 'Fashion Beyond Trends.',
      logoUrl: '/assets/aistudio/Ehsan_Collection_Luxury_Fashion_Logo_e4381714.png',
      faviconUrl: '',
      maintenanceMode: false,
      maintenanceMessage: '',
      homepageBackground: '#FFFFFF',
      footerBackground: '',
      faqItems: [],
      whatsappNumber: '+92 331 8456974',
      contactEmail: 'support@ehsancollection.pk',
      contactPhone: '+92 331 8456974',
      storeAddress: 'Lahore, Pakistan',
      currency: 'PKR',
      deliveryCharges: 250,
      freeDeliveryThreshold: 5000,
      manualPaymentOptions: [],
      socialLinks: { facebook: '', instagram: '', tiktok: '', youtube: '' },
      heroBanner: { title: '', subtitle: '', ctaPrimary: '', ctaSecondary: '', imageUrl: '' },
      heroSlides: [],
      homepageSections: [],
      promoBanner: { announcementText: '', title: '', subtitle: '', imageUrl: '' },
      footerContent: {
        brandBlurb: 'Fashion Beyond Trends.',
        serviceHours: 'Mon - Sat · 10:00 AM - 8:00 PM',
        copyrightText: '© 2026 EHSAN COLLECTION. All Rights Reserved.',
      },
      aboutContent: {
        heading: '',
        brandIntroduction: '',
        ourStory: '',
        ourMission: '',
        ourVision: '',
        commitmentToQuality: '',
        customerSatisfaction: '',
      },
      shippingPolicy: {
        orderProcessing: '',
        shippingInformation: '',
        deliveryAreas: '',
        estimatedDeliveryTime: '',
        trackingInformation: '',
        delayedOrders: '',
        contactSupport: '',
      },
      returnPolicy: {
        returnEligibility: '',
        exchangeConditions: '',
        damagedProducts: '',
        incorrectProducts: '',
        returnRequestProcess: '',
        refundProcess: '',
        nonReturnableItems: '',
        customerSupport: '',
      },
      privacyPolicy: {
        informationCollection: '',
        nameAndPhone: '',
        deliveryAddress: '',
        orderInformation: '',
        dataUsage: '',
        dataProtection: '',
        thirdPartyServices: '',
        cookies: '',
        customerRights: '',
        contactInformation: '',
      },
      termsPolicy: {
        websiteUsage: '',
        productInformation: '',
        pricing: '',
        orders: '',
        payments: '',
        cashOnDelivery: '',
        cancellations: '',
        productAvailability: '',
        customerResponsibilities: '',
      },
    };

  const pendingBadgeCount = m ? (m.newOrders ?? 0) + m.pendingOrders : 0;
  const logoSrc =
    activeSettings.logoUrl?.trim() || '/assets/aistudio/Ehsan_Collection_Luxury_Fashion_Logo_e4381714.png';

  const renderSidebarLinks = (isMobile = false) => (
    <div className="flex-1 flex flex-col justify-between overflow-y-auto py-4 px-3">
      <nav aria-label="Admin Navigation" className="space-y-1">
        {SIDEBAR_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveSection(item.id);
                if (item.id !== 'orders') setFocusedOrderId(null);
                if (isMobile) setMobileSidebarOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-left text-[13px] font-medium transition-all cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-[#D4AF37] via-[#C69A43] to-[#B88628] text-[#111111] shadow-[0_6px_18px_rgba(198,154,67,0.35)] font-semibold'
                  : 'text-[#D9D3C7] hover:bg-[#1A1A1A] hover:text-[#FFFFFF]'
              }`}
              title={sidebarCollapsed && !isMobile ? item.label : undefined}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#111111]' : 'text-[#C69A43]'}`} />
                {(!sidebarCollapsed || isMobile) && <span className="truncate">{item.label}</span>}
              </span>
              {(!sidebarCollapsed || isMobile) && (
                <span className="flex items-center gap-1.5 shrink-0">
                  {item.id === 'orders' && pendingBadgeCount > 0 && (
                    <span
                      className={`min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-bold flex items-center justify-center ${
                        active ? 'bg-[#111111] text-[#D4AF37]' : 'bg-rose-600 text-white'
                      }`}
                    >
                      {pendingBadgeCount}
                    </span>
                  )}
                  <ChevronRight className={`w-3.5 h-3.5 ${active ? 'text-[#111111]' : 'text-[#666055]'}`} />
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Luxury Brand & System Status + Logout */}
      <div className="pt-4 mt-4 border-t border-[#C69A43]/20 space-y-3">
        {(!sidebarCollapsed || isMobile) && (
          <>
            <div className="rounded-xl border border-[#C69A43]/50 bg-[#171512] p-3 text-center">
              <p className="font-serif italic text-sm font-semibold text-[#D4AF37]">Ehsan Collection</p>
              <p className="text-[11px] text-[#C8B89A] mt-0.5">Fashion Beyond Trends</p>
            </div>

            <div className="rounded-xl bg-[#161513] border border-white/10 p-3 relative overflow-hidden">
              <p className="text-[11px] font-semibold text-[#FAF6EE]">System Status</p>
              <div className="flex items-center gap-1.5 mt-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-[11px] text-emerald-300 font-medium">
                  {activeSettings.maintenanceMode ? 'Maintenance Mode' : 'Online'}
                </span>
              </div>
              <p className="text-[10px] text-[#9A9080] mt-1.5">
                Last Login: {formatDateTime(securityData?.lastSuccessfulLogin?.createdAt || ownerUser.lastLoginAt)}
              </p>
              <svg
                aria-hidden="true"
                viewBox="0 0 220 38"
                className="w-full h-7 mt-2 opacity-60"
                preserveAspectRatio="none"
              >
                <path
                  d="M0 28 Q 55 8, 110 22 T 220 12 L 220 38 L 0 38 Z"
                  fill="url(#ecGoldWave)"
                />
                <defs>
                  <linearGradient id="ecGoldWave" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#9E741E" stopOpacity="0.25" />
                    <stop offset="60%" stopColor="#D4AF37" stopOpacity="0.55" />
                    <stop offset="100%" stopColor="#C69A43" stopOpacity="0.15" />
                  </linearGradient>
                </defs>
              </svg>
            </div>
          </>
        )}

        <button
          type="button"
          onClick={() => performSecureLogout()}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium text-rose-300 hover:bg-rose-950/50 hover:text-rose-200 transition cursor-pointer"
          title={sidebarCollapsed && !isMobile ? 'Logout' : undefined}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {(!sidebarCollapsed || isMobile) && <span>Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F5EF] text-[#111111] flex">
      {/* Desktop Matte Black #111111 Sidebar */}
      <aside
        className={`hidden lg:flex flex-col bg-[#111111] text-[#FFFFFF] border-r border-[#C69A43]/25 shrink-0 transition-all duration-200 ${
          sidebarCollapsed ? 'w-[78px]' : 'w-[268px]'
        }`}
      >
        <div className="px-4 py-5 border-b border-[#C69A43]/20 flex flex-col items-center text-center">
          <div className="bg-[#FFFFFF] rounded-xl px-3 py-1.5 shadow-sm border border-[#C69A43]/50">
            <img
              src={logoSrc}
              alt="EHSAN COLLECTION"
              className={`${sidebarCollapsed ? 'h-8' : 'h-11'} w-auto object-contain select-none`}
            />
          </div>
          {!sidebarCollapsed && (
            <div className="mt-2.5">
              <p className="text-[11px] font-semibold tracking-[0.24em] text-[#C69A43]">EHSAN COLLECTION</p>
              <p className="font-serif italic text-xs text-[#C8B89A]">Fashion Beyond Trends.</p>
            </div>
          )}
        </div>
        {renderSidebarLinks(false)}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#111111] text-[#FFFFFF] flex flex-col h-full border-r border-[#C69A43]/30 shadow-2xl">
            <div className="px-4 py-4 border-b border-[#C69A43]/20 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="bg-[#FFFFFF] rounded-lg px-2 py-1">
                  <img src={logoSrc} alt="EHSAN COLLECTION" className="h-8 w-auto object-contain" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.18em] text-[#C69A43]">EHSAN COLLECTION</p>
                  <p className="font-serif italic text-[11px] text-[#C8B89A]">Fashion Beyond Trends.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                className="p-1.5 text-[#C8B89A] hover:text-white cursor-pointer"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSidebarLinks(true)}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Crisp White #FFFFFF Top Navigation Bar */}
        <header className="sticky top-0 z-30 bg-[#FFFFFF]/95 backdrop-blur-md border-b border-[#EAE7E1] px-4 sm:px-6 py-3 flex items-center justify-between gap-3 shadow-[0_2px_12px_rgba(17,17,17,0.03)]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[#EAE7E1] text-[#111111] hover:bg-[#F8F5EF] cursor-pointer"
              aria-label="Open sidebar navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="hidden lg:inline-flex p-2 rounded-lg border border-[#EAE7E1] text-[#111111] hover:bg-[#F8F5EF] cursor-pointer"
              aria-label="Toggle sidebar width"
            >
              {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#9E741E] font-semibold">
                {activeItemConfig.subtitle}
              </p>
              <h1 className="font-serif text-lg sm:text-xl font-semibold text-[#111111] truncate">
                {activeItemConfig.label}
              </h1>
            </div>
          </div>

          {/* Global Search Bar */}
          <div className="relative hidden md:block flex-1 max-w-md mx-2">
            <div className="relative">
              <Search className="w-4 h-4 text-[#C69A43] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search anything... (Orders, Products, SKU)"
                className="w-full rounded-xl bg-[#F8F5EF] border border-[#EAE7E1] pl-10 pr-4 py-2 text-xs text-[#111111] placeholder:text-[#8E7C64] focus:outline-none focus:border-[#C69A43] focus:bg-white transition"
              />
              {searchBusy && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C69A43] absolute right-3 top-1/2 -translate-y-1/2" />
              )}
            </div>
            {searchFocused && searchQuery.trim() && (
              <div className="absolute left-0 right-0 mt-2 bg-white rounded-xl border border-[#EAE7E1] shadow-2xl p-3 z-40 max-h-80 overflow-y-auto space-y-3">
                {!searchResults || (searchResults.orders.length === 0 && searchResults.products.length === 0) ? (
                  <p className="text-xs text-[#7D6B55] py-2 text-center">
                    {searchBusy ? 'Searching store database...' : `No matching orders or products for "${searchQuery}".`}
                  </p>
                ) : (
                  <>
                    {searchResults.orders.length > 0 && (
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#9E741E] mb-1.5">
                          Matching Orders
                        </p>
                        <div className="space-y-1">
                          {searchResults.orders.map((o) => (
                            <button
                              key={o.id}
                              type="button"
                              onClick={() => {
                                setFocusedOrderId(o.id);
                                setActiveSection('orders');
                                setSearchFocused(false);
                              }}
                              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[#F8F5EF] text-left text-xs cursor-pointer"
                            >
                              <span>
                                <span className="font-mono font-semibold text-[#111111]">{o.orderNumber}</span>
                                <span className="text-[#7D6B55] ml-2">{o.customerName}</span>
                              </span>
                              <span className="font-semibold tabular-nums text-[#9E741E]">
                                {formatPKR(o.totalAmount)}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {searchResults.products.length > 0 && (
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#9E741E] mb-1.5">
                          Matching Products
                        </p>
                        <div className="space-y-1">
                          {searchResults.products.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setActiveSection('products');
                                setSearchFocused(false);
                              }}
                              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[#F8F5EF] text-left text-xs cursor-pointer"
                            >
                              <span className="truncate pr-2">
                                <span className="font-medium text-[#111111]">{p.name}</span>
                                <span className="text-[#7D6B55] ml-1.5 font-mono text-[11px]">{p.sku}</span>
                              </span>
                              <span className="font-semibold tabular-nums text-[#111111] shrink-0">
                                {formatPKR(p.price)}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            {activeSettings.maintenanceMode && (
              <button
                type="button"
                onClick={() => setActiveSection('settings')}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-300 text-[11px] font-semibold text-amber-800 cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5" /> Maintenance ON
              </button>
            )}

            <div
              className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#F8F5EF] border border-[#EAE7E1] text-[11px] font-mono text-[#6E5636]"
              title="Automatic inactivity logout countdown"
            >
              <Clock3 className="w-3.5 h-3.5 text-[#C69A43]" />
              <span>Idle: {formatCountdown(idleRemainingMs)}</span>
            </div>

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen((v) => !v);
                  setProfileOpen(false);
                }}
                aria-label="Notifications"
                className="relative p-2 rounded-xl border border-[#EAE7E1] bg-white hover:bg-[#F8F5EF] text-[#111111] transition cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl border border-[#EAE7E1] shadow-2xl z-40 overflow-hidden">
                  <div className="px-4 py-3 bg-[#F8F5EF] border-b border-[#EAE7E1] flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#111111]">
                      Notifications ({unreadCount} unread)
                    </span>
                    <div className="flex items-center gap-3">
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          className="text-[11px] font-medium text-[#9E741E] hover:underline cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setNotificationsOpen(false);
                          setActiveSection('security');
                          setSecuritySubTab('notifications');
                        }}
                        className="text-[11px] font-semibold text-[#111111] hover:underline cursor-pointer"
                      >
                        Center
                      </button>
                    </div>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#EAE7E1]">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-[#7D6B55] text-center">No notifications recorded yet.</p>
                    ) : (
                      notifications.slice(0, 10).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={async () => {
                            await handleMarkOneRead(n.id);
                            setNotificationsOpen(false);
                            navigateToNotificationTab(n.linkTab);
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-[#F8F5EF] transition cursor-pointer ${
                            !n.read ? 'bg-[#C69A43]/10' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-[#111111]">{n.title}</p>
                            {!n.read && <span className="w-2 h-2 rounded-full bg-[#C69A43] shrink-0 mt-1" />}
                          </div>
                          <p className="text-[11px] text-[#5F4D3A] mt-0.5 line-clamp-2">{n.message}</p>
                          <p className="text-[10px] text-[#8E7C64] mt-1">{formatDateTime(n.createdAt)}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Fullscreen Button */}
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              className="hidden sm:inline-flex p-2 rounded-xl border border-[#EAE7E1] bg-white hover:bg-[#F8F5EF] text-[#111111] transition cursor-pointer"
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {/* Owner Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotificationsOpen(false);
                }}
                className="inline-flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-xl border border-[#EAE7E1] bg-[#F8F5EF] hover:bg-[#EAE7E1]/60 transition cursor-pointer"
              >
                <span className="w-7 h-7 rounded-lg bg-[#111111] text-[#C69A43] font-serif font-bold text-sm flex items-center justify-center">
                  {ownerUser.name.charAt(0).toUpperCase()}
                </span>
                <span className="hidden sm:flex flex-col text-left leading-tight">
                  <span className="text-xs font-semibold text-[#111111]">{ownerUser.name}</span>
                  <span className="text-[10px] text-[#9E741E]">Store Owner</span>
                </span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl border border-[#EAE7E1] shadow-2xl z-40 p-4 space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-[#111111]">{ownerUser.name}</p>
                    <p className="text-[11px] text-[#6E5636] truncate">{ownerUser.email}</p>
                    <span className="inline-flex items-center gap-1 mt-1.5 text-[10px] uppercase tracking-wider font-semibold text-[#9E741E] bg-[#F8F5EF] px-2 py-0.5 rounded border border-[#C69A43]/35">
                      <UserCheck className="w-3 h-3" /> Single Store Owner
                    </span>
                  </div>
                  <div className="h-px bg-[#EAE7E1]" />
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSection('security');
                        setSecuritySubTab('vault');
                        setProfileOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-[#111111] hover:bg-[#F8F5EF] cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-[#C69A43]" />
                      Owner Security Vault
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSection('settings');
                        setProfileOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-[#111111] hover:bg-[#F8F5EF] cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5 text-[#C69A43]" />
                      Store Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/')}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-[#111111] hover:bg-[#F8F5EF] cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5 text-[#C69A43]" />
                      View Live Storefront
                    </button>
                    <button
                      type="button"
                      onClick={() => performSecureLogout()}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Secure Logout
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => performSecureLogout()}
              aria-label="Logout"
              title="Secure Logout"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#111111] text-[#FFFFFF] hover:text-[#C69A43] text-xs font-medium transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </header>

        {/* Initial Access Code Change Reminder Banner */}
        {mustChangeCode && (
          <div className="bg-[#111111] text-[#F8F5EF] border-b border-[#C69A43]/40 px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 text-xs">
              <AlertTriangle className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <span>
                <strong>Security Action Required:</strong> You are signed in with your initial setup Access Code. Set a private custom Owner Access Code now.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveSection('settings');
              }}
              className="self-start sm:self-auto shrink-0 rounded-lg bg-[#C69A43] text-[#111111] px-3 py-1.5 text-xs font-semibold hover:brightness-105 cursor-pointer"
            >
              Change Admin Panel Code
            </button>
          </div>
        )}

        {/* Active Workspace Canvas */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-6">
          {/* ================================================================
              SECTION 1: DASHBOARD (REAL DB METRICS & CHARTS)
          ================================================================ */}
          {activeSection === 'dashboard' && (
            <>
              {/* Luxury Champagne Gold Hero Welcome Banner */}
              <section className="relative overflow-hidden rounded-2xl border border-[#C69A43]/35 bg-gradient-to-r from-[#F4E7CC] via-[#EFE0BE] to-[#DFC590] p-6 sm:p-7 shadow-[0_6px_28px_rgba(17,17,17,0.05)]">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-12 -top-12 w-72 h-72 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.45)_0%,transparent_70%)]"
                />
                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                  <div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#111111] text-[#D4AF37] text-[10px] font-semibold uppercase tracking-[0.2em] mb-2">
                      <Crown className="w-3 h-3" /> Executive Owner Console
                    </div>
                    <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#111111]">
                      Welcome Back, {ownerUser.name}!
                    </h2>
                    <p className="text-xs sm:text-sm text-[#4A3A28] mt-1">
                      Live revenue, orders, inventory, and client concierge metrics for EHSAN COLLECTION.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <div className="hidden sm:block text-right pr-4 border-r border-[#111111]/15">
                      <p className="font-serif text-lg font-bold tracking-[0.22em] text-[#111111]">
                        EHSAN COLLECTION
                      </p>
                      <p className="font-serif italic text-xs text-[#6E5636]">Fashion Beyond Trends.</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={refreshWorkspaceAndDash}
                        disabled={dashLoading || workspaceLoading}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white/90 hover:bg-white border border-[#C69A43]/40 px-3.5 py-2 text-xs font-semibold text-[#111111] shadow-xs cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 text-[#9E741E] ${dashLoading ? 'animate-spin' : ''}`} />
                        Refresh
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] hover:bg-[#222222] text-[#D4AF37] px-3.5 py-2 text-xs font-semibold shadow-sm cursor-pointer"
                      >
                        <Store className="w-3.5 h-3.5" />
                        Storefront
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* Date Range Preset Strip */}
              <section className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-[#EAE7E1] px-4 py-3 shadow-[0_2px_12px_rgba(17,17,17,0.03)]">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['all', 'All Time'],
                      ['today', 'Today'],
                      ['yesterday', 'Yesterday'],
                      ['7d', '7 Days'],
                      ['30d', '30 Days'],
                      ['this_month', 'This Month'],
                      ['last_month', 'Last Month'],
                      ['custom', 'Custom'],
                    ] as [DashPreset, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setDashPreset(val)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                        dashPreset === val
                          ? 'bg-[#111111] text-[#D4AF37] font-semibold'
                          : 'bg-[#F8F5EF] text-[#4A3A28] hover:bg-[#EAE7E1]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {dashPreset === 'custom' && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <input
                      type="date"
                      value={customStart}
                      onChange={(e) => setCustomStart(e.target.value)}
                      className="rounded-lg bg-[#F8F5EF] border border-[#EAE7E1] px-2.5 py-1 text-xs text-[#111111]"
                    />
                    <span className="text-[#7D6B55]">to</span>
                    <input
                      type="date"
                      value={customEnd}
                      onChange={(e) => setCustomEnd(e.target.value)}
                      className="rounded-lg bg-[#F8F5EF] border border-[#EAE7E1] px-2.5 py-1 text-xs text-[#111111]"
                    />
                  </div>
                )}
              </section>

              {/* Top 6 Executive KPI Cards */}
              <section aria-label="Executive KPIs" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
                {[
                  {
                    label: 'Total Orders',
                    value: m ? m.totalOrders.toLocaleString() : '—',
                    sub: m ? `${m.totalSalesUnits} units ordered` : 'Loading...',
                    delta: m?.ordersDeltaPct ?? null,
                    icon: ShoppingBag,
                    onClick: () => setActiveSection('orders'),
                  },
                  {
                    label: 'Total Revenue',
                    value: m ? formatPKR(m.totalRevenue) : '—',
                    sub: m ? `Today: ${formatPKR(m.todayRevenue)}` : 'Loading...',
                    delta: m?.revenueDeltaPct ?? null,
                    icon: TrendingUp,
                    onClick: () => setActiveSection('analytics'),
                  },
                  {
                    label: 'Total Products',
                    value: m ? m.totalProducts.toLocaleString() : '—',
                    sub: m ? `${m.activeProducts} published · ${m.draftProducts} draft` : 'Loading...',
                    delta: null,
                    icon: Package,
                    onClick: () => setActiveSection('products'),
                  },
                  {
                    label: 'Total Categories',
                    value: m ? m.totalCategories.toLocaleString() : '—',
                    sub: `${
                      (collections.length > 0 ? collections : activeSettings.collections || []).filter(
                        (c) => c.isActive,
                      ).length
                    } active collections`,
                    delta: null,
                    icon: FolderTree,
                    onClick: () => setActiveSection('categories'),
                  },
                  {
                    label: 'Total Customers',
                    value: m ? m.totalCustomers.toLocaleString() : '—',
                    sub: m ? `${m.newCustomers} new this month` : 'Loading...',
                    delta: null,
                    icon: Users,
                    onClick: () => setActiveSection('customers'),
                  },
                  {
                    label: 'Best Sellers',
                    value: m ? (m.bestSellersCount ?? dashboard?.bestSelling.length ?? 0).toLocaleString() : '—',
                    sub: dashboard?.bestSelling[0] ? `Top: ${dashboard.bestSelling[0].name}` : 'Marked best sellers',
                    delta: null,
                    icon: Sparkles,
                    onClick: () => setActiveSection('products'),
                  },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <button
                      key={card.label}
                      type="button"
                      onClick={card.onClick}
                      className="text-left bg-white rounded-2xl border border-[#EAE7E1] hover:border-[#C69A43]/60 p-5 shadow-[0_4px_20px_rgba(17,17,17,0.03)] transition relative overflow-hidden group cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#D4AF37] to-[#C69A43] text-[#111111] flex items-center justify-center shrink-0 shadow-xs">
                          <Icon className="w-5 h-5" />
                        </div>
                        {card.delta !== null && card.delta !== undefined && (
                          <span
                            className={`inline-flex items-center gap-0.5 text-[11px] font-bold px-2 py-0.5 rounded-lg ${
                              card.delta >= 0
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {card.delta >= 0 ? (
                              <TrendingUp className="w-3 h-3" />
                            ) : (
                              <TrendingDown className="w-3 h-3" />
                            )}
                            {Math.abs(card.delta)}%
                          </span>
                        )}
                      </div>
                      <p className="mt-3 text-xs font-medium text-[#6E5636]">{card.label}</p>
                      <p className="mt-1 text-xl sm:text-2xl font-bold text-[#111111] tabular-nums truncate">
                        {card.value}
                      </p>
                      <p className="mt-1 text-[11px] text-[#7D6B55] truncate">{card.sub}</p>
                      <Icon
                        aria-hidden="true"
                        className="w-16 h-16 text-[#EAE7E1]/65 absolute -right-2 -bottom-2 pointer-events-none group-hover:text-[#C69A43]/15 transition-colors"
                      />
                    </button>
                  );
                })}
              </section>

              {/* Operational Stage Strip */}
              <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {[
                  {
                    label: 'New / Pending Orders',
                    val: m ? m.pendingOrders : 0,
                    badge: 'Awaiting Confirmation',
                    tone: 'border-[#C69A43]/35 text-[#9E741E]',
                    target: 'orders' as SidebarSectionId,
                  },
                  {
                    label: 'Processing & In Transit',
                    val: m ? (m.processingOrders ?? m.confirmedOrders) : 0,
                    badge: 'Active Fulfillment',
                    tone: 'border-sky-200 text-sky-700',
                    target: 'orders' as SidebarSectionId,
                  },
                  {
                    label: 'Delivered Orders',
                    val: m ? (m.deliveredOrders ?? m.completedOrders) : 0,
                    badge: 'Completed',
                    tone: 'border-emerald-200 text-emerald-700',
                    target: 'orders' as SidebarSectionId,
                  },
                  {
                    label: 'Cancelled / Refunded',
                    val: m ? m.cancelledOrders : 0,
                    badge: m && m.refundedOrders ? `${m.refundedOrders} refunded` : 'Closed',
                    tone: 'border-rose-200 text-rose-700',
                    target: 'orders' as SidebarSectionId,
                  },
                  {
                    label: 'Low Stock Alerts',
                    val: m ? m.lowStockCount : 0,
                    badge: m ? `${m.outOfStockCount} out of stock` : 'Healthy',
                    tone: m && m.lowStockCount > 0 ? 'border-amber-300 text-amber-800' : 'border-[#EAE7E1] text-[#6E5636]',
                    target: 'inventory' as SidebarSectionId,
                  },
                ].map((st) => (
                  <button
                    key={st.label}
                    type="button"
                    onClick={() => setActiveSection(st.target)}
                    className={`bg-white rounded-xl border ${st.tone} px-4 py-3 text-left hover:bg-[#F8F5EF]/60 transition cursor-pointer`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[#6E5636] truncate">{st.label}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 opacity-60 shrink-0" />
                    </div>
                    <div className="mt-1 flex items-baseline justify-between gap-2">
                      <span className="text-lg font-bold tabular-nums text-[#111111]">{st.val}</span>
                      <span className="text-[10px] font-semibold truncate">{st.badge}</span>
                    </div>
                  </button>
                ))}
              </section>

              {/* Middle Analytics Row: Sales Overview (Gold Area Line SVG) + Sales by Category (Donut SVG) + Recent Activities */}
              <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                {/* 1. Sales Overview Smooth Gold Area/Line Chart */}
                <div className="xl:col-span-5 bg-white rounded-2xl border border-[#EAE7E1] p-5 shadow-[0_4px_20px_rgba(17,17,17,0.03)] flex flex-col justify-between">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <h3 className="font-serif text-lg font-semibold text-[#111111] flex items-center gap-2">
                        <BarChart3 className="w-4 h-4 text-[#C69A43]" /> Sales Overview
                      </h3>
                      <p className="text-[11px] text-[#6E5636]">Net revenue trajectory (non-cancelled)</p>
                    </div>
                    <select
                      aria-label="Sales Chart Granularity"
                      value={salesPeriod}
                      onChange={(e) => setSalesPeriod(e.target.value as SalesPeriod)}
                      className="rounded-lg bg-[#F8F5EF] border border-[#EAE7E1] px-2.5 py-1.5 text-xs font-medium text-[#111111] focus:outline-none focus:border-[#C69A43]"
                    >
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                      <option value="yearly">Yearly</option>
                    </select>
                  </div>

                  {!dashboard || dashboard.salesSeries.length === 0 ? (
                    <div className="h-52 rounded-xl bg-[#F8F5EF] border border-dashed border-[#C69A43]/35 flex flex-col items-center justify-center text-center px-4">
                      <BarChart3 className="w-7 h-7 text-[#C69A43] mb-2" />
                      <p className="text-xs font-medium text-[#4A3A28]">
                        No revenue entries recorded for this timeframe.
                      </p>
                    </div>
                  ) : (
                    <div className="relative">
                      {hoveredChartIdx !== null && salesChartGeo.points[hoveredChartIdx] && (
                        <div className="mb-2 inline-flex items-center gap-2 rounded-lg bg-[#111111] text-[#FFFFFF] px-3 py-1 text-[11px] font-medium shadow-md">
                          <span className="text-[#D4AF37] font-bold">
                            {formatPKR(salesChartGeo.points[hoveredChartIdx].revenue)}
                          </span>
                          <span className="text-[#C8B89A]">·</span>
                          <span>{salesChartGeo.points[hoveredChartIdx].orders} orders</span>
                          <span className="text-[#C8B89A]">({salesChartGeo.points[hoveredChartIdx].label})</span>
                        </div>
                      )}
                      <svg
                        viewBox={`0 0 ${salesChartGeo.width} ${salesChartGeo.height}`}
                        className="w-full h-52 overflow-visible select-none"
                      >
                        <defs>
                          <linearGradient id="ecAreaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#C69A43" stopOpacity="0.34" />
                            <stop offset="100%" stopColor="#C69A43" stopOpacity="0.02" />
                          </linearGradient>
                        </defs>

                        {/* Horizontal dashed grid & Y-axis labels */}
                        {salesChartGeo.yTicks.map((t, i) => (
                          <g key={i}>
                            <line
                              x1={salesChartGeo.padX}
                              y1={t.y}
                              x2={salesChartGeo.width - salesChartGeo.padX}
                              y2={t.y}
                              stroke="#EAE7E1"
                              strokeDasharray="3 3"
                            />
                            <text
                              x={salesChartGeo.padX - 6}
                              y={t.y + 3}
                              textAnchor="end"
                              fontSize="10"
                              fill="#7D6B55"
                            >
                              {t.val >= 1000 ? `${Math.round(t.val / 1000)}k` : t.val}
                            </text>
                          </g>
                        ))}

                        {/* Area Fill & Gold Smooth Line */}
                        {salesChartGeo.areaPath && (
                          <path d={salesChartGeo.areaPath} fill="url(#ecAreaGrad)" />
                        )}
                        {salesChartGeo.linePath && (
                          <path
                            d={salesChartGeo.linePath}
                            fill="none"
                            stroke="#C69A43"
                            strokeWidth="2.8"
                            strokeLinecap="round"
                          />
                        )}

                        {/* Interactive Data Points */}
                        {salesChartGeo.points.map((pt, idx) => {
                          const active = hoveredChartIdx === idx;
                          return (
                            <g
                              key={pt.label}
                              className="cursor-pointer"
                              onMouseEnter={() => setHoveredChartIdx(idx)}
                              onMouseLeave={() => setHoveredChartIdx(null)}
                            >
                              <circle
                                cx={pt.x}
                                cy={pt.y}
                                r={active ? 6 : 4}
                                fill="#FFFFFF"
                                stroke="#C69A43"
                                strokeWidth={active ? 3 : 2.2}
                              />
                              <circle cx={pt.x} cy={pt.y} r={14} fill="transparent" />
                              {(salesChartGeo.points.length <= 7 ||
                                idx === 0 ||
                                idx === salesChartGeo.points.length - 1 ||
                                idx % Math.ceil(salesChartGeo.points.length / 5) === 0) && (
                                <text
                                  x={pt.x}
                                  y={salesChartGeo.height - 6}
                                  textAnchor="middle"
                                  fontSize="10"
                                  fill="#6E5636"
                                >
                                  {pt.label}
                                </text>
                              )}
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  )}
                </div>

                {/* 2. Sales by Category SVG Donut Chart */}
                <div className="xl:col-span-4 bg-white rounded-2xl border border-[#EAE7E1] p-5 shadow-[0_4px_20px_rgba(17,17,17,0.03)] flex flex-col justify-between">
                  <div className="mb-3">
                    <h3 className="font-serif text-lg font-semibold text-[#111111] flex items-center gap-2">
                      <FolderTree className="w-4 h-4 text-[#C69A43]" /> Sales by Category
                    </h3>
                    <p className="text-[11px] text-[#6E5636]">Real revenue contribution by garment category</p>
                  </div>

                  {donutArcs.length === 0 ? (
                    <div className="h-48 rounded-xl bg-[#F8F5EF] border border-dashed border-[#EAE7E1] flex items-center justify-center text-xs text-[#7D6B55]">
                      No category sales data yet.
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row items-center gap-5 my-auto">
                      <div className="relative w-36 h-36 shrink-0">
                        <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                          <circle
                            cx="70"
                            cy="70"
                            r="56"
                            fill="none"
                            stroke="#F8F5EF"
                            strokeWidth="18"
                          />
                          {donutArcs.map((arc) => (
                            <circle
                              key={arc.category}
                              cx="70"
                              cy="70"
                              r="56"
                              fill="none"
                              stroke={arc.color}
                              strokeWidth="18"
                              strokeDasharray={arc.dashArray}
                              strokeDashoffset={arc.dashOffset}
                            />
                          ))}
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                          <span className="text-lg font-bold text-[#111111] tabular-nums">
                            {donutArcs[0].percentage}%
                          </span>
                          <span className="text-[10px] font-medium text-[#6E5636] truncate max-w-[78px]">
                            {donutArcs[0].category}
                          </span>
                        </div>
                      </div>

                      <div className="flex-1 w-full space-y-2.5">
                        {donutArcs.map((arc) => (
                          <div key={arc.category} className="flex items-center justify-between gap-2 text-xs">
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: arc.color }}
                              />
                              <span className="text-[#111111] font-medium truncate">{arc.category}</span>
                            </span>
                            <span className="font-semibold tabular-nums text-[#4A3A28] shrink-0">
                              {arc.percentage}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* 3. Recent Activities */}
                <div className="xl:col-span-3 bg-white rounded-2xl border border-[#EAE7E1] p-5 shadow-[0_4px_20px_rgba(17,17,17,0.03)] flex flex-col">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h3 className="font-serif text-lg font-semibold text-[#111111]">Recent Activities</h3>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSection('security');
                        setSecuritySubTab('audit');
                      }}
                      className="text-xs font-semibold text-[#C69A43] hover:text-[#9E741E] inline-flex items-center gap-1 cursor-pointer"
                    >
                      View All <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {!dashboard || dashboard.recentActivities.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center text-xs text-[#7D6B55] py-8">
                      No activity records logged yet.
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[245px] overflow-y-auto pr-1">
                      {dashboard.recentActivities.slice(0, 6).map((act) => (
                        <div key={act.id} className="flex items-start gap-2.5 text-xs">
                          <span className="p-1.5 rounded-lg bg-[#F8F5EF] border border-[#EAE7E1] text-[#C69A43] shrink-0 mt-0.5">
                            <Activity className="w-3.5 h-3.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-[#111111] truncate">{act.summary}</p>
                            <p className="text-[11px] text-[#7D6B55] mt-0.5">
                              {act.action} · {formatShortDate(act.createdAt)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              {/* Bottom Grid: Recent Orders + Best Selling Products + Order Overview / Quick Manage */}
              <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                {/* Recent Orders Table */}
                <div className="xl:col-span-5 bg-white rounded-2xl border border-[#EAE7E1] p-5 shadow-[0_4px_20px_rgba(17,17,17,0.03)]">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="font-serif text-lg font-semibold text-[#111111]">Recent Orders</h3>
                      <p className="text-[11px] text-[#6E5636]">Latest customer transactions</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveSection('orders')}
                      className="text-xs font-semibold text-[#C69A43] hover:text-[#9E741E] inline-flex items-center gap-1 cursor-pointer"
                    >
                      View All <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#EAE7E1] text-[10px] uppercase tracking-wider text-[#7D6B55]">
                          <th className="py-2.5 pr-3 font-semibold">Order #</th>
                          <th className="py-2.5 px-2 font-semibold">Customer</th>
                          <th className="py-2.5 px-2 font-semibold">Amount</th>
                          <th className="py-2.5 px-2 font-semibold">Status</th>
                          <th className="py-2.5 pl-2 font-semibold text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EAE7E1]/70 text-xs">
                        {!dashboard || dashboard.recentOrders.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-[#7D6B55]">
                              No orders recorded in the database yet.
                            </td>
                          </tr>
                        ) : (
                          dashboard.recentOrders.slice(0, 6).map((ord) => (
                            <tr key={ord.id} className="hover:bg-[#F8F5EF]/60 transition-colors">
                              <td className="py-3 pr-3 font-mono font-semibold text-[#111111] whitespace-nowrap">
                                {ord.orderNumber}
                              </td>
                              <td className="py-3 px-2">
                                <p className="font-medium text-[#111111] truncate max-w-[120px]">{ord.customerName}</p>
                                <p className="text-[10px] text-[#7D6B55]">{formatShortDate(ord.createdAt)}</p>
                              </td>
                              <td className="py-3 px-2 font-semibold tabular-nums text-[#111111] whitespace-nowrap">
                                {formatPKR(ord.totalAmount)}
                              </td>
                              <td className="py-3 px-2 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-lg border text-[10px] font-semibold ${getOrderStatusBadge(
                                    ord.status,
                                  )}`}
                                >
                                  {ord.status}
                                </span>
                              </td>
                              <td className="py-3 pl-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFocusedOrderId(ord.id);
                                    setActiveSection('orders');
                                  }}
                                  aria-label={`Inspect order ${ord.orderNumber}`}
                                  className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-[#EAE7E1] bg-white hover:border-[#C69A43] text-[#111111] cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Best Selling Products with #1/#2/#3 Gold/Silver/Bronze Rank Badges */}
                <div className="xl:col-span-4 bg-white rounded-2xl border border-[#EAE7E1] p-5 shadow-[0_4px_20px_rgba(17,17,17,0.03)]">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="font-serif text-lg font-semibold text-[#111111]">Best Selling Products</h3>
                      <p className="text-[11px] text-[#6E5636]">Ranked by fulfilled unit sales</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveSection('products')}
                      className="text-xs font-semibold text-[#C69A43] hover:text-[#9E741E] inline-flex items-center gap-1 cursor-pointer"
                    >
                      View All <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {!dashboard || dashboard.bestSelling.length === 0 ? (
                    <div className="py-8 text-center text-xs text-[#7D6B55] bg-[#F8F5EF] rounded-xl">
                      No product sales history recorded yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 xl:grid-cols-1 gap-3">
                      {dashboard.bestSelling.slice(0, 3).map((prod, idx) => {
                        const rankColors = [
                          'bg-[#D4AF37] text-[#111111]',
                          'bg-[#D6D2C9] text-[#111111]',
                          'bg-[#B88628] text-white',
                        ];
                        return (
                          <div
                            key={prod.productId}
                            className="p-3 rounded-xl bg-[#F8F5EF]/75 border border-[#EAE7E1] flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="relative w-12 h-14 rounded-lg bg-white border border-[#EAE7E1] overflow-hidden shrink-0">
                                {prod.image ? (
                                  <img
                                    src={prod.image}
                                    alt={prod.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-[#C69A43]">
                                    <Package className="w-4 h-4" />
                                  </div>
                                )}
                                <span
                                  className={`absolute top-1 left-1 w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center shadow-xs ${
                                    rankColors[idx] || 'bg-[#111111] text-[#D4AF37]'
                                  }`}
                                >
                                  {idx + 1}
                                </span>
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#111111] truncate">{prod.name}</p>
                                <p className="text-[11px] font-mono text-[#7D6B55] mt-0.5">
                                  {formatPKR(prod.unitPrice)}
                                </p>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-xs font-bold tabular-nums text-[#9E741E]">
                                {prod.unitsSold} Sold
                              </p>
                              <p className="text-[10px] tabular-nums text-[#6E5636]">{formatPKR(prod.revenue)}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Dark Gold Brand Card + Order Fulfillment Distribution */}
                <div className="xl:col-span-3 space-y-5">
                  <div className="rounded-2xl bg-[#111111] border border-[#C69A43]/45 p-5 text-center relative overflow-hidden shadow-lg">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(198,154,67,0.22)_0%,transparent_70%)]"
                    />
                    <div className="relative z-10">
                      <Crown className="w-6 h-6 text-[#D4AF37] mx-auto mb-2" />
                      <p className="text-xs font-semibold tracking-[0.26em] text-[#D4AF37]">EHSAN</p>
                      <p className="text-[10px] tracking-[0.28em] text-[#FFFFFF]/80 uppercase">COLLECTION</p>
                      <p className="font-serif italic text-base text-[#F8F5EF] mt-2">
                        Luxury Fashion For Everyone
                      </p>
                      <div className="mt-4 flex flex-wrap justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveSection('products')}
                          className="rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#C69A43] text-[#111111] px-3 py-1.5 text-xs font-semibold hover:brightness-105 cursor-pointer"
                        >
                          Manage Catalog
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveSection('cms')}
                          className="rounded-lg border border-[#C69A43]/50 text-[#D4AF37] px-3 py-1.5 text-xs font-semibold hover:bg-white/5 cursor-pointer"
                        >
                          Edit Storefront
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-[#EAE7E1] p-5 shadow-[0_4px_20px_rgba(17,17,17,0.03)]">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="font-serif text-base font-semibold text-[#111111]">Order Pipeline</h3>
                      <span className="text-xs font-bold tabular-nums text-[#9E741E]">
                        {coreOrderOverview.total} Total
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      {coreOrderOverview.rows.map((row) => {
                        const pct =
                          coreOrderOverview.total > 0
                            ? Math.round((row.count / coreOrderOverview.total) * 100)
                            : 0;
                        return (
                          <div key={row.label} className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-medium text-[#111111]">{row.label}</span>
                              <span className="font-mono tabular-nums text-[#6E5636]">
                                {row.count} ({pct}%)
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-[#F8F5EF] overflow-hidden">
                              <div style={{ width: `${pct}%` }} className={`h-full rounded-full ${row.bar}`} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}

          {/* ================================================================
              SECTION 2: PRODUCTS CATALOG MANAGEMENT
          ================================================================ */}
          {activeSection === 'products' && (
            <AdminProductsTab
              products={products}
              categories={categories}
              mediaLibrary={mediaFiles}
              canCreate
              canEdit
              canDelete
              onRefresh={refreshWorkspaceAndDash}
              onNotify={showToast}
            />
          )}

          {/* ================================================================
              SECTION 3: ORDERS & FULFILLMENT MANAGEMENT
          ================================================================ */}
          {activeSection === 'orders' && (
            <AdminOrdersTab
              orders={orders}
              canEdit
              initialFocusOrderId={focusedOrderId}
              onRefresh={refreshWorkspaceAndDash}
              onNotify={showToast}
            />
          )}

          {/* ================================================================
              SECTION 4: CUSTOMERS CRM
          ================================================================ */}
          {activeSection === 'customers' && (
            <AdminCustomersTab
              customers={customers}
              canEdit
              onRefresh={refreshWorkspaceAndDash}
              onNotify={showToast}
            />
          )}

          {/* ================================================================
              SECTION 5: INVENTORY & STOCK LEDGER
          ================================================================ */}
          {activeSection === 'inventory' && (
            <AdminInventoryTab
              inventoryProducts={inventoryProducts}
              logs={inventoryLogs}
              canEdit
              onRefresh={refreshWorkspaceAndDash}
              onNotify={showToast}
            />
          )}

          {/* ================================================================
              SECTION 6: CATEGORIES & COLLECTIONS
          ================================================================ */}
          {activeSection === 'categories' && (
            <AdminCategoriesTab
              categories={categories}
              canCreate
              canEdit
              canDelete
              onRefresh={refreshWorkspaceAndDash}
              onNotify={showToast}
            />
          )}

          {/* ================================================================
              SECTION 6B: CURATED COLLECTIONS MANAGEMENT
          ================================================================ */}
          {activeSection === 'collections' && (
            <AdminCollectionsTab
              collections={collections.length > 0 ? collections : activeSettings.collections || []}
              categories={categories}
              canCreate
              canEdit
              canDelete
              onRefresh={refreshWorkspaceAndDash}
              onNotify={showToast}
            />
          )}

          {/* ================================================================
              SECTION 7: DISCOUNTS & COUPONS
          ================================================================ */}
          {activeSection === 'coupons' && (
            <AdminCouponsTab
              coupons={coupons}
              products={products}
              categories={categories}
              canCreate
              canEdit
              canDelete
              onRefresh={refreshWorkspaceAndDash}
              onNotify={showToast}
            />
          )}

          {/* ================================================================
              SECTION 8: WEBSITE CMS (HOMEPAGE, HEADER, BANNERS, PAGES, MEDIA, REVIEWS, INQUIRIES, SEO)
          ================================================================ */}
          {activeSection === 'cms' && (
            <div className="space-y-5">
              <div className="bg-white rounded-2xl border border-[#EAE7E1] p-2 shadow-[0_2px_12px_rgba(17,17,17,0.03)] flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'homepage', label: 'Homepage & Sections', icon: Store },
                    { id: 'header', label: 'Header & Navigation', icon: SlidersHorizontal },
                    { id: 'banners', label: 'Banners & Slides', icon: ImageIcon },
                    { id: 'pages', label: 'Pages CMS', icon: FileText },
                    { id: 'media', label: 'Media Library', icon: Layers },
                    { id: 'reviews', label: 'Customer Reviews', icon: Star },
                    { id: 'inquiries', label: 'Customer Inquiries', icon: MessageSquare },
                    { id: 'seo', label: 'SEO & Metadata', icon: Globe },
                  ] as { id: CmsSubTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = cmsSubTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCmsSubTab(tab.id)}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-[#111111] text-[#D4AF37] shadow-xs'
                          : 'text-[#4A3A28] hover:bg-[#F8F5EF]'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#D4AF37]' : 'text-[#C69A43]'}`} />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {cmsSubTab === 'homepage' && (
                <AdminHomepageTab
                  settings={activeSettings}
                  canEdit
                  onRefresh={refreshWorkspaceAndDash}
                  onNotify={showToast}
                />
              )}
              {cmsSubTab === 'header' && (
                <AdminHeaderNavTab
                  settings={activeSettings}
                  collections={collections.length > 0 ? collections : activeSettings.collections || []}
                  pages={pages}
                  canEdit
                  onRefresh={refreshWorkspaceAndDash}
                  onNotify={showToast}
                />
              )}
              {cmsSubTab === 'banners' && (
                <AdminBannersTab
                  settings={activeSettings}
                  canEdit
                  onRefresh={refreshWorkspaceAndDash}
                  onNotify={showToast}
                />
              )}
              {cmsSubTab === 'pages' && (
                <AdminPagesTab
                  pages={pages}
                  canCreate
                  canEdit
                  canDelete
                  onNavigate={(path) => navigate(path)}
                  onRefresh={refreshWorkspaceAndDash}
                  onNotify={showToast}
                />
              )}
              {cmsSubTab === 'media' && (
                <AdminMediaTab
                  media={mediaFiles}
                  canCreate
                  canEdit
                  canDelete
                  onRefresh={refreshWorkspaceAndDash}
                  onNotify={showToast}
                />
              )}
              {cmsSubTab === 'reviews' && (
                <AdminReviewsTab
                  reviews={reviews}
                  canPublish
                  canDelete
                  onRefresh={refreshWorkspaceAndDash}
                  onNotify={showToast}
                />
              )}
              {cmsSubTab === 'inquiries' && (
                <AdminMessagesTab
                  messages={messages}
                  canEdit
                  canDelete
                  onRefresh={refreshWorkspaceAndDash}
                  onNotify={showToast}
                />
              )}
              {cmsSubTab === 'seo' && (
                <AdminSeoTab
                  seo={
                    activeSettings.seo || {
                      homeTitle: 'EHSAN COLLECTION — Luxury Pakistani Fashion & Stitchwork',
                      homeDescription: 'Quality, Beauty & Trust.',
                      ogImage: '',
                      canonicalBaseUrl: '',
                      robotsIndex: true,
                      robotsFollow: true,
                      robotsCustom: '',
                    }
                  }
                  canEdit
                  onRefresh={refreshWorkspaceAndDash}
                  onNotify={showToast}
                />
              )}
            </div>
          )}

          {/* ================================================================
              SECTION 9: ANALYTICS & EXECUTIVE REPORTS
          ================================================================ */}
          {activeSection === 'analytics' && (
            <AdminReportsTab
              period={salesPeriod === 'custom' ? 'daily' : salesPeriod}
              setPeriod={(p) => setSalesPeriod(p as SalesPeriod)}
              startDate={customStart}
              setStartDate={setCustomStart}
              endDate={customEnd}
              setEndDate={setCustomEnd}
              orders={orders}
              onNotify={showToast}
            />
          )}

          {/* ================================================================
              SECTION 10: STORE SETTINGS (BRANDING, SHIPPING, MAINTENANCE, FAQS)
          ================================================================ */}
          {activeSection === 'settings' && (
            <AdminSettingsTab
              initialSettings={activeSettings}
              onRefresh={refreshWorkspaceAndDash}
              onNotify={showToast}
            />
          )}

          {/* ================================================================
              SECTION 11: SINGLE OWNER SECURITY VAULT, ALERTS, AUDIT & BACKUPS
          ================================================================ */}
          {activeSection === 'security' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-[#EAE7E1] p-2 shadow-[0_2px_12px_rgba(17,17,17,0.03)] flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'vault', label: 'Owner Access Vault', icon: ShieldCheck },
                      { id: 'roles', label: 'Roles & Permissions', icon: UserCheck },
                      { id: 'notifications', label: 'Notifications Center', icon: Bell },
                      { id: 'audit', label: 'Activity Audit Logs', icon: History },
                      { id: 'backups', label: 'Backups & Restore', icon: DatabaseBackup },
                    ] as { id: SecuritySubTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = securitySubTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSecuritySubTab(tab.id)}
                        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                          active
                            ? 'bg-[#111111] text-[#D4AF37] shadow-xs'
                            : 'text-[#4A3A28] hover:bg-[#F8F5EF]'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#D4AF37]' : 'text-[#C69A43]'}`} />
                        <span>{tab.label}</span>
                        {tab.id === 'notifications' && unreadCount > 0 && (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                            {unreadCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => performSecureLogout()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#111111] text-[#FFFFFF] hover:text-[#C69A43] px-3.5 py-2 text-xs font-semibold shadow-xs cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Logout Current Session
                </button>
              </div>

              {securitySubTab === 'vault' && (
                <div className="space-y-6">
                  {secMsg && (
                    <div
                      className={`rounded-xl px-4 py-3 text-xs border flex items-center gap-2 ${
                        secMsg.tone === 'err'
                          ? 'bg-rose-50 text-rose-800 border-rose-200'
                          : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      }`}
                    >
                      {secMsg.tone === 'err' ? (
                        <AlertTriangle className="w-4 h-4" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      <span>{secMsg.text}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Change Owner Access Code */}
                    <form
                      onSubmit={handleChangeAccessCode}
                      className="bg-white rounded-2xl border border-[#EAE7E1] p-6 shadow-[0_4px_20px_rgba(17,17,17,0.03)] space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="font-serif text-xl font-semibold text-[#111111]">
                            Change Owner Access Code
                          </h3>
                          <p className="text-xs text-[#6E5636]">
                            Updating your Access Code immediately invalidates the old code and terminates all existing sessions.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowSecCodes((v) => !v)}
                          className="text-xs text-[#9E741E] hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          {showSecCodes ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          {showSecCodes ? 'Hide' : 'Show'}
                        </button>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E5636] mb-1">
                          Current Access Code
                        </label>
                        <input
                          type={showSecCodes ? 'text' : 'password'}
                          required
                          value={currentCodeForm}
                          onChange={(e) => setCurrentCodeForm(e.target.value)}
                          placeholder="Enter current Owner Access Code"
                          className="w-full rounded-xl bg-[#F8F5EF] border border-[#EAE7E1] px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:border-[#C69A43] focus:bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E5636] mb-1">
                          New Access Code
                        </label>
                        <input
                          type={showSecCodes ? 'text' : 'password'}
                          required
                          minLength={10}
                          value={newCodeForm}
                          onChange={(e) => setNewCodeForm(e.target.value)}
                          placeholder="Min 10 characters with letters & numbers"
                          className="w-full rounded-xl bg-[#F8F5EF] border border-[#EAE7E1] px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:border-[#C69A43] focus:bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E5636] mb-1">
                          Confirm New Access Code
                        </label>
                        <input
                          type={showSecCodes ? 'text' : 'password'}
                          required
                          minLength={10}
                          value={confirmCodeForm}
                          onChange={(e) => setConfirmCodeForm(e.target.value)}
                          placeholder="Re-enter New Access Code"
                          className="w-full rounded-xl bg-[#F8F5EF] border border-[#EAE7E1] px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:border-[#C69A43] focus:bg-white"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={secBusy}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#B88628] via-[#D4AF37] to-[#B88628] text-[#111111] font-semibold text-xs py-3 shadow-sm hover:brightness-105 disabled:opacity-60 cursor-pointer"
                      >
                        {secBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                        {secBusy ? 'Updating Access Code...' : 'Update Access Code & Sign Out Sessions'}
                      </button>
                    </form>

                    {/* Current Session + Last Successful Login + Recovery Key Vault */}
                    <div className="space-y-6">
                      <div className="bg-white rounded-2xl border border-[#EAE7E1] p-6 shadow-[0_4px_20px_rgba(17,17,17,0.03)] space-y-4">
                        <div className="flex items-center justify-between">
                          <h3 className="font-serif text-xl font-semibold text-[#111111]">
                            Current Session & Last Login
                          </h3>
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                            <ShieldCheck className="w-3.5 h-3.5" /> Active Owner Session
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div className="p-3 rounded-xl bg-[#F8F5EF]">
                            <p className="text-[10px] uppercase tracking-wider text-[#7D6B55]">Owner Identity</p>
                            <p className="font-semibold text-[#111111] mt-0.5">{ownerUser.name}</p>
                            <p className="text-[11px] text-[#6E5636] truncate">{ownerUser.email}</p>
                          </div>
                          <div className="p-3 rounded-xl bg-[#F8F5EF]">
                            <p className="text-[10px] uppercase tracking-wider text-[#7D6B55]">Inactivity Guard</p>
                            <p className="font-mono font-bold text-[#111111] mt-0.5">
                              {formatCountdown(idleRemainingMs)} remaining
                            </p>
                            <p className="text-[11px] text-[#6E5636]">
                              Auto-logout: 15m client / {securityData?.sessionInfo.serverIdleTimeoutMinutes ?? 30}m server
                            </p>
                          </div>
                          <div className="p-3 rounded-xl bg-[#F8F5EF]">
                            <p className="text-[10px] uppercase tracking-wider text-[#7D6B55]">Session Issued / Version</p>
                            <p className="font-medium text-[#111111] mt-0.5">
                              {formatDateTime(securityData?.sessionInfo.issuedAt)}
                            </p>
                            <p className="text-[11px] text-[#6E5636]">
                              Credential v{securityData?.sessionInfo.tokenVersion ?? 1}
                            </p>
                          </div>
                          <div className="p-3 rounded-xl bg-[#F8F5EF]">
                            <p className="text-[10px] uppercase tracking-wider text-[#7D6B55]">Last Successful Login</p>
                            <p className="font-medium text-[#111111] mt-0.5">
                              {formatDateTime(securityData?.lastSuccessfulLogin?.createdAt || ownerUser.lastLoginAt)}
                            </p>
                            <p className="text-[11px] text-[#6E5636] truncate">
                              IP: {securityData?.lastSuccessfulLogin?.ip || 'Current session'}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Rotate Recovery Key */}
                      <form
                        onSubmit={handleRotateRecoveryKey}
                        className="bg-white rounded-2xl border border-[#EAE7E1] p-6 shadow-[0_4px_20px_rgba(17,17,17,0.03)] space-y-3"
                      >
                        <h3 className="font-serif text-lg font-semibold text-[#111111]">
                          Owner Recovery Key Rotation
                        </h3>
                        <p className="text-xs text-[#6E5636]">
                          Generate a new cryptographic Recovery Key and invalidate any previously issued key.
                        </p>
                        {rotatedKeyOnce && (
                          <div className="p-3 rounded-xl bg-[#111111] text-[#F8F5EF] border border-[#C69A43]/50 flex items-center justify-between gap-2">
                            <div>
                              <p className="text-[10px] uppercase tracking-wider text-[#D4AF37]">
                                Save Rotated Recovery Key (Shown Once)
                              </p>
                              <code className="font-mono text-sm font-bold">{rotatedKeyOnce}</code>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyText(rotatedKeyOnce, 'rot-key')}
                              className="px-2.5 py-1.5 rounded-lg bg-[#25211B] text-xs text-[#F5EAD3] inline-flex items-center gap-1 cursor-pointer"
                            >
                              {copiedId === 'rot-key' ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              {copiedId === 'rot-key' ? 'Copied' : 'Copy'}
                            </button>
                          </div>
                        )}
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="password"
                            required
                            value={rotateVerifyCode}
                            onChange={(e) => setRotateVerifyCode(e.target.value)}
                            placeholder="Verify current Access Code"
                            className="flex-1 rounded-xl bg-[#F8F5EF] border border-[#EAE7E1] px-3.5 py-2 text-xs font-mono focus:outline-none focus:border-[#C69A43]"
                          />
                          <button
                            type="submit"
                            disabled={rotateBusy}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#111111] text-[#D4AF37] px-4 py-2 text-xs font-semibold hover:brightness-110 disabled:opacity-60 cursor-pointer"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${rotateBusy ? 'animate-spin' : ''}`} />
                            Regenerate Key
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>

                  {/* Governance Security Thresholds & Login Audit Controls */}
                  <AdminSecurityTab
                    security={
                      securityData?.security ||
                      activeSettings.security || {
                        sessionTtlHours: 168,
                        maxFailedLogins: 5,
                        lockoutMinutes: 15,
                        requireStrongPasswords: true,
                      }
                    }
                    loginHistory={securityData?.loginHistory || []}
                    activeAdmins={1}
                    canManage
                    onRefresh={async () => {
                      await fetchSecurity();
                      await refreshWorkspaceAndDash();
                    }}
                    onNotify={showToast}
                  />

                  {/* Security Activity History */}
                  <div className="bg-white rounded-2xl border border-[#EAE7E1] p-6 shadow-[0_4px_20px_rgba(17,17,17,0.03)]">
                    <h3 className="font-serif text-xl font-semibold text-[#111111] mb-1">
                      Security Activity History
                    </h3>
                    <p className="text-xs text-[#6E5636] mb-4">
                      Credential updates, lockouts, and vault events
                    </p>
                    {secLoading ? (
                      <p className="text-xs text-[#7D6B55] py-6 text-center">Loading security logs...</p>
                    ) : !securityData || securityData.securityActivities.length === 0 ? (
                      <p className="text-xs text-[#7D6B55] py-6 text-center">
                        No security activities recorded yet.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-80 overflow-y-auto pr-1">
                        {securityData.securityActivities.map((act) => (
                          <div
                            key={act.id}
                            className="p-3 rounded-xl bg-[#F8F5EF]/80 border border-[#EAE7E1] text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#111111]">{act.action}</span>
                              <span className="text-[10px] text-[#7D6B55]">
                                {formatDateTime(act.createdAt)}
                              </span>
                            </div>
                            <p className="text-[#5F4D3A] mt-0.5">{act.summary}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {securitySubTab === 'roles' && (
                <AdminRolesTab
                  currentAdminEmail={ownerUser.email}
                  onRefresh={refreshWorkspaceAndDash}
                  onNotify={showToast}
                />
              )}

              {securitySubTab === 'notifications' && (
                <AdminNotificationsTab
                  notifications={notifications}
                  prefs={notifPrefs}
                  canEdit
                  onNavigateTab={navigateToNotificationTab}
                  onRefresh={async () => {
                    await fetchNotifications();
                    await refreshWorkspaceAndDash();
                  }}
                  onNotify={showToast}
                />
              )}

              {securitySubTab === 'audit' && <AdminActivityLogsTab logs={activityLogs} />}

              {securitySubTab === 'backups' && (
                <AdminBackupsTab
                  backups={backups}
                  isSuperAdmin
                  canCreate
                  canExport
                  onRefresh={refreshWorkspaceAndDash}
                  onNotify={showToast}
                />
              )}
            </div>
          )}
        </main>

        {/* Matte Black #111111 Executive Bottom Bar */}
        <footer className="bg-[#111111] text-[#D9D3C7] border-t border-[#C69A43]/25 px-4 sm:px-6 py-3.5">
          <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px]">
            <p className="text-center sm:text-left">
              © 2026 <span className="text-[#C69A43] font-semibold">Ehsan Collection</span>. All Rights Reserved.
              <span className="mx-2 text-[#666055]">|</span>
              <span className="font-serif italic text-[#D4AF37]">Fashion Beyond Trends</span>
            </p>
            <div className="flex flex-wrap items-center gap-4 text-[#C8B89A]">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="hover:text-[#D4AF37] transition cursor-pointer"
              >
                Live Storefront
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('settings')}
                className="hover:text-[#D4AF37] transition cursor-pointer"
              >
                Store Settings
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveSection('security');
                  setSecuritySubTab('vault');
                }}
                className="hover:text-[#D4AF37] transition cursor-pointer"
              >
                Security Vault
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
