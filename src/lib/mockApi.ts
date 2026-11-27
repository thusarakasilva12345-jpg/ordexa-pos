import { Item, Supplier, TxnSummary, TxnDetail, PaymentMethod, Cheque, ChequeStatus, Category, CreditPurchase, CreditPurchaseStatus } from '@/types/pos';
import { Recipe } from '@/types/recipe';

// Mock data store
let mockItems: Item[] = [
  {
    itemId: '1',
    itemCode: 'IC001',
    itemName: 'Vanilla Ice Cream',
    categoryName: 'Ice Cream',
    unit: 'Scoop',
    company: 'Cargills',
    buyingPrice: 50,
    sellingPrice: 120,
    currentStock: 150,
    reorderLevel: 20,
    active: true,
    expireDate: '2025-10-16' // 2 days from now
  },
  {
    itemId: '2',
    itemCode: 'BB001',
    itemName: 'Classic Milk Tea',
    categoryName: 'Bubble Tea',
    unit: 'PCS',
    buyingPrice: 80,
    sellingPrice: 200,
    currentStock: 45,
    reorderLevel: 10,
    active: true,
    expireDate: '2025-10-12' // Expired (2 days ago)
  },
  {
    itemId: '3',
    itemCode: 'CF001',
    itemName: 'Espresso',
    categoryName: 'Coffee',
    unit: 'PCS',
    buyingPrice: 60,
    sellingPrice: 150,
    currentStock: 80,
    reorderLevel: 15,
    active: true,
    expireDate: '2025-10-19' // 5 days from now
  },
  {
    itemId: '4',
    itemCode: 'FR001',
    itemName: 'Fresh Strawberries',
    categoryName: 'Fruit',
    unit: 'KG',
    buyingPrice: 400,
    sellingPrice: 650,
    currentStock: 5,
    reorderLevel: 2,
    active: true,
    expireDate: '2025-10-14' // Today
  },
  {
    itemId: '5',
    itemCode: 'ML001',
    itemName: 'Fresh Milk',
    categoryName: 'Dairy',
    unit: 'L',
    buyingPrice: 200,
    sellingPrice: 350,
    currentStock: 0,
    reorderLevel: 5,
    active: true,
    expireDate: '2025-10-10' // Should not show (no stock)
  }
];

let mockSuppliers: Supplier[] = [
  { 
    supplierId: 'S001', 
    name: 'Cargills Food City', 
    phone: '0112345678',
    email: 'contact@cargills.lk',
    contactPerson: 'Mr. Silva',
    address: 'No 40, York Street, Colombo 01',
    createdAt: new Date('2025-01-01'),
    active: true
  },
  { 
    supplierId: 'S002', 
    name: 'Keells Super', 
    phone: '0117654321',
    email: 'info@keells.com',
    contactPerson: 'Ms. Fernando',
    address: 'Keells Plaza, Union Place, Colombo 02',
    createdAt: new Date('2025-01-01'),
    active: true
  },
  { 
    supplierId: 'S003', 
    name: 'Lanka Distributors', 
    phone: '0115556789',
    email: 'sales@lankadist.lk',
    contactPerson: 'Mr. Perera',
    address: 'Industrial Estate, Colombo 10',
    createdAt: new Date('2025-01-01'),
    active: true
  }
];

// Recipe storage
let mockRecipes: Recipe[] = [];

// Category storage
let mockCategories: Category[] = [
  // Product Categories
  { id: 'CAT-P1', name: 'Ice Cream Parlour', type: 'product', isDefault: true, createdAt: new Date('2025-01-01') },
  { id: 'CAT-P2', name: 'Retail', type: 'product', isDefault: true, createdAt: new Date('2025-01-01') },
  { id: 'CAT-P3', name: 'Bubble Tea', type: 'product', isDefault: true, createdAt: new Date('2025-01-01') },
  { id: 'CAT-P4', name: 'Coffee', type: 'product', isDefault: true, createdAt: new Date('2025-01-01') },
  { id: 'CAT-P5', name: 'Fruit Juice', type: 'product', isDefault: true, createdAt: new Date('2025-01-01') },
  { id: 'CAT-P6', name: 'Short Eats', type: 'product', isDefault: true, createdAt: new Date('2025-01-01') },
  { id: 'CAT-P7', name: 'Ice Cream', type: 'product', isDefault: true, createdAt: new Date('2025-01-01') },
  { id: 'CAT-P8', name: 'Fruit', type: 'product', isDefault: true, createdAt: new Date('2025-01-01') },
  { id: 'CAT-P9', name: 'Dairy', type: 'product', isDefault: true, createdAt: new Date('2025-01-01') },
  { id: 'CAT-P10', name: 'Other', type: 'product', isDefault: true, createdAt: new Date('2025-01-01') },
  
  // Expense Categories
  { id: 'CAT-E1', name: 'Salaries', type: 'expense', isDefault: true, createdAt: new Date('2025-01-01') },
  { id: 'CAT-E2', name: 'Utilities', type: 'expense', isDefault: true, createdAt: new Date('2025-01-01') },
  { id: 'CAT-E3', name: 'Rent', type: 'expense', isDefault: true, createdAt: new Date('2025-01-01') },
  { id: 'CAT-E4', name: 'Supplies', type: 'expense', isDefault: true, createdAt: new Date('2025-01-01') },
  { id: 'CAT-E5', name: 'Maintenance', type: 'expense', isDefault: true, createdAt: new Date('2025-01-01') },
  { id: 'CAT-E6', name: 'Other', type: 'expense', isDefault: true, createdAt: new Date('2025-01-01') },
];

let mockTransactions: TxnDetail[] = [
  {
    id: 'TXN001',
    code: 'SELL-001',
    type: 'Selling',
    paymentMethod: 'Cash',
    dateTimeISO: new Date().toISOString(),
    amount: 540,
    items: [
      {
        itemId: '1',
        itemCode: 'IC001',
        itemName: 'Vanilla Ice Cream',
        categoryName: 'Ice Cream',
        unitPriceOrCost: 120,
        qty: 3,
        lineTotal: 360,
        unit: 'Scoop'
      },
      {
        itemId: '3',
        itemCode: 'CF001',
        itemName: 'Espresso',
        categoryName: 'Coffee',
        unitPriceOrCost: 150,
        qty: 1,
        lineTotal: 150,
        unit: 'PCS'
      }
    ]
  }
];

// Mock API functions
export async function searchItems(queryOrBarcode: string): Promise<Item[]> {
  await new Promise(resolve => setTimeout(resolve, 200));
  const query = queryOrBarcode.toLowerCase();
  return mockItems.filter(item => 
    item.itemCode.toLowerCase().includes(query) ||
    item.itemName.toLowerCase().includes(query)
  );
}

