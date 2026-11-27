import { getBaseApiUrl } from '@/config/api';

const API_BASE_URL = getBaseApiUrl();

export interface BankAccount {
    account_id: string;
    bank_name: string;
    account_number: string;
    account_holder_name: string;
    branch?: string;
    account_type: string;
    ifsc_code?: string;
    swift_code?: string;
    current_balance: number;
    is_card_machine_linked?: boolean;
    card_commission_percentage?: number;
    notes?: string;
    created_at: string;
    updated_at: string;
}

export interface CreateBankAccountData {
    bank_name: string;
    account_number: string;
    account_holder_name: string;
    branch?: string;
    account_type: string;
    ifsc_code?: string;
    swift_code?: string;
    current_balance: number;
    is_card_machine_linked?: boolean;
    card_commission_percentage?: number;
    notes?: string;
}

export interface UpdateBankAccountData extends CreateBankAccountData { }

/**
 * List all bank accounts
 */
export async function listBankAccounts(): Promise<BankAccount[]> {
    const token = localStorage.getItem('cafe_token');

    const response = await fetch(`${API_BASE_URL}/api/bank-accounts`, {
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
        },
    });

    if (!response.ok) {
        throw new Error('Failed to fetch bank accounts');
    }

    const data = await response.json();
    return data.accounts || [];
}

/**
 * Get a single bank account by ID
 */
export async function getBankAccount(accountId: string): Promise<BankAccount> {
    const token = localStorage.getItem('cafe_token');

    const response = await fetch(`${API_BASE_URL}/api/bank-accounts/${accountId}`, {
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
        },
    });

    if (!response.ok) {
        throw new Error('Failed to fetch bank account');
    }

    const data = await response.json();
    return data; // Changed from data.account because my backend returns object directly usually? 
    // Wait, backend bankAccounts.ts: `return successResponse(result.rows[0]);` -> json matches object.
    // Frontend original: `return data.account;`. 
    // Code in bankAccounts.ts (backend): `return successResponse(result.rows[0]);`.
    // successResponse format: `res.json(data)`. So `data` IS the account object.
    // Original `cafe-flow-viz` frontend expected `{ account: ... }`?
    // Let's check `cafe-flow-viz` bankAccounts.ts again.
    // `return successResponse(result.rows[0]);` -> This returns just the object.
    // BUT `listBankAccounts` returns `{ accounts: ..., count: ... }`.
    // `getBankAccount` returns `result.rows[0]`.
    // So `d:\cafe-flow-viz\src\lib\bankApi.ts` expecting `data.account` might be wrong if backend sends flat object?
    // OR `successResponse` wraps it?
    // `d:\posaws\express-backend\src\utils\response.ts`: `res.status(code).json(data)`.
    // So `getBankAccount` returns the object directly.
    // `listBankAccounts` returns `{ accounts: [...] }`.
    // So `list` needs `data.accounts`. `get` needs `data`.
    // Wait, I should verify what I wrote in `bankRoutes.ts` (posaws).
    // `return successResponse(res, result.rows[0]);`
    // So `getBankAccount` in frontend should just return `data`.
    // `listBankAccounts` returns `{ accounts: ... }` so `data.accounts` is correct.
}

/**
 * Create a new bank account
 */
export async function createBankAccount(accountData: CreateBankAccountData): Promise<BankAccount> {
    const token = localStorage.getItem('cafe_token');

    const response = await fetch(`${API_BASE_URL}/api/bank-accounts`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(accountData),
    });

    if (!response.ok) {
        const errorText = await response.text();
        try {
            const error = JSON.parse(errorText);
            throw new Error(error.error || 'Failed to create bank account');
        } catch (e) {
            throw new Error(`Failed to create bank account: ${errorText}`);
        }
    }

    const data = await response.json();
    return data; // My backend implementation returns the created object directly.
}

/**
 * Update an existing bank account
 */
export async function updateBankAccount(
    accountId: string,
    accountData: UpdateBankAccountData
): Promise<BankAccount> {
    const token = localStorage.getItem('cafe_token');

    const response = await fetch(`${API_BASE_URL}/api/bank-accounts/${accountId}`, {
        method: 'PUT',
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(accountData),
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to update bank account');
    }

    const data = await response.json();
    return data;
}

/**
 * Delete a bank account
 */
export async function deleteBankAccount(accountId: string): Promise<void> {
    const token = localStorage.getItem('cafe_token');

    const response = await fetch(`${API_BASE_URL}/api/bank-accounts/${accountId}`, {
        method: 'DELETE',
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
        },
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to delete bank account');
    }
}
