import { useState, useEffect } from "react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { createCompany, getPackages } from "@/lib/adminApi";
import { useToast } from "@/hooks/use-toast";

interface AddCompanyModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: () => void;
}

export const AddCompanyModal = ({ isOpen, onClose, onSuccess }: AddCompanyModalProps) => {
    const [formData, setFormData] = useState({
        name: "",
        viewed_name: "",
        email: "",
        phone: "",
        subscription_plan: "starter",
    });
    const [loading, setLoading] = useState(false);
    const [packages, setPackages] = useState<any[]>([]);
    const { toast } = useToast();

    useEffect(() => {
        const fetchPackages = async () => {
            try {
                // We need to import getPackages from adminApi
                // Assuming getPackages is available and imported
                const data = await getPackages();
                setPackages(data);
            } catch (error) {
                console.error("Failed to fetch packages", error);
                toast({
                    title: "Error",
                    description: "Failed to load packages",
                    variant: "destructive",
                });
            }
        };
        fetchPackages();
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!formData.name || !formData.email || !formData.phone) {
            toast({
                title: "Validation Error",
                description: "Please fill in all required fields",
                variant: "destructive",
            });
            return;
        }

        try {
            setLoading(true);

            // Find selected package to get the price
            const selectedPackage = packages.find(p => p.name.toLowerCase() === formData.subscription_plan);
            const monthlyFee = selectedPackage ? parseFloat(selectedPackage.price) : 0;

            await createCompany({
                name: formData.name,
                viewed_name: formData.viewed_name || formData.name, // Default to name if empty
                email: formData.email,
                phone: formData.phone,
                subscription_plan: formData.subscription_plan,
                monthly_fee: monthlyFee.toString(),
            });

            toast({
                title: "Success",
                description: `${formData.name} has been added successfully`,
            });

            // Reset form
            // Reset form
            setFormData({
                name: "",
                viewed_name: "",
                email: "",
                phone: "",
                subscription_plan: "starter", // Default or first package
            });

            onClose();
            if (onSuccess) onSuccess();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.response?.data?.error || "Failed to create company",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-[500px]">
                <form onSubmit={handleSubmit}>
                    <DialogHeader>
                        <DialogTitle className="text-xl font-bold">Add New Company</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid gap-2">
                            <Label htmlFor="name">Company Name</Label>
                            <Input
                                id="name"
                                placeholder="keels"
                                className="border-orange-200 focus-visible:ring-orange-500"
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                required
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="viewed_name">Viewed Name (Optional)</Label>
                            <Input
                                id="viewed_name"
                                placeholder="Display Name (e.g. My Shop)"
                                className="border-orange-200 focus-visible:ring-orange-500"
                                value={formData.viewed_name}
                                onChange={(e) => setFormData({ ...formData, viewed_name: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="email">Email Address</Label>
                            <Input
                                id="email"
                                type="email"
                                placeholder="company@example.com"
                                value={formData.email}
                                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                required
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="phone">Phone Number</Label>
                            <Input
                                id="phone"
                                placeholder="+1 234 567 8900"
                                value={formData.phone}
                                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                required
                            />
                        </div>
                        <Select
                            value={formData.subscription_plan}
                            onValueChange={(value) => {
                                const selectedPackage = packages.find(p => p.name.toLowerCase() === value);
                                setFormData({ ...formData, subscription_plan: value });
                                // Store the selected package for fee calculation
                            }}
                        >
                            <SelectTrigger>
                                <SelectValue placeholder="Select a package" />
                            </SelectTrigger>
                            <SelectContent>
                                {packages.map((pkg) => (
                                    <SelectItem key={pkg.id} value={pkg.name.toLowerCase()}>
                                        {pkg.name} - ${pkg.price}/mo
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" type="button" onClick={onClose} disabled={loading}>
                            Cancel
                        </Button>
                        <Button
                            className="bg-orange-500 hover:bg-orange-600 text-white"
                            type="submit"
                            disabled={loading}
                        >
                            {loading ? "Adding..." : "Add Company"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
};
