/**
 * Thermal Printer Utility
 * Generates ESC/POS commands for thermal receipt printers
 * Compatible with USB/Serial/Network thermal printers
 * 
 * Supported printers:
 * - Epson TM series
 * - Star Micronics
 * - Citizen
 * - Generic ESC/POS compatible printers
 */

export interface ReceiptLine {
  text: string;
  align?: 'left' | 'center' | 'right';
  bold?: boolean;
  fontSize?: 'normal' | 'large' | 'xlarge';
  underline?: boolean;
}

export interface ReceiptData {
  businessName: string;
  businessAddress?: string;
  businessPhone?: string;
  transactionId: string;
  date: string;
  time: string;
  cashier: string;
  items: Array<{
    name: string;
    quantity: number;
    price: number;
    total: number;
  }>;
  subtotal: number;
  discount?: number;
  tax?: number;
  total: number;
  paymentMethod: string;
  amountPaid?: number;
  change?: number;
  footer?: string;
}

class ThermalPrinter {
  // ESC/POS Commands
  private readonly ESC = '\x1B';
  private readonly GS = '\x1D';
  
  // Command shortcuts
  private readonly COMMANDS = {
    INIT: `${this.ESC}@`,
    ALIGN_LEFT: `${this.ESC}a\x00`,
    ALIGN_CENTER: `${this.ESC}a\x01`,
    ALIGN_RIGHT: `${this.ESC}a\x02`,
    BOLD_ON: `${this.ESC}E\x01`,
    BOLD_OFF: `${this.ESC}E\x00`,
    UNDERLINE_ON: `${this.ESC}-\x01`,
    UNDERLINE_OFF: `${this.ESC}-\x00`,
    FONT_NORMAL: `${this.ESC}!\x00`,
    FONT_LARGE: `${this.ESC}!\x10`,
    FONT_XLARGE: `${this.ESC}!\x30`,
    FEED: '\n',
    CUT: `${this.GS}V\x41\x00`, // Partial cut for XPrinter
    // Removed BEEP to prevent multiple prints
  };

  /**
   * Generate ESC/POS commands for a receipt
   */
  generateReceipt(data: ReceiptData): string {
    let receipt = this.COMMANDS.INIT;

    // Header - Business name
    receipt += this.center(data.businessName) + this.COMMANDS.FEED;
    
    // Business details
    if (data.businessAddress) {
      receipt += this.center(data.businessAddress) + this.COMMANDS.FEED;
    }
    if (data.businessPhone) {
      receipt += this.center('Tel: ' + data.businessPhone) + this.COMMANDS.FEED;
    }

    receipt += this.line('=', 48) + this.COMMANDS.FEED;

    // Transaction details
    receipt += 'Bill No:' + this.spaceBetween('Bill No:', String(data.transactionId), 48) + this.COMMANDS.FEED;
    receipt += 'Date:' + this.spaceBetween('Date:', String(data.date), 48) + this.COMMANDS.FEED;
    receipt += 'Time:' + this.spaceBetween('Time:', String(data.time), 48) + this.COMMANDS.FEED;
    receipt += 'Cashier:' + this.spaceBetween('Cashier:', String(data.cashier), 48) + this.COMMANDS.FEED;
    
    receipt += this.line('=', 48) + this.COMMANDS.FEED;

    // Items header
    receipt += 'ITEM' + this.pad('', 18) + 'QTY' + this.pad('', 2) + 'PRICE' + this.pad('', 4) + 'TOTAL' + this.COMMANDS.FEED;
    receipt += this.line('-', 48) + this.COMMANDS.FEED;

    // Items
    data.items.forEach(item => {
      const name = this.truncate(item.name, 20);
      const qty = String(item.quantity);
      const price = Number(item.price).toFixed(2);
      const total = Number(item.total).toFixed(2);
      
      // Format: NAME(22) QTY(3) PRICE(10) TOTAL(10)
      let line = this.pad(name, 22);
      line += this.pad(qty, 3, 'right');
      line += ' ';
      line += this.pad(price, 10, 'right');
      line += ' ';
      line += this.pad(total, 10, 'right');
      
      receipt += line + this.COMMANDS.FEED;
    });

    receipt += this.line('-', 48) + this.COMMANDS.FEED;

    // Totals - ensure all values are numbers
    const subtotal = Number(data.subtotal) || 0;
    const discount = Number(data.discount) || 0;
    const tax = Number(data.tax) || 0;
    const total = Number(data.total) || 0;
    const amountPaid = Number(data.amountPaid) || 0;
    const change = Number(data.change) || 0;

    receipt += this.rightAlign('Subtotal: Rs. ' + subtotal.toFixed(2), 48) + this.COMMANDS.FEED;
    
    if (discount > 0) {
      receipt += this.rightAlign('Discount: -Rs. ' + discount.toFixed(2), 48) + this.COMMANDS.FEED;
    }
    
    if (tax > 0) {
      receipt += this.rightAlign('Tax: Rs. ' + tax.toFixed(2), 48) + this.COMMANDS.FEED;
    }

    receipt += this.rightAlign('TOTAL: Rs. ' + total.toFixed(2), 48) + this.COMMANDS.FEED;
    receipt += this.line('=', 48) + this.COMMANDS.FEED;

    // Payment
    receipt += this.rightAlign('Payment: ' + String(data.paymentMethod), 48) + this.COMMANDS.FEED;
    
    if (amountPaid > 0) {
      receipt += this.rightAlign('Given: Rs. ' + amountPaid.toFixed(2), 48) + this.COMMANDS.FEED;
    }
    
    if (change > 0) {
      receipt += this.rightAlign('Change: Rs. ' + change.toFixed(2), 48) + this.COMMANDS.FEED;
    }

    receipt += this.line('=', 48) + this.COMMANDS.FEED;

    // Footer
    receipt += this.center('THANK YOU!') + this.COMMANDS.FEED;
    if (data.footer) {
      receipt += this.center(data.footer) + this.COMMANDS.FEED;
    }
    receipt += this.center('Please visit again') + this.COMMANDS.FEED;

    receipt += this.COMMANDS.CUT;

    return receipt;
  }

