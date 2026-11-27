// Real Inventory API Service
// src/lib/inventoryApi.ts

import { getBaseApiUrl } from '@/config/api';
import { searchCache } from './searchCache';

const API_URL = getBaseApiUrl();

const getAuthHeaders = (): HeadersInit => {
  const token = localStorage.getItem('cafe_token');
  return {
    'Content-Type': 'application/json',
    ...(token && { 'Authorization': `Bearer ${token}` })
  };
};

export interface Item {
  item_id: string;
  item_code: string;
  barcode?: string;
  item_name: string;
  category_id?: string;
  category_name?: string;
  unit: string;
  company?: string;
  supplier_id?: string;
  supplier_name?: string;
  buying_price: string | number;  // PostgreSQL returns DECIMAL as string
  selling_price: string | number;
  current_stock: string | number;
  reorder_level?: number;
  expire_date?: string;
  description?: string;
  active: boolean;
  restrict_from_buying?: boolean;
  restrict_from_selling?: boolean;
  // Discount fields
  discount_percent?: number;
  discount_start_date?: string;
  discount_end_date?: string;
  discount_reason?: string;
  created_at?: string;
  updated_at?: string;
}

export interface Category {
  id: string;
  name: string;
  type: string;
  description?: string;
}

export interface Supplier {
  supplierId: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  contactPerson?: string;
  notes?: string;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface PurchaseItem {
  item_id: string;
  item_code: string;
  item_name: string;
  category_name?: string;
  quantity: number;
  unit: string;
  unit_price: number;
  line_total: number;
  expiry_date?: string;
  batches?: Array<{
    batch_id: number;
    batch_code: string;
    quantity_added: number;
    quantity_remaining: number;
    cost_price?: number;
    expiry_date?: string;
    status: string;
  }>;
}

export interface SupplierPurchase {
  id: string;
  transaction_code: string;  // Backend returns transaction_code
  transaction_date: string;  // Backend returns transaction_date
  total_amount: number;      // Backend returns total_amount
  payment_method?: string;
  notes?: string;
  items: Array<{
    itemId: string;
    itemCode: string;
    itemName: string;
    categoryName: string | null;
    unit: string;
    quantity: number;
    unitCost: number;
    lineTotal: number;
  }>;
  batches?: Array<{
    batchId: number;
    batchCode: string;
    itemId: string;
    itemName: string;
    quantityAdded: number;
    quantityRemaining: number;
    costPrice: number;
    expiryDate: string | null;
    status: string;
  }>;
  cheque_info?: {
    chequeNo: string;
    bank: string;
    dueDate: string;
    status: string;
  } | null;
  card_txn_no?: string | null;
  qr_ref?: string | null;
  discount_type?: string | null;
  discount_value?: number | null;
}

export interface SupplierStats {
  total_purchases: number;
  total_amount: number;
  last_purchase_date?: string;
  item_count: number;
}

export interface CreateSupplierData {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  contact_person?: string;
  notes?: string;
  active?: boolean;
}

export interface UpdateSupplierData {
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
  contact_person?: string;
  notes?: string;
  active?: boolean;
}

export interface CreateItemData {
  item_code: string;
  barcode?: string;
  item_name: string;
  category_id?: string;
  unit: string;
  company?: string;
  supplier_id?: string;
  buying_price: number;
  selling_price: number;
  current_stock?: number;
  reorder_level?: number;
  expire_date?: string;
  description?: string;
}

export interface UpdateItemData {
  item_code?: string;
  barcode?: string;
  item_name?: string;
  category_id?: string;
  unit?: string;
  company?: string;
  supplier_id?: string;
  buying_price?: number;
  selling_price?: number;
  current_stock?: number;
  reorder_level?: number;
  expire_date?: string;
  description?: string;
  active?: boolean;
  restrict_from_buying?: boolean;
  restrict_from_selling?: boolean;
  cost_price?: number;
  // Discount fields
  discount_percent?: number;
  discount_start_date?: string;
  discount_end_date?: string;
  discount_reason?: string;
}

// List items with optional filters
export interface PaginatedResponse<T> {
  items: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export const listItems = async (filters?: {
  search?: string;
  category?: string;
  lowStock?: boolean;
  expiring?: boolean;
  active?: boolean;
  page?: number;
  limit?: number;
  context?: 'buying' | 'selling';
}): Promise<PaginatedResponse<Item>> => {
  const params = new URLSearchParams();

  if (filters?.search) params.append('search', filters.search);
  if (filters?.category) params.append('category', filters.category);
  if (filters?.lowStock) params.append('lowStock', 'true');
  if (filters?.expiring) params.append('expiring', 'true');
  if (filters?.active !== undefined) params.append('active', filters.active.toString());
  if (filters?.page) params.append('page', filters.page.toString());
  if (filters?.limit) params.append('limit', filters.limit.toString());
  if (filters?.context) params.append('context', filters.context);

  const response = await fetch(
    `${API_URL}/api/inventory/items?${params.toString()}`,
    { headers: getAuthHeaders() }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Failed to fetch items' }));
    throw new Error(error.error || 'Failed to fetch items');
  }

  return response.json();
};

// Get single item
export const getItem = async (itemId: string): Promise<Item> => {
  const response = await fetch(
    `${API_URL}/api/inventory/items/${itemId}`,
    { headers: getAuthHeaders() }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Item not found' }));
    throw new Error(error.error || 'Item not found');
  }

  return response.json();
};

// Create new item
export const createItem = async (data: CreateItemData): Promise<Item> => {
  const response = await fetch(`${API_URL}/api/inventory/items`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(data)
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Failed to create item', message: 'Unknown error' }));
    const error: any = new Error(errorData.message || errorData.error || 'Failed to create item');
    error.response = { data: errorData };
    throw error;
  }

  return response.json();
};

// Update item
export const updateItem = async (itemId: string, data: UpdateItemData): Promise<Item> => {
  const response = await fetch(`${API_URL}/api/inventory/items/${itemId}`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
    body: JSON.stringify(data)
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Failed to update item' }));
    throw new Error(error.error || 'Failed to update item');
  }

  return response.json();
};

// Delete item (soft delete)
export const deleteItem = async (itemId: string): Promise<void> => {
  const response = await fetch(`${API_URL}/api/inventory/items/${itemId}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Failed to delete item' }));
    throw new Error(error.error || 'Failed to delete item');
  }
};

// Get all categories
export const getCategories = async (): Promise<Category[]> => {
  try {
    const response = await fetch(
      `${API_URL}/api/categories?type=product`,
      { headers: getAuthHeaders() }
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      throw new Error(`Failed to fetch categories: ${response.status} - ${errorData.error || errorData.message || 'Unknown error'}`);
    }

    const data = await response.json();
    console.log('Categories API response:', data);
    // The categories API returns the array directly
    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('Error in getCategories:', error);
    throw error;
  }
};

// Get all suppliers
export const getSuppliers = async (params?: { active?: boolean; search?: string }): Promise<Supplier[]> => {
  console.log('🔍 getSuppliers called with params:', params);

  const cacheKey = `suppliers_${JSON.stringify(params || {})}`;

  // 1. Try Memory Cache
  const cached = searchCache.get<Supplier[]>(cacheKey);
  if (cached && cached.length > 0) {
    console.log('📦 Suppliers cache hit');
    return cached;
  }

  // 2. Try Offline Cache (LocalStorage)
  const offline = searchCache.loadFromStorage(cacheKey);
  if (offline && Array.isArray(offline) && offline.length > 0) {
    console.log('💾 Suppliers offline cache hit');
    // Background refresh
    fetchSuppliersFromApi(params).then(data => {
      searchCache.set(cacheKey, data, 60 * 60 * 1000);
    }).catch(err => console.warn('Background supplier refresh failed:', err));

    return offline as Supplier[];
  }

  // 3. Fetch from API
  try {
    const data = await fetchSuppliersFromApi(params);
    // Cache for 1 hour
    searchCache.set(cacheKey, data, 60 * 60 * 1000);
    return data;
  } catch (error) {
    console.error('❌ Failed to fetch suppliers:', error);
    // Return stale cache if available as last resort
    if (offline && Array.isArray(offline)) return offline as Supplier[];
    throw error;
  }
};

// Helper for fetching
const fetchSuppliersFromApi = async (params?: { active?: boolean; search?: string }): Promise<Supplier[]> => {
  const queryParams = new URLSearchParams();
  if (params?.active !== undefined) queryParams.append('active', params.active.toString());
  if (params?.search) queryParams.append('search', params.search);

  const url = `${API_URL}/api/inventory/suppliers${queryParams.toString() ? '?' + queryParams.toString() : ''}`;
  console.log('🔍 Fetching suppliers from:', url);

  const response = await fetch(
    url,
    { headers: getAuthHeaders() }
  );

  if (!response.ok) {
    throw new Error('Failed to fetch suppliers');
  }

  return response.json();
};

// Get single supplier
export const getSupplier = async (id: string): Promise<Supplier> => {
  const response = await fetch(
    `${API_URL}/api/inventory/suppliers/${id}`,
    { headers: getAuthHeaders() }
  );

  if (!response.ok) {
    throw new Error('Failed to fetch supplier');
  }

  return response.json();
};

// Create new supplier
export const createSupplier = async (data: CreateSupplierData): Promise<Supplier> => {
  const response = await fetch(
    `${API_URL}/api/inventory/suppliers`,
    {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data)
    }
  );

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to create supplier');
  }

  const result = await response.json();
  searchCache.invalidate('suppliers_');
  return result;
};

// Update supplier
export const updateSupplier = async (id: string, data: UpdateSupplierData): Promise<Supplier> => {
  const response = await fetch(
    `${API_URL}/api/inventory/suppliers/${id}`,
    {
      method: 'PATCH',
      headers: getAuthHeaders(),
      body: JSON.stringify(data)
    }
  );

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to update supplier');
  }

  const result = await response.json();
  searchCache.invalidate('suppliers_');
  return result;
};

// Delete supplier (soft delete)
export const deleteSupplier = async (id: string): Promise<void> => {
  const response = await fetch(
    `${API_URL}/api/inventory/suppliers/${id}`,
    {
      method: 'DELETE',
      headers: getAuthHeaders()
    }
  );

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to delete supplier');
  }
  searchCache.invalidate('suppliers_');
};

// Get supplier purchase history
export const getSupplierPurchases = async (
  supplierId: string,
  startDate?: string,
  endDate?: string
): Promise<SupplierPurchase[]> => {
  const queryParams = new URLSearchParams();
  if (startDate) queryParams.append('start_date', startDate);
  if (endDate) queryParams.append('end_date', endDate);

  const response = await fetch(
    `${API_URL}/api/inventory/suppliers/${supplierId}/purchases${queryParams.toString() ? '?' + queryParams.toString() : ''}`,
    { headers: getAuthHeaders() }
  );

  if (!response.ok) {
    throw new Error('Failed to fetch supplier purchases');
  }

  const data = await response.json();

  // Backend returns { purchases: [...], count: number }
  // Extract just the purchases array
  return data.purchases || [];
};

// Get supplier statistics
export const getSupplierStats = async (supplierId: string): Promise<SupplierStats> => {
  const response = await fetch(
    `${API_URL}/api/inventory/suppliers/${supplierId}/stats`,
    { headers: getAuthHeaders() }
  );

  if (!response.ok) {
    throw new Error('Failed to fetch supplier statistics');
  }

  const data = await response.json();

  // Map camelCase from backend to snake_case for frontend
  return {
    total_purchases: data.stats?.totalPurchases || 0,
    total_amount: data.stats?.totalAmount || 0,
    last_purchase_date: data.stats?.lastPurchaseDate,
    item_count: data.stats?.purchasesLast30Days || 0, // Using last 30 days as item count proxy
  };
};

// Get low stock items
export const getLowStockItems = async (): Promise<Item[]> => {
  const response = await fetch(
    `${API_URL}/api/inventory/low-stock`,
    { headers: getAuthHeaders() }
  );

  if (!response.ok) {
    throw new Error('Failed to fetch low stock items');
  }

  return response.json();
};

// Get expiring items
export const getExpiringItems = async (days: number = 5): Promise<Item[]> => {
  const response = await fetch(
    `${API_URL}/api/inventory/expiring?days=${days}`,
    { headers: getAuthHeaders() }
  );

  if (!response.ok) {
    throw new Error('Failed to fetch expiring items');
  }

  return response.json();
};

// Search items by name or code (optimized for POS with caching)
export const searchItems = async (query: string, context?: 'buying' | 'selling'): Promise<Item[]> => {
  if (!query || query.trim().length === 0) {
    return [];
  }

  const trimmedQuery = query.trim();
  const cacheKey = `items_${trimmedQuery.toLowerCase()}_${context || 'all'}`;

  // Check cache first (instant response!)
  const cached = searchCache.get<Item[]>(cacheKey);
  if (cached && cached.length > 0) {
    console.log('📦 Cache hit for:', trimmedQuery, 'items:', cached.length);
    return cached;
  }

  if (cached && cached.length === 0) {
    console.log('⚠️  Cache contains empty array - invalidating and fetching fresh');
  }

  console.log('🔍 Cache MISS - fetching fresh data for:', trimmedQuery, 'context:', context);

  // Try offline cache from localStorage
  const offlineCache = searchCache.loadFromStorage(cacheKey);
  if (offlineCache && offlineCache.length > 0) {
    console.log('💾 Offline cache hit for:', trimmedQuery, 'items:', offlineCache.length);
    // Return offline cache immediately, but fetch fresh data in background
    fetchAndCache(trimmedQuery, cacheKey, context).catch(err => console.error('Background fetch failed:', err));
    return offlineCache;
  }

  if (offlineCache && offlineCache.length === 0) {
    console.log('⚠️  Offline cache contains empty array - fetching fresh');
  }

  // Fetch from server
  return fetchAndCache(trimmedQuery, cacheKey, context);
};

// Helper function to fetch and cache
async function fetchAndCache(query: string, cacheKey: string, context?: 'buying' | 'selling'): Promise<Item[]> {
  try {
    console.log('🔍 Fetching from API:', query, 'context:', context);

    // Use lightweight search endpoint for better performance
    // Use correct endpoint (inventory/items instead of items/search)
    const url = context
      ? `${API_URL}/api/inventory/items?search=${encodeURIComponent(query)}&context=${context}`
      : `${API_URL}/api/inventory/items?search=${encodeURIComponent(query)}`;

    console.log('📡 Request URL:', url);

    const response = await fetch(url, { headers: getAuthHeaders() });

    if (!response.ok) {
      // Fallback to full search if lightweight fails
      console.warn('⚠️ Lightweight search failed, falling back to full search');
      const result = await listItems({ search: query, limit: 100 });
      const items = result.items || [];
      searchCache.set(cacheKey, items, 3 * 60 * 1000); // Cache for 3 minutes
      return items;
    }

    const data = await response.json();

    // Backend returns { items: [...], page, limit, hasMore }
    // Extract the items array
    const items = data.items || data;

    // Ensure items is an array
    const itemsArray = Array.isArray(items) ? items : [];

    console.log('✅ Fetched items:', itemsArray.length);

    // Cache for 5 minutes (longer for frequent searches)
    searchCache.set(cacheKey, itemsArray, 5 * 60 * 1000);

    return itemsArray;
  } catch (error) {
    console.error('❌ Search failed:', error);

    // 1. Try Memory/Local Search Cache first (Historical searches)
    const staleCache = searchCache.loadFromStorage(cacheKey);
    if (staleCache && Array.isArray(staleCache) && staleCache.length > 0) {
      console.warn('⚠️ Returning historical search cache due to error');
      return staleCache;
    }

    // 2. Fallback to Full Items Catalog (IndexedDB)
    // This allows searching for items previously synced but never explicitly searched before
    try {
      console.log('📂 Falling back to full offline item catalog...');
      const { searchCachedItems } = await import('./db/itemsCache');
      const cachedItems = await searchCachedItems(query);

      if (cachedItems.length > 0) {
        console.log(`✅ Found ${cachedItems.length} items in offline catalog`);
        // Map CachedItem (camelCase) to Item (snake_case)
        return cachedItems.map(c => ({
          item_id: c.itemId,
          item_code: c.itemCode,
          barcode: c.barcode,
          item_name: c.itemName,
          category_id: c.categoryId,
          category_name: c.categoryName,
          unit: c.unit,
          buying_price: c.costPrice || 0,
          selling_price: c.sellingPrice,
          current_stock: c.currentStock,
          active: true,
          // Buying specific fields (optional/defaults)
          supplier_id: undefined,
          company: undefined,
          reorder_level: c.reorderLevel,
          description: undefined,
          // Ice cream / specific fields if needed
          item_type: 'product'
        } as any)); // cast to any/Item to satisfy interface
      }
    } catch (offlineError) {
      console.error('❌ Offline catalog search failed:', offlineError);
    }

    // Return empty array instead of throwing
    return [];
  }
}

// ============================================
// Transfer API Functions (Ice Cream Parlour)
// ============================================

export interface TransferSource {
  item_id: string;
  item_code: string;
  item_name: string;
  item_type: string;
  current_stock: number;
  unit: string;
  package_size?: number;
  conversion_ratio: number;
  linked_item_id: string;
  dest_item_id: string;
  dest_item_name: string;
  dest_current_stock: number;
  dest_unit: string;
  category_name: string;
  buying_price: number;
  selling_price: number;
  is_transfer_source: boolean;
}

export interface TransferResponse {
  message: string;
  transaction_id: string;
  transfer: {
    from: {
      item_id: string;
      item_name: string;
      quantity_transferred: number;
      remaining_stock: number;
      unit: string;
    };
    to: {
      item_id: string;
      item_name: string;
      quantity_added: number;
      new_stock: number;
      unit: string;
    };
    conversion_ratio: number;
  };
}

// Get all raw bulk items available for transfer
export const getTransferSources = async (): Promise<TransferSource[]> => {
  const response = await fetch(
    `${API_URL}/api/inventory/transfer-sources`,
    { headers: getAuthHeaders() }
  );

  if (!response.ok) {
    throw new Error('Failed to fetch transfer sources');
  }

  return response.json();
};

// Transfer stock from raw bulk to sellable item
export const transferStock = async (
  sourceItemId: string,
  quantity: number
): Promise<TransferResponse> => {
  const response = await fetch(
    `${API_URL}/api/inventory/transfer`,
    {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        source_item_id: sourceItemId,
        quantity: quantity
      })
    }
  );

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to transfer stock');
  }

  return response.json();
};
