// API client for sales transactions
import { getApiUrl } from '@/config/api';

const API_BASE_URL = getApiUrl();

export interface SaleItem {
  item_id: string;
  item_code: string;
  item_name: string;
  category_id?: string;
  category_name?: string;
  unit: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface CreateSaleRequest {
  customer_name?: string;
  customer_phone?: string;
  payment_method: 'Cash' | 'Card' | 'QR' | 'Cheque' | 'Credit';
  given_amount?: number;
  card_txn_no?: string;
  qr_ref?: string;
  discount_type?: 'percent' | 'amount';
  discount_value?: number;
  notes?: string;
  items: SaleItem[];
  // Offline Sync
  date_time?: string;
}

export interface SaleResponse {
  id: string;
  code: string;
  date_time: string;
  amount: number;
  items: number;
}

/**
 * Create a new sale transaction
 */
export async function createSale(data: CreateSaleRequest): Promise<SaleResponse> {
  const token = localStorage.getItem('cafe_token');

  const response = await fetch(`${API_BASE_URL}/sales`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to create sale');
  }

  return response.json();
}