// Stock Search - New API-shaped function
export async function searchStockItems(
  query: string,
  inStockOnly: boolean,
  mode: "selling" | "buying",
  limit: number = 20
): Promise<Item[]> {
  await new Promise((resolve) => setTimeout(resolve, 150));
  
  const q = query.trim().toLowerCase();
  if (!q) {
    // Return popular/recent items
    const popular = mockItems.slice(0, limit);
    if (mode === "selling" || inStockOnly) {
      return popular.filter(item => item.currentStock > 0);
    }
    return popular;
  }

  let results = mockItems.filter((item) =>
    item.itemCode.toLowerCase().includes(q) ||
    item.itemName.toLowerCase().includes(q) ||
    (item.barcode && item.barcode.toLowerCase().includes(q))
  );

  // Apply stock filter
  if (mode === "selling" || inStockOnly) {
    results = results.filter(item => item.currentStock > 0);
  }

  return results.slice(0, limit);
}

// Get item by barcode
export async function getItemByBarcode(
  barcode: string,
  mode: "selling" | "buying"
): Promise<Item | null> {
  await new Promise((resolve) => setTimeout(resolve, 100));
  
  const item = mockItems.find(i => i.barcode === barcode);
  if (!item) return null;
  
  // For selling, only return if in stock
  if (mode === "selling" && item.currentStock <= 0) {
    return null;
  }
  
  return item;
}

// Check item availability
export async function checkItemAvailability(itemId: string): Promise<{
  currentStock: number;
  unit: string;
  nearestExpireDate?: string;
}> {
  await new Promise((resolve) => setTimeout(resolve, 100));
  
  const item = mockItems.find(i => i.itemId === itemId);
  if (!item) throw new Error("Item not found");
  
  return {
    currentStock: item.currentStock,
    unit: item.unit,
    nearestExpireDate: item.expireDate
  };
}

export async function createItem(payload: Partial<Item> & { 
  itemCode: string; 
  itemName: string; 
  buyingPrice: number; 
  sellingPrice: number; 
  unit: string; 
  currentStock: number;
  categoryName: Item['categoryName'];
}): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 300));
  const newItem: Item = {
    itemId: `ITEM-${Date.now()}`,
    ...payload,
    active: true
  };
  mockItems.push(newItem);
}

export async function listItems(params: { 
  search?: string; 
  page?: number; 
  pageSize?: number; 
  category?: string; 
  lowStockOnly?: boolean;
}): Promise<{ rows: Item[]; hasMore: boolean }> {
  await new Promise(resolve => setTimeout(resolve, 200));
  let filtered = [...mockItems];
  
  if (params.search) {
    const query = params.search.toLowerCase();
    filtered = filtered.filter(item =>
      item.itemCode.toLowerCase().includes(query) ||
      item.itemName.toLowerCase().includes(query)
    );
  }
  
  if (params.category) {
    filtered = filtered.filter(item => item.categoryName === params.category);
  }
  
  if (params.lowStockOnly) {
    filtered = filtered.filter(item => 
      item.reorderLevel && item.currentStock <= item.reorderLevel
    );
  }
  
  const pageSize = params.pageSize || 20;
  const page = params.page || 0;
  const start = page * pageSize;
  const rows = filtered.slice(start, start + pageSize);
  
  return { rows, hasMore: filtered.length > start + pageSize };
}

export async function updateItem(itemId: string, patch: Partial<Item>): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 300));
  const index = mockItems.findIndex(item => item.itemId === itemId);
  if (index !== -1) {
    mockItems[index] = { ...mockItems[index], ...patch };
  }
}

export async function deleteItem(itemId: string): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 200));
  mockItems = mockItems.filter(item => item.itemId !== itemId);
}

export async function searchSuppliers(q: string): Promise<Supplier[]> {
  await new Promise(resolve => setTimeout(resolve, 150));
  const query = q.toLowerCase();
  return mockSuppliers.filter(s => 
    s.active !== false && s.name.toLowerCase().includes(query)
  );
}

// Get all suppliers
export async function getSuppliers(): Promise<Supplier[]> {
  await new Promise(resolve => setTimeout(resolve, 200));
  return [...mockSuppliers].sort((a, b) => a.name.localeCompare(b.name));
}

// Get active suppliers only
export async function getActiveSuppliers(): Promise<Supplier[]> {
  await new Promise(resolve => setTimeout(resolve, 200));
  return mockSuppliers.filter(s => s.active !== false).sort((a, b) => a.name.localeCompare(b.name));
}

// Get single supplier by ID
export async function getSupplier(supplierId: string): Promise<Supplier | undefined> {
  await new Promise(resolve => setTimeout(resolve, 150));
  return mockSuppliers.find(s => s.supplierId === supplierId);
}

// Create new supplier
export async function createSupplier(supplier: Omit<Supplier, 'supplierId' | 'createdAt'>): Promise<string> {
  await new Promise(resolve => setTimeout(resolve, 300));
  
  // Check for duplicate name
  const existing = mockSuppliers.find(s => s.name.toLowerCase() === supplier.name.toLowerCase());
  if (existing) {
    throw new Error('Supplier with this name already exists');
  }
  
  const supplierId = `S${String(mockSuppliers.length + 1).padStart(3, '0')}`;
  const newSupplier: Supplier = {
    ...supplier,
    supplierId,
    createdAt: new Date(),
    active: supplier.active !== false
  };
  
  mockSuppliers.push(newSupplier);
  return supplierId;
}

// Update supplier
export async function updateSupplier(supplierId: string, updates: Partial<Omit<Supplier, 'supplierId' | 'createdAt'>>): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 300));
  
  const index = mockSuppliers.findIndex(s => s.supplierId === supplierId);
  if (index === -1) {
    throw new Error('Supplier not found');
  }
  
  // Check for duplicate name if name is being updated
  if (updates.name) {
    const existing = mockSuppliers.find(s => 
      s.supplierId !== supplierId && 
      s.name.toLowerCase() === updates.name!.toLowerCase()
    );
    if (existing) {
      throw new Error('Another supplier with this name already exists');
    }
  }
  
  mockSuppliers[index] = { ...mockSuppliers[index], ...updates };
}

// Delete supplier
export async function deleteSupplier(supplierId: string): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 200));
  
  // Check if supplier has any purchases
  const hasPurchases = mockTransactions.some(t => 
    t.type === 'Buying' && t.supplier?.supplierId === supplierId
  );
  
  if (hasPurchases) {
    throw new Error('Cannot delete supplier with existing purchases. Deactivate instead.');
  }
  
  mockSuppliers = mockSuppliers.filter(s => s.supplierId !== supplierId);
}

// Get supplier purchase history
export async function getSupplierPurchases(
  supplierId: string, 
  startISO?: string, 
  endISO?: string
): Promise<import('@/types/pos').SupplierPurchase[]> {
  await new Promise(resolve => setTimeout(resolve, 200));
  
  let purchases = mockTransactions.filter(t => 
    t.type === 'Buying' && t.supplier?.supplierId === supplierId
  );
  
  if (startISO) {
    purchases = purchases.filter(t => t.dateTimeISO >= startISO);
  }
  if (endISO) {
    purchases = purchases.filter(t => t.dateTimeISO <= endISO);
  }
  
  return purchases.map(t => ({
    txnId: t.id,
    code: t.code,
    dateTimeISO: t.dateTimeISO,
    amount: t.amount,
    paymentMethod: t.paymentMethod,
    items: t.items.map(item => ({
      itemId: item.itemId,
      itemCode: item.itemCode,
      itemName: item.itemName,
      qty: item.qty,
      unitCost: item.unitPriceOrCost,
      lineTotal: item.lineTotal
    })),
    notes: t.notes
  })).sort((a, b) => b.dateTimeISO.localeCompare(a.dateTimeISO));
}

