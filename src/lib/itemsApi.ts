import { getApiUrl } from '@/config/api';

const API_BASE_URL = getApiUrl();

export interface ItemSearchResult {
  itemId: string;
  itemCode: string;
  itemName: string;
  barcode?: string;
  categoryName: string;
  unit: string;
  sellingPrice: number;
  buyingPrice: number;
  currentStock: number;
  canSellByScoop?: boolean;
  canSellDirect?: boolean;
  scoopPrice?: number;
  containerPrice?: number;
  containerSize?: number;
  clickCount?: number; // For popularity tracking

  // Discount fields (item-level)
  discountPercent?: number;       // e.g., 5, 10, 15
  discountStartDate?: string;     // ISO date
  discountEndDate?: string;       // ISO date
  discountReason?: string;        // e.g., "Christmas Sale", "Clearance"

  // Computed discount status
  hasActiveDiscount?: boolean;    // True if discount is currently valid
  discountedPrice?: number;       // Price after discount
}

export interface ItemsResponse {
  items: ItemSearchResult[];
  page: number;
  limit: number;
  hasMore: boolean;
  total?: number;
}

/**
 * Helper function to check if discount is currently active
 */
function isDiscountActive(item: any): boolean {
  if (!item.discount_percent || item.discount_percent <= 0) return false;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const startDate = item.discount_start_date ? new Date(item.discount_start_date) : null;
  const endDate = item.discount_end_date ? new Date(item.discount_end_date) : null;

  if (startDate && today < startDate) return false;
  if (endDate && today > endDate) return false;

  return true;
}

/**
 * Helper function to calculate discounted price
 */
function calculateDiscountedPrice(sellingPrice: number, discountPercent: number): number {
  if (!discountPercent || discountPercent <= 0) return sellingPrice;
  return Math.round(sellingPrice * (1 - discountPercent / 100) * 100) / 100;
}

/**
 * Map API item to ItemSearchResult with discount fields
 */
function mapItemResponse(item: any): ItemSearchResult {
  const hasActiveDiscount = isDiscountActive(item);
  const discountPercent = item.discount_percent || 0;
  const sellingPrice = parseFloat(item.selling_price) || 0;

  return {
    itemId: item.item_id,
    itemCode: item.item_code,
    itemName: item.item_name,
    barcode: item.barcode,
    categoryName: item.category_name,
    unit: item.unit,
    sellingPrice: sellingPrice,
    buyingPrice: parseFloat(item.buying_price) || 0,
    currentStock: parseFloat(item.current_stock) || 0,
    canSellByScoop: item.can_sell_by_scoop,
    canSellDirect: item.can_sell_direct,
    scoopPrice: item.scoop_price,
    containerPrice: item.container_price,
    containerSize: item.container_size,
    clickCount: item.click_count || 0,
    // Discount fields
    discountPercent: discountPercent,
    discountStartDate: item.discount_start_date,
    discountEndDate: item.discount_end_date,
    discountReason: item.discount_reason,
    hasActiveDiscount: hasActiveDiscount,
    discountedPrice: hasActiveDiscount
      ? calculateDiscountedPrice(sellingPrice, discountPercent)
      : sellingPrice,
  };
}

/**
 * Fetch items with pagination and search
 * Supports infinite scroll and smart sorting by popularity
 */
export async function fetchItems(
  page: number = 1,
  limit: number = 10,
  search: string = '',
  context: 'selling' | 'buying' = 'selling'
): Promise<ItemsResponse> {
  const token = localStorage.getItem('cafe_token');
  if (!token) {
    throw new Error('Authentication required');
  }

  try {
    // Use the search endpoint with pagination
    const params = new URLSearchParams({
      search: search || '', // Renamed 'query' to 'search' to match backend
      context,
      page: page.toString(),
      limit: limit.toString(),
    });

    const response = await fetch(`${API_BASE_URL}/inventory/items?${params}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();

    // Check if the API returns the new paginated format
    if (data.items && Array.isArray(data.items)) {
      return {
        items: data.items.map(mapItemResponse),
        page: data.page || page,
        limit: data.limit || limit,
        hasMore: data.hasMore || false,
        total: data.total,
      };
    }

    // Fallback for old format (array)
    if (Array.isArray(data)) {
      return {
        items: data.map(mapItemResponse),
        page,
        limit,
        hasMore: false, // Old format doesn't support pagination
        total: data.length,
      };
    }

    throw new Error('Invalid response format');
  } catch (error: any) {
    console.error('Error fetching items:', error);
    throw error;
  }
}

/**
 * Track item click for popularity-based sorting
 * This will be used to show most searched/clicked items first
 */
export async function trackItemClick(itemId: string): Promise<void> {
  try {
    // Store in localStorage for client-side tracking
    const clicksKey = 'item_clicks';
    const clicks = JSON.parse(localStorage.getItem(clicksKey) || '{}');
    clicks[itemId] = (clicks[itemId] || 0) + 1;
    localStorage.setItem(clicksKey, JSON.stringify(clicks));
  } catch (error) {
    console.error('Error tracking item click:', error);
    // Non-critical, don't throw
  }
}

/**
 * Get popular items based on local click tracking
 */
export function getPopularItems(items: ItemSearchResult[]): ItemSearchResult[] {
  try {
    const clicks = JSON.parse(localStorage.getItem('item_clicks') || '{}');

    return items.map(item => ({
      ...item,
      clickCount: clicks[item.itemId] || 0,
    })).sort((a, b) => (b.clickCount || 0) - (a.clickCount || 0));
  } catch (error) {
    return items;
  }
}

/**
 * Search items with debouncing support
 * Returns all items if search is empty, filtered items otherwise
 */
export async function searchItems(
  query: string,
  context: 'selling' | 'buying' = 'selling'
): Promise<ItemSearchResult[]> {
  const response = await fetchItems(1, 100, query, context);
  return response.items;
}
