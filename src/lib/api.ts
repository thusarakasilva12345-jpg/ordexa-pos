/**
 * API Service Layer
 * This file contains all API calls to the backend PostgreSQL database
 */

import {
  Item,
  Supplier,
  TxnSummary,
  TxnDetail,
  Category,
  Cheque,
  CreditPurchase,
  Expense,
  Staff,
  PaymentMethod,
  TransactionType
} from '@/types/pos';
import { getApiUrl } from '@/config/api';

// API base URL - configure based on environment
const API_BASE_URL = getApiUrl();

// Generic fetch wrapper with error handling
export async function apiFetch<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const token = localStorage.getItem('cafe_token');

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token && { 'Authorization': `Bearer ${token}` }),
        ...options?.headers,
      },
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'Unknown error' }));
      throw new Error(error.message || `HTTP ${response.status}: ${response.statusText}`);
    }

    return await response.json();
  } catch (error) {
    console.error(`API Error [${endpoint}]:`, error);
    throw error;
  }
}

// ============================================
// DASHBOARD BATCH API
// ============================================

export interface DashboardData {
  items: Item[];
  expiringItems: Item[];
  lowStockItems: Item[];
  todayTransactions: TxnSummary[];
  todayExpenses: Expense[];
  pendingCheques: Cheque[];
  pendingCreditPurchases: CreditPurchase[];
  kpiSummary: {
    todaySales: number;
    todayExpenses: number;
    todayBuying: number;
    todayProfit: number;
    transactionCount: number;
    salesByPaymentMethod: Record<PaymentMethod, number>;
  };
  timestamp: string;
}

/**
 * Fetch all dashboard data in a single batch request
 * This reduces multiple API calls to one, improving performance
 */
export async function fetchDashboardBatch(date?: string): Promise<DashboardData> {
  const dateParam = date || new Date().toISOString().split('T')[0];
  return apiFetch<DashboardData>(`/dashboard/batch?date=${dateParam}`);
}

// ============================================
// CATEGORIES API
// ============================================

export async function listCategories(type?: 'product' | 'expense') {
  const params = type ? `?type=${type}` : '';
  return apiFetch<{ rows: Category[]; total: number }>(`/categories${params}`);
}

export async function getCategory(id: string) {
  return apiFetch<Category>(`/categories/${id}`);
}

