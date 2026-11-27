import { getBaseApiUrl, getAuthHeaders } from '@/config/api';

const API_BASE_URL = getBaseApiUrl();

export interface BatchDashboardResponse {
  success: boolean;
  date: string;
  stats: {
    sales: {
      today: number;
      yesterday: number;
      delta: number;
    };
    expenses: {
      today: number;
    };
    cashOut: {
      today: number;
    };
    transactions: {
      count: number;
    };
    customers: {
      count: number;
    };
    paymentMix: Record<string, number>;
    topCategories: Array<{
      category: string;
      total: number;
    }>;
    weeklyTrend: Array<{
      date: string;
      sales: number;
      orders: number;
    }>;
  };
  hourlyTrend: Array<{
    hour: number;
    amount: number;
    count: number;
  }>;
  lowStockItems: Array<any>;
  expiringBatches: Array<any>;
  negativeStockItems: Array<any>;
  pendingCheques: Array<any>;
  pendingCredits: Array<any>;
  receivableCredits: Array<any>;
  recentTransactions: Array<any>;
}

/**
 * Fetch all dashboard data in a single API call
 * This replaces multiple separate API calls with one batch request
 * 
 * Benefits:
 * - Reduced latency (1 request instead of 7+)
 * - Reduced database connections
 * - Consistent data snapshot
 * - Better performance
 */
export async function fetchDashboardBatch(date?: string): Promise<BatchDashboardResponse> {
  const token = localStorage.getItem('cafe_token');

  const dateParam = date || new Date().toISOString().split('T')[0];
  const url = `${API_BASE_URL}/api/dashboard/batch?date=${dateParam}`;

  console.log('📡 Fetching dashboard from:', url);

  const response = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    console.error('❌ Dashboard API error:', response.status, response.statusText);
    throw new Error(`Failed to fetch dashboard data: ${response.statusText}`);
  }

  const data = await response.json();

  if (!data.success) {
    console.error('❌ Dashboard API returned error:', data.error);
    throw new Error(data.error || 'Failed to fetch dashboard data');
  }

  console.log('✅ Dashboard data loaded successfully');
  return data;
}
