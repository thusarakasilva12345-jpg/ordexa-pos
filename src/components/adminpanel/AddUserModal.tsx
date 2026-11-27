import { useState } from "react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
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
import { User, Users, Shield } from "lucide-react";
import { createCompanyUser } from "@/lib/adminApi";
import { useToast } from "@/hooks/use-toast";

interface AddUserModalProps {
    isOpen: boolean;
    onClose: () => void;
    companyId: string;
    onSuccess?: () => void;
}

export const AddUserModal = ({ isOpen, onClose, companyId, onSuccess }: AddUserModalProps) => {
    const [formData, setFormData] = useState({
        username: "",
        fullName: "",
        email: "",
        password: "",
        role: "cashier",
    });
    const [loading, setLoading] = useState(false);
    const { toast } = useToast();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        // Validation
        if (!formData.username || !formData.fullName || !formData.password) {
            toast({
                title: "Validation Error",
                description: "Please fill in all required fields",
                variant: "destructive",
            });
            return;
        }

        if (formData.password.length < 6) {
            toast({
                title: "Validation Error",
                description: "Password must be at least 6 characters",
                variant: "destructive",
            });
            return;
        }

        try {
            setLoading(true);
            await createCompanyUser(companyId, {
                username: formData.username,
                email: formData.email,
                password: formData.password,
                full_name: formData.fullName,
                role: formData.role,
            });

            toast({
                title: "Success",
                description: `User ${formData.username} has been created successfully`,
            });

            // Reset form
            setFormData({
                username: "",
                fullName: "",
                email: "",
                password: "",
                role: "cashier",
            });

            onClose();
            if (onSuccess) onSuccess();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.response?.data?.error || "Failed to create user",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-[425px]">
                <form onSubmit={handleSubmit}>
                    <DialogHeader>
                        <DialogTitle className="text-xl font-bold">Add New User</DialogTitle>
                        <DialogDescription>
                            Create a new user account with username, password and role
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid gap-2">
                            <Label htmlFor="username">Username *</Label>
                            <Input
                                id="username"
                                placeholder="Enter username"
                                className="border-orange-200 focus-visible:ring-orange-500"
                                value={formData.username}
                                onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                                disabled={loading}
                                required
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="fullname">Full Name *</Label>
                            <Input
                                id="fullname"
                                placeholder="Enter full name"
                                className="border-orange-200 focus-visible:ring-orange-500"
                                value={formData.fullName}
                                onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                                disabled={loading}
                                required
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="email">Email (optional)</Label>
                            <Input
                                id="email"
                                type="email"
                                placeholder="Enter email address"
                                className="border-orange-200 focus-visible:ring-orange-500"
                                value={formData.email}
                                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                disabled={loading}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="password">Password *</Label>
                            <Input
                                id="password"
                                type="password"
                                placeholder="Enter password (min 6 characters)"
                                className="border-orange-200 focus-visible:ring-orange-500"
                                value={formData.password}
                                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                                disabled={loading}
                                required
                            />
                            <p className="text-xs text-muted-foreground">
                                Minimum 6 characters required
                            </p>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="role">Role *</Label>
                            <Select 
                                value={formData.role}
                                onValueChange={(value) => setFormData({ ...formData, role: value })}
                                disabled={loading}
                            >
                                <SelectTrigger className="border-orange-200 focus:ring-orange-500">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="cashier">
                                        <div className="flex items-center gap-2">
                                            <User className="h-4 w-4 text-green-500" />
                                            Cashier
                                        </div>
                                    </SelectItem>
                                    <SelectItem value="manager">
                                        <div className="flex items-center gap-2">
                                            <Users className="h-4 w-4 text-blue-500" />
                                            Manager
                                        </div>
                                    </SelectItem>
                                    <SelectItem value="admin">
                                        <div className="flex items-center gap-2">
                                            <Shield className="h-4 w-4 text-red-500" />
                                            Admin
                                        </div>
                                    </SelectItem>
                                </SelectContent>
                            </Select>
                            <p className="text-xs text-muted-foreground">
                                {formData.role === 'admin' && 'Full system access and user management'}
                                {formData.role === 'manager' && 'Access to reports and inventory management'}
                                {formData.role === 'cashier' && 'Point of sale and basic transactions only'}
                            </p>
                        </div>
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
                            {loading ? "Creating..." : "Create User"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
};
