import { useState, useEffect, useMemo } from "react";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCompanyName } from "@/hooks/useCompanyName";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { CalendarIcon, FileDown, Printer, RefreshCw, Search, FileText, FileSpreadsheet, Download } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { fetchReportRows } from "@/lib/reportsApi";
import { searchItems } from "@/lib/inventoryApi";
import type { ReportRow, TransactionType, PaymentMethod } from "@/types/pos";
import { toast } from "@/hooks/use-toast";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { useTheme } from "@/contexts/ThemeContext";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";
import { ReportFilters } from "@/components/reports/ReportFilters";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer,
  LineChart, Line, PieChart, Pie, Cell
} from 'recharts';

const calculateTotals = (rows: ReportRow[]) => {
  // Total Sales: All Selling transactions
  const totalSell = rows
    .filter(r => r.type === "Selling")
    .reduce((sum, r) => sum + r.lineTotal, 0);

  // Total Purchases & Expenses: Group Buying transactions by transactionId
  // Use transactionAmount (which includes discount & delivery) if available,
  // otherwise sum up all line totals for that transaction
  const buyingTransactions = new Map<string, { amount: number; paymentMethod: string }>();

  rows
    .filter(r => r.type === "Buying")
    .forEach(r => {
      const txnId = r.transactionId || r.code; // Use code as fallback

      if (!buyingTransactions.has(txnId)) {
        // First time seeing this transaction - use transactionAmount if available
        // Convert to number to avoid string concatenation issues
        buyingTransactions.set(txnId, {
          amount: r.transactionAmount ? Number(r.transactionAmount) : 0,
          paymentMethod: r.paymentMethod || ''
        });
      }

      // If transactionAmount is not set, we need to sum line totals
      if (!r.transactionAmount) {
        const existing = buyingTransactions.get(txnId)!;
        existing.amount += Number(r.lineTotal);
      }
    });

  // Sum all buying transaction amounts for Total Purchases
  const totalBuy = Array.from(buyingTransactions.values())
    .reduce((sum, t) => sum + Number(t.amount), 0);

  // Total Expenses: Cash Buying (using actual transaction amount) + All Expense transactions
  const cashBuying = Array.from(buyingTransactions.values())
    .filter(t => t.paymentMethod === "Cash")
    .reduce((sum, t) => sum + Number(t.amount), 0);

  const allExpenses = rows
    .filter(r => r.type === "Expense")
    .reduce((sum, r) => sum + Number(r.lineTotal), 0);

  const totalExpenses = Number(cashBuying) + Number(allExpenses);

  // Total Waste: Only Inventory Loss (check notes or code)
  const totalWaste = rows
    .filter(r => r.type === "Expense" && (
      r.notes?.includes("Inventory Loss") ||
      r.code?.startsWith("LOSS-")
    ))
    .reduce((sum, r) => sum + r.lineTotal, 0);

  // Gross Profit: Sum of qty × (selling_price - buying_price) for all sold items
  const grossProfit = rows
    .filter(r => r.type === "Selling")
    .reduce((sum, r) => {
      const qty = r.qty || 0;
      const sellingPrice = r.itemSellingPrice ?? r.unitPriceOrCost ?? 0;
      const buyingPrice = r.itemBuyingPrice ?? 0;
      const itemProfit = qty * (sellingPrice - buyingPrice);
      return sum + itemProfit;
    }, 0);

  return { totalSell, totalBuy, totalExpenses, totalWaste, grossProfit };
};

