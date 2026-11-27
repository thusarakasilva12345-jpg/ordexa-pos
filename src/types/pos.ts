export type TransactionType = 'Selling' | 'Buying' | 'Expense' | 'Transfer';
export type PaymentMethod = 'Cash' | 'Card' | 'QR' | 'Cheque' | 'Credit' | 'Bank Transfer';

export type CategoryType = 'product' | 'expense';

// ... (omitted lines)

export type TxnSummary = {
  id: string;
  code: string;
  type: TransactionType;
  paymentMethod: PaymentMethod;
  dateTimeISO: string;
  date_time?: string; // Backend raw column
  amount: number;
  // Extended fields
  created_by?: string;
  created_by_username?: string;
  parent_id?: string | null;
  notes?: string;
};

export type CategoryName =
  | 'Ice Cream Parlour'
  | 'Retail'
  | 'Bubble Tea'
  | 'Coffee'
  | 'Fruit Juice'
  | 'Short Eats'
  | 'Ice Cream'
  | 'Fruit'
  | 'Dairy'
  | 'Other'
  | string; // Allow custom categories

export type ExpenseCategoryName =
  | 'Salaries'
  | 'Utilities'
  | 'Rent'
  | 'Supplies'
  | 'Maintenance'
  | 'Other'
  | string; // Allow custom expense categories

export type Category = {
  id: string;
  name: string;
  type: CategoryType; // NEW: 'product' or 'expense'
  description?: string;
  isDefault: boolean; // Can't delete default categories
  createdAt: Date;
  itemCount?: number; // Number of items/expenses in this category
};

export type Item = {
  itemId: string;
  itemCode: string;
  barcode?: string;
  itemName: string;
  categoryName: CategoryName;
  unit: 'PCS' | 'KG' | 'L' | 'Pack' | 'Bottle' | 'Scoop' | string;
  company?: string;
  supplierId?: string;
  buyingPrice: number;
  sellingPrice: number;
  currentStock: number;
  reorderLevel?: number;
  packageSize?: number; // Size/capacity for KG/L items (e.g., 2.5 for 2.5KG bag, 1.5 for 1.5L bottle)
  // Ice Cream Parlour Fields
  itemType?: 'raw_bulk' | 'sellable';
  canSellByScoop?: boolean;
  canSellDirect?: boolean;
  scoopPrice?: number;
  containerPrice?: number;
  containerSize?: number;
  conversionRatio?: number;
  linkedItemId?: string;
  expireDate?: string;
  description?: string;
  imageUrl?: string;
  active?: boolean;
  isRecipeItem?: boolean; // Flag to indicate this item is created from a recipe
  recipeId?: string; // Reference to the recipe if this is a recipe-based item
};

export type Supplier = {
  supplierId: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  contactPerson?: string;
  createdAt: Date;
  active?: boolean;
  notes?: string;
};

export type SupplierPurchase = {
  txnId: string;
  code: string;
  dateTimeISO: string;
  amount: number;
  paymentMethod: PaymentMethod;
  items: Array<{
    itemId: string;
    itemCode: string;
    itemName: string;
    qty: number;
    unitCost: number;
    lineTotal: number;
  }>;
  notes?: string;
};

// TxnSummary removed (duplicate)

export type TxnDetail = TxnSummary & {
  items: Array<{
    itemId: string;
    itemCode: string;
    itemName: string;
    categoryName: string;
    unitPriceOrCost: number;
    qty: number;
    lineTotal: number;
    unit: string;
  }>;
  cardTxnNo?: string;
  qrRef?: string;
  chequeBank?: string;
  chequeNo?: string;
  chequeDate?: string;
  creditCustomerName?: string;
  creditCustomerPhone?: string;
  creditDueDate?: string;
  supplier?: { name: string; supplierId?: string };
  customer?: { name: string; phone?: string };
  cheque?: { bank: string; no: string; dueDateISO: string };
  invoiceDiscount?: { type: '%' | 'Rs'; value: number };
  notes?: string;
};

export type ReportRow = {
  id: string;
  dateTimeISO: string;
  code: string;
  type: TransactionType;
  paymentMethod?: PaymentMethod;
  itemId?: string;
  itemCode?: string;
  itemName?: string;
  categoryId?: string;
  categoryName?: string;
  qty?: number;
  unit?: string;
  unitPriceOrCost?: number;
  itemBuyingPrice?: number | null;
  itemSellingPrice?: number | null;
  lineTotal: number;
  party?: string;
  notes?: string;
  customerName?: string;
  supplierId?: string;
  transactionId?: string;
  transactionAmount?: number;
  transactionDiscount?: number;
  transactionDeliveryCharge?: number;
  userId?: string;
  cashierName?: string;
};

