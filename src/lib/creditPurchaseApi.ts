import { CreditPurchase, CreditPurchaseStatus, PaymentMethod } from '@/types/pos';
import { getApiUrl } from '@/config/api';

const API_BASE_URL = getApiUrl();

/**
 * Get authentication headers with token
 */
function getAuthHeaders(): HeadersInit {
  const token = localStorage.getItem('cafe_token');
  return {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  };
}

export interface CreditPurchaseFilters {
  status?: CreditPurchaseStatus;
  type?: 'Payable' | 'Receivable';
}

export interface PayCreditPurchaseData {
  amount: number;
  payment_method: PaymentMethod;
  notes?: string;
}

// List credit purchases with optional filters
export async function listCreditPurchases(filters?: CreditPurchaseFilters): Promise<CreditPurchase[]> {
  const params = new URLSearchParams();
  
  if (filters?.status) params.append('status', filters.status);
  if (filters?.type) params.append('type', filters.type);

  const url = `${API_BASE_URL}/credit-purchases${params.toString() ? `?${params.toString()}` : ''}`;
  
  const response = await fetch(url, {
    headers: getAuthHeaders()
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch credit purchases: ${response.statusText}`);
  }

  const data = await response.json();
  return data.creditPurchases;
}

// Get a single credit purchase by ID
export async function getCreditPurchase(id: string): Promise<CreditPurchase> {
  const response = await fetch(`${API_BASE_URL}/credit-purchases/${id}`, {
    headers: getAuthHeaders()
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch credit purchase: ${response.statusText}`);
  }

  return response.json();
}

// Make a payment on a credit purchase
export async function payCreditPurchase(id: string, data: PayCreditPurchaseData): Promise<any> {
  const response = await fetch(`${API_BASE_URL}/credit-purchases/${id}/pay`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to process payment');
  }

  return response.json();
}

// Update credit purchase status
export async function updateCreditPurchaseStatus(id: string, status: CreditPurchaseStatus): Promise<any> {
  const response = await fetch(`${API_BASE_URL}/credit-purchases/${id}/status`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
    body: JSON.stringify({ status }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to update status');
  }

  return response.json();
}

// Delete a credit purchase
export async function deleteCreditPurchase(id: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/credit-purchases/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to delete credit purchase');
  }
}
