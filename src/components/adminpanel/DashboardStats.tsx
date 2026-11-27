import { Card, CardContent } from "@/components/ui/card";
import { Building2, Users, DollarSign, AlertCircle } from "lucide-react";
import { type DashboardStats as Stats } from "@/lib/adminApi";

interface DashboardStatsProps {
    stats: Stats | null;
    loading: boolean;
}

export const DashboardStats = ({ stats, loading }: DashboardStatsProps) => {
    const statCards = [
        {
            title: "Total Companies",
            value: loading ? "—" : stats?.total_companies.toString() || "0",
            change: "+12% from last month",
            icon: Building2,
            color: "text-primary",
            bgColor: "bg-primary/10",
        },
        {
            title: "Active Users",
            value: loading ? "—" : stats?.total_users.toString() || "0",
            change: "+8% from last month",
            icon: Users,
            color: "text-primary",
            bgColor: "bg-primary/10",
        },
        {
            title: "Monthly Revenue",
            value: loading ? "—" : `Rs. ${parseFloat(stats?.total_revenue || "0").toFixed(0)}`,
            change: "+15% from last month",
            icon: DollarSign,
            color: "text-primary",
            bgColor: "bg-primary/10",
        },
        {
            title: "Locked Accounts",
            value: loading ? "—" : stats?.locked_companies.toString() || "0",
            change: null,
            icon: AlertCircle,
            color: "text-destructive",
            bgColor: "bg-destructive/10",
        },
    ];

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 mb-12">
            {statCards.map((stat, index) => (
                <Card key={index} className="border-border shadow-sm bg-card hover:bg-accent/5 transition-colors">
                    <CardContent className="p-8 flex justify-between items-start">
                        <div>
                            <p className="text-base font-medium text-muted-foreground mb-3">{stat.title}</p>
                            <h3 className="text-5xl font-bold text-foreground mb-3">{stat.value}</h3>
                            {stat.change && (
                                <p className="text-sm font-medium text-green-600 dark:text-green-400">{stat.change}</p>
                            )}
                        </div>
                        <div className={`p-4 rounded-xl ${stat.bgColor}`}>
                            <stat.icon className={`w-8 h-8 ${stat.color}`} />
                        </div>
                    </CardContent>
                </Card>
            ))}
        </div>
    );
};
