import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { createPackage, updatePackage, type Package } from "@/lib/adminApi";
import { Loader2 } from "lucide-react";

interface AddPackageModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    packageToEdit?: Package | null;
}

const AVAILABLE_FEATURES = [
    "Dashboard",
    "Selling",
    "Transactions",
    "Buying",
    // Banking
    "Banking",
    "Banking: Accounts",
    "Banking: Deposits",
    // Inventory
    "Inventory",
    "Inventory: Add Item",
    "Inventory: Edit Stock",
    "Inventory: Returns & Loss",
    "Inventory: Scope Manager",
    "Inventory: Recipe Manager",
    "Inventory: Supplier Manager",
    "Inventory: Discount Manager",
    // Staff
    "Staff",
    "Staff: Profiles",
    "Staff: Payroll",
    // Tools
    "Tools",
    "Tools: Reports",
    "Tools: Expenses",
    "Tools: Expiry Management",
    "Tools: Cheque Management",
    "Tools: Credit Management",
    "Tools: Cash Balancing",
    "Tools: Consumption",
    "Tools: Category Manager",
    "Tools: Customer Management",
    "Tools: Voucher Manager",
    // Settings
    "Settings"
];

export const AddPackageModal = ({ isOpen, onClose, onSuccess, packageToEdit }: AddPackageModalProps) => {
    const [loading, setLoading] = useState(false);
    const { toast } = useToast();

    const [formData, setFormData] = useState({
        name: "",
        description: "",
        price: "",
        features: [] as string[],
        max_users: 5
    });

    useEffect(() => {
        if (packageToEdit) {
            setFormData({
                name: packageToEdit.name,
                description: packageToEdit.description || "",
                price: packageToEdit.price,
                features: packageToEdit.features || [],
                max_users: packageToEdit.max_users || 5
            });
        } else {
            setFormData({
                name: "",
                description: "",
                price: "",
                features: [],
                max_users: 5
            });
        }
    }, [packageToEdit, isOpen]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            if (packageToEdit) {
                await updatePackage(packageToEdit.id, formData);
                toast({ title: "Success", description: "Package updated successfully" });
            } else {
                await createPackage(formData);
                toast({ title: "Success", description: "Package created successfully" });
            }
            onSuccess();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.response?.data?.error || "Failed to save package",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    const handleFeatureToggle = (feature: string) => {
        setFormData(prev => ({
            ...prev,
            features: prev.features.includes(feature)
                ? prev.features.filter(f => f !== feature)
                : [...prev.features, feature]
        }));
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                    <DialogTitle>{packageToEdit ? "Edit Package" : "Add New Package"}</DialogTitle>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="name">Package Name</Label>
                        <Input
                            id="name"
                            required
                            value={formData.name}
                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            placeholder="e.g., Enterprise"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="price">Monthly Price (Rs)</Label>
                        <Input
                            id="price"
                            type="number"
                            step="0.01"
                            required
                            value={formData.price}
                            onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                            placeholder="49.99"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="max_users">User Accounts (Limit)</Label>
                        <Input
                            id="max_users"
                            type="number"
                            required
                            value={formData.max_users}
                            onChange={(e) => setFormData({ ...formData, max_users: parseInt(e.target.value) || 5 })}
                            placeholder="5"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="description">Description</Label>
                        <Textarea
                            id="description"
                            value={formData.description}
                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                            placeholder="Package details..."
                        />
                    </div>

                    <div className="space-y-2">
                        <Label>Features Access</Label>
                        <div className="grid grid-cols-2 gap-2 border p-3 rounded-md max-h-48 overflow-y-auto">
                            {AVAILABLE_FEATURES.map((feature) => (
                                <div key={feature} className="flex items-center space-x-2">
                                    <Checkbox
                                        id={`feature-${feature}`}
                                        checked={formData.features.includes(feature)}
                                        onCheckedChange={() => handleFeatureToggle(feature)}
                                    />
                                    <label
                                        htmlFor={`feature-${feature}`}
                                        className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                                    >
                                        {feature}
                                    </label>
                                </div>
                            ))}
                        </div>
                    </div>

                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={loading} className="bg-orange-500 hover:bg-orange-600">
                            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {packageToEdit ? "Update Package" : "Create Package"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
};
