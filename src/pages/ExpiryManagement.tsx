import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import Footer from "@/components/Footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { AlertTriangle, CheckCircle, Archive, Search, RefreshCw } from "lucide-react";
import { getBatchesByExpiry, updateBatch, type StockBatch } from "@/lib/batchApi";
import { format, differenceInDays, parseISO } from "date-fns";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";

type ExpiryStatus = 'all' | 'expired' | 'expiring' | 'queued' | 'resolved';

interface BatchWithItem extends StockBatch {
  item_name?: string;
  item_code?: string;
  category_name?: string;
}

export default function ExpiryManagement() {
  const { theme } = useTheme();
  const [searchParams] = useSearchParams();
  const [batches, setBatches] = useState<BatchWithItem[]>([]);
  const [filteredBatches, setFilteredBatches] = useState<BatchWithItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState(searchParams.get('search') || "");
  const [statusFilter, setStatusFilter] = useState<ExpiryStatus>('all');
  const [selectedBatch, setSelectedBatch] = useState<BatchWithItem | null>(null);
  const [actionDialog, setActionDialog] = useState(false);
  const [actionType, setActionType] = useState<'queue' | 'resolve'>('queue');
  const [actionNotes, setActionNotes] = useState("");

  useEffect(() => {
    loadExpiringBatches();
  }, []);

  useEffect(() => {
    filterBatches();
  }, [batches, searchQuery, statusFilter]);

  const loadExpiringBatches = async () => {
    try {
      setLoading(true);
      // Get batches expiring in next 30 days or already expired
      const data = await getBatchesByExpiry(30);
      setBatches(data);
    } catch (error) {
      console.error('Failed to load expiring batches:', error);
      toast({
        title: "Error",
        description: "Failed to load expiring items",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const filterBatches = () => {
    let filtered = [...batches];

    // Search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(batch =>
        batch.item_name?.toLowerCase().includes(query) ||
        batch.item_code?.toLowerCase().includes(query) ||
        batch.batch_number?.toLowerCase().includes(query)
      );
    }

    // Status filter
    const today = new Date();
    filtered = filtered.filter(batch => {
      const expiryDate = parseISO(batch.expiry_date);
      const daysUntilExpiry = differenceInDays(expiryDate, today);
      const isExpired = daysUntilExpiry < 0;
      const isExpiringSoon = daysUntilExpiry >= 0 && daysUntilExpiry <= 5;

      switch (statusFilter) {
        case 'expired':
          return isExpired && batch.status === 'Active';
        case 'expiring':
          return isExpiringSoon && batch.status === 'Active';
        case 'queued':
          return batch.status === 'Queued';
        case 'resolved':
          return batch.status === 'Resolved';
        case 'all':
        default:
          return true;
      }
    });

    // Sort by expiry date (earliest first)
    filtered.sort((a, b) => {
      return new Date(a.expiry_date).getTime() - new Date(b.expiry_date).getTime();
    });

    setFilteredBatches(filtered);
  };

  const getExpiryBadge = (expiryDate: string, status: string) => {
    if (status === 'Queued') {
      return <Badge variant="secondary" className="bg-blue-100 text-blue-800">Queued</Badge>;
    }
    if (status === 'Resolved') {
      return <Badge variant="outline" className="bg-green-100 text-green-800">Resolved</Badge>;
    }

    const today = new Date();
    const expiry = parseISO(expiryDate);
    const daysUntilExpiry = differenceInDays(expiry, today);

    if (daysUntilExpiry < 0) {
      return <Badge variant="destructive">{Math.abs(daysUntilExpiry)}d ago</Badge>;
    } else if (daysUntilExpiry === 0) {
      return <Badge variant="destructive">Today</Badge>;
    } else if (daysUntilExpiry <= 5) {
      return <Badge className="bg-amber-500">{daysUntilExpiry}d left</Badge>;
    } else {
      return <Badge variant="secondary">{daysUntilExpiry}d left</Badge>;
    }
  };

  const handleActionClick = (batch: BatchWithItem, type: 'queue' | 'resolve') => {
    setSelectedBatch(batch);
    setActionType(type);
    setActionNotes("");
    setActionDialog(true);
  };

  const handleConfirmAction = async () => {
    if (!selectedBatch) return;

    try {
      const newStatus = actionType === 'queue' ? 'Queued' : 'Resolved';
      const notes = actionNotes.trim() || `${actionType === 'queue' ? 'Queued for removal' : 'Marked as resolved'} on ${format(new Date(), 'PPP')}`;

      await updateBatch(selectedBatch.id, {
        status: newStatus,
        notes: notes
      });

      toast({
        title: "Success",
        description: `Batch ${actionType === 'queue' ? 'queued for removal' : 'marked as resolved'}`,
      });

      setActionDialog(false);
      loadExpiringBatches();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update batch status",
        variant: "destructive"
      });
    }
  };

  const getStats = () => {
    const today = new Date();
    const expired = batches.filter(b => {
      const days = differenceInDays(parseISO(b.expiry_date), today);
      return days < 0 && b.status === 'Active';
    }).length;

    const expiringSoon = batches.filter(b => {
      const days = differenceInDays(parseISO(b.expiry_date), today);
      return days >= 0 && days <= 5 && b.status === 'Active';
    }).length;

    const queued = batches.filter(b => b.status === 'Queued').length;
    const resolved = batches.filter(b => b.status === 'Resolved').length;

    return { expired, expiringSoon, queued, resolved };
  };

  const stats = getStats();

  return (
    <div className="min-h-screen bg-background">
      <PageHeaderWithNotifications title="Expiry Management" />

      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-2">
              <AlertTriangle className="w-8 h-8 text-amber-500" />
              Expiry Management
            </h1>
            <p className="text-muted-foreground mt-1">
              Manage expiring and expired stock batches
            </p>
          </div>
          <Button onClick={loadExpiringBatches} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card className="border-red-200 bg-red-50">
            <CardContent className="pt-6">
              <div className="text-center">
                <div className="text-3xl font-bold text-red-600">{stats.expired}</div>
                <div className="text-sm text-red-600 font-medium mt-1">Expired</div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-amber-200 bg-amber-50">
            <CardContent className="pt-6">
              <div className="text-center">
                <div className="text-3xl font-bold text-amber-600">{stats.expiringSoon}</div>
                <div className="text-sm text-amber-600 font-medium mt-1">Expiring Soon</div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-blue-200 bg-blue-50">
            <CardContent className="pt-6">
              <div className="text-center">
                <div className="text-3xl font-bold text-blue-600">{stats.queued}</div>
                <div className="text-sm text-blue-600 font-medium mt-1">Queued</div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-green-200 bg-green-50">
            <CardContent className="pt-6">
              <div className="text-center">
                <div className="text-3xl font-bold text-green-600">{stats.resolved}</div>
                <div className="text-sm text-green-600 font-medium mt-1">Resolved</div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card>
          <CardHeader>
            <CardTitle>Filters</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="search">Search</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="search"
                    placeholder="Search by item name, code, or batch..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="status">Status</Label>
                <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as ExpiryStatus)}>
                  <SelectTrigger id="status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Items</SelectItem>
                    <SelectItem value="expired">Expired Only</SelectItem>
                    <SelectItem value="expiring">Expiring Soon (≤5 days)</SelectItem>
                    <SelectItem value="queued">Queued for Removal</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Batches Table */}
        <Card>
          <CardHeader>
            <CardTitle>Expiring Items ({filteredBatches.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="border rounded-lg overflow-x-auto">
              <table className="w-full">
                <thead className="bg-muted">
                  <tr>
                    <th className="text-left p-3">Item</th>
                    <th className="text-left p-3">Batch Number</th>
                    <th className="text-center p-3">Quantity</th>
                    <th className="text-center p-3">Expiry Date</th>
                    <th className="text-center p-3">Status</th>
                    <th className="text-center p-3">Supplier</th>
                    <th className="text-center p-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-muted-foreground">
                        Loading expiring items...
                      </td>
                    </tr>
                  ) : filteredBatches.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-muted-foreground">
                        No items found
                      </td>
                    </tr>
                  ) : (
                    filteredBatches.map((batch) => {
                      const today = new Date();
                      const expiryDate = parseISO(batch.expiry_date);
                      const daysUntilExpiry = differenceInDays(expiryDate, today);
                      const isExpired = daysUntilExpiry < 0;
                      const isExpiringSoon = daysUntilExpiry >= 0 && daysUntilExpiry <= 5;

                      return (
                        <tr
                          key={batch.id}
                          className={`border-t hover:bg-accent transition-colors ${batch.status === 'Queued' ? 'bg-blue-50' :
                            batch.status === 'Resolved' ? 'bg-green-50' :
                              isExpired ? 'bg-red-50' :
                                isExpiringSoon ? 'bg-amber-50' : ''
                            }`}
                        >
                          <td className="p-3">
                            <div className="font-medium">{batch.item_name || 'Unknown'}</div>
                            <div className="text-sm text-muted-foreground">
                              {batch.item_code || 'N/A'}
                            </div>
                          </td>
                          <td className="p-3 font-mono text-sm">{batch.batch_number}</td>
                          <td className="p-3 text-center font-semibold">
                            {batch.quantity_remaining} {batch.unit || 'PCS'}
                          </td>
                          <td className="p-3 text-center">
                            <div className="text-sm font-medium">
                              {format(expiryDate, 'MMM dd, yyyy')}
                            </div>
                            <div className="text-xs text-muted-foreground mt-1">
                              {getExpiryBadge(batch.expiry_date, batch.status)}
                            </div>
                          </td>
                          <td className="p-3 text-center">
                            {batch.status === 'Queued' && (
                              <Badge variant="secondary" className="bg-blue-100 text-blue-800">
                                Queued
                              </Badge>
                            )}
                            {batch.status === 'Resolved' && (
                              <Badge variant="outline" className="bg-green-100 text-green-800">
                                Resolved
                              </Badge>
                            )}
                            {batch.status === 'Active' && (
                              <Badge variant="outline">Active</Badge>
                            )}
                          </td>
                          <td className="p-3 text-center text-sm">
                            {batch.supplier_name || 'N/A'}
                          </td>
                          <td className="p-3">
                            <div className="flex items-center justify-center gap-2">
                              {batch.status === 'Active' && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleActionClick(batch, 'queue')}
                                    className="text-blue-600 hover:text-blue-700"
                                  >
                                    <Archive className="w-4 h-4 mr-1" />
                                    Queue
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleActionClick(batch, 'resolve')}
                                    className="text-green-600 hover:text-green-700"
                                  >
                                    <CheckCircle className="w-4 h-4 mr-1" />
                                    Resolve
                                  </Button>
                                </>
                              )}
                              {batch.status === 'Queued' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleActionClick(batch, 'resolve')}
                                  className="text-green-600 hover:text-green-700"
                                >
                                  <CheckCircle className="w-4 h-4 mr-1" />
                                  Resolve
                                </Button>
                              )}
                              {batch.status === 'Resolved' && (
                                <span className="text-xs text-muted-foreground">No actions</span>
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
          </CardContent>
        </Card>
      </div>

      {/* Action Confirmation Dialog */}
      <Dialog open={actionDialog} onOpenChange={setActionDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionType === 'queue' ? 'Queue for Removal' : 'Mark as Resolved'}
            </DialogTitle>
            <DialogDescription>
              {actionType === 'queue'
                ? 'This will mark the batch as queued for removal from the showcase. The expiry alert will be hidden.'
                : 'This will mark the batch as resolved. Use this when the item has been disposed of or the issue is handled.'
              }
            </DialogDescription>
          </DialogHeader>

          {selectedBatch && (
            <div className="space-y-4">
              <div className="bg-muted p-3 rounded-md">
                <div className="font-medium">{selectedBatch.item_name}</div>
                <div className="text-sm text-muted-foreground">
                  Batch: {selectedBatch.batch_number} •
                  Qty: {selectedBatch.quantity_remaining} {selectedBatch.unit}
                </div>
                <div className="text-sm text-muted-foreground">
                  Expires: {format(parseISO(selectedBatch.expiry_date), 'PPP')}
                </div>
              </div>

              <div>
                <Label htmlFor="notes">Notes (Optional)</Label>
                <Textarea
                  id="notes"
                  placeholder={`Add notes about this ${actionType === 'queue' ? 'removal' : 'resolution'}...`}
                  value={actionNotes}
                  onChange={(e) => setActionNotes(e.target.value)}
                  rows={3}
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setActionDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleConfirmAction}
              className={actionType === 'queue' ? 'bg-blue-600 hover:bg-blue-700' : 'bg-green-600 hover:bg-green-700'}
            >
              {actionType === 'queue' ? (
                <>
                  <Archive className="w-4 h-4 mr-2" />
                  Queue for Removal
                </>
              ) : (
                <>
                  <CheckCircle className="w-4 h-4 mr-2" />
                  Mark as Resolved
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Footer />
    </div>
  );
}