const formatCurrency = (amount: number) => `Rs. ${amount.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const getTypeColor = (type: TransactionType) => {
  if (type === "Selling") return "text-green-600";
  if (type === "Buying") return "text-red-600";
  return "text-amber-600";
};

const groupByItem = (rows: ReportRow[]) => {
  const grouped: Record<string, { itemName: string; soldQty: number; soldAmount: number; boughtQty: number; boughtAmount: number; wasteQty: number; wasteAmount: number; profit: number }> = {};

  rows.forEach(row => {
    const key = row.itemId || "unknown";
    if (!grouped[key]) {
      grouped[key] = { itemName: row.itemName || "Unknown", soldQty: 0, soldAmount: 0, boughtQty: 0, boughtAmount: 0, wasteQty: 0, wasteAmount: 0, profit: 0 };
    }

    const qty = row.qty || 0;
    const sellUnitPrice = row.itemSellingPrice ?? row.unitPriceOrCost ?? 0;
    const buyUnitPrice = row.itemBuyingPrice ?? 0;

    if (row.type === "Selling") {
      grouped[key].soldQty += qty;
      grouped[key].soldAmount += row.lineTotal;
      // Profit per sold line = qty * (sellingPrice - buyingPrice)
      grouped[key].profit += qty * (sellUnitPrice - buyUnitPrice);
    } else if (row.type === "Buying") {
      grouped[key].boughtQty += qty;
      grouped[key].boughtAmount += row.lineTotal;
    } else if (row.type === "Expense" && (row.notes?.includes("Inventory Loss") || row.code?.startsWith("LOSS-"))) {
      // Waste/Loss is recorded as Expense transactions with "Inventory Loss" or "LOSS-" code
      grouped[key].wasteQty += qty;
      grouped[key].wasteAmount += row.lineTotal; // Use lineTotal directly
    }
  });

  return Object.values(grouped);
};

const groupByPayment = (rows: ReportRow[]) => {
  const grouped: Record<string, { count: number; amount: number }> = {};

  rows.forEach(row => {
    const key = row.paymentMethod || "Unknown";
    if (!grouped[key]) {
      grouped[key] = { count: 0, amount: 0 };
    }
    grouped[key].count += 1;
    grouped[key].amount += row.lineTotal;
  });

  return Object.entries(grouped).map(([method, data]) => ({ method, ...data }));
};

const groupByCategory = (rows: ReportRow[]) => {
  const grouped: Record<string, { categoryName: string; soldQty: number; soldAmount: number; boughtQty: number; boughtAmount: number; wasteQty: number; wasteAmount: number; count: number; profit: number }> = {};

  rows.forEach(row => {
    const key = row.categoryName || "Uncategorized";
    if (!grouped[key]) {
      grouped[key] = { categoryName: key, soldQty: 0, soldAmount: 0, boughtQty: 0, boughtAmount: 0, wasteQty: 0, wasteAmount: 0, count: 0, profit: 0 };
    }

    grouped[key].count += 1;

    const qty = row.qty || 0;
    const sellUnitPrice = row.itemSellingPrice ?? row.unitPriceOrCost ?? 0;
    const buyUnitPrice = row.itemBuyingPrice ?? 0;

    if (row.type === "Selling") {
      grouped[key].soldQty += qty;
      grouped[key].soldAmount += row.lineTotal;
      grouped[key].profit += qty * (sellUnitPrice - buyUnitPrice);
    } else if (row.type === "Buying") {
      grouped[key].boughtQty += qty;
      grouped[key].boughtAmount += row.lineTotal;
    } else if (row.type === "Expense" && (row.notes?.includes("Inventory Loss") || row.code?.startsWith("LOSS-"))) {
      // Waste/Loss is recorded as Expense transactions with "Inventory Loss" or "LOSS-" code
      grouped[key].wasteQty += qty;
      grouped[key].wasteAmount += row.lineTotal; // Use lineTotal directly
    }
  });

  return Object.values(grouped);
};

const groupByEmployee = (rows: ReportRow[]) => {
  const grouped: Record<string, { userId: string; cashierName: string; salesCount: number; salesAmount: number; profit: number; uniqueTxns: Set<string>; }> = {};

  rows.forEach(row => {
    // Typically employee performance focuses on SALES
    if (row.type !== 'Selling') return;

    const key = row.userId || row.cashierName || "Unknown";
    if (!grouped[key]) {
      grouped[key] = {
        userId: row.userId || "",
        cashierName: row.cashierName || "Unknown/Admin",
        salesCount: 0,
        salesAmount: 0,
        profit: 0,
        uniqueTxns: new Set()
      };
    }

    grouped[key].salesAmount += row.lineTotal;
    const qty = row.qty || 0;
    const sellUnitPrice = row.itemSellingPrice ?? row.unitPriceOrCost ?? 0;
    const buyUnitPrice = row.itemBuyingPrice ?? 0;
    grouped[key].profit += qty * (sellUnitPrice - buyUnitPrice);
    grouped[key].uniqueTxns.add(row.transactionId || row.code);
  });

  return Object.values(grouped).map(g => ({
    ...g,
    salesCount: g.uniqueTxns.size,
    avgTicket: g.salesCount > 0 ? g.salesAmount / g.salesCount : 0
  })).sort((a, b) => b.salesAmount - a.salesAmount);
};

const Reports = () => {
  const { theme } = useTheme();
  const { companyName } = useCompanyName();
  const [startDate, setStartDate] = useState<Date>(new Date());
  const [endDate, setEndDate] = useState<Date>(new Date());
  const [startTime, setStartTime] = useState("00:00");
  const [endTime, setEndTime] = useState("23:59");
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [itemSearch, setItemSearch] = useState("");
  const [availableItems, setAvailableItems] = useState<Array<{ itemId: string; itemName: string }>>([]);

  const [selectedTypes, setSelectedTypes] = useState<TransactionType[]>(["Selling", "Buying", "Expense"]);
  const [selectedPaymentMethods, setSelectedPaymentMethods] = useState<PaymentMethod[]>([]);

  const [reportRows, setReportRows] = useState<ReportRow[]>([]);
  const [filteredRows, setFilteredRows] = useState<ReportRow[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);

  const [viewMode, setViewMode] = useState<"transaction" | "item" | "category" | "payment">("transaction");
  const [activeTab, setActiveTab] = useState("dashboard");
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [selectedExportFormat, setSelectedExportFormat] = useState<"pdf-category" | "pdf-transaction" | "pdf-waste" | "csv-transaction" | "csv-item" | "csv-category" | "csv-payment">("pdf-category");

  const paymentMethods: PaymentMethod[] = ["Cash", "Card", "QR", "Cheque", "Credit", "Bank Transfer"];

  useEffect(() => {
    loadAvailableItems();
  }, []);

  const salesTrendData = useMemo(() => {
    const grouped = filteredRows.reduce((acc, row) => {
      const date = format(new Date(row.dateTimeISO), 'yyyy-MM-dd');
      if (!acc[date]) acc[date] = { date, sales: 0, profit: 0, count: 0 };

      if (row.type === 'Selling') {
        acc[date].sales += row.lineTotal;
        acc[date].count += 1;
        // Approximate profit calculation if buying price is available
        const buyPrice = row.itemBuyingPrice || 0;
        const sellPrice = row.unitPriceOrCost || 0;
        const qty = row.qty || 0;
        if (buyPrice > 0) {
          acc[date].profit += (sellPrice - buyPrice) * qty;
        }
      }
      return acc;
    }, {} as Record<string, any>);

    return Object.values(grouped).sort((a: any, b: any) => a.date.localeCompare(b.date));
  }, [filteredRows]);

  const categoryPieData = useMemo(() => {
    const cats = groupByCategory(filteredRows);
    const sorted = cats.sort((a, b) => b.soldAmount - a.soldAmount);
    if (sorted.length <= 6) return sorted;

    const top5 = sorted.slice(0, 5);
    const others = sorted.slice(5).reduce((acc, curr) => {
      acc.soldAmount += curr.soldAmount;
      return acc;
    }, { categoryName: 'Others', soldAmount: 0 } as any);

    return [...top5, others];
  }, [filteredRows]);

  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d'];

  useEffect(() => {
    if (searchQuery.trim() === "") {
      setFilteredRows(reportRows);
    } else {
      const query = searchQuery.toLowerCase();
      setFilteredRows(
        reportRows.filter(
          row =>
            row.code.toLowerCase().includes(query) ||
            row.itemName?.toLowerCase().includes(query)
        )
      );
    }
  }, [searchQuery, reportRows]);

  const loadAvailableItems = async () => {
    try {
      const items = await searchItems("");
      setAvailableItems(items.map(i => ({ itemId: i.item_id, itemName: i.item_name })));
    } catch (error) {
      console.error("Failed to load items", error);
    }
  };

  const handleGetRecords = async () => {
    setLoading(true);
    try {
      const startISO = new Date(startDate.setHours(parseInt(startTime.split(":")[0]), parseInt(startTime.split(":")[1]))).toISOString();
      const endISO = new Date(endDate.setHours(parseInt(endTime.split(":")[0]), parseInt(endTime.split(":")[1]))).toISOString();

      const result = await fetchReportRows({
        startISO,
        endISO,
        itemIds: selectedItems.length > 0 ? selectedItems : undefined,
        types: selectedTypes.length > 0 ? selectedTypes : undefined,
        paymentMethods: selectedPaymentMethods.length > 0 ? selectedPaymentMethods : undefined,
      });

      setReportRows(result.rows);
      setLastRefreshed(new Date());
      toast({ title: "Records loaded", description: `Found ${result.rows.length} transactions` });
    } catch (error) {
      toast({ title: "Error", description: "Failed to load records", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleTodaysPDF = async () => {
    // Get today's date range in local timezone
    const today = new Date();
    const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0, 0);
    const endOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59, 999);

    setLoading(true);
    try {
      // Don't apply any filters for quick PDF - get ALL today's data
      const result = await fetchReportRows({
        startISO: startOfDay.toISOString(),
        endISO: endOfDay.toISOString(),
      });

      console.log(`📊 Today's report: Retrieved ${result.rows.length} rows`);
      console.log(`   Date range: ${startOfDay.toISOString()} to ${endOfDay.toISOString()}`);
      generatePDF(result.rows, `Today's Report - ${format(today, "yyyy-MM-dd HH:mm")}`);
      toast({ title: "PDF Generated", description: `Today's report has been created (${result.rows.length} transactions)` });
    } catch (error) {
      console.error('Failed to generate today\'s PDF:', error);
      toast({ title: "Error", description: "Failed to generate PDF", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const generatePDF = (rows: ReportRow[], title: string) => {
    const doc = new jsPDF();
    let yPos = 20;

    // ========== 1) REPORT METADATA HEADER ==========
    doc.setFillColor(41, 128, 185);
    doc.rect(0, 0, 210, 50, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(26);
    doc.setFont(undefined, 'bold');
    doc.text(companyName, 105, 20, { align: "center" });

    doc.setFontSize(14);
    doc.text("Category-Wise Business Report", 105, 30, { align: "center" });

    // Metadata info
    doc.setFontSize(9);
    doc.setFont(undefined, 'normal');
    const now = new Date();
    doc.text(`Date: ${format(now, "yyyy-MM-dd")}`, 20, 40);
    doc.text(`Generated At: ${format(now, "HH:mm")}`, 105, 40, { align: "center" });
    doc.text(`Prepared By: System`, 190, 40, { align: "right" });

    yPos = 60;

    // ========== 2) SUMMARY (ALL CATEGORIES) ==========
    const totals = calculateTotals(rows);

    doc.setTextColor(0, 0, 0);
    doc.setFillColor(76, 175, 80);
    doc.rect(14, yPos, 182, 10, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont(undefined, 'bold');
    doc.text("FINANCIAL SUMMARY", 20, yPos + 7);

    yPos += 15;
    doc.setTextColor(0, 0, 0);
    doc.setFillColor(245, 245, 245);
    doc.rect(14, yPos, 182, 48, 'F');

    doc.setFontSize(10);
    doc.setFont(undefined, 'normal');
    doc.text(`Total Sales:`, 20, yPos + 8);
    doc.setFont(undefined, 'bold');
    doc.text(`Rs. ${totals.totalSell.toFixed(2)}`, 190, yPos + 8, { align: "right" });

    doc.setFont(undefined, 'normal');
    doc.text(`Total Purchases:`, 20, yPos + 16);
    doc.setFont(undefined, 'bold');
    doc.text(`Rs. ${totals.totalBuy.toFixed(2)}`, 190, yPos + 16, { align: "right" });

    doc.setFont(undefined, 'normal');
    doc.text(`Total Expenses:`, 20, yPos + 24);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(220, 38, 38); // Red color for expenses
    doc.text(`Rs. ${totals.totalExpenses.toFixed(2)}`, 190, yPos + 24, { align: "right" });
    doc.setTextColor(0, 0, 0); // Reset to black

    doc.setFont(undefined, 'normal');
    doc.text(`Total Waste (Inventory Loss):`, 20, yPos + 32);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(255, 87, 34); // Orange color for waste
    doc.text(`Rs. ${totals.totalWaste.toFixed(2)}`, 190, yPos + 32, { align: "right" });
    doc.setTextColor(0, 0, 0); // Reset to black

    doc.setFont(undefined, 'normal');
    doc.text(`Gross Profit:`, 20, yPos + 40);
    doc.setFont(undefined, 'bold');
    const profitColor = totals.grossProfit >= 0 ? [76, 175, 80] : [244, 67, 54];
    doc.setTextColor(profitColor[0], profitColor[1], profitColor[2]);
    doc.text(`Rs. ${totals.grossProfit.toFixed(2)}`, 190, yPos + 40, { align: "right" });
    doc.setTextColor(0, 0, 0); // Reset to black

    yPos += 55;

    // ========== 3) CATEGORIES (repeat for each category) ==========
    const itemGroups = groupByItem(rows);
    const categoryGroups = groupByCategory(rows);

    // Sort categories by profit (descending)
    const sortedCategories = categoryGroups.sort((a, b) =>
      b.profit - a.profit
    );

    doc.setTextColor(0, 0, 0);
    doc.setFillColor(255, 152, 0);
    doc.rect(14, yPos, 182, 10, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont(undefined, 'bold');
    doc.text("CATEGORY-WISE BREAKDOWN", 20, yPos + 7);

    yPos += 15;

    sortedCategories.forEach((category, index) => {
      // Check if we need a new page
      if (yPos > 220) {
        doc.addPage();
        yPos = 20;
      }

      // ========== Category Header ==========
      doc.setTextColor(255, 255, 255);
      doc.setFillColor(41, 128, 185); // Blue background
      doc.rect(14, yPos, 182, 10, 'F');
      doc.setFontSize(12);
      doc.setFont(undefined, 'bold');
      doc.text(`Type: ${category.categoryName}`, 20, yPos + 7);

      yPos += 12;

      // ========== Category Summary Table ==========
      // Use the correctly calculated profit from groupByCategory
      const categoryProfit = category.profit ?? 0;
      const wasteAmount = category.wasteAmount ?? 0;
      const categoryReturns = 0; // Can be filtered from transaction notes

      const categorySummaryData = [[
        category.soldQty.toString(),
        category.soldAmount.toFixed(2),
        category.boughtQty.toString(),
        category.boughtAmount.toFixed(2),
        categoryReturns.toFixed(2),
        wasteAmount.toFixed(2),
        categoryProfit.toFixed(2)
      ]];

      autoTable(doc, {
        startY: yPos,
        head: [["Sell Qty", "Sell Amt (Rs.)", "Buy Qty", "Buy Amt (Rs.)", "Returns (Rs.)", "Waste (Rs.)", "Type Profit (Rs.)"]],
        body: categorySummaryData,
        styles: {
          fontSize: 10,
          cellPadding: 3,
          halign: 'center',
          textColor: [0, 0, 0],
          lineColor: [0, 0, 0],
          lineWidth: 0.3
        },
        headStyles: {
          fillColor: [52, 73, 94], // Dark blue-gray
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 9,
          halign: 'center'
        },
        bodyStyles: {
          fillColor: [236, 240, 241], // Light gray
          fontStyle: 'bold',
          fontSize: 10
        },
        theme: 'grid',
        margin: { left: 14, right: 14 }
      });

      yPos = (doc as any).lastAutoTable.finalY + 6;

      // ========== Items in this Category Table ==========
      const categoryItems = itemGroups.filter(item => {
        const itemRow = rows.find(r => r.itemName === item.itemName);
        const itemCategory = itemRow?.categoryName || "Uncategorized";
        return itemCategory === category.categoryName;
      });

      if (categoryItems.length > 0) {
        const itemTableData = categoryItems.map(item => [
          item.itemName,
          item.soldQty.toString(),
          item.soldAmount.toFixed(2),
          item.boughtQty.toString(),
          item.boughtAmount.toFixed(2),
          '0.00', // Returns
          (item.wasteAmount ?? 0).toFixed(2), // Waste amount
          (item.profit ?? 0).toFixed(2) // Use correctly calculated profit from groupByItem
        ]);

        // Add subtotal row
        const subtotalRow = [
          'Subtotal',
          category.soldQty.toString(),
          category.soldAmount.toFixed(2),
          category.boughtQty.toString(),
          category.boughtAmount.toFixed(2),
          '0.00',
          wasteAmount.toFixed(2),
          categoryProfit.toFixed(2)
        ];
        itemTableData.push(subtotalRow);

        autoTable(doc, {
          startY: yPos,
          head: [["Item", "Sell\nQty", "Sell Amt\n(Rs.)", "Buy\nQty", "Buy Amt\n(Rs.)", "Returns\n(Rs.)", "Waste\n(Rs.)", "Profit\n(Rs.)"]],
          body: itemTableData,
          styles: {
            fontSize: 9,
            cellPadding: 2.5,
            halign: 'right',
            textColor: [0, 0, 0],
            lineColor: [0, 0, 0],
            lineWidth: 0.3
          },
          columnStyles: {
            0: { halign: 'left', fontStyle: 'normal' } // Item name left-aligned
          },
          headStyles: {
            fillColor: [149, 165, 166], // Medium gray
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            fontSize: 9,
            halign: 'center'
          },
          alternateRowStyles: {
            fillColor: [255, 255, 255] // White
          },
          bodyStyles: {
            fillColor: [245, 245, 245] // Very light gray
          },
          theme: 'grid',
          margin: { left: 14, right: 14 },
          didParseCell: function (data) {
            // Make subtotal row bold and highlighted
            if (data.row.index === itemTableData.length - 1) {
              data.cell.styles.fontStyle = 'bold';
              data.cell.styles.fillColor = [189, 195, 199]; // Medium gray for subtotal
              data.cell.styles.textColor = [0, 0, 0];
              data.cell.styles.fontSize = 10;
            }
          }
        });

        yPos = (doc as any).lastAutoTable.finalY + 10;
      }
    });

    // Check if we need a new page for insights
    if (yPos > 200) {
      doc.addPage();
      yPos = 20;
    }

    // ========== 4) AGGREGATE INSIGHTS ==========
    doc.setFillColor(156, 39, 176);
    doc.rect(14, yPos, 182, 10, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont(undefined, 'bold');
    doc.text("AGGREGATE INSIGHTS", 20, yPos + 7);

    yPos += 15;
    doc.setTextColor(0, 0, 0);

    // Top Categories by Profit
    const topCategories = sortedCategories.slice(0, 3).map(c => c.categoryName);
    doc.setFontSize(10);
    doc.setFont(undefined, 'bold');
    doc.text("Top Categories by Profit:", 20, yPos);
    doc.setFont(undefined, 'normal');
    doc.text(topCategories.join(", ") || "N/A", 70, yPos);

    yPos += 8;

    // Top Items by Profit
    const sortedItems = itemGroups.sort((a, b) =>
      b.profit - a.profit
    );
    const topItems = sortedItems.slice(0, 3).map(i => i.itemName);
    doc.setFont(undefined, 'bold');
    doc.text("Top Items by Profit:", 20, yPos);
    doc.setFont(undefined, 'normal');
    doc.text(topItems.join(", ") || "N/A", 70, yPos);

    yPos += 8;

    // Loss-Making Items
    const lossItems = sortedItems.filter(i => i.profit < 0).slice(0, 3);
    doc.setFont(undefined, 'bold');
    doc.text("Loss-Making Items:", 20, yPos);
    doc.setFont(undefined, 'normal');
    doc.text(lossItems.map(i => i.itemName).join(", ") || "None", 70, yPos);

    yPos += 8;

    // Waste Summary
    doc.setFont(undefined, 'bold');
    doc.text("Waste Summary:", 20, yPos);
    doc.setFont(undefined, 'normal');
    doc.text(`Total Waste: Rs. ${totals.totalWaste.toFixed(2)}`, 70, yPos);

    yPos += 8;

    // Recommended Actions
    doc.setFont(undefined, 'bold');
    doc.text("Recommended Actions:", 20, yPos);
    doc.setFont(undefined, 'normal');
    yPos += 6;
    const actions = [
      "• Monitor low-performing items for pricing adjustments",
      "• Increase stock for top-selling categories",
      "• Review suppliers for loss-making items"
    ];
    actions.forEach(action => {
      doc.text(action, 22, yPos);
      yPos += 5;
    });

    // ========== FOOTER ==========
    const pageCount = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(128, 128, 128);
      doc.text(`Page ${i} of ${pageCount}`, 105, 285, { align: "center" });
      doc.text(`${companyName} - Confidential Business Report`, 105, 290, { align: "center" });
    }

    doc.save(`category-report-${format(new Date(), "yyyy-MM-dd-HHmm")}.pdf`);
  };

  const handleExportCSV = () => {
    const headers = ["Date", "Time", "Txn Code", "Type", "Payment", "Category", "Item", "Qty", "Unit", "Unit Price", "Total"];
    const csvRows = [
      headers.join(","),
      ...filteredRows.map(row =>
        [
          format(new Date(row.dateTimeISO), "yyyy-MM-dd"),
          format(new Date(row.dateTimeISO), "HH:mm"),
          row.code,
          row.type,
          row.paymentMethod || "",
          row.categoryName || "",
          row.itemName || "",
          row.qty || "",
          row.unit || "",
          (row.unitPriceOrCost || 0).toFixed(2),
          row.lineTotal.toFixed(2),
        ].join(",")
      ),
    ];

    const blob = new Blob([csvRows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `report-${format(new Date(), "yyyy-MM-dd-HHmm")}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    toast({ title: "CSV Exported", description: "Report has been downloaded" });
  };

  const handleExportItemCSV = () => {
    const itemData = groupByItem(filteredRows);
    const headers = ["Item Name", "Sold Qty", "Sold Amount (Rs.)", "Bought Qty", "Bought Amount (Rs.)", "Net Profit/Loss (Rs.)"];
    const csvRows = [
      headers.join(","),
      ...itemData.map(item =>
        [
          `"${item.itemName}"`,
          item.soldQty,
          item.soldAmount.toFixed(2),
          item.boughtQty,
          item.boughtAmount.toFixed(2),
          (item.profit ?? (item.soldAmount - item.boughtAmount)).toFixed(2)
        ].join(",")
      ),
    ];

    const blob = new Blob([csvRows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `item-report-${format(new Date(), "yyyy-MM-dd-HHmm")}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    toast({ title: "Item CSV Exported", description: "Item-wise report downloaded" });
  };

  const handleExportCategoryCSV = () => {
    const categoryData = groupByCategory(filteredRows);
    const headers = ["Category", "Transactions", "Sold Qty", "Sold Amount (Rs.)", "Bought Qty", "Bought Amount (Rs.)", "Net Profit/Loss (Rs.)"];
    const csvRows = [
      headers.join(","),
      ...categoryData.map(cat =>
        [
          `"${cat.categoryName}"`,
          cat.count,
          cat.soldQty,
          cat.soldAmount.toFixed(2),
          cat.boughtQty,
          cat.boughtAmount.toFixed(2),
          (cat.profit ?? (cat.soldAmount - cat.boughtAmount)).toFixed(2)
        ].join(",")
      ),
    ];

    const blob = new Blob([csvRows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `category-report-${format(new Date(), "yyyy-MM-dd-HHmm")}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    toast({ title: "Category CSV Exported", description: "Category-wise report downloaded" });
  };

  const handleExportPaymentCSV = () => {
    const paymentData = groupByPayment(filteredRows);
    const headers = ["Payment Method", "Transaction Count", "Total Amount (Rs.)"];
    const csvRows = [
      headers.join(","),
      ...paymentData.map(item =>
        [
          `"${item.method}"`,
          item.count,
          item.amount.toFixed(2)
        ].join(",")
      ),
    ];

    const blob = new Blob([csvRows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `payment-report-${format(new Date(), "yyyy-MM-dd-HHmm")}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    toast({ title: "Payment CSV Exported", description: "Payment method report downloaded" });
  };

  const generateTransactionPDF = (rows: ReportRow[], title: string) => {
    const doc = new jsPDF();

    // Header
    doc.setFillColor(41, 128, 185);
    doc.rect(0, 0, 210, 40, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(24);
    doc.setFont(undefined, 'bold');
    doc.text(companyName, 105, 15, { align: "center" });
    doc.setFontSize(12);
    doc.text("Transaction-wise Report", 105, 25, { align: "center" });
    doc.setFontSize(9);
    const now = new Date();
    doc.text(`Generated: ${format(now, "yyyy-MM-dd HH:mm")}`, 105, 33, { align: "center" });

    // Summary
    const totals = calculateTotals(rows);
    let yPos = 50;
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(10);
    doc.setFont(undefined, 'bold');
    doc.text(`Total Transactions: ${rows.length}`, 20, yPos);
    doc.text(`Total Sales: Rs. ${totals.totalSell.toFixed(2)}`, 20, yPos + 6);
    doc.text(`Total Purchases: Rs. ${totals.totalBuy.toFixed(2)}`, 20, yPos + 12);
    doc.text(`Total Expenses: Rs. ${totals.totalExpenses.toFixed(2)}`, 20, yPos + 18);
    doc.text(`Total Waste: Rs. ${totals.totalWaste.toFixed(2)}`, 20, yPos + 24);
    doc.text(`Gross Profit: Rs. ${totals.grossProfit.toFixed(2)}`, 20, yPos + 30);

    yPos += 40;

    // Separate transactions by type
    const sellingRows = rows.filter(r => r.type === "Selling");
    const buyingRows = rows.filter(r => r.type === "Buying");
    const expenseRows = rows.filter(r => r.type === "Expense");

    // SELLING TRANSACTIONS
    if (sellingRows.length > 0) {
      doc.setFillColor(34, 197, 94); // Green
      doc.rect(14, yPos, 182, 10, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(12);
      doc.setFont(undefined, 'bold');
      doc.text(`SELLING TRANSACTIONS (${sellingRows.length})`, 20, yPos + 7);

      yPos += 15;

      const sellingData = sellingRows.map(row => [
        format(new Date(row.dateTimeISO), "yyyy-MM-dd"),
        format(new Date(row.dateTimeISO), "HH:mm"),
        row.code,
        row.paymentMethod || "-",
        row.categoryName || "-",
        row.itemName || "-",
        (row.qty || 0).toString(),
        row.lineTotal.toFixed(2)
      ]);

      autoTable(doc, {
        startY: yPos,
        head: [["Date", "Time", "Code", "Payment", "Category", "Item", "Qty", "Total (Rs.)"]],
        body: sellingData,
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: [34, 197, 94], textColor: [255, 255, 255], fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [240, 253, 244] },
        theme: 'grid',
        margin: { left: 10, right: 10 }
      });

      yPos = (doc as any).lastAutoTable.finalY + 10;
    }

    // BUYING TRANSACTIONS
    if (buyingRows.length > 0) {
      // Check if we need a new page
      if (yPos > 240) {
        doc.addPage();
        yPos = 20;
      }

      doc.setFillColor(239, 68, 68); // Red
      doc.rect(14, yPos, 182, 10, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(12);
      doc.setFont(undefined, 'bold');
      doc.text(`BUYING TRANSACTIONS (${buyingRows.length})`, 20, yPos + 7);

      yPos += 15;

      const buyingData = buyingRows.map(row => [
        format(new Date(row.dateTimeISO), "yyyy-MM-dd"),
        format(new Date(row.dateTimeISO), "HH:mm"),
        row.code,
        row.paymentMethod || "-",
        row.categoryName || "-",
        row.itemName || "-",
        (row.qty || 0).toString(),
        row.lineTotal.toFixed(2)
      ]);

      autoTable(doc, {
        startY: yPos,
        head: [["Date", "Time", "Code", "Payment", "Category", "Item", "Qty", "Total (Rs.)"]],
        body: buyingData,
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: [239, 68, 68], textColor: [255, 255, 255], fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [254, 242, 242] },
        theme: 'grid',
        margin: { left: 10, right: 10 }
      });

      yPos = (doc as any).lastAutoTable.finalY + 10;
    }

    // EXPENSE TRANSACTIONS
    if (expenseRows.length > 0) {
      // Check if we need a new page
      if (yPos > 240) {
        doc.addPage();
        yPos = 20;
      }

      doc.setFillColor(249, 115, 22); // Orange
      doc.rect(14, yPos, 182, 10, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(12);
      doc.setFont(undefined, 'bold');
      doc.text(`EXPENSE TRANSACTIONS (${expenseRows.length})`, 20, yPos + 7);

      yPos += 15;

      const expenseData = expenseRows.map(row => [
        format(new Date(row.dateTimeISO), "yyyy-MM-dd"),
        format(new Date(row.dateTimeISO), "HH:mm"),
        row.code,
        row.paymentMethod || "-",
        row.categoryName || "-",
        row.itemName || "-",
        (row.qty || 0).toString(),
        row.lineTotal.toFixed(2)
      ]);

      autoTable(doc, {
        startY: yPos,
        head: [["Date", "Time", "Code", "Payment", "Category", "Item", "Qty", "Total (Rs.)"]],
        body: expenseData,
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: [249, 115, 22], textColor: [255, 255, 255], fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [255, 247, 237] },
        theme: 'grid',
        margin: { left: 10, right: 10 }
      });
    }

    // Footer
    const pageCount = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(128, 128, 128);
      doc.text(`Page ${i} of ${pageCount}`, 105, 285, { align: "center" });
    }

    doc.save(`transaction-report-${format(new Date(), "yyyy-MM-dd-HHmm")}.pdf`);
  };

  const generateWastePDF = (rows: ReportRow[], title: string) => {
    const doc = new jsPDF();

    // Header
    doc.setFillColor(249, 115, 22); // Orange for waste
    doc.rect(0, 0, 210, 35, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text(companyName, 105, 15, { align: "center" });
    doc.setFontSize(14);
    doc.text("Waste / Loss Analysis Report", 105, 25, { align: "center" });

    // Period info
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.text(title, 105, 32, { align: "center" });

    // Filter waste transactions only
    const wasteRows = rows.filter(r =>
      r.type === "Expense" && (r.notes?.includes("Inventory Loss") || r.code?.startsWith("LOSS-"))
    );

    if (wasteRows.length === 0) {
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(12);
      doc.text("No waste/loss transactions found for this period.", 105, 60, { align: "center" });
      doc.save(`waste-report-${format(new Date(), "yyyy-MM-dd-HHmm")}.pdf`);
      return;
    }

    // Calculate totals
    const totalWasteQty = wasteRows.reduce((sum, r) => sum + (r.qty || 0), 0);
    const totalWasteAmount = wasteRows.reduce((sum, r) => sum + (r.lineTotal || 0), 0);

    // Summary Section
    let yPos = 45;
    doc.setFillColor(254, 243, 199); // Light orange background
    doc.rect(10, yPos, 190, 25, 'F');

    doc.setTextColor(0, 0, 0);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text("Period Summary", 15, yPos + 7);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Total Waste Transactions: ${wasteRows.length}`, 15, yPos + 14);
    doc.text(`Total Waste Quantity: ${totalWasteQty.toFixed(2)}`, 15, yPos + 20);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(220, 38, 38); // Red for amount
    doc.text(`Total Waste Amount: Rs. ${totalWasteAmount.toFixed(2)}`, 120, yPos + 17, { align: 'left' });

    yPos += 32;

    // Group waste by category
    const wasteByCategory = wasteRows.reduce((acc, row) => {
      const category = row.categoryName || "Uncategorized";
      if (!acc[category]) {
        acc[category] = [];
      }
      acc[category].push(row);
      return acc;
    }, {} as Record<string, ReportRow[]>);

    // Sort categories by total waste amount (descending)
    const sortedCategories = Object.entries(wasteByCategory).sort(
      ([, aRows], [, bRows]) => {
        const aTotal = aRows.reduce((sum, r) => sum + (r.lineTotal || 0), 0);
        const bTotal = bRows.reduce((sum, r) => sum + (r.lineTotal || 0), 0);
        return bTotal - aTotal;
      }
    );

    // Generate tables for each category
    sortedCategories.forEach(([categoryName, categoryRows], index) => {
      // Check if we need a new page
      if (yPos > 240) {
        doc.addPage();
        yPos = 20;
      }

      // Category header
      doc.setFillColor(249, 115, 22); // Orange
      doc.rect(10, yPos, 190, 8, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text(categoryName, 15, yPos + 5.5);

      // Category totals
      const categoryQty = categoryRows.reduce((sum, r) => sum + (r.qty || 0), 0);
      const categoryAmount = categoryRows.reduce((sum, r) => sum + (r.lineTotal || 0), 0);
      doc.text(`Qty: ${categoryQty.toFixed(2)} | Amount: Rs. ${categoryAmount.toFixed(2)}`, 195, yPos + 5.5, { align: 'right' });

      yPos += 10;

      // Prepare table data - group by item
      const itemMap = categoryRows.reduce((acc, row) => {
        const itemName = row.itemName || "Unknown Item";
        if (!acc[itemName]) {
          acc[itemName] = { qty: 0, amount: 0, dates: [] as string[] };
        }
        acc[itemName].qty += row.qty || 0;
        acc[itemName].amount += row.lineTotal || 0;
        acc[itemName].dates.push(format(new Date(row.dateTimeISO), "dd/MM/yy"));
        return acc;
      }, {} as Record<string, { qty: number; amount: number; dates: string[] }>);

      const tableData = Object.entries(itemMap)
        .sort(([, a], [, b]) => b.amount - a.amount) // Sort by amount descending
        .map(([itemName, data]) => [
          itemName,
          data.qty.toFixed(2),
          `Rs. ${data.amount.toFixed(2)}`,
          data.dates.join(", ")
        ]);

      // Add totals row
      tableData.push([
        { content: "Category Total", styles: { fontStyle: 'bold', fillColor: [254, 243, 199] } } as any,
        { content: categoryQty.toFixed(2), styles: { fontStyle: 'bold', fillColor: [254, 243, 199] } } as any,
        { content: `Rs. ${categoryAmount.toFixed(2)}`, styles: { fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [220, 38, 38] } } as any,
        { content: "", styles: { fillColor: [254, 243, 199] } } as any
      ]);

      autoTable(doc, {
        startY: yPos,
        head: [["Item Name", "Waste Qty", "Waste Amount", "Dates"]],
        body: tableData,
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: [251, 146, 60], textColor: [255, 255, 255], fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [255, 247, 237] },
        theme: 'grid',
        margin: { left: 10, right: 10 },
        columnStyles: {
          0: { cellWidth: 70 },
          1: { cellWidth: 30, halign: 'right' },
          2: { cellWidth: 35, halign: 'right' },
          3: { cellWidth: 55, fontSize: 7 }
        }
      });

      yPos = (doc as any).lastAutoTable.finalY + 8;
    });

    // Grand Total Section
    if (yPos > 250) {
      doc.addPage();
      yPos = 20;
    }

    doc.setFillColor(220, 38, 38); // Red for grand total
    doc.rect(10, yPos, 190, 12, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text("GRAND TOTAL WASTE", 15, yPos + 8);
    doc.text(`Qty: ${totalWasteQty.toFixed(2)} | Amount: Rs. ${totalWasteAmount.toFixed(2)}`, 195, yPos + 8, { align: 'right' });

    // Footer with page numbers
    const pageCount = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(128, 128, 128);
      doc.text(`Waste Report | Page ${i} of ${pageCount} | Generated: ${format(new Date(), "dd/MM/yyyy HH:mm")}`, 105, 285, { align: "center" });
    }

    doc.save(`waste-report-${format(new Date(), "yyyy-MM-dd-HHmm")}.pdf`);
  };

  const handleDownloadReport = () => {
    if (filteredRows.length === 0) {
      toast({ title: "No Data", description: "Please load records first", variant: "destructive" });
      return;
    }

    switch (selectedExportFormat) {
      case "pdf-category":
        generatePDF(filteredRows, `Category Report - ${format(new Date(), "yyyy-MM-dd HH:mm")}`);
        toast({ title: "PDF Generated", description: "Category-wise report downloaded" });
        break;
      case "pdf-transaction":
        generateTransactionPDF(filteredRows, `Transaction Report - ${format(new Date(), "yyyy-MM-dd HH:mm")}`);
        toast({ title: "PDF Generated", description: "Transaction-wise report downloaded" });
        break;
      case "pdf-waste":
        generateWastePDF(filteredRows, `Period: ${format(startDate, "dd/MM/yyyy")} ${startTime} - ${format(endDate, "dd/MM/yyyy")} ${endTime}`);
        toast({ title: "PDF Generated", description: "Waste/Loss analysis report downloaded" });
        break;
      case "csv-transaction":
        handleExportCSV();
        break;
      case "csv-item":
        handleExportItemCSV();
        break;
      case "csv-category":
        handleExportCategoryCSV();
        break;
      case "csv-payment":
        handleExportPaymentCSV();
        break;
    }

    setExportDialogOpen(false);
  };

  const handleReset = () => {
    setStartDate(new Date());
    setEndDate(new Date());
    setStartTime("00:00");
    setEndTime("23:59");
    setSelectedItems([]);
    setSelectedTypes(["Selling", "Buying", "Expense"]);
    setSelectedPaymentMethods([]);
    setReportRows([]);
    setSearchQuery("");
  };



  const totals = calculateTotals(filteredRows);



  const handleSetToday = () => {
    const today = new Date();
    setStartDate(today);
    setEndDate(today);
    setStartTime("00:00");
    setEndTime("23:59");
    toast({ title: "Date Set", description: "Date range set to today" });
  };

  return (
    <div className={cn("min-h-screen pb-10 transition-all duration-300",
      theme === 'black' ? "bg-slate-950 text-slate-100" : "bg-gray-50 text-gray-900"
    )}>
      <PageHeaderWithNotifications title="Reports & Analytics" />

      <main className="container mx-auto p-4 space-y-6">
        <ReportFilters
          startDate={startDate} setStartDate={setStartDate}
          endDate={endDate} setEndDate={setEndDate}
          startTime={startTime} setStartTime={setStartTime}
          endTime={endTime} setEndTime={setEndTime}
          selectedTypes={selectedTypes} setSelectedTypes={setSelectedTypes}
          selectedPaymentMethods={selectedPaymentMethods} setSelectedPaymentMethods={setSelectedPaymentMethods}
          handleSetToday={handleSetToday}
          handleGetRecords={handleGetRecords}
          loading={loading}
          exportDialogOpen={exportDialogOpen} setExportDialogOpen={setExportDialogOpen}
          selectedExportFormat={selectedExportFormat} setSelectedExportFormat={setSelectedExportFormat}
          handleDownloadReport={handleDownloadReport}
          handleTodaysPDF={handleTodaysPDF}
          handleReset={handleReset}
          lastRefreshed={lastRefreshed}
        />

        <Tabs defaultValue="dashboard" className="w-full" onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-5 mb-4">
            <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
            <TabsTrigger value="transactions">Transactions</TabsTrigger>
            <TabsTrigger value="inventory">Items & Categories</TabsTrigger>
            <TabsTrigger value="employee">Employee Performance</TabsTrigger>
            <TabsTrigger value="profit">Profit & Loss</TabsTrigger>
          </TabsList>

          <TabsContent value="dashboard" className="space-y-6">
            {/* Financial Summary Cards */}
            {filteredRows.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                <Card className="p-4 border-border bg-card shadow-sm">
                  <div className="text-sm font-semibold uppercase tracking-wider mb-1 text-muted-foreground">Total Sales</div>
                  <div className="text-2xl font-black text-foreground">{formatCurrency(totals.totalSell)}</div>
                </Card>

                <Card className="p-4 border-border bg-card shadow-sm">
                  <div className="text-sm font-semibold uppercase tracking-wider mb-1 text-muted-foreground">Total Purchases</div>
                  <div className="text-2xl font-black text-foreground">{formatCurrency(totals.totalBuy)}</div>
                </Card>

                <Card className="p-4 border-border bg-card shadow-sm">
                  <div className="text-sm font-semibold uppercase tracking-wider mb-1 text-muted-foreground">Total Expenses</div>
                  <div className="text-2xl font-black text-foreground">{formatCurrency(totals.totalExpenses)}</div>
                </Card>

                <Card className="p-4 border-border bg-card shadow-sm">
                  <div className="text-sm font-semibold uppercase tracking-wider mb-1 text-muted-foreground">Total Waste</div>
                  <div className="text-2xl font-black text-foreground">{formatCurrency(totals.totalWaste)}</div>
                </Card>

                <Card className={cn("p-4 border-border shadow-sm",
                  totals.grossProfit >= 0 ? "bg-green-500/10 dark:bg-green-900/20" : "bg-red-500/10 dark:bg-red-900/20")}>
                  <div className="text-sm font-semibold uppercase tracking-wider mb-1 text-muted-foreground">Gross Profit</div>
                  <div className={cn("text-2xl font-black", totals.grossProfit >= 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400")}>
                    {formatCurrency(totals.grossProfit)}
                  </div>
                </Card>
              </div>
            ) : (
              <div className="p-8 text-center text-muted-foreground bg-muted/40 rounded-lg border border-border">
                No data loaded. Change filters and click "Get Records".
              </div>
            )}

            {/* Charts Section */}
            {filteredRows.length > 0 && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Sales Trend */}
                <Card className="shadow-md">
                  <CardHeader>
                    <CardTitle>Sales & Profit Trend</CardTitle>
                  </CardHeader>
                  <CardContent className="h-[350px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={salesTrendData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                        <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} />
                        <RechartsTooltip
                          formatter={(value) => formatCurrency(Number(value))}
                          labelStyle={{ color: 'black' }}
                        />
                        <Legend />
                        <Bar dataKey="sales" fill="#3b82f6" name="Sales Revenue" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="profit" fill="#10b981" name="Est. Profit" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>

                {/* Category Pie */}
                <Card className="shadow-md">
                  <CardHeader>
                    <CardTitle>Sales by Category</CardTitle>
                  </CardHeader>
                  <CardContent className="h-[350px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={categoryPieData}
                          cx="50%"
                          cy="50%"
                          labelLine={false}
                          label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                          outerRadius={120}
                          fill="#8884d8"
                          dataKey="soldAmount"
                        >
                          {categoryPieData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <RechartsTooltip formatter={(value) => formatCurrency(Number(value))} />
                      </PieChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </div>
            )}
          </TabsContent>

          <TabsContent value="transactions" className="space-y-4">
            <Card className="border-none shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle>Transaction Report</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Search & Results */}
                {reportRows.length > 0 ? (
                  <Card className="border-border shadow-sm bg-card">
                    <CardHeader className="border-b border-border bg-muted/40 pb-4">
                      {/* Header content from original file */}
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-xl font-bold flex items-center gap-2">
                          📋 DETAILED RECORDS <span className="text-muted-foreground text-sm font-normal">({filteredRows.length} records found)</span>
                        </CardTitle>
                        <div className="flex items-center gap-2">
                          <div className="relative">
                            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                            <Input
                              placeholder="Search by code or item..."
                              value={searchQuery}
                              onChange={(e) => setSearchQuery(e.target.value)}
                              className="pl-8 w-64 bg-background"
                            />
                          </div>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="p-6">
                      <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as any)}>
                        {/* ... tabs list ... */}
                        <TabsList className="grid w-full grid-cols-4 h-12 bg-muted/50 mb-6 p-1">
                          <TabsTrigger value="transaction" className="text-sm font-semibold">📝 BY TRANSACTION</TabsTrigger>
                          <TabsTrigger value="item" className="text-sm font-semibold">📦 BY ITEM</TabsTrigger>
                          <TabsTrigger value="category" className="text-sm font-semibold">🏷️ BY CATEGORY</TabsTrigger>
                          <TabsTrigger value="payment" className="text-sm font-semibold">💳 BY PAYMENT</TabsTrigger>
                        </TabsList>

                        {/* 
                            This replacement is too risky to include all table logic inline again.
                            I will assume the original logic is inside the `TabsContent` for transaction.
                            
                            Actually, the prompt allows `multi_replace` to replace chunks.
                            I can target `TabsContent value="transactions"` specificly.
                         */}
                        <TabsContent value="transaction" className="mt-6">
                          {/* Category Header */}
                          <div className="bg-muted p-3 rounded-t-lg border border-border border-b-0">
                            <h3 className="text-lg font-bold flex items-center gap-2 text-foreground">
                              🧾 Transaction-wise Report
                            </h3>
                            <p className="text-xs text-muted-foreground mt-0.5">Detailed breakdown of all transactions</p>
                          </div>
                          <div className="border border-border border-t-0 rounded-b-lg">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Date</TableHead>
                                  <TableHead>Time</TableHead>
                                  <TableHead>Code</TableHead>
                                  <TableHead>Type</TableHead>
                                  <TableHead>Payment</TableHead>
                                  <TableHead>Category</TableHead>
                                  <TableHead>Item</TableHead>
                                  <TableHead className="text-right">Qty</TableHead>
                                  <TableHead>Unit</TableHead>
                                  <TableHead className="text-right">Unit Price</TableHead>
                                  <TableHead className="text-right">Total</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {filteredRows.map(row => (
                                  <TableRow key={row.id}>
                                    <TableCell>{format(new Date(row.dateTimeISO), "yyyy-MM-dd")}</TableCell>
                                    <TableCell>{format(new Date(row.dateTimeISO), "HH:mm")}</TableCell>
                                    <TableCell className="font-mono">{row.code}</TableCell>
                                    <TableCell>
                                      <Badge variant={row.type === "Selling" ? "default" : "destructive"}>{row.type}</Badge>
                                    </TableCell>
                                    <TableCell>{row.paymentMethod || "-"}</TableCell>
                                    <TableCell>
                                      {row.categoryName ? (
                                        <Badge variant="secondary" className="text-xs">{row.categoryName}</Badge>
                                      ) : "-"}
                                    </TableCell>
                                    <TableCell>{row.itemName || "-"}</TableCell>
                                    <TableCell className="text-right">{row.qty || "-"}</TableCell>
                                    <TableCell>{row.unit || "-"}</TableCell>
                                    <TableCell className="text-right">{formatCurrency(row.unitPriceOrCost || 0)}</TableCell>
                                    <TableCell className={cn("text-right font-medium", getTypeColor(row.type))}>
                                      {formatCurrency(row.lineTotal)}
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        </TabsContent>

                        <TabsContent value="item" className="mt-6">
                          {/* Category Header */}
                          <div className="bg-muted p-3 rounded-t-lg border border-border border-b-0">
                            <h3 className="text-lg font-bold flex items-center gap-2 text-foreground">
                              📊 Item-wise Analysis
                            </h3>
                            <p className="text-xs text-muted-foreground mt-0.5">Product performance and inventory movement</p>
                          </div>
                          <div className="border border-border border-t-0 rounded-b-lg">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Item</TableHead>
                                  <TableHead className="text-right">Sold Qty</TableHead>
                                  <TableHead className="text-right">Sold Amount</TableHead>
                                  <TableHead className="text-right">Bought Qty</TableHead>
                                  <TableHead className="text-right">Bought Amount</TableHead>
                                  <TableHead className="text-right">Waste Qty</TableHead>
                                  <TableHead className="text-right">Waste Amount</TableHead>
                                  <TableHead className="text-right">Net Profit</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {groupByItem(filteredRows).map((item, idx) => (
                                  <TableRow key={idx}>
                                    <TableCell className="font-medium">{item.itemName}</TableCell>
                                    <TableCell className="text-right">{item.soldQty}</TableCell>
                                    <TableCell className="text-right text-green-600">{formatCurrency(item.soldAmount)}</TableCell>
                                    <TableCell className="text-right">{item.boughtQty}</TableCell>
                                    <TableCell className="text-right text-red-600">{formatCurrency(item.boughtAmount)}</TableCell>
                                    <TableCell className="text-right">{item.wasteQty || 0}</TableCell>
                                    <TableCell className="text-right text-orange-600">{formatCurrency(item.wasteAmount)}</TableCell>
                                    <TableCell className="text-right font-semibold text-blue-600">{formatCurrency(item.profit)}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        </TabsContent>

                        <TabsContent value="category" className="mt-6">
                          {/* Category Header */}
                          <div className="bg-muted p-3 rounded-t-lg border border-border border-b-0">
                            <h3 className="text-lg font-bold flex items-center gap-2 text-foreground">
                              🏷️ Category-wise Business Analysis
                            </h3>
                            <p className="text-xs text-muted-foreground mt-0.5">Performance metrics grouped by product and expense categories</p>
                          </div>
                          <div className="border border-border border-t-0 rounded-b-lg">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Category</TableHead>
                                  <TableHead className="text-right">Transactions</TableHead>
                                  <TableHead className="text-right">Sold Qty</TableHead>
                                  <TableHead className="text-right">Sold Amount</TableHead>
                                  <TableHead className="text-right">Bought Qty</TableHead>
                                  <TableHead className="text-right">Bought Amount</TableHead>
                                  <TableHead className="text-right">Waste Qty</TableHead>
                                  <TableHead className="text-right">Waste Amount</TableHead>
                                  <TableHead className="text-right">Net Profit/Loss</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {groupByCategory(filteredRows).map((cat, idx) => (
                                  <TableRow key={idx}>
                                    <TableCell className="font-medium">
                                      <div className="flex items-center gap-2">
                                        <Badge variant="outline" className="font-semibold">
                                          {cat.categoryName}
                                        </Badge>
                                      </div>
                                    </TableCell>
                                    <TableCell className="text-right">{cat.count}</TableCell>
                                    <TableCell className="text-right">{cat.soldQty}</TableCell>
                                    <TableCell className="text-right text-green-600 font-medium">{formatCurrency(cat.soldAmount)}</TableCell>
                                    <TableCell className="text-right">{cat.boughtQty}</TableCell>
                                    <TableCell className="text-right text-red-600 font-medium">{formatCurrency(cat.boughtAmount)}</TableCell>
                                    <TableCell className="text-right">{cat.wasteQty || 0}</TableCell>
                                    <TableCell className="text-right text-orange-600 font-medium">{formatCurrency(cat.wasteAmount)}</TableCell>
                                    <TableCell className={cn(
                                      "text-right font-bold",
                                      cat.soldAmount - cat.boughtAmount >= 0 ? "text-green-600" : "text-red-600"
                                    )}>
                                      {formatCurrency(cat.soldAmount - cat.boughtAmount)}
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        </TabsContent>

                        <TabsContent value="payment" className="mt-6">
                          {/* Category Header */}
                          <div className="bg-muted p-3 rounded-t-lg border border-border border-b-0">
                            <h3 className="text-lg font-bold flex items-center gap-2 text-foreground">
                              💰 Payment Method Breakdown
                            </h3>
                            <p className="text-xs text-muted-foreground mt-0.5">Revenue distribution by payment channels</p>
                          </div>
                          <div className="border border-border border-t-0 rounded-b-lg">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Payment Method</TableHead>
                                  <TableHead className="text-right">Count</TableHead>
                                  <TableHead className="text-right">Total Amount</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {groupByPayment(filteredRows).map((item, idx) => (
                                  <TableRow key={idx}>
                                    <TableCell className="font-medium">{item.method}</TableCell>
                                    <TableCell className="text-right">{item.count}</TableCell>
                                    <TableCell className="text-right font-medium">{formatCurrency(item.amount)}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        </TabsContent>
                      </Tabs>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="text-center py-10 text-muted-foreground">
                    No records found.
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="inventory">
            <Card><CardHeader><CardTitle>Inventory Performance</CardTitle></CardHeader><CardContent>Coming Soon</CardContent></Card>
          </TabsContent>

          <TabsContent value="employee" className="space-y-4">
            <Card className="border-none shadow-sm h-full">
              <CardHeader className="pb-3"><CardTitle>Employee Performance Report</CardTitle></CardHeader>
              <CardContent>
                {/* Category Header */}
                <div className="bg-muted p-3 rounded-t-lg border border-border border-b-0">
                  <h3 className="text-lg font-bold uppercase tracking-wide flex items-center gap-2 text-foreground">
                    👨‍💼 Cashier Performance
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">Sales performance metrics by staff member</p>
                </div>
                <div className="border border-border border-t-0 rounded-b-lg">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead className="font-bold text-foreground">Cashier Name</TableHead>
                        <TableHead className="text-right font-bold text-foreground">Total Transactions</TableHead>
                        <TableHead className="text-right font-bold text-foreground">Total Sales</TableHead>
                        <TableHead className="text-right font-bold text-foreground">Avg Ticket Value</TableHead>
                        <TableHead className="text-right font-bold text-foreground">Est. Profit</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {groupByEmployee(filteredRows).map((emp, idx) => (
                        <TableRow key={idx} className="hover:bg-muted/50 transition-colors">
                          <TableCell className="font-semibold text-lg">{emp.cashierName}</TableCell>
                          <TableCell className="text-right font-mono text-base">{emp.salesCount}</TableCell>
                          <TableCell className="text-right text-green-600 font-bold text-base dark:text-green-400">{formatCurrency(emp.salesAmount)}</TableCell>
                          <TableCell className="text-right text-blue-600 font-medium dark:text-blue-400">{formatCurrency(emp.avgTicket)}</TableCell>
                          <TableCell className="text-right text-emerald-600 font-bold dark:text-emerald-400">{formatCurrency(emp.profit)}</TableCell>
                        </TableRow>
                      ))}
                      {filteredRows.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                            No sales data found for the selected period.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="profit">
            <Card><CardHeader><CardTitle>Profit & Loss Statement</CardTitle></CardHeader><CardContent>Coming Soon</CardContent></Card>
          </TabsContent>

        </Tabs>
      </main>
      <Footer />
    </div>
  );
};

export default Reports;