// Get supplier statistics
export async function getSupplierStats(supplierId: string): Promise<{
  totalPurchases: number;
  totalAmount: number;
  lastPurchaseDate?: string;
  itemCount: number;
}> {
  await new Promise(resolve => setTimeout(resolve, 200));
  
  const purchases = mockTransactions.filter(t => 
    t.type === 'Buying' && t.supplier?.supplierId === supplierId
  );
  
  const totalAmount = purchases.reduce((sum, t) => sum + t.amount, 0);
  const lastPurchase = purchases.sort((a, b) => b.dateTimeISO.localeCompare(a.dateTimeISO))[0];
  const uniqueItems = new Set(purchases.flatMap(t => t.items.map(i => i.itemId)));
  
  return {
    totalPurchases: purchases.length,
    totalAmount,
    lastPurchaseDate: lastPurchase?.dateTimeISO,
    itemCount: uniqueItems.size
  };
}

export async function createSellingTxn(payload: Omit<TxnDetail, 'id' | 'type' | 'amount' | 'dateTimeISO'> & { 
  items: TxnDetail['items'];
}): Promise<{ id: string; code: string }> {
  await new Promise(resolve => setTimeout(resolve, 300));
  const amount = payload.items.reduce((sum, item) => sum + item.lineTotal, 0);
  const id = `TXN-${Date.now()}`;
  const code = `BILL${mockTransactions.filter(t => t.type === 'Selling').length + 1}`;
  
  const newTxn: TxnDetail = {
    ...payload,
    id,
    code,
    type: 'Selling',
    amount,
    dateTimeISO: new Date().toISOString()
  };
  
  mockTransactions.push(newTxn);
  
  // Update stock (reduce stock for selling)
  payload.items.forEach(item => {
    const stockItem = mockItems.find(i => i.itemId === item.itemId);
    if (stockItem) {
      stockItem.currentStock -= item.qty;
    }
  });
  
  return { id, code };
}

export async function createBuyingTxn(payload: Omit<TxnDetail, 'id' | 'type' | 'amount' | 'dateTimeISO'> & { 
  items: TxnDetail['items'];
}): Promise<{ id: string; code: string }> {
  await new Promise(resolve => setTimeout(resolve, 300));
  const amount = payload.items.reduce((sum, item) => sum + item.lineTotal, 0);
  const id = `TXN-${Date.now()}`;
  const code = `BUY-${mockTransactions.filter(t => t.type === 'Buying').length + 1}`;
  
  const newTxn: TxnDetail = {
    ...payload,
    id,
    code,
    type: 'Buying',
    amount,
    dateTimeISO: new Date().toISOString()
  };
  
  mockTransactions.push(newTxn);
  
  // Update stock
  payload.items.forEach(item => {
    const stockItem = mockItems.find(i => i.itemId === item.itemId);
    if (stockItem) {
      stockItem.currentStock += item.qty;
    }
  });
  
  return { id, code };
}

export async function listTransactions(params: { 
  dateISO?: string; 
  page?: number; 
  pageSize?: number; 
  search?: string; 
  paymentMethod?: PaymentMethod;
}): Promise<{ rows: TxnSummary[]; hasMore: boolean }> {
  await new Promise(resolve => setTimeout(resolve, 200));
  let filtered = [...mockTransactions];
  
  if (params.dateISO) {
    filtered = filtered.filter(txn => 
      txn.dateTimeISO.startsWith(params.dateISO!)
    );
  }
  
  if (params.search) {
    const query = params.search.toLowerCase();
    filtered = filtered.filter(txn =>
      txn.code.toLowerCase().includes(query) ||
      txn.paymentMethod.toLowerCase().includes(query)
    );
  }
  
  if (params.paymentMethod) {
    filtered = filtered.filter(txn => txn.paymentMethod === params.paymentMethod);
  }
  
  const pageSize = params.pageSize || 50;
  const page = params.page || 0;
  const start = page * pageSize;
  const rows = filtered.slice(start, start + pageSize);
  
  return { rows, hasMore: filtered.length > start + pageSize };
}

export async function getTransactionById(id: string): Promise<TxnDetail> {
  await new Promise(resolve => setTimeout(resolve, 150));
  const txn = mockTransactions.find(t => t.id === id);
  if (!txn) throw new Error('Transaction not found');
  return txn;
}

export async function updateTransaction(id: string, patch: Partial<TxnDetail>): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 300));
  const index = mockTransactions.findIndex(t => t.id === id);
  if (index === -1) throw new Error('Transaction not found');
  
  const oldTxn = mockTransactions[index];
  
  // Calculate stock differences
  if (patch.items) {
    // For each old item, restore stock
    oldTxn.items.forEach(oldItem => {
      const stockItem = mockItems.find(i => i.itemId === oldItem.itemId);
      if (stockItem) {
        if (oldTxn.type === 'Selling') {
          stockItem.currentStock += oldItem.qty; // Restore sold stock
        } else {
          stockItem.currentStock -= oldItem.qty; // Remove bought stock
        }
      }
    });
    
    // For each new item, adjust stock
    patch.items.forEach(newItem => {
      const stockItem = mockItems.find(i => i.itemId === newItem.itemId);
      if (stockItem) {
        if (oldTxn.type === 'Selling') {
          stockItem.currentStock -= newItem.qty; // Consume new qty
        } else {
          stockItem.currentStock += newItem.qty; // Add new qty
        }
      }
    });
  }
  
  mockTransactions[index] = { ...oldTxn, ...patch };
}

export async function deleteTransaction(id: string): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 200));
  const txn = mockTransactions.find(t => t.id === id);
  if (!txn) return;
  
  // Reverse stock changes
  txn.items.forEach(item => {
    const stockItem = mockItems.find(i => i.itemId === item.itemId);
    if (stockItem) {
      if (txn.type === 'Selling') {
        stockItem.currentStock += item.qty; // Restore sold stock
      } else {
        stockItem.currentStock -= item.qty; // Remove bought stock
      }
    }
  });
  
  // Delete linked cheques if transaction was paid by cheque
  if (txn.paymentMethod === 'Cheque') {
    mockCheques = mockCheques.filter(c => c.linkedTxnId !== id);
  }
  
  mockTransactions = mockTransactions.filter(t => t.id !== id);
}

// =============== STAFF & PAYROLL ===============
import type { Staff, StaffLedgerEntry, Expense, Payslip } from '@/types/pos';

