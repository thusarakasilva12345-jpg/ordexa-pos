import { AlertTriangle, PackageX, ArrowRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

interface DashboardAlertsProps {
    expiringBatches: any[];
    negativeStockItems: any[];
}

export const DashboardAlerts = ({ expiringBatches, negativeStockItems }: DashboardAlertsProps) => {
    if (expiringBatches.length === 0 && negativeStockItems.length === 0) {
        return null;
    }

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            {/* Negative Stock Alert */}
            {negativeStockItems.length > 0 && (
                <Card className="border-l-4 border-l-red-500 shadow-sm bg-red-50/50 dark:bg-red-900/10">
                    <CardContent className="p-4 flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <div className="p-2 bg-red-100 dark:bg-red-900/30 rounded-full text-red-600 dark:text-red-400">
                                <AlertTriangle className="w-5 h-5" />
                            </div>
                            <div>
                                <h4 className="font-bold text-red-700 dark:text-red-400">Negative Stock Alert</h4>
                                <p className="text-sm text-red-600/80 dark:text-red-400/80">
                                    {negativeStockItems.length} items have negative stock levels
                                </p>
                            </div>
                        </div>
                        <Link to="/inventory/edit-stock?filter=low-stock">
                            <Button size="sm" variant="outline" className="border-red-200 hover:bg-red-100 text-red-700 dark:border-red-800 dark:hover:bg-red-900/50 dark:text-red-400">
                                Fix Now <ArrowRight className="w-4 h-4 ml-1" />
                            </Button>
                        </Link>
                    </CardContent>
                </Card>
            )}

            {/* Expiry Alert */}
            {expiringBatches.length > 0 && (
                <Card className="border-l-4 border-l-amber-500 shadow-sm bg-amber-50/50 dark:bg-amber-900/10">
                    <CardContent className="p-4 flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <div className="p-2 bg-amber-100 dark:bg-amber-900/30 rounded-full text-amber-600 dark:text-amber-400">
                                <PackageX className="w-5 h-5" />
                            </div>
                            <div>
                                <h4 className="font-bold text-amber-700 dark:text-amber-400">Expiry Warning</h4>
                                <p className="text-sm text-amber-600/80 dark:text-amber-400/80">
                                    {expiringBatches.length} batches expiring soon
                                </p>
                            </div>
                        </div>
                        <Link to="/tools/expiry">
                            <Button size="sm" variant="outline" className="border-amber-200 hover:bg-amber-100 text-amber-700 dark:border-amber-800 dark:hover:bg-amber-900/50 dark:text-amber-400">
                                View <ArrowRight className="w-4 h-4 ml-1" />
                            </Button>
                        </Link>
                    </CardContent>
                </Card>
            )}
        </div>
    );
};
