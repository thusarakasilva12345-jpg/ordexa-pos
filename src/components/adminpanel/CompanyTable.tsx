import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MoreHorizontal, Eye, CreditCard, Lock, Trash2, User, Unlock } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useState } from "react";
import { AddPaymentModal } from "./AddPaymentModal";
import { CompanyDetailsSheet } from "./CompanyDetailsSheet";
import { type Company, lockCompany, unlockCompany } from "@/lib/adminApi";
import { useToast } from "@/hooks/use-toast";

interface CompanyTableProps {
    companies: Company[];
    loading: boolean;
    onRefresh: () => void;
}

export const CompanyTable = ({ companies, loading, onRefresh }: CompanyTableProps) => {
    const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
    const [isDetailsSheetOpen, setIsDetailsSheetOpen] = useState(false);
    const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
    const { toast } = useToast();

    // Defensive check: ensure companies is an array
    const safeCompanies = Array.isArray(companies) ? companies : [];

    const selectedCompany = safeCompanies.find(c => c.id === selectedCompanyId) || null;

    const handleAddPayment = (company: Company) => {
        setSelectedCompanyId(company.id);
        setIsPaymentModalOpen(true);
    };

    const handleViewDetails = (company: Company) => {
        setSelectedCompanyId(company.id);
        setIsDetailsSheetOpen(true);
    };

    const handleLockToggle = async (company: Company) => {
        try {
            if (company.is_locked) {
                await unlockCompany(company.id);
                toast({
                    title: "Success",
                    description: `${company.name} has been unlocked`,
                });
            } else {
                await lockCompany(company.id, "Locked by admin");
                toast({
                    title: "Success",
                    description: `${company.name} has been locked`,
                });
            }
            onRefresh();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.response?.data?.error || "Failed to update company status",
                variant: "destructive",
            });
        }
    };

    const getStatusColor = (status: string) => {
        const normalizedStatus = status.toLowerCase();
        if (normalizedStatus === "active") {
            return "bg-green-100 text-green-700 hover:bg-green-100";
        }
        if (normalizedStatus === "locked" || normalizedStatus === "suspended") {
            return "bg-red-100 text-red-700 hover:bg-red-100";
        }
        if (normalizedStatus === "pending" || normalizedStatus === "trial") {
            return "bg-orange-100 text-orange-700 hover:bg-orange-100";
        }
        return "bg-gray-100 text-gray-700";
    };

    const formatDate = (dateString: string | null) => {
        if (!dateString) return "—";
        return new Date(dateString).toLocaleDateString('en-US', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        });
    };

    if (loading) {
        return (
            <div className="bg-card rounded-lg shadow-sm border border-border p-12">
                <div className="text-center text-muted-foreground text-lg">Loading companies...</div>
            </div>
        );
    }

    if (safeCompanies.length === 0) {
        return (
            <div className="bg-card rounded-lg shadow-sm border border-border p-12">
                <div className="text-center text-muted-foreground text-lg">No companies found</div>
            </div>
        );
    }

    return (
        <div className="bg-card rounded-lg shadow-sm border border-border overflow-hidden">
            <Table>
                <TableHeader>
                    <TableRow className="bg-muted/50 hover:bg-muted/50 border-border">
                        <TableHead className="w-[400px] py-6 text-base font-semibold text-muted-foreground">Company</TableHead>
                        <TableHead className="text-base font-semibold text-muted-foreground">Status</TableHead>
                        <TableHead className="text-base font-semibold text-muted-foreground">Plan</TableHead>
                        <TableHead className="text-base font-semibold text-muted-foreground">Users</TableHead>
                        <TableHead className="text-base font-semibold text-muted-foreground">Next Payment</TableHead>
                        <TableHead className="text-base font-semibold text-muted-foreground">Amount</TableHead>
                        <TableHead className="w-[50px]"></TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {safeCompanies.map((company) => (
                        <TableRow key={company.id} className="hover:bg-muted/30 border-border transition-colors">
                            <TableCell className="py-6">
                                <div className="flex items-center gap-4">
                                    <Avatar className="h-14 w-14 rounded-lg">
                                        <AvatarFallback className={`${company.avatar_color} text-white rounded-lg font-medium text-xl`}>
                                            {company.company_initials}
                                        </AvatarFallback>
                                    </Avatar>
                                    <div>
                                        <div className="font-semibold text-foreground text-lg">{company.name}</div>
                                        <div className="text-base text-muted-foreground">{company.email}</div>
                                    </div>
                                </div>
                            </TableCell>
                            <TableCell>
                                <Badge className={`${getStatusColor(company.is_locked ? 'locked' : company.subscription_status)} border-none shadow-none font-medium text-sm px-3 py-1`}>
                                    {company.is_locked ? 'Locked' : company.subscription_status.charAt(0).toUpperCase() + company.subscription_status.slice(1)}
                                </Badge>
                            </TableCell>
                            <TableCell className="font-semibold text-foreground/80 text-base capitalize">{company.subscription_plan}</TableCell>
                            <TableCell>
                                <div className="flex items-center gap-1 text-muted-foreground text-base">
                                    <User className="w-4 h-4" />
                                    {company.active_users || 0}A / {company.total_users || 0}T
                                </div>
                            </TableCell>
                            <TableCell className="text-muted-foreground text-base">{formatDate(company.next_payment_date)}</TableCell>
                            <TableCell>
                                <span className="font-bold text-foreground text-lg">Rs. {company.monthly_fee}</span>
                                <span className="text-muted-foreground text-base">/mo</span>
                            </TableCell>
                            <TableCell>
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button variant="ghost" className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground">
                                            <MoreHorizontal className="h-4 w-4" />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" className="w-[180px] bg-popover border-border text-popover-foreground">
                                        <DropdownMenuItem
                                            className="gap-2 cursor-pointer focus:bg-muted"
                                            onClick={() => handleViewDetails(company)}
                                        >
                                            <Eye className="w-4 h-4" /> View Details
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                            className="gap-2 cursor-pointer focus:bg-muted"
                                            onClick={() => handleAddPayment(company)}
                                        >
                                            <CreditCard className="w-4 h-4" /> Add Payment
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                            className="gap-2 cursor-pointer focus:bg-muted"
                                            onClick={() => handleLockToggle(company)}
                                        >
                                            {company.is_locked ? (
                                                <>
                                                    <Unlock className="w-4 h-4" /> Unlock Account
                                                </>
                                            ) : (
                                                <>
                                                    <Lock className="w-4 h-4" /> Lock Account
                                                </>
                                            )}
                                        </DropdownMenuItem>
                                        <DropdownMenuItem className="gap-2 text-destructive cursor-pointer focus:text-destructive focus:bg-destructive/10">
                                            <Trash2 className="w-4 h-4" /> Delete Company
                                        </DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>

            <AddPaymentModal
                isOpen={isPaymentModalOpen}
                onClose={() => setIsPaymentModalOpen(false)}
                company={selectedCompany}
                onSuccess={onRefresh}
            />

            <CompanyDetailsSheet
                isOpen={isDetailsSheetOpen}
                onClose={() => setIsDetailsSheetOpen(false)}
                company={selectedCompany}
                onRefresh={onRefresh}
            />
        </div>
    );
};
