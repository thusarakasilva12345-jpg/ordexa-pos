// Real API service for staff management
import type { Staff, StaffLedgerEntry } from '@/types/pos';
import { getApiUrl } from '@/config/api';

const API_BASE_URL = getApiUrl();

export interface CapitalInjection {
  id: string;
  transactionCode: string;
  staffId: string;
  directorName: string;
  amount: number;
  injectionDate: string;
  paymentMethod: 'Cash' | 'Bank Transfer' | 'Cheque';
  chequeNo?: string;
  bankDetails?: string;
  purpose?: string;
  notes?: string;
  createdAt: string;
}

export interface AddCapitalInjectionData {
  amount: number;
  paymentMethod: 'Cash' | 'Bank Transfer' | 'Cheque';
  chequeNo?: string;
  bankDetails?: string;
  purpose?: string;
  notes?: string;
}

export interface PayrollRecord {
  id: string;
  staffId: string;
  staffName: string;
  staffCode: string;
  position: string;
  periodStart: string;
  periodEnd: string;
  baseSalary: number;
  allowances: number;
  deductions: number;
  netPay: number;
  paymentDate?: string;
  paymentMethod?: string;
  status: 'Pending' | 'Paid';
  notes?: string;
  createdAt: string;
}

export interface PayslipPreview {
  staffId: string;
  staffName: string;
  period: string;
  periodStart: string;
  periodEnd: string;
  base: number; // baseSalary from DB
  baseSalary: number; // alias
  allowances: number;
  overtime: number; // part of allowances
  advances: number; // part of deductions
  goodsTaken: number; // part of deductions
  otherDeductions: number; // part of deductions
  deductions: number; // total deductions
  netPay: number;
  status: string;
  paymentDate?: string;
  paymentMethod?: string;
  notes?: string;
}

export interface PaySalaryData {
  staffId: string;
  period: string;
  amount: number;
  paymentMethod: string;
  notes?: string;
  chequeBank?: string;
  chequeNo?: string;
  chequeDate?: string;
}

export async function listStaff(): Promise<Staff[]> {
  const token = localStorage.getItem('cafe_token');
  
  const response = await fetch(`${API_BASE_URL}/staff`, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });
  
  if (!response.ok) {
    throw new Error('Failed to fetch staff');
  }
  return response.json();
}

export async function getStaffById(staffId: string): Promise<Staff> {
  const token = localStorage.getItem('cafe_token');
  
  const response = await fetch(`${API_BASE_URL}/staff/${staffId}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });
  
  if (!response.ok) {
    throw new Error('Failed to fetch staff');
  }
  return response.json();
}

export async function addStaff(staffData: Omit<Staff, 'staffId' | 'active'>): Promise<Staff> {
  const token = localStorage.getItem('cafe_token');
  
  const response = await fetch(`${API_BASE_URL}/staff`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(staffData),
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to create staff member');
  }
  
  return response.json();
}

export async function updateStaff(staffId: string, updates: Partial<Staff>): Promise<Staff> {
  const token = localStorage.getItem('cafe_token');
  
  const response = await fetch(`${API_BASE_URL}/staff/${staffId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(updates),
  });
  
  if (!response.ok) {
    throw new Error('Failed to update staff member');
  }
  
  return response.json();
}

export async function deleteStaff(staffId: string): Promise<void> {
  const token = localStorage.getItem('cafe_token');
  
  const response = await fetch(`${API_BASE_URL}/staff/${staffId}`, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });
  
  if (!response.ok) {
    throw new Error('Failed to delete staff member');
  }
}

export async function getLedgerEntries(staffId: string, period?: string): Promise<StaffLedgerEntry[]> {
  const token = localStorage.getItem('cafe_token');
  const url = new URL(`${API_BASE_URL}/staff/${staffId}/ledger`);
  if (period) {
    url.searchParams.append('period', period);
  }
  
  const response = await fetch(url.toString(), {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });
  
  if (!response.ok) {
    throw new Error('Failed to fetch ledger entries');
  }
  
  return response.json();
}

export async function getLedgerEntriesByDateRange(staffId: string, startDate: string, endDate: string): Promise<StaffLedgerEntry[]> {
  const token = localStorage.getItem('cafe_token');
  const url = new URL(`${API_BASE_URL}/staff/${staffId}/ledger`);
  url.searchParams.append('startDate', startDate);
  url.searchParams.append('endDate', endDate);
  
  const response = await fetch(url.toString(), {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });
  
  if (!response.ok) {
    throw new Error('Failed to fetch ledger entries');
  }
  
  return response.json();
}

export async function addLedgerEntry(staffId: string, entryData: {
  type: string;
  amount: number;
  notes?: string;
  itemId?: string;
  itemCode?: string;
  itemName?: string;
  quantity?: number;
  unit?: string;
  unitPrice?: number;
  priceBasis?: 'Cost' | 'Selling';
}): Promise<StaffLedgerEntry> {
  const token = localStorage.getItem('cafe_token');
  
  const response = await fetch(`${API_BASE_URL}/staff/${staffId}/ledger`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(entryData),
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to add ledger entry');
  }
  
  return response.json();
}

export async function getCapitalInjections(staffId: string): Promise<CapitalInjection[]> {
  const token = localStorage.getItem('cafe_token');
  
  const response = await fetch(`${API_BASE_URL}/staff/${staffId}/capital`, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });
  
  if (!response.ok) {
    throw new Error('Failed to fetch capital injections');
  }
  return response.json();
}

export async function addCapitalInjection(
  staffId: string, 
  data: AddCapitalInjectionData
): Promise<CapitalInjection> {
  const token = localStorage.getItem('cafe_token');
  
  const response = await fetch(`${API_BASE_URL}/staff/${staffId}/capital`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to add capital injection');
  }
  
  return response.json();
}

// Payroll functions
export async function getPayrollForPeriod(period: string, staffId?: string): Promise<PayrollRecord[]> {
  const token = localStorage.getItem('cafe_token');
  const url = new URL(`${API_BASE_URL}/staff/payroll`);
  url.searchParams.append('period', period);
  if (staffId) {
    url.searchParams.append('staffId', staffId);
  }
  
  const response = await fetch(url.toString(), {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });
  
  if (!response.ok) {
    throw new Error('Failed to fetch payroll');
  }
  return response.json();
}

export async function previewPayslip(staffId: string, period: string): Promise<PayslipPreview> {
  const token = localStorage.getItem('cafe_token');
  const url = new URL(`${API_BASE_URL}/staff/payroll/preview/${staffId}`);
  url.searchParams.append('period', period);
  
  const response = await fetch(url.toString(), {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });
  
  if (!response.ok) {
    throw new Error('Failed to preview payslip');
  }
  return response.json();
}

export async function paySalary(data: PaySalaryData): Promise<any> {
  const token = localStorage.getItem('cafe_token');
  
  const response = await fetch(`${API_BASE_URL}/staff/payroll/pay`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to pay salary');
  }
  
  return response.json();
}
