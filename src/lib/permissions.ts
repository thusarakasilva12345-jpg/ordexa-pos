/**
 * Role-Based Access Control (RBAC)
 * Defines permissions for each role
 */

export type UserRole = 'super_admin' | 'admin' | 'manager' | 'user' | 'cashier';

export interface PagePermission {
  path: string;
  roles: UserRole[];
  label: string;
  featureName?: string; // Links to the package feature name
}

// Define which roles can access which pages
export const PAGE_PERMISSIONS: PagePermission[] = [
  // Dashboard
  { path: '/dashboard', roles: ['super_admin', 'admin', 'manager'], label: 'Dashboard', featureName: 'Dashboard' },

  // Selling
  { path: '/selling', roles: ['super_admin', 'admin', 'manager', 'user', 'cashier'], label: 'Selling', featureName: 'Selling' },

  // Buying
  { path: '/buying/add', roles: ['super_admin', 'admin', 'manager'], label: 'Add Purchase', featureName: 'Buying' },

  // Transactions
  { path: '/transactions', roles: ['super_admin', 'admin', 'manager', 'user', 'cashier'], label: 'Transactions', featureName: 'Transactions' },

  // Inventory
  { path: '/inventory/add-item', roles: ['super_admin', 'admin', 'manager'], label: 'Add Item', featureName: 'Inventory: Add Item' },
  { path: '/inventory/edit-stock', roles: ['super_admin', 'admin', 'manager'], label: 'Edit Stock', featureName: 'Inventory: Edit Stock' },
  { path: '/inventory/discounts', roles: ['super_admin', 'admin', 'manager'], label: 'Discount Manager', featureName: 'Inventory: Discount Manager' },
  { path: '/inventory/returns', roles: ['super_admin', 'admin', 'manager'], label: 'Returns & Loss', featureName: 'Inventory: Returns & Loss' },
  { path: '/inventory/scopes', roles: ['super_admin', 'admin', 'manager'], label: 'Scopes', featureName: 'Inventory: Scope Manager' },
  { path: '/inventory/scope-stock', roles: ['super_admin', 'admin', 'manager'], label: 'Scope Stock', featureName: 'Inventory: Scope Manager' },
  { path: '/inventory/recipes', roles: ['super_admin', 'admin', 'manager'], label: 'Recipes', featureName: 'Inventory: Recipe Manager' },
  { path: '/inventory/suppliers', roles: ['super_admin', 'admin', 'manager'], label: 'Suppliers', featureName: 'Inventory: Supplier Manager' },

  // Staff
  { path: '/staff/profiles', roles: ['super_admin', 'admin'], label: 'Staff Profiles', featureName: 'Staff: Profiles' },
  { path: '/staff/payroll', roles: ['super_admin', 'admin'], label: 'Payroll', featureName: 'Staff: Payroll' },

  // Tools
  { path: '/tools/reports', roles: ['super_admin', 'admin', 'manager'], label: 'Reports', featureName: 'Tools: Reports' },
  { path: '/tools/expenses', roles: ['super_admin', 'admin', 'manager'], label: 'Expenses', featureName: 'Tools: Expenses' },
  { path: '/tools/expiry', roles: ['super_admin', 'admin', 'manager'], label: 'Expiry Management', featureName: 'Tools: Expiry Management' },
  { path: '/tools/cheques', roles: ['super_admin', 'admin', 'manager'], label: 'Cheque Manager', featureName: 'Tools: Cheque Management' },
  { path: '/tools/credits', roles: ['super_admin', 'admin', 'manager'], label: 'Credit Manager', featureName: 'Tools: Credit Management' },
  { path: '/tools/cash-close', roles: ['super_admin', 'admin', 'manager'], label: 'Cash Close', featureName: 'Tools: Cash Balancing' },
  { path: '/tools/cash-transfer', roles: ['super_admin', 'admin', 'manager', 'user', 'cashier'], label: 'Cash Transfer' },
  { path: '/tools/consumption', roles: ['super_admin', 'admin', 'manager'], label: 'Consumption', featureName: 'Tools: Consumption' },
  { path: '/tools/categories', roles: ['super_admin', 'admin', 'manager'], label: 'Categories', featureName: 'Tools: Category Manager' },
  { path: '/tools/customers', roles: ['super_admin', 'admin', 'manager'], label: 'Customers', featureName: 'Tools: Customer Management' },
  { path: '/tools/vouchers', roles: ['super_admin', 'admin', 'manager'], label: 'Vouchers', featureName: 'Tools: Voucher Manager' },
  // Banking
  { path: '/bank/accounts', roles: ['super_admin', 'admin', 'manager'], label: 'Bank Accounts', featureName: 'Banking: Accounts' },
  { path: '/bank/deposits', roles: ['super_admin', 'admin', 'manager'], label: 'Bank Deposits', featureName: 'Banking: Deposits' },

  // Settings
  { path: '/settings', roles: ['super_admin', 'admin'], label: 'Settings', featureName: 'Settings' },
];