  /**
   * Print custom lines
   */
  printLines(lines: ReceiptLine[]): string {
    let output = this.COMMANDS.INIT;

    lines.forEach(line => {
      // Alignment
      if (line.align === 'center') output += this.COMMANDS.ALIGN_CENTER;
      else if (line.align === 'right') output += this.COMMANDS.ALIGN_RIGHT;
      else output += this.COMMANDS.ALIGN_LEFT;

      // Font size
      if (line.fontSize === 'large') output += this.COMMANDS.FONT_LARGE;
      else if (line.fontSize === 'xlarge') output += this.COMMANDS.FONT_XLARGE;
      else output += this.COMMANDS.FONT_NORMAL;

      // Bold
      if (line.bold) output += this.COMMANDS.BOLD_ON;

      // Underline
      if (line.underline) output += this.COMMANDS.UNDERLINE_ON;

      // Text
      output += line.text + this.COMMANDS.FEED;

      // Reset formatting
      if (line.bold) output += this.COMMANDS.BOLD_OFF;
      if (line.underline) output += this.COMMANDS.UNDERLINE_OFF;
    });

    output += this.COMMANDS.FEED;
    output += this.COMMANDS.CUT;

    return output;
  }

  /**
   * Send to printer via browser print API or network
   */
  async print(escposData: string, printerName?: string): Promise<void> {
    // Method 1: Try Web Serial API (Chrome only, requires user permission)
    if ('serial' in navigator) {
      try {
        const port = await (navigator as any).serial.requestPort();
        await port.open({ baudRate: 9600 });
        
        const writer = port.writable.getWriter();
        const encoder = new TextEncoder();
        await writer.write(encoder.encode(escposData));
        writer.releaseLock();
        
        await port.close();
        return;
      } catch (err) {
        console.warn('Serial API failed, trying fallback...', err);
      }
    }

    // Method 2: Use browser's print dialog (fallback)
    // Convert ESC/POS to HTML for browser printing
    this.printViaDialog(escposData, printerName);
  }