let mockStaff: Staff[] = [
  {
    staffId: 'STAFF001',
    name: 'Kasun Perera',
    phone: '0771234567',
    role: 'Cashier',
    baseSalary: 45000,
    joinDate: '2024-01-15',
    active: true
  },
  {
    staffId: 'STAFF002',
    name: 'Nimali Silva',
    phone: '0777654321',
    role: 'Manager',
    baseSalary: 65000,
    joinDate: '2023-06-01',
    active: true
  }
];

let mockLedgerEntries: StaffLedgerEntry[] = [];
let mockExpenses: Expense[] = [];

export async function listStaff(): Promise<Staff[]> {
  await new Promise(resolve => setTimeout(resolve, 150));
  return mockStaff.filter(s => s.active);
}

export async function addStaff(staffData: Omit<Staff, 'staffId' | 'active'>): Promise<Staff> {
  await new Promise(resolve => setTimeout(resolve, 200));
  const staffId = `STAFF${String(mockStaff.length + 1).padStart(3, '0')}`;
  const newStaff: Staff = {
    ...staffData,
    staffId,
    active: true
  };
  mockStaff.push(newStaff);
  return newStaff;
}

export async function getStaffById(staffId: string): Promise<Staff> {
  await new Promise(resolve => setTimeout(resolve, 100));
  const staff = mockStaff.find(s => s.staffId === staffId);
  if (!staff) throw new Error('Staff not found');
  return staff;
}

export async function getLedgerEntries(staffId: string, period?: string): Promise<StaffLedgerEntry[]> {
  await new Promise(resolve => setTimeout(resolve, 150));
  let entries = mockLedgerEntries.filter(e => e.staffId === staffId);
  
  if (period) {
    entries = entries.filter(e => e.dateTimeISO.startsWith(period));
  }
  
  return entries.sort((a, b) => new Date(b.dateTimeISO).getTime() - new Date(a.dateTimeISO).getTime());
}

export async function addLedgerEntry(entry: Omit<StaffLedgerEntry, 'id'>): Promise<{ id: string }> {
  await new Promise(resolve => setTimeout(resolve, 200));
  const id = `LED-${Date.now()}`;
  mockLedgerEntries.push({ ...entry, id });
  return { id };
}

export async function previewPayslip(staffId: string, period: string): Promise<Payslip> {
  await new Promise(resolve => setTimeout(resolve, 300));
  
  const staff = await getStaffById(staffId);
  const entries = await getLedgerEntries(staffId, period);
  
  const base = staff.baseSalary;
  const allowances = entries.filter(e => e.type === 'Allowance').reduce((sum, e) => sum + e.amount, 0);
  const overtime = entries.filter(e => e.type === 'Overtime').reduce((sum, e) => sum + e.amount, 0);
  const advances = entries.filter(e => e.type === 'Advance').reduce((sum, e) => sum + e.amount, 0);
  const goodsTaken = entries.filter(e => e.type === 'GoodsTaken').reduce((sum, e) => sum + e.amount, 0);
  const otherDeductions = entries.filter(e => e.type === 'OtherDeduction').reduce((sum, e) => sum + e.amount, 0);
  const salaryPayments = entries.filter(e => e.type === 'SalaryPayment').reduce((sum, e) => sum + e.amount, 0);
  
  const netPay = base + allowances + overtime - advances - goodsTaken - otherDeductions - salaryPayments;
  
  let status: Payslip['status'] = 'Unpaid';
  if (salaryPayments > 0) {
    status = salaryPayments >= (base + allowances + overtime - advances - goodsTaken - otherDeductions) ? 'Paid' : 'Partially Paid';
  }
  
  return {
    id: `PS-${staffId}-${period}`,
    staffId,
    period,
    base,
    allowances,
    overtime,
    advances,
    goodsTaken,
    otherDeductions,
    netPay,
    status,
    paidAmount: salaryPayments
  };
}

export async function paySalary(params: {
  staffId: string;
  period: string;
  amount: number;
  paymentMethod: PaymentMethod;
  notes?: string;
  cheque?: { bank: string; no: string; date: string };
}): Promise<{ payrollRef: string }> {
  await new Promise(resolve => setTimeout(resolve, 400));
  
  const payrollRef = `PAY-${Date.now()}`;
  const staff = await getStaffById(params.staffId);
  const dateTimeISO = new Date().toISOString();
  
  // Create expense
  const expense: Expense = {
    id: `EXP-${Date.now()}`,
    dateTimeISO,
    category: 'Salaries',
    amount: params.amount,
    paymentMethod: params.paymentMethod,
    notes: `Payslip ${params.period} • ${staff.name}${params.notes ? ' • ' + params.notes : ''}`,
    payrollRef,
    status: params.paymentMethod === 'Cheque' ? 'Pending' : 'Paid',
    ...(params.cheque || {})
  };
  mockExpenses.push(expense);
  
  // Create ledger entry
  const ledgerEntry: StaffLedgerEntry = {
    id: `LED-${Date.now() + 1}`,
    staffId: params.staffId,
    dateTimeISO,
    type: 'SalaryPayment',
    amount: params.amount,
    notes: params.notes,
    payrollRef
  };
  mockLedgerEntries.push(ledgerEntry);
  
  return { payrollRef };
}

export async function addExpense(expense: Omit<Expense, 'id'>): Promise<{ id: string }> {
  await new Promise(resolve => setTimeout(resolve, 200));
  const id = `EXP-${Date.now()}`;
  mockExpenses.push({ ...expense, id });
  return { id };
}

export async function listExpenses(params: {
  startISO?: string;
  endISO?: string;
  category?: string;
  page?: number;
  pageSize?: number;
}): Promise<{ rows: Expense[]; hasMore: boolean }> {
  await new Promise(resolve => setTimeout(resolve, 200));
  let filtered = [...mockExpenses];
  
  if (params.startISO) {
    filtered = filtered.filter(e => e.dateTimeISO >= params.startISO!);
  }
  
  if (params.endISO) {
    filtered = filtered.filter(e => e.dateTimeISO <= params.endISO!);
  }
  
  if (params.category) {
    filtered = filtered.filter(e => e.category === params.category);
  }
  
  filtered.sort((a, b) => new Date(b.dateTimeISO).getTime() - new Date(a.dateTimeISO).getTime());
  
  const pageSize = params.pageSize || 50;
  const page = params.page || 0;
  const start = page * pageSize;
  const rows = filtered.slice(start, start + pageSize);
  
  return { rows, hasMore: filtered.length > start + pageSize };
}

export async function deleteExpense(id: string): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 200));
  mockExpenses = mockExpenses.filter(e => e.id !== id);
}

// =============== REPORTS ===============
import type { ReportRow, ReportQuery } from '@/types/pos';

