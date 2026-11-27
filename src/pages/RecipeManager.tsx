import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, Save, ChefHat, Calculator, Package, PlayCircle, Search } from "lucide-react";
import { Recipe, RecipeIngredient } from "@/types/recipe";
import { Item as POSItem, CategoryName } from "@/types/pos";
import Footer from "@/components/Footer";
import { 
  getCategories, 
  Category, 
  searchItems as searchInventoryItems,
  Item as InventoryItem,
  createItem,
  updateItem,
  getSuppliers,
  Supplier
} from "@/lib/inventoryApi";
import {
  getRecipes as fetchRecipes,
  createRecipe,
  updateRecipe,
  deleteRecipe,
  Recipe as APIRecipe,
  CreateRecipeData
} from "@/lib/recipeApi";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";

// Helper function to convert InventoryItem to POSItem
const mapInventoryItemToPOSItem = (item: InventoryItem): POSItem => ({
  itemId: item.item_id,
  itemCode: item.item_code,
  barcode: item.barcode,
  itemName: item.item_name,
  categoryName: item.category_name || 'Other',
  unit: item.unit as any,
  company: item.company,
  supplierId: item.supplier_id,
  buyingPrice: typeof item.buying_price === 'string' ? parseFloat(item.buying_price) : item.buying_price,
  sellingPrice: typeof item.selling_price === 'string' ? parseFloat(item.selling_price) : item.selling_price,
  currentStock: typeof item.current_stock === 'string' ? parseFloat(item.current_stock) : item.current_stock,
  reorderLevel: item.reorder_level,
});

