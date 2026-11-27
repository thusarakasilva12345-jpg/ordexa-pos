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
import { type Company } from "@/lib/adminApi";

interface AddPaymentModalProps {
    isOpen: boolean;
    onClose: () => void;
    company: Company | null;
    onSuccess?: () => void;
}

export const AddPaymentModal = ({ isOpen, onClose, company }: AddPaymentModalProps) => {
    if (!company) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                    <DialogTitle className="text-xl font-bold">Add Payment - {company.name}</DialogTitle>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                    <div className="grid gap-2">
                        <Label htmlFor="amount">Amount (Rs)</Label>
                        <Input
                            id="amount"
                            placeholder="Enter amount"
                            className="border-gray-200 focus-visible:ring-orange-500"
                        />
                    </div>

                    <div className="grid gap-2">
                        <Label htmlFor="method">Payment Method</Label>
                        <Select defaultValue="credit_card">
                            <SelectTrigger className="border-gray-200 focus:ring-orange-500">
                                <SelectValue placeholder="Select method" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="credit_card">Credit Card</SelectItem>
                                <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                                <SelectItem value="cash">Cash</SelectItem>
                                <SelectItem value="check">Check</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="grid gap-2">
                        <Label htmlFor="status">Payment Status</Label>
                        <Select defaultValue="completed">
                            <SelectTrigger className="border-gray-200 focus:ring-orange-500">
                                <SelectValue placeholder="Select status" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="completed">Completed</SelectItem>
                                <SelectItem value="pending">Pending</SelectItem>
                                <SelectItem value="failed">Failed</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="grid gap-2">
                        <Label htmlFor="description">Description</Label>
                        <Input
                            id="description"
                            placeholder="Monthly subscription"
                            className="border-gray-200 focus-visible:ring-orange-500"
                        />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button className="bg-orange-500 hover:bg-orange-600 text-white">
                        Add Payment
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
