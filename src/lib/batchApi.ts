import { getBaseApiUrl, getAuthHeaders } from '@/config/api';

const API_BASE_URL = getBaseApiUrl();

export interface StockBatch {
  id: number;
  item_id: string;
  batch_code: string;
  batch_number?: string; // Alias for batch_code for backward compatibility
  quantity_added: number;
  quantity_remaining: number;
  cost_price?: number;
  expiry_date: string;
  status: 'Active' | 'Expired' | 'Consumed' | 'Damaged' | 'Queued' | 'Resolved';
  supplier_id?: string;
  supplier_name?: string;
  transaction_id?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
  // Discount fields
  discount_percent?: number;
  discount_start_date?: string;
  discount_end_date?: string;
  discount_reason?: string;
  // Computed fields
  item_name?: string;
  item_code?: string;
  unit?: string;
  category_name?: string;
  expiry_status?: 'expired' | 'critical' | 'warning' | 'ok';
  days_since_expiry?: number;
}

export interface ExpiringItem {
  item_id: string;
  item_name: string;
  item_code: string;
  unit: string;
  category_name: string;
  batches: Array<{
    batch_id: number;
    batch_code: string;
    quantity_remaining: number;
    expiry_date: string;
    days_until_expiry: number;
    supplier_name?: string;
    status: 'expired' | 'critical' | 'warning' | 'ok';
  }>;
  total_quantity: number;
  earliest_expiry: string;
  expired_batches: number;
  critical_batches: number;
}

export async function getAllBatches(filters?: {
  status?: string;
  item_id?: string;
  expiring_soon?: boolean;
}): Promise<StockBatch[]> {
  const token = localStorage.getItem('cafe_token');
  const params = new URLSearchParams();

  if (filters?.status) params.append('status', filters.status);
  if (filters?.item_id) params.append('item_id', filters.item_id);
  if (filters?.expiring_soon) params.append('expiring_soon', 'true');

  const queryString = params.toString();
  const url = `${API_BASE_URL}/api/batches${queryString ? `?${queryString}` : ''}`;

  const response = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error('Failed to fetch batches');
  }

  const data = await response.json();
  const batches = data.batches || [];

  // Map camelCase from backend to snake_case for frontend consistency
  return batches.map((batch: any) => ({
    id: batch.id,
    item_id: batch.itemId || batch.item_id,
    batch_code: batch.batchCode || batch.batch_code,
    quantity_added: parseFloat(batch.quantityAdded || batch.quantity_added || 0),
    quantity_remaining: parseFloat(batch.quantityRemaining || batch.quantity_remaining || 0),
    cost_price: batch.costPrice || batch.cost_price ? parseFloat(batch.costPrice || batch.cost_price) : undefined,
    expiry_date: batch.expiryDate || batch.expiry_date,
    status: batch.status,
    supplier_id: batch.supplierId || batch.supplier_id,
    supplier_name: batch.supplierName || batch.supplier_name,
    transaction_id: batch.transactionId || batch.transaction_id,
    notes: batch.notes,
    created_at: batch.createdAt || batch.created_at,
    updated_at: batch.updatedAt || batch.updated_at,
    item_name: batch.itemName || batch.item_name,
    item_code: batch.itemCode || batch.item_code,
    unit: batch.unit,
    category_name: batch.categoryName || batch.category_name,
    expiry_status: batch.expiryStatus || batch.expiry_status,
    days_since_expiry: batch.daysSinceExpiry || batch.days_since_expiry,
    // Discount fields
    discount_percent: parseFloat(batch.discountPercent || batch.discount_percent || 0),
    discount_start_date: batch.discountStartDate || batch.discount_start_date,
    discount_end_date: batch.discountEndDate || batch.discount_end_date,
    discount_reason: batch.discountReason || batch.discount_reason
  }));
}

export async function getBatchesByItem(itemId: string): Promise<StockBatch[]> {
  const token = localStorage.getItem('cafe_token');

  const response = await fetch(`${API_BASE_URL}/api/batches/item/${itemId}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error('Failed to fetch item batches');
  }

  const data = await response.json();
  const batches = data.batches || [];

  // Map camelCase from backend to snake_case for frontend consistency
  return batches.map((batch: any) => ({
    id: batch.id,
    item_id: batch.itemId || batch.item_id,
    batch_code: batch.batchCode || batch.batch_code,
    quantity_added: parseFloat(batch.quantityAdded || batch.quantity_added || 0),
    quantity_remaining: parseFloat(batch.quantityRemaining || batch.quantity_remaining || 0),
    cost_price: batch.costPrice || batch.cost_price ? parseFloat(batch.costPrice || batch.cost_price) : undefined,
    expiry_date: batch.expiryDate || batch.expiry_date,
    status: batch.status,
    supplier_id: batch.supplierId || batch.supplier_id,
    supplier_name: batch.supplierName || batch.supplier_name,
    transaction_id: batch.transactionId || batch.transaction_id,
    notes: batch.notes,
    created_at: batch.createdAt || batch.created_at,
    updated_at: batch.updatedAt || batch.updated_at,
    item_name: batch.itemName || batch.item_name,
    item_code: batch.itemCode || batch.item_code,
    unit: batch.unit,
    category_name: batch.categoryName || batch.category_name,
    expiry_status: batch.expiryStatus || batch.expiry_status,
    days_since_expiry: batch.daysSinceExpiry || batch.days_since_expiry
  }));
}

export async function getExpiringItems(days: number = 7): Promise<ExpiringItem[]> {
  const token = localStorage.getItem('cafe_token');

  const response = await fetch(`${API_BASE_URL}/api/batches/expiring?days=${days}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error('Failed to fetch expiring items');
  }

  const data = await response.json();
  return data.expiringItems || [];
}