  /**
   * Print via browser dialog (works with any printer)
   */
  private printViaDialog(escposData: string, printerName?: string): void {
    // Create print window with minimal content
    const printWindow = window.open('', '_blank', 'width=300,height=600');
    if (!printWindow) return;

    // Convert ESC/POS to plain text (remove control codes)
    const plainText = this.escposToPlainText(escposData);

    // Create ultra-simple HTML for thermal printer
    const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
@page { size: 80mm auto; margin: 0; }
body { 
  margin: 0; 
  padding: 2mm; 
  font-family: 'Courier New', monospace; 
  font-size: 11px; 
  line-height: 1.3; 
  white-space: pre;
}
@media print {
  body { margin: 0; padding: 2mm; }
}
</style>
</head>
<body>${plainText}</body>
</html>`;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();

    // Print immediately
    setTimeout(() => {
      printWindow.print();
      // Don't auto-close to allow user to see what's being printed
    }, 500);
  }

  /**
   * Convert ESC/POS to plain text
   */
  private escposToPlainText(escpos: string): string {
    // Remove all ESC/POS control codes, keep only the text
    let plainText = escpos
      .replace(/\x1B@/g, '') // INIT
      .replace(/\x1Ba[\x00-\x02]/g, '') // ALIGN
      .replace(/\x1BE[\x00\x01]/g, '') // BOLD
      .replace(/\x1B-[\x00\x01]/g, '') // UNDERLINE
      .replace(/\x1B![\x00\x10\x30]/g, '') // FONT SIZE
      .replace(/\x1DV\x41\x00/g, ''); // CUT
    
    // Escape HTML entities
    return plainText
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  /**
   * Convert ESC/POS commands to HTML (simplified)
   * Optimized for XPrinter 80C (80mm thermal printer)
   * Uses plain text formatting for maximum compatibility
   */
  private escposToHtml(escpos: string): string {
    // Remove ESC/POS control codes for HTML display
    let plainText = escpos
      .replace(/\x1B@/g, '') // INIT
      .replace(/\x1Ba[\x00-\x02]/g, '') // ALIGN
      .replace(/\x1BE[\x00\x01]/g, '') // BOLD
      .replace(/\x1B-[\x00\x01]/g, '') // UNDERLINE
      .replace(/\x1B![\x00\x10\x30]/g, '') // FONT SIZE
      .replace(/\x1DV\x41\x00/g, ''); // CUT

    // Create ultra-minimal HTML with text-left alignment
    const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
@page {
  size: 80mm auto;
  margin: 0;
}
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}
html, body {
  width: 80mm;
  margin: 0;
  padding: 0;
  background: white;
}
body {
  font-family: "Courier New", Courier, monospace;
  font-size: 11px;
  line-height: 1.3;
  color: black;
  padding: 2mm;
}
pre {
  font-family: "Courier New", Courier, monospace;
  font-size: 11px;
  line-height: 1.3;
  white-space: pre;
  margin: 0;
  padding: 0;
}
@media print {
  @page {
    margin: 0;
  }
  html, body {
    margin: 0;
    padding: 0;
  }
  body {
    padding: 2mm;
  }
}
</style>
</head>
<body>
<pre>${plainText.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>
</body>
</html>`;
    return html;
  }

  /**
   * Helper methods
   */
  private formatCurrency(amount: number): string {
    return `Rs. ${amount.toFixed(2)}`;
  }

  private line(char: string, length: number = 48): string {
    return char.repeat(length);
  }

  private center(text: string, width: number = 48): string {
    const padding = Math.max(0, Math.floor((width - text.length) / 2));
    return ' '.repeat(padding) + text;
  }

  private rightAlign(text: string, width: number = 48): string {
    const padding = Math.max(0, width - text.length);
    return ' '.repeat(padding) + text;
  }

  private spaceBetween(label: string, value: string, width: number = 48): string {
    const spaces = Math.max(1, width - label.length - value.length);
    return ' '.repeat(spaces) + value;
  }

  private padRow(...columns: string[]): string {
    const widths = [20, 4, 11, 11]; // Column widths for 48-char receipt (XPrinter 80C)
    let row = '';
    
    columns.forEach((col, i) => {
      const width = widths[i] || 10;
      row += this.pad(col, width);
    });
    
    return row + this.COMMANDS.FEED;
  }

  private pad(text: string, width: number, align: 'left' | 'right' = 'left'): string {
    const truncated = this.truncate(text, width);
    const padding = ' '.repeat(Math.max(0, width - truncated.length));
    
    return align === 'right' ? padding + truncated : truncated + padding;
  }

  private truncate(text: string, maxLength: number): string {
    return text.length > maxLength ? text.substring(0, maxLength - 1) + '…' : text;
  }
}

// Export singleton instance
export const thermalPrinter = new ThermalPrinter();

/**
 * Example Usage:
 * 
 * import { thermalPrinter, ReceiptData } from '@/utils/thermalPrinter';
 * 
 * const receiptData: ReceiptData = {
 *   businessName: 'Cafe Flow',
 *   businessAddress: '123 Main St, Colombo',
 *   businessPhone: '0771234567',
 *   transactionId: 'BILL1234',
 *   date: '18/10/2025',
 *   time: '10:30 AM',
 *   cashier: 'Cashier 1',
 *   items: [
 *     { name: 'Espresso Coffee', quantity: 2, price: 350, total: 700 },
 *     { name: 'Chocolate Cake', quantity: 1, price: 450, total: 450 }
 *   ],
 *   subtotal: 1150,
 *   discount: 50,
 *   total: 1100,
 *   paymentMethod: 'Cash',
 *   amountPaid: 1500,
 *   change: 400,
 *   footer: 'Visit us again!'
 * };
 * 
 * // Generate ESC/POS commands
 * const escposData = thermalPrinter.generateReceipt(receiptData);
 * 
 * // Print to thermal printer
 * await thermalPrinter.print(escposData);
 */
