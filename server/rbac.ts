import type {
  AdminPermissionMatrix,
  AdminRoleName,
  PermissionAction,
  PermissionModule,
} from '../src/types.ts';

export const ADMIN_ROLES: AdminRoleName[] = [
  'Super Admin',
  'Administrator',
  'Store Manager',
  'Product Manager',
  'Order Manager',
  'Inventory Manager',
  'Content Manager',
  'Customer Support',
];

export const PERMISSION_MODULES: PermissionModule[] = [
  'dashboard',
  'products',
  'categories',
  'collections',
  'orders',
  'inventory',
  'customers',
  'inquiries',
  'reviews',
  'homepage',
  'media',
  'pages',
  'coupons',
  'seo',
  'settings',
  'users',
  'notifications',
  'logs',
  'backups',
  'security',
];

export const PERMISSION_ACTIONS: PermissionAction[] = [
  'view',
  'create',
  'edit',
  'delete',
  'export',
  'publish',
  'manageSettings',
];

const ALL_ACTIONS: PermissionAction[] = [...PERMISSION_ACTIONS];
const FULL_MODULE_ACCESS: AdminPermissionMatrix = PERMISSION_MODULES.reduce(
  (acc, mod) => {
    acc[mod] = [...ALL_ACTIONS];
    return acc;
  },
  {} as AdminPermissionMatrix,
);

export const DEFAULT_ROLE_PERMISSIONS: Record<AdminRoleName, AdminPermissionMatrix> = {
  'Super Admin': FULL_MODULE_ACCESS,
  Administrator: {
    ...FULL_MODULE_ACCESS,
    backups: ['view', 'create', 'export'],
  },
  'Store Manager': {
    dashboard: ['view', 'export'],
    products: ['view', 'create', 'edit', 'export', 'publish'],
    categories: ['view', 'create', 'edit', 'publish'],
    collections: ['view', 'create', 'edit', 'publish'],
    orders: ['view', 'edit', 'export'],
    inventory: ['view', 'create', 'edit', 'export'],
    customers: ['view', 'edit', 'export'],
    inquiries: ['view', 'edit'],
    reviews: ['view', 'edit', 'publish', 'delete'],
    homepage: ['view', 'edit', 'publish'],
    media: ['view', 'create', 'edit'],
    pages: ['view', 'create', 'edit', 'publish'],
    coupons: ['view', 'create', 'edit'],
    seo: ['view', 'edit'],
    settings: ['view', 'manageSettings'],
    users: ['view'],
    notifications: ['view', 'edit'],
    logs: ['view', 'export'],
    backups: ['view'],
    security: ['view'],
  },
  'Product Manager': {
    dashboard: ['view'],
    products: ['view', 'create', 'edit', 'delete', 'export', 'publish'],
    categories: ['view', 'create', 'edit', 'delete', 'publish'],
    collections: ['view', 'create', 'edit', 'delete', 'publish'],
    orders: ['view'],
    inventory: ['view', 'create', 'edit', 'export'],
    customers: [],
    inquiries: [],
    reviews: ['view'],
    homepage: ['view'],
    media: ['view', 'create', 'edit', 'delete'],
    pages: [],
    coupons: ['view', 'create', 'edit'],
    seo: ['view', 'edit'],
    settings: [],
    users: [],
    notifications: ['view', 'edit'],
    logs: [],
    backups: [],
    security: [],
  },
  'Order Manager': {
    dashboard: ['view', 'export'],
    products: ['view'],
    categories: ['view'],
    collections: ['view'],
    orders: ['view', 'edit', 'export'],
    inventory: ['view'],
    customers: ['view', 'edit', 'export'],
    inquiries: ['view', 'edit'],
    reviews: ['view'],
    homepage: [],
    media: [],
    pages: [],
    coupons: ['view'],
    seo: [],
    settings: [],
    users: [],
    notifications: ['view', 'edit'],
    logs: [],
    backups: [],
    security: [],
  },
  'Inventory Manager': {
    dashboard: ['view'],
    products: ['view', 'edit'],
    categories: ['view'],
    collections: ['view'],
    orders: ['view'],
    inventory: ['view', 'create', 'edit', 'export'],
    customers: [],
    inquiries: [],
    reviews: [],
    homepage: [],
    media: [],
    pages: [],
    coupons: [],
    seo: [],
    settings: [],
    users: [],
    notifications: ['view', 'edit'],
    logs: [],
    backups: [],
    security: [],
  },
  'Content Manager': {
    dashboard: ['view'],
    products: ['view'],
    categories: ['view', 'edit'],
    collections: ['view', 'create', 'edit', 'delete', 'publish'],
    orders: [],
    inventory: [],
    customers: [],
    inquiries: [],
    reviews: ['view', 'edit', 'publish'],
    homepage: ['view', 'create', 'edit', 'delete', 'publish'],
    media: ['view', 'create', 'edit', 'delete'],
    pages: ['view', 'create', 'edit', 'delete', 'publish'],
    coupons: ['view'],
    seo: ['view', 'edit', 'publish'],
    settings: ['view'],
    users: [],
    notifications: ['view', 'edit'],
    logs: [],
    backups: [],
    security: [],
  },
  'Customer Support': {
    dashboard: ['view'],
    products: ['view'],
    categories: ['view'],
    collections: ['view'],
    orders: ['view', 'edit'],
    inventory: ['view'],
    customers: ['view', 'edit'],
    inquiries: ['view', 'edit', 'delete'],
    reviews: ['view', 'edit', 'publish'],
    homepage: [],
    media: [],
    pages: ['view'],
    coupons: ['view'],
    seo: [],
    settings: [],
    users: [],
    notifications: ['view', 'edit'],
    logs: [],
    backups: [],
    security: [],
  },
};

export function resolveEffectivePermissions(
  adminRole?: AdminRoleName,
  customPermissions?: Partial<AdminPermissionMatrix>,
): AdminPermissionMatrix {
  const roleName: AdminRoleName = adminRole && DEFAULT_ROLE_PERMISSIONS[adminRole] ? adminRole : 'Super Admin';
  const base = DEFAULT_ROLE_PERMISSIONS[roleName];
  const merged: AdminPermissionMatrix = {} as AdminPermissionMatrix;

  for (const mod of PERMISSION_MODULES) {
    if (roleName === 'Super Admin') {
      merged[mod] = [...ALL_ACTIONS];
    } else if (customPermissions && Array.isArray(customPermissions[mod])) {
      merged[mod] = customPermissions[mod] as PermissionAction[];
    } else {
      merged[mod] = [...(base[mod] || [])];
    }
  }
  return merged;
}

export function hasModulePermission(
  permissions: AdminPermissionMatrix,
  module: PermissionModule,
  action: PermissionAction,
): boolean {
  const allowed = permissions[module] || [];
  return allowed.includes(action);
}
