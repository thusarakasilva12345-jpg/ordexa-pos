import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Plus, ArrowLeft, Loader2, Package as PackageIcon, Pencil, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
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
import { getPackages, deletePackage, type Package } from "@/lib/adminApi";
import { AddPackageModal } from "@/components/adminpanel/AddPackageModal";
import ThemeSwitcher from "@/components/dashboard/ThemeSwitcher";

const AdminPackages = () => {
    const [packages, setPackages] = useState<Package[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingPackage, setEditingPackage] = useState<Package | null>(null);
    const [deleteId, setDeleteId] = useState<string | null>(null);
    const navigate = useNavigate();
    const { toast } = useToast();

    const fetchPackages = async () => {
        try {
            setLoading(true);
            const data = await getPackages();
            setPackages(data);
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.response?.data?.error || "Failed to fetch packages",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchPackages();
    }, []);

    const handleEdit = (pkg: Package) => {
        setEditingPackage(pkg);
        setIsModalOpen(true);
    };

    const handleDelete = async () => {
        if (!deleteId) return;
        try {
            await deletePackage(deleteId);
            toast({ title: "Success", description: "Package deleted successfully" });
            fetchPackages();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.response?.data?.error || "Failed to delete package",
                variant: "destructive",
            });
        } finally {
            setDeleteId(null);
        }
    };

    const handleModalClose = () => {
        setIsModalOpen(false);
        setEditingPackage(null);
    };

    const handleSuccess = () => {
        handleModalClose();
        fetchPackages();
    };

    return (
        <div className="min-h-screen bg-background p-12 font-sans w-full transition-colors duration-300">
            {/* Header */}
            <div className="flex justify-between items-center mb-12">
                <div className="flex items-center gap-6">
                    <Button variant="ghost" size="icon" onClick={() => navigate('/adminpanel')}>
                        <ArrowLeft className="w-6 h-6 text-muted-foreground hover:text-foreground" />
                    </Button>
                    <div className="flex items-center gap-3">
                        <div className="w-14 h-14 bg-primary rounded-xl flex items-center justify-center">
                            <PackageIcon className="w-7 h-7 text-primary-foreground" />
                        </div>
                        <span className="text-4xl font-bold text-foreground">Packages</span>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <div className="w-56">
                        <ThemeSwitcher />
                    </div>
                    <Button
                        className="bg-primary hover:bg-primary/90 text-primary-foreground gap-2 shadow-sm px-6 py-6 text-lg"
                        onClick={() => setIsModalOpen(true)}
                    >
                        <Plus className="w-5 h-5" /> Add Package
                    </Button>
                </div>
            </div>

            {/* Content */}
            <div className="bg-card rounded-xl shadow-sm border border-border overflow-hidden">
                <Table>
                    <TableHeader>
                        <TableRow className="bg-muted/50 border-border">
                            <TableHead className="w-[200px] py-6 px-6 text-muted-foreground font-medium">Name</TableHead>
                            <TableHead className="py-6 px-6 text-muted-foreground font-medium">Price</TableHead>
                            <TableHead className="py-6 px-6 text-muted-foreground font-medium">Description</TableHead>
                            <TableHead className="py-6 px-6 text-muted-foreground font-medium">Features</TableHead>
                            <TableHead className="py-6 px-6 text-muted-foreground font-medium text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loading ? (
                            <TableRow>
                                <TableCell colSpan={5} className="h-32 text-center">
                                    <div className="flex items-center justify-center text-muted-foreground gap-2">
                                        <Loader2 className="w-5 h-5 animate-spin" /> Loading packages...
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : packages.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={5} className="h-32 text-center text-muted-foreground text-lg">
                                    No packages found. Create one to get started.
                                </TableCell>
                            </TableRow>
                        ) : (
                            packages.map((pkg) => (
                                <TableRow key={pkg.id} className="hover:bg-muted/30 border-border transition-colors">
                                    <TableCell className="py-6 px-6 font-medium text-lg text-foreground">{pkg.name}</TableCell>
                                    <TableCell className="py-6 px-6 text-lg text-foreground">
                                        Rs. {parseFloat(pkg.price).toFixed(2)}
                                        <span className="text-sm text-muted-foreground ml-1">/mo</span>
                                    </TableCell>
                                    <TableCell className="py-6 px-6 text-muted-foreground max-w-md truncate">
                                        {pkg.description || '-'}
                                    </TableCell>
                                    <TableCell className="py-6 px-6">
                                        <div className="flex flex-wrap gap-2">
                                            {pkg.features?.slice(0, 3).map((feature, i) => (
                                                <Badge key={i} variant="secondary" className="bg-primary/10 text-primary hover:bg-primary/20">
                                                    {feature}
                                                </Badge>
                                            ))}
                                            {pkg.features?.length > 3 && (
                                                <Badge variant="outline" className="text-muted-foreground border-border">
                                                    +{pkg.features.length - 3} more
                                                </Badge>
                                            )}
                                        </div>
                                    </TableCell>
                                    <TableCell className="py-6 px-6 text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-10 w-10 text-muted-foreground hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20"
                                                onClick={() => handleEdit(pkg)}
                                            >
                                                <Pencil className="w-5 h-5" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-10 w-10 text-muted-foreground hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                                                onClick={() => setDeleteId(pkg.id)}
                                            >
                                                <Trash2 className="w-5 h-5" />
                                            </Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </div>

            <AddPackageModal
                isOpen={isModalOpen}
                onClose={handleModalClose}
                onSuccess={handleSuccess}
                packageToEdit={editingPackage}
            />

            <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This action cannot be undone. This will permanently delete the package.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700">
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default AdminPackages;
