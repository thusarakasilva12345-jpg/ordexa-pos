import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import Footer from "@/components/Footer";
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { DollarSign, Calendar, AlertCircle } from 'lucide-react';
import { listStaff } from '@/lib/staffApi';
import { previewPayslip, paySalary, getPayrollForPeriod, type PayslipPreview, type PayrollRecord } from '@/lib/staffApi';
import type { Staff, PaymentMethod } from '@/types/pos';
import { toast } from '@/hooks/use-toast';
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";

export default function StaffPayroll() {
  const { theme } = useTheme();
  const [searchParams] = useSearchParams();
  const [staff, setStaff] = useState<Staff[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState(format(new Date(), 'yyyy-MM'));
  const [payslips, setPayslips] = useState<Map<string, PayslipPreview>>(new Map());
  const [loading, setLoading] = useState(false);
  
  // Payment dialog state
  const [showPayDialog, setShowPayDialog] = useState(false);
  const [currentPayslip, setCurrentPayslip] = useState<PayslipPreview | null>(null);
  const [currentStaff, setCurrentStaff] = useState<Staff | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [notes, setNotes] = useState('');
  const [chequeBank, setChequeBank] = useState('');
  const [chequeNo, setChequeNo] = useState('');
  const [chequeDate, setChequeDate] = useState('');

  useEffect(() => {
    loadStaff();
  }, []);

  useEffect(() => {
    if (staff.length > 0) {
      loadPayslips();
    }
  }, [selectedPeriod, staff]);

  useEffect(() => {
    const staffId = searchParams.get('staffId');
    const period = searchParams.get('period');
    
    if (staffId && period && staff.length > 0) {
      const foundStaff = staff.find(s => s.staffId === staffId);
      const slip = payslips.get(staffId);
      
      if (foundStaff && slip) {
        setSelectedPeriod(period);
        handleOpenPayDialog(foundStaff, slip);
      }
    }
  }, [searchParams, staff, payslips]);

  async function loadStaff() {
    try {
      const data = await listStaff();
      setStaff(data);
    } catch (error) {
      toast({ title: 'Error loading staff', variant: 'destructive' });
    }
  }

  async function loadPayslips() {
    setLoading(true);
    try {
      const slips = new Map<string, PayslipPreview>();
      
      for (const s of staff) {
        const slip = await previewPayslip(s.staffId, selectedPeriod);
        slips.set(s.staffId, slip);
      }
      
      setPayslips(slips);
    } catch (error) {
      toast({ title: 'Error loading payslips', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }

  async function handleOpenPayDialog(staff: Staff, payslip: PayslipPreview) {
    setCurrentStaff(staff);
    setCurrentPayslip(payslip);
    setPaymentAmount(payslip.netPay.toString());
    setNotes('');
    setPaymentMethod('Cash');
    setChequeBank('');
    setChequeNo('');
    setChequeDate('');
    
    setShowPayDialog(true);
  }

  async function handlePaySalary() {
    if (!currentStaff || !currentPayslip) return;
    
    const amount = parseFloat(paymentAmount);
    if (isNaN(amount) || amount <= 0) {
      toast({ title: 'Invalid payment amount', variant: 'destructive' });
      return;
    }

    if (paymentMethod === 'Cheque' && (!chequeBank || !chequeNo || !chequeDate)) {
      toast({ title: 'Please fill in all cheque details', variant: 'destructive' });
      return;
    }

    try {
      await paySalary({
        staffId: currentStaff.staffId,
        period: selectedPeriod,
        amount,
        paymentMethod,
        notes,
        chequeBank: paymentMethod === 'Cheque' ? chequeBank : undefined,
        chequeNo: paymentMethod === 'Cheque' ? chequeNo : undefined,
        chequeDate: paymentMethod === 'Cheque' ? chequeDate : undefined
      });

      const isPartial = amount < currentPayslip.netPay;
      
      toast({
        title: isPartial ? 'Partial payment recorded' : 'Salary paid successfully',
        description: isPartial 
          ? `Rs. ${amount.toLocaleString('en-LK', { minimumFractionDigits: 2 })} paid. Rs. ${(currentPayslip.netPay - amount).toLocaleString('en-LK', { minimumFractionDigits: 2 })} remains.`
          : `Salary paid & expense posted for ${currentStaff.name}`
      });

      setShowPayDialog(false);
      loadPayslips();
    } catch (error) {
      toast({ title: 'Error processing payment', variant: 'destructive' });
    }
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="shadow-lg bg-gradient-to-r from-primary to-primary/80 py-4 px-6 rounded-t-lg relative text-white">
        <PageHeaderWithNotifications title="Run Payroll" />
        <div className="absolute right-20 top-1/2 -translate-y-1/2">
          <div className="flex flex-col items-end">
            <Label className="text-white text-xs">Period</Label>
            <Input
              type="month"
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              max={format(new Date(), 'yyyy-MM')}
              className="w-48"
            />
          </div>
        </div>
      </header>
      
      <div className="p-6 space-y-6 flex-1">

      {loading ? (
        <div className="text-center py-12 text-muted-foreground">Loading payslips...</div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {staff.map(s => {
            const payslip = payslips.get(s.staffId);
            if (!payslip) return null;

            return (
              <Card key={s.staffId} className="p-6">
                <div className="space-y-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-semibold text-lg">{s.name}</h3>
                      <p className="text-sm text-muted-foreground">{s.role}</p>
                    </div>
                    <Badge variant={
                      payslip.status === 'Paid' ? 'default' : 
                      payslip.status === 'Partially Paid' ? 'secondary' : 
                      'outline'
                    }>
                      {payslip.status}
                    </Badge>
                  </div>

                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Base Salary</span>
                      <span className="font-medium">Rs. {payslip.base.toLocaleString('en-LK', { minimumFractionDigits: 2 })}</span>
                    </div>
                    
                    {payslip.allowances > 0 && (
                      <div className="flex justify-between text-green-600">
                        <span>+ Allowances</span>
                        <span className="font-medium">Rs. {payslip.allowances.toLocaleString('en-LK', { minimumFractionDigits: 2 })}</span>
                      </div>
                    )}
                    
                    {payslip.overtime > 0 && (
                      <div className="flex justify-between text-green-600">
                        <span>+ Overtime</span>
                        <span className="font-medium">Rs. {payslip.overtime.toLocaleString('en-LK', { minimumFractionDigits: 2 })}</span>
                      </div>
                    )}
                    
                    {payslip.advances > 0 && (
                      <div className="flex justify-between text-red-600">
                        <span>- Advances</span>
                        <span className="font-medium">Rs. {payslip.advances.toLocaleString('en-LK', { minimumFractionDigits: 2 })}</span>
                      </div>
                    )}
                    
                    {payslip.goodsTaken > 0 && (
                      <div className="flex justify-between text-red-600">
                        <span>- Goods Taken</span>
                        <span className="font-medium">Rs. {payslip.goodsTaken.toLocaleString('en-LK', { minimumFractionDigits: 2 })}</span>
                      </div>
                    )}
                    
                    {payslip.otherDeductions > 0 && (
                      <div className="flex justify-between text-red-600">
                        <span>- Other Deductions</span>
                        <span className="font-medium">Rs. {payslip.otherDeductions.toLocaleString('en-LK', { minimumFractionDigits: 2 })}</span>
                      </div>
                    )}

                    <div className="border-t pt-2 flex justify-between font-bold text-lg">
                      <span>Net Pay</span>
                      <span className={payslip.netPay >= 0 ? 'text-green-600' : 'text-red-600'}>
                        Rs. {payslip.netPay.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>

                  <Button 
                    className="w-full" 
                    onClick={() => handleOpenPayDialog(s, payslip)}
                    disabled={payslip.status === 'Paid'}
                  >
                    <DollarSign className="h-4 w-4 mr-2" />
                    {payslip.status === 'Paid' ? 'Fully Paid' : 
                     payslip.status === 'Partially Paid' ? 'Pay Remaining' : 
                     'Pay Salary'}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Payment Dialog */}
      <AlertDialog open={showPayDialog} onOpenChange={setShowPayDialog}>
        <AlertDialogContent className="max-w-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Pay Salary - {currentStaff?.name}</AlertDialogTitle>
            <AlertDialogDescription>
              Period: {selectedPeriod} • Net Pay: Rs. {currentPayslip?.netPay.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {currentPayslip && (
            <div className="space-y-4">
              {/* Payslip Summary */}
              <Card className="p-4 bg-muted/50">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <div className="font-medium text-green-600 mb-2">Earnings</div>
                    <div className="space-y-1">
                      <div className="flex justify-between">
                        <span>Base</span>
                        <span>Rs. {currentPayslip.base.toLocaleString('en-LK', { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Allowances</span>
                        <span>Rs. {currentPayslip.allowances.toLocaleString('en-LK', { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Overtime</span>
                        <span>Rs. {currentPayslip.overtime.toLocaleString('en-LK', { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex justify-between font-medium pt-1 border-t">
                        <span>Total</span>
                        <span>Rs. {(currentPayslip.base + currentPayslip.allowances + currentPayslip.overtime).toLocaleString('en-LK', { minimumFractionDigits: 2 })}</span>
                      </div>
                    </div>
                  </div>
                  
                  <div>
                    <div className="font-medium text-red-600 mb-2">Deductions</div>
                    <div className="space-y-1">
                      <div className="flex justify-between">
                        <span>Advances</span>
                        <span>Rs. {currentPayslip.advances.toLocaleString('en-LK', { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Goods Taken</span>
                        <span>Rs. {currentPayslip.goodsTaken.toLocaleString('en-LK', { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Other</span>
                        <span>Rs. {currentPayslip.otherDeductions.toLocaleString('en-LK', { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex justify-between font-medium pt-1 border-t">
                        <span>Total</span>
                        <span>Rs. {(currentPayslip.advances + currentPayslip.goodsTaken + currentPayslip.otherDeductions).toLocaleString('en-LK', { minimumFractionDigits: 2 })}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </Card>

              {/* Goods Taken Details - Will be enhanced with ledger integration */}
              {currentPayslip.goodsTaken > 0 && (
                <Card className="p-4">
                  <div className="text-sm font-medium mb-2">Goods Taken</div>
                  <div className="text-xs text-muted-foreground">
                    Total deduction: Rs. {currentPayslip.goodsTaken.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                  </div>
                </Card>
              )}

              {/* Payment Form */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Payment Amount (Rs.)*</Label>
                  <Input
                    type="number"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    min="0"
                    step="0.01"
                    max={currentPayslip.netPay}
                  />
                  {parseFloat(paymentAmount) < currentPayslip.netPay && parseFloat(paymentAmount) > 0 && (
                    <p className="text-xs text-amber-600 mt-1">
                      Partial payment. Remaining: Rs. {(currentPayslip.netPay - parseFloat(paymentAmount)).toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                    </p>
                  )}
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
              </div>

              {paymentMethod === 'Cheque' && (
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <Label>Bank*</Label>
                    <Input
                      value={chequeBank}
                      onChange={(e) => setChequeBank(e.target.value)}
                      placeholder="Bank name"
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
                    <Label>Cheque Date*</Label>
                    <Input
                      type="date"
                      value={chequeDate}
                      onChange={(e) => setChequeDate(e.target.value)}
                    />
                  </div>
                </div>
              )}

              <div>
                <Label>Notes (optional)</Label>
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Add payment notes..."
                  rows={2}
                />
              </div>

              {currentPayslip.netPay <= 0 && (
                <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded">
                  <AlertCircle className="h-4 w-4 text-amber-600" />
                  <p className="text-sm text-amber-800">
                    Net pay is zero or negative. Confirm if you want to proceed.
                  </p>
                </div>
              )}
            </div>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handlePaySalary}>
              Pay Rs. {parseFloat(paymentAmount || '0').toLocaleString('en-LK', { minimumFractionDigits: 2 })}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      </div>
      <Footer />
    </div>
  );
}


