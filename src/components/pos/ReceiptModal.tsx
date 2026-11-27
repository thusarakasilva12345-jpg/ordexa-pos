import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Printer, Download, Zap, X } from "lucide-react";
import { format } from "date-fns";
import { TxnDetail } from "@/types/pos";
import { useRef, useState, useEffect } from "react";
import { toast } from "@/hooks/use-toast";
import qz from "qz-tray";
import { useTheme } from "@/contexts/ThemeContext";
import { useCompanyName } from "@/hooks/useCompanyName";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";

interface ReceiptModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction: TxnDetail;
  givenAmount?: number;
}

export function ReceiptModal({ open, onOpenChange, transaction, givenAmount: propGivenAmount }: ReceiptModalProps) {
  const printRef = useRef<HTMLDivElement>(null);
  const [qzConnected, setQzConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const qzConnectionRef = useRef<boolean>(false);
  const { theme } = useTheme();

  const { companyName } = useCompanyName();
  const { profile } = useCompanyProfile();

  const slogan = profile?.slogan || 'Your favorite café';

  // Format phones: join non-empty phones with " / "
  const phones = [profile?.phone, profile?.phone_2, profile?.phone_3, profile?.phone_4]
    .filter(p => p && p.trim().length > 0)
    .join(' / ');

  const displayPhone = phones ? `Tel: ${phones}` : 'Tel: 0767733601 / 0773053601';

  // Cleanup: Disconnect from QZ Tray when modal closes
  useEffect(() => {
    return () => {
      // Only disconnect if we were the ones who connected
      if (qzConnectionRef.current && qz.websocket.isActive()) {
        console.log('🔌 Disconnecting from QZ Tray (modal closed)');
        qz.websocket.disconnect().catch(err => {
          console.warn('Error disconnecting from QZ Tray:', err);
        });
        qzConnectionRef.current = false;
        setQzConnected(false);
      }
    };
  }, []);

  // Only connect to QZ Tray when actually needed (lazy connection)
  // Prevents multiple connection attempts
  const connectToQZ = async () => {
    // Prevent concurrent connection attempts
    if (isConnecting) {
      console.log('🔄 Connection already in progress, waiting...');
      return qzConnectionRef.current;
    }

    // Already connected
    if (qz.websocket.isActive()) {
      console.log('✅ QZ Tray already connected');
      qzConnectionRef.current = true;
      setQzConnected(true);
      return true;
    }

    setIsConnecting(true);
    try {
      console.log('🔌 Connecting to QZ Tray on localhost:8182...');

      // Simple certificate setup - no fetching to avoid delays
      qz.security.setCertificatePromise(function (resolve) {
        resolve();
      });

      qz.security.setSignatureAlgorithm("SHA512");
      qz.security.setSignaturePromise(function (toSign) {
        return function (resolve) {
          resolve(toSign);
        };
      });

      // Connect with timeout
      const connectionPromise = qz.websocket.connect();
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Connection timeout')), 5000)
      );

      await Promise.race([connectionPromise, timeoutPromise]);

      qzConnectionRef.current = true;
      setQzConnected(true);
      console.log('✅ Connected to QZ Tray successfully');
      return true;
    } catch (err: any) {
      console.warn('⚠️ QZ Tray connection failed:', err.message);
      qzConnectionRef.current = false;
      setQzConnected(false);
      return false;
    } finally {
      setIsConnecting(false);
    }
  };

  const formatCurrency = (amount: number | undefined | null) => {
    const value = amount || 0;
    return `Rs. ${value.toLocaleString("en-LK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  // Instant thermal print via QZ Tray (no dialog)
  const handleInstantPrint = async () => {
    try {
      console.log('⚡ Instant print clicked');

      // Connect to QZ Tray if not already connected
      const connected = await connectToQZ();
      if (!connected) {
        toast({
          title: "QZ Tray Not Available",
          description: "Please install and run QZ Tray for instant printing. Using browser dialog instead.",
          variant: "destructive",
        });
        handleThermalPrint();
        return;
      }

      // Calculate amounts
      const actualGivenAmount = propGivenAmount || transaction.amount;
      const actualChange = transaction.paymentMethod === 'Cash' ? actualGivenAmount - transaction.amount : 0;
      const subtotal = transaction.items.reduce((sum, item) => sum + Number(item.lineTotal), 0);

      // Generate plain text receipt
      let receipt = '';

      // Helper functions
      const centerText = (text: string, width = 48) => {
        const padding = Math.max(0, Math.floor((width - text.length) / 2));
        return ' '.repeat(padding) + text;
      };

      const spaceBetween = (left: string, right: string) => {
        const spacesNeeded = 48 - left.length - right.length;
        return left + ' '.repeat(Math.max(1, spacesNeeded)) + right;
      };

      // Header
      receipt += '\n';
      receipt += centerText(companyName) + '\n';
      receipt += centerText(slogan) + '\n';
      receipt += centerText(displayPhone) + '\n';
      receipt += '\n';
      receipt += '------------------------------------------------\n';

      // Bill details
      receipt += '\n';
      receipt += spaceBetween('Bill No:', transaction.code) + '\n';
      receipt += spaceBetween('Date:', format(new Date(transaction.dateTimeISO), "dd/MM/yyyy hh:mm a")) + '\n';
      receipt += '\n';
      receipt += '------------------------------------------------\n';

      // Items header
      receipt += '\n';
      const itemHeader = 'Item';
      const qtyHeader = 'Qty';
      const priceHeader = 'Price';
      const totalHeader = 'Total';
      receipt += itemHeader.padEnd(22) + qtyHeader.padStart(4) + priceHeader.padStart(11) + totalHeader.padStart(11) + '\n';
      receipt += '------------------------------------------------\n';

      // Items
      transaction.items.forEach(item => {
        const name = item.itemName.length > 22 ? item.itemName.substring(0, 22) : item.itemName.padEnd(22);
        const qty = item.qty.toString().padStart(4);
        const price = formatCurrency(item.unitPriceOrCost).padStart(11);
        const total = formatCurrency(item.lineTotal).padStart(11);
        receipt += name + qty + price + total + '\n';
      });

      receipt += '------------------------------------------------\n';
      receipt += '\n';

      // Totals
      receipt += spaceBetween('Subtotal:', formatCurrency(subtotal)) + '\n';

      if (transaction.invoiceDiscount && Number(transaction.invoiceDiscount.value) > 0) {
        const discount = transaction.invoiceDiscount.type === '%'
          ? (subtotal * Number(transaction.invoiceDiscount.value)) / 100
          : Number(transaction.invoiceDiscount.value);
        receipt += spaceBetween('Discount:', '-' + formatCurrency(discount)) + '\n';
      }

      receipt += '\n';
      receipt += spaceBetween('TOTAL:', formatCurrency(transaction.amount)) + '\n';
      receipt += '\n';
      receipt += '------------------------------------------------\n';

      // Payment details
      receipt += '\n';
      receipt += spaceBetween('Payment:', transaction.paymentMethod) + '\n';

      if (transaction.paymentMethod === 'Cash') {
        receipt += spaceBetween('Given:', formatCurrency(actualGivenAmount)) + '\n';
        receipt += spaceBetween('Change:', formatCurrency(actualChange)) + '\n';
      }

      if (transaction.paymentMethod === 'Card' && transaction.cardTxnNo) {
        receipt += spaceBetween('Txn No:', transaction.cardTxnNo) + '\n';
      }

      if (transaction.paymentMethod === 'QR' && transaction.qrRef) {
        receipt += spaceBetween('QR Ref:', transaction.qrRef) + '\n';
      }

      if (transaction.paymentMethod === 'Cheque' && transaction.cheque) {
        receipt += spaceBetween('Bank:', transaction.cheque.bank) + '\n';
        receipt += spaceBetween('Cheque No:', transaction.cheque.no) + '\n';
        receipt += spaceBetween('Due:', format(new Date(transaction.cheque.dueDateISO), "dd/MM/yyyy")) + '\n';
      }

      receipt += '\n';
      receipt += '------------------------------------------------\n';
      receipt += '\n';

      // Footer
      receipt += centerText('THANK YOU!') + '\n';
      receipt += centerText('Please visit again') + '\n';
      receipt += '\n\n\n';

      // Find XP-80C printer
      const printers = await qz.printers.find("XP-80C");
      console.log('Found printers:', printers);

      const printerName = printers.length > 0 ? printers[0] : await qz.printers.getDefault();
      console.log('Using printer:', printerName);

      // Configure for raw text printing
      const config = qz.configs.create(printerName);

      // Add ESC/POS commands for paper cut
      const ESC = '\x1B';
      const GS = '\x1D';

      // Print data with cut command
      const data = [
        receipt,
        ESC + 'd' + '\x03',  // Feed 3 lines
        GS + 'V' + '\x41' + '\x00'  // Partial cut (most compatible)
      ];

      await qz.print(config, data);

      console.log('✅ Printed via QZ Tray with paper cut');
      toast({
        title: "✅ Printed Instantly",
        description: "Receipt sent to thermal printer!",
      });

    } catch (error) {
      console.error('Instant print error:', error);
      toast({
        title: "Error",
        description: "Instant print failed. Please try Thermal Print instead.",
        variant: "destructive",
      });
    }
  };

  // Thermal printer via browser dialog (fallback)
  const handleThermalPrint = async () => {
    try {
      console.log('Thermal print button clicked');

      // Calculate amounts
      const actualGivenAmount = propGivenAmount || transaction.amount;
      const actualChange = transaction.paymentMethod === 'Cash' ? actualGivenAmount - transaction.amount : 0;
      const subtotal = transaction.items.reduce((sum, item) => sum + Number(item.lineTotal), 0);

      // Generate plain text receipt
      let receipt = '';

      // Helper functions
      const centerText = (text: string, width = 48) => {
        const padding = Math.max(0, Math.floor((width - text.length) / 2));
        return ' '.repeat(padding) + text;
      };

      const spaceBetween = (left: string, right: string, width = 48) => {
        const spacesNeeded = width - left.length - right.length;
        return left + ' '.repeat(Math.max(1, spacesNeeded)) + right;
      };

      // Header
      receipt += '\n';
      receipt += centerText(companyName) + '\n';
      receipt += centerText(slogan) + '\n';
      receipt += centerText(displayPhone) + '\n';
      receipt += '\n';
      receipt += '------------------------------------------------\n';

      // Bill details
      receipt += '\n';
      receipt += spaceBetween('Bill No:', transaction.code) + '\n';
      receipt += spaceBetween('Date:', format(new Date(transaction.dateTimeISO), "dd/MM/yyyy hh:mm a")) + '\n';
      receipt += '\n';
      receipt += '------------------------------------------------\n';

      // Items header
      receipt += '\n';
      const itemHeader = 'Item';
      const qtyHeader = 'Qty';
      const priceHeader = 'Price';
      const totalHeader = 'Total';
      receipt += itemHeader.padEnd(22) + qtyHeader.padStart(4) + priceHeader.padStart(11) + totalHeader.padStart(11) + '\n';
      receipt += '------------------------------------------------\n';

      // Items
      transaction.items.forEach(item => {
        const name = item.itemName.length > 22 ? item.itemName.substring(0, 22) : item.itemName.padEnd(22);
        const qty = item.qty.toString().padStart(4);
        const price = formatCurrency(item.unitPriceOrCost).padStart(11);
        const total = formatCurrency(item.lineTotal).padStart(11);
        receipt += name + qty + price + total + '\n';
      });

      receipt += '------------------------------------------------\n';
      receipt += '\n';

      // Totals
      receipt += spaceBetween('Subtotal:', formatCurrency(subtotal)) + '\n';

      if (transaction.invoiceDiscount && Number(transaction.invoiceDiscount.value) > 0) {
        const discount = transaction.invoiceDiscount.type === '%'
          ? (subtotal * Number(transaction.invoiceDiscount.value)) / 100
          : Number(transaction.invoiceDiscount.value);
        receipt += spaceBetween('Discount:', '-' + formatCurrency(discount)) + '\n';
      }

      receipt += '\n';
      receipt += spaceBetween('TOTAL:', formatCurrency(transaction.amount)) + '\n';
      receipt += '\n';
      receipt += '------------------------------------------------\n';

      // Payment details
      receipt += '\n';
      receipt += spaceBetween('Payment:', transaction.paymentMethod) + '\n';

      if (transaction.paymentMethod === 'Cash') {
        receipt += spaceBetween('Given:', formatCurrency(actualGivenAmount)) + '\n';
        receipt += spaceBetween('Change:', formatCurrency(actualChange)) + '\n';
      }

      if (transaction.paymentMethod === 'Card' && transaction.cardTxnNo) {
        receipt += spaceBetween('Txn No:', transaction.cardTxnNo) + '\n';
      }

      if (transaction.paymentMethod === 'QR' && transaction.qrRef) {
        receipt += spaceBetween('QR Ref:', transaction.qrRef) + '\n';
      }

      if (transaction.paymentMethod === 'Cheque' && transaction.cheque) {
        receipt += spaceBetween('Bank:', transaction.cheque.bank) + '\n';
        receipt += spaceBetween('Cheque No:', transaction.cheque.no) + '\n';
        receipt += spaceBetween('Due:', format(new Date(transaction.cheque.dueDateISO), "dd/MM/yyyy")) + '\n';
      }

      receipt += '\n';
      receipt += '------------------------------------------------\n';
      receipt += '\n';

      // Footer
      receipt += centerText('THANK YOU!') + '\n';
      receipt += centerText('Please visit again') + '\n';
      receipt += '\n\n\n';

      // Browser print dialog for thermal printing
      console.log('Using browser print dialog for thermal printer');

      // Create hidden iframe for thermal printing
      const iframe = document.createElement('iframe');
      iframe.style.position = 'absolute';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = 'none';

      document.body.appendChild(iframe);

      const iframeDoc = iframe.contentWindow?.document;
      if (!iframeDoc) {
        console.error('Could not access iframe document');
        document.body.removeChild(iframe);
        return;
      }

      console.log('Writing thermal receipt to iframe');
      iframeDoc.open();
      iframeDoc.write(`
        <!DOCTYPE html>
        <html>
          <head>
            <title>Thermal Receipt</title>
            <style>
              @page {
                size: 80mm auto;
                margin: 0;
              }
              * {
                margin: 0;
                padding: 0;
              }
              body {
                font-family: 'Courier New', Courier, monospace;
                font-size: 12px;
                line-height: 1.3;
                padding: 2mm;
                width: 80mm;
              }
              pre {
                font-family: 'Courier New', Courier, monospace;
                font-size: 12px;
                line-height: 1.3;
                white-space: pre;
                margin: 0;
              }
              @media print {
                body {
                  padding: 0;
                  margin: 0;
                }
              }
            </style>
          </head>
          <body>
            <pre>${receipt}</pre>
          </body>
        </html>
      `);
      iframeDoc.close();

      console.log('Triggering print for thermal printer');

      // Wait for content to load, then print
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          console.log('Thermal print triggered');

          toast({
            title: "Printing",
            description: "Receipt sent to thermal printer. Select XP-80C from the print dialog.",
          });

          // Remove iframe after printing
          setTimeout(() => {
            document.body.removeChild(iframe);
            console.log('Thermal iframe removed');
          }, 1000);
        } catch (error) {
          console.error('Error during thermal print:', error);
          document.body.removeChild(iframe);
          toast({
            title: "Error",
            description: "Could not print. Please try Standard Print.",
            variant: "destructive",
          });
        }
      }, 250);

    } catch (error) {
      console.error('Thermal print error:', error);
      toast({
        title: "Error",
        description: "Could not generate thermal receipt. Using standard print instead.",
        variant: "destructive",
      });
      handlePrint();
    }
  };

  const handlePrint = () => {
    try {
      console.log('Print button clicked');
      const printContent = printRef.current;
      if (!printContent) {
        console.error('Print content not found');
        return;
      }

      console.log('Print content found, creating print window');

      // Create a hidden iframe for printing
      const iframe = document.createElement('iframe');
      iframe.style.position = 'absolute';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = 'none';

      document.body.appendChild(iframe);

      const iframeDoc = iframe.contentWindow?.document;
      if (!iframeDoc) {
        console.error('Could not access iframe document');
        document.body.removeChild(iframe);
        return;
      }

      console.log('Writing content to iframe');
      iframeDoc.open();
      iframeDoc.write(`
        <!DOCTYPE html>
        <html>
          <head>
            <title>Receipt</title>
            <style>
              @page {
                margin: 0;
                size: 80mm auto;
              }
              * {
                margin: 0;
                padding: 0;
                box-sizing: border-box;
              }
              body {
                font-family: 'Courier New', monospace;
                padding: 10px;
                width: 80mm;
              }
              .receipt {
                width: 100%;
              }
              .center {
                text-align: center;
              }
              .bold {
                font-weight: bold;
              }
              .section {
                margin: 8px 0;
              }
              .divider {
                border-top: 1px dashed #000;
                margin: 8px 0;
              }
              table {
                width: 100%;
                border-collapse: collapse;
                font-size: 11px;
              }
              th {
                border-bottom: 1px solid #000;
                padding: 4px 2px;
                text-align: left;
                font-weight: bold;
              }
              td {
                padding: 4px 2px;
                vertical-align: top;
              }
              .text-right {
                text-align: right;
              }
              .text-center {
                text-align: center;
              }
              .row {
                display: flex;
                justify-content: space-between;
                margin: 4px 0;
                font-size: 12px;
              }
              h1 {
                font-size: 18px;
                margin-bottom: 4px;
                font-weight: bold;
              }
              .small {
                font-size: 11px;
              }
              .large {
                font-size: 15px;
              }
              .item-name {
                max-width: 140px;
                word-wrap: break-word;
              }
              @media print {
                body {
                  padding: 5mm;
                }
                html, body {
                  height: auto;
                }
              }
            </style>
          </head>
          <body>
            ${printContent.innerHTML}
          </body>
        </html>
      `);
      iframeDoc.close();

      console.log('Content written, triggering print');

      // Wait for content to load, then print
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          console.log('Print triggered successfully');

          // Remove iframe after printing
          setTimeout(() => {
            document.body.removeChild(iframe);
            console.log('Iframe removed');
          }, 1000);
        } catch (error) {
          console.error('Error during print:', error);
          document.body.removeChild(iframe);
        }
      }, 250);
    } catch (error) {
      console.error('Error in handlePrint:', error);
    }
  };

  const handleDownloadPDF = () => {
    handlePrint();
  };

  // Calculate given amount and change for display
  const actualGivenAmount = propGivenAmount || transaction.amount;
  const actualChange = transaction.paymentMethod === 'Cash' ? actualGivenAmount - transaction.amount : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] p-0 gap-0 [&>button]:hidden">
        {/* Header with theme */}
        <div
          className="px-6 py-4 flex items-center justify-between rounded-t-lg bg-gradient-to-r from-primary to-primary/80"
        >
          <DialogTitle className="text-2xl font-bold text-white m-0">Receipt</DialogTitle>
          <Button
            onClick={() => onOpenChange(false)}
            variant="ghost"
            size="icon"
            className="text-white hover:bg-white/20 h-8 w-8"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        {/* Receipt Content */}
        <div className="p-6 bg-gray-50 overflow-y-auto max-h-[calc(90vh-180px)]">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 max-w-md mx-auto">
            {/* Cafe Header */}
            <div className="text-center mb-4 pb-4 border-b-2 border-dashed border-gray-300">
              <h1 className="text-3xl font-bold text-gray-900 mb-1">{companyName}</h1>
              <p className="text-sm text-gray-600">{slogan}</p>
              <p className="text-sm text-gray-600">{displayPhone}</p>
            </div>

            {/* Bill Details */}
            <div className="mb-4 pb-4 border-b border-gray-200">`
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div className="flex justify-between items-center bg-gray-50 p-2 rounded">
                  <span className="font-semibold text-gray-700">Bill No:</span>
                  <span className="font-mono text-gray-900">{transaction.code}</span>
                </div>
                <div className="flex justify-between items-center bg-gray-50 p-2 rounded">
                  <span className="font-semibold text-gray-700">Date:</span>
                  <span className="text-gray-900 text-xs">{format(new Date(transaction.dateTimeISO), "dd/MM/yyyy")}</span>
                </div>
              </div>
              <div className="text-center text-xs text-gray-500 mt-2">
                {format(new Date(transaction.dateTimeISO), "hh:mm a")}
              </div>
            </div>

            {/* Items Table */}
            <div className="mb-4">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b-2 border-gray-300">
                    <th className="text-left py-2 font-semibold text-gray-700">Item</th>
                    <th className="text-center py-2 font-semibold text-gray-700 w-16">Qty</th>
                    <th className="text-right py-2 font-semibold text-gray-700 w-24">Price</th>
                    <th className="text-right py-2 font-semibold text-gray-700 w-28">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {transaction.items.map((item, idx) => (
                    <tr key={idx} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="py-2 text-gray-800">{item.itemName}</td>
                      <td className="text-center py-2 text-gray-700 font-medium">{item.qty}</td>
                      <td className="text-right py-2 text-gray-700">{formatCurrency(item.unitPriceOrCost)}</td>
                      <td className="text-right py-2 text-gray-900 font-medium">{formatCurrency(item.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals Section */}
            <div className="mb-4 pb-4 border-b-2 border-dashed border-gray-300">
              <div className="space-y-2">
                <div className="flex justify-between items-center text-sm">
                  <span className="text-gray-600">Subtotal:</span>
                  <span className="text-gray-900 font-medium">
                    {formatCurrency(transaction.items.reduce((sum, item) => sum + item.lineTotal, 0))}
                  </span>
                </div>

                {transaction.invoiceDiscount && Number(transaction.invoiceDiscount.value) > 0 && (
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-red-600">Discount ({transaction.invoiceDiscount.type === '%' ? `${transaction.invoiceDiscount.value}%` : 'Fixed'}):</span>
                    <span className="text-red-600 font-medium">
                      -{formatCurrency(
                        transaction.invoiceDiscount.type === '%'
                          ? (transaction.items.reduce((sum, item) => sum + item.lineTotal, 0) * Number(transaction.invoiceDiscount.value)) / 100
                          : Number(transaction.invoiceDiscount.value)
                      )}
                    </span>
                  </div>
                )}

                <div
                  className="flex justify-between items-center p-3 rounded-lg mt-3 bg-primary"
                >
                  <span className="text-white font-bold text-lg">TOTAL:</span>
                  <span className="text-white font-bold text-xl">{formatCurrency(transaction.amount)}</span>
                </div>
              </div>
            </div>

            {/* Payment Details */}
            <div className="mb-4 pb-4 border-b border-gray-200">
              <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-gray-700 font-semibold">Payment Method:</span>
                  <span className="text-gray-900 font-bold">{transaction.paymentMethod}</span>
                </div>

                {transaction.paymentMethod === 'Cash' && (
                  <>
                    <div className="flex justify-between items-center text-sm mb-2 px-1">
                      <span className="text-gray-600 font-medium">Cash Given:</span>
                      <span className="text-gray-900 font-bold text-base">{formatCurrency(actualGivenAmount)}</span>
                    </div>

                    {/* Prominent Change Display */}
                    <div className="flex flex-col items-center justify-center bg-green-100 p-3 rounded-xl border-2 border-green-500 shadow-sm mt-1 mb-1 animate-in zoom-in-95 duration-300">
                      <span className="text-green-800 font-bold uppercase tracking-widest text-xs mb-0.5">Change Due</span>
                      <span className="text-green-900 font-black text-4xl tracking-tight">{formatCurrency(actualChange)}</span>
                    </div>
                  </>
                )}

                {transaction.paymentMethod === 'Card' && transaction.cardTxnNo && (
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-gray-600">Transaction No:</span>
                    <span className="text-gray-900 font-mono text-xs">{transaction.cardTxnNo}</span>
                  </div>
                )}

                {transaction.paymentMethod === 'QR' && transaction.qrRef && (
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-gray-600">QR Reference:</span>
                    <span className="text-gray-900 font-mono text-xs">{transaction.qrRef}</span>
                  </div>
                )}

                {transaction.paymentMethod === 'Cheque' && transaction.cheque && (
                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between items-center">
                      <span className="text-gray-600">Bank:</span>
                      <span className="text-gray-900 font-medium">{transaction.cheque.bank}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-gray-600">Cheque No:</span>
                      <span className="text-gray-900 font-mono">{transaction.cheque.no}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-gray-600">Due Date:</span>
                      <span className="text-gray-900">{format(new Date(transaction.cheque.dueDateISO), "dd/MM/yyyy")}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="text-center pt-2">
              <p className="text-xl font-bold text-gray-900 mb-1">THANK YOU!</p>
              <p className="text-sm text-gray-600">Please visit again</p>
            </div>
          </div>
        </div>

        {/* Hidden print-only version */}
        <div ref={printRef} style={{ display: 'none' }}>
          <div className="receipt">
            <div className="center section">
              <h1 className="bold">{companyName}</h1>
              <div className="small">Your favorite café</div>
              <div className="small">Tel: 0767733601 / 0773053601</div>
            </div>

            <div className="divider"></div>

            <div className="section">
              <div className="row">
                <span className="bold">Bill No:</span>
                <span>{transaction.code}</span>
              </div>
              <div className="row">
                <span>Date:</span>
                <span>{format(new Date(transaction.dateTimeISO), "dd/MM/yyyy hh:mm a")}</span>
              </div>
            </div>

            <div className="divider"></div>

            <div className="section">
              <table>
                <thead>
                  <tr>
                    <th style={{ width: '45%' }}>Item</th>
                    <th className="text-center" style={{ width: '10%' }}>Qty</th>
                    <th className="text-right" style={{ width: '22%' }}>Price</th>
                    <th className="text-right" style={{ width: '23%' }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {transaction.items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="item-name">{item.itemName}</td>
                      <td className="text-center">{item.qty}</td>
                      <td className="text-right">{formatCurrency(item.unitPriceOrCost)}</td>
                      <td className="text-right">{formatCurrency(item.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divider"></div>

            <div className="section">
              <div className="row">
                <span>Subtotal:</span>
                <span>{formatCurrency(transaction.items.reduce((sum, item) => sum + item.lineTotal, 0))}</span>
              </div>
              {transaction.invoiceDiscount && Number(transaction.invoiceDiscount.value) > 0 && (
                <div className="row">
                  <span>Discount:</span>
                  <span>
                    -{formatCurrency(
                      transaction.invoiceDiscount.type === '%'
                        ? (transaction.items.reduce((sum, item) => sum + item.lineTotal, 0) * Number(transaction.invoiceDiscount.value)) / 100
                        : Number(transaction.invoiceDiscount.value)
                    )}
                  </span>
                </div>
              )}
              <div className="row bold large">
                <span>TOTAL:</span>
                <span>{formatCurrency(transaction.amount)}</span>
              </div>
            </div>

            <div className="divider"></div>

            <div className="section">
              <div className="row bold">
                <span>Payment:</span>
                <span>{transaction.paymentMethod}</span>
              </div>

              {transaction.paymentMethod === 'Cash' && (
                <>
                  <div className="row">
                    <span>Given:</span>
                    <span>{formatCurrency(actualGivenAmount)}</span>
                  </div>
                  <div className="row bold">
                    <span>Change:</span>
                    <span>{formatCurrency(actualChange)}</span>
                  </div>
                </>
              )}

              {transaction.paymentMethod === 'Card' && transaction.cardTxnNo && (
                <div className="row">
                  <span>Txn No:</span>
                  <span className="small">{transaction.cardTxnNo}</span>
                </div>
              )}

              {transaction.paymentMethod === 'QR' && transaction.qrRef && (
                <div className="row">
                  <span>QR Ref:</span>
                  <span className="small">{transaction.qrRef}</span>
                </div>
              )}

              {transaction.paymentMethod === 'Cheque' && transaction.cheque && (
                <>
                  <div className="row">
                    <span>Bank:</span>
                    <span>{transaction.cheque.bank}</span>
                  </div>
                  <div className="row">
                    <span>Cheque No:</span>
                    <span>{transaction.cheque.no}</span>
                  </div>
                  <div className="row">
                    <span>Due:</span>
                    <span>{format(new Date(transaction.cheque.dueDateISO), "dd/MM/yyyy")}</span>
                  </div>
                </>
              )}
            </div>

            <div className="divider"></div>

            <div className="center section">
              <div className="bold">THANK YOU!</div>
              <div className="small">Please visit again</div>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="px-6 py-4 bg-white border-t border-gray-200 flex gap-3 rounded-b-lg">
          <Button
            onClick={handleInstantPrint}
            className="flex-1 bg-primary text-white hover:opacity-90"
            disabled={isConnecting}
          >
            <Zap className="w-4 h-4 mr-2" />
            Instant Print
          </Button>
          <Button
            onClick={handleThermalPrint}
            variant="outline"
            className="flex-1 border-2 hover:bg-gray-50"
          >
            <Printer className="w-4 h-4 mr-2" />
            Thermal
          </Button>
          <Button
            onClick={handlePrint}
            variant="outline"
            className="flex-1 border-2 hover:bg-gray-50"
          >
            <Printer className="w-4 h-4 mr-2" />
            Standard
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
