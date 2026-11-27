import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import Footer from "@/components/Footer";
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { User, DollarSign, Package, TrendingUp, Calendar, Plus, UserPlus, Banknote, Trash2, FileText } from 'lucide-react';
import { listStaff, addStaff, getStaffById, getLedgerEntries, getLedgerEntriesByDateRange, deleteStaff, addCapitalInjection, getCapitalInjections, addLedgerEntry, type CapitalInjection } from '@/lib/staffApi';
import { getCategories, type Category } from '@/lib/categoryApi';
import { searchItems } from '@/lib/inventoryApi';
import { checkItemAvailability, updateItem } from '@/lib/mockApi';
import type { Staff, StaffLedgerEntry, Item, StaffRole } from '@/types/pos';
import { toast } from '@/hooks/use-toast';
import { SearchItemInput } from '@/components/pos/SearchItemInput';
import { useTheme } from "@/contexts/ThemeContext";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";

export default function StaffProfiles() {
  const { theme } = useTheme();
  const [searchParams, setSearchParams] = useSearchParams();
  const [staff, setStaff] = useState<Staff[]>([]);
  const [selectedStaff, setSelectedStaff] = useState<Staff | null>(null);
  const [ledgerEntries, setLedgerEntries] = useState<StaffLedgerEntry[]>([]);
  const [capitalInjections, setCapitalInjections] = useState<CapitalInjection[]>([]);
  const [ledgerTypes, setLedgerTypes] = useState<Category[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState(format(new Date(), 'yyyy-MM'));
  const [startDate, setStartDate] = useState(format(new Date(new Date().getFullYear(), new Date().getMonth(), 1), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [useDateRange, setUseDateRange] = useState(false);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showAddMemberDialog, setShowAddMemberDialog] = useState(false);
  const [showCapitalDialog, setShowCapitalDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [staffToDelete, setStaffToDelete] = useState<Staff | null>(null);
  const [entryType, setEntryType] = useState<string>('Advance');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [showPayslip, setShowPayslip] = useState(false);
  
  // Goods taken specific
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [qty, setQty] = useState('1');
  const [priceBasis, setPriceBasis] = useState<'Cost' | 'Selling'>('Cost');

  // Add member form
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<StaffRole>('Member');
  const [newMemberPhone, setNewMemberPhone] = useState('');
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberSalary, setNewMemberSalary] = useState('');
  const [newMemberPaymentDay, setNewMemberPaymentDay] = useState('1');
  const [newMemberJoinDate, setNewMemberJoinDate] = useState(format(new Date(), 'yyyy-MM-dd'));

  // Capital injection form
  const [capitalAmount, setCapitalAmount] = useState('');
  const [capitalPaymentMethod, setCapitalPaymentMethod] = useState<'Cash' | 'Bank Transfer' | 'Cheque'>('Cash');
  const [capitalChequeNo, setCapitalChequeNo] = useState('');
  const [capitalBankDetails, setCapitalBankDetails] = useState('');
  const [capitalPurpose, setCapitalPurpose] = useState('');
  const [capitalNotes, setCapitalNotes] = useState('');

  useEffect(() => {
    loadStaff();
    loadLedgerTypes();
  }, []);

  useEffect(() => {
    const staffId = searchParams.get('staffId');
    if (staffId && staff.length > 0) {
      const found = staff.find(s => s.staffId === staffId);
      if (found) {
        setSelectedStaff(found);
        loadLedger(staffId, selectedPeriod);
        if (found.role === 'Director') {
          loadCapitalInjections(staffId);
        }
      }
    } else if (staff.length > 0 && !selectedStaff) {
      setSelectedStaff(staff[0]);
      loadLedger(staff[0].staffId, selectedPeriod);
      if (staff[0].role === 'Director') {
        loadCapitalInjections(staff[0].staffId);
      }
    }
  }, [searchParams, staff]);

  useEffect(() => {
    if (selectedStaff) {
      if (useDateRange) {
        loadLedgerByDateRange(selectedStaff.staffId, startDate, endDate);
      } else {
        loadLedger(selectedStaff.staffId, selectedPeriod);
      }
    }
  }, [selectedPeriod, startDate, endDate, useDateRange]);

  async function loadStaff() {
    try {
      const data = await listStaff();
      setStaff(data);
    } catch (error) {
      toast({ title: 'Error loading staff', variant: 'destructive' });
    }
  }

  async function loadLedgerTypes() {
    try {
      const types = await getCategories('ledger');
      setLedgerTypes(types);
      if (types.length > 0) {
        setEntryType(types[0].name);
      }
    } catch (error) {
      console.error('Error loading ledger types:', error);
      toast({ title: 'Error loading ledger entry types', variant: 'destructive' });
    }
  }

  async function loadLedger(staffId: string, period: string) {
    try {
      const entries = await getLedgerEntries(staffId, period);
      setLedgerEntries(entries);
    } catch (error) {
      toast({ title: 'Error loading ledger', variant: 'destructive' });
    }
  }

  async function loadLedgerByDateRange(staffId: string, start: string, end: string) {
    try {
      const entries = await getLedgerEntriesByDateRange(staffId, start, end);
      setLedgerEntries(entries);
    } catch (error) {
      toast({ title: 'Error loading ledger', variant: 'destructive' });
    }
  }

  async function loadCapitalInjections(staffId: string) {
    try {
      const injections = await getCapitalInjections(staffId);
      setCapitalInjections(injections);
    } catch (error) {
      toast({ title: 'Error loading capital injections', variant: 'destructive' });
    }
  }

  async function handleAddEntry() {
    if (!selectedStaff) return;
    
    if (entryType === 'Items' && !selectedItem) {
      toast({ title: 'Please select an item', variant: 'destructive' });
      return;
    }
    
    const qtyNum = parseFloat(qty);
    
    // Validate quantity for goods taken
    if (entryType === 'Items') {
      if (isNaN(qtyNum) || qtyNum <= 0) {
        toast({ title: 'Invalid quantity', variant: 'destructive' });
        return;
      }
      
      // Check availability
      if (selectedItem!.currentStock < qtyNum) {
        toast({ 
          title: 'Quantity exceeds available stock', 
          description: `Available: ${selectedItem!.currentStock} ${selectedItem!.unit}`,
          variant: 'destructive' 
        });
        return;
      }
    } else {
      const amountNum = parseFloat(amount);
      if (isNaN(amountNum) || amountNum <= 0) {
        toast({ title: 'Invalid amount', variant: 'destructive' });
        return;
      }
    }

    try {
      const entryData = {
        type: entryType,
        amount: entryType === 'Items' 
          ? qtyNum * (priceBasis === 'Cost' ? selectedItem!.buyingPrice : selectedItem!.sellingPrice)
          : parseFloat(amount),
        notes,
        ...(entryType === 'Items' && selectedItem ? {
          itemId: selectedItem.itemId,
          itemCode: selectedItem.itemCode,
          itemName: selectedItem.itemName,
          quantity: qtyNum,
          unit: selectedItem.unit,
          unitPrice: priceBasis === 'Cost' ? selectedItem.buyingPrice : selectedItem.sellingPrice,
          priceBasis
        } : {})
      };

      await addLedgerEntry(selectedStaff.staffId, entryData);
      
      toast({ title: 'Entry added successfully' });
      setShowAddDialog(false);
      resetForm();
      loadLedger(selectedStaff.staffId, selectedPeriod);
    } catch (error) {
      toast({ title: 'Error adding entry', variant: 'destructive' });
    }
  }

  function resetForm() {
    setAmount('');
    setNotes('');
    setSelectedItem(null);
    setQty('1');
    setPriceBasis('Cost');
  }

  function resetMemberForm() {
    setNewMemberName('');
    setNewMemberRole('Member');
    setNewMemberPhone('');
    setNewMemberEmail('');
    setNewMemberSalary('');
    setNewMemberPaymentDay('1');
    setNewMemberJoinDate(format(new Date(), 'yyyy-MM-dd'));
  }

  function resetCapitalForm() {
    setCapitalAmount('');
    setCapitalPaymentMethod('Cash');
    setCapitalChequeNo('');
    setCapitalBankDetails('');
    setCapitalPurpose('');
    setCapitalNotes('');
  }

  async function handleAddMember() {
    if (!newMemberName.trim()) {
      toast({ title: 'Name is required', variant: 'destructive' });
      return;
    }

    // Directors don't get salaries - they make capital contributions/withdrawals
    const isDirector = newMemberRole === 'Director' || newMemberRole.includes('Director');
    const salaryNum = isDirector ? 0 : parseFloat(newMemberSalary);
    
    if (!isDirector && (isNaN(salaryNum) || salaryNum < 0)) {
      toast({ title: 'Invalid salary amount', variant: 'destructive' });
      return;
    }

    const paymentDay = parseInt(newMemberPaymentDay);
    if (isNaN(paymentDay) || paymentDay < 1 || paymentDay > 31) {
      toast({ title: 'Payment day must be between 1 and 31', variant: 'destructive' });
      return;
    }

    try {
      const newStaff = await addStaff({
        name: newMemberName,
        role: newMemberRole,
        phone: newMemberPhone,
        email: newMemberEmail,
        baseSalary: salaryNum,
        salaryPaymentDay: paymentDay,
        joinDate: newMemberJoinDate
      });

      toast({ title: 'Staff member added successfully' });
      setShowAddMemberDialog(false);
      resetMemberForm();
      await loadStaff();
      
      // Auto-select the newly added staff member
      setSelectedStaff(newStaff);
      loadLedger(newStaff.staffId, selectedPeriod);
    } catch (error) {
      toast({ title: 'Error adding staff member', variant: 'destructive' });
    }
  }

  async function handleDeleteStaff() {
    if (!staffToDelete) return;

    try {
      await deleteStaff(staffToDelete.staffId);
      toast({ title: 'Staff member deleted successfully' });
      setShowDeleteDialog(false);
      setStaffToDelete(null);
      
      // If deleted staff was selected, clear selection
      if (selectedStaff?.staffId === staffToDelete.staffId) {
        setSelectedStaff(null);
      }
      
      await loadStaff();
    } catch (error) {
      toast({ title: 'Error deleting staff member', variant: 'destructive' });
    }
  }

  async function handleAddCapitalInjection() {
    if (!selectedStaff || selectedStaff.role !== 'Director') {
      toast({ title: 'Only directors can add capital', variant: 'destructive' });
      return;
    }

    const amountNum = parseFloat(capitalAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      toast({ title: 'Invalid amount', variant: 'destructive' });
      return;
    }

    if (capitalPaymentMethod === 'Cheque' && !capitalChequeNo.trim()) {
      toast({ title: 'Cheque number is required', variant: 'destructive' });
      return;
    }

    try {
      await addCapitalInjection(selectedStaff.staffId, {
        amount: amountNum,
        paymentMethod: capitalPaymentMethod,
        chequeNo: capitalChequeNo || undefined,
        bankDetails: capitalBankDetails || undefined,
        purpose: capitalPurpose || undefined,
        notes: capitalNotes || undefined
      });

      toast({ title: 'Capital injection recorded successfully' });
      setShowCapitalDialog(false);
      resetCapitalForm();
      
      // Reload capital injections
      loadCapitalInjections(selectedStaff.staffId);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Error recording capital injection';
      toast({ title: errorMessage, variant: 'destructive' });
    }
  }

  async function handleShowPayslip() {
    if (!selectedStaff) return;
    setShowPayslip(true);
  }

  // Dynamic type colors - will work with any ledger type from database
  const getTypeColor = (type: string): string => {
    // Earnings types
    if (['Allowance', 'Overtime'].includes(type)) {
      return 'bg-green-500/10 text-green-600';
    }
    // Deduction types
    if (['Advance', 'Items', 'Other Deduction'].includes(type)) {
      return 'bg-red-500/10 text-red-600';
    }
    // Payment type
    if (type === 'SalaryPayment') {
      return 'bg-blue-500/10 text-blue-600';
    }
    // Default
    return 'bg-gray-500/10 text-gray-600';
  };

  const earnings = ledgerEntries
    .filter(e => ['Allowance', 'Overtime'].includes(e.type))
    .reduce((sum, e) => sum + Number(e.amount), 0);
  
  const deductions = ledgerEntries
    .filter(e => ['Advance', 'Items', 'Other Deduction'].includes(e.type))
    .reduce((sum, e) => sum + Number(e.amount), 0);
  
  const payments = ledgerEntries
    .filter(e => e.type === 'SalaryPayment')
    .reduce((sum, e) => sum + Number(e.amount), 0);
  
  const balance = Number(selectedStaff?.baseSalary || 0) + earnings - deductions - payments;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <PageHeaderWithNotifications title="Staff Profiles" />
      
      <div className="p-6 space-y-6 flex-1">

      <div className="grid md:grid-cols-4 gap-6">
        {/* Staff List */}
        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold">Team Members</h2>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowAddMemberDialog(true)}
            >
              <UserPlus className="w-4 h-4" />
            </Button>
          </div>
          {staff.map(s => (
            <div key={s.staffId} className="relative group">
              <button
                onClick={() => {
                  setSelectedStaff(s);
                  setSearchParams({ staffId: s.staffId });
                }}
                className={`w-full p-3 rounded-lg text-left transition-colors ${
                  selectedStaff?.staffId === s.staffId
                    ? 'bg-primary text-primary-foreground'
                    : 'hover:bg-muted'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={s.photoUrl} />
                    <AvatarFallback>{s.name.split(' ').map(n => n[0]).join('')}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{s.name}</div>
                    <div className="text-xs opacity-70">{s.role || 'Member'}</div>
                  </div>
                </div>
              </button>
              <Button
                size="sm"
                variant="ghost"
                className="absolute right-1 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity h-8 w-8 p-0"
                onClick={(e) => {
                  e.stopPropagation();
                  setStaffToDelete(s);
                  setShowDeleteDialog(true);
                }}
              >
                <Trash2 className="w-4 h-4 text-destructive" />
              </Button>
            </div>
          ))}
        </Card>

        {/* Profile Details */}
        {selectedStaff && (
          <Card className="md:col-span-3 p-6">
            <Tabs defaultValue="ledger">
              <div className="flex items-start justify-between mb-6">
                <div className="flex items-center gap-4">
                  <Avatar className="h-16 w-16">
                    <AvatarImage src={selectedStaff.photoUrl} />
                    <AvatarFallback className="text-xl">
                      {selectedStaff.name.split(' ').map(n => n[0]).join('')}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <h2 className="text-2xl font-bold">{selectedStaff.name}</h2>
                    <p className="text-muted-foreground">{selectedStaff.role}</p>
                    <p className="text-sm text-muted-foreground">
                      Base Salary: Rs. {selectedStaff.baseSalary.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                </div>
                <TabsList>
                  <TabsTrigger value="ledger">Ledger</TabsTrigger>
                  <TabsTrigger value="info">Info</TabsTrigger>
                  {selectedStaff.role === 'Director' && (
                    <TabsTrigger value="capital">Capital</TabsTrigger>
                  )}
                </TabsList>
              </div>

              <TabsContent value="ledger" className="space-y-4">
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="useDateRange"
                      checked={useDateRange}
                      onChange={(e) => setUseDateRange(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300"
                    />
                    <Label htmlFor="useDateRange" className="text-sm font-medium cursor-pointer">
                      Use Date Range
                    </Label>
                  </div>
                  
                  {useDateRange ? (
                    <>
                      <div>
                        <Label className="text-xs">Start Date</Label>
                        <Input
                          type="date"
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                          max={endDate}
                          className="w-40"
                        />
                      </div>
                      <div>
                        <Label className="text-xs">End Date</Label>
                        <Input
                          type="date"
                          value={endDate}
                          onChange={(e) => setEndDate(e.target.value)}
                          min={startDate}
                          max={format(new Date(), 'yyyy-MM-dd')}
                          className="w-40"
                        />
                      </div>
                    </>
                  ) : (
                    <div>
                      <Label className="text-xs">Period (Month)</Label>
                      <Input
                        type="month"
                        value={selectedPeriod}
                        onChange={(e) => setSelectedPeriod(e.target.value)}
                        max={format(new Date(), 'yyyy-MM')}
                        className="w-40"
                      />
                    </div>
                  )}
                  
                  <div className="flex-1"></div>
                  
                  <Button onClick={handleShowPayslip} variant="outline">
                    <Calendar className="h-4 w-4 mr-2" />
                    View Payslip
                  </Button>
                  <Button onClick={() => setShowAddDialog(true)}>
                    <Plus className="h-4 w-4 mr-2" />
                    Add Entry
                  </Button>
                </div>

                {/* Summary Cards */}
                <div className="grid grid-cols-4 gap-4">
                  <Card className="p-4">
                    <div className="text-sm text-muted-foreground">Base</div>
                    <div className="text-2xl font-bold text-green-600">
                      Rs. {(selectedStaff.baseSalary).toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                    </div>
                  </Card>
                  <Card className="p-4">
                    <div className="text-sm text-muted-foreground">Earnings</div>
                    <div className="text-2xl font-bold text-green-600">
                      Rs. {earnings.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                    </div>
                  </Card>
                  <Card className="p-4">
                    <div className="text-sm text-muted-foreground">Deductions</div>
                    <div className="text-2xl font-bold text-red-600">
                      Rs. {deductions.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                    </div>
                  </Card>
                  <Card className="p-4">
                    <div className="text-sm text-muted-foreground">Balance</div>
                    <div className={`text-2xl font-bold ${balance >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      Rs. {balance.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                    </div>
                  </Card>
                </div>

                {/* Ledger Table */}
                <Card>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="border-b">
                        <tr className="text-left">
                          <th className="p-3">Date</th>
                          <th className="p-3">Type</th>
                          <th className="p-3">Amount (Rs.)</th>
                          <th className="p-3">Notes</th>
                          <th className="p-3">Ref</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ledgerEntries.map(entry => (
                          <tr key={entry.id} className="border-b hover:bg-muted/50">
                            <td className="p-3">
                              {format(new Date(entry.dateTimeISO), 'MMM dd, yyyy HH:mm')}
                            </td>
                            <td className="p-3">
                              <Badge className={getTypeColor(entry.type)}>
                                {entry.type}
                              </Badge>
                            </td>
                            <td className={`p-3 font-semibold ${
                              ['Allowance', 'Overtime'].includes(entry.type) ? 'text-green-600' : 
                              entry.type === 'SalaryPayment' ? 'text-blue-600' : 'text-red-600'
                            }`}>
                              {entry.amount.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="p-3">
                              {entry.goods ? (
                                <div className="text-sm">
                                  {entry.goods.itemName} × {entry.goods.qty} {entry.goods.unit} @ Rs. {entry.goods.unitPrice}
                                  <br />
                                  <span className="text-muted-foreground">({entry.goods.priceBasis} price)</span>
                                </div>
                              ) : entry.notes}
                            </td>
                            <td className="p-3 text-xs text-muted-foreground">
                              {entry.payrollRef || '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              </TabsContent>

              <TabsContent value="info">
                <Card className="p-6 space-y-4">
                  <div className="grid md:grid-cols-2 gap-4">
                    <div>
                      <Label>Phone</Label>
                      <div className="text-lg">{selectedStaff.phone || 'N/A'}</div>
                    </div>
                    <div>
                      <Label>Email</Label>
                      <div className="text-lg">{selectedStaff.email || 'N/A'}</div>
                    </div>
                    <div>
                      <Label>Join Date</Label>
                      <div className="text-lg">
                        {selectedStaff.joinDate ? format(new Date(selectedStaff.joinDate), 'MMM dd, yyyy') : 'N/A'}
                      </div>
                    </div>
                    <div>
                      <Label>Salary Payment Day</Label>
                      <div className="text-lg font-semibold text-primary">
                        {selectedStaff.salaryPaymentDay || 1}{selectedStaff.salaryPaymentDay === 1 || selectedStaff.salaryPaymentDay === 21 || selectedStaff.salaryPaymentDay === 31 ? 'st' : selectedStaff.salaryPaymentDay === 2 || selectedStaff.salaryPaymentDay === 22 ? 'nd' : selectedStaff.salaryPaymentDay === 3 || selectedStaff.salaryPaymentDay === 23 ? 'rd' : 'th'} of every month
                      </div>
                    </div>
                    <div>
                      <Label>Status</Label>
                      <div className="text-lg">
                        <Badge variant={selectedStaff.active ? 'default' : 'secondary'}>
                          {selectedStaff.active ? 'Active' : 'Inactive'}
                        </Badge>
                      </div>
                    </div>
                  </div>
                </Card>
              </TabsContent>

              {/* Capital Tab - Only for Directors */}
              {selectedStaff.role === 'Director' && (
                <TabsContent value="capital" className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-semibold">Capital Injections</h3>
                    <Button onClick={() => setShowCapitalDialog(true)}>
                      <Banknote className="w-4 h-4 mr-2" />
                      Add Capital
                    </Button>
                  </div>

                  {capitalInjections.length === 0 ? (
                    <Card className="p-6">
                      <p className="text-muted-foreground text-center py-8">
                        No capital injections recorded yet.
                        <br />
                        <span className="text-sm">Click "Add Capital" to record a new injection.</span>
                      </p>
                    </Card>
                  ) : (
                    <div className="space-y-4">
                      {capitalInjections.map((injection) => (
                        <Card key={injection.id} className="p-4">
                          <div className="flex items-start justify-between">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <Badge variant="outline">{injection.transactionCode}</Badge>
                                <Badge>{injection.paymentMethod}</Badge>
                              </div>
                              <div className="text-sm text-muted-foreground">
                                {format(new Date(injection.injectionDate), 'PPp')}
                              </div>
                              {injection.purpose && (
                                <div className="text-sm font-medium mt-2">
                                  Purpose: {injection.purpose}
                                </div>
                              )}
                              {injection.notes && (
                                <div className="text-sm text-muted-foreground">
                                  {injection.notes}
                                </div>
                              )}
                              {injection.chequeNo && (
                                <div className="text-xs text-muted-foreground">
                                  Cheque: {injection.chequeNo}
                                </div>
                              )}
                              {injection.bankDetails && (
                                <div className="text-xs text-muted-foreground">
                                  Bank: {injection.bankDetails}
                                </div>
                              )}
                            </div>
                            <div className="text-right">
                              <div className="text-2xl font-bold text-green-600">
                                Rs. {injection.amount.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </div>
                            </div>
                          </div>
                        </Card>
                      ))}
                      
                      <Card className="p-4 bg-primary/5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">Total Capital Injected</span>
                          <span className="text-2xl font-bold text-primary">
                            Rs. {capitalInjections.reduce((sum, inj) => sum + inj.amount, 0).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </div>
                      </Card>
                    </div>
                  )}
                </TabsContent>
              )}
            </Tabs>
          </Card>
        )}
      </div>

      {/* Add Entry Dialog */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Ledger Entry</DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <div>
              <Label>Type</Label>
              <Select value={entryType} onValueChange={(v) => setEntryType(v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ledgerTypes.map((type) => (
                    <SelectItem key={type.id} value={type.name}>
                      {type.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {entryType === 'Items' ? (
              <>
                <div>
                  <Label>Search Item *</Label>
                  <SearchItemInput
                    mode="selling"
                    onItemSelect={setSelectedItem}
                    placeholder="Search by name, code, or barcode..."
                  />
                  {selectedItem && (
                    <div className="mt-2 p-3 bg-muted rounded space-y-1 text-sm">
                      <div className="font-medium">{selectedItem.itemName} ({selectedItem.itemCode})</div>
                      <div className="text-muted-foreground">
                        Stock: {selectedItem.currentStock} {selectedItem.unit} • Cost: Rs. {selectedItem.buyingPrice} • Selling: Rs. {selectedItem.sellingPrice}
                      </div>
                    </div>
                  )}
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Quantity</Label>
                    <Input
                      type="number"
                      value={qty}
                      onChange={(e) => setQty(e.target.value)}
                      min="0.01"
                      step="0.01"
                    />
                  </div>
                  <div>
                    <Label>Price Basis</Label>
                    <Select value={priceBasis} onValueChange={(v) => setPriceBasis(v as 'Cost' | 'Selling')}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Cost">Cost</SelectItem>
                        <SelectItem value="Selling">Selling</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                
                {selectedItem && (
                  <div className="p-3 bg-muted rounded">
                    <div className="text-sm font-medium">Total Amount</div>
                    <div className="text-xl font-bold">
                      Rs. {(parseFloat(qty) * (priceBasis === 'Cost' ? selectedItem.buyingPrice : selectedItem.sellingPrice)).toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div>
                <Label>Amount (Rs.)</Label>
                <Input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                />
              </div>
            )}

            <div>
              <Label>Notes (optional)</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add notes..."
                rows={2}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddDialog(false)}>Cancel</Button>
            <Button onClick={handleAddEntry}>Add Entry</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detailed Payslip Dialog */}
      {selectedStaff && (
        <Dialog open={showPayslip} onOpenChange={setShowPayslip}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-2xl">
                Payslip - {selectedStaff.name}
                <span className="text-sm font-normal text-muted-foreground ml-2">
                  ({useDateRange 
                    ? `${format(new Date(startDate), 'MMM dd, yyyy')} - ${format(new Date(endDate), 'MMM dd, yyyy')}`
                    : format(new Date(selectedPeriod + '-01'), 'MMMM yyyy')
                  })
                </span>
              </DialogTitle>
            </DialogHeader>
            
            <div className="space-y-6">
              {/* Summary Cards */}
              <div className="grid grid-cols-4 gap-4">
                <Card className="p-4 bg-blue-50">
                  <div className="text-sm text-muted-foreground">Base Salary</div>
                  <div className="text-2xl font-bold text-blue-600">
                    Rs. {Number(selectedStaff.baseSalary || 0).toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                  </div>
                </Card>

                <Card className="p-4 bg-green-50">
                  <div className="text-sm text-muted-foreground">Earnings</div>
                  <div className="text-2xl font-bold text-green-600">
                    Rs. {earnings.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                  </div>
                </Card>

                <Card className="p-4 bg-red-50">
                  <div className="text-sm text-muted-foreground">Deductions</div>
                  <div className="text-2xl font-bold text-red-600">
                    Rs. {deductions.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                  </div>
                </Card>

                <Card className="p-4 bg-purple-50">
                  <div className="text-sm text-muted-foreground">Net Balance</div>
                  <div className="text-2xl font-bold text-purple-600">
                    Rs. {balance.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                  </div>
                </Card>
              </div>

              {/* Detailed Entries */}
              <Card className="p-4">
                <h3 className="text-lg font-semibold mb-4">Detailed Transaction History</h3>
                
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date & Time</TableHead>
                      <TableHead>Entry Type</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead className="text-right">Amount (Rs.)</TableHead>
                      <TableHead>Notes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ledgerEntries.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                          No transactions for this period
                        </TableCell>
                      </TableRow>
                    ) : (
                      ledgerEntries.map((entry) => {
                        const isEarning = ['Allowance', 'Overtime'].includes(entry.type);
                        const isDeduction = ['Advance', 'Items', 'Other Deduction'].includes(entry.type);
                        
                        return (
                          <TableRow key={entry.id}>
                            <TableCell className="font-medium">
                              {format(new Date(entry.dateTimeISO), 'MMM dd, yyyy HH:mm')}
                            </TableCell>
                            <TableCell>
                              <Badge className={cn(
                                isEarning && 'bg-green-500/10 text-green-700',
                                isDeduction && 'bg-red-500/10 text-red-700',
                                !isEarning && !isDeduction && 'bg-blue-500/10 text-blue-700'
                              )}>
                                {entry.type}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              {entry.type === 'Items' && entry.itemName ? (
                                <div>
                                  <div className="font-medium">{entry.itemName}</div>
                                  <div className="text-xs text-muted-foreground">
                                    Qty: {entry.quantity} {entry.unit} @ Rs. {entry.unitPrice?.toFixed(2)} 
                                    {entry.priceBasis && ` (${entry.priceBasis})`}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-muted-foreground">
                                  {entry.type} transaction
                                </span>
                              )}
                            </TableCell>
                            <TableCell className={cn(
                              "text-right font-semibold",
                              isEarning && "text-green-600",
                              isDeduction && "text-red-600"
                            )}>
                              {isEarning && '+'}{isDeduction && '-'}
                              Rs. {Number(entry.amount).toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                            </TableCell>
                            <TableCell className="text-sm text-muted-foreground max-w-xs truncate">
                              {entry.notes || '-'}
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </Card>

              {/* Summary Breakdown */}
              <div className="grid grid-cols-2 gap-4">
                <Card className="p-4 bg-green-50/50">
                  <h4 className="font-semibold text-green-700 mb-3">Earnings Breakdown</h4>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-sm">Base Salary</span>
                      <span className="font-medium">
                        Rs. {selectedStaff.baseSalary?.toLocaleString('en-LK', { minimumFractionDigits: 2 }) || '0.00'}
                      </span>
                    </div>
                    {ledgerTypes.filter(t => ['Allowance', 'Overtime'].includes(t.name)).map(type => {
                      const total = ledgerEntries
                        .filter(e => e.type === type.name)
                        .reduce((sum, e) => sum + Number(e.amount), 0);
                      if (total === 0) return null;
                      return (
                        <div key={type.id} className="flex justify-between text-sm">
                          <span>{type.name}</span>
                          <span className="font-medium">
                            Rs. {total.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      );
                    })}
                    <div className="flex justify-between font-bold pt-2 border-t border-green-200">
                      <span>Total Earnings</span>
                      <span className="text-green-600">
                        Rs. {(Number(selectedStaff.baseSalary || 0) + earnings).toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </Card>

                <Card className="p-4 bg-red-50/50">
                  <h4 className="font-semibold text-red-700 mb-3">Deductions Breakdown</h4>
                  <div className="space-y-2">
                    {ledgerTypes.filter(t => ['Advance', 'Items', 'Other Deduction'].includes(t.name)).map(type => {
                      const total = ledgerEntries
                        .filter(e => e.type === type.name)
                        .reduce((sum, e) => sum + Number(e.amount), 0);
                      if (total === 0) return null;
                      return (
                        <div key={type.id} className="flex justify-between text-sm">
                          <span>{type.name}</span>
                          <span className="font-medium">
                            Rs. {total.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      );
                    })}
                    <div className="flex justify-between font-bold pt-2 border-t border-red-200">
                      <span>Total Deductions</span>
                      <span className="text-red-600">
                        Rs. {deductions.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </Card>
              </div>

              {/* Final Net Pay */}
              <Card className="p-6 bg-gradient-to-r from-blue-50 to-purple-50 border-2 border-blue-200">
                <div className="flex justify-between items-center">
                  <div>
                    <div className="text-sm text-muted-foreground mb-1">Net Salary Payable</div>
                    <div className="text-xs text-muted-foreground">
                      For {format(new Date(selectedPeriod + '-01'), 'MMMM yyyy')}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-4xl font-bold text-blue-600">
                      Rs. {balance.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                </div>
              </Card>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setShowPayslip(false)}>Close</Button>
              <Button onClick={() => window.print()}>
                <FileText className="w-4 h-4 mr-2" />
                Print Payslip
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Add Member Dialog */}
      <Dialog open={showAddMemberDialog} onOpenChange={setShowAddMemberDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add New Staff Member</DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <div>
              <Label htmlFor="memberName">Full Name *</Label>
              <Input
                id="memberName"
                value={newMemberName}
                onChange={(e) => setNewMemberName(e.target.value)}
                placeholder="Enter full name"
              />
            </div>

            <div>
              <Label htmlFor="memberRole">Role *</Label>
              <Select value={newMemberRole} onValueChange={(v: StaffRole) => setNewMemberRole(v)}>
                <SelectTrigger id="memberRole">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Director">Director (Can add capital)</SelectItem>
                  <SelectItem value="Manager">Manager</SelectItem>
                  <SelectItem value="Cashier">Cashier</SelectItem>
                  <SelectItem value="Member">Member</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="memberPhone">Phone</Label>
              <Input
                id="memberPhone"
                value={newMemberPhone}
                onChange={(e) => setNewMemberPhone(e.target.value)}
                placeholder="0771234567"
              />
            </div>

            <div>
              <Label htmlFor="memberEmail">Email</Label>
              <Input
                id="memberEmail"
                type="email"
                value={newMemberEmail}
                onChange={(e) => setNewMemberEmail(e.target.value)}
                placeholder="email@example.com"
              />
            </div>

            {/* Only show salary field for non-directors */}
            {newMemberRole !== 'Director' && !newMemberRole.includes('Director') && (
              <>
                <div>
                  <Label htmlFor="memberSalary">Base Salary (Rs.) *</Label>
                  <Input
                    id="memberSalary"
                    type="number"
                    step="0.01"
                    value={newMemberSalary}
                    onChange={(e) => setNewMemberSalary(e.target.value)}
                    placeholder="0.00"
                  />
                </div>

                <div>
                  <Label htmlFor="memberPaymentDay">Salary Payment Day *</Label>
                  <Select value={newMemberPaymentDay} onValueChange={setNewMemberPaymentDay}>
                    <SelectTrigger id="memberPaymentDay">
                      <SelectValue placeholder="Select day of month" />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                        <SelectItem key={day} value={day.toString()}>
                          {day}{day === 1 || day === 21 || day === 31 ? 'st' : day === 2 || day === 22 ? 'nd' : day === 3 || day === 23 ? 'rd' : 'th'} of the month
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground mt-1">
                    Day of the month when salary is paid (e.g., 1st, 15th, 25th)
                  </p>
                </div>
              </>
            )}

            {/* Show note for directors */}
            {(newMemberRole === 'Director' || newMemberRole.includes('Director')) && (
              <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-lg p-4">
                <div className="flex gap-2">
                  <Banknote className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <p className="font-medium text-amber-900 dark:text-amber-100">Directors don't receive salaries</p>
                    <p className="text-amber-700 dark:text-amber-300 mt-1">
                      Directors can make <strong>capital injections</strong> (money into the business - liability) 
                      and <strong>capital withdrawals</strong> (money out - expense) instead of receiving a salary.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div>
              <Label htmlFor="memberJoinDate">Join Date *</Label>
              <Input
                id="memberJoinDate"
                type="date"
                value={newMemberJoinDate}
                onChange={(e) => setNewMemberJoinDate(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => { setShowAddMemberDialog(false); resetMemberForm(); }}>
              Cancel
            </Button>
            <Button onClick={handleAddMember}>
              Add Member
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Capital Injection Dialog */}
      <Dialog open={showCapitalDialog} onOpenChange={setShowCapitalDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Capital Injection</DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="bg-blue-50 dark:bg-blue-950 p-3 rounded-lg">
              <p className="text-sm text-blue-700 dark:text-blue-300">
                <strong>Director:</strong> {selectedStaff?.name}
              </p>
            </div>

            <div>
              <Label htmlFor="capitalAmount">Amount (Rs.) *</Label>
              <Input
                id="capitalAmount"
                type="number"
                step="0.01"
                value={capitalAmount}
                onChange={(e) => setCapitalAmount(e.target.value)}
                placeholder="0.00"
              />
            </div>

            <div>
              <Label htmlFor="capitalPaymentMethod">Payment Method *</Label>
              <Select value={capitalPaymentMethod} onValueChange={(v: 'Cash' | 'Bank Transfer' | 'Cheque') => setCapitalPaymentMethod(v)}>
                <SelectTrigger id="capitalPaymentMethod">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Cash">Cash</SelectItem>
                  <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                  <SelectItem value="Cheque">Cheque</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {capitalPaymentMethod === 'Cheque' && (
              <div>
                <Label htmlFor="capitalChequeNo">Cheque Number *</Label>
                <Input
                  id="capitalChequeNo"
                  value={capitalChequeNo}
                  onChange={(e) => setCapitalChequeNo(e.target.value)}
                  placeholder="Enter cheque number"
                />
              </div>
            )}

            {capitalPaymentMethod === 'Bank Transfer' && (
              <div>
                <Label htmlFor="capitalBankDetails">Bank Details</Label>
                <Textarea
                  id="capitalBankDetails"
                  value={capitalBankDetails}
                  onChange={(e) => setCapitalBankDetails(e.target.value)}
                  placeholder="Bank name, account number, reference, etc."
                  rows={2}
                />
              </div>
            )}

            <div>
              <Label htmlFor="capitalPurpose">Purpose</Label>
              <Input
                id="capitalPurpose"
                value={capitalPurpose}
                onChange={(e) => setCapitalPurpose(e.target.value)}
                placeholder="e.g., Business expansion, equipment purchase"
              />
            </div>

            <div>
              <Label htmlFor="capitalNotes">Notes</Label>
              <Textarea
                id="capitalNotes"
                value={capitalNotes}
                onChange={(e) => setCapitalNotes(e.target.value)}
                placeholder="Additional notes..."
                rows={2}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => { setShowCapitalDialog(false); resetCapitalForm(); }}>
              Cancel
            </Button>
            <Button onClick={handleAddCapitalInjection}>
              Record Capital
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Staff Member</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{staffToDelete?.name}</strong>? This action cannot be undone.
              All associated payroll records will remain in the database for historical purposes.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setStaffToDelete(null)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleDeleteStaff}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      </div>
      <Footer />
    </div>
  );
}