export async function getBatchesByExpiry(days: number = 30): Promise<StockBatch[]> {
  const token = localStorage.getItem('cafe_token');

  const response = await fetch(`${API_BASE_URL}/api/batches/by-expiry?days=${days}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error('Failed to fetch batches by expiry');
  }

  const data = await response.json();
  const batches = data.batches || [];

  // Map camelCase from backend to snake_case for frontend consistency
  return batches.map((batch: any) => ({
    id: batch.id,
    item_id: batch.itemId || batch.item_id,
    batch_code: batch.batchCode || batch.batch_code,
    quantity_added: parseFloat(batch.quantityAdded || batch.quantity_added || 0),
    quantity_remaining: parseFloat(batch.quantityRemaining || batch.quantity_remaining || 0),
    cost_price: batch.costPrice || batch.cost_price ? parseFloat(batch.costPrice || batch.cost_price) : undefined,
    expiry_date: batch.expiryDate || batch.expiry_date,
    status: batch.status,
    supplier_id: batch.supplierId || batch.supplier_id,
    supplier_name: batch.supplierName || batch.supplier_name,
    transaction_id: batch.transactionId || batch.transaction_id,
    notes: batch.notes,
    created_at: batch.createdAt || batch.created_at,
    updated_at: batch.updatedAt || batch.updated_at,
    item_name: batch.itemName || batch.item_name,
    item_code: batch.itemCode || batch.item_code,
    unit: batch.unit,
    category_name: batch.categoryName || batch.category_name,
    expiry_status: batch.expiryStatus || batch.expiry_status,
    days_since_expiry: batch.daysSinceExpiry || batch.days_since_expiry
  }));
}

export async function createBatch(batch: {
  item_id: string;
  quantity_added: number;
  expiry_date: string | null; // Allow null expiry date
  batch_code?: string;
  supplier_id?: string;
  transaction_id?: string;
  notes?: string;
  cost_price?: number; // Add cost_price support
}): Promise<StockBatch> {
  const token = localStorage.getItem('cafe_token');

  const response = await fetch(`${API_BASE_URL}/api/batches`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(batch),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    throw new Error(errorData?.message || 'Failed to create batch');
  }

  const data = await response.json();
  return data.batch;
}

export async function updateBatch(
  batchId: number,
  updates: {
    status?: 'Active' | 'Expired' | 'Consumed' | 'Damaged' | 'Queued' | 'Resolved';
    quantity_remaining?: number;
    quantity_added?: number;
    notes?: string;
  }
): Promise<StockBatch> {
  const token = localStorage.getItem('cafe_token');

  // Convert snake_case to camelCase for backend
  const body: any = {};
  if (updates.status !== undefined) body.status = updates.status;
  if (updates.quantity_remaining !== undefined) body.quantityRemaining = updates.quantity_remaining;
  if (updates.quantity_added !== undefined) body.quantityAdded = updates.quantity_added;
  if (updates.notes !== undefined) body.notes = updates.notes;

  const response = await fetch(`${API_BASE_URL}/api/batches/${batchId}`, {
    method: 'PATCH',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error('Failed to update batch');
  }

  const data = await response.json();
  return data.batch;
}

export async function markBatchAsDamaged(batchId: number, reason?: string): Promise<StockBatch> {
  const token = localStorage.getItem('cafe_token');

  const response = await fetch(`${API_BASE_URL}/api/batches/${batchId}`, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ reason }),
  });

  if (!response.ok) {
    throw new Error('Failed to mark batch as damaged');
  }

  const data = await response.json();
  return data.batch;
}

// Update batch discount
export async function updateBatchDiscount(
  batchId: number,
  discount: {
    discount_percent: number;
    discount_start_date?: string;
    discount_end_date?: string;
    discount_reason?: string;
  }
): Promise<StockBatch> {
  const token = localStorage.getItem('cafe_token');

  const response = await fetch(`${API_BASE_URL}/api/batches/${batchId}/discount`, {
    method: 'PATCH',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(discount),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || 'Failed to update batch discount');
  }

  const data = await response.json();
  return data.data;
}