export async function fetchReportRows(q: ReportQuery): Promise<{ rows: ReportRow[]; hasMore: boolean }> {
  await new Promise(resolve => setTimeout(resolve, 400));
  
  // Convert all transactions into report rows
  let reportRows: ReportRow[] = [];
  
  mockTransactions.forEach(txn => {
    txn.items.forEach(item => {
      reportRows.push({
        id: `${txn.id}-${item.itemId}`,
        dateTimeISO: txn.dateTimeISO,
        code: txn.code,
        type: txn.type,
        paymentMethod: txn.paymentMethod,
        itemId: item.itemId,
        itemName: item.itemName,
        categoryName: item.categoryName,
        qty: item.qty,
        unit: item.unit,
        unitPriceOrCost: item.unitPriceOrCost,
        lineTotal: item.lineTotal,
        party: txn.type === 'Selling' ? 'Cashier' : txn.creditCustomerName || 'Supplier'
      });
    });
  });
  
  // Add expenses as report rows
  mockExpenses.forEach(exp => {
    reportRows.push({
      id: exp.id,
      dateTimeISO: exp.dateTimeISO,
      code: exp.payrollRef || exp.id,
      type: 'Expense' as any,
      paymentMethod: exp.paymentMethod,
      categoryName: exp.category,
      lineTotal: exp.amount,
      party: exp.notes || exp.category
    });
  });
  
  // Filter by date range
  reportRows = reportRows.filter(row => {
    const dt = new Date(row.dateTimeISO);
    const start = new Date(q.startISO);
    const end = new Date(q.endISO);
    return dt >= start && dt <= end;
  });
  
  // Filter by item IDs
  if (q.itemIds && q.itemIds.length > 0) {
    reportRows = reportRows.filter(row => q.itemIds!.includes(row.itemId || ''));
  }
  
  // Filter by transaction types
  if (q.types && q.types.length > 0) {
    reportRows = reportRows.filter(row => q.types!.includes(row.type));
  }
  
  // Filter by payment methods
  if (q.paymentMethods && q.paymentMethods.length > 0) {
    reportRows = reportRows.filter(row => 
      row.paymentMethod && q.paymentMethods!.includes(row.paymentMethod)
    );
  }
  
  // Sort by date descending
  reportRows.sort((a, b) => new Date(b.dateTimeISO).getTime() - new Date(a.dateTimeISO).getTime());
  
  // Pagination
  const page = q.page || 1;
  const pageSize = q.pageSize || 100;
  const start = (page - 1) * pageSize;
  const end = start + pageSize;
  
  return {
    rows: reportRows.slice(start, end),
    hasMore: end < reportRows.length
  };
}

// =============== CHEQUE MANAGEMENT ===============
let mockCheques: Cheque[] = [
  {
    id: 'CHQ001',
    type: 'Payable',
    chequeNo: 'CH001234',
    bank: 'Commercial Bank',
    partyName: 'Fresh Fruits Co.',
    amount: 15000,
    issueDateISO: '2025-10-01T00:00:00.000Z',
    dueDateISO: '2025-10-20T00:00:00.000Z',
    status: 'Pending'
  },
  {
    id: 'CHQ002',
    type: 'Payable',
    chequeNo: 'CH001235',
    bank: 'Sampath Bank',
    partyName: 'Dairy Supplies Ltd.',
    amount: 12500,
    issueDateISO: '2025-10-05T00:00:00.000Z',
    dueDateISO: '2025-10-15T00:00:00.000Z',
    status: 'Pending'
  },
  {
    id: 'CHQ003',
    type: 'Receivable',
    chequeNo: 'RCV00123',
    bank: 'BOC',
    partyName: 'Hotel Paradise',
    amount: 25000,
    issueDateISO: '2025-10-10T00:00:00.000Z',
    dueDateISO: '2025-10-25T00:00:00.000Z',
    status: 'Pending'
  }
];

export async function listCheques(): Promise<Cheque[]> {
  await new Promise(resolve => setTimeout(resolve, 100));
  return [...mockCheques];
}

export async function createCheque(data: Omit<Cheque, 'id'>): Promise<Cheque> {
  await new Promise(resolve => setTimeout(resolve, 100));
  const newCheque: Cheque = {
    ...data,
    id: `CHQ${Date.now()}`
  };
  mockCheques.push(newCheque);
  return newCheque;
}

export async function updateChequeStatus(id: string, status: ChequeStatus): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 100));
  const cheque = mockCheques.find(c => c.id === id);
  if (cheque) {
    cheque.status = status;
    if (status === 'Cleared') {
      cheque.clearedDateISO = new Date().toISOString();
    }
  }
}

export async function clearCheque(id: string): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 100));
  const cheque = mockCheques.find(c => c.id === id);
  if (!cheque || cheque.type !== 'Payable') {
    throw new Error('Invalid cheque or not a payable');
  }
  
  // Update cheque status
  cheque.status = 'Cleared';
  cheque.clearedDateISO = new Date().toISOString();
  
  // Create expense using existing addExpense function
  await addExpense({
    dateTimeISO: new Date().toISOString(),
    category: 'Purchases/Supplier Payment',
    amount: cheque.amount,
    paymentMethod: 'Cheque',
    notes: `Cheque ${cheque.chequeNo} • ${cheque.bank} • ${cheque.partyName}`,
    chequeId: cheque.id,
    status: 'Paid'
  });
}

// =============== CREDIT PURCHASE MANAGEMENT ===============

let mockCreditPurchases: CreditPurchase[] = [
  {
    id: 'CP001',
    supplierId: 'S001',
    supplierName: 'Fresh Fruits Co.',
    invoiceNo: 'INV-2024-098',
    amount: 18000,
    paidAmount: 0,
    balanceAmount: 18000,
    issueDateISO: '2025-10-01T00:00:00.000Z',
    dueDateISO: '2025-10-20T00:00:00.000Z',
    status: 'Pending',
    items: [
      { itemId: '4', itemName: 'Fresh Strawberries', qty: 25, unitCost: 400, lineTotal: 10000 },
      { itemId: '1', itemName: 'Vanilla Ice Cream', qty: 160, unitCost: 50, lineTotal: 8000 }
    ],
    payments: []
  },
  {
    id: 'CP002',
    supplierId: 'S002',
    supplierName: 'Dairy Supplies Ltd.',
    invoiceNo: 'INV-2024-112',
    amount: 12700,
    paidAmount: 5000,
    balanceAmount: 7700,
    issueDateISO: '2025-10-05T00:00:00.000Z',
    dueDateISO: '2025-10-25T00:00:00.000Z',
    status: 'Partially Paid',
    items: [
      { itemId: '5', itemName: 'Fresh Milk', qty: 50, unitCost: 200, lineTotal: 10000 },
      { itemId: '1', itemName: 'Vanilla Ice Cream', qty: 54, unitCost: 50, lineTotal: 2700 }
    ],
    payments: [
      {
        id: 'PAY001',
        dateISO: '2025-10-08T00:00:00.000Z',
        amount: 5000,
        paymentMethod: 'Cash',
        notes: 'Partial payment'
      }
    ]
  }
];

export async function listCreditPurchases(): Promise<CreditPurchase[]> {
  await new Promise(resolve => setTimeout(resolve, 100));
  return [...mockCreditPurchases].sort((a, b) => 
    new Date(b.issueDateISO).getTime() - new Date(a.issueDateISO).getTime()
  );
}

