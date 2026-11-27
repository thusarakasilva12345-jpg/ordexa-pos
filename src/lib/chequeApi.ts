import { Cheque, ChequeStatus } from '@/types/pos';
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

export interface ChequeFilters {
  type?: 'Issued' | 'Received';
  status?: ChequeStatus;
  bank?: string;
}

export interface CreateChequeData {
  chequeNo: string;
  bank: string;
  amount: number;
  issueDate: string;
  dueDate: string;
  type: 'Issued' | 'Received';
  partyName?: string;
  transactionId?: string;
  notes?: string;
}

// List cheques with optional filters
export async function listCheques(filters?: ChequeFilters): Promise<Cheque[]> {
  const params = new URLSearchParams();
  
  if (filters?.type) params.append('type', filters.type);
  if (filters?.status) params.append('status', filters.status);
  if (filters?.bank) params.append('bank', filters.bank);

  const url = `${API_BASE_URL}/cheques${params.toString() ? `?${params.toString()}` : ''}`;
  
  const response = await fetch(url, {
    headers: getAuthHeaders()
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch cheques: ${response.statusText}`);
  }

  const data = await response.json();
  return data.cheques;
}

// Get a single cheque by ID
export async function getCheque(id: string): Promise<Cheque> {
  const response = await fetch(`${API_BASE_URL}/cheques/${id}`, {
    headers: getAuthHeaders()
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch cheque: ${response.statusText}`);
  }

  return response.json();
}

// Create a new cheque
export async function createCheque(data: CreateChequeData): Promise<Cheque> {
  const response = await fetch(`${API_BASE_URL}/cheques`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to create cheque');
  }

  return response.json();
}

// Update cheque status
export async function updateChequeStatus(id: string, status: ChequeStatus): Promise<Cheque> {
  const response = await fetch(`${API_BASE_URL}/cheques/${id}/status`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
    body: JSON.stringify({ status }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to update cheque status');
  }

  return response.json();
}

// Clear an issued cheque (mark as paid and create expense)
export async function clearCheque(id: string): Promise<Cheque> {
  const response = await fetch(`${API_BASE_URL}/cheques/${id}/clear`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to clear cheque');
  }

  return response.json();
}

// Delete a cheque
export async function deleteCheque(id: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/cheques/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to delete cheque');
  }
}
