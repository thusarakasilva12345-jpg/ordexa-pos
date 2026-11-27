// API client for purchase transactions
import { getApiUrl } from '@/config/api';
import { createPendingTransaction } from './db/transactionStore';

const API_BASE_URL = getApiUrl();

export interface PurchaseItem {
  item_id: string;
  item_code: string;
  item_name: string;
  category_id?: string;
  category_name?: string;
  unit: string;
  unit_cost: number;
  quantity: number;
  free_qty?: number;
  line_total: number;
}

export interface CreatePurchaseRequest {
  supplier_id?: string;
  supplier_name?: string;
  payment_method: 'Cash' | 'Card' | 'QR' | 'Cheque' | 'Credit' | 'Bank Transfer';
  card_txn_no?: string;
  qr_ref?: string;
  discount_type?: 'percent' | 'amount';
  discount_value?: number;
  notes?: string;
  // Cheque fields
  cheque_no?: string;
  cheque_bank?: string;
  cheque_date?: string;
  cheque_bank_account_id?: string;
  // Credit fields
  credit_customer_name?: string;
  credit_customer_phone?: string;
  credit_due_date?: string;
  items: PurchaseItem[];
}

export interface PurchaseResponse {
  id: string;
  code: string;
  date_time: string;
  amount: number;
  items: number;
}

/**
 * Create a new purchase transaction
 * Supports Offline Mode: If API fails, saves to local IndexedDB queue
 */
export async function createPurchase(data: CreatePurchaseRequest): Promise<PurchaseResponse> {
  const token = localStorage.getItem('cafe_token');

  try {
    // Try Online Creation
    const response = await fetch(`${API_BASE_URL}/purchases`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to create purchase');
    }

    return response.json();

  } catch (error) {
    console.warn('⚠️ Online purchase creation failed, saving offline:', error);

    // Offline Fallback
    try {
      // Calculate totals for local record
      const totalAmount = data.items.reduce((sum, item) => sum + (item.line_total || 0), 0);

      // Create Pending Transaction in Local DB
      const pending = await createPendingTransaction('Buying', {
        ...data,
        total_amount: totalAmount,
        items: data.items.map(item => ({
          ...item,
          unit_price: item.unit_cost, // Map cost to price for generic storage
        })) as any,
      });

      // Return Mock Response to UI
      return {
        id: pending.localId,
        code: pending.localId, // Will be replaced by server code on sync
        date_time: pending.createdAt,
        amount: totalAmount,
        items: data.items.length
      };
    } catch (dbError) {
      console.error('❌ Failed to save offline purchase:', dbError);
      throw new Error('Failed to create purchase (both online and offline failed)');
    }
  }
}
