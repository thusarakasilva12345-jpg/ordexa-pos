import { useState, useEffect, useMemo, useRef } from "react";
import Footer from "@/components/Footer";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import {
    listVouchers,
    createVoucher,
    updateVoucher,
    deleteVoucher,
    getVoucherStats,
    generateVoucherCode,
    type Voucher,
    type CreateVoucherData,
    type VoucherStats
} from "@/lib/voucherApi";
import {
    Search, Tag, Percent, Plus, Trash2, Edit, Eye,
    CheckCircle, XCircle, Clock, RefreshCw, Ticket,
    ChevronLeft, ChevronRight, QrCode, Barcode,
    Copy, Download, Printer, Filter, Calendar,
    DollarSign, Users, TrendingUp, Gift, AlertTriangle
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { format, parseISO, isAfter, isBefore } from "date-fns";
import { cn } from "@/lib/utils";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';

const ITEMS_PER_PAGE = 10;

const VouchersPage = () => {
    // State
    const [vouchers, setVouchers] = useState<Voucher[]>([]);
    const [stats, setStats] = useState<VoucherStats>({
        total_vouchers: 0,
        active_vouchers: 0,
        expired_vouchers: 0,
        total_redemptions: 0,
        total_discount_given: 0
    });
    const [loading, setLoading] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState<string>("all");
    const [currentPage, setCurrentPage] = useState(1);

    // Dialog states
    const [showCreateDialog, setShowCreateDialog] = useState(false);
    const [showEditDialog, setShowEditDialog] = useState(false);
    const [showPreviewDialog, setShowPreviewDialog] = useState(false);
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [selectedVoucher, setSelectedVoucher] = useState<Voucher | null>(null);

    // Form states
    const [formData, setFormData] = useState<CreateVoucherData>({
        voucher_code: "",
        voucher_type: "percentage",
        value: 0,
        min_purchase_amount: 0,
        max_discount_amount: 0,
        description: "",
        issuer_name: "",
        issuer_contact: "",
        valid_from: new Date().toISOString().split('T')[0],
        valid_until: "",
        usage_limit: 1, // Default to one-time use
        notes: ""
    });
    const [isSubmitting, setIsSubmitting] = useState(false);

    // QR/Barcode refs
    const qrCanvasRef = useRef<HTMLCanvasElement>(null);
    const barcodeRef = useRef<SVGSVGElement>(null);

    const formatCurrency = (amount: number | string) => {
        const num = typeof amount === 'string' ? parseFloat(amount) : amount;
        return `Rs. ${num.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    };

    useEffect(() => {
        loadVouchers();
        loadStats();
    }, []);

    useEffect(() => {
        setCurrentPage(1);
    }, [searchQuery, statusFilter]);

    // Generate QR code when preview dialog opens
    useEffect(() => {
        if (showPreviewDialog && selectedVoucher) {
            // Small delay to ensure canvas is mounted in the DOM
            const timer = setTimeout(() => {
                if (qrCanvasRef.current) {
                    QRCode.toCanvas(qrCanvasRef.current, selectedVoucher.voucher_code, {
                        width: 200,
                        margin: 2,
                        color: {
                            dark: '#1a1a2e',
                            light: '#ffffff'
                        }
                    }).catch((err: any) => {
                        console.error('Error generating QR code:', err);
                    });
                }
            }, 100);
            return () => clearTimeout(timer);
        }
    }, [showPreviewDialog, selectedVoucher]);

    // Generate barcode when preview dialog opens
    useEffect(() => {
        if (showPreviewDialog && selectedVoucher) {
            // Small delay to ensure SVG is mounted in the DOM
            const timer = setTimeout(() => {
                if (barcodeRef.current) {
                    try {
                        JsBarcode(barcodeRef.current, selectedVoucher.voucher_code, {
                            format: "CODE128",
                            width: 2,
                            height: 60,
                            displayValue: true,
                            fontSize: 14,
                            margin: 10
                        });
                    } catch (error) {
                        console.error('Error generating barcode:', error);
                    }
                }
            }, 100);
            return () => clearTimeout(timer);
        }
    }, [showPreviewDialog, selectedVoucher]);

    const loadVouchers = async () => {
        try {
            setLoading(true);
            const response = await listVouchers({
                status: statusFilter !== 'all' ? statusFilter : undefined,
                search: searchQuery || undefined,
                page: currentPage,
                limit: ITEMS_PER_PAGE
            });
            setVouchers(response.vouchers);
        } catch (error) {
            console.error('Failed to load vouchers:', error);
            toast({ title: "Error", description: "Failed to load vouchers", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    const loadStats = async () => {
        try {
            const statsData = await getVoucherStats();
            setStats(statsData);
        } catch (error) {
            console.error('Failed to load stats:', error);
        }
    };

    // Filtered vouchers
    const filteredVouchers = useMemo(() => {
        let filtered = vouchers;
        if (searchQuery) {
            const query = searchQuery.toLowerCase();
            filtered = filtered.filter(v =>
                v.voucher_code.toLowerCase().includes(query) ||
                v.issuer_name.toLowerCase().includes(query) ||
                v.description?.toLowerCase().includes(query)
            );
        }
        if (statusFilter !== "all") {
            filtered = filtered.filter(v => v.status === statusFilter);
        }
        return filtered;
    }, [vouchers, searchQuery, statusFilter]);

    // Paginated vouchers
    const paginatedVouchers = useMemo(() => {
        const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
        return filteredVouchers.slice(startIndex, startIndex + ITEMS_PER_PAGE);
    }, [filteredVouchers, currentPage]);

    const totalPages = Math.ceil(filteredVouchers.length / ITEMS_PER_PAGE);

    const resetForm = () => {
        setFormData({
            voucher_code: "",
            voucher_type: "percentage",
            value: 0,
            min_purchase_amount: 0,
            max_discount_amount: 0,
            description: "",
            issuer_name: "",
            issuer_contact: "",
            valid_from: new Date().toISOString().split('T')[0],
            valid_until: "",
            usage_limit: 1, // Default to one-time use
            notes: ""
        });
    };

    const handleGenerateCode = () => {
        const code = generateVoucherCode("VCH");
        setFormData(prev => ({ ...prev, voucher_code: code }));
    };

    const handleCreateVoucher = async () => {
        if (!formData.issuer_name) {
            toast({ title: "Error", description: "Issuer name is required", variant: "destructive" });
            return;
        }
        if (!formData.value || formData.value <= 0) {
            toast({ title: "Error", description: "Value must be greater than 0", variant: "destructive" });
            return;
        }
        if (!formData.valid_until) {
            toast({ title: "Error", description: "Valid until date is required", variant: "destructive" });
            return;
        }

        setIsSubmitting(true);
        try {
            await createVoucher({
                ...formData,
                voucher_code: formData.voucher_code || undefined
            });
            toast({ title: "Success", description: "Voucher created successfully" });
            setShowCreateDialog(false);
            resetForm();
            loadVouchers();
            loadStats();
        } catch (error: any) {
            console.error('Failed to create voucher:', error);
            toast({ title: "Error", description: error.message || "Failed to create voucher", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleUpdateVoucher = async () => {
        if (!selectedVoucher) return;

        setIsSubmitting(true);
        try {
            await updateVoucher(selectedVoucher.id, {
                voucher_type: formData.voucher_type,
                value: formData.value,
                min_purchase_amount: formData.min_purchase_amount,
                max_discount_amount: formData.max_discount_amount,
                description: formData.description,
                issuer_name: formData.issuer_name,
                issuer_contact: formData.issuer_contact,
                valid_from: formData.valid_from,
                valid_until: formData.valid_until,
                usage_limit: formData.usage_limit,
                notes: formData.notes
            });
            toast({ title: "Success", description: "Voucher updated successfully" });
            setShowEditDialog(false);
            setSelectedVoucher(null);
            resetForm();
            loadVouchers();
        } catch (error: any) {
            console.error('Failed to update voucher:', error);
            toast({ title: "Error", description: error.message || "Failed to update voucher", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteVoucher = async () => {
        if (!selectedVoucher) return;

        setIsSubmitting(true);
        try {
            await deleteVoucher(selectedVoucher.id);
            toast({ title: "Success", description: "Voucher deleted successfully" });
            setShowDeleteDialog(false);
            setSelectedVoucher(null);
            loadVouchers();
            loadStats();
        } catch (error: any) {
            console.error('Failed to delete voucher:', error);
            toast({ title: "Error", description: error.message || "Failed to delete voucher", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };

    const openEditDialog = (voucher: Voucher) => {
        setSelectedVoucher(voucher);
        setFormData({
            voucher_code: voucher.voucher_code,
            voucher_type: voucher.voucher_type,
            value: voucher.value,
            min_purchase_amount: voucher.min_purchase_amount || 0,
            max_discount_amount: voucher.max_discount_amount || 0,
            description: voucher.description || "",
            issuer_name: voucher.issuer_name,
            issuer_contact: voucher.issuer_contact || "",
            valid_from: voucher.valid_from.split('T')[0],
            valid_until: voucher.valid_until.split('T')[0],
            usage_limit: voucher.usage_limit,
            notes: voucher.notes || ""
        });
        setShowEditDialog(true);
    };

    const openPreviewDialog = (voucher: Voucher) => {
        setSelectedVoucher(voucher);
        setShowPreviewDialog(true);
    };

    const openDeleteDialog = (voucher: Voucher) => {
        setSelectedVoucher(voucher);
        setShowDeleteDialog(true);
    };

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text);
        toast({ title: "Copied!", description: "Voucher code copied to clipboard" });
    };

    const downloadQRCode = () => {
        if (qrCanvasRef.current) {
            const link = document.createElement('a');
            link.download = `voucher-${selectedVoucher?.voucher_code}-qr.png`;
            link.href = qrCanvasRef.current.toDataURL();
            link.click();
        }
    };

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'active':
                return <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/20"><CheckCircle className="w-3 h-3 mr-1" /> Active</Badge>;
            case 'inactive':
                return <Badge className="bg-slate-500/10 text-slate-600 border-slate-500/30 hover:bg-slate-500/20"><XCircle className="w-3 h-3 mr-1" /> Inactive</Badge>;
            case 'expired':
                return <Badge className="bg-red-500/10 text-red-600 border-red-500/30 hover:bg-red-500/20"><Clock className="w-3 h-3 mr-1" /> Expired</Badge>;
            case 'fully_redeemed':
                return <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/30 hover:bg-amber-500/20"><Gift className="w-3 h-3 mr-1" /> Fully Redeemed</Badge>;
            default:
                return <Badge variant="outline">{status}</Badge>;
        }
    };

    // Pagination component
    const Pagination = () => (
        <div className="flex items-center justify-between px-6 py-4 border-t bg-muted/50">
            <div className="text-base text-muted-foreground">
                Showing {Math.min(((currentPage - 1) * ITEMS_PER_PAGE) + 1, filteredVouchers.length)} - {Math.min(currentPage * ITEMS_PER_PAGE, filteredVouchers.length)} of {filteredVouchers.length}
            </div>
            <div className="flex items-center gap-3">
                <Button
                    variant="outline"
                    size="lg"
                    onClick={() => setCurrentPage(p => p - 1)}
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
                                onClick={() => setCurrentPage(pageNum)}
                            >
                                {pageNum}
                            </Button>
                        );
                    })}
                </div>
                <Button
                    variant="outline"
                    size="lg"
                    onClick={() => setCurrentPage(p => p + 1)}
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
            <PageHeaderWithNotifications title="Voucher Manager" />
            <main className="px-6 py-4 flex-1 flex flex-col">
                {/* Stats Overview - Premium Cards */}
                <div className="grid grid-cols-5 gap-4 mb-6">
                    <Card className="relative overflow-hidden bg-gradient-to-br from-violet-500 via-violet-600 to-purple-700 text-white border-0 shadow-xl">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/2" />
                        <CardContent className="p-5 flex items-center justify-between relative z-10">
                            <div>
                                <p className="text-violet-100 text-sm font-medium uppercase tracking-wider">Total Vouchers</p>
                                <p className="text-4xl font-black mt-1">{stats.total_vouchers}</p>
                            </div>
                            <div className="w-14 h-14 bg-white/20 rounded-2xl flex items-center justify-center backdrop-blur-sm">
                                <Ticket className="w-7 h-7" />
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="relative overflow-hidden bg-gradient-to-br from-emerald-500 via-emerald-600 to-green-700 text-white border-0 shadow-xl">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/2" />
                        <CardContent className="p-5 flex items-center justify-between relative z-10">
                            <div>
                                <p className="text-emerald-100 text-sm font-medium uppercase tracking-wider">Active</p>
                                <p className="text-4xl font-black mt-1">{stats.active_vouchers}</p>
                            </div>
                            <div className="w-14 h-14 bg-white/20 rounded-2xl flex items-center justify-center backdrop-blur-sm">
                                <CheckCircle className="w-7 h-7" />
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="relative overflow-hidden bg-gradient-to-br from-rose-500 via-rose-600 to-red-700 text-white border-0 shadow-xl">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/2" />
                        <CardContent className="p-5 flex items-center justify-between relative z-10">
                            <div>
                                <p className="text-rose-100 text-sm font-medium uppercase tracking-wider">Expired</p>
                                <p className="text-4xl font-black mt-1">{stats.expired_vouchers}</p>
                            </div>
                            <div className="w-14 h-14 bg-white/20 rounded-2xl flex items-center justify-center backdrop-blur-sm">
                                <AlertTriangle className="w-7 h-7" />
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="relative overflow-hidden bg-gradient-to-br from-amber-500 via-amber-600 to-orange-700 text-white border-0 shadow-xl">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/2" />
                        <CardContent className="p-5 flex items-center justify-between relative z-10">
                            <div>
                                <p className="text-amber-100 text-sm font-medium uppercase tracking-wider">Redemptions</p>
                                <p className="text-4xl font-black mt-1">{stats.total_redemptions}</p>
                            </div>
                            <div className="w-14 h-14 bg-white/20 rounded-2xl flex items-center justify-center backdrop-blur-sm">
                                <TrendingUp className="w-7 h-7" />
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="relative overflow-hidden bg-gradient-to-br from-cyan-500 via-cyan-600 to-blue-700 text-white border-0 shadow-xl">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/2" />
                        <CardContent className="p-5 flex items-center justify-between relative z-10">
                            <div>
                                <p className="text-cyan-100 text-sm font-medium uppercase tracking-wider">Total Saved</p>
                                <p className="text-3xl font-black mt-1">{formatCurrency(stats.total_discount_given)}</p>
                            </div>
                            <div className="w-14 h-14 bg-white/20 rounded-2xl flex items-center justify-center backdrop-blur-sm">
                                <DollarSign className="w-7 h-7" />
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Main Content Card */}
                <Card className="flex-1 flex flex-col overflow-hidden shadow-xl border-0 bg-card/95 backdrop-blur-sm">
                    <CardHeader className="pb-4 flex-shrink-0 border-b bg-gradient-to-r from-muted/50 to-transparent">
                        <div className="flex items-center justify-between">
                            <div>
                                <CardTitle className="text-2xl flex items-center gap-3">
                                    <div className="w-10 h-10 bg-gradient-to-br from-violet-500 to-purple-600 rounded-xl flex items-center justify-center shadow-lg">
                                        <Ticket className="w-5 h-5 text-white" />
                                    </div>
                                    Voucher Management
                                </CardTitle>
                                <CardDescription className="text-base mt-1">
                                    Create, manage, and track vouchers with QR codes and barcodes
                                </CardDescription>
                            </div>
                            <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
                                <DialogTrigger asChild>
                                    <Button className="bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 h-12 px-6 text-base font-semibold shadow-lg">
                                        <Plus className="w-5 h-5 mr-2" />
                                        Create Voucher
                                    </Button>
                                </DialogTrigger>
                                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                                    <DialogHeader>
                                        <DialogTitle className="text-xl flex items-center gap-2">
                                            <Ticket className="w-6 h-6 text-violet-500" />
                                            Create New Voucher
                                        </DialogTitle>
                                        <DialogDescription>
                                            Fill in the details to create a new voucher with QR code and barcode
                                        </DialogDescription>
                                    </DialogHeader>

                                    <div className="grid gap-6 py-4">
                                        {/* Voucher Code */}
                                        <div className="space-y-2">
                                            <Label htmlFor="voucher_code">Voucher Code</Label>
                                            <div className="flex gap-2">
                                                <Input
                                                    id="voucher_code"
                                                    value={formData.voucher_code}
                                                    onChange={(e) => setFormData(prev => ({ ...prev, voucher_code: e.target.value.toUpperCase() }))}
                                                    placeholder="Auto-generated if empty"
                                                    className="h-11 text-base font-mono"
                                                />
                                                <Button type="button" variant="outline" onClick={handleGenerateCode} className="h-11 px-4">
                                                    Generate
                                                </Button>
                                            </div>
                                        </div>

                                        {/* Voucher Type & Value */}
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="space-y-2">
                                                <Label>Voucher Type</Label>
                                                <Select
                                                    value={formData.voucher_type}
                                                    onValueChange={(v: 'percentage' | 'fixed_amount') => setFormData(prev => ({ ...prev, voucher_type: v }))}
                                                >
                                                    <SelectTrigger className="h-11 text-base">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="percentage">
                                                            <span className="flex items-center gap-2">
                                                                <Percent className="w-4 h-4" /> Percentage
                                                            </span>
                                                        </SelectItem>
                                                        <SelectItem value="fixed_amount">
                                                            <span className="flex items-center gap-2">
                                                                <DollarSign className="w-4 h-4" /> Fixed Amount
                                                            </span>
                                                        </SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            <div className="space-y-2">
                                                <Label htmlFor="value">
                                                    {formData.voucher_type === 'percentage' ? 'Discount (%)' : 'Amount (Rs.)'}
                                                </Label>
                                                <Input
                                                    id="value"
                                                    type="number"
                                                    value={formData.value || ''}
                                                    onChange={(e) => setFormData(prev => ({ ...prev, value: parseFloat(e.target.value) || 0 }))}
                                                    placeholder={formData.voucher_type === 'percentage' ? 'e.g., 10' : 'e.g., 500'}
                                                    className="h-11 text-base"
                                                    min={0}
                                                    max={formData.voucher_type === 'percentage' ? 100 : undefined}
                                                />
                                            </div>
                                        </div>

                                        {/* Min Purchase & Max Discount */}
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="space-y-2">
                                                <Label htmlFor="min_purchase">Minimum Purchase (Rs.)</Label>
                                                <Input
                                                    id="min_purchase"
                                                    type="number"
                                                    value={formData.min_purchase_amount || ''}
                                                    onChange={(e) => setFormData(prev => ({ ...prev, min_purchase_amount: parseFloat(e.target.value) || 0 }))}
                                                    placeholder="0 for no minimum"
                                                    className="h-11 text-base"
                                                    min={0}
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label htmlFor="max_discount">Max Discount (Rs.)</Label>
                                                <Input
                                                    id="max_discount"
                                                    type="number"
                                                    value={formData.max_discount_amount || ''}
                                                    onChange={(e) => setFormData(prev => ({ ...prev, max_discount_amount: parseFloat(e.target.value) || 0 }))}
                                                    placeholder="0 for no limit"
                                                    className="h-11 text-base"
                                                    min={0}
                                                />
                                            </div>
                                        </div>

                                        {/* Issuer Details */}
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="space-y-2">
                                                <Label htmlFor="issuer_name">Issuer Name *</Label>
                                                <Input
                                                    id="issuer_name"
                                                    value={formData.issuer_name}
                                                    onChange={(e) => setFormData(prev => ({ ...prev, issuer_name: e.target.value }))}
                                                    placeholder="Company or person issuing"
                                                    className="h-11 text-base"
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label htmlFor="issuer_contact">Issuer Contact</Label>
                                                <Input
                                                    id="issuer_contact"
                                                    value={formData.issuer_contact}
                                                    onChange={(e) => setFormData(prev => ({ ...prev, issuer_contact: e.target.value }))}
                                                    placeholder="Phone or email"
                                                    className="h-11 text-base"
                                                />
                                            </div>
                                        </div>

                                        {/* Validity Period */}
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="space-y-2">
                                                <Label htmlFor="valid_from">Valid From *</Label>
                                                <Input
                                                    id="valid_from"
                                                    type="date"
                                                    value={formData.valid_from}
                                                    onChange={(e) => setFormData(prev => ({ ...prev, valid_from: e.target.value }))}
                                                    className="h-11 text-base"
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label htmlFor="valid_until">Valid Until *</Label>
                                                <Input
                                                    id="valid_until"
                                                    type="date"
                                                    value={formData.valid_until}
                                                    onChange={(e) => setFormData(prev => ({ ...prev, valid_until: e.target.value }))}
                                                    className="h-11 text-base"
                                                />
                                            </div>
                                        </div>

                                        {/* Usage Limit */}
                                        <div className="space-y-2">
                                            <Label htmlFor="usage_limit">Usage Limit</Label>
                                            <Input
                                                id="usage_limit"
                                                type="number"
                                                value={formData.usage_limit || ''}
                                                onChange={(e) => setFormData(prev => ({ ...prev, usage_limit: parseInt(e.target.value) || undefined }))}
                                                placeholder="Leave empty for unlimited"
                                                className="h-11 text-base"
                                                min={1}
                                            />
                                        </div>

                                        {/* Description */}
                                        <div className="space-y-2">
                                            <Label htmlFor="description">Description</Label>
                                            <Input
                                                id="description"
                                                value={formData.description}
                                                onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                                                placeholder="Brief description of the voucher"
                                                className="h-11 text-base"
                                            />
                                        </div>

                                        {/* Notes */}
                                        <div className="space-y-2">
                                            <Label htmlFor="notes">Notes</Label>
                                            <Textarea
                                                id="notes"
                                                value={formData.notes}
                                                onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                                                placeholder="Additional notes..."
                                                rows={3}
                                            />
                                        </div>
                                    </div>

                                    <DialogFooter>
                                        <Button variant="outline" onClick={() => { setShowCreateDialog(false); resetForm(); }}>
                                            Cancel
                                        </Button>
                                        <Button
                                            onClick={handleCreateVoucher}
                                            disabled={isSubmitting}
                                            className="bg-gradient-to-r from-violet-500 to-purple-600"
                                        >
                                            {isSubmitting ? "Creating..." : "Create Voucher"}
                                        </Button>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                        </div>
                    </CardHeader>

                    <CardContent className="flex-1 flex flex-col overflow-hidden p-0">
                        {/* Filters */}
                        <div className="flex gap-4 p-6 pb-4 border-b bg-muted/30">
                            <div className="relative flex-1 max-w-md">
                                <Search className="absolute left-4 top-4 h-5 w-5 text-muted-foreground" />
                                <Input
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Search vouchers by code, issuer..."
                                    className="pl-12 h-12 text-base"
                                />
                            </div>

                            <Select value={statusFilter} onValueChange={setStatusFilter}>
                                <SelectTrigger className="w-[180px] h-12 text-base">
                                    <Filter className="w-4 h-4 mr-2" />
                                    <SelectValue placeholder="All Statuses" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Statuses</SelectItem>
                                    <SelectItem value="active">Active</SelectItem>
                                    <SelectItem value="inactive">Inactive</SelectItem>
                                    <SelectItem value="expired">Expired</SelectItem>
                                    <SelectItem value="fully_redeemed">Fully Redeemed</SelectItem>
                                </SelectContent>
                            </Select>

                            <Button variant="outline" onClick={loadVouchers} disabled={loading} className="h-12 px-5 text-base">
                                <RefreshCw className={cn("w-5 h-5 mr-2", loading && "animate-spin")} />
                                Refresh
                            </Button>
                        </div>

                        {/* Vouchers Table */}
                        <div className="flex-1 overflow-auto">
                            <table className="w-full">
                                <thead className="bg-muted/50 sticky top-0 z-10">
                                    <tr className="border-b">
                                        <th className="text-left py-4 px-6 font-semibold text-base">Voucher Code</th>
                                        <th className="text-left py-4 px-6 font-semibold text-base">Type / Value</th>
                                        <th className="text-left py-4 px-6 font-semibold text-base">Issuer</th>
                                        <th className="text-left py-4 px-6 font-semibold text-base">Validity</th>
                                        <th className="text-left py-4 px-6 font-semibold text-base">Usage</th>
                                        <th className="text-left py-4 px-6 font-semibold text-base">Status</th>
                                        <th className="text-right py-4 px-6 font-semibold text-base">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {loading ? (
                                        <tr>
                                            <td colSpan={7} className="py-20 text-center">
                                                <RefreshCw className="w-8 h-8 animate-spin mx-auto text-muted-foreground" />
                                                <p className="mt-2 text-muted-foreground">Loading vouchers...</p>
                                            </td>
                                        </tr>
                                    ) : paginatedVouchers.length === 0 ? (
                                        <tr>
                                            <td colSpan={7} className="py-20 text-center">
                                                <Ticket className="w-12 h-12 mx-auto text-muted-foreground/50" />
                                                <p className="mt-2 text-muted-foreground">No vouchers found</p>
                                                <Button
                                                    variant="outline"
                                                    className="mt-4"
                                                    onClick={() => setShowCreateDialog(true)}
                                                >
                                                    <Plus className="w-4 h-4 mr-2" /> Create your first voucher
                                                </Button>
                                            </td>
                                        </tr>
                                    ) : (
                                        paginatedVouchers.map((voucher) => (
                                            <tr key={voucher.id} className="hover:bg-muted/30 transition-colors">
                                                <td className="py-4 px-6">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-10 h-10 bg-gradient-to-br from-violet-500/20 to-purple-500/20 rounded-lg flex items-center justify-center">
                                                            <QrCode className="w-5 h-5 text-violet-600" />
                                                        </div>
                                                        <div>
                                                            <p className="font-mono font-semibold text-base">{voucher.voucher_code}</p>
                                                            <p className="text-sm text-muted-foreground truncate max-w-[200px]">
                                                                {voucher.description || 'No description'}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="py-4 px-6">
                                                    <div className="flex items-center gap-2">
                                                        {voucher.voucher_type === 'percentage' ? (
                                                            <Badge variant="secondary" className="bg-blue-500/10 text-blue-600 border-blue-500/30">
                                                                <Percent className="w-3 h-3 mr-1" />
                                                                {voucher.value}%
                                                            </Badge>
                                                        ) : (
                                                            <Badge variant="secondary" className="bg-green-500/10 text-green-600 border-green-500/30">
                                                                <DollarSign className="w-3 h-3 mr-1" />
                                                                Rs. {voucher.value}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    {voucher.min_purchase_amount && voucher.min_purchase_amount > 0 && (
                                                        <p className="text-xs text-muted-foreground mt-1">
                                                            Min: {formatCurrency(voucher.min_purchase_amount)}
                                                        </p>
                                                    )}
                                                </td>
                                                <td className="py-4 px-6">
                                                    <p className="font-medium">{voucher.issuer_name}</p>
                                                    {voucher.issuer_contact && (
                                                        <p className="text-sm text-muted-foreground">{voucher.issuer_contact}</p>
                                                    )}
                                                </td>
                                                <td className="py-4 px-6">
                                                    <div className="flex items-center gap-1 text-sm">
                                                        <Calendar className="w-4 h-4 text-muted-foreground" />
                                                        <span>{format(parseISO(voucher.valid_from), 'MMM dd')}</span>
                                                        <span className="text-muted-foreground">-</span>
                                                        <span>{format(parseISO(voucher.valid_until), 'MMM dd, yyyy')}</span>
                                                    </div>
                                                </td>
                                                <td className="py-4 px-6">
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-semibold">{voucher.times_used}</span>
                                                        <span className="text-muted-foreground">/</span>
                                                        <span className="text-muted-foreground">{voucher.usage_limit || '∞'}</span>
                                                    </div>
                                                </td>
                                                <td className="py-4 px-6">
                                                    {getStatusBadge(voucher.status)}
                                                </td>
                                                <td className="py-4 px-6 text-right">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => openPreviewDialog(voucher)}
                                                            title="View QR & Barcode"
                                                            className="h-9 w-9"
                                                        >
                                                            <Eye className="w-4 h-4" />
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => copyToClipboard(voucher.voucher_code)}
                                                            title="Copy Code"
                                                            className="h-9 w-9"
                                                        >
                                                            <Copy className="w-4 h-4" />
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => openEditDialog(voucher)}
                                                            title="Edit"
                                                            className="h-9 w-9"
                                                        >
                                                            <Edit className="w-4 h-4" />
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => openDeleteDialog(voucher)}
                                                            title="Delete"
                                                            className="h-9 w-9 text-destructive hover:bg-destructive/10"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination */}
                        {filteredVouchers.length > 0 && <Pagination />}
                    </CardContent>
                </Card>

                {/* Preview Dialog (QR & Barcode) */}
                <Dialog open={showPreviewDialog} onOpenChange={setShowPreviewDialog}>
                    <DialogContent className="max-w-lg">
                        <DialogHeader>
                            <DialogTitle className="text-xl flex items-center gap-2">
                                <QrCode className="w-6 h-6 text-violet-500" />
                                Voucher Preview
                            </DialogTitle>
                        </DialogHeader>

                        {selectedVoucher && (
                            <div className="space-y-6 py-4">
                                {/* Voucher Details */}
                                <div className="bg-gradient-to-br from-violet-500/10 to-purple-500/10 p-4 rounded-xl border border-violet-500/20">
                                    <div className="text-center mb-4">
                                        <p className="text-2xl font-mono font-bold text-violet-600">{selectedVoucher.voucher_code}</p>
                                        <p className="text-muted-foreground">{selectedVoucher.description}</p>
                                    </div>
                                    <div className="grid grid-cols-2 gap-4 text-sm">
                                        <div>
                                            <span className="text-muted-foreground">Value:</span>
                                            <span className="font-semibold ml-2">
                                                {selectedVoucher.voucher_type === 'percentage' ? `${selectedVoucher.value}%` : formatCurrency(selectedVoucher.value)}
                                            </span>
                                        </div>
                                        <div>
                                            <span className="text-muted-foreground">Issuer:</span>
                                            <span className="font-semibold ml-2">{selectedVoucher.issuer_name}</span>
                                        </div>
                                        <div>
                                            <span className="text-muted-foreground">Valid:</span>
                                            <span className="font-semibold ml-2">
                                                {format(parseISO(selectedVoucher.valid_from), 'MMM dd')} - {format(parseISO(selectedVoucher.valid_until), 'MMM dd, yyyy')}
                                            </span>
                                        </div>
                                        <div>
                                            <span className="text-muted-foreground">Status:</span>
                                            <span className="ml-2">{getStatusBadge(selectedVoucher.status)}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* QR Code & Barcode Tabs */}
                                <Tabs defaultValue="qr" className="w-full">
                                    <TabsList className="grid w-full grid-cols-2">
                                        <TabsTrigger value="qr" className="flex items-center gap-2">
                                            <QrCode className="w-4 h-4" /> QR Code
                                        </TabsTrigger>
                                        <TabsTrigger value="barcode" className="flex items-center gap-2">
                                            <Barcode className="w-4 h-4" /> Barcode
                                        </TabsTrigger>
                                    </TabsList>

                                    <TabsContent value="qr" className="mt-4 data-[state=inactive]:hidden" forceMount>
                                        <div className="flex flex-col items-center gap-4">
                                            <div className="bg-white p-4 rounded-xl shadow-md">
                                                <canvas ref={qrCanvasRef} />
                                            </div>
                                            <div className="flex gap-2">
                                                <Button variant="outline" onClick={downloadQRCode}>
                                                    <Download className="w-4 h-4 mr-2" /> Download
                                                </Button>
                                                <Button variant="outline" onClick={() => window.print()}>
                                                    <Printer className="w-4 h-4 mr-2" /> Print
                                                </Button>
                                            </div>
                                        </div>
                                    </TabsContent>

                                    <TabsContent value="barcode" className="mt-4 data-[state=inactive]:hidden" forceMount>
                                        <div className="flex flex-col items-center gap-4">
                                            <div className="bg-white p-4 rounded-xl shadow-md">
                                                <svg ref={barcodeRef} />
                                            </div>
                                            <div className="flex gap-2">
                                                <Button variant="outline" onClick={() => {
                                                    if (barcodeRef.current) {
                                                        const svgData = new XMLSerializer().serializeToString(barcodeRef.current);
                                                        const canvas = document.createElement('canvas');
                                                        const ctx = canvas.getContext('2d');
                                                        const img = new Image();
                                                        img.onload = () => {
                                                            canvas.width = img.width;
                                                            canvas.height = img.height;
                                                            ctx?.drawImage(img, 0, 0);
                                                            const link = document.createElement('a');
                                                            link.download = `voucher-${selectedVoucher?.voucher_code}-barcode.png`;
                                                            link.href = canvas.toDataURL();
                                                            link.click();
                                                        };
                                                        img.src = 'data:image/svg+xml;base64,' + btoa(svgData);
                                                    }
                                                }}>
                                                    <Download className="w-4 h-4 mr-2" /> Download
                                                </Button>
                                                <Button variant="outline" onClick={() => window.print()}>
                                                    <Printer className="w-4 h-4 mr-2" /> Print
                                                </Button>
                                            </div>
                                        </div>
                                    </TabsContent>
                                </Tabs>
                            </div>
                        )}
                    </DialogContent>
                </Dialog>

                {/* Edit Dialog */}
                <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
                    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                        <DialogHeader>
                            <DialogTitle className="text-xl flex items-center gap-2">
                                <Edit className="w-6 h-6 text-violet-500" />
                                Edit Voucher
                            </DialogTitle>
                        </DialogHeader>

                        <div className="grid gap-6 py-4">
                            {/* Same form fields as create, but code is read-only */}
                            <div className="space-y-2">
                                <Label>Voucher Code</Label>
                                <Input
                                    value={formData.voucher_code}
                                    disabled
                                    className="h-11 text-base font-mono bg-muted"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>Voucher Type</Label>
                                    <Select
                                        value={formData.voucher_type}
                                        onValueChange={(v: 'percentage' | 'fixed_amount') => setFormData(prev => ({ ...prev, voucher_type: v }))}
                                    >
                                        <SelectTrigger className="h-11 text-base">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="percentage">Percentage</SelectItem>
                                            <SelectItem value="fixed_amount">Fixed Amount</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="edit_value">
                                        {formData.voucher_type === 'percentage' ? 'Discount (%)' : 'Amount (Rs.)'}
                                    </Label>
                                    <Input
                                        id="edit_value"
                                        type="number"
                                        value={formData.value || ''}
                                        onChange={(e) => setFormData(prev => ({ ...prev, value: parseFloat(e.target.value) || 0 }))}
                                        className="h-11 text-base"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>Issuer Name</Label>
                                    <Input
                                        value={formData.issuer_name}
                                        onChange={(e) => setFormData(prev => ({ ...prev, issuer_name: e.target.value }))}
                                        className="h-11 text-base"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label>Issuer Contact</Label>
                                    <Input
                                        value={formData.issuer_contact}
                                        onChange={(e) => setFormData(prev => ({ ...prev, issuer_contact: e.target.value }))}
                                        className="h-11 text-base"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>Valid From</Label>
                                    <Input
                                        type="date"
                                        value={formData.valid_from}
                                        onChange={(e) => setFormData(prev => ({ ...prev, valid_from: e.target.value }))}
                                        className="h-11 text-base"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label>Valid Until</Label>
                                    <Input
                                        type="date"
                                        value={formData.valid_until}
                                        onChange={(e) => setFormData(prev => ({ ...prev, valid_until: e.target.value }))}
                                        className="h-11 text-base"
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label>Usage Limit</Label>
                                <Input
                                    type="number"
                                    value={formData.usage_limit || ''}
                                    onChange={(e) => setFormData(prev => ({ ...prev, usage_limit: parseInt(e.target.value) || undefined }))}
                                    placeholder="Leave empty for unlimited"
                                    className="h-11 text-base"
                                />
                            </div>

                            <div className="space-y-2">
                                <Label>Description</Label>
                                <Input
                                    value={formData.description}
                                    onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                                    className="h-11 text-base"
                                />
                            </div>

                            <div className="space-y-2">
                                <Label>Notes</Label>
                                <Textarea
                                    value={formData.notes}
                                    onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                                    rows={3}
                                />
                            </div>
                        </div>

                        <DialogFooter>
                            <Button variant="outline" onClick={() => { setShowEditDialog(false); setSelectedVoucher(null); resetForm(); }}>
                                Cancel
                            </Button>
                            <Button
                                onClick={handleUpdateVoucher}
                                disabled={isSubmitting}
                                className="bg-gradient-to-r from-violet-500 to-purple-600"
                            >
                                {isSubmitting ? "Saving..." : "Save Changes"}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>

                {/* Delete Confirmation Dialog */}
                <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
                    <DialogContent className="max-w-md">
                        <DialogHeader>
                            <DialogTitle className="text-xl flex items-center gap-2 text-destructive">
                                <Trash2 className="w-6 h-6" />
                                Delete Voucher
                            </DialogTitle>
                            <DialogDescription>
                                Are you sure you want to delete this voucher? This action cannot be undone.
                            </DialogDescription>
                        </DialogHeader>

                        {selectedVoucher && (
                            <div className="py-4">
                                <div className="bg-destructive/10 border border-destructive/20 p-4 rounded-lg">
                                    <p className="font-mono font-bold text-lg">{selectedVoucher.voucher_code}</p>
                                    <p className="text-muted-foreground">{selectedVoucher.description}</p>
                                    <p className="text-sm mt-2">
                                        Used: {selectedVoucher.times_used} times
                                    </p>
                                </div>
                            </div>
                        )}

                        <DialogFooter>
                            <Button variant="outline" onClick={() => { setShowDeleteDialog(false); setSelectedVoucher(null); }}>
                                Cancel
                            </Button>
                            <Button
                                variant="destructive"
                                onClick={handleDeleteVoucher}
                                disabled={isSubmitting}
                            >
                                {isSubmitting ? "Deleting..." : "Delete Voucher"}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </main>
            <Footer />
        </div>
    );
};

export default VouchersPage;