export async function createCategory(data: Omit<Category, 'id' | 'createdAt' | 'itemCount'>) {
  return apiFetch<Category>('/categories', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateCategory(id: string, data: Partial<Category>) {
  return apiFetch<Category>(`/categories/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function deleteCategory(id: string) {
  return apiFetch<{ success: boolean }>(`/categories/${id}`, {
    method: 'DELETE',
  });
}

// ============================================
// ITEMS API
// ============================================

export interface ListItemsParams {
  page?: number;
  pageSize?: number;
  search?: string;
  categoryId?: string;
  active?: boolean;
  lowStock?: boolean;
  expiring?: boolean;
}

export async function listItems(params: ListItemsParams = {}) {
  const queryParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      queryParams.append(key, String(value));
    }
  });

  const query = queryParams.toString() ? `?${queryParams.toString()}` : '';
  return apiFetch<{ rows: Item[]; total: number; page: number; pageSize: number }>(`/items${query}`);
}

export async function getItem(itemId: string) {
  return apiFetch<Item>(`/items/${itemId}`);
}

export async function createItem(data: Omit<Item, 'itemId'>) {
  return apiFetch<Item>('/items', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateItem(itemId: string, data: Partial<Item>) {
  return apiFetch<Item>(`/items/${itemId}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function deleteItem(itemId: string) {
  return apiFetch<{ success: boolean }>(`/items/${itemId}`, {
    method: 'DELETE',
  });
}

export async function updateStock(itemId: string, quantity: number, type: 'add' | 'subtract' | 'set') {
  return apiFetch<Item>(`/items/${itemId}/stock`, {
    method: 'PATCH',
    body: JSON.stringify({ quantity, type }),
  });
}

// ============================================
// SUPPLIERS API
// ============================================

export async function listSuppliers(params: { active?: boolean; search?: string } = {}) {
  const queryParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      queryParams.append(key, String(value));
    }
  });

  const query = queryParams.toString() ? `?${queryParams.toString()}` : '';
  return apiFetch<{ rows: Supplier[]; total: number }>(`/suppliers${query}`);
}

export async function getSupplier(supplierId: string) {
  return apiFetch<Supplier>(`/suppliers/${supplierId}`);
}

export async function createSupplier(data: Omit<Supplier, 'supplierId' | 'createdAt'>) {
  return apiFetch<Supplier>('/suppliers', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateSupplier(supplierId: string, data: Partial<Supplier>) {
  return apiFetch<Supplier>(`/suppliers/${supplierId}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function deleteSupplier(supplierId: string) {
  return apiFetch<{ success: boolean }>(`/suppliers/${supplierId}`, {
    method: 'DELETE',
  });
}

// ============================================
// TRANSACTIONS API
// ============================================

export interface ListTransactionsParams {
  startDate?: string;
  endDate?: string;
  type?: TransactionType;
  paymentMethod?: PaymentMethod;
  page?: number;
  pageSize?: number;
  transfer_to_user_id?: string;
}

export async function listTransactions(params: ListTransactionsParams = {}) {
  const queryParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      queryParams.append(key, String(value));
    }
  });

  const query = queryParams.toString() ? `?${queryParams.toString()}` : '';
  return apiFetch<{ rows: TxnSummary[]; total: number; page: number; pageSize: number }>(`/transactions${query}`);
}

export async function getTransaction(id: string) {
  return apiFetch<TxnDetail>(`/transactions/${id}`);
}

export async function createTransaction(
  data: Omit<TxnDetail, 'id' | 'code'>,
  approverCredentials?: { username: string; password: string }
) {
  return apiFetch<TxnDetail>('/transactions', {
    method: 'POST',
    body: JSON.stringify({ ...data, approverCredentials }),
  });
}

export async function updateTransaction(id: string, data: Partial<TxnDetail>) {
  return apiFetch<TxnDetail>(`/transactions/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function deleteTransaction(id: string) {
  return apiFetch<{ success: boolean }>(`/transactions/${id}`, {
    method: 'DELETE',
  });
}

export async function linkTransactions(parentId: string, childIds: string[]) {
  return apiFetch<{ message: string; linkedCount: number; parentId: string }>('/transactions/link', {
    method: 'POST',
    body: JSON.stringify({ parentId, childIds }),
  });
}

// ============================================
// CHEQUES API
// ============================================

export async function listCheques(params: { status?: string; type?: string } = {}) {
  const queryParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      queryParams.append(key, String(value));
    }
  });

  const query = queryParams.toString() ? `?${queryParams.toString()}` : '';
  return apiFetch<Cheque[]>(`/cheques${query}`);
}

export async function getCheque(id: string) {
  return apiFetch<Cheque>(`/cheques/${id}`);
}

export async function updateChequeStatus(id: string, status: string, clearedDate?: string) {
  return apiFetch<Cheque>(`/cheques/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, clearedDate }),
  });
}

// ============================================
// CREDIT PURCHASES API
// ============================================

export async function listCreditPurchases(params: { status?: string } = {}) {
  const queryParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      queryParams.append(key, String(value));
    }
  });

  const query = queryParams.toString() ? `?${queryParams.toString()}` : '';
  return apiFetch<CreditPurchase[]>(`/credit-purchases${query}`);
}

export async function getCreditPurchase(id: string) {
  return apiFetch<CreditPurchase>(`/credit-purchases/${id}`);
}

export async function addCreditPayment(id: string, amount: number, paymentMethod: PaymentMethod) {
  return apiFetch<CreditPurchase>(`/credit-purchases/${id}/payment`, {
    method: 'POST',
    body: JSON.stringify({ amount, paymentMethod }),
  });
}

// ============================================
// EXPENSES API
// ============================================

export interface ListExpensesParams {
  startDate?: string;
  endDate?: string;
  categoryId?: string;
  status?: 'Paid' | 'Pending';
  page?: number;
  pageSize?: number;
}

export async function listExpenses(params: ListExpensesParams = {}) {
  const queryParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      queryParams.append(key, String(value));
    }
  });

  const query = queryParams.toString() ? `?${queryParams.toString()}` : '';
  return apiFetch<{ rows: Expense[]; total: number; page: number; pageSize: number }>(`/expenses${query}`);
}

export async function getExpense(id: string) {
  return apiFetch<Expense>(`/expenses/${id}`);
}

export async function createExpense(data: Omit<Expense, 'id'>) {
  return apiFetch<Expense>('/expenses', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateExpense(id: string, data: Partial<Expense>) {
  return apiFetch<Expense>(`/expenses/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function deleteExpense(id: string) {
  return apiFetch<{ success: boolean }>(`/expenses/${id}`, {
    method: 'DELETE',
  });
}

// ============================================
// STAFF API
// ============================================

export async function listStaff(params: { active?: boolean } = {}) {
  const queryParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      queryParams.append(key, String(value));
    }
  });

  const query = queryParams.toString() ? `?${queryParams.toString()}` : '';
  return apiFetch<Staff[]>(`/staff${query}`);
}

export async function getStaff(staffId: string) {
  return apiFetch<Staff>(`/staff/${staffId}`);
}

export async function createStaff(data: Omit<Staff, 'staffId'>) {
  return apiFetch<Staff>('/staff', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateStaff(staffId: string, data: Partial<Staff>) {
  return apiFetch<Staff>(`/staff/${staffId}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function deleteStaff(staffId: string) {
  return apiFetch<{ success: boolean }>(`/staff/${staffId}`, {
    method: 'DELETE',
  });
}

// ============================================
// REPORTS API
// ============================================

export interface ReportParams {
  startDate: string;
  endDate: string;
  type?: TransactionType;
  categoryId?: string;
  paymentMethod?: PaymentMethod;
  groupBy?: 'day' | 'week' | 'month' | 'category' | 'item' | 'payment';
}

export async function getSalesReport(params: ReportParams) {
  const queryParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      queryParams.append(key, String(value));
    }
  });

  return apiFetch<any>(`/reports/sales?${queryParams.toString()}`);
}

export async function getProfitReport(params: ReportParams) {
  const queryParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      queryParams.append(key, String(value));
    }
  });

  return apiFetch<any>(`/reports/profit?${queryParams.toString()}`);
}

export async function getInventoryReport() {
  return apiFetch<any>('/reports/inventory');
}

// ============================================
// AUTHENTICATION API
// ============================================

export interface LoginCredentials {
  username: string;
  password: string;
}

export interface AuthResponse {
  token: string;
  user: {
    id: string;
    username: string;
    role: string;
    fullName: string;
  };
}

export async function login(credentials: LoginCredentials) {
  return apiFetch<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  });
}

export async function logout() {
  return apiFetch<{ success: boolean }>('/auth/logout', {
    method: 'POST',
  });
}


export async function getCurrentUser() {
  return apiFetch<AuthResponse['user']>('/auth/me');
}

export async function verifyPassword(password: string) {
  return apiFetch<{ success: boolean }>('/auth/verify-password', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export async function getActiveUsers() {
  // Returns list of active users for dropdowns
  return apiFetch<{ id: string; username: string; full_name: string; role: string }[]>('/users/active');
}
