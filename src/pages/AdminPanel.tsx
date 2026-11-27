import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAdminAuth } from "@/contexts/AdminAuthContext";
import { DashboardStats } from "@/components/adminpanel/DashboardStats";
import { CompanyTable } from "@/components/adminpanel/CompanyTable";
import { AddCompanyModal } from "@/components/adminpanel/AddCompanyModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Plus, LogOut, Package as PackageIcon } from "lucide-react";
import { getCompanies, getDashboardStats, type Company, type DashboardStats as Stats } from "@/lib/adminApi";
import { useToast } from "@/hooks/use-toast";
import ThemeSwitcher from "@/components/dashboard/ThemeSwitcher";

const AdminPanel = () => {
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [companies, setCompanies] = useState<Company[]>([]);
    const [stats, setStats] = useState<Stats | null>(null);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");
    const { isAdminAuthenticated, adminLogout } = useAdminAuth();
    const navigate = useNavigate();
    const { toast } = useToast();

    const handleLogout = async () => {
        await adminLogout();
        navigate('/admin-login', { replace: true });
    };

    useEffect(() => {
        if (!isAdminAuthenticated) {
            navigate('/admin-login', { replace: true });
        }
    }, [isAdminAuthenticated, navigate]);

    const fetchData = async () => {
        try {
            setLoading(true);
            const [companiesData, statsData] = await Promise.all([
                getCompanies(),
                getDashboardStats()
            ]);
            // Defensive check: ensure companiesData is an array
            setCompanies(Array.isArray(companiesData) ? companiesData : []);
            setStats(statsData);
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.response?.data?.error || "Failed to fetch data",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (isAdminAuthenticated) {
            fetchData();
        }
    }, [isAdminAuthenticated]);

    const handleCompanyAdded = () => {
        setIsModalOpen(false);
        fetchData();
    };

    const filteredCompanies = companies.filter(company =>
        company.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        company.email.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
        <div className="min-h-screen bg-background p-12 font-sans w-full transition-colors duration-300">
            {/* Header */}
            <div className="flex justify-between items-center mb-12">
                <div className="flex items-center gap-6">
                    <div className="flex items-center gap-3">
                        <div className="w-14 h-14 bg-primary rounded-xl flex items-center justify-center">
                            <div className="w-7 h-7 border-2 border-primary-foreground rounded-sm"></div>
                        </div>
                        <span className="text-4xl font-bold text-foreground">Ordexia</span>
                    </div>
                    <span className="text-3xl font-semibold text-muted-foreground">Admin Panel</span>
                </div>
                <div className="flex items-center gap-3">
                    <div className="w-56">
                        <ThemeSwitcher />
                    </div>
                    <Button
                        className="bg-primary hover:bg-primary/90 text-primary-foreground gap-2 shadow-sm px-6 py-6 text-lg"
                        onClick={() => navigate('/adminpanel/packages')}
                    >
                        <PackageIcon className="w-5 h-5" /> Manage Packages
                    </Button>
                    <Button
                        className="bg-accent hover:bg-accent/90 text-accent-foreground gap-2 shadow-sm px-6 py-6 text-lg"
                        onClick={() => setIsModalOpen(true)}
                    >
                        <Plus className="w-5 h-5" /> Add Company
                    </Button>
                    <Button
                        variant="outline"
                        className="gap-2 px-6 py-6 text-lg border-border text-foreground hover:bg-muted"
                        onClick={handleLogout}
                    >
                        <LogOut className="w-4 h-4" /> Logout
                    </Button>
                </div>
            </div>

            {/* Stats */}
            <DashboardStats stats={stats} loading={loading} />

            {/* Search and Table Header */}
            <div className="flex justify-between items-center mb-8">
                <div className="relative w-[500px]">
                    <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-muted-foreground w-5 h-5" />
                    <Input
                        placeholder="Search companies..."
                        className="pl-12 bg-card border-border focus-visible:ring-primary h-14 text-lg text-foreground"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                </div>
                <div className="text-lg text-muted-foreground font-medium">
                    {filteredCompanies.length} of {companies.length} companies
                </div>
            </div>

            {/* Table */}
            <CompanyTable companies={filteredCompanies} loading={loading} onRefresh={fetchData} />

            {/* Modal */}
            <AddCompanyModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSuccess={handleCompanyAdded}
            />
        </div>
    );
};

export default AdminPanel;
