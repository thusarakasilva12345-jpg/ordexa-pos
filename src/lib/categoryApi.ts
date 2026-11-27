// API client for category management
import { getApiUrl } from '@/config/api';

const API_BASE_URL = getApiUrl();

export interface Category {
  id: string;
  name: string;
  type: 'product' | 'expense' | 'ledger';
  description?: string;
  is_default: boolean;
  item_count?: number;
  created_at: string;
  updated_at: string;
}

export interface CreateCategoryRequest {
  name: string;
  type: 'product' | 'expense' | 'ledger';
  description?: string;
}

export interface UpdateCategoryRequest {
  name: string;
  description?: string;
}

/**
 * Get all categories or filter by type
 */
export async function getCategories(type?: 'product' | 'expense' | 'ledger'): Promise<Category[]> {
  const token = localStorage.getItem('cafe_token');
  const url = type 
    ? `${API_BASE_URL}/categories?type=${type}`
    : `${API_BASE_URL}/categories`;
  
  const response = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to fetch categories');
  }
  
  return response.json();
}

/**
 * Get a single category by ID
 */
export async function getCategory(id: string): Promise<Category> {
  const token = localStorage.getItem('cafe_token');
  
  const response = await fetch(`${API_BASE_URL}/categories/${id}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to fetch category');
  }
  
  return response.json();
}

/**
 * Create a new category
 */
export async function createCategory(data: CreateCategoryRequest): Promise<Category> {
  const token = localStorage.getItem('cafe_token');
  
  const response = await fetch(`${API_BASE_URL}/categories`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to create category');
  }
  
  return response.json();
}

/**
 * Update an existing category
 */
export async function updateCategory(id: string, data: UpdateCategoryRequest): Promise<Category> {
  const token = localStorage.getItem('cafe_token');
  
  const response = await fetch(`${API_BASE_URL}/categories/${id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to update category');
  }
  
  return response.json();
}

/**
 * Delete a category
 */
export async function deleteCategory(id: string): Promise<void> {
  const token = localStorage.getItem('cafe_token');
  
  const response = await fetch(`${API_BASE_URL}/categories/${id}`, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || error.details || 'Failed to delete category');
  }
}

/**
 * Get category names by type (useful for dropdowns)
 */
export async function getCategoryNames(type?: 'product' | 'expense'): Promise<string[]> {
  const categories = await getCategories(type);
  return categories.map(cat => cat.name);
}
