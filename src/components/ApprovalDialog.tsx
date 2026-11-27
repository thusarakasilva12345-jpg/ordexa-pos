import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Lock, AlertCircle } from "lucide-react";

interface ApprovalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApproved: (username: string, password: string) => void;
  title: string;
  description: string;
  requiredRoles?: string[];
}

export function ApprovalDialog({
  open,
  onOpenChange,
  onApproved,
  title,
  description,
  requiredRoles = ['admin', 'super_admin', 'manager']
}: ApprovalDialogProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [error, setError] = useState("");

  const handleApprove = async () => {
    if (!username || !password) {
      setError("Please enter username and password");
      return;
    }

    setIsVerifying(true);
    setError("");

    // Just pass credentials back to parent - backend will verify
    setUsername("");
    setPassword("");
    setError("");
    setIsVerifying(false);
    onApproved(username, password);
  };

  const handleCancel = () => {
    setUsername("");
    setPassword("");
    setError("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <div className="flex items-center gap-4 mb-3">
            <div className="w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center">
              <Lock className="h-8 w-8 text-amber-600" />
            </div>
            <div>
              <DialogTitle className="text-3xl font-bold">{title}</DialogTitle>
              <DialogDescription className="text-base mt-2">
                {description}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-6 py-6">
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3">
            <AlertCircle className="h-6 w-6 text-amber-600 mt-0.5 flex-shrink-0" />
            <p className="text-base text-amber-800">
              Manager or Admin approval required to proceed with this action.
            </p>
          </div>

          <div className="space-y-5">
            <div>
              <Label htmlFor="approval-username" className="text-lg">Username</Label>
              <Input
                id="approval-username"
                type="text"
                placeholder="Enter manager/admin username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleApprove()}
                disabled={isVerifying}
                autoFocus
                className="h-12 text-lg"
              />
            </div>

            <div>
              <Label htmlFor="approval-password" className="text-lg">Password</Label>
              <Input
                id="approval-password"
                type="password"
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleApprove()}
                disabled={isVerifying}
                className="h-12 text-lg"
              />
            </div>

            {error && (
              <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-4 flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-destructive mt-0.5 flex-shrink-0" />
                <p className="text-base text-destructive">{error}</p>
              </div>
            )}
          </div>
        </div>

        <div className="flex gap-4 justify-end">
          <Button
            variant="outline"
            onClick={handleCancel}
            disabled={isVerifying}
            size="lg"
            className="text-base px-8"
          >
            Cancel
          </Button>
          <Button
            onClick={handleApprove}
            disabled={isVerifying}
            size="lg"
            className="text-base px-8"
          >
            {isVerifying ? "Verifying..." : "Approve"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
