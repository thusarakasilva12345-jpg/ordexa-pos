import { getApiUrl } from '@/config/api';

const API_BASE_URL = getApiUrl();

export interface BankDeposit {
    id: string;
    bankAccountId: string;
    bankName: string;
    accountNumber: string;
    depositDate: string;
    amount: number;
    depositType: 'Cash' | 'ChequeReceived' | 'ChequeGiven';
    source?: 'business' | 'capital';
    reason: string;
    chequeIds: string[];
    createdAt: string;
}

export interface UnclearedCheque {
    id: string;
    chequeNo: string;
    bank: string;
    amount: number;
    issueDate: string;
    dueDate: string;
    status: string;
    type: string;
    partyName: string;
    transactionId: string;
    notes: string;
}

export interface CreateBankDepositData {
    bank_account_id: string;
    deposit_date: string;
    amount: number;
    deposit_type: 'Cash' | 'ChequeReceived' | 'ChequeGiven';
    source?: 'business' | 'capital';
    reason?: string;
    cheque_ids?: string[];
    clear_cheque_now?: boolean;
}

// List bank deposits
export async function listBankDeposits(bankAccountId?: string): Promise<BankDeposit[]> {
    const token = localStorage.getItem('cafe_token');
    const params = new URLSearchParams();

    if (bankAccountId) params.append('bankAccountId', bankAccountId);

    // API_BASE_URL is /api/
    // endpoint is /bank-deposits
    const url = `${API_BASE_URL}/bank-deposits${params.toString() ? `?${params.toString()}` : ''}`;

    const response = await fetch(url, {
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
        },
    });

    if (!response.ok) {
        throw new Error(`Failed to fetch bank deposits: ${response.statusText}`);
    }

    const data = await response.json();
    return data.deposits;
}

// Get a single bank deposit
export async function getBankDeposit(id: string): Promise<BankDeposit> {
    const token = localStorage.getItem('cafe_token');
    const response = await fetch(`${API_BASE_URL}/bank-deposits/${id}`, {
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
        },
    });

    if (!response.ok) {
        throw new Error(`Failed to fetch bank deposit: ${response.statusText}`);
    }

    return response.json();
}

// Get uncleared cheques for a bank account
export async function getUnclearedCheques(
    bankAccountId: string,
    chequeType: 'ChequeReceived' | 'ChequeGiven'
): Promise<{ cheques: UnclearedCheque[]; count: number; bankName: string }> {
    const token = localStorage.getItem('cafe_token');

    const response = await fetch(`${API_BASE_URL}/bank-deposits/uncleared-cheques/${bankAccountId}?type=${chequeType}`, {
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
        },
    });

    if (!response.ok) {
        throw new Error(`Failed to fetch uncleared cheques: ${response.statusText}`);
    }

    const data = await response.json();
    return data;
}

// Create a new bank deposit
export async function createBankDeposit(data: CreateBankDepositData): Promise<any> {
    const token = localStorage.getItem('cafe_token');
    const response = await fetch(`${API_BASE_URL}/bank-deposits`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(data),
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to create bank deposit');
    }

    return response.json();
}

// Delete a bank deposit
export async function deleteBankDeposit(id: string): Promise<void> {
    const token = localStorage.getItem('cafe_token');
    const response = await fetch(`${API_BASE_URL}/bank-deposits/${id}`, {
        method: 'DELETE',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
        },
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to delete bank deposit');
    }
}
