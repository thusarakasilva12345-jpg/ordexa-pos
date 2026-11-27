export interface RecipeIngredient {
  id?: string;
  itemId: string;
  itemName: string;
  quantity: number;
  unit: string;
  costPerUnit?: number;
  currentStock?: number;  // Available stock of this ingredient
}

export interface Recipe {
  id: string;
  name: string;
  description?: string;
  ingredients: RecipeIngredient[];
  outputQuantity: number;
  outputUnit: string;
  powerConsumption?: number; // in kWh or cost
  laborCost?: number;
  totalCost: number;
  sellingPrice?: number;
  preparationTime?: number; // in minutes
  category?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: string;
  unit: string;
  currentStock: number;
  costPerUnit: number;
  isRecipeItem?: boolean;
}
