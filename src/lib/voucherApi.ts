// Voucher API Service
// src/lib/voucherApi.ts

import { getApiUrl } from '@/config/api';

const API_URL = getApiUrl();

function getAuthHeaders(): HeadersInit {
    const token = localStorage.getItem('cafe_token');
    return {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
    };
}

// Voucher types
export interface Voucher {
    id: string;
    voucher_code: string;
    voucher_type: 'percentage' | 'fixed_amount';
    value: number;
    min_purchase_amount?: number;
    max_discount_amount?: number;
    description?: string;
    issuer_name: string;
    issuer_contact?: string;
    valid_from: string;
    valid_until: string;
    usage_limit?: number;
    times_used: number;
    status: 'active' | 'inactive' | 'expired' | 'fully_redeemed';
    qr_code_data?: string;
    barcode_data?: string;
    notes?: string;
    created_at: string;
    updated_at: string;
    created_by?: string;
}

export interface CreateVoucherData {
    voucher_code?: string; // Optional, will be auto-generated if not provided
    voucher_type: 'percentage' | 'fixed_amount';
    value: number;
    min_purchase_amount?: number;
    max_discount_amount?: number;
    description?: string;
    issuer_name: string;
    issuer_contact?: string;
    valid_from: string;
    valid_until: string;
    usage_limit?: number;
    notes?: string;
}

export interface UpdateVoucherData {
    voucher_type?: 'percentage' | 'fixed_amount';
    value?: number;
    min_purchase_amount?: number;
    max_discount_amount?: number;
    description?: string;
    issuer_name?: string;
    issuer_contact?: string;
    valid_from?: string;
    valid_until?: string;
    usage_limit?: number;
    status?: 'active' | 'inactive' | 'expired' | 'fully_redeemed';
    notes?: string;
}

export interface VoucherValidationResult {
    valid: boolean;
    voucher?: Voucher;
    discount_amount?: number;
    message?: string;
}

export interface VoucherStats {
    total_vouchers: number;
    active_vouchers: number;
    expired_vouchers: number;
    total_redemptions: number;
    total_discount_given: number;
}

// Get all vouchers
export async function listVouchers(filters?: {
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
}): Promise<{ vouchers: Voucher[]; pagination: { page: number; limit: number; total: number; totalPages: number } }> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.search) params.append('search', filters.search);
    if (filters?.page) params.append('page', filters.page.toString());
    if (filters?.limit) params.append('limit', filters.limit.toString());

    const response = await fetch(`${API_URL}/vouchers?${params}`, {
        headers: getAuthHeaders(),
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to fetch vouchers');
    }

    return response.json();
}

// Get single voucher
export async function getVoucher(id: string): Promise<Voucher> {
    const response = await fetch(`${API_URL}/vouchers/${id}`, {
        headers: getAuthHeaders(),
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to fetch voucher');
    }

    return response.json();
}

// Create voucher
export async function createVoucher(data: CreateVoucherData): Promise<Voucher> {
    const response = await fetch(`${API_URL}/vouchers`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(data),
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to create voucher');
    }

    return response.json();
}

// Update voucher
export async function updateVoucher(id: string, data: UpdateVoucherData): Promise<Voucher> {
    const response = await fetch(`${API_URL}/vouchers/${id}`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify(data),
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to update voucher');
    }

    return response.json();
}

// Delete voucher
export async function deleteVoucher(id: string): Promise<void> {
    const response = await fetch(`${API_URL}/vouchers/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to delete voucher');
    }
}

// Validate voucher by code (for use in selling)
export async function validateVoucher(code: string, purchaseAmount: number): Promise<VoucherValidationResult> {
    const response = await fetch(`${API_URL}/vouchers/validate`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ voucher_code: code, purchase_amount: purchaseAmount }),
    });

    if (!response.ok) {
        const error = await response.json();
        return { valid: false, message: error.message || 'Invalid voucher' };
    }

    return response.json();
}

// Redeem voucher
export async function redeemVoucher(code: string, transactionId: string, discountAmount: number): Promise<boolean> {
    const response = await fetch(`${API_URL}/vouchers/redeem`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
            voucher_code: code,
            transaction_id: transactionId,
            discount_amount: discountAmount
        }),
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to redeem voucher');
    }

    return true;
}

// Get voucher statistics
export async function getVoucherStats(): Promise<VoucherStats> {
    const response = await fetch(`${API_URL}/vouchers/stats`, {
        headers: getAuthHeaders(),
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to fetch voucher stats');
    }

    return response.json();
}

// Generate voucher code
export function generateVoucherCode(prefix: string = 'VC'): string {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `${prefix}-${timestamp}-${random}`;
}

// Generate QR code data URL
export function generateQRCodeDataUrl(data: string): string {
    // Returns a URL that can be used with a QR code generator
    // The actual QR code will be generated using a library in the frontend
    return data;
}

// Generate barcode data
export function generateBarcodeData(voucherCode: string): string {
    // The barcode data is typically just the voucher code
    return voucherCode;
}