/**
 * Check if a user has access to a specific page
 */
// Check if user has access to a specific page
export function hasPageAccess(userRole: UserRole | undefined, path: string, allowedFeatures?: string[]): boolean {
  if (!userRole) return false;

  // Super admins bypass all feature checks (if you want that behavior)
  // But usually even they should be bound by package limits for testing?
  // Let's assume super_admin in local context (company admin) IS bound by package.
  // Global Super Admin (root) probably ignores this, but they use AdminPanel.

  const permission = PAGE_PERMISSIONS.find(p => path.startsWith(p.path));

  if (!permission) {
    // If no permission defined, allow access (for public pages)
    return true;
  }

  // 1. Check Role Access
  if (!permission.roles.includes(userRole)) {
    return false;
  }

  // 2. Check Package Feature Access
  // IMPORTANT: Empty array [] means "no restrictions" (full access), not "no access"
  // Only check features if allowedFeatures has actual items
  if (allowedFeatures && allowedFeatures.length > 0 && permission.featureName) {
    // If we have a list of allowed features, and this page requires a feature
    // Strict check: User must have the feature.

    // Check if the exact feature is allowed.
    // Also, broad categories: if "Inventory" is allowed, does it mean all inventory?
    // In our modal we have specific items.
    // If the user selects "Inventory", it's just a string.
    // If the user selects "Inventory: Add Item", it's a specific string.

    // Logic: 
    // If permission.featureName is in allowedFeatures -> OK.
    // Optional: If a parent category "Inventory" is in allowedFeatures, maybe allow all?
    // GUIDANCE: Let's stick to exact match for now as selected in the modal.

    // Check if the exact feature is allowed.
    if (allowedFeatures.includes(permission.featureName)) {
      return true;
    }

    return false;
  }
  // If no allowedFeatures are provided (undefined) or it's empty [], default to Allow based on Role only
  // This maintains backward compatibility and allows access when no feature restrictions are configured

  return true;
}

/**
 * Get the label for a restricted page
 */
export function getPageLabel(path: string): string {
  const permission = PAGE_PERMISSIONS.find(p => path.startsWith(p.path));
  return permission?.label || 'Page';
}

/**
 * Get required roles for a page
 */
export function getRequiredRoles(path: string): UserRole[] {
  const permission = PAGE_PERMISSIONS.find(p => path.startsWith(p.path));
  return permission?.roles || [];
}

/**
 * Get user-friendly role name
 */
export function getRoleName(role: UserRole): string {
  const roleMap: Record<UserRole, string> = {
    'super_admin': 'Admin',
    'admin': 'Admin',
    'manager': 'Manager',
    'user': 'Cashier',
    'cashier': 'Cashier'
  };
  return roleMap[role] || 'User';
}