export type ReportQuery = {
  startISO: string;
  endISO: string;
  itemIds?: string[];
  types?: TransactionType[];
  paymentMethods?: PaymentMethod[];
  page?: number;
  pageSize?: number;
};

// Staff & Payroll types
export type StaffRole = 'Director' | 'Manager' | 'Cashier' | 'Member';

export type Staff = {
  staffId: string;
  name: string;
  phone?: string;
  email?: string;
  role?: StaffRole;
  baseSalary: number;
  salaryPaymentDay?: number; // Day of month when salary is paid (1-31)
  joinDate?: string;
  active?: boolean;
  photoUrl?: string;
};

export type StaffLedgerEntry = {
  id: string;
  staffId: string;
  dateTimeISO: string;
  type: string; // Dynamic types loaded from categories table
  amount: number;
  notes?: string;
  payrollRef?: string;
  // Item details (for Items entry type)
  itemId?: string;
  itemCode?: string;
  itemName?: string;
  quantity?: number;
  unit?: string;
  unitPrice?: number;
  priceBasis?: 'Cost' | 'Selling';
  // Legacy format (kept for backward compatibility)
  goods?: {
    itemId: string;
    itemName: string;
    unit: string;
    qty: number;
    priceBasis: 'Cost' | 'Selling';
    unitPrice: number;
  };
};

export type ChequeType = 'Issued' | 'Received';
export type ChequeStatus = 'Pending' | 'Cleared' | 'Bounced' | 'Cancelled';

export type Cheque = {
  id: string;
  type: ChequeType;
  chequeNo: string;
  bank: string;
  partyName: string;
  amount: number;
  issueDateISO: string;
  dueDateISO: string;
  status: ChequeStatus;
  clearedDateISO?: string;
  linkedTxnId?: string;
  notes?: string;
};

// Credit Purchase (Goods taken on credit - liability until paid)
export type CreditPurchaseStatus = 'Pending' | 'PartialPaid' | 'FullyPaid' | 'Overdue' | 'Cancelled';

export type CreditPurchase = {
  id: string;
  supplierId: string;
  supplierName: string;
  invoiceNo: string;
  amount: number;
  paidAmount: number;
  balanceAmount: number;
  issueDateISO: string;
  dueDateISO: string;
  status: CreditPurchaseStatus;
  type?: 'Payable' | 'Receivable'; // Payable = we owe, Receivable = they owe us
  linkedTxnId?: string; // Link to buying transaction
  items?: Array<{
    itemId: string;
    itemName: string;
    qty: number;
    unitCost: number;
    lineTotal: number;
  }>;
  notes?: string;
  payments?: Array<{
    id: string;
    dateISO: string;
    amount: number;
    paymentMethod: PaymentMethod;
    notes?: string;
  }>;
};

export type Expense = {
  id: string;
  dateTimeISO: string;
  category: ExpenseCategoryName; // Use the dynamic expense category type
  amount: number;
  paymentMethod: PaymentMethod;
  chequeBank?: string;
  chequeNo?: string;
  chequeDate?: string;
  notes?: string;
  payrollRef?: string;
  status?: 'Paid' | 'Pending';
  chequeId?: string;
};

export type Payslip = {
  id: string;
  staffId: string;
  period: string; // 'YYYY-MM'
  base: number;
  allowances: number;
  overtime: number;
  advances: number;
  goodsTaken: number;
  otherDeductions: number;
  netPay: number;
  status: 'Unpaid' | 'Partially Paid' | 'Paid';
  paidAmount?: number;
};

export type CapitalInjection = {
  id: string;
  transactionCode: string;
  staffId?: string;
  directorName: string;
  amount: number;
  injectionDate: string;
  paymentMethod: 'Cash' | 'Bank Transfer' | 'Cheque';
  chequeNo?: string;
  bankDetails?: string;
  purpose?: string;
  notes?: string;
  createdAt?: string;
};

// Refrigerator Monitoring Types
export type Device = {
  deviceId: string;
  name: string;
  location?: string;
  active: boolean;
  targetTempC?: number;
  tempMinC?: number;
  tempMaxC?: number;
};

export type Sample = {
  deviceId: string;
  tsISO: string;
  tempC: number;
  powerW: number;
  energyWh?: number;
  doorOpen?: boolean;
  voltage?: number;
  currentA?: number;
};

export type Summary = {
  deviceId: string;
  startISO: string;
  endISO: string;
  energyKWh: number;
  avgTempC: number;
  peakPowerW: number;
};

export type Tariff = {
  rsPerKWh: number;
};

export type Alert = {
  id: string;
  deviceId: string;
  kind: 'HighTemp' | 'LowTemp' | 'NoData' | 'Spike';
  startedISO: string;
  endedISO?: string;
  status: 'Open' | 'Acknowledged' | 'Closed';
  message: string;
};
