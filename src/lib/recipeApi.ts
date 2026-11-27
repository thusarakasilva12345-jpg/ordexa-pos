// API base URL
import { getBaseApiUrl } from '@/config/api';

const API_BASE_URL = getBaseApiUrl();

// Generic fetch wrapper
async function apiFetch<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const token = localStorage.getItem('cafe_token'); // Fixed: use 'cafe_token' instead of 'token'
  
  const response = await fetch(`${API_BASE_URL}/api${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { 'Authorization': `Bearer ${token}` }),
      ...options?.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Request failed' }));
    throw new Error(error.error || error.message || 'Request failed');
  }

  return response.json();
}

export interface RecipeIngredient {
  id?: string;
  recipe_id?: string;
  item_id: string;
  item_code?: string;
  item_name?: string;
  quantity: number;
  unit: string;
  notes?: string;
  current_stock?: number;
  buying_price?: number;
  possible_servings?: number;
}

export interface Recipe {
  id: string;
  name: string;
  description?: string;
  selling_price: number;
  category_id?: string;
  category_name?: string;
  preparation_time?: number;
  notes?: string;
  is_active: boolean;
  ingredient_count?: number;
  ingredients?: RecipeIngredient[];
  created_at: string;
  updated_at: string;
}

export interface RecipeCost {
  name: string;
  selling_price: number;
  total_cost: number;
  profit: number;
  profit_margin_percent: number;
}

export interface AvailableStock {
  available_servings: number;
  ingredients: RecipeIngredient[];
}

export interface CreateRecipeData {
  name: string;
  description?: string;
  selling_price: number;
  category_id?: string;
  preparation_time?: number;
  notes?: string;
  ingredients: Array<{
    item_id: string;
    quantity: number;
    unit: string;
    notes?: string;
  }>;
}

export interface UpdateRecipeData {
  name?: string;
  description?: string;
  selling_price?: number;
  category_id?: string;
  preparation_time?: number;
  notes?: string;
  is_active?: boolean;
  ingredients?: Array<{
    item_id: string;
    quantity: number;
    unit: string;
    notes?: string;
  }>;
}

// Get all recipes
export const getRecipes = async (): Promise<Recipe[]> => {
  return apiFetch<Recipe[]>('/recipes');
};

// Get recipe by ID
export const getRecipe = async (id: string): Promise<Recipe> => {
  return apiFetch<Recipe>(`/recipes/${id}`);
};

// Create recipe
export const createRecipe = async (data: CreateRecipeData): Promise<{ message: string; recipe: Recipe }> => {
  return apiFetch<{ message: string; recipe: Recipe }>('/recipes', {
    method: 'POST',
    body: JSON.stringify(data),
  });
};

// Update recipe
export const updateRecipe = async (id: string, data: UpdateRecipeData): Promise<{ message: string }> => {
  return apiFetch<{ message: string }>(`/recipes/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
};

// Delete recipe
export const deleteRecipe = async (id: string): Promise<{ message: string }> => {
  return apiFetch<{ message: string }>(`/recipes/${id}`, {
    method: 'DELETE',
  });
};

// Get recipe cost breakdown
export const getRecipeCost = async (id: string): Promise<RecipeCost> => {
  return apiFetch<RecipeCost>(`/recipes/${id}/cost`);
};

// Get available stock (how many servings can be made)
export const getAvailableStock = async (id: string): Promise<AvailableStock> => {
  return apiFetch<AvailableStock>(`/recipes/${id}/available-stock`);
};
