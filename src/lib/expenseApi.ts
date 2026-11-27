// API client for expense management
import { getApiUrl } from '@/config/api';

const API_BASE_URL = getApiUrl();

export interface Expense {
  id: string;
  expense_date: string;
  category_id?: string;
  category_name?: string;
  description: string;
  amount: number | string; // Can be string from database (DECIMAL)
  payment_method: 'Cash' | 'Card' | 'QR' | 'Cheque' | 'Credit' | 'Bank Transfer';
  status: 'Paid' | 'Pending';
  paid_to?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface CreateExpenseRequest {
  expense_date: string; // YYYY-MM-DD format
  category?: string; // Category name
  description: string;
  amount: number;
  payment_method: 'Cash' | 'Card' | 'QR' | 'Cheque' | 'Credit' | 'Bank Transfer';
  status?: 'Paid' | 'Pending';
  paid_to?: string;
  notes?: string;
}

export interface UpdateExpenseRequest {
  expense_date?: string;
  category?: string;
  description?: string;
  amount?: number;
  payment_method?: 'Cash' | 'Card' | 'QR' | 'Cheque' | 'Credit' | 'Bank Transfer';
  status?: 'Paid' | 'Pending';
  paid_to?: string;
  notes?: string;
}

export interface ExpenseListResponse {
  rows: Expense[];
  total: number;
  count: number;
}

export interface ExpenseFilters {
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  category?: string;
  status?: string;
}

/**
 * Get expenses with optional filters
 */
export async function listExpenses(filters?: ExpenseFilters): Promise<ExpenseListResponse> {
  const token = localStorage.getItem('cafe_token');
  const params = new URLSearchParams();
  
  if (filters?.startDate) {
    params.append('startDate', filters.startDate);
  }
  
  if (filters?.endDate) {
    params.append('endDate', filters.endDate);
  }
  
  if (filters?.category && filters.category !== 'all') {
    params.append('category', filters.category);
  }
  
  if (filters?.status && filters.status !== 'all') {
    params.append('status', filters.status);
  }
  
  const url = `${API_BASE_URL}/expenses${params.toString() ? '?' + params.toString() : ''}`;
  const response = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to fetch expenses');
  }
  
  return response.json();
}

/**
 * Get a single expense by ID
 */
export async function getExpense(id: string): Promise<Expense> {
  const token = localStorage.getItem('cafe_token');
  
  const response = await fetch(`${API_BASE_URL}/expenses/${id}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to fetch expense');
  }
  
  return response.json();
}

/**
 * Create a new expense
 */
export async function createExpense(data: CreateExpenseRequest): Promise<Expense> {
  const token = localStorage.getItem('cafe_token');
  
  const response = await fetch(`${API_BASE_URL}/expenses`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to create expense');
  }
  
  return response.json();
}

/**
 * Update an existing expense
 */
export async function updateExpense(id: string, data: UpdateExpenseRequest): Promise<Expense> {
  const token = localStorage.getItem('cafe_token');
  
  const response = await fetch(`${API_BASE_URL}/expenses/${id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to update expense');
  }
  
  return response.json();
}

/**
 * Delete an expense
 */
export async function deleteExpense(id: string): Promise<void> {
  const token = localStorage.getItem('cafe_token');
  
  const response = await fetch(`${API_BASE_URL}/expenses/${id}`, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to delete expense');
  }
}
