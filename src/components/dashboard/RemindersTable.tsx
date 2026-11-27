import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge, StatusType } from "./StatusBadge";
import { differenceInDays, parseISO } from "date-fns";

interface Cheque {
  cheque_no: string;
  bank: string;
  amount: number;
  due_date: string;
  status: string;
}

interface Credit {
  supplier?: string;        // For payables (supplier name)
  customer?: string;        // For receivables (customer name)
  invoice_no: string;
  amount: number;
  due_date: string;
  status: string;
  type?: string;           // 'Payable' or 'Receivable'
}

interface RemindersTableProps {
  cheques: Cheque[];
  payableCredits: Credit[];      // Credits to pay (suppliers)
  receivableCredits: Credit[];   // Credits to receive (customers)
}

export const RemindersTable = ({ cheques, payableCredits, receivableCredits }: RemindersTableProps) => {
  const formatCurrency = (amount: number) => {
    return `Rs. ${amount.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const getStatusBadge = (dueDate: string, status: string): { status: StatusType; label: string } => {
    if (status === "Cleared" || status === "Paid") {
      return { status: "success", label: status };
    }
    
    const daysUntilDue = differenceInDays(parseISO(dueDate), new Date());
    
    if (daysUntilDue < 0) {
      return { status: "error", label: `Overdue (${Math.abs(daysUntilDue)}d)` };
    } else if (daysUntilDue <= 3) {
      return { status: "warning", label: `Due in ${daysUntilDue}d` };
    }
    return { status: "info", label: "Pending" };
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Pending Cheques */}
      <Card className="shadow-soft">
        <CardHeader>
          <CardTitle className="text-lg font-semibold">Pending Cheques</CardTitle>
        </CardHeader>
        <CardContent>
          {cheques.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No pending cheques</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cheque No</TableHead>
                  <TableHead>Bank</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cheques.map((cheque, idx) => {
                  const { status, label } = getStatusBadge(cheque.due_date, cheque.status);
                  return (
                    <TableRow key={idx}>
                      <TableCell className="font-medium">{cheque.cheque_no}</TableCell>
                      <TableCell>{cheque.bank}</TableCell>
                      <TableCell className="text-right">{formatCurrency(cheque.amount)}</TableCell>
                      <TableCell className="text-sm">{cheque.due_date}</TableCell>
                      <TableCell>
                        <StatusBadge status={status} label={label} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Credits to Pay (Payables) */}
      <Card className="shadow-soft border-red-200">
        <CardHeader className="bg-red-50">
          <CardTitle className="text-lg font-semibold text-red-700">Credits to Pay (Suppliers)</CardTitle>
        </CardHeader>
        <CardContent className="pt-6">
          {payableCredits.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No payable credits</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Supplier</TableHead>
                  <TableHead>Invoice</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payableCredits.map((credit, idx) => {
                  const { status, label } = getStatusBadge(credit.due_date, credit.status);
                  return (
                    <TableRow key={idx}>
                      <TableCell className="font-medium">{credit.supplier || credit.customer || 'Unknown'}</TableCell>
                      <TableCell>{credit.invoice_no}</TableCell>
                      <TableCell className="text-right text-red-600">{formatCurrency(credit.amount)}</TableCell>
                      <TableCell className="text-sm">{credit.due_date}</TableCell>
                      <TableCell>
                        <StatusBadge status={status} label={label} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Credits to Receive (Receivables) */}
      <Card className="shadow-soft border-green-200 lg:col-span-2">
        <CardHeader className="bg-green-50">
          <CardTitle className="text-lg font-semibold text-green-700">Credits to Receive (Customers)</CardTitle>
        </CardHeader>
        <CardContent className="pt-6">
          {receivableCredits.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No receivable credits</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead>Invoice</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {receivableCredits.map((credit, idx) => {
                  const { status, label } = getStatusBadge(credit.due_date, credit.status);
                  return (
                    <TableRow key={idx}>
                      <TableCell className="font-medium">{credit.customer || credit.supplier || 'Unknown'}</TableCell>
                      <TableCell>{credit.invoice_no}</TableCell>
                      <TableCell className="text-right text-green-600">{formatCurrency(credit.amount)}</TableCell>
                      <TableCell className="text-sm">{credit.due_date}</TableCell>
                      <TableCell>
                        <StatusBadge status={status} label={label} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