export async function createCreditPurchase(data: Omit<CreditPurchase, 'id' | 'paidAmount' | 'balanceAmount' | 'status' | 'payments'>): Promise<CreditPurchase> {
  await new Promise(resolve => setTimeout(resolve, 100));
  const newCredit: CreditPurchase = {
    ...data,
    id: `CP${Date.now()}`,
    paidAmount: 0,
    balanceAmount: data.amount,
    status: 'Pending',
    payments: []
  };
  mockCreditPurchases.push(newCredit);
  return newCredit;
}

export async function payCreditPurchase(
  id: string, 
  payment: { amount: number; paymentMethod: PaymentMethod; notes?: string }
): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 100));
  const credit = mockCreditPurchases.find(c => c.id === id);
  if (!credit) {
    throw new Error('Credit purchase not found');
  }
  
  // Add payment
  const newPayment = {
    id: `PAY${Date.now()}`,
    dateISO: new Date().toISOString(),
    ...payment
  };
  
  if (!credit.payments) credit.payments = [];
  credit.payments.push(newPayment);
  
  // Update amounts
  credit.paidAmount += payment.amount;
  credit.balanceAmount = credit.amount - credit.paidAmount;
  
  // Update status
  if (credit.balanceAmount <= 0) {
    credit.status = 'Paid';
  } else if (credit.paidAmount > 0) {
    credit.status = 'Partially Paid';
  }
  
  // Create expense for the payment
  await addExpense({
    dateTimeISO: new Date().toISOString(),
    category: 'Purchases/Supplier Payment',
    amount: payment.amount,
    paymentMethod: payment.paymentMethod,
    notes: `Credit Payment • ${credit.supplierName} • Invoice ${credit.invoiceNo}${payment.notes ? ' • ' + payment.notes : ''}`,
    status: 'Paid'
  });
}

export async function updateCreditPurchaseStatus(id: string, status: CreditPurchaseStatus): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 100));
  const credit = mockCreditPurchases.find(c => c.id === id);
  if (credit) {
    credit.status = status;
  }
}

// =============== CASH CLOSE / DENOMINATIONS ===============
type CashClose = {
  date: string;
  denominations: {
    '5000': number; '1000': number; '500': number; '100': number; '50': number;
    '20': number; '10': number; '5': number; '2': number; '1': number;
  };
  actual: number;
  expected: number;
  variance: number;
  bankDeposit?: number;
  note?: string;
  carryForwardToTomorrow: boolean;
};

let mockCashCloses: CashClose[] = [];

export async function getCashSummary(dateISO: string): Promise<{
  opening: number;
  cashSales: number;
  expensesCash: number;
  payoutsCash: number;
  deposits: number;
  expectedClose: number;
}> {
  await new Promise(resolve => setTimeout(resolve, 150));
  
  // Get previous day's closing as opening
  const prevDate = new Date(dateISO);
  prevDate.setDate(prevDate.getDate() - 1);
  const prevDateStr = prevDate.toISOString().split('T')[0];
  const prevClose = mockCashCloses.find(c => c.date === prevDateStr);
  const opening = prevClose?.carryForwardToTomorrow ? prevClose.actual : 0;
  
  // Calculate cash sales (mock: sum of transactions with method=Cash for the date)
  const cashSales = mockTransactions
    .filter(t => t.type === 'Selling' && t.paymentMethod === 'Cash' && t.dateTimeISO.startsWith(dateISO))
    .reduce((sum, t) => sum + t.amount, 0);
  
  // Calculate cash expenses
  const expensesCash = mockExpenses
    .filter(e => e.paymentMethod === 'Cash' && e.dateTimeISO.startsWith(dateISO))
    .reduce((sum, e) => sum + e.amount, 0);
  
  // Payouts (mock: 0 for now, could track separately)
  const payoutsCash = 0;
  
  const deposits = 0; // User will input this
  
  const expectedClose = opening + cashSales - expensesCash - payoutsCash - deposits;
  
  return { opening, cashSales, expensesCash, payoutsCash, deposits, expectedClose };
}

export async function saveCashClose(data: CashClose): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 200));
  
  // Remove existing close for this date
  mockCashCloses = mockCashCloses.filter(c => c.date !== data.date);
  
  // Add new close
  mockCashCloses.push(data);
}

export async function getCashClose(dateISO: string): Promise<CashClose | null> {
  await new Promise(resolve => setTimeout(resolve, 100));
  return mockCashCloses.find(c => c.date === dateISO) || null;
}

// =============== REFRIGERATOR MONITORING ===============
import { Device, Sample, Summary, Tariff, Alert } from "@/types/pos";

let mockDevices: Device[] = [
  {
    deviceId: 'FR-01',
    name: 'Freezer 1',
    location: 'Back Room',
    active: true,
    targetTempC: -18,
    tempMinC: -22,
    tempMaxC: -15,
  },
  {
    deviceId: 'FR-02',
    name: 'Display Fridge 1',
    location: 'Counter',
    active: true,
    targetTempC: 4,
    tempMinC: 2,
    tempMaxC: 8,
  },
  {
    deviceId: 'FR-03',
    name: 'Display Fridge 2',
    location: 'Counter',
    active: true,
    targetTempC: 4,
    tempMinC: 2,
    tempMaxC: 8,
  },
  {
    deviceId: 'FR-04',
    name: 'Beverage Cooler',
    location: 'Front',
    active: true,
    targetTempC: 6,
    tempMinC: 4,
    tempMaxC: 10,
  },
];

let mockSamples: Sample[] = [];
let mockAlerts: Alert[] = [];
let mockTariff: Tariff = { rsPerKWh: 62.0 };

// Generate initial samples
const now = new Date();
mockDevices.forEach(device => {
  for (let i = 0; i < 120; i++) {
    const ts = new Date(now.getTime() - i * 60 * 1000); // Every minute for 2 hours
    const baseTemp = device.targetTempC || 4;
    const tempVariation = (Math.random() - 0.5) * 2;
    const basePower = device.deviceId.includes('Freezer') ? 250 : 150;
    
    mockSamples.push({
      deviceId: device.deviceId,
      tsISO: ts.toISOString(),
      tempC: baseTemp + tempVariation,
      powerW: basePower + Math.random() * 50,
      energyWh: basePower * (1 / 60), // Wh per minute
    });
  }
});

export async function getDevices(): Promise<Device[]> {
  await new Promise(resolve => setTimeout(resolve, 100));
  return mockDevices.filter(d => d.active);
}

export async function updateDevice(deviceId: string, patch: Partial<Device>): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 100));
  const index = mockDevices.findIndex(d => d.deviceId === deviceId);
  if (index !== -1) {
    mockDevices[index] = { ...mockDevices[index], ...patch };
  }
}

export async function getLiveSamples(): Promise<Sample[]> {
  await new Promise(resolve => setTimeout(resolve, 100));
  const latest: Sample[] = [];
  
  mockDevices.forEach(device => {
    const deviceSamples = mockSamples
      .filter(s => s.deviceId === device.deviceId)
      .sort((a, b) => new Date(b.tsISO).getTime() - new Date(a.tsISO).getTime());
    
    if (deviceSamples[0]) {
      latest.push(deviceSamples[0]);
    }
  });
  
  return latest;
}

