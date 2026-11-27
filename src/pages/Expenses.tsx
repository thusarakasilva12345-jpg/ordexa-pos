import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import Footer from "@/components/Footer";
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Plus, Trash2, Eye } from 'lucide-react';
import { listExpenses, createExpense, deleteExpense, getExpense, Expense } from '@/lib/expenseApi';
import { getCategoryNames } from '@/lib/categoryApi';
import type { PaymentMethod } from '@/types/pos';
import { toast } from '@/hooks/use-toast';
import { getTodayFormatted } from '@/lib/dateUtils';
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";

interface ExpenseItem {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  quantity: number;
  unitPrice: number;
  totalValue: number;
  reason?: string;
}

interface ExpenseWithItems extends Expense {
  items?: ExpenseItem[];
  transactionCode?: string;
}

export default function Expenses() {
  const { theme } = useTheme();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [startDate, setStartDate] = useState(getTodayFormatted());
  const [endDate, setEndDate] = useState(getTodayFormatted());
  const [categoryFilter, setCategoryFilter] = useState('all');
  
  // Add expense dialog
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [expenseDate, setExpenseDate] = useState(getTodayFormatted());
  const [category, setCategory] = useState<string>('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [notes, setNotes] = useState('');
  const [chequeBank, setChequeBank] = useState('');
  const [chequeNo, setChequeNo] = useState('');
  const [chequeDate, setChequeDate] = useState('');
  
  // View dialog
  const [showViewDialog, setShowViewDialog] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState<ExpenseWithItems | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  useEffect(() => {
    loadExpenseCategories();
  }, []);

  useEffect(() => {
    loadExpenses();
  }, [startDate, endDate, categoryFilter]);

  async function loadExpenseCategories() {
    try {
      const categories = await getCategoryNames('expense');
      setExpenseCategories(categories);
      // Set first category as default if available
      if (categories.length > 0 && !category) {
        setCategory(categories[0]);
      }
    } catch (error) {
      console.error('Failed to load expense categories:', error);
      toast({ 
        title: 'Error', 
        description: 'Failed to load expense categories',
        variant: 'destructive' 
      });
    }
  }

  async function loadExpenses() {
    setLoading(true);
    try {
      const { rows } = await listExpenses({
        startDate: startDate,
        endDate: endDate,
        category: categoryFilter === 'all' ? undefined : categoryFilter
      });
      setExpenses(rows || []);
    } catch (error) {
      console.error('Error loading expenses:', error);
      setExpenses([]);
      toast({ title: 'Error loading expenses', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }

  async function handleAddExpense() {
    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      toast({ title: 'Invalid amount', variant: 'destructive' });
      return;
    }

    if (!category) {
      toast({ title: 'Please select a category', variant: 'destructive' });
      return;
    }

    if (paymentMethod === 'Cheque' && (!chequeBank || !chequeNo || !chequeDate)) {
      toast({ title: 'Please fill in all cheque details', variant: 'destructive' });
      return;
    }

    try {
      // Create description from notes or category
      const description = notes.trim() || `${category} expense`;
      
      await createExpense({
        expense_date: expenseDate,
        category,
        description,
        amount: amountNum,
        payment_method: paymentMethod,
        status: paymentMethod === 'Cheque' ? 'Pending' : 'Paid',
        notes: notes.trim() || undefined,
        paid_to: paymentMethod === 'Cheque' ? chequeBank : undefined
      });

      toast({ title: 'Expense added successfully' });
      setShowAddDialog(false);
      resetForm();
      loadExpenses();
    } catch (error: any) {
      toast({ 
        title: 'Error adding expense', 
        description: error.message,
        variant: 'destructive' 
      });
    }
  }

  async function handleViewExpense(expense: Expense) {
    setShowViewDialog(true);
    setLoadingDetails(true);
    try {
      const details = await getExpense(expense.id);
      setSelectedExpense(details as ExpenseWithItems);
    } catch (error) {
      console.error('Error loading expense details:', error);
      toast({ title: 'Error loading details', variant: 'destructive' });
      setSelectedExpense(expense as ExpenseWithItems);
    } finally {
      setLoadingDetails(false);
    }
  }

  async function handleDeleteExpense(id: string) {
    if (!confirm('Are you sure you want to delete this expense?')) return;

    try {
      await deleteExpense(id);
      toast({ title: 'Expense deleted' });
      loadExpenses();
    } catch (error) {
      toast({ title: 'Error deleting expense', variant: 'destructive' });
    }
  }

  function resetForm() {
    // Reset to first category if available
    if (expenseCategories.length > 0) {
      setCategory(expenseCategories[0]);
    }
    setExpenseDate(getTodayFormatted());
    setAmount('');
    setPaymentMethod('Cash');
    setNotes('');
    setChequeBank('');
    setChequeNo('');
    setChequeDate('');
  }

  const totalExpenses = (expenses || []).reduce((sum, e) => sum + (typeof e.amount === 'string' ? parseFloat(e.amount) : e.amount), 0);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="shadow-lg bg-gradient-to-r from-primary to-primary/80 py-4 px-6 rounded-t-lg text-white">
        <div className="w-full">
          <h1 className="text-3xl font-bold text-white text-center">Expenses</h1>
        </div>
      </header>
      
      <div className="p-6 space-y-6 flex-1">
        <div className="flex items-center justify-between">
          <Button onClick={() => setShowAddDialog(true)} className="bg-primary text-white font-bold shadow-lg hover:shadow-xl hover:opacity-90">
            <Plus className="h-4 w-4 mr-2" />
            Add Expense
          </Button>
        </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid md:grid-cols-4 gap-4">
          <div>
            <Label>Start Date</Label>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div>
            <Label>End Date</Label>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          <div>
            <Label>Category</Label>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {expenseCategories.map(cat => (
                  <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end">
            <Button onClick={loadExpenses} className="w-full">
              Load Expenses
            </Button>
          </div>
        </div>
      </Card>

      {/* Summary */}
      <Card className="p-6">
        <div className="flex justify-between items-center">
          <div>
            <div className="text-sm text-muted-foreground">Total Expenses</div>
            <div className="text-3xl font-bold text-red-600">
              Rs. {totalExpenses.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div className="text-sm text-muted-foreground">
            {expenses.length} transaction{expenses.length !== 1 ? 's' : ''}
          </div>
        </div>
      </Card>

      {/* Expenses Table */}
      <Card>
        {loading ? (
          <div className="p-12 text-center text-muted-foreground">Loading...</div>
        ) : expenses.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground">No expenses found</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b">
                <tr className="text-left">
                  <th className="p-3">Date & Time</th>
                  <th className="p-3">Category</th>
                  <th className="p-3">Amount (Rs.)</th>
                  <th className="p-3">Payment Method</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Notes</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map(expense => (
                  <tr key={expense.id} className="border-b hover:bg-muted/50">
                    <td className="p-3">
                      <div>{format(new Date(expense.expense_date), 'MMM dd, yyyy')}</div>
                      <div className="text-xs text-muted-foreground">
                        {format(new Date(expense.created_at), 'HH:mm:ss')}
                      </div>
                    </td>
                    <td className="p-3">
                      <Badge variant={expense.category_name === 'Salaries' ? 'default' : 'secondary'}>
                        {expense.category_name || 'Uncategorized'}
                      </Badge>
                    </td>
                    <td className="p-3 font-semibold text-red-600">
                      {(typeof expense.amount === 'string' ? parseFloat(expense.amount) : expense.amount).toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="p-3">{expense.payment_method}</td>
                    <td className="p-3">
                      <Badge variant={expense.status === 'Paid' ? 'default' : 'outline'}>
                        {expense.status || 'Paid'}
                      </Badge>
                    </td>
                    <td className="p-3 max-w-xs truncate">
                      {expense.notes || '-'}
                    </td>
                    <td className="p-3">
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleViewExpense(expense)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDeleteExpense(expense.id)}
                        >
                          <Trash2 className="h-4 w-4 text-red-600" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Add Expense Dialog */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Expense</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label>Date*</Label>
              <Input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
              />
            </div>

            <div>
              <Label>Category*</Label>
              <Select value={category} onValueChange={(v) => setCategory(v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {expenseCategories.map(cat => (
                    <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>Amount (Rs.)*</Label>
              <Input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                min="0"
                step="0.01"
                placeholder="0.00"
              />
            </div>

            <div>
              <Label>Payment Method*</Label>
              <Select value={paymentMethod} onValueChange={(v) => setPaymentMethod(v as PaymentMethod)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Cash">Cash</SelectItem>
                  <SelectItem value="Card">Card</SelectItem>
                  <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                  <SelectItem value="Cheque">Cheque</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {paymentMethod === 'Cheque' && (
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <Label>Bank*</Label>
                  <Input
                    value={chequeBank}
                    onChange={(e) => setChequeBank(e.target.value)}
                    placeholder="Bank"
                  />
                </div>
                <div>
                  <Label>Cheque No*</Label>
                  <Input
                    value={chequeNo}
                    onChange={(e) => setChequeNo(e.target.value)}
                    placeholder="123456"
                  />
                </div>
                <div>
                  <Label>Date*</Label>
                  <Input
                    type="date"
                    value={chequeDate}
                    onChange={(e) => setChequeDate(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div>
              <Label>Notes</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add notes..."
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddDialog(false)}>Cancel</Button>
            <Button onClick={handleAddExpense}>Add Expense</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Expense Dialog */}
      {selectedExpense && (
        <Dialog open={showViewDialog} onOpenChange={setShowViewDialog}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Expense Details</DialogTitle>
            </DialogHeader>

            {loadingDetails ? (
              <div className="py-8 text-center text-muted-foreground">Loading details...</div>
            ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Date & Time</Label>
                  <div className="text-lg">
                    {format(new Date(selectedExpense.expense_date), 'MMM dd, yyyy')}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {format(new Date(selectedExpense.created_at), 'HH:mm:ss')}
                  </div>
                </div>
                <div>
                  <Label>Category</Label>
                  <div className="text-lg">
                    <Badge variant={selectedExpense.category_name === 'Salaries' ? 'default' : selectedExpense.category_name === 'Inventory Loss' ? 'destructive' : 'secondary'}>
                      {selectedExpense.category_name || 'Uncategorized'}
                    </Badge>
                  </div>
                </div>
              </div>

              <div>
                <Label>Total Amount</Label>
                <div className="text-2xl font-bold text-red-600">
                  Rs. {(typeof selectedExpense.amount === 'string' ? parseFloat(selectedExpense.amount) : selectedExpense.amount).toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                </div>
              </div>

              {selectedExpense.transactionCode && (
                <div>
                  <Label>Transaction Code</Label>
                  <div className="text-sm font-mono bg-muted p-2 rounded">{selectedExpense.transactionCode}</div>
                </div>
              )}

              {/* Items List for Inventory Loss */}
              {selectedExpense.items && selectedExpense.items.length > 0 && (
                <div>
                  <Label className="text-base font-semibold">Loss Items ({selectedExpense.items.length})</Label>
                  <Card className="mt-2">
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="border-b bg-muted/50">
                          <tr>
                            <th className="p-2 text-left">Item Code</th>
                            <th className="p-2 text-left">Item Name</th>
                            <th className="p-2 text-right">Qty</th>
                            <th className="p-2 text-right">Unit Price</th>
                            <th className="p-2 text-right">Total Value</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedExpense.items.map((item) => (
                            <tr key={item.id} className="border-b">
                              <td className="p-2 font-mono text-xs">{item.itemCode}</td>
                              <td className="p-2">{item.itemName}</td>
                              <td className="p-2 text-right font-semibold">{item.quantity}</td>
                              <td className="p-2 text-right">
                                Rs. {item.unitPrice.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                              </td>
                              <td className="p-2 text-right font-semibold text-red-600">
                                Rs. {item.totalValue.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="border-t-2 bg-muted/30">
                          <tr>
                            <td colSpan={4} className="p-2 text-right font-semibold">Total Loss Value:</td>
                            <td className="p-2 text-right font-bold text-red-600">
                              Rs. {selectedExpense.items.reduce((sum, item) => sum + item.totalValue, 0).toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </Card>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Payment Method</Label>
                  <div className="text-lg">{selectedExpense.payment_method}</div>
                </div>
                <div>
                  <Label>Status</Label>
                  <div>
                    <Badge variant={selectedExpense.status === 'Paid' ? 'default' : 'outline'}>
                      {selectedExpense.status || 'Paid'}
                    </Badge>
                  </div>
                </div>
              </div>

              {selectedExpense.payment_method === 'Cheque' && selectedExpense.paid_to && (
                <Card className="p-3 bg-muted/50">
                  <div className="text-sm font-medium mb-2">Payment Details</div>
                  <div className="text-sm space-y-1">
                    <div>Paid to: {selectedExpense.paid_to}</div>
                  </div>
                </Card>
              )}

              {selectedExpense.notes && (
                <div>
                  <Label>Notes</Label>
                  <div className="text-sm p-3 bg-muted rounded">
                    {selectedExpense.notes}
                  </div>
                </div>
              )}
            </div>
            )}

            <DialogFooter>
              <Button onClick={() => setShowViewDialog(false)}>Close</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      </div>
      <Footer />
    </div>
  );
}


