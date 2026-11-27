/**
 * Dashboard API Service
 * Handles all dashboard-related API calls
 */

import { getBaseApiUrl } from '@/config/api';

const API_URL = getBaseApiUrl();

export interface DashboardStats {
  date: string;
  sales: {
    today: number;
    yesterday: number;
    by_payment: Record<string, number>;
    by_category: Array<{ category: string; amount: number }>;
  };
  expenses: {
    today: number;
    buying: number;
    regular: number;
    paidCheques: number;
    paidCredits: number;
  };
  cashOut?: {
    today: number;
  };
  transactions: {
    count: number;
  };
  purchases: {
    count: number;
  };
  customers: {
    unique: number;
  };
  liabilities: {
    total: number;
    payableCheques: {
      amount: number;
      count: number;
    };
    payableCredits: {
      amount: number;
      count: number;
    };
    receivableCheques: {
      amount: number;
      count: number;
    };
    receivableCredits: {
      amount: number;
      count: number;
    };
  };
}

/**
 * Fetch dashboard statistics for a specific date
 * @param date - Date in YYYY-MM-DD format (defaults to today)
 */
export const fetchDashboardStats = async (date?: string): Promise<DashboardStats> => {
  const targetDate = date || new Date().toISOString().split('T')[0];
  const token = localStorage.getItem('cafe_token');
  
  const response = await fetch(`${API_URL}/api/dashboard/stats?date=${targetDate}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Failed to fetch dashboard stats' }));
    throw new Error(error.error || error.message || 'Failed to fetch dashboard stats');
  }

  return response.json();
};

/**
 * Fetch hourly sales trend for a specific date
 * @param date - Date in YYYY-MM-DD format (defaults to today)
 */
export const fetchHourlyTrend = async (date?: string): Promise<Array<{ date: string; sales: number }>> => {
  const targetDate = date || new Date().toISOString().split('T')[0];
  const token = localStorage.getItem('cafe_token');
  
  const response = await fetch(`${API_URL}/api/dashboard/hourly-trend?date=${targetDate}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Failed to fetch hourly trend' }));
    throw new Error(error.error || error.message || 'Failed to fetch hourly trend');
  }

  return response.json();
};
