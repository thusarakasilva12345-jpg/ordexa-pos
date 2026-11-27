import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Mail,
    Phone,
    Calendar,
    Building,
    HardDrive,
    User,
    CreditCard,
    Plus,
    MoreHorizontal,
    Lock,
    Unlock,
    Trash2,
    Pencil,
    Save,
    X,
} from "lucide-react";
import { useState, useEffect } from "react";
import { AddUserModal } from "./AddUserModal";
import { type Company, type User as CompanyUser, type Payment, type Package, getCompanyUsers, getCompanyPayments, getPackages, lockCompanyUser, unlockCompanyUser, deleteCompanyUser, updateCompany } from "@/lib/adminApi";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface CompanyDetailsSheetProps {
    isOpen: boolean;
    onClose: () => void;
    company: Company | null;
    onRefresh: () => void;
}

export const CompanyDetailsSheet = ({ isOpen, onClose, company, onRefresh }: CompanyDetailsSheetProps) => {
    const [isAddUserOpen, setIsAddUserOpen] = useState(false);
    const [users, setUsers] = useState<CompanyUser[]>([]);
    const [payments, setPayments] = useState<Payment[]>([]);
    const [packages, setPackages] = useState<Package[]>([]);
    const [loading, setLoading] = useState(false);
    const [deleteUserId, setDeleteUserId] = useState<string | null>(null);
    const [savingPlan, setSavingPlan] = useState(false);
    const [isEditingDetails, setIsEditingDetails] = useState(false);
    const [editForm, setEditForm] = useState({
        name: "",
        viewed_name: "",
        email: "",
        phone: ""
    });
    const [savingDetails, setSavingDetails] = useState(false);
    const { toast } = useToast();

    // Safe arrays to prevent .map() errors
    const safePackages = Array.isArray(packages) ? packages : [];
    const safeUsers = Array.isArray(users) ? users : [];
    const safePayments = Array.isArray(payments) ? payments : [];

    useEffect(() => {
        if (isOpen && company) {
            fetchCompanyData();
            fetchPackages();
            setEditForm({
                name: company.name,
                viewed_name: company.viewed_name || company.name,
                email: company.email,
                phone: company.phone || ""
            });
            setIsEditingDetails(false);
        }
    }, [isOpen, company]);

    const fetchPackages = async () => {
        try {
            const data = await getPackages();
            setPackages(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error("Failed to fetch packages", error);
        }
    };

    const fetchCompanyData = async () => {
        if (!company) return;

        try {
            setLoading(true);
            const [usersData, paymentsData] = await Promise.all([
                getCompanyUsers(company.id),
                getCompanyPayments(company.id)
            ]);
            setUsers(Array.isArray(usersData) ? usersData : []);
            setPayments(Array.isArray(paymentsData) ? paymentsData : []);
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.response?.data?.error || "Failed to fetch company details",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    const handleUserAdded = () => {
        setIsAddUserOpen(false);
        fetchCompanyData();
        onRefresh();
    };

    const handlePlanChange = async (newPlan: string) => {
        if (!company || savingPlan) return;

        try {
            setSavingPlan(true);
            const selectedPackage = safePackages.find(p => p.name.toLowerCase() === newPlan);
            const monthlyFee = selectedPackage ? parseFloat(selectedPackage.price) : 0;

            await updateCompany(company.id, {
                subscription_plan: newPlan,
                monthly_fee: monthlyFee.toString(),
            });

            toast({
                title: "Success",
                description: `Subscription plan updated to ${newPlan}`,
            });
            onRefresh();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.response?.data?.error || "Failed to update subscription plan",
                variant: "destructive",
            });
        } finally {
            setSavingPlan(false);
        }
    };

    const handleLockUser = async (userId: string, username: string) => {
        if (!company) return;

        try {
            await lockCompanyUser(company.id, userId);
            toast({
                title: "Success",
                description: `User ${username} has been locked`,
            });
            fetchCompanyData();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.response?.data?.error || "Failed to lock user",
                variant: "destructive",
            });
        }
    };

    const handleUnlockUser = async (userId: string, username: string) => {
        if (!company) return;

        try {
            await unlockCompanyUser(company.id, userId);
            toast({
                title: "Success",
                description: `User ${username} has been unlocked`,
            });
            fetchCompanyData();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.response?.data?.error || "Failed to unlock user",
                variant: "destructive",
            });
        }
    };

    const handleDeleteUser = async () => {
        if (!company || !deleteUserId) return;

        try {
            await deleteCompanyUser(company.id, deleteUserId);
            toast({
                title: "Success",
                description: "User has been deleted",
            });
            setDeleteUserId(null);
            fetchCompanyData();
            onRefresh();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.response?.data?.error || "Failed to delete user",
                variant: "destructive",
            });
        }
    };

    const handleSaveDetails = async () => {
        if (!company) return;

        try {
            setSavingDetails(true);
            await updateCompany(company.id, {
                name: editForm.name,
                viewed_name: editForm.viewed_name,
                email: editForm.email,
                phone: editForm.phone
            });

            toast({
                title: "Success",
                description: "Company details updated successfully",
            });
            setIsEditingDetails(false);
            onRefresh();
            // We need to update local company state or wait for parent refresh
            // But fetchCompanyData doesn't update 'company' prop which comes from parent
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.response?.data?.error || "Failed to update company details",
                variant: "destructive",
            });
        } finally {
            setSavingDetails(false);
        }
    };

    const getRoleBadgeColor = (role: string) => {
        const roleLower = role.toLowerCase();
        if (roleLower === "admin" || roleLower === "super_admin") return "bg-orange-100 text-orange-700";
        if (roleLower === "moderator" || roleLower === "manager") return "bg-purple-100 text-purple-700";
        if (roleLower === "user") return "bg-cyan-100 text-cyan-700";
        return "bg-gray-100 text-gray-700";
    };

    const formatDate = (dateString: string) => {
        return new Date(dateString).toLocaleDateString('en-US', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        });
    };

    if (!company) return null;

    return (
        <>
            <Sheet open={isOpen} onOpenChange={onClose}>
                <SheetContent className="w-[600px] sm:w-[700px] overflow-y-auto">
                    <SheetHeader className="mb-8">
                        <div className="flex items-center gap-5">
                            <Avatar className="h-20 w-20 rounded-xl">
                                <AvatarFallback className={`${company.avatar_color || 'bg-orange-500'} text-white text-2xl font-bold rounded-xl`}>
                                    {company.company_initials || 'TC'}
                                </AvatarFallback>
                            </Avatar>
                            <div>
                                <SheetTitle className="text-3xl font-bold mb-2 text-gray-900 dark:text-gray-100">{company.name}</SheetTitle>
                                <Badge className={`mt-2 ${company.is_locked ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300' : 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300'} hover:bg-green-100 border-none text-sm px-3 py-1`}>
                                    {company.is_locked ? 'Locked' : company.subscription_status.charAt(0).toUpperCase() + company.subscription_status.slice(1)}
                                </Badge>
                            </div>
                        </div>
                    </SheetHeader>

                    <div className="space-y-8">
                        {/* Contact Info */}
                        <div className="space-y-4 text-base text-gray-600 dark:text-gray-400">
                            <div className="flex justify-between items-center">
                                <h3 className="font-semibold text-gray-900 dark:text-gray-100">Company Details</h3>
                                {!isEditingDetails ? (
                                    <Button variant="ghost" size="sm" onClick={() => setIsEditingDetails(true)}>
                                        <Pencil className="w-4 h-4 mr-2" /> Edit
                                    </Button>
                                ) : (
                                    <div className="flex gap-2">
                                        <Button variant="ghost" size="sm" onClick={() => setIsEditingDetails(false)} disabled={savingDetails}>
                                            <X className="w-4 h-4 mr-2" /> Cancel
                                        </Button>
                                        <Button size="sm" onClick={handleSaveDetails} disabled={savingDetails}>
                                            <Save className="w-4 h-4 mr-2" /> Save
                                        </Button>
                                    </div>
                                )}
                            </div>

                            {!isEditingDetails ? (
                                <>
                                    <div className="flex items-center gap-4">
                                        <Building className="w-5 h-5" />
                                        <span className="text-base font-semibold">{company.viewed_name || company.name} <span className="text-sm font-normal text-gray-500">(Viewed Name)</span></span>
                                    </div>
                                    <div className="flex items-center gap-4">
                                        <Mail className="w-5 h-5" />
                                        <span className="text-base">{company.email}</span>
                                    </div>
                                    <div className="flex items-center gap-4">
                                        <Phone className="w-5 h-5" />
                                        <span className="text-base">{company.phone || '—'}</span>
                                    </div>
                                    <div className="flex items-center gap-4">
                                        <Calendar className="w-5 h-5" />
                                        <span className="text-base">Joined {formatDate(company.created_at)}</span>
                                    </div>
                                </>
                            ) : (
                                <div className="space-y-3 p-4 border rounded-lg bg-gray-50 dark:bg-gray-800/50">
                                    <div className="space-y-1">
                                        <Label htmlFor="edit-name">Official Name</Label>
                                        <Input
                                            id="edit-name"
                                            value={editForm.name}
                                            onChange={(e) => setEditForm(prev => ({ ...prev, name: e.target.value }))}
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="edit-viewed-name">Viewed Name</Label>
                                        <Input
                                            id="edit-viewed-name"
                                            value={editForm.viewed_name}
                                            onChange={(e) => setEditForm(prev => ({ ...prev, viewed_name: e.target.value }))}
                                            placeholder="Display name in app"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="edit-email">Email</Label>
                                        <Input
                                            id="edit-email"
                                            value={editForm.email}
                                            onChange={(e) => setEditForm(prev => ({ ...prev, email: e.target.value }))}
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="edit-phone">Phone</Label>
                                        <Input
                                            id="edit-phone"
                                            value={editForm.phone}
                                            onChange={(e) => setEditForm(prev => ({ ...prev, phone: e.target.value }))}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Subscription & Storage */}
                        <div className="space-y-5 pt-6 border-t dark:border-gray-800">
                            <div className="flex items-center gap-4">
                                <Building className="w-5 h-5 text-gray-500 dark:text-gray-400" />
                                <Select
                                    value={company.subscription_plan}
                                    onValueChange={handlePlanChange}
                                    disabled={savingPlan}
                                >
                                    <SelectTrigger className="w-[250px] h-11 bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-base text-gray-900 dark:text-gray-100">
                                        <SelectValue placeholder="Select plan" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {safePackages.map((pkg) => (
                                            <SelectItem key={pkg.id} value={pkg.name.toLowerCase()}>
                                                {pkg.name} - Rs. {parseFloat(pkg.price).toFixed(0)}/mo
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <span className="text-base text-gray-500 dark:text-gray-400">• Next: {formatDate(company.next_payment_date || new Date().toISOString())}</span>
                            </div>

                            <div className="space-y-3">
                                <div className="flex items-center gap-4 text-base text-gray-600 dark:text-gray-400">
                                    <HardDrive className="w-5 h-5" />
                                    <span>Storage Limit: {company.storage_limit_gb} GB</span>
                                </div>
                                <div className="flex items-center gap-4 text-base text-gray-600 dark:text-gray-400">
                                    <User className="w-5 h-5" />
                                    <span>Max Users: {company.max_users}</span>
                                </div>
                            </div>
                        </div>

                        {/* Tabs */}
                        <Tabs defaultValue="users" className="w-full">
                            <TabsList className="w-full grid grid-cols-2 bg-gray-50 dark:bg-gray-800 p-1 h-12">
                                <TabsTrigger value="users" className="data-[state=active]:bg-white dark:data-[state=active]:bg-gray-700 data-[state=active]:shadow-sm text-base dark:text-gray-200">
                                    <User className="w-5 h-5 mr-2" /> Users ({safeUsers.length})
                                </TabsTrigger>
                                <TabsTrigger value="payments" className="data-[state=active]:bg-white dark:data-[state=active]:bg-gray-700 data-[state=active]:shadow-sm text-base dark:text-gray-200">
                                    <CreditCard className="w-5 h-5 mr-2" /> Payments ({safePayments.length})
                                </TabsTrigger>
                            </TabsList>

                            <TabsContent value="users" className="mt-6 space-y-5">
                                <Button
                                    className="w-full bg-orange-500 hover:bg-orange-600 text-white h-12 text-base"
                                    onClick={() => setIsAddUserOpen(true)}
                                >
                                    <Plus className="w-5 h-5 mr-2" /> Add User
                                </Button>

                                {loading ? (
                                    <div className="text-center py-8 text-gray-500">Loading users...</div>
                                ) : safeUsers.length === 0 ? (
                                    <div className="text-center py-8 text-gray-500">No users found</div>
                                ) : (
                                    <div className="space-y-4">
                                        {safeUsers.map((user) => (
                                            <div key={user.id} className="flex items-center justify-between p-4 border rounded-lg bg-white dark:bg-gray-800 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-750 transition-colors">
                                                <div className="flex items-center gap-4">
                                                    <div>
                                                        <div className="flex items-center gap-3">
                                                            <span className="font-semibold text-gray-900 dark:text-gray-100 text-base">{user.full_name || user.username}</span>
                                                            <Badge variant="outline" className={`h-6 px-2 text-xs border-none ${!user.locked ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300' : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300'}`}>
                                                                {user.locked ? 'Locked' : 'Active'}
                                                            </Badge>
                                                        </div>
                                                        <div className="text-base text-gray-500 dark:text-gray-400 mt-1">{user.email || user.username}</div>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-3">
                                                    <Badge className={`${getRoleBadgeColor(user.role)} border-none hover:bg-opacity-80 text-sm px-3 py-1 capitalize`}>
                                                        {user.role}
                                                    </Badge>
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button variant="ghost" size="icon" className="h-9 w-9 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
                                                                <MoreHorizontal className="w-5 h-5" />
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end">
                                                            {user.locked ? (
                                                                <DropdownMenuItem onClick={() => handleUnlockUser(user.id, user.username)}>
                                                                    <Unlock className="w-4 h-4 mr-2" />
                                                                    Unlock User
                                                                </DropdownMenuItem>
                                                            ) : (
                                                                <DropdownMenuItem onClick={() => handleLockUser(user.id, user.username)}>
                                                                    <Lock className="w-4 h-4 mr-2" />
                                                                    Lock User
                                                                </DropdownMenuItem>
                                                            )}
                                                            <DropdownMenuItem
                                                                onClick={() => setDeleteUserId(user.id)}
                                                                className="text-red-600 focus:text-red-600 dark:text-red-400 dark:focus:text-red-300"
                                                            >
                                                                <Trash2 className="w-4 h-4 mr-2" />
                                                                Delete User
                                                            </DropdownMenuItem>
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </TabsContent>

                            <TabsContent value="payments" className="mt-6 space-y-5">
                                <div className="p-5 bg-orange-50 rounded-lg border border-orange-100">
                                    <div className="text-base text-gray-600 mb-2">Total Payments</div>
                                    <div className="text-3xl font-bold text-gray-900">
                                        Rs. {safePayments.reduce((sum, p) => sum + parseFloat(p.amount), 0).toFixed(2)}
                                    </div>
                                </div>

                                {loading ? (
                                    <div className="text-center py-8 text-gray-500">Loading payments...</div>
                                ) : safePayments.length === 0 ? (
                                    <div className="text-center py-8 text-gray-500">No payments found</div>
                                ) : (
                                    <div className="space-y-4">
                                        {safePayments.map((payment) => (
                                            <div key={payment.id} className="p-4 border rounded-lg bg-white dark:bg-gray-800 dark:border-gray-700">
                                                <div className="flex justify-between items-start mb-2">
                                                    <span className="font-semibold text-gray-900 dark:text-gray-100 text-lg">Rs. {payment.amount}</span>
                                                    <Badge variant="outline" className={`${payment.payment_status === 'completed' ? 'bg-green-50 text-green-700 border-green-200 dark:bg-green-900/30 dark:text-green-300 dark:border-green-800' : 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-900/30 dark:text-orange-300 dark:border-orange-800'} text-sm px-3 py-1 capitalize`}>
                                                        {payment.payment_status}
                                                    </Badge>
                                                </div>
                                                <div className="text-base text-gray-500 dark:text-gray-400">
                                                    {formatDate(payment.created_at)} • {payment.payment_method.replace('_', ' ')}
                                                </div>
                                                <div className="text-sm text-gray-400 dark:text-gray-500 mt-1">
                                                    {payment.notes || 'Monthly subscription'}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </TabsContent>
                        </Tabs>
                    </div>
                </SheetContent>
            </Sheet>

            <AddUserModal
                isOpen={isAddUserOpen}
                onClose={() => setIsAddUserOpen(false)}
                companyId={company.id}
                onSuccess={handleUserAdded}
            />

            <AlertDialog open={!!deleteUserId} onOpenChange={(open) => !open && setDeleteUserId(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete User</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to delete this user? This action cannot be undone and will permanently remove the user from the system.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDeleteUser} className="bg-red-600 hover:bg-red-700">
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
};
