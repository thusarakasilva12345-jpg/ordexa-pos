import {
  DollarSign,
  ShoppingCart,
  Receipt,
  Users,
  Package,
  Wallet,
  Landmark,
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { StatCard } from "@/components/StatCard";
import CategorySalesChart from "@/components/dashboard/CategorySalesChart";
import PaymentMixChart from "@/components/dashboard/PaymentMixChart";
import LiabilityCard from "@/components/dashboard/LiabilityCard";
import SalesTrendChart from "@/components/dashboard/SalesTrendChart";
import TodaysTrendChart from "@/components/dashboard/TodaysTrendChart";
import { useTheme } from "@/contexts/ThemeContext";
import { useState, useEffect } from "react";
import { fetchDashboardBatch } from "@/lib/dashboardBatchApi";

const formatCurrency = (value: number) => `Rs. ${value.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const Index = () => {
  const { theme } = useTheme();
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    try {
      const data = await fetchDashboardBatch();
      console.log('📊 Dashboard Data Received:', data);
      console.log('📊 Stats Object:', data?.stats);
      console.log('📊 Sales Data:', data?.stats?.sales);
      console.log('📊 Today Sales:', data?.stats?.sales?.today);
      console.log('📊 Yesterday Sales:', data?.stats?.sales?.yesterday);
      console.log('📊 Transactions:', data?.stats?.transactions);
      console.log('📊 Customers:', data?.stats?.customers);
      console.log('📊 Payment Mix:', data?.stats?.paymentMix);
      console.log('📊 Top Categories:', data?.stats?.topCategories);
      console.log('📊 Hourly Trend:', data?.hourlyTrend);
      setDashboardData(data);
    } catch (error) {
      console.error("❌ Failed to load dashboard:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout notifications={[]}>
        <div className="flex items-center justify-center h-full">
          <p className="text-muted-foreground">Loading dashboard...</p>
        </div>
      </DashboardLayout>
    );
  }

  // Extract data from batch API response
  const stats = dashboardData?.stats || {};
  const yesterdaySalesTotal = stats.sales?.yesterday || 0;
  const todaySalesTotal = stats.sales?.today || 0;
  const todayTransactionCount = stats.transactions?.count || 0;
  const todayCustomerCount = stats.customers?.count || 0;
  const todayExpenses = stats.expenses?.today || 0;
  const todayCashOut = stats.cashOut?.today || 0;
  const todayPurchases = stats.purchases?.today || 0;
  const todayPurchaseCount = stats.purchases?.count || 0;
  const todayBankDeposits = stats.bankDeposits?.today || 0;
  const todayBankDepositCount = stats.bankDeposits?.count || 0;

  console.log('💰 Extracted Values:');
  console.log('  Yesterday Sales:', yesterdaySalesTotal);
  console.log('  Today Sales:', todaySalesTotal);
  console.log('  Transactions:', todayTransactionCount);
  console.log('  Customers:', todayCustomerCount);
  console.log('  Expenses:', todayExpenses);
  console.log('  Cash Out:', todayCashOut);
  console.log('  Purchases:', todayPurchases);

  // Calculate trend
  const salesTrend = stats.sales?.delta?.toFixed(1) || "0.0";
  const isTrendPositive = parseFloat(salesTrend) >= 0;

  // Prepare category sales data from topCategories
  const topCategories = stats.topCategories || [];
  const categorySales = topCategories.length > 0 ? topCategories.map((cat: any, idx: number) => ({
    name: cat.category || 'Unknown',
    sales: cat.total || 0,
    color: `hsl(var(--chart-${(idx % 5) + 1}))`
  })) : [];

  console.log('📊 Category Sales Data:', categorySales);

  // Prepare payment mix data
  const paymentMixRaw = stats.paymentMix || {};
  const paymentMix = Object.keys(paymentMixRaw).length > 0
    ? Object.entries(paymentMixRaw).map(([name, value]) => ({
      name,
      value: value as number
    }))
    : [];

  console.log('💳 Payment Mix Data:', paymentMix);

  // Prepare hourly trend data with cumulative sales
  const hourlyTrendRaw = dashboardData?.hourlyTrend || [];
  const hourlyTrendData = hourlyTrendRaw.length > 0 ? hourlyTrendRaw.map((item: any, idx: number, arr: any[]) => {
    const hour = item.hour;
    const hourLabel = hour === 0 ? '6AM' :
      hour === 12 ? '12PM' :
        hour > 12 ? `${hour - 12}PM` : `${hour}AM`;

    // Calculate cumulative sales up to this hour
    const cumulativeSales = arr
      .filter((h: any) => h.hour <= hour)
      .reduce((sum: number, h: any) => sum + (h.amount || 0), 0);

    const cumulativeTransactions = arr
      .filter((h: any) => h.hour <= hour)
      .reduce((sum: number, h: any) => sum + (h.count || 0), 0);

    return {
      time: hourLabel,
      sales: cumulativeSales,
      transactions: cumulativeTransactions
    };
  }) : [];

  console.log('⏰ Hourly Trend Data:', hourlyTrendData);

  // Prepare weekly sales trend data
  const weeklyTrendRaw = stats.weeklyTrend || [];
  const weeklyTrendData = weeklyTrendRaw.length > 0
    ? weeklyTrendRaw.map((item: any) => ({
      day: new Date(item.date).toLocaleDateString('en-US', { weekday: 'short' }),
      sales: parseFloat(item.sales),
      orders: parseInt(item.orders)
    }))
    : [];

  // Extract liability data from batch API
  const liabilityData = {
    payableCheques: {
      amount: (dashboardData?.pendingCheques || [])
        .filter((c: any) => c.type === 'Issued')
        .reduce((sum: number, c: any) => sum + (parseFloat(c.amount) || 0), 0),
      count: (dashboardData?.pendingCheques || [])
        .filter((c: any) => c.type === 'Issued')
        .length
    },
    receivableCheques: {
      amount: (dashboardData?.pendingCheques || [])
        .filter((c: any) => c.type === 'Received')
        .reduce((sum: number, c: any) => sum + (parseFloat(c.amount) || 0), 0),
      count: (dashboardData?.pendingCheques || [])
        .filter((c: any) => c.type === 'Received')
        .length
    },
    payableCredits: {
      amount: (dashboardData?.pendingCredits || [])
        .reduce((sum: number, c: any) => sum + (parseFloat(c.due_amount) || 0), 0),
      count: (dashboardData?.pendingCredits || []).length
    },
    receivableCredits: {
      amount: (dashboardData?.receivableCredits || [])
        .reduce((sum: number, c: any) => sum + (parseFloat(c.due_amount) || 0), 0),
      count: (dashboardData?.receivableCredits || []).length
    }
  };

  console.log('💰 Liability Data:', liabilityData);

  // Prepare notifications from batch API data
  const notifications: any[] = [];

  // Low Stock Items
  (dashboardData?.lowStockItems || []).forEach((item: any) => {
    notifications.push({
      id: `low-stock-${item.item_id}`,
      type: 'low-stock',
      title: 'Low Stock Alert',
      message: `${item.item_name} (${item.item_code}) is running low. Current: ${item.current_stock} ${item.unit}, Reorder: ${item.reorder_level}`,
      severity: 'warning',
      itemId: item.item_id,
      itemCode: item.item_code,
    });
  });

  // Negative Stock Items
  (dashboardData?.negativeStockItems || []).forEach((item: any) => {
    notifications.push({
      id: `negative-stock-${item.item_id}`,
      type: 'negative-stock',
      title: 'Negative Stock Alert',
      message: `${item.item_name} (${item.item_code}) has negative stock: ${item.current_stock} ${item.unit}`,
      severity: 'critical',
      itemId: item.item_id,
      itemCode: item.item_code,
    });
  });

  // Expiring Batches
  (dashboardData?.expiringBatches || []).forEach((item: any) => {
    if (item.expired_batches > 0 || item.critical_batches > 0) {
      notifications.push({
        id: `expiring-${item.item_id}`,
        type: 'expiring',
        title: 'Expiring/Expired Items',
        message: `${item.item_name} has ${item.expired_batches} expired and ${item.critical_batches} critical batches`,
        severity: item.expired_batches > 0 ? 'critical' : 'warning',
        itemId: item.item_id,
        itemCode: item.item_code,
      });
    }
  });

  // Pending Cheques
  (dashboardData?.pendingCheques || []).forEach((cheque: any) => {
    const dueDate = new Date(cheque.due_date);
    const today = new Date();
    const isOverdue = dueDate < today;

    notifications.push({
      id: `cheque-${cheque.id}`,
      type: 'cheque',
      title: isOverdue ? 'Overdue Cheque' : 'Pending Cheque',
      message: `${cheque.type} cheque #${cheque.cheque_no} - Rs. ${cheque.amount.toLocaleString()} ${isOverdue ? 'overdue' : 'due on ' + cheque.due_date}`,
      severity: isOverdue ? 'critical' : 'info',
      chequeNo: cheque.cheque_no,
      chequeType: cheque.type, // 'Issued' or 'Received'
    });
  });

  // Pending Credits (Payables)
  (dashboardData?.pendingCredits || []).forEach((credit: any) => {
    const dueDate = new Date(credit.due_date);
    const today = new Date();
    const isOverdue = dueDate < today;

    notifications.push({
      id: `payable-${credit.id}`,
      type: 'credit',
      title: isOverdue ? 'Overdue Payment' : 'Pending Payment',
      message: `Payment to ${credit.supplier_name} - Rs. ${credit.due_amount.toLocaleString()} ${isOverdue ? 'overdue' : 'due on ' + credit.due_date}`,
      severity: isOverdue ? 'critical' : 'warning',
      creditId: credit.id,
    });
  });

  // Receivable Credits
  (dashboardData?.receivableCredits || []).forEach((credit: any) => {
    const dueDate = new Date(credit.due_date);
    const today = new Date();
    const isOverdue = dueDate < today;

    notifications.push({
      id: `receivable-${credit.id}`,
      type: 'credit',
      title: isOverdue ? 'Overdue Payment from Customer' : 'Payment Due from Customer',
      message: `${credit.customer_name} owes Rs. ${credit.due_amount.toLocaleString()} ${isOverdue ? 'overdue' : 'due on ' + credit.due_date}`,
      severity: isOverdue ? 'warning' : 'info',
      creditId: credit.id,
    });
  });

  console.log('🔔 Notifications:', notifications.length, notifications);

  return (
    <DashboardLayout notifications={notifications}>
      <div className="space-y-4">
        {/* Row 1: 4 Primary Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Yesterday Closing Balance"
            value={formatCurrency(yesterdaySalesTotal)}
            icon={DollarSign}
          />
          <StatCard
            title="Today Sales"
            value={formatCurrency(todaySalesTotal)}
            icon={DollarSign}
            trend={{
              value: `${salesTrend}%`,
              isPositive: isTrendPositive,
              label: "vs yesterday"
            }}
          />
          <StatCard
            title="Transactions"
            value={todayTransactionCount.toString()}
            subtitle="Total transactions"
            icon={Receipt}
          />
          <StatCard
            title="Customers"
            value={todayCustomerCount.toString()}
            subtitle="Selling transactions"
            icon={Users}
          />
        </div>

        {/* Row 2: 4 Secondary Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Purchases"
            value={formatCurrency(todayPurchases)}
            subtitle="Buying transactions"
            icon={Package}
          />
          <StatCard
            title="Today's Expenses"
            value={formatCurrency(todayExpenses)}
            subtitle="Paid expenses"
            icon={ShoppingCart}
          />
          <StatCard
            title="Cash Out (Drawer)"
            value={formatCurrency(todayCashOut)}
            subtitle="Cash buying + expenses (excl. waste)"
            icon={Wallet}
          />
          <StatCard
            title="Bank Deposits"
            value={formatCurrency(todayBankDeposits)}
            subtitle={`${todayBankDepositCount} deposit${todayBankDepositCount !== 1 ? 's' : ''} today`}
            icon={Landmark}
          />
        </div>

        {/* Row 3: Sales Trend Chart */}
        <SalesTrendChart key={`sales-${theme}`} data={weeklyTrendData} />

        {/* Row 4: Today's Trend & Category Sales */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <TodaysTrendChart key={`todays-${theme}`} data={hourlyTrendData} />
          <CategorySalesChart key={`category-${theme}`} data={categorySales} />
        </div>

        {/* Row 5: Payment Mix & Liability */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <PaymentMixChart key={`payment-${theme}`} data={paymentMix} />
          <LiabilityCard
            payableCheques={liabilityData.payableCheques}
            payableCredits={liabilityData.payableCredits}
            receivableCheques={liabilityData.receivableCheques}
            receivableCredits={liabilityData.receivableCredits}
          />
        </div>
      </div>
    </DashboardLayout>
  );
};

export default Index;
