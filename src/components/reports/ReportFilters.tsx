import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { CalendarIcon, FileDown, Search, FileText, FileSpreadsheet, Download, RefreshCw } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import type { TransactionType, PaymentMethod } from "@/types/pos";

interface ReportFiltersProps {
    startDate: Date | undefined;
    setStartDate: (date: Date | undefined) => void;
    endDate: Date | undefined;
    setEndDate: (date: Date | undefined) => void;
    startTime: string;
    setStartTime: (time: string) => void;
    endTime: string;
    setEndTime: (time: string) => void;
    selectedTypes: TransactionType[];
    setSelectedTypes: (types: TransactionType[]) => void;
    selectedPaymentMethods: PaymentMethod[];
    setSelectedPaymentMethods: (methods: PaymentMethod[]) => void;
    handleSetToday: () => void;
    handleGetRecords: () => void;
    loading: boolean;
    exportDialogOpen: boolean;
    setExportDialogOpen: (open: boolean) => void;
    selectedExportFormat: string;
    setSelectedExportFormat: (format: any) => void;
    handleDownloadReport: () => void;
    handleTodaysPDF: () => void;
    handleReset: () => void;
    lastRefreshed: Date | null;
}

export function ReportFilters({
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    startTime,
    setStartTime,
    endTime,
    setEndTime,
    selectedTypes,
    setSelectedTypes,
    selectedPaymentMethods,
    setSelectedPaymentMethods,
    handleSetToday,
    handleGetRecords,
    loading,
    exportDialogOpen,
    setExportDialogOpen,
    selectedExportFormat,
    setSelectedExportFormat,
    handleDownloadReport,
    handleTodaysPDF,
    handleReset,
    lastRefreshed
}: ReportFiltersProps) {
    const paymentMethods: PaymentMethod[] = ["Cash", "Card", "QR", "Cheque", "Credit", "Bank Transfer"];

    return (
        <Card className="border-border shadow-sm bg-card">
            <CardHeader className="border-b border-border bg-muted/40">
                <CardTitle className="text-2xl font-bold flex items-center gap-2">
                    🔍 FILTERS & DATE RANGE
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-6">
                {/* Date Range */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <Label>Start Date & Time</Label>
                            <Button
                                onClick={handleSetToday}
                                variant="outline"
                                size="sm"
                                className="text-xs h-7 px-2"
                            >
                                📅 Set to Today
                            </Button>
                        </div>
                        <div className="flex gap-2">
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" className={cn("justify-start text-left font-normal w-full", !startDate && "text-muted-foreground")}>
                                        <CalendarIcon className="mr-2 h-4 w-4" />
                                        {startDate ? format(startDate, "PPP") : <span>Pick a date</span>}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                    <Calendar mode="single" selected={startDate} onSelect={(date) => date && setStartDate(date)} initialFocus />
                                </PopoverContent>
                            </Popover>
                            <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-32" />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label>End Date & Time</Label>
                        <div className="flex gap-2">
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" className={cn("justify-start text-left font-normal w-full", !endDate && "text-muted-foreground")}>
                                        <CalendarIcon className="mr-2 h-4 w-4" />
                                        {endDate ? format(endDate, "PPP") : <span>Pick a date</span>}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                    <Calendar mode="single" selected={endDate} onSelect={(date) => date && setEndDate(date)} initialFocus />
                                </PopoverContent>
                            </Popover>
                            <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="w-32" />
                        </div>
                    </div>
                </div>

                {/* Transaction Types */}
                <div className="space-y-2">
                    <Label>Transaction Types</Label>
                    <div className="flex flex-wrap gap-4">
                        {(["Selling", "Buying", "Expense"] as TransactionType[]).map(type => (
                            <div key={type} className="flex items-center space-x-2">
                                <Checkbox
                                    id={type}
                                    checked={selectedTypes.includes(type)}
                                    onCheckedChange={(checked) => {
                                        if (checked) {
                                            setSelectedTypes([...selectedTypes, type]);
                                        } else {
                                            setSelectedTypes(selectedTypes.filter(t => t !== type));
                                        }
                                    }}
                                />
                                <label htmlFor={type} className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer">
                                    {type === "Expense" ? "Waste/Loss" : type}
                                </label>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Payment Methods */}
                <div className="space-y-2">
                    <Label>Payment Methods (leave empty for all)</Label>
                    <Select
                        value={selectedPaymentMethods[0] || ""}
                        onValueChange={(value) => {
                            if (value && !selectedPaymentMethods.includes(value as PaymentMethod)) {
                                setSelectedPaymentMethods([...selectedPaymentMethods, value as PaymentMethod]);
                            }
                        }}
                    >
                        <SelectTrigger>
                            <SelectValue placeholder="Select payment methods" />
                        </SelectTrigger>
                        <SelectContent>
                            {paymentMethods.map(method => (
                                <SelectItem key={method} value={method}>{method}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <div className="flex flex-wrap gap-2 mt-2">
                        {selectedPaymentMethods.map(method => (
                            <Badge key={method} variant="secondary" className="cursor-pointer hover:bg-destructive hover:text-destructive-foreground" onClick={() => setSelectedPaymentMethods(selectedPaymentMethods.filter(m => m !== method))}>
                                {method} ×
                            </Badge>
                        ))}
                    </div>
                </div>

                {/* Action Buttons */}
                <div className="bg-muted/30 p-4 rounded-lg border border-border mt-6">
                    <div className="flex flex-wrap gap-3">
                        <Button onClick={handleGetRecords} disabled={loading} size="lg" className="font-bold">
                            <Search className="w-5 h-5 mr-2" />
                            {loading ? "⏳ Loading..." : "🔍 GET RECORDS"}
                        </Button>

                        {/* Smart Export Dialog */}
                        <Dialog open={exportDialogOpen} onOpenChange={setExportDialogOpen}>
                            <DialogTrigger asChild>
                                <Button
                                    variant="outline"
                                    disabled={loading}
                                    size="lg"
                                    className="font-bold border-primary text-primary hover:bg-primary/10"
                                >
                                    <Download className="w-5 h-5 mr-2" />
                                    📥 DOWNLOAD REPORT
                                </Button>
                            </DialogTrigger>
                            <DialogContent className="sm:max-w-[600px] max-h-[85vh] overflow-y-auto">
                                <DialogHeader>
                                    <DialogTitle className="text-2xl font-black flex items-center gap-2">
                                        <FileDown className="w-6 h-6" />
                                        Select Report Format
                                    </DialogTitle>
                                    <DialogDescription>
                                        Choose the format and type of report you want to download
                                    </DialogDescription>
                                </DialogHeader>

                                {/* ... Dialog content remains mostly same but checked for hardcoded colors ... */}
                                <div className="space-y-6 py-4">
                                    {/* PDF Reports Section */}
                                    <div className="space-y-3">
                                        <div className="flex items-center gap-2 text-sm font-bold text-muted-foreground uppercase tracking-wide">
                                            <FileText className="w-4 h-4" />
                                            PDF Reports (Detailed)
                                        </div>
                                        <div className="grid gap-2">
                                            {/* Report Options - reusing logic but removing hardcoded colors where possible or keeping semantic ones */}
                                            <div
                                                onClick={() => setSelectedExportFormat("pdf-category")}
                                                className={cn(
                                                    "p-4 border-2 rounded-lg cursor-pointer transition-all hover:bg-accent",
                                                    selectedExportFormat === "pdf-category"
                                                        ? "border-primary bg-primary/5"
                                                        : "border-border"
                                                )}
                                            >
                                                <div className="flex items-start gap-3">
                                                    <div className={cn(
                                                        "w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5",
                                                        selectedExportFormat === "pdf-category" ? "border-primary" : "border-muted"
                                                    )}>
                                                        {selectedExportFormat === "pdf-category" && (
                                                            <div className="w-3 h-3 rounded-full bg-primary"></div>
                                                        )}
                                                    </div>
                                                    <div className="flex-1">
                                                        <div className="font-bold text-foreground">📊 Category-wise Business Report</div>
                                                        <div className="text-sm text-muted-foreground mt-1">
                                                            Comprehensive analysis with summary, category breakdown, item details, and insights
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            <div
                                                onClick={() => setSelectedExportFormat("pdf-transaction")}
                                                className={cn(
                                                    "p-4 border-2 rounded-lg cursor-pointer transition-all hover:bg-accent",
                                                    selectedExportFormat === "pdf-transaction"
                                                        ? "border-primary bg-primary/5"
                                                        : "border-border"
                                                )}
                                            >
                                                <div className="flex items-start gap-3">
                                                    <div className={cn(
                                                        "w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5",
                                                        selectedExportFormat === "pdf-transaction" ? "border-primary" : "border-muted"
                                                    )}>
                                                        {selectedExportFormat === "pdf-transaction" && (
                                                            <div className="w-3 h-3 rounded-full bg-primary"></div>
                                                        )}
                                                    </div>
                                                    <div className="flex-1">
                                                        <div className="font-bold text-foreground">📝 Transaction-wise Report</div>
                                                        <div className="text-sm text-muted-foreground mt-1">
                                                            Simple list of all transactions with summary totals
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            <div
                                                onClick={() => setSelectedExportFormat("pdf-waste")}
                                                className={cn(
                                                    "p-4 border-2 rounded-lg cursor-pointer transition-all hover:bg-accent",
                                                    selectedExportFormat === "pdf-waste"
                                                        ? "border-primary bg-primary/5" // Standardizing to primary for selection
                                                        : "border-border"
                                                )}
                                            >
                                                <div className="flex items-start gap-3">
                                                    <div className={cn(
                                                        "w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5",
                                                        selectedExportFormat === "pdf-waste" ? "border-primary" : "border-muted"
                                                    )}>
                                                        {selectedExportFormat === "pdf-waste" && (
                                                            <div className="w-3 h-3 rounded-full bg-primary"></div>
                                                        )}
                                                    </div>
                                                    <div className="flex-1">
                                                        <div className="font-bold text-foreground">🗑️ Waste/Loss Analysis Report</div>
                                                        <div className="text-sm text-muted-foreground mt-1">
                                                            Detailed waste breakdown by category and item with quantities and amounts
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* CSV Reports Section - Simplified for brevity in replacement but kept logic */}
                                    <div className="space-y-3">
                                        <div className="flex items-center gap-2 text-sm font-bold text-muted-foreground uppercase tracking-wide">
                                            <FileSpreadsheet className="w-4 h-4" />
                                            CSV Reports (Excel Compatible)
                                        </div>
                                        <div className="grid gap-2">
                                            {["csv-transaction", "csv-item", "csv-category", "csv-payment"].map((formatType) => (
                                                <div
                                                    key={formatType}
                                                    onClick={() => setSelectedExportFormat(formatType)}
                                                    className={cn(
                                                        "p-4 border-2 rounded-lg cursor-pointer transition-all hover:bg-accent",
                                                        selectedExportFormat === formatType
                                                            ? "border-primary bg-primary/5"
                                                            : "border-border"
                                                    )}
                                                >
                                                    <div className="flex items-start gap-3">
                                                        <div className={cn(
                                                            "w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5",
                                                            selectedExportFormat === formatType ? "border-primary" : "border-muted"
                                                        )}>
                                                            {selectedExportFormat === formatType && (
                                                                <div className="w-3 h-3 rounded-full bg-primary"></div>
                                                            )}
                                                        </div>
                                                        <div className="flex-1">
                                                            <div className="font-bold text-foreground">
                                                                {formatType === "csv-transaction" && "📊 Transaction Details CSV"}
                                                                {formatType === "csv-item" && "📦 Item-wise Analysis CSV"}
                                                                {formatType === "csv-category" && "🏷️ Category-wise Analysis CSV"}
                                                                {formatType === "csv-payment" && "💳 Payment Method Breakdown CSV"}
                                                            </div>
                                                            <div className="text-sm text-muted-foreground mt-1">
                                                                {formatType === "csv-transaction" && "Raw transaction data with all fields"}
                                                                {formatType === "csv-item" && "Aggregated data by item"}
                                                                {formatType === "csv-category" && "Aggregated data by category"}
                                                                {formatType === "csv-payment" && "Summary by payment method"}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>

                                <div className="flex justify-end gap-3 pt-4 border-t">
                                    <Button variant="outline" onClick={() => setExportDialogOpen(false)}>
                                        Cancel
                                    </Button>
                                    <Button
                                        onClick={handleDownloadReport}
                                    >
                                        <Download className="w-4 h-4 mr-2" />
                                        Download Now
                                    </Button>
                                </div>
                            </DialogContent>
                        </Dialog>

                        <Button onClick={handleTodaysPDF} variant="secondary" disabled={loading} size="lg" className="font-bold border border-border">
                            <FileDown className="w-5 h-5 mr-2" />
                            📄 TODAY'S QUICK PDF
                        </Button>
                        <Button onClick={handleReset} variant="ghost" size="lg" className="font-bold border border-border">
                            <RefreshCw className="w-5 h-5 mr-2" />
                            🔄 RESET
                        </Button>
                    </div>
                    {lastRefreshed && (
                        <div className="text-sm text-muted-foreground mt-3 flex items-center gap-2">
                            <span className="font-semibold">Last updated:</span> {format(lastRefreshed, "PPpp")}
                        </div>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}