export async function getSampleSeries(params: {
  deviceId?: string;
  startISO: string;
  endISO: string;
  granularity?: 'minute' | 'hour' | 'day';
}): Promise<Sample[]> {
  await new Promise(resolve => setTimeout(resolve, 200));
  
  let filtered = mockSamples.filter(s => {
    const ts = new Date(s.tsISO);
    const start = new Date(params.startISO);
    const end = new Date(params.endISO);
    
    if (params.deviceId && s.deviceId !== params.deviceId) return false;
    return ts >= start && ts <= end;
  });
  
  // Sort by time
  filtered.sort((a, b) => new Date(a.tsISO).getTime() - new Date(b.tsISO).getTime());
  
  return filtered;
}

export async function getConsumptionSummary(params: {
  startISO: string;
  endISO: string;
}): Promise<{ summaries: Summary[]; total: { energyKWh: number; costRs: number } }> {
  await new Promise(resolve => setTimeout(resolve, 200));
  
  const summaries: Summary[] = [];
  let totalEnergy = 0;
  
  for (const device of mockDevices) {
    const samples = await getSampleSeries({
      deviceId: device.deviceId,
      startISO: params.startISO,
      endISO: params.endISO,
    });
    
    if (samples.length === 0) continue;
    
    const energyKWh = samples.reduce((sum, s) => sum + (s.energyWh || 0), 0) / 1000;
    const avgTempC = samples.reduce((sum, s) => sum + s.tempC, 0) / samples.length;
    const peakPowerW = Math.max(...samples.map(s => s.powerW));
    
    summaries.push({
      deviceId: device.deviceId,
      startISO: params.startISO,
      endISO: params.endISO,
      energyKWh,
      avgTempC,
      peakPowerW,
    });
    
    totalEnergy += energyKWh;
  }
  
  return {
    summaries,
    total: {
      energyKWh: totalEnergy,
      costRs: totalEnergy * mockTariff.rsPerKWh,
    },
  };
}

export async function ingestSamples(samples: Sample | Sample[]): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 100));
  const sampleArray = Array.isArray(samples) ? samples : [samples];
  mockSamples.push(...sampleArray);
  
  // Keep only last 24 hours
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  mockSamples = mockSamples.filter(s => new Date(s.tsISO) >= cutoff);
}

export async function getTariff(): Promise<Tariff> {
  await new Promise(resolve => setTimeout(resolve, 50));
  return mockTariff;
}

export async function setTariff(tariff: Tariff): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 50));
  mockTariff = tariff;
}

export async function getAlerts(params?: {
  status?: 'Open' | 'Acknowledged' | 'Closed';
  deviceId?: string;
}): Promise<Alert[]> {
  await new Promise(resolve => setTimeout(resolve, 100));
  
  let filtered = mockAlerts;
  
  if (params?.status) {
    filtered = filtered.filter(a => a.status === params.status);
  }
  
  if (params?.deviceId) {
    filtered = filtered.filter(a => a.deviceId === params.deviceId);
  }
  
  return filtered;
}

export async function acknowledgeAlert(id: string): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 100));
  const alert = mockAlerts.find(a => a.id === id);
  if (alert && alert.status === 'Open') {
    alert.status = 'Acknowledged';
  }
}

// ============================================
// Recipe Management APIs
// ============================================

export async function saveRecipe(recipe: Recipe): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 300));
  mockRecipes.push(recipe);
}

export async function getRecipes(): Promise<Recipe[]> {
  await new Promise(resolve => setTimeout(resolve, 200));
  return [...mockRecipes];
}

export async function getRecipeById(recipeId: string): Promise<Recipe | null> {
  await new Promise(resolve => setTimeout(resolve, 100));
  return mockRecipes.find(r => r.id === recipeId) || null;
}

export async function updateRecipe(recipeId: string, updates: Partial<Recipe>): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 300));
  const index = mockRecipes.findIndex(r => r.id === recipeId);
  if (index !== -1) {
    mockRecipes[index] = { ...mockRecipes[index], ...updates, updatedAt: new Date() };
  }
}

export async function deleteRecipe(recipeId: string): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 200));
  mockRecipes = mockRecipes.filter(r => r.id !== recipeId);
}

// Create a stock item from a recipe (the finished product)
export async function createItemFromRecipe(recipe: Recipe, initialStock: number = 0): Promise<Item> {
  await new Promise(resolve => setTimeout(resolve, 300));
  
  // Generate item code for the recipe item
  const itemCode = `RECIPE-${recipe.id.slice(0, 8).toUpperCase()}`;
  
  const newItem: Item = {
    itemId: `ITEM-${Date.now()}`,
    itemCode,
    itemName: recipe.name,
    categoryName: (recipe.category as any) || 'Other',
    unit: recipe.outputUnit,
    buyingPrice: recipe.totalCost / recipe.outputQuantity, // Cost per unit
    sellingPrice: recipe.sellingPrice ? recipe.sellingPrice / recipe.outputQuantity : recipe.totalCost / recipe.outputQuantity * 1.5,
    currentStock: initialStock,
    description: recipe.description,
    active: true,
    isRecipeItem: true,
    recipeId: recipe.id
  };
  
  mockItems.push(newItem);
  return newItem;
}

// Get all items created from recipes
export async function getRecipeItems(): Promise<Item[]> {
  await new Promise(resolve => setTimeout(resolve, 150));
  return mockItems.filter(item => item.isRecipeItem);
}

// Produce recipe items (when you make a batch, it deducts ingredients and adds finished product)
export async function produceRecipeItem(
  recipeId: string, 
  batchMultiplier: number = 1
): Promise<{ success: boolean; message: string; item?: Item }> {
  await new Promise(resolve => setTimeout(resolve, 400));
  
  const recipe = mockRecipes.find(r => r.id === recipeId);
  if (!recipe) {
    return { success: false, message: 'Recipe not found' };
  }
  
  // Check if all ingredients are available
  const insufficientIngredients = [];
  for (const ingredient of recipe.ingredients) {
    const item = mockItems.find(i => i.itemId === ingredient.itemId);
    if (!item) {
      return { success: false, message: `Ingredient ${ingredient.itemName} not found in inventory` };
    }
    
    const requiredQty = ingredient.quantity * batchMultiplier;
    if (item.currentStock < requiredQty) {
      insufficientIngredients.push({
        name: ingredient.itemName,
        required: requiredQty,
        available: item.currentStock,
        unit: item.unit
      });
    }
  }
  
  if (insufficientIngredients.length > 0) {
    const details = insufficientIngredients.map(ing => 
      `${ing.name}: need ${ing.required} ${ing.unit}, have ${ing.available} ${ing.unit}`
    ).join('; ');
    return { 
      success: false, 
      message: `Insufficient ingredients: ${details}` 
    };
  }
  
  // Deduct ingredients from stock
  for (const ingredient of recipe.ingredients) {
    const item = mockItems.find(i => i.itemId === ingredient.itemId);
    if (item) {
      item.currentStock -= ingredient.quantity * batchMultiplier;
    }
  }
  
  // Find or create the recipe item
  let recipeItem = mockItems.find(i => i.recipeId === recipeId);
  if (!recipeItem) {
    recipeItem = await createItemFromRecipe(recipe, 0);
  }
  
  // Add the produced quantity to stock
  const producedQuantity = recipe.outputQuantity * batchMultiplier;
  recipeItem.currentStock += producedQuantity;
  
  return { 
    success: true, 
    message: `Successfully produced ${producedQuantity} ${recipe.outputUnit} of ${recipe.name}`,
    item: recipeItem
  };
}

