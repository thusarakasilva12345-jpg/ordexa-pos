// Transaction API Service
// src/lib/transactionApi.ts

import { getBaseApiUrl } from '@/config/api';
import {
  cacheTransactions,
  getCachedTransactions,
  getCachedTransactionsByDate,
  getCachedTransactionById,
  getCachedTransactionSummary,
  CachedTransaction
} from './db/transactionsCache';
import { PendingTransaction } from './db/offlineDb';

const API_URL = getBaseApiUrl();

const getAuthHeaders = (): HeadersInit => {
  const token = localStorage.getItem('cafe_token');
  return {
    'Content-Type': 'application/json',
    ...(token && { 'Authorization': `Bearer ${token}` })
  };
};

export interface TransactionItem {
  detail_id?: string;
  item_id: string;
  item_code: string;
  item_name: string;
  category_name?: string;
  unit: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface Transaction {
  id: string;
  is_deleted?: boolean;
  code: string;
  type: 'Selling' | 'Buying' | 'Expense' | 'Transfer' | 'BankDeposit';
  payment_method: 'Cash' | 'Card' | 'QR' | 'Cheque' | 'Credit' | 'Bank Transfer';
  date_time: string;
  amount: number;
  supplier_id?: string;
  supplier_name?: string;
  customer_name?: string;
  customer_phone?: string;
  card_txn_no?: string;
  qr_ref?: string;
  bank_name?: string;
  cheque_no?: string;
  cheque_date?: string | null;
  cheque_amount?: number;
  cheque_status?: string;
  notes?: string;
  invoice_discount_type?: string;
  invoice_discount_value?: number;
  delivery_charge?: number;
  created_by?: string;
  created_by_username?: string;
  created_by_name?: string;
  created_at?: string;
  items: TransactionItem[];
}

export interface TransactionSummary {
  sales: number;
  purchases: number;
  expenses: number;
  sales_count: number;
  purchases_count: number;
  expenses_count: number;
}

export interface TransactionListResponse {
  transactions: Transaction[];
  page: number;
  limit: number;
  hasMore: boolean;
}

export interface ListTransactionsParams {
  date?: string;
  start_date?: string;
  end_date?: string;
  type?: 'all' | 'Selling' | 'Buying' | 'Expense';
  payment_method?: 'all' | 'Cash' | 'Card' | 'QR' | 'Cheque' | 'Credit' | 'Bank Transfer';
  search?: string;
  created_by?: string;
  include_deleted?: boolean;
  page?: number;
  limit?: number;
}

// --- Mappers ---

const mapApiToCache = (txns: Transaction[]): CachedTransaction[] => {
  return txns.map(txn => ({
    id: txn.id,
    code: txn.code,
    type: txn.type,
    dateTime: txn.date_time,
    amount: typeof txn.amount === 'string' ? parseFloat(txn.amount) : txn.amount,
    paymentMethod: txn.payment_method,
    customerName: txn.customer_name,
    customerPhone: txn.customer_phone,
    itemCount: txn.items?.length || 0,
    notes: txn.notes,
    createdBy: txn.created_by,
    items: txn.items?.map(item => ({
      itemId: item.item_id,
      itemCode: item.item_code,
      itemName: item.item_name,
      categoryName: item.category_name,
      unit: item.unit,
      unitPrice: typeof item.unit_price === 'string' ? parseFloat(item.unit_price) : item.unit_price,
      quantity: item.quantity,
      lineTotal: typeof item.line_total === 'string' ? parseFloat(item.line_total) : item.line_total
    })),
    discount: txn.invoice_discount_value ? {
      type: (txn.invoice_discount_type as 'percent' | 'amount') || 'amount',
      value: txn.invoice_discount_value
    } : undefined,
    cachedAt: new Date().toISOString(),
    synced: true
  }));
};

const mapPendingToApi = (pendings: PendingTransaction[]): Transaction[] => {
  return pendings.map(p => ({
    id: p.localId,
    code: p.serverCode || p.localId.slice(0, 8).toUpperCase(), // Fallback code
    type: p.type as any,
    payment_method: (p.data.payment_method || 'Cash') as any,
    date_time: p.createdAt,
    amount: p.data.total_amount || 0,
    customer_name: p.data.customer_name,
    customer_phone: p.data.customer_phone,
    notes: p.data.notes,
    created_by: 'OFFLINE',
    created_at: p.createdAt,
    items: (p.data.items || []).map((item: any) => ({
      item_id: item.item_id,
      item_code: item.item_code,
      item_name: item.item_name,
      category_name: item.category_name,
      unit: item.unit,
      unit_price: item.unit_price,
      quantity: item.quantity,
      line_total: item.line_total
    })) as TransactionItem[]
  }));
};

// --- API Functions ---

// Get list of transactions with filtering
export const listTransactions = async (params?: ListTransactionsParams): Promise<TransactionListResponse> => {
  const queryParams = new URLSearchParams();

  if (params?.date) queryParams.append('date', params.date);
  if (params?.start_date) queryParams.append('start_date', params.start_date);
  if (params?.end_date) queryParams.append('end_date', params.end_date);
  if (params?.type && params.type !== 'all') queryParams.append('type', params.type);
  if (params?.payment_method && params.payment_method !== 'all') queryParams.append('payment_method', params.payment_method);
  if (params?.search) queryParams.append('search', params.search);
  if (params?.created_by && params.created_by !== 'all') queryParams.append('created_by', params.created_by);
  if (params?.include_deleted) queryParams.append('include_deleted', 'true');
  if (params?.page) queryParams.append('page', params.page.toString());
  if (params?.limit) queryParams.append('limit', params.limit.toString());

  try {
    // Try Online First
    const response = await fetch(
      `${API_URL}/api/transactions${queryParams.toString() ? '?' + queryParams.toString() : ''}`,
      { headers: getAuthHeaders() }
    );

    if (!response.ok) {
      throw new Error('Failed to fetch transactions');
    }

    const data = await response.json();
    const transactions: Transaction[] = data.transactions || [];

    // Cache transactions asynchronously (non-blocking)
    if (transactions.length > 0) {
      cacheTransactions(mapApiToCache(transactions)).catch(err =>
        console.error('Failed to cache transactions (background):', err)
      );
    }

    return data;

  } catch (error) {
    console.warn('⚠️ Online fetch failed, falling back to local cache:', error);

    // Offline Fallback
    const page = params?.page || 1;
    const limit = params?.limit || 50;
    const type = params?.type === 'all' ? undefined : params?.type;

    // 1. Get Pending Transactions (Created Offline)
    const { getPendingTransactions } = await import('./db/transactionStore');
    let pending = await getPendingTransactions();

    // Filter Pending by Type
    if (type) {
      pending = pending.filter(p => p.type === type);
    }

    // Filter Pending by Date (if applicable)
    if (params?.date || params?.start_date) {
      const start = params.date || params.start_date || new Date().toISOString();
      const end = params.date || params.end_date || new Date().toISOString();
      pending = pending.filter(p => p.createdAt >= start && p.createdAt <= end);
    }

    let cached: PendingTransaction[] = [];

    // 2. Get Cached Synced Transactions
    if (params?.date || params?.start_date) {
      const start = params.date || params.start_date || new Date().toISOString();
      const end = params.date || params.end_date || new Date().toISOString();
      cached = await getCachedTransactionsByDate(start, end, type as any);
    } else {
      // General Pagination
      const result = await getCachedTransactions(page, limit, type as any);
      cached = result.transactions;
    }

    // 3. Merge Pending + Cached
    let all = [...pending, ...cached];

    // Filter by Payment Method
    if (params?.payment_method && params.payment_method !== 'all') {
      all = all.filter(t => t.data.payment_method === params.payment_method);
    }

    // Sort by Date Descending
    all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    // Simulate pagination
    return {
      transactions: mapPendingToApi(all),
      page,
      limit,
      hasMore: false
    };
  }
};

// Get single transaction by ID
export const getTransaction = async (id: string): Promise<Transaction> => {
  try {
    const response = await fetch(
      `${API_URL}/api/transactions/${id}`,
      { headers: getAuthHeaders() }
    );

    if (!response.ok) {
      throw new Error('Failed to fetch transaction');
    }

    return response.json();

  } catch (error) {
    console.warn(`⚠️ Online fetch for transaction ${id} failed, checking cache:`, error);

    // Offline Fallback
    const cached = await getCachedTransactionById(id);
    if (!cached) {
      throw new Error('Transaction not found in local cache');
    }

    // Map single item
    const mapped = mapPendingToApi([cached]);
    return mapped[0];
  }
};

// Get transaction summary statistics
export const getTransactionSummary = async (params?: {
  date?: string;
  start_date?: string;
  end_date?: string;
  type?: 'all' | 'Selling' | 'Buying' | 'Expense';
  payment_method?: 'all' | 'Cash' | 'Card' | 'QR' | 'Cheque' | 'Credit' | 'Bank Transfer';
  search?: string;
  created_by?: string;
}): Promise<TransactionSummary> => {
  const queryParams = new URLSearchParams();

  if (params?.date) queryParams.append('date', params.date);
  if (params?.start_date) queryParams.append('start_date', params.start_date);
  if (params?.end_date) queryParams.append('end_date', params.end_date);
  if (params?.type && params.type !== 'all') queryParams.append('type', params.type);
  if (params?.payment_method && params.payment_method !== 'all') queryParams.append('payment_method', params.payment_method);
  if (params?.search) queryParams.append('search', params.search);
  if (params?.created_by && params.created_by !== 'all') queryParams.append('created_by', params.created_by);

  try {
    const response = await fetch(
      `${API_URL}/api/transactions/stats/summary${queryParams.toString() ? '?' + queryParams.toString() : ''}`,
      { headers: getAuthHeaders() }
    );

    if (!response.ok) {
      throw new Error('Failed to fetch transaction summary');
    }

    return response.json();

  } catch (error) {
    console.warn('⚠️ Online summary fetch failed, calculating from cache:', error);

    // Offline Fallback
    const cachedStart = params?.date || params?.start_date;
    const stats = await getCachedTransactionSummary(cachedStart);

    return {
      sales: stats.totalSales,
      purchases: stats.totalPurchases,
      expenses: stats.totalExpenses,
      sales_count: stats.transactionCount, // This is total count, not broken down. Rough fallback.
      purchases_count: 0,
      expenses_count: 0
    };
  }
};

// Update transaction
export const updateTransaction = async (id: string, data: Partial<Transaction>): Promise<Transaction> => {
  const response = await fetch(
    `${API_URL}/api/transactions/${id}`,
    {
      method: 'PATCH',
      headers: getAuthHeaders(),
      body: JSON.stringify(data)
    }
  );

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to update transaction');
  }

  return response.json();
};

// Delete transaction
export const deleteTransaction = async (id: string): Promise<void> => {
  const response = await fetch(
    `${API_URL}/api/transactions/${id}`,
    {
      method: 'DELETE',
      headers: getAuthHeaders()
    }
  );

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to delete transaction');
  }
};
