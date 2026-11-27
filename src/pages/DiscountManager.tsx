import { useState, useEffect, useMemo } from "react";
import Footer from "@/components/Footer";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/hooks/use-toast";
import { listItems, updateItem, getCategories, type Item, type Category } from "@/lib/inventoryApi";
import { getAllBatches, updateBatchDiscount, type StockBatch } from "@/lib/batchApi";
import {
    Search, Tag, Percent,
    Package, Trash2, Edit,
    CheckCircle, Zap, RefreshCw, Layers, AlertTriangle,
    ChevronLeft, ChevronRight
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { format, parseISO, isAfter, isBefore, addDays } from "date-fns";
import { cn } from "@/lib/utils";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const ITEMS_PER_PAGE = 10;

const DiscountManager = () => {
    const [activeTab, setActiveTab] = useState("items");

    // Item discount states
    const [items, setItems] = useState<Item[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [loading, setLoading] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [categoryFilter, setCategoryFilter] = useState<string>("all");
    const [discountFilter, setDiscountFilter] = useState<string>("all");
    const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
    const [showBulkDialog, setShowBulkDialog] = useState(false);
    const [showSingleDialog, setShowSingleDialog] = useState(false);
    const [editingItem, setEditingItem] = useState<Item | null>(null);
    const [itemPage, setItemPage] = useState(1);

    // Batch discount states
    const [batches, setBatches] = useState<StockBatch[]>([]);
    const [batchLoading, setBatchLoading] = useState(false);
    const [batchSearchQuery, setBatchSearchQuery] = useState("");
    const [batchFilter, setBatchFilter] = useState<string>("all");
    const [showBatchDialog, setShowBatchDialog] = useState(false);
    const [editingBatch, setEditingBatch] = useState<StockBatch | null>(null);
    const [batchPage, setBatchPage] = useState(1);

    // Edit dialog states (tabbed dialog for item + its batches)
    const [editDialogTab, setEditDialogTab] = useState<string>("item");
    const [itemBatches, setItemBatches] = useState<StockBatch[]>([]);
    const [itemBatchesLoading, setItemBatchesLoading] = useState(false);
    const [selectedBatchForEdit, setSelectedBatchForEdit] = useState<StockBatch | null>(null);

    // Form states
    const [discountPercent, setDiscountPercent] = useState("");
    const [discountReason, setDiscountReason] = useState("");
    const [discountStartDate, setDiscountStartDate] = useState("");
    const [discountEndDate, setDiscountEndDate] = useState("");
    const [selectedCategory, setSelectedCategory] = useState("");

    // Quick discount presets
    const discountPresets = [
        { label: "5%", value: 5 },
        { label: "10%", value: 10 },
        { label: "15%", value: 15 },
        { label: "20%", value: 20 },
        { label: "25%", value: 25 },
        { label: "50%", value: 50 },
    ];

    // Common discount reasons
    const reasonPresets = [
        "Christmas Sale",
        "New Year Sale",
        "Clearance Sale",
        "Near Expiry",
        "Overstock",
        "Holiday Special",
        "Weekend Offer",
        "Flash Sale",
        "Seasonal Discount",
        "Loyalty Reward",
    ];

    const formatCurrency = (amount: number | string) => {
        const num = typeof amount === 'string' ? parseFloat(amount) : amount;
        return `Rs. ${num.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    };

    useEffect(() => {
        loadCategories();
        loadItems();
        loadBatches();
    }, []);

    // Reset page when filters change
    useEffect(() => {
        setItemPage(1);
    }, [searchQuery, categoryFilter, discountFilter]);

    useEffect(() => {
        setBatchPage(1);
    }, [batchSearchQuery, batchFilter]);

    const loadCategories = async () => {
        try {
            const data = await getCategories();
            setCategories(data);
        } catch (error) {
            console.error('Failed to load categories:', error);
        }
    };

    const loadItems = async () => {
        try {
            setLoading(true);
            const response = await listItems({ page: 1, limit: 1000 });

            // DEBUG: Show first item's discount fields in alert
            const firstItem = response.items[0];
            console.log('🔍 FIRST ITEM RAW:', JSON.stringify({
                item_name: firstItem?.item_name,
                discount_percent: firstItem?.discount_percent,
                discount_reason: firstItem?.discount_reason,
                has_discount_field: 'discount_percent' in (firstItem || {})
            }, null, 2));

            // DEBUG: Log raw API response for first item with discount
            const rawWithDiscount = response.items.find(i => i.discount_percent && Number(i.discount_percent) > 0);
            console.log('🔍 RAW API item with discount:', rawWithDiscount);
            console.log('🔍 discount_percent type:', typeof rawWithDiscount?.discount_percent, 'value:', rawWithDiscount?.discount_percent);

            // Normalize discount_percent to number (PostgreSQL returns DECIMAL as string)
            const normalizedItems = response.items.map(item => ({
                ...item,
                discount_percent: item.discount_percent ? parseFloat(String(item.discount_percent)) : 0
            }));

            // DEBUG: Check normalized data
            const itemsWithDiscounts = normalizedItems.filter(i => i.discount_percent && i.discount_percent > 0);
            console.log('📦 Items with discounts after normalization:', itemsWithDiscounts.length);
            if (itemsWithDiscounts.length > 0) {
                console.log('📦 First discounted item:', {
                    name: itemsWithDiscounts[0].item_name,
                    discount_percent: itemsWithDiscounts[0].discount_percent,
                    discount_percent_type: typeof itemsWithDiscounts[0].discount_percent,
                    discount_reason: itemsWithDiscounts[0].discount_reason
                });
            }

            setItems(normalizedItems);

            // Show toast with discount count for debugging
            if (itemsWithDiscounts.length > 0) {
                toast({
                    title: "DEBUG: Discounts Loaded",
                    description: `Found ${itemsWithDiscounts.length} items with discounts: ${itemsWithDiscounts.slice(0, 3).map(i => i.item_name).join(', ')}`
                });
            } else {
                toast({
                    title: "DEBUG: No Discounts",
                    description: `Loaded ${normalizedItems.length} items but NONE have discount_percent > 0`,
                    variant: "destructive"
                });
            }
        } catch (error) {
            console.error('Failed to load items:', error);
            toast({ title: "Error", description: "Failed to load items", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    const loadBatches = async () => {
        try {
            setBatchLoading(true);
            const response = await getAllBatches({ status: 'Active' });
            // Normalize discount_percent to number (PostgreSQL returns DECIMAL as string)
            const normalizedBatches = response.map(batch => ({
                ...batch,
                discount_percent: batch.discount_percent ? parseFloat(String(batch.discount_percent)) : 0
            }));
            setBatches(normalizedBatches);
        } catch (error) {
            console.error('Failed to load batches:', error);
            toast({ title: "Error", description: "Failed to load batches", variant: "destructive" });
        } finally {
            setBatchLoading(false);
        }
    };

    // Calculate statistics
    const stats = useMemo(() => {
        const now = new Date();
        const activeItemDiscounts = items.filter(item => {
            if (!item.discount_percent || item.discount_percent <= 0) return false;
            const startOk = !item.discount_start_date || !isBefore(now, parseISO(item.discount_start_date));
            const endOk = !item.discount_end_date || !isAfter(now, parseISO(item.discount_end_date));
            return startOk && endOk;
        });

        const activeBatchDiscounts = batches.filter(batch => {
            if (!batch.discount_percent || batch.discount_percent <= 0) return false;
            const startOk = !batch.discount_start_date || !isBefore(now, parseISO(batch.discount_start_date));
            const endOk = !batch.discount_end_date || !isAfter(now, parseISO(batch.discount_end_date));
            return startOk && endOk;
        });

        const expiringBatches = batches.filter(batch => {
            if (!batch.expiry_date) return false;
            const expiryDate = parseISO(batch.expiry_date);
            return isAfter(expiryDate, now) && isBefore(expiryDate, addDays(now, 7));
        });

        return {
            totalItems: items.length,
            activeItemDiscounts: activeItemDiscounts.length,
            totalBatches: batches.length,
            activeBatchDiscounts: activeBatchDiscounts.length,
            expiringBatches: expiringBatches.length,
        };
    }, [items, batches]);

    // Filtered items
    const filteredItems = useMemo(() => {
        let filtered = items;
        if (searchQuery) {
            const query = searchQuery.toLowerCase();
            filtered = filtered.filter(item =>
                item.item_name.toLowerCase().includes(query) ||
                item.item_code.toLowerCase().includes(query)
            );
        }
        if (categoryFilter !== "all") {
            filtered = filtered.filter(item => item.category_name === categoryFilter);
        }
        const now = new Date();
        if (discountFilter === "active") {
            filtered = filtered.filter(item => {
                if (!item.discount_percent || item.discount_percent <= 0) return false;
                const startOk = !item.discount_start_date || !isBefore(now, parseISO(item.discount_start_date));
                const endOk = !item.discount_end_date || !isAfter(now, parseISO(item.discount_end_date));
                return startOk && endOk;
            });
        } else if (discountFilter === "inactive") {
            filtered = filtered.filter(item => !item.discount_percent || item.discount_percent <= 0);
        }
        return filtered;
    }, [items, searchQuery, categoryFilter, discountFilter]);

    // Paginated items
    const paginatedItems = useMemo(() => {
        const startIndex = (itemPage - 1) * ITEMS_PER_PAGE;
        return filteredItems.slice(startIndex, startIndex + ITEMS_PER_PAGE);
    }, [filteredItems, itemPage]);

    const totalItemPages = Math.ceil(filteredItems.length / ITEMS_PER_PAGE);

    // Filtered batches
    const filteredBatches = useMemo(() => {
        let filtered = batches;
        if (batchSearchQuery) {
            const query = batchSearchQuery.toLowerCase();
            filtered = filtered.filter(batch =>
                (batch.item_name?.toLowerCase().includes(query) || false) ||
                (batch.batch_code?.toLowerCase().includes(query) || false)
            );
        }
        const now = new Date();
        if (batchFilter === "active") {
            filtered = filtered.filter(batch => {
                if (!batch.discount_percent || batch.discount_percent <= 0) return false;
                const startOk = !batch.discount_start_date || !isBefore(now, parseISO(batch.discount_start_date));
                const endOk = !batch.discount_end_date || !isAfter(now, parseISO(batch.discount_end_date));
                return startOk && endOk;
            });
        } else if (batchFilter === "expiring") {
            filtered = filtered.filter(batch => {
                if (!batch.expiry_date) return false;
                const expiryDate = parseISO(batch.expiry_date);
                return isAfter(expiryDate, now) && isBefore(expiryDate, addDays(now, 14));
            });
        }
        return filtered;
    }, [batches, batchSearchQuery, batchFilter]);

    // Paginated batches
    const paginatedBatches = useMemo(() => {
        const startIndex = (batchPage - 1) * ITEMS_PER_PAGE;
        return filteredBatches.slice(startIndex, startIndex + ITEMS_PER_PAGE);
    }, [filteredBatches, batchPage]);

    const totalBatchPages = Math.ceil(filteredBatches.length / ITEMS_PER_PAGE);

    // Active discounts (combined items and batches with active discounts)
    type ActiveDiscount = {
        id: string;
        type: 'item' | 'batch';
        name: string;
        code: string;
        discount_percent: number;
        discount_reason?: string;
        discount_start_date?: string;
        discount_end_date?: string;
        price?: number | string;
        originalItem?: Item;
        originalBatch?: StockBatch;
    };

    const activeDiscounts = useMemo<ActiveDiscount[]>(() => {
        const now = new Date();
        const discounts: ActiveDiscount[] = [];

        // DEBUG: Check items state
        console.log('🎯 activeDiscounts useMemo running, items count:', items.length);
        const itemsWithAnyDiscount = items.filter(i => i.discount_percent && i.discount_percent > 0);
        console.log('🎯 Items with discount_percent > 0:', itemsWithAnyDiscount.length);

        // Add items with active discounts
        items.forEach(item => {
            if (!item.discount_percent || item.discount_percent <= 0) return;
            const startOk = !item.discount_start_date || !isBefore(now, parseISO(item.discount_start_date));
            const endOk = !item.discount_end_date || !isAfter(now, parseISO(item.discount_end_date));
            console.log(`🎯 Item ${item.item_name}: discount=${item.discount_percent}, startOk=${startOk}, endOk=${endOk}`);
            if (startOk && endOk) {
                discounts.push({
                    id: `item-${item.item_id}`,
                    type: 'item',
                    name: item.item_name,
                    code: item.item_code,
                    discount_percent: item.discount_percent,
                    discount_reason: item.discount_reason,
                    discount_start_date: item.discount_start_date,
                    discount_end_date: item.discount_end_date,
                    price: item.selling_price,
                    originalItem: item,
                });
            }
        });

        // Add batches with active discounts
        batches.forEach(batch => {
            if (!batch.discount_percent || batch.discount_percent <= 0) return;
            const startOk = !batch.discount_start_date || !isBefore(now, parseISO(batch.discount_start_date));
            const endOk = !batch.discount_end_date || !isAfter(now, parseISO(batch.discount_end_date));
            if (startOk && endOk) {
                discounts.push({
                    id: `batch-${batch.id}`,
                    type: 'batch',
                    name: batch.item_name || 'Unknown Item',
                    code: batch.batch_code,
                    discount_percent: batch.discount_percent,
                    discount_reason: batch.discount_reason,
                    discount_start_date: batch.discount_start_date,
                    discount_end_date: batch.discount_end_date,
                    price: batch.cost_price,
                    originalBatch: batch,
                });
            }
        });

        console.log('🎯 Total active discounts found:', discounts.length);
        return discounts;
    }, [items, batches]);

    // Active discounts pagination
    const [activeDiscountPage, setActiveDiscountPage] = useState(1);
    const paginatedActiveDiscounts = useMemo(() => {
        const startIndex = (activeDiscountPage - 1) * ITEMS_PER_PAGE;
        return activeDiscounts.slice(startIndex, startIndex + ITEMS_PER_PAGE);
    }, [activeDiscounts, activeDiscountPage]);
    const totalActiveDiscountPages = Math.ceil(activeDiscounts.length / ITEMS_PER_PAGE);

    // Item discount handlers
    const toggleItemSelection = (itemId: string) => {
        const newSelected = new Set(selectedItems);
        if (newSelected.has(itemId)) {
            newSelected.delete(itemId);
        } else {
            newSelected.add(itemId);
        }
        setSelectedItems(newSelected);
    };

    const selectAll = () => setSelectedItems(new Set(filteredItems.map(item => item.item_id)));
    const clearSelection = () => setSelectedItems(new Set());

    const handleSingleDiscount = async () => {
        if (!editingItem) return;
        try {
            await updateItem(editingItem.item_id, {
                discount_percent: discountPercent ? parseFloat(discountPercent) : 0,
                discount_start_date: discountStartDate || undefined,
                discount_end_date: discountEndDate || undefined,
                discount_reason: discountReason || undefined,
            });
            toast({ title: "Success", description: `Discount applied to ${editingItem.item_name}` });
            setShowSingleDialog(false);
            resetForm();
            loadItems();
        } catch (error) {
            console.error('Failed to apply discount:', error);
            toast({ title: "Error", description: "Failed to apply discount", variant: "destructive" });
        }
    };

    const handleBulkDiscount = async () => {
        if (selectedItems.size === 0 && !selectedCategory) {
            toast({ title: "Error", description: "Please select items or a category", variant: "destructive" });
            return;
        }
        try {
            let targetItems: Item[] = [];
            if (selectedItems.size > 0) {
                targetItems = items.filter(item => selectedItems.has(item.item_id));
            } else if (selectedCategory) {
                targetItems = items.filter(item => item.category_name === selectedCategory);
            }
            let successCount = 0;
            for (const item of targetItems) {
                try {
                    await updateItem(item.item_id, {
                        discount_percent: discountPercent ? parseFloat(discountPercent) : 0,
                        discount_start_date: discountStartDate || undefined,
                        discount_end_date: discountEndDate || undefined,
                        discount_reason: discountReason || undefined,
                    });
                    successCount++;
                } catch (err) {
                    console.error(`Failed to update ${item.item_name}:`, err);
                }
            }
            toast({ title: "Success", description: `Discount applied to ${successCount} item(s)` });
            setShowBulkDialog(false);
            resetForm();
            clearSelection();
            loadItems();
        } catch (error) {
            console.error('Failed to apply bulk discount:', error);
            toast({ title: "Error", description: "Failed to apply bulk discount", variant: "destructive" });
        }
    };

    const handleClearDiscount = async (item: Item) => {
        try {
            await updateItem(item.item_id, {
                discount_percent: 0,
                discount_start_date: undefined,
                discount_end_date: undefined,
                discount_reason: undefined,
            });
            toast({ title: "Success", description: `Discount cleared from ${item.item_name}` });
            loadItems();
        } catch (error) {
            console.error('Failed to clear discount:', error);
            toast({ title: "Error", description: "Failed to clear discount", variant: "destructive" });
        }
    };

    // Batch discount handlers
    const handleBatchDiscount = async () => {
        if (!editingBatch) return;
        try {
            await updateBatchDiscount(editingBatch.id, {
                discount_percent: discountPercent ? parseFloat(discountPercent) : 0,
                discount_start_date: discountStartDate || undefined,
                discount_end_date: discountEndDate || undefined,
                discount_reason: discountReason || undefined,
            });
            toast({ title: "Success", description: `Discount applied to batch ${editingBatch.batch_code}` });
            setShowBatchDialog(false);
            resetForm();
            loadBatches();
        } catch (error) {
            console.error('Failed to apply batch discount:', error);
            toast({ title: "Error", description: "Failed to apply batch discount", variant: "destructive" });
        }
    };

    const handleClearBatchDiscount = async (batch: StockBatch) => {
        try {
            await updateBatchDiscount(batch.id, {
                discount_percent: 0,
                discount_start_date: undefined,
                discount_end_date: undefined,
                discount_reason: undefined,
            });
            toast({ title: "Success", description: `Discount cleared from batch ${batch.batch_code}` });
            loadBatches();
        } catch (error) {
            console.error('Failed to clear batch discount:', error);
            toast({ title: "Error", description: "Failed to clear batch discount", variant: "destructive" });
        }
    };

    const resetForm = () => {
        setDiscountPercent("");
        setDiscountReason("");
        setDiscountStartDate("");
        setDiscountEndDate("");
        setSelectedCategory("");
        setEditingItem(null);
        setEditingBatch(null);
        setSelectedBatchForEdit(null);
        setItemBatches([]);
    };

    // Load batches for a specific item (LIFO order - newest first)
    const loadItemBatches = async (itemId: string) => {
        try {
            setItemBatchesLoading(true);
            const allBatches = await getAllBatches({ status: 'Active' });
            // Filter batches for this item and sort by LIFO (newest created first)
            const itemBatchList = allBatches
                .filter(b => b.item_id === itemId)
                .sort((a, b) => {
                    // Sort by created_at descending (LIFO - newest first)
                    const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
                    const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
                    return dateB - dateA; // Newest first
                });
            setItemBatches(itemBatchList);
        } catch (error) {
            console.error('Failed to load item batches:', error);
            setItemBatches([]);
        } finally {
            setItemBatchesLoading(false);
        }
    };

    const openEditDialog = (item: Item) => {
        setEditingItem(item);
        setEditDialogTab("item"); // Reset to item tab
        setSelectedBatchForEdit(null);
        setDiscountPercent(item.discount_percent?.toString() || "");
        setDiscountReason(item.discount_reason || "");
        setDiscountStartDate(item.discount_start_date || "");
        setDiscountEndDate(item.discount_end_date || "");
        setShowSingleDialog(true);
        // Load batches for this item
        loadItemBatches(item.item_id);
    };

    const openBatchEditDialog = (batch: StockBatch) => {
        setEditingBatch(batch);
        setDiscountPercent(batch.discount_percent?.toString() || "");
        setDiscountReason(batch.discount_reason || "");
        setDiscountStartDate(batch.discount_start_date || "");
        setDiscountEndDate(batch.discount_end_date || "");
        setShowBatchDialog(true);
    };

    // Handle selecting a batch for editing within the item dialog
    const selectBatchForEdit = (batch: StockBatch) => {
        setSelectedBatchForEdit(batch);
        setDiscountPercent(batch.discount_percent?.toString() || "");
        setDiscountReason(batch.discount_reason || "");
        setDiscountStartDate(batch.discount_start_date || "");
        setDiscountEndDate(batch.discount_end_date || "");
    };

    // Save batch discount from within the item edit dialog
    const handleSaveBatchDiscountInDialog = async () => {
        if (!selectedBatchForEdit || !editingItem) return;
        try {
            await updateBatchDiscount(selectedBatchForEdit.id, {
                discount_percent: discountPercent ? parseFloat(discountPercent) : 0,
                discount_start_date: discountStartDate || undefined,
                discount_end_date: discountEndDate || undefined,
                discount_reason: discountReason || undefined,
            });
            toast({ title: "Success", description: `Discount applied to batch ${selectedBatchForEdit.batch_code}` });
            // Refresh item batches
            loadItemBatches(editingItem.item_id);
            loadBatches();
            setSelectedBatchForEdit(null);
            setDiscountPercent("");
            setDiscountReason("");
            setDiscountStartDate("");
            setDiscountEndDate("");
        } catch (error) {
            console.error('Failed to apply batch discount:', error);
            toast({ title: "Error", description: "Failed to apply batch discount", variant: "destructive" });
        }
    };

    const isDiscountActive = (item: Item) => {
        if (!item.discount_percent || item.discount_percent <= 0) return false;
        const now = new Date();
        const startOk = !item.discount_start_date || !isBefore(now, parseISO(item.discount_start_date));
        const endOk = !item.discount_end_date || !isAfter(now, parseISO(item.discount_end_date));
        return startOk && endOk;
    };

    const isBatchDiscountActive = (batch: StockBatch) => {
        if (!batch.discount_percent || batch.discount_percent <= 0) return false;
        const now = new Date();
        const startOk = !batch.discount_start_date || !isBefore(now, parseISO(batch.discount_start_date));
        const endOk = !batch.discount_end_date || !isAfter(now, parseISO(batch.discount_end_date));
        return startOk && endOk;
    };

    // Pagination component
    const Pagination = ({ currentPage, totalPages, onPageChange, totalItems }: { currentPage: number; totalPages: number; onPageChange: (page: number) => void; totalItems: number }) => (
        <div className="flex items-center justify-between px-6 py-4 border-t bg-muted/50">
            <div className="text-base text-muted-foreground">
                Showing {((currentPage - 1) * ITEMS_PER_PAGE) + 1} - {Math.min(currentPage * ITEMS_PER_PAGE, totalItems)} of {totalItems}
            </div>
            <div className="flex items-center gap-3">
                <Button
                    variant="outline"
                    size="lg"
                    onClick={() => onPageChange(currentPage - 1)}
                    disabled={currentPage <= 1}
                    className="h-11 px-5 text-base"
                >
                    <ChevronLeft className="w-5 h-5 mr-2" />
                    Previous
                </Button>
                <div className="flex items-center gap-2">
                    {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                        let pageNum: number;
                        if (totalPages <= 5) {
                            pageNum = i + 1;
                        } else if (currentPage <= 3) {
                            pageNum = i + 1;
                        } else if (currentPage >= totalPages - 2) {
                            pageNum = totalPages - 4 + i;
                        } else {
                            pageNum = currentPage - 2 + i;
                        }
                        return (
                            <Button
                                key={pageNum}
                                variant={currentPage === pageNum ? "default" : "outline"}
                                size="lg"
                                className="w-11 h-11 p-0 text-base font-semibold"
                                onClick={() => onPageChange(pageNum)}
                            >
                                {pageNum}
                            </Button>
                        );
                    })}
                </div>
                <Button
                    variant="outline"
                    size="lg"
                    onClick={() => onPageChange(currentPage + 1)}
                    disabled={currentPage >= totalPages}
                    className="h-11 px-5 text-base"
                >
                    Next
                    <ChevronRight className="w-5 h-5 ml-2" />
                </Button>
            </div>
        </div>
    );

    return (
        <div className="min-h-screen bg-background flex flex-col">
            <PageHeaderWithNotifications title="Discount Manager" />
            <main className="px-6 py-4 flex-1 flex flex-col">
                {/* Stats Overview - Compact */}
                <div className="grid grid-cols-5 gap-3 mb-4">
                    <Card className="bg-gradient-to-br from-blue-500 to-blue-600 text-white">
                        <CardContent className="p-3 flex items-center justify-between">
                            <div>
                                <p className="text-blue-100 text-xs uppercase tracking-wide">Total Items</p>
                                <p className="text-2xl font-black">{stats.totalItems}</p>
                            </div>
                            <Package className="w-8 h-8 text-blue-200" />
                        </CardContent>
                    </Card>

                    <Card className="bg-gradient-to-br from-green-500 to-green-600 text-white">
                        <CardContent className="p-3 flex items-center justify-between">
                            <div>
                                <p className="text-green-100 text-xs uppercase tracking-wide">Item Discounts</p>
                                <p className="text-2xl font-black">{stats.activeItemDiscounts}</p>
                            </div>
                            <Tag className="w-8 h-8 text-green-200" />
                        </CardContent>
                    </Card>

                    <Card className="bg-gradient-to-br from-purple-500 to-purple-600 text-white">
                        <CardContent className="p-3 flex items-center justify-between">
                            <div>
                                <p className="text-purple-100 text-xs uppercase tracking-wide">Total Batches</p>
                                <p className="text-2xl font-black">{stats.totalBatches}</p>
                            </div>
                            <Layers className="w-8 h-8 text-purple-200" />
                        </CardContent>
                    </Card>

                    <Card className="bg-gradient-to-br from-emerald-500 to-emerald-600 text-white">
                        <CardContent className="p-3 flex items-center justify-between">
                            <div>
                                <p className="text-emerald-100 text-xs uppercase tracking-wide">Batch Discounts</p>
                                <p className="text-2xl font-black">{stats.activeBatchDiscounts}</p>
                            </div>
                            <Percent className="w-8 h-8 text-emerald-200" />
                        </CardContent>
                    </Card>

                    <Card className="bg-gradient-to-br from-amber-500 to-amber-600 text-white">
                        <CardContent className="p-3 flex items-center justify-between">
                            <div>
                                <p className="text-amber-100 text-xs uppercase tracking-wide">Expiring</p>
                                <p className="text-2xl font-black">{stats.expiringBatches}</p>
                            </div>
                            <AlertTriangle className="w-8 h-8 text-amber-200" />
                        </CardContent>
                    </Card>
                </div>

                {/* Main Content with Tabs - Full page */}
                <Card className="flex-1 flex flex-col overflow-hidden">
                    <CardHeader className="pb-3 flex-shrink-0">
                        <div className="flex items-center justify-between">
                            <div>
                                <CardTitle className="text-2xl flex items-center gap-2">
                                    <Tag className="w-7 h-7" /> Discount Manager
                                </CardTitle>
                                <CardDescription className="text-base mt-1">
                                    Manage discounts for items and batches. Batch discounts take priority over item discounts.
                                </CardDescription>
                            </div>
                        </div>
                    </CardHeader>

                    <CardContent className="flex-1 flex flex-col overflow-hidden p-0">
                        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
                            <div className="px-6 pb-3">
                                <TabsList className="h-12">
                                    <TabsTrigger value="items" className="flex items-center gap-2 text-base px-6 h-10">
                                        <Package className="w-5 h-5" />
                                        Item Discounts ({stats.activeItemDiscounts})
                                    </TabsTrigger>
                                    <TabsTrigger value="active" className="flex items-center gap-2 text-base px-6 h-10">
                                        <CheckCircle className="w-5 h-5" />
                                        Active Discounts ({activeDiscounts.length})
                                    </TabsTrigger>
                                </TabsList>
                            </div>

                            {/* Items Tab */}
                            <TabsContent value="items" className="flex-1 flex flex-col overflow-hidden mt-0 px-6">
                                <div className="flex gap-4 mb-4 flex-wrap items-center">
                                    <div className="relative flex-1 min-w-[300px]">
                                        <Search className="absolute left-4 top-4 h-5 w-5 text-muted-foreground" />
                                        <Input
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            placeholder="Search items by name or code..."
                                            className="pl-12 h-12 text-base"
                                        />
                                    </div>

                                    <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                                        <SelectTrigger className="w-[200px] h-12 text-base">
                                            <SelectValue placeholder="All Categories" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="all">All Categories</SelectItem>
                                            {categories.map(cat => (
                                                <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>

                                    <Select value={discountFilter} onValueChange={setDiscountFilter}>
                                        <SelectTrigger className="w-[180px] h-12 text-base">
                                            <SelectValue placeholder="All Statuses" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="all">All Statuses</SelectItem>
                                            <SelectItem value="active">Active Discounts</SelectItem>
                                            <SelectItem value="inactive">No Discount</SelectItem>
                                        </SelectContent>
                                    </Select>

                                    <Button variant="outline" onClick={loadItems} disabled={loading} className="h-12 px-5 text-base">
                                        <RefreshCw className={cn("w-5 h-5 mr-2", loading && "animate-spin")} />
                                        Refresh
                                    </Button>

                                    <Dialog open={showBulkDialog} onOpenChange={setShowBulkDialog}>
                                        <DialogTrigger asChild>
                                            <Button className="bg-gradient-to-r from-green-500 to-emerald-600 h-12 px-6 text-base font-semibold">
                                                <Zap className="w-5 h-5 mr-2" />
                                                Bulk Discount
                                            </Button>
                                        </DialogTrigger>
                                        <DialogContent className="max-w-2xl overflow-visible">
                                            <DialogHeader>
                                                <DialogTitle className="text-2xl flex items-center gap-2">
                                                    <Zap className="w-6 h-6 text-yellow-500 fill-yellow-500" />
                                                    Apply Bulk Discount
                                                </DialogTitle>
                                                <DialogDescription className="text-base">
                                                    Apply discount to {selectedItems.size > 0 ? <span className="font-bold text-primary">{selectedItems.size} selected items</span> : 'an entire category'}.
                                                </DialogDescription>
                                            </DialogHeader>
                                            <div className="space-y-5 py-4">
                                                {selectedItems.size === 0 && (
                                                    <div className="space-y-2">
                                                        <Label className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Apply to Category</Label>
                                                        <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                                                            <SelectTrigger className="h-12 text-base border-2 focus:ring-2 ring-primary/20"><SelectValue placeholder="Select a category..." /></SelectTrigger>
                                                            <SelectContent>
                                                                {categories.map(cat => (
                                                                    <SelectItem key={cat.id} value={cat.name} className="py-3 text-base">{cat.name}</SelectItem>
                                                                ))}
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                )}

                                                <div className="space-y-3">
                                                    <Label className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Discount Percentage</Label>
                                                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                                                        {discountPresets.map(preset => (
                                                            <Button
                                                                key={preset.value}
                                                                variant={discountPercent === preset.value.toString() ? "default" : "outline"}
                                                                className={cn(
                                                                    "h-10 text-sm font-bold transition-all",
                                                                    discountPercent === preset.value.toString() && "ring-2 ring-primary ring-offset-1 scale-105"
                                                                )}
                                                                onClick={() => setDiscountPercent(preset.value.toString())}
                                                            >
                                                                {preset.label}
                                                            </Button>
                                                        ))}
                                                    </div>
                                                    <div className="relative">
                                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-bold">%</span>
                                                        <Input
                                                            type="number"
                                                            value={discountPercent}
                                                            onChange={(e) => setDiscountPercent(e.target.value)}
                                                            placeholder="Enter custom percentage..."
                                                            min="0"
                                                            max="100"
                                                            className="h-12 pl-8 text-lg font-bold border-2 focus-visible:ring-2 ring-primary/20"
                                                        />
                                                    </div>
                                                </div>

                                                <div className="space-y-2">
                                                    <Label className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Reason</Label>
                                                    <Select value={discountReason} onValueChange={setDiscountReason}>
                                                        <SelectTrigger className="h-12 text-base border-2 focus:ring-2 ring-primary/20"><SelectValue placeholder="Select reason..." /></SelectTrigger>
                                                        <SelectContent>
                                                            {reasonPresets.map(reason => (
                                                                <SelectItem key={reason} value={reason} className="py-3 text-base">{reason}</SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                </div>

                                                <div className="grid grid-cols-2 gap-6">
                                                    <div className="space-y-2">
                                                        <Label className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Start Date</Label>
                                                        <Input
                                                            type="date"
                                                            value={discountStartDate}
                                                            onChange={(e) => setDiscountStartDate(e.target.value)}
                                                            className="h-12 text-base border-2 focus-visible:ring-2 ring-primary/20"
                                                        />
                                                    </div>
                                                    <div className="space-y-2">
                                                        <Label className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">End Date</Label>
                                                        <Input
                                                            type="date"
                                                            value={discountEndDate}
                                                            onChange={(e) => setDiscountEndDate(e.target.value)}
                                                            className="h-12 text-base border-2 focus-visible:ring-2 ring-primary/20"
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                            <DialogFooter className="gap-3 sm:gap-0">
                                                <Button variant="outline" size="lg" className="h-12 px-8" onClick={() => { setShowBulkDialog(false); resetForm(); }}>Cancel</Button>
                                                <Button size="lg" onClick={handleBulkDiscount} className="bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 h-12 px-8 font-bold text-lg shadow-md">
                                                    Apply Discount
                                                </Button>
                                            </DialogFooter>
                                        </DialogContent>
                                    </Dialog>
                                </div>

                                <div className="flex items-center gap-3 mb-3">
                                    <Checkbox
                                        checked={selectedItems.size === filteredItems.length && filteredItems.length > 0}
                                        onCheckedChange={(checked) => checked ? selectAll() : clearSelection()}
                                        className="w-5 h-5"
                                    />
                                    <span className="text-base text-muted-foreground">Select all ({filteredItems.length} items)</span>
                                    {selectedItems.size > 0 && (
                                        <Badge variant="secondary" className="text-base px-3 py-1">{selectedItems.size} selected</Badge>
                                    )}
                                </div>

                                <div className="border rounded-lg flex-1 flex flex-col overflow-hidden">
                                    <div className="overflow-auto flex-1">
                                        <table className="w-full">
                                            <thead className="bg-muted sticky top-0">
                                                <tr>
                                                    <th className="w-14 p-4"></th>
                                                    <th className="text-left p-4 text-base font-semibold">Item</th>
                                                    <th className="text-left p-4 text-base font-semibold">Category</th>
                                                    <th className="text-right p-4 text-base font-semibold">Price</th>
                                                    <th className="text-center p-4 text-base font-semibold">Discount</th>
                                                    <th className="text-center p-4 text-base font-semibold">Status</th>
                                                    <th className="text-center p-4 text-base font-semibold">Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {loading ? (
                                                    <tr><td colSpan={7} className="p-12 text-center text-lg">Loading...</td></tr>
                                                ) : paginatedItems.length === 0 ? (
                                                    <tr><td colSpan={7} className="p-12 text-center text-lg text-muted-foreground">No items found</td></tr>
                                                ) : (
                                                    paginatedItems.map((item) => {
                                                        const isActive = isDiscountActive(item);
                                                        return (
                                                            <tr key={item.item_id} className={cn("border-t hover:bg-accent transition-colors", isActive && "bg-green-500/20")}>
                                                                <td className="p-4">
                                                                    <Checkbox checked={selectedItems.has(item.item_id)} onCheckedChange={() => toggleItemSelection(item.item_id)} className="w-5 h-5" />
                                                                </td>
                                                                <td className="p-4">
                                                                    <div className="text-base font-semibold">{item.item_name}</div>
                                                                    <div className="text-sm text-muted-foreground font-mono">{item.item_code}</div>
                                                                </td>
                                                                <td className="p-4 text-base">{item.category_name || 'N/A'}</td>
                                                                <td className="p-4 text-right text-base font-semibold">{formatCurrency(item.selling_price)}</td>
                                                                <td className="p-4 text-center">
                                                                    {item.discount_percent ? (
                                                                        <Badge variant="destructive" className="text-sm px-3 py-1">{item.discount_percent}% OFF</Badge>
                                                                    ) : (
                                                                        <span className="text-muted-foreground text-base">-</span>
                                                                    )}
                                                                </td>
                                                                <td className="p-4 text-center">
                                                                    {isActive ? (
                                                                        <Badge variant="default" className="bg-green-600 text-sm px-3 py-1"><CheckCircle className="w-4 h-4 mr-1" />Active</Badge>
                                                                    ) : (
                                                                        <Badge variant="outline" className="text-sm px-3 py-1">None</Badge>
                                                                    )}
                                                                </td>
                                                                <td className="p-4 text-center">
                                                                    <div className="flex items-center justify-center gap-2">
                                                                        <Button variant="ghost" size="icon" onClick={() => openEditDialog(item)} className="h-10 w-10">
                                                                            <Edit className="w-5 h-5" />
                                                                        </Button>
                                                                        {item.discount_percent && item.discount_percent > 0 && (
                                                                            <Button variant="ghost" size="icon" onClick={() => handleClearDiscount(item)} className="text-destructive h-10 w-10">
                                                                                <Trash2 className="w-5 h-5" />
                                                                            </Button>
                                                                        )}
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        );
                                                    })
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                    <Pagination currentPage={itemPage} totalPages={totalItemPages} onPageChange={setItemPage} totalItems={filteredItems.length} />
                                </div>
                            </TabsContent>

                            {/* Active Discounts Tab */}
                            <TabsContent value="active" className="flex-1 flex flex-col overflow-hidden mt-0 px-6">
                                <div className="flex gap-4 mb-4 flex-wrap items-center">
                                    <div className="text-base text-muted-foreground">
                                        Showing all active discounts (both item-level and batch-level). Click to edit or delete.
                                    </div>
                                    <div className="ml-auto">
                                        <Button variant="outline" onClick={() => { loadItems(); loadBatches(); }} disabled={loading || batchLoading} className="h-12 px-5 text-base">
                                            <RefreshCw className={cn("w-5 h-5 mr-2", (loading || batchLoading) && "animate-spin")} />
                                            Refresh
                                        </Button>
                                    </div>
                                </div>

                                <div className="border rounded-lg flex-1 flex flex-col overflow-hidden">
                                    <div className="overflow-auto flex-1">
                                        <table className="w-full">
                                            <thead className="bg-muted sticky top-0">
                                                <tr>
                                                    <th className="text-left p-4 text-base font-semibold">Type</th>
                                                    <th className="text-left p-4 text-base font-semibold">Name</th>
                                                    <th className="text-left p-4 text-base font-semibold">Code</th>
                                                    <th className="text-center p-4 text-base font-semibold">Discount</th>
                                                    <th className="text-left p-4 text-base font-semibold">Reason</th>
                                                    <th className="text-center p-4 text-base font-semibold">Valid Until</th>
                                                    <th className="text-center p-4 text-base font-semibold">Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {loading || batchLoading ? (
                                                    <tr><td colSpan={7} className="p-12 text-center text-lg">Loading...</td></tr>
                                                ) : paginatedActiveDiscounts.length === 0 ? (
                                                    <tr><td colSpan={7} className="p-12 text-center text-lg text-muted-foreground">No active discounts found. Apply discounts from the "Item Discounts" tab.</td></tr>
                                                ) : (
                                                    paginatedActiveDiscounts.map((discount) => (
                                                        <tr key={discount.id} className={cn(
                                                            "border-t hover:bg-accent transition-colors",
                                                            discount.type === 'item' ? "bg-green-500/10" : "bg-purple-500/10"
                                                        )}>
                                                            <td className="p-4">
                                                                <Badge variant={discount.type === 'item' ? 'default' : 'secondary'} className={cn(
                                                                    "text-sm px-3 py-1",
                                                                    discount.type === 'item' ? 'bg-green-600' : 'bg-purple-600'
                                                                )}>
                                                                    {discount.type === 'item' ? (
                                                                        <><Package className="w-4 h-4 mr-1" />Item</>
                                                                    ) : (
                                                                        <><Layers className="w-4 h-4 mr-1" />Batch</>
                                                                    )}
                                                                </Badge>
                                                            </td>
                                                            <td className="p-4">
                                                                <div className="text-base font-semibold">{discount.name}</div>
                                                            </td>
                                                            <td className="p-4">
                                                                <div className="text-sm text-muted-foreground font-mono">{discount.code}</div>
                                                            </td>
                                                            <td className="p-4 text-center">
                                                                <Badge variant="destructive" className="text-sm px-3 py-1">{discount.discount_percent}% OFF</Badge>
                                                            </td>
                                                            <td className="p-4">
                                                                <div className="text-base">{discount.discount_reason || '-'}</div>
                                                            </td>
                                                            <td className="p-4 text-center">
                                                                {discount.discount_end_date ? (
                                                                    <div className="text-base">{format(parseISO(discount.discount_end_date), 'MMM dd, yyyy')}</div>
                                                                ) : (
                                                                    <span className="text-muted-foreground">No end date</span>
                                                                )}
                                                            </td>
                                                            <td className="p-4 text-center">
                                                                <div className="flex items-center justify-center gap-2">
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        onClick={() => {
                                                                            if (discount.type === 'item' && discount.originalItem) {
                                                                                openEditDialog(discount.originalItem);
                                                                            } else if (discount.type === 'batch' && discount.originalBatch) {
                                                                                openBatchEditDialog(discount.originalBatch);
                                                                            }
                                                                        }}
                                                                        className="h-10 w-10"
                                                                    >
                                                                        <Edit className="w-5 h-5" />
                                                                    </Button>
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        onClick={() => {
                                                                            if (discount.type === 'item' && discount.originalItem) {
                                                                                handleClearDiscount(discount.originalItem);
                                                                            } else if (discount.type === 'batch' && discount.originalBatch) {
                                                                                handleClearBatchDiscount(discount.originalBatch);
                                                                            }
                                                                        }}
                                                                        className="text-destructive h-10 w-10"
                                                                    >
                                                                        <Trash2 className="w-5 h-5" />
                                                                    </Button>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    ))
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                    {activeDiscounts.length > 0 && (
                                        <Pagination currentPage={activeDiscountPage} totalPages={totalActiveDiscountPages} onPageChange={setActiveDiscountPage} totalItems={activeDiscounts.length} />
                                    )}
                                </div>
                            </TabsContent>
                        </Tabs>
                    </CardContent>
                </Card>

                {/* Single Item Edit Dialog - Now with Tabs */}
                <Dialog open={showSingleDialog} onOpenChange={setShowSingleDialog}>
                    <DialogContent className="max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-3 text-2xl">
                                <Tag className="w-7 h-7 text-red-500" />
                                {editingItem ? `Edit Discount: ${editingItem.item_name}` : 'Set Discount'}
                            </DialogTitle>
                        </DialogHeader>

                        <Tabs value={editDialogTab} onValueChange={setEditDialogTab} className="flex-1 flex flex-col overflow-hidden">
                            <TabsList className="grid w-full grid-cols-2 h-12 mb-4">
                                <TabsTrigger value="item" className="text-base h-10">
                                    <Package className="w-5 h-5 mr-2" />
                                    Item Discount
                                </TabsTrigger>
                                <TabsTrigger value="batches" className="text-base h-10">
                                    <Layers className="w-5 h-5 mr-2" />
                                    Batch Discounts ({itemBatches.length})
                                </TabsTrigger>
                            </TabsList>

                            {/* Item Discount Tab */}
                            <TabsContent value="item" className="flex-1 overflow-auto mt-0">
                                <div className="space-y-5">
                                    {editingItem && (
                                        <div className="p-4 rounded-xl bg-muted">
                                            <div className="text-sm text-muted-foreground">Current Price</div>
                                            <div className="text-2xl font-bold">{formatCurrency(editingItem.selling_price)}</div>
                                        </div>
                                    )}
                                    <div>
                                        <Label className="text-base font-semibold">Discount Percentage</Label>
                                        <div className="flex gap-2 mb-2 mt-2 flex-wrap">
                                            {discountPresets.map(preset => (
                                                <Button
                                                    key={preset.value}
                                                    variant={discountPercent === preset.value.toString() ? "default" : "outline"}
                                                    className="h-11 px-4 text-base font-bold"
                                                    onClick={() => setDiscountPercent(preset.value.toString())}
                                                >
                                                    {preset.label}
                                                </Button>
                                            ))}
                                        </div>
                                        <Input
                                            type="number"
                                            value={discountPercent}
                                            onChange={(e) => setDiscountPercent(e.target.value)}
                                            placeholder="Custom percentage..."
                                            min="0"
                                            max="100"
                                            className="h-11 text-base"
                                        />
                                    </div>
                                    {discountPercent && editingItem && (
                                        <div className="p-4 rounded-xl bg-green-500/10 border-2 border-green-500/30">
                                            <div className="flex items-center justify-between">
                                                <span className="text-base text-green-700 dark:text-green-400 font-medium">New Price:</span>
                                                <span className="text-2xl font-bold text-green-700 dark:text-green-400">
                                                    {formatCurrency(
                                                        (typeof editingItem.selling_price === 'string' ? parseFloat(editingItem.selling_price) : editingItem.selling_price) *
                                                        (1 - parseFloat(discountPercent) / 100)
                                                    )}
                                                </span>
                                            </div>
                                        </div>
                                    )}
                                    <div>
                                        <Label className="text-base font-semibold">Reason</Label>
                                        <Select value={discountReason} onValueChange={setDiscountReason}>
                                            <SelectTrigger className="h-11 text-base mt-1"><SelectValue placeholder="Select reason..." /></SelectTrigger>
                                            <SelectContent>
                                                {reasonPresets.map(reason => (
                                                    <SelectItem key={reason} value={reason} className="text-sm py-2">{reason}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <Label className="text-base font-semibold">Start Date</Label>
                                            <Input type="date" value={discountStartDate} onChange={(e) => setDiscountStartDate(e.target.value)} className="h-11 text-base mt-1" />
                                        </div>
                                        <div>
                                            <Label className="text-base font-semibold">End Date</Label>
                                            <Input type="date" value={discountEndDate} onChange={(e) => setDiscountEndDate(e.target.value)} className="h-11 text-base mt-1" />
                                        </div>
                                    </div>
                                    <div className="flex justify-end gap-3 pt-2">
                                        <Button variant="outline" className="h-11 px-6 text-base" onClick={() => { setShowSingleDialog(false); resetForm(); }}>Cancel</Button>
                                        <Button className="h-11 px-6 text-base bg-green-600 hover:bg-green-700 font-semibold" onClick={handleSingleDiscount}>Save Item Discount</Button>
                                    </div>
                                </div>
                            </TabsContent>

                            {/* Batch Discounts Tab */}
                            <TabsContent value="batches" className="flex-1 overflow-auto mt-0">
                                <div className="space-y-4">
                                    <div className="text-sm text-muted-foreground">
                                        Batches are shown in LIFO order (newest first). Select a batch to apply discount.
                                    </div>

                                    {itemBatchesLoading ? (
                                        <div className="text-center py-8 text-muted-foreground">Loading batches...</div>
                                    ) : itemBatches.length === 0 ? (
                                        <div className="text-center py-8 text-muted-foreground">No active batches for this item</div>
                                    ) : (
                                        <div className="border rounded-lg max-h-[200px] overflow-auto">
                                            <table className="w-full text-sm">
                                                <thead className="bg-muted sticky top-0">
                                                    <tr>
                                                        <th className="text-left p-3">Batch</th>
                                                        <th className="text-center p-3">Qty</th>
                                                        <th className="text-center p-3">Expiry</th>
                                                        <th className="text-center p-3">Discount</th>
                                                        <th className="text-center p-3">Action</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {itemBatches.map((batch, idx) => (
                                                        <tr
                                                            key={batch.id}
                                                            className={cn(
                                                                "border-t hover:bg-accent cursor-pointer transition-colors",
                                                                selectedBatchForEdit?.id === batch.id && "bg-blue-50 dark:bg-blue-900/20"
                                                            )}
                                                            onClick={() => selectBatchForEdit(batch)}
                                                        >
                                                            <td className="p-3">
                                                                <div className="font-medium">{batch.batch_code}</div>
                                                                {idx === 0 && <Badge variant="secondary" className="text-xs">Latest</Badge>}
                                                            </td>
                                                            <td className="p-3 text-center">{batch.quantity_remaining} {batch.unit}</td>
                                                            <td className="p-3 text-center">
                                                                {batch.expiry_date ? format(parseISO(batch.expiry_date), 'MMM dd, yy') : '-'}
                                                            </td>
                                                            <td className="p-3 text-center">
                                                                {batch.discount_percent && batch.discount_percent > 0 ? (
                                                                    <Badge variant="destructive">{batch.discount_percent}%</Badge>
                                                                ) : '-'}
                                                            </td>
                                                            <td className="p-3 text-center">
                                                                <Button
                                                                    size="sm"
                                                                    variant={selectedBatchForEdit?.id === batch.id ? "default" : "outline"}
                                                                    onClick={(e) => { e.stopPropagation(); selectBatchForEdit(batch); }}
                                                                >
                                                                    Select
                                                                </Button>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}

                                    {/* Batch Discount Form */}
                                    {selectedBatchForEdit && (
                                        <div className="border-2 border-purple-500/30 rounded-xl p-4 bg-purple-500/10 space-y-4">
                                            <div className="flex items-center justify-between">
                                                <div className="font-semibold text-purple-700 dark:text-purple-300">
                                                    Editing: {selectedBatchForEdit.batch_code}
                                                </div>
                                                <Button variant="ghost" size="sm" onClick={() => setSelectedBatchForEdit(null)}>
                                                    ✕ Clear
                                                </Button>
                                            </div>
                                            <div>
                                                <Label className="text-sm font-semibold">Discount Percentage</Label>
                                                <div className="flex gap-2 mb-2 mt-1 flex-wrap">
                                                    {discountPresets.map(preset => (
                                                        <Button
                                                            key={preset.value}
                                                            variant={discountPercent === preset.value.toString() ? "default" : "outline"}
                                                            size="sm"
                                                            onClick={() => setDiscountPercent(preset.value.toString())}
                                                        >
                                                            {preset.label}
                                                        </Button>
                                                    ))}
                                                </div>
                                                <Input
                                                    type="number"
                                                    value={discountPercent}
                                                    onChange={(e) => setDiscountPercent(e.target.value)}
                                                    placeholder="Custom percentage..."
                                                    min="0"
                                                    max="100"
                                                    className="h-10"
                                                />
                                            </div>
                                            <div>
                                                <Label className="text-sm font-semibold">Reason</Label>
                                                <Select value={discountReason} onValueChange={setDiscountReason}>
                                                    <SelectTrigger className="h-10 mt-1"><SelectValue placeholder="Select reason..." /></SelectTrigger>
                                                    <SelectContent>
                                                        {reasonPresets.map(reason => (
                                                            <SelectItem key={reason} value={reason}>{reason}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            <div className="grid grid-cols-2 gap-3">
                                                <div>
                                                    <Label className="text-sm font-semibold">Start Date</Label>
                                                    <Input type="date" value={discountStartDate} onChange={(e) => setDiscountStartDate(e.target.value)} className="h-10 mt-1" />
                                                </div>
                                                <div>
                                                    <Label className="text-sm font-semibold">End Date</Label>
                                                    <Input type="date" value={discountEndDate} onChange={(e) => setDiscountEndDate(e.target.value)} className="h-10 mt-1" />
                                                </div>
                                            </div>
                                            <div className="flex justify-end">
                                                <Button className="bg-purple-600 hover:bg-purple-700" onClick={handleSaveBatchDiscountInDialog}>
                                                    Save Batch Discount
                                                </Button>
                                            </div>
                                        </div>
                                    )}

                                    {!selectedBatchForEdit && itemBatches.length > 0 && (
                                        <div className="text-center text-sm text-muted-foreground py-4">
                                            Click on a batch row to select it for discount editing
                                        </div>
                                    )}
                                </div>
                            </TabsContent>
                        </Tabs>
                    </DialogContent>
                </Dialog>

                {/* Batch Edit Dialog */}
                <Dialog open={showBatchDialog} onOpenChange={setShowBatchDialog}>
                    <DialogContent className="max-w-xl">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-3 text-2xl">
                                <Layers className="w-7 h-7 text-purple-500" />
                                {editingBatch ? `Edit Batch Discount: ${editingBatch.batch_code}` : 'Set Batch Discount'}
                            </DialogTitle>
                        </DialogHeader>
                        <div className="space-y-6 py-4">
                            {editingBatch && (
                                <div className="p-5 rounded-xl bg-muted space-y-2">
                                    <div className="text-xl font-bold">{editingBatch.item_name}</div>
                                    <div className="text-lg text-muted-foreground">
                                        Batch: {editingBatch.batch_code} • Qty: {editingBatch.quantity_remaining} {editingBatch.unit}
                                    </div>
                                    {editingBatch.expiry_date && (
                                        <div className="text-lg text-amber-600 font-medium">
                                            Expires: {format(parseISO(editingBatch.expiry_date), 'MMM dd, yyyy')}
                                        </div>
                                    )}
                                    {editingBatch.cost_price && (
                                        <div className="text-lg">Cost: {formatCurrency(editingBatch.cost_price)}</div>
                                    )}
                                </div>
                            )}
                            <div>
                                <Label className="text-lg font-semibold">Discount Percentage</Label>
                                <div className="flex gap-3 mb-3 mt-3">
                                    {discountPresets.map(preset => (
                                        <Button
                                            key={preset.value}
                                            variant={discountPercent === preset.value.toString() ? "default" : "outline"}
                                            className={cn(
                                                "h-14 px-6 text-lg font-bold",
                                                discountPercent === preset.value.toString() && "ring-2 ring-primary ring-offset-2"
                                            )}
                                            onClick={() => setDiscountPercent(preset.value.toString())}
                                        >
                                            {preset.label}
                                        </Button>
                                    ))}
                                </div>
                                <Input
                                    type="number"
                                    value={discountPercent}
                                    onChange={(e) => setDiscountPercent(e.target.value)}
                                    placeholder="Custom percentage..."
                                    min="0"
                                    max="100"
                                    className="h-14 text-lg"
                                />
                            </div>
                            <div>
                                <Label className="text-lg font-semibold">Reason</Label>
                                <Select value={discountReason} onValueChange={setDiscountReason}>
                                    <SelectTrigger className="h-14 text-lg mt-2"><SelectValue placeholder="Select reason..." /></SelectTrigger>
                                    <SelectContent>
                                        {reasonPresets.map(reason => (
                                            <SelectItem key={reason} value={reason} className="text-base py-3">{reason}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid grid-cols-2 gap-6">
                                <div>
                                    <Label className="text-lg font-semibold">Start Date</Label>
                                    <Input type="date" value={discountStartDate} onChange={(e) => setDiscountStartDate(e.target.value)} className="h-14 text-lg mt-2" />
                                </div>
                                <div>
                                    <Label className="text-lg font-semibold">End Date</Label>
                                    <Input type="date" value={discountEndDate} onChange={(e) => setDiscountEndDate(e.target.value)} className="h-14 text-lg mt-2" />
                                </div>
                            </div>
                        </div>
                        <DialogFooter className="gap-3 pt-4">
                            <Button variant="outline" className="h-14 px-8 text-lg" onClick={() => { setShowBatchDialog(false); resetForm(); }}>Cancel</Button>
                            <Button className="h-14 px-8 text-lg bg-purple-600 hover:bg-purple-700 font-semibold" onClick={handleBatchDiscount}>Save Batch Discount</Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </main>
            <Footer />
        </div>
    );
};

export default DiscountManager;