// ============================================
// Category Management APIs
// ============================================

export async function getCategories(type?: 'product' | 'expense'): Promise<Category[]> {
  await new Promise(resolve => setTimeout(resolve, 150));
  
  let categories = type ? mockCategories.filter(cat => cat.type === type) : mockCategories;
  
  // Add item counts to categories
  const categoriesWithCounts = categories.map(cat => {
    let itemCount = 0;
    if (cat.type === 'product') {
      itemCount = mockItems.filter(item => item.categoryName === cat.name).length;
    } else if (cat.type === 'expense') {
      // Count expenses in this category (would need to track in actual implementation)
      itemCount = 0; // TODO: Implement expense counting
    }
    
    return {
      ...cat,
      itemCount
    };
  });
  
  return categoriesWithCounts;
}

export async function getCategoryById(categoryId: string): Promise<Category | null> {
  await new Promise(resolve => setTimeout(resolve, 100));
  return mockCategories.find(c => c.id === categoryId) || null;
}

export async function createCategory(
  name: string, 
  type: 'product' | 'expense',
  description?: string
): Promise<Category> {
  await new Promise(resolve => setTimeout(resolve, 300));
  
  // Check if category name already exists within the same type
  if (mockCategories.some(c => c.type === type && c.name.toLowerCase() === name.toLowerCase())) {
    throw new Error('Category name already exists in this type');
  }
  
  const prefix = type === 'product' ? 'P' : 'E';
  const newCategory: Category = {
    id: `CAT-${prefix}-${Date.now()}`,
    name,
    type,
    description,
    isDefault: false,
    createdAt: new Date(),
    itemCount: 0
  };
  
  mockCategories.push(newCategory);
  return newCategory;
}

export async function updateCategory(categoryId: string, name: string, description?: string): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 300));
  
  const category = mockCategories.find(c => c.id === categoryId);
  if (!category) {
    throw new Error('Category not found');
  }
  
  // Check if new name conflicts with existing categories (excluding current, same type)
  if (mockCategories.some(c => 
    c.id !== categoryId && 
    c.type === category.type && 
    c.name.toLowerCase() === name.toLowerCase()
  )) {
    throw new Error('Category name already exists');
  }
  
  const oldName = category.name;
  category.name = name;
  category.description = description;
  
  // Update all items that use this category (only for product categories)
  if (category.type === 'product') {
    mockItems.forEach(item => {
      if (item.categoryName === oldName) {
        item.categoryName = name as any;
      }
    });
  }
  // For expense categories, you would update expense records here
}

export async function deleteCategory(categoryId: string): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 300));
  
  const category = mockCategories.find(c => c.id === categoryId);
  if (!category) {
    throw new Error('Category not found');
  }
  
  if (category.isDefault) {
    throw new Error('Cannot delete default categories');
  }
  
  // Check if any items use this category
  if (category.type === 'product') {
    const itemsInCategory = mockItems.filter(item => item.categoryName === category.name);
    if (itemsInCategory.length > 0) {
      throw new Error(`Cannot delete category. ${itemsInCategory.length} items are using this category. Please reassign them first.`);
    }
  }
  // For expense categories, check expenses here
  
  mockCategories = mockCategories.filter(c => c.id !== categoryId);
}

export async function getCategoryNames(type?: 'product' | 'expense'): Promise<string[]> {
  await new Promise(resolve => setTimeout(resolve, 100));
  const categories = type ? mockCategories.filter(c => c.type === type) : mockCategories;
  return categories.map(c => c.name);
}

// Process inventory returns (deduct stock)
export interface ReturnItem {
  itemId: string;
  itemName: string;
  returnQty: number;
  unit: string;
  reason: string;
  buyingPrice: number;
  returnType?: 'cash' | 'replacement';
  refundAmount?: number;
  newExpireDate?: string;
}

export interface ReturnTransaction {
  items: ReturnItem[];
  notes?: string;
}

export async function processInventoryReturns(transaction: ReturnTransaction): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 300));
  
  // Validate and process returns
  for (const returnItem of transaction.items) {
    const stockItem = mockItems.find(i => i.itemId === returnItem.itemId);
    
    if (!stockItem) {
      throw new Error(`Item not found: ${returnItem.itemName}`);
    }
    
    if (stockItem.currentStock < returnItem.returnQty) {
      throw new Error(`Insufficient stock for ${returnItem.itemName}. Available: ${stockItem.currentStock} ${stockItem.unit}`);
    }
    
    // Deduct returned stock
    stockItem.currentStock -= returnItem.returnQty;
    
    // Handle different return types
    if (returnItem.returnType === 'replacement' && returnItem.newExpireDate) {
      // Add replacement stock with new expiry date
      stockItem.currentStock += returnItem.returnQty;
      stockItem.expireDate = returnItem.newExpireDate;
      
      console.log(`Replacement: ${returnItem.itemName} - ${returnItem.returnQty} ${returnItem.unit} with new expiry: ${returnItem.newExpireDate}`);
    } else if (returnItem.returnType === 'cash' && returnItem.refundAmount) {
      // For cash refunds, this would typically:
      // 1. Create a negative sales transaction (or expense)
      // 2. Deduct from today's sales total
      // 3. Record in financial reports
      
      console.log(`Cash Refund: ${returnItem.itemName} - Rs. ${returnItem.refundAmount}`);
      
      // In a real system, you might create a refund transaction:
      // await createRefundTransaction({
      //   itemId: returnItem.itemId,
      //   amount: returnItem.refundAmount,
      //   reason: returnItem.reason
      // });
    }
  }
  
  // Calculate totals for logging
  const totalCashRefunds = transaction.items
    .filter(i => i.returnType === 'cash')
    .reduce((sum, i) => sum + (i.refundAmount || 0), 0);
    
  const totalReplacements = transaction.items.filter(i => i.returnType === 'replacement').length;
  
  const totalStockValue = transaction.items.reduce((sum, item) => 
    sum + (item.buyingPrice * item.returnQty), 0
  );
  
  // Log the transaction
  console.log('Return Transaction Processed:', {
    timestamp: new Date().toISOString(),
    itemCount: transaction.items.length,
    cashRefunds: totalCashRefunds,
    replacements: totalReplacements,
    stockValueLoss: totalStockValue,
    items: transaction.items,
    notes: transaction.notes,
  });
}


