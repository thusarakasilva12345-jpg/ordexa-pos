import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add admin token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('admin_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export interface Company {
  id: string;
  name: string;
  viewed_name?: string;
  email: string;
  phone: string;
  company_initials: string;
  avatar_color: string;
  subscription_plan: string;
  subscription_status: string;
  monthly_fee: string;
  next_payment_date: string | null;
  storage_limit_gb: number;
  max_users: number;
  is_locked: boolean;
  created_at: string;
  total_users?: number;
  active_users?: number;
  total_paid?: string;
}

export interface User {
  id: string;
  username: string;
  email: string;
  full_name: string;
  role: string;
  locked: boolean;
  created_at: string;
}

export interface Payment {
  id: string;
  company_id: string;
  amount: string;
  payment_method: string;
  payment_status: string;
  billing_period_start: string;
  billing_period_end: string;
  notes: string | null;
  created_at: string;
}

export interface DashboardStats {
  total_companies: number;
  active_companies: number;
  locked_companies: number;
  total_users: number;
  total_revenue: string;
}

// Company Management
export const getCompanies = async (): Promise<Company[]> => {
  try {
    const response = await api.get('/admin/companies');
    return Array.isArray(response.data) ? response.data : [];
  } catch (error) {
    console.error('Error fetching companies:', error);
    return [];
  }
};

export const getCompany = async (id: string): Promise<Company> => {
  const response = await api.get(`/admin/companies/${id}`);
  return response.data;
};

export const createCompany = async (data: Partial<Company>): Promise<Company> => {
  const response = await api.post('/admin/companies', data);
  return response.data;
};

export const updateCompany = async (id: string, data: Partial<Company>): Promise<Company> => {
  const response = await api.patch(`/admin/companies/${id}`, data);
  return response.data;
};

export const lockCompany = async (id: string, reason: string): Promise<void> => {
  await api.post(`/admin/companies/${id}/lock`, { reason });
};

export const unlockCompany = async (id: string): Promise<void> => {
  await api.post(`/admin/companies/${id}/unlock`);
};

// User Management
export const getCompanyUsers = async (companyId: string): Promise<User[]> => {
  try {
    const response = await api.get(`/admin/companies/${companyId}/users`);
    return Array.isArray(response.data) ? response.data : [];
  } catch (error) {
    console.error('Error fetching company users:', error);
    return [];
  }
};

export const createCompanyUser = async (companyId: string, data: {
  username: string;
  email: string;
  password: string;
  full_name: string;
  role: string;
}): Promise<User> => {
  const response = await api.post(`/admin/companies/${companyId}/users`, data);
  return response.data;
};

// Lock user
export const lockCompanyUser = async (companyId: string, userId: string): Promise<void> => {
  await api.post(`/admin/companies/${companyId}/users/${userId}/lock`);
};

// Unlock user
export const unlockCompanyUser = async (companyId: string, userId: string): Promise<void> => {
  await api.post(`/admin/companies/${companyId}/users/${userId}/unlock`);
};

// Delete user
export const deleteCompanyUser = async (companyId: string, userId: string): Promise<void> => {
  await api.delete(`/admin/companies/${companyId}/users/${userId}`);
};

// Payment Management
export const getCompanyPayments = async (companyId: string): Promise<Payment[]> => {
  try {
    const response = await api.get(`/admin/companies/${companyId}/payments`);
    return Array.isArray(response.data) ? response.data : [];
  } catch (error) {
    console.error('Error fetching company payments:', error);
    return [];
  }
};

export const recordPayment = async (data: {
  company_id: string;
  amount: number;
  payment_method: string;
  billing_period_start: string;
  billing_period_end: string;
  notes?: string;
}): Promise<Payment> => {
  const response = await api.post('/admin/payments', data);
  return response.data;
};

// Statistics
export const getDashboardStats = async (): Promise<DashboardStats> => {
  const response = await api.get('/admin/stats');
  return response.data;
};
export interface Package {
  id: string;
  name: string;
  description: string;
  price: string;
  features: string[];
  active: boolean;
  max_users: number;
  created_at: string;
}

// Package Management
export const getPackages = async (): Promise<Package[]> => {
  try {
    const response = await api.get('/admin/packages');
    return Array.isArray(response.data) ? response.data : [];
  } catch (error) {
    console.error('Error fetching packages:', error);
    return [];
  }
};

export const createPackage = async (data: Partial<Package>): Promise<Package> => {
  const response = await api.post('/admin/packages', data);
  return response.data;
};

export const updatePackage = async (id: string, data: Partial<Package>): Promise<Package> => {
  const response = await api.put(`/admin/packages/${id}`, data);
  return response.data;
};

export const deletePackage = async (id: string): Promise<void> => {
  await api.delete(`/admin/packages/${id}`);
};
