import { useState, useEffect } from "react";
import Footer from "@/components/Footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Search, UserCircle, TrendingUp, ShoppingBag, Calendar, Phone } from "lucide-react";
import { format } from "date-fns";
import { toast } from "@/hooks/use-toast";
import { getApiUrl } from "@/config/api";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";

interface Customer {
  id: string;
  name: string;
  phone: string;
  notes?: string;
  created_at: string;
  total_purchases?: number;
  total_spent?: number;
  last_purchase?: string;
}

interface CustomerTransaction {
  id: string;
  code: string;
  date_time: string;
  amount: number;
  payment_method: string;
  items: Array<{
    item_name: string;
    quantity: number;
    unit_price: number;
    line_total: number;
  }>;
}

interface ItemPreference {
  item_name: string;
  category_name: string;
  total_quantity: number;
  total_spent: number;
  purchase_count: number;
}

export default function CustomerManagement() {
  const { theme } = useTheme();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerTransactions, setCustomerTransactions] = useState<CustomerTransaction[]>([]);
  const [itemPreferences, setItemPreferences] = useState<ItemPreference[]>([]);
  const [showDetailsDialog, setShowDetailsDialog] = useState(false);

  // Load customers on mount
  useEffect(() => {
    loadCustomers();
  }, []);

  const loadCustomers = async (query = "") => {
    setIsLoading(true);
    try {
      const apiBase = getApiUrl();
      const url = query
        ? `${apiBase}/customers?q=${encodeURIComponent(query)}`
        : `${apiBase}/customers`;

      const response = await fetch(url);
      if (!response.ok) throw new Error('Failed to load customers');

      const data = await response.json();
      setCustomers(data || []);
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to load customers",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSearch = () => {
    loadCustomers(searchQuery);
  };

  const handleCustomerClick = async (customer: Customer) => {
    setSelectedCustomer(customer);
    setShowDetailsDialog(true);

    // Load customer transactions and analytics
    try {
      const apiBase = getApiUrl();
      const response = await fetch(`${apiBase}/customers/${customer.id}/transactions`);
      if (!response.ok) throw new Error('Failed to load customer transactions');

      const transactions = await response.json();
      setCustomerTransactions(transactions || []);

      // Calculate item preferences from transactions
      const itemMap = new Map<string, ItemPreference>();

      transactions.forEach((txn: CustomerTransaction) => {
        txn.items?.forEach((item: any) => {
          const key = item.item_name;
          const existing = itemMap.get(key);

          if (existing) {
            existing.total_quantity += item.quantity;
            existing.total_spent += item.line_total;
            existing.purchase_count += 1;
          } else {
            itemMap.set(key, {
              item_name: item.item_name,
              category_name: item.category_name || 'Unknown',
              total_quantity: item.quantity,
              total_spent: item.line_total,
              purchase_count: 1,
            });
          }
        });
      });

      const preferences = Array.from(itemMap.values()).sort((a, b) => b.total_spent - a.total_spent);
      setItemPreferences(preferences);

    } catch (error: any) {
      toast({
        title: "Error",
        description: "Failed to load customer details",
        variant: "destructive",
      });
    }
  };

  const formatCurrency = (amount: number) => {
    return `Rs. ${(amount || 0).toLocaleString("en-LK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const getBestCustomers = () => {
    return customers
      .filter(c => c.total_spent && c.total_spent > 0)
      .sort((a, b) => (b.total_spent || 0) - (a.total_spent || 0))
      .slice(0, 10);
  };

  const getRecentCustomers = () => {
    return customers
      .filter(c => c.last_purchase)
      .sort((a, b) => new Date(b.last_purchase!).getTime() - new Date(a.last_purchase!).getTime())
      .slice(0, 10);
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <PageHeaderWithNotifications title="Customer Management" />

      <div className="p-6 space-y-6 flex-1">
        {/* Header */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-2xl flex items-center gap-2">
                <UserCircle className="w-6 h-6" />
                Customer Management
              </CardTitle>
              <div className="flex gap-2">
                <Input
                  placeholder="Search by name or phone..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                  className="w-80"
                />
                <Button onClick={handleSearch} disabled={isLoading}>
                  <Search className="w-4 h-4 mr-2" />
                  Search
                </Button>
              </div>
            </div>
          </CardHeader>
        </Card>

        <Tabs defaultValue="all" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="all">All Customers</TabsTrigger>
            <TabsTrigger value="best">Best Customers</TabsTrigger>
            <TabsTrigger value="recent">Recent Activity</TabsTrigger>
          </TabsList>

          {/* All Customers Tab */}
          <TabsContent value="all">
            <Card>
              <CardHeader>
                <CardTitle>All Customers ({customers.length})</CardTitle>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="text-center py-8 text-muted-foreground">Loading customers...</div>
                ) : customers.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">No customers found</div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Phone</TableHead>
                        <TableHead>Total Purchases</TableHead>
                        <TableHead>Total Spent</TableHead>
                        <TableHead>Last Purchase</TableHead>
                        <TableHead>Joined</TableHead>
                        <TableHead>Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {customers.map((customer) => (
                        <TableRow key={customer.id}>
                          <TableCell className="font-medium">{customer.name || '-'}</TableCell>
                          <TableCell>{customer.phone || '-'}</TableCell>
                          <TableCell>{customer.total_purchases || 0}</TableCell>
                          <TableCell>{formatCurrency(customer.total_spent || 0)}</TableCell>
                          <TableCell>
                            {customer.last_purchase
                              ? format(new Date(customer.last_purchase), 'dd/MM/yyyy')
                              : '-'
                            }
                          </TableCell>
                          <TableCell>
                            {format(new Date(customer.created_at), 'dd/MM/yyyy')}
                          </TableCell>
                          <TableCell>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleCustomerClick(customer)}
                            >
                              View Details
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Best Customers Tab */}
          <TabsContent value="best">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5" />
                  Top 10 Best Customers (By Total Spent)
                </CardTitle>
              </CardHeader>
              <CardContent>
                {getBestCustomers().length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">No purchase data available</div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-16">Rank</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Phone</TableHead>
                        <TableHead>Total Spent</TableHead>
                        <TableHead>Purchases</TableHead>
                        <TableHead>Avg. Order Value</TableHead>
                        <TableHead>Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {getBestCustomers().map((customer, index) => (
                        <TableRow key={customer.id}>
                          <TableCell>
                            <Badge variant={index < 3 ? "default" : "secondary"}>
                              #{index + 1}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-medium">{customer.name || '-'}</TableCell>
                          <TableCell>{customer.phone || '-'}</TableCell>
                          <TableCell className="font-bold text-success">
                            {formatCurrency(customer.total_spent || 0)}
                          </TableCell>
                          <TableCell>{customer.total_purchases || 0}</TableCell>
                          <TableCell>
                            {formatCurrency(
                              (customer.total_spent || 0) / (customer.total_purchases || 1)
                            )}
                          </TableCell>
                          <TableCell>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleCustomerClick(customer)}
                            >
                              View Details
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Recent Activity Tab */}
          <TabsContent value="recent">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="w-5 h-5" />
                  Recent Customer Activity
                </CardTitle>
              </CardHeader>
              <CardContent>
                {getRecentCustomers().length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">No recent activity</div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Phone</TableHead>
                        <TableHead>Last Purchase</TableHead>
                        <TableHead>Total Spent</TableHead>
                        <TableHead>Total Purchases</TableHead>
                        <TableHead>Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {getRecentCustomers().map((customer) => (
                        <TableRow key={customer.id}>
                          <TableCell className="font-medium">{customer.name || '-'}</TableCell>
                          <TableCell>{customer.phone || '-'}</TableCell>
                          <TableCell>
                            {customer.last_purchase
                              ? format(new Date(customer.last_purchase), 'dd/MM/yyyy HH:mm')
                              : '-'
                            }
                          </TableCell>
                          <TableCell>{formatCurrency(customer.total_spent || 0)}</TableCell>
                          <TableCell>{customer.total_purchases || 0}</TableCell>
                          <TableCell>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleCustomerClick(customer)}
                            >
                              View Details
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Customer Details Dialog */}
      <Dialog open={showDetailsDialog} onOpenChange={setShowDetailsDialog}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserCircle className="w-5 h-5" />
              Customer Details
            </DialogTitle>
            <DialogDescription>
              View customer information, transaction history, and preferences.
            </DialogDescription>
          </DialogHeader>

          {selectedCustomer && (
            <div className="space-y-6">
              {/* Customer Info */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Customer Information</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm text-muted-foreground">Name</p>
                    <p className="font-medium">{selectedCustomer.name || '-'}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Phone</p>
                    <p className="font-medium flex items-center gap-2">
                      <Phone className="w-4 h-4" />
                      {selectedCustomer.phone || '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Total Purchases</p>
                    <p className="font-medium">{selectedCustomer.total_purchases || 0}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Total Spent</p>
                    <p className="font-medium text-success">
                      {formatCurrency(selectedCustomer.total_spent || 0)}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Customer Since</p>
                    <p className="font-medium">
                      {format(new Date(selectedCustomer.created_at), 'dd MMM yyyy')}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Last Purchase</p>
                    <p className="font-medium">
                      {selectedCustomer.last_purchase
                        ? format(new Date(selectedCustomer.last_purchase), 'dd MMM yyyy')
                        : 'No purchases yet'
                      }
                    </p>
                  </div>
                  {selectedCustomer.notes && (
                    <div className="col-span-2">
                      <p className="text-sm text-muted-foreground">Notes</p>
                      <p className="font-medium">{selectedCustomer.notes}</p>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Item Preferences */}
              {itemPreferences.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <ShoppingBag className="w-5 h-5" />
                      Favorite Items
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Item</TableHead>
                          <TableHead>Category</TableHead>
                          <TableHead>Times Ordered</TableHead>
                          <TableHead>Total Quantity</TableHead>
                          <TableHead>Total Spent</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {itemPreferences.slice(0, 10).map((item) => (
                          <TableRow key={item.item_name}>
                            <TableCell className="font-medium">{item.item_name}</TableCell>
                            <TableCell>
                              <Badge variant="outline">{item.category_name}</Badge>
                            </TableCell>
                            <TableCell>{item.purchase_count}</TableCell>
                            <TableCell>{item.total_quantity}</TableCell>
                            <TableCell>{formatCurrency(item.total_spent)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              )}

              {/* Transaction History */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Transaction History</CardTitle>
                </CardHeader>
                <CardContent>
                  {customerTransactions.length === 0 ? (
                    <p className="text-center text-muted-foreground py-4">No transactions yet</p>
                  ) : (
                    <div className="space-y-4">
                      {customerTransactions.map((txn) => (
                        <div key={txn.id} className="border rounded-lg p-4">
                          <div className="flex justify-between items-start mb-2">
                            <div>
                              <p className="font-semibold">{txn.code}</p>
                              <p className="text-sm text-muted-foreground">
                                {format(new Date(txn.date_time), 'dd MMM yyyy, HH:mm')}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="font-bold text-lg">{formatCurrency(txn.amount)}</p>
                              <Badge variant="outline">{txn.payment_method}</Badge>
                            </div>
                          </div>
                          {txn.items && txn.items.length > 0 && (
                            <div className="mt-3 space-y-1">
                              {txn.items.map((item: any, idx: number) => (
                                <div key={item.item_id || idx} className="text-sm flex justify-between">
                                  <span>{item.item_name} × {item.quantity}</span>
                                  <span>{formatCurrency(item.line_total)}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Footer />
    </div>
  );
}