const RecipeManager = () => {
  const { theme } = useTheme();
  const { toast } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [recipeItems, setRecipeItems] = useState<POSItem[]>([]);
  const [isAddingRecipe, setIsAddingRecipe] = useState(false);
  const [editingRecipeId, setEditingRecipeId] = useState<string | null>(null);
  const [availableItems, setAvailableItems] = useState<POSItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [recipeSearchQuery, setRecipeSearchQuery] = useState("");
  const [loadingError, setLoadingError] = useState<string | null>(null);
  const [defaultSupplierId, setDefaultSupplierId] = useState<string | null>(null);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  
  // Form state
  const [recipeName, setRecipeName] = useState("");
  const [description, setDescription] = useState("");
  const [outputQuantity, setOutputQuantity] = useState<number>(1);
  const [outputUnit, setOutputUnit] = useState("serving");
  const [powerConsumption, setPowerConsumption] = useState<number>(0);
  const [laborCost, setLaborCost] = useState<number>(0);
  const [sellingPrice, setSellingPrice] = useState<number>(0);
  const [preparationTime, setPreparationTime] = useState<number>(0);
  const [category, setCategory] = useState<CategoryName>('Other');
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>("");
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>([]);
  
  // Current ingredient being added
  const [selectedItem, setSelectedItem] = useState<POSItem | null>(null);
  const [ingredientQuantity, setIngredientQuantity] = useState<number>(0);

  // Load recipes and recipe items on mount
  useEffect(() => {
    loadData();
  }, []);

  // Search inventory items
  useEffect(() => {
    const searchInventory = async () => {
      if (searchQuery.trim()) {
        const results = await searchInventoryItems(searchQuery);
        // Map InventoryItem[] to POSItem[]
        const mappedResults = results.map(mapInventoryItemToPOSItem);
        setAvailableItems(mappedResults);
      } else {
        setAvailableItems([]);
      }
    };
    
    const debounce = setTimeout(searchInventory, 300);
    return () => clearTimeout(debounce);
  }, [searchQuery]);

  const loadData = async () => {
    try {
      setLoadingError(null);
      console.log('Loading recipes, categories, and suppliers...');
      const [loadedRecipes, cats, suppliers] = await Promise.all([
        fetchRecipes(),
        getCategories(),
        getSuppliers({ active: true })
      ]);
      console.log('Loaded recipes:', loadedRecipes);
      console.log('Loaded categories:', cats.length, cats);
      
      // Store suppliers
      setSuppliers(suppliers);
      
      // Find "No Supplier (Market Purchase)" as default
      const noSupplier = suppliers.find(s => s.name === 'No Supplier (Market Purchase)');
      if (noSupplier) {
        setDefaultSupplierId(noSupplier.supplierId);
        setSelectedSupplierId(noSupplier.supplierId); // Set as default selected
        console.log('Default supplier ID set:', noSupplier.supplierId);
      }
      
      // Map backend recipes to frontend format
      const mappedRecipes = loadedRecipes.map((backendRecipe: any) => {
        const ingredients = backendRecipe.ingredients || [];
        
        // Calculate total cost from ingredients
        const totalCost = ingredients.reduce((sum: number, ing: any) => {
          const qty = parseFloat(ing.quantity || ing.quantity_required || 0);
          const cost = parseFloat(ing.costPerUnit || ing.cost_per_unit || ing.buying_price || 0);
          return sum + (qty * cost);
        }, 0);
        
        // Try to parse power and labor costs from notes if present (format we saved earlier)
        let parsedPower = 0;
        let parsedLabor = 0;
        if (backendRecipe.notes && typeof backendRecipe.notes === 'string') {
          const mPower = backendRecipe.notes.match(/Power Cost: Rs\.?(\d+(?:\.\d+)?)/i);
          const mLabor = backendRecipe.notes.match(/Labor Cost: Rs\.?(\d+(?:\.\d+)?)/i);
          if (mPower) parsedPower = parseFloat(mPower[1]);
          if (mLabor) parsedLabor = parseFloat(mLabor[1]);
        }

        return {
          id: backendRecipe.id,
          name: backendRecipe.name || 'Untitled Recipe',
          description: backendRecipe.description || '',
          ingredients: ingredients.map((ing: any) => ({
            itemId: ing.item_id,
            itemName: ing.item_name,
            itemCode: ing.item_code,
            quantity: parseFloat(ing.quantity || ing.quantity_required || 0),
            unit: ing.unit || ing.item_unit || 'unit',
            costPerUnit: parseFloat(ing.costPerUnit || ing.cost_per_unit || ing.buying_price || 0),
            currentStock: parseFloat(ing.currentStock || ing.current_stock || 0)
          })),
          outputQuantity: 1, // Not stored in DB, default to 1
          outputUnit: 'serving', // Not stored in DB, default
          totalCost: totalCost,
          sellingPrice: parseFloat(backendRecipe.selling_price) || 0,
          preparationTime: backendRecipe.preparation_time || 0,
          powerConsumption: parsedPower,
          laborCost: parsedLabor,
          category: backendRecipe.category_name || 'Other',
          createdAt: new Date(backendRecipe.created_at),
          updatedAt: new Date(backendRecipe.updated_at)
        };
      });
      
      setRecipes(mappedRecipes as any);
      setCategories(cats);
    } catch (error: any) {
      const errorMsg = error.message || "Failed to load recipes and categories";
      console.error("Failed to load data:", error);
      setLoadingError(errorMsg);
      toast({
        title: "Error",
        description: errorMsg,
        variant: "destructive",
      });
    }
  };

  // Calculate how many servings can be made based on available ingredients
  const calculateAvailableServings = (recipe: Recipe): number => {
    if (!recipe.ingredients || recipe.ingredients.length === 0) return 0;
    
    // Find the limiting ingredient (minimum possible servings)
    const possibleServings = recipe.ingredients.map(ing => {
      const currentStock = ing.currentStock || 0;
      const quantityPerServing = ing.quantity / (recipe.outputQuantity || 1);
      if (quantityPerServing === 0) return 0;
      return Math.floor(currentStock / quantityPerServing);
    });
    
    return Math.min(...possibleServings, 9999); // Cap at 9999 for display
  };

  const addIngredient = () => {
    if (!selectedItem || ingredientQuantity <= 0) {
      toast({
        title: "Invalid Ingredient",
        description: "Please select an item and enter a valid quantity",
        variant: "destructive",
      });
      return;
    }

    // Check if ingredient already exists
    if (ingredients.some(ing => ing.itemId === selectedItem.itemId)) {
      toast({
        title: "Duplicate Ingredient",
        description: "This ingredient is already added",
        variant: "destructive",
      });
      return;
    }

    const newIngredient: RecipeIngredient = {
      id: Date.now().toString(),
      itemId: selectedItem.itemId,
      itemName: selectedItem.itemName,
      quantity: ingredientQuantity,
      unit: selectedItem.unit,
      costPerUnit: selectedItem.buyingPrice,
    };

    setIngredients([...ingredients, newIngredient]);
    setSelectedItem(null);
    setIngredientQuantity(0);
    setSearchQuery("");
  };

  const removeIngredient = (id: string) => {
    setIngredients(ingredients.filter(ing => ing.id !== id));
  };

  const calculateTotalCost = (): number => {
    const ingredientsCost = ingredients.reduce((total, ing) => {
      return total + (ing.quantity * (ing.costPerUnit || 0));
    }, 0);
    return ingredientsCost + powerConsumption + laborCost;
  };

  const saveRecipeHandler = async () => {
    if (!recipeName || ingredients.length === 0) {
      toast({
        title: "Incomplete Recipe",
        description: "Please provide a recipe name and at least one ingredient",
        variant: "destructive",
      });
      return;
    }

    if (outputQuantity <= 0) {
      toast({
        title: "Invalid Output",
        description: "Output quantity must be greater than 0",
        variant: "destructive",
      });
      return;
    }

    if (!sellingPrice || sellingPrice <= 0) {
      toast({
        title: "Invalid Price",
        description: "Please enter a selling price for the recipe product",
        variant: "destructive",
      });
      return;
    }

    try {
      // Find the category ID
      const selectedCategory = categories.find(c => c.name === category);
      
      // Prepare recipe data for API
      const recipeData: CreateRecipeData = {
        name: recipeName,
        description: description || undefined,
        selling_price: sellingPrice,
        category_id: selectedCategory?.id,
        preparation_time: preparationTime > 0 ? preparationTime : undefined,
        notes: `Output: ${outputQuantity} ${outputUnit}${powerConsumption > 0 ? `, Power Cost: Rs.${powerConsumption}` : ''}${laborCost > 0 ? `, Labor Cost: Rs.${laborCost}` : ''}`,
        ingredients: ingredients.map(ing => ({
          item_id: ing.itemId,
          quantity: ing.quantity,
          unit: ing.unit,
          notes: undefined
        }))
      };

      if (editingRecipeId) {
        // Update existing recipe
        await updateRecipe(editingRecipeId, {
          name: recipeName,
          description: description || undefined,
          selling_price: sellingPrice,
          category_id: selectedCategory?.id,
          preparation_time: preparationTime > 0 ? preparationTime : undefined,
          notes: `Output: ${outputQuantity} ${outputUnit}${powerConsumption > 0 ? `, Power Cost: Rs.${powerConsumption}` : ''}${laborCost > 0 ? `, Labor Cost: Rs.${laborCost}` : ''}`,
          ingredients: recipeData.ingredients
        });
        toast({ title: 'Recipe Updated', description: `${recipeName} has been updated` });
      } else {
        // Create the recipe (backend will create inventory item and calculate stock)
        const response = await createRecipe(recipeData);
        const createdRecipe = response.recipe;

        toast({ title: 'Recipe Created!', description: `${recipeName} has been saved successfully` });
      }

      // Note: The inventory item is now created automatically by the backend
      // during recipe creation, using recipe_id as item_id for proper sync
      
      // Reset form and reload data
      resetForm();
      setEditingRecipeId(null);
      await loadData();
    } catch (error: any) {
      console.error('Error saving recipe:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to save recipe",
        variant: "destructive",
      });
    }
  };

  const editRecipe = (recipe: Recipe) => {
    try {
      // Populate form with existing recipe data so user can change everything
      console.debug('editRecipe called for', recipe?.id, recipe?.name);
      setIsAddingRecipe(true);
      toast({ title: 'Editing', description: `Opening recipe editor for ${recipe.name}` });
    } catch (err) {
      console.error('Failed to start editing:', err);
      toast({ title: 'Error', description: 'Failed to open editor', variant: 'destructive' });
      return;
    }
    setEditingRecipeId(recipe.id as string);
    setRecipeName(recipe.name);
    setDescription(recipe.description || '');
    setOutputQuantity(recipe.outputQuantity || 1);
    setOutputUnit(recipe.outputUnit || 'serving');
    setPowerConsumption(recipe.powerConsumption || 0);
    setLaborCost(recipe.laborCost || 0);
    setSellingPrice(recipe.sellingPrice || 0);
    setPreparationTime(recipe.preparationTime || 0);
    setCategory(recipe.category || 'Other');
    // Map ingredients into form ingredient shape
    setIngredients((recipe.ingredients || []).map((ing: any) => ({
      id: (ing.itemId || ing.id || Date.now()).toString(),
      itemId: ing.itemId,
      itemName: ing.itemName || ing.item_name,
      quantity: ing.quantity,
      unit: ing.unit || 'unit',
      costPerUnit: ing.costPerUnit || ing.cost_per_unit || 0,
    })));
    // Focus the name input to make it obvious the form opened
    setTimeout(() => {
      const el = document.getElementById('recipeName') as HTMLInputElement | null;
      if (el) el.focus();
    }, 50);
  };

  const resetForm = () => {
    setRecipeName("");
    setDescription("");
    setOutputQuantity(1);
    setOutputUnit("serving");
    setPowerConsumption(0);
    setLaborCost(0);
    setSellingPrice(0);
    setPreparationTime(0);
    setCategory('Other');
    setSelectedSupplierId(defaultSupplierId || ""); // Reset to default supplier
    setIngredients([]);
    setSelectedItem(null);
    setIngredientQuantity(0);
    setSearchQuery("");
    setIsAddingRecipe(false);
    setEditingRecipeId(null);
  };

  const produceItem = async (recipeId: string, recipeName: string) => {
    // TODO: Implement production logic
    // This should:
    // 1. Deduct ingredients from stock
    // 2. Add produced quantity to the recipe item stock
    // 3. Create a transaction record
    toast({
      title: "Coming Soon",
      description: "Recipe production feature will be implemented soon",
      variant: "destructive",
    });
    
    /*
    try {
      const result = await produceRecipeItem(recipeId, 1);
      
      if (result.success) {
        toast({
          title: "Production Successful",
          description: result.message,
        });
        await loadData();
      } else {
        toast({
          title: "Production Failed",
          description: result.message,
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to produce item",
        variant: "destructive",
      });
    }
    */
  };

  const handleDeleteRecipe = async (recipeId: string, recipeName: string) => {
    if (!confirm(`Are you sure you want to delete "${recipeName}"?\n\nThis will permanently remove the recipe and cannot be undone.`)) {
      return;
    }

    try {
      await deleteRecipe(recipeId);
      
      toast({
        title: "Recipe Deleted",
        description: `"${recipeName}" has been deleted successfully`,
      });
      
      // Reload recipes
      await loadData();
    } catch (error: any) {
      console.error('Failed to delete recipe:', error);
      toast({
        title: "Delete Failed",
        description: error.message || "Failed to delete recipe",
        variant: "destructive",
      });
    }
  };

  const totalCost = calculateTotalCost();
  const costPerUnit = outputQuantity > 0 ? totalCost / outputQuantity : 0;
  const profitMargin = sellingPrice ? ((sellingPrice - totalCost) / sellingPrice * 100).toFixed(2) : 0;

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-gray-50 to-gray-100">
      <PageHeaderWithNotifications title="Recipe Manager" />
      
      <div className="flex-1 p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-2">
              <ChefHat className="h-8 w-8" />
              Recipe Manager
            </h1>
            <p className="text-muted-foreground mt-1">
              Create recipes from inventory items and produce finished products
            </p>
          </div>
          <Button onClick={() => setIsAddingRecipe(!isAddingRecipe)}>
            <Plus className="mr-2 h-4 w-4" />
            {isAddingRecipe ? "Cancel" : "Add Recipe"}
          </Button>
        </div>

        {isAddingRecipe && (
          <Card className="border-2 border-primary/20">
            <CardHeader>
                <CardTitle>{editingRecipeId ? 'Edit Recipe' : 'Create New Recipe'}</CardTitle>
                <CardDescription>
                  {editingRecipeId ? 'Modify the recipe and save to update inventory and cost' : 'Select ingredients from your inventory to create a composite product'}
                </CardDescription>
              </CardHeader>
            <CardContent className="space-y-6">
              {/* Basic Information */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="recipeName">Recipe Name *</Label>
                  <Input
                    id="recipeName"
                    placeholder="e.g., Avocado Juice"
                    value={recipeName}
                    onChange={(e) => setRecipeName(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="category">Category *</Label>
                  <Select value={category} onValueChange={(v) => setCategory(v as CategoryName)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a category..." />
                    </SelectTrigger>
                    <SelectContent>
                      {loadingError ? (
                        <div className="px-2 py-1.5 text-sm text-red-500">Error: {loadingError}</div>
                      ) : categories.length === 0 ? (
                        <div className="px-2 py-1.5 text-sm text-gray-500">Loading categories...</div>
                      ) : (
                        categories.map(cat => (
                          <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="supplier">Supplier *</Label>
                  <Select value={selectedSupplierId} onValueChange={setSelectedSupplierId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select supplier..." />
                    </SelectTrigger>
                    <SelectContent>
                      {suppliers.length === 0 ? (
                        <div className="px-2 py-1.5 text-sm text-gray-500">Loading suppliers...</div>
                      ) : (
                        suppliers.map(sup => (
                          <SelectItem key={sup.supplierId} value={sup.supplierId}>
                            {sup.name}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  placeholder="Brief description of the recipe..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                />
              </div>

              {/* Output Information */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="outputQuantity">Output Quantity *</Label>
                  <Input
                    id="outputQuantity"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={outputQuantity}
                    onChange={(e) => setOutputQuantity(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="outputUnit">Output Unit *</Label>
                  <Input
                    id="outputUnit"
                    placeholder="e.g., serving, cup, piece"
                    value={outputUnit}
                    onChange={(e) => setOutputUnit(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="prepTime">Prep Time (min)</Label>
                  <Input
                    id="prepTime"
                    type="number"
                    min="0"
                    value={preparationTime}
                    onChange={(e) => setPreparationTime(parseInt(e.target.value) || 0)}
                  />
                </div>
              </div>

              {/* Ingredients Section */}
              <div className="space-y-4">
                <Label className="text-lg font-semibold">Ingredients *</Label>
                
                <div className="grid grid-cols-1 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="searchItem">Search Inventory Item</Label>
                    <Input
                      id="searchItem"
                      placeholder="Type to search inventory..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    {availableItems.length > 0 && (
                      <div className="border rounded-md max-h-48 overflow-y-auto">
                        {availableItems.map((item) => (
                          <div
                            key={item.itemId}
                            className={`p-2 cursor-pointer hover:bg-accent ${selectedItem?.itemId === item.itemId ? 'bg-accent' : ''}`}
                            onClick={() => setSelectedItem(item)}
                          >
                            <div className="font-medium">{item.itemName}</div>
                            <div className="text-sm text-muted-foreground">
                              Code: {item.itemCode} | Stock: {item.currentStock} {item.unit} | Cost: Rs.{item.buyingPrice.toFixed(2)}/{item.unit}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {selectedItem && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 border rounded-md bg-accent/50">
                      <div className="space-y-1">
                        <Label className="text-sm">Selected Item</Label>
                        <div className="font-medium">{selectedItem.itemName}</div>
                        <div className="text-sm text-muted-foreground">
                          {selectedItem.currentStock} {selectedItem.unit} available
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="quantity">Quantity Required</Label>
                        <Input
                          id="quantity"
                          type="number"
                          min="0"
                          step="0.01"
                          value={ingredientQuantity}
                          onChange={(e) => setIngredientQuantity(parseFloat(e.target.value) || 0)}
                          placeholder={`Enter ${selectedItem.unit}`}
                        />
                      </div>
                      <div className="flex items-end">
                        <Button onClick={addIngredient} className="w-full">
                          <Plus className="mr-2 h-4 w-4" />
                          Add to Recipe
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

                {ingredients.length > 0 && (
                  <Card>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Item</TableHead>
                          <TableHead>Quantity</TableHead>
                          <TableHead>Cost/Unit</TableHead>
                          <TableHead>Total Cost</TableHead>
                          <TableHead className="w-[80px]">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {ingredients.map((ing) => (
                          <TableRow key={ing.id}>
                            <TableCell className="font-medium">{ing.itemName}</TableCell>
                            <TableCell>
                              {ing.quantity} {ing.unit}
                            </TableCell>
                            <TableCell>Rs.{ing.costPerUnit?.toFixed(2)}</TableCell>
                            <TableCell className="font-semibold">
                              Rs.{((ing.costPerUnit || 0) * ing.quantity).toFixed(2)}
                            </TableCell>
                            <TableCell>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => removeIngredient(ing.id)}
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </Card>
                )}
              </div>

              {/* Additional Costs */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="powerConsumption">Power Cost (Rs.)</Label>
                  <Input
                    id="powerConsumption"
                    type="number"
                    min="0"
                    step="0.01"
                    value={powerConsumption}
                    onChange={(e) => setPowerConsumption(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="laborCost">Labor Cost (Rs.)</Label>
                  <Input
                    id="laborCost"
                    type="number"
                    min="0"
                    step="0.01"
                    value={laborCost}
                    onChange={(e) => setLaborCost(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sellingPrice">Total Selling Price (Rs.)</Label>
                  <Input
                    id="sellingPrice"
                    type="number"
                    min="0"
                    step="0.01"
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(parseFloat(e.target.value) || 0)}
                  />
                </div>
              </div>

              {/* Cost Summary */}
              <Card className="bg-primary/5">
                <CardContent className="pt-6">
                  <div className="flex items-center gap-2 mb-4">
                    <Calculator className="h-5 w-5" />
                    <h3 className="font-semibold text-lg">Cost Summary</h3>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                    <div>
                      <p className="text-sm text-muted-foreground">Ingredients</p>
                      <p className="text-xl font-bold">
                        Rs.{ingredients.reduce((sum, ing) => sum + (ing.quantity * (ing.costPerUnit || 0)), 0).toFixed(2)}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Total Cost</p>
                      <p className="text-xl font-bold text-orange-600">Rs.{totalCost.toFixed(2)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Cost/Unit</p>
                      <p className="text-xl font-bold text-purple-600">Rs.{costPerUnit.toFixed(2)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Selling Price</p>
                      <p className="text-xl font-bold text-green-600">Rs.{sellingPrice.toFixed(2)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Profit Margin</p>
                      <p className="text-xl font-bold text-blue-600">{profitMargin}%</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Save Button */}
              <div className="flex justify-end gap-3">
                <Button variant="outline" onClick={resetForm}>
                  Cancel
                </Button>
                <Button onClick={saveRecipeHandler}>
                  <Save className="mr-2 h-4 w-4" />
                  {editingRecipeId ? 'Update Recipe' : 'Save Recipe'}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Recipes List */}
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-2xl font-bold">Saved Recipes ({recipes.filter(recipe => 
              recipe.name.toLowerCase().includes(recipeSearchQuery.toLowerCase()) ||
              recipe.description?.toLowerCase().includes(recipeSearchQuery.toLowerCase()) ||
              recipe.category?.toLowerCase().includes(recipeSearchQuery.toLowerCase())
            ).length})</h2>
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search recipes..."
                value={recipeSearchQuery}
                onChange={(e) => setRecipeSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
          {recipes.filter(recipe => 
            recipe.name.toLowerCase().includes(recipeSearchQuery.toLowerCase()) ||
            recipe.description?.toLowerCase().includes(recipeSearchQuery.toLowerCase()) ||
            recipe.category?.toLowerCase().includes(recipeSearchQuery.toLowerCase())
          ).length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <ChefHat className="h-16 w-16 text-muted-foreground mb-4" />
                {recipeSearchQuery ? (
                  <>
                    <p className="text-muted-foreground text-lg">No recipes found</p>
                    <p className="text-sm text-muted-foreground">Try a different search term</p>
                  </>
                ) : (
                  <>
                    <p className="text-muted-foreground text-lg">No recipes yet</p>
                    <p className="text-sm text-muted-foreground">Create your first recipe to get started</p>
                  </>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {recipes.filter(recipe => 
                recipe.name.toLowerCase().includes(recipeSearchQuery.toLowerCase()) ||
                recipe.description?.toLowerCase().includes(recipeSearchQuery.toLowerCase()) ||
                recipe.category?.toLowerCase().includes(recipeSearchQuery.toLowerCase())
              ).map((recipe) => {
                const recipeItem = recipeItems.find(item => item.recipeId === recipe.id);
                const availableServings = calculateAvailableServings(recipe);
                const canMake = availableServings > 0;
                
                return (
                  <Card key={recipe.id} className="hover:shadow-lg transition-shadow">
                    <CardHeader>
                      <CardTitle className="flex items-center justify-between">
                        <span className="truncate">{recipe.name}</span>
                        {recipe.category && (
                          <span className="text-xs font-normal bg-primary/10 px-2 py-1 rounded whitespace-nowrap ml-2">
                            {recipe.category}
                          </span>
                        )}
                      </CardTitle>
                      {recipe.description && (
                        <CardDescription className="line-clamp-2">{recipe.description}</CardDescription>
                      )}
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {/* Available Servings Badge */}
                      <div className={`p-3 rounded-lg ${canMake ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'}`}>
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium">
                            {canMake ? '✅ Can Make:' : '⚠️ Insufficient Stock'}
                          </span>
                          <span className={`text-lg font-bold ${canMake ? 'text-green-600' : 'text-red-600'}`}>
                            {canMake ? `${availableServings} servings` : '0 servings'}
                          </span>
                        </div>
                      </div>
                      
                      <div className="text-sm space-y-1">
                        <p><strong>Output:</strong> {recipe.outputQuantity} {recipe.outputUnit}</p>
                        <p><strong>Ingredients:</strong> {recipe.ingredients.length} items</p>
                        {recipe.preparationTime && (
                          <p><strong>Prep Time:</strong> {recipe.preparationTime} min</p>
                        )}
                        {recipeItem && (
                          <p className="flex items-center gap-2">
                            <Package className="h-4 w-4" />
                            <strong>In Stock:</strong> {recipeItem.currentStock} {recipeItem.unit}
                          </p>
                        )}
                      </div>
                      <div className="border-t pt-3 space-y-1">
                        <div className="flex justify-between text-sm">
                          <span>Total Cost:</span>
                          <span className="font-semibold">Rs.{recipe.totalCost.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span>Cost/Unit:</span>
                          <span className="font-semibold text-orange-600">
                            Rs.{(recipe.totalCost / recipe.outputQuantity).toFixed(2)}
                          </span>
                        </div>
                        {recipe.sellingPrice && (
                          <>
                            <div className="flex justify-between text-sm">
                              <span>Selling Price:</span>
                              <span className="font-semibold text-green-600">
                                Rs.{recipe.sellingPrice.toFixed(2)}
                              </span>
                            </div>
                            <div className="flex justify-between text-sm">
                              <span>Profit:</span>
                              <span className="font-semibold text-blue-600">
                                Rs.{(recipe.sellingPrice - recipe.totalCost).toFixed(2)} ({((recipe.sellingPrice - recipe.totalCost) / (recipe.sellingPrice || 1) * 100).toFixed(2)}%)
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          onClick={() => editRecipe(recipe as any)}
                        >
                          <Save className="mr-2 h-4 w-4" />
                          Edit
                        </Button>
                        <Button 
                          className="flex-1" 
                          onClick={() => produceItem(recipe.id, recipe.name)}
                          variant="default"
                        >
                          <PlayCircle className="mr-2 h-4 w-4" />
                          Produce 1 Batch
                        </Button>
                        <Button 
                          onClick={() => handleDeleteRecipe(recipe.id, recipe.name)}
                          variant="destructive"
                          size="icon"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Recipe Items in Inventory */}
        {recipeItems.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-2xl font-bold">Recipe Items in Inventory ({recipeItems.length})</h2>
            <Card>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Item Code</TableHead>
                    <TableHead>Item Name</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Current Stock</TableHead>
                    <TableHead>Cost/Unit</TableHead>
                    <TableHead>Selling Price/Unit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recipeItems.map((item) => (
                    <TableRow key={item.itemId}>
                      <TableCell className="font-mono">{item.itemCode}</TableCell>
                      <TableCell className="font-medium">{item.itemName}</TableCell>
                      <TableCell>{item.categoryName}</TableCell>
                      <TableCell>
                        <span className={item.currentStock <= 0 ? 'text-destructive font-semibold' : ''}>
                          {item.currentStock} {item.unit}
                        </span>
                      </TableCell>
                      <TableCell>Rs.{item.buyingPrice.toFixed(2)}</TableCell>
                      <TableCell className="text-green-600 font-semibold">
                        Rs.{item.sellingPrice.toFixed(2)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          </div>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default RecipeManager;


