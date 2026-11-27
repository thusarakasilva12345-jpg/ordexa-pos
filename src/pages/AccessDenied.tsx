import { useNavigate, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Lock, ArrowLeft, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { getPageLabel, getRequiredRoles, getRoleName } from '@/lib/permissions';

export default function AccessDenied() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  
  const attemptedPath = location.state?.from || location.pathname;
  const pageLabel = getPageLabel(attemptedPath);
  const requiredRoles = getRequiredRoles(attemptedPath);
  const userRole = user?.role ? getRoleName(user.role) : 'Unknown';

  return (
    <div className="h-screen flex items-center justify-center bg-background p-4">
      <Card className="max-w-2xl w-full shadow-2xl">
        <CardHeader className="text-center pt-12 pb-8">
          <div className="mx-auto w-32 h-32 bg-destructive/10 rounded-full flex items-center justify-center mb-6 relative">
            <div className="absolute inset-0 bg-destructive/5 rounded-full blur-2xl"></div>
            <Lock className="h-20 w-20 text-destructive relative z-10" />
          </div>
          <CardTitle className="text-5xl font-bold mb-3">Access Denied</CardTitle>
          <CardDescription className="text-xl">
            You don't have permission to access this page
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6 pb-12 px-8">
          <div className="bg-muted p-8 rounded-lg space-y-5">
            <div className="flex items-center gap-4 text-lg">
              <ShieldAlert className="h-7 w-7 text-muted-foreground flex-shrink-0" />
              <span className="font-semibold">Page:</span>
              <span className="text-muted-foreground font-medium">{pageLabel}</span>
            </div>
            <div className="flex items-center gap-4 text-lg">
              <ShieldAlert className="h-7 w-7 text-muted-foreground flex-shrink-0" />
              <span className="font-semibold">Your Role:</span>
              <span className="text-muted-foreground font-medium">{userRole}</span>
            </div>
            <div className="flex items-start gap-4 text-lg">
              <ShieldAlert className="h-7 w-7 text-muted-foreground mt-0.5 flex-shrink-0" />
              <div>
                <span className="font-semibold">Required Role:</span>
                <div className="text-muted-foreground font-medium">
                  {requiredRoles.map(getRoleName).join(' or ')}
                </div>
              </div>
            </div>
          </div>

          <p className="text-base text-muted-foreground text-center py-2">
            Please contact your administrator if you believe you should have access to this page.
          </p>

          <div className="flex gap-4 pt-2">
            <Button
              variant="outline"
              size="lg"
              className="flex-1 gap-2 text-lg h-14"
              onClick={() => navigate(-1)}
            >
              <ArrowLeft className="h-5 w-5" />
              Go Back
            </Button>
            <Button
              size="lg"
              className="flex-1 text-lg h-14"
              onClick={() => navigate('/selling')}
            >
              Go to Selling
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
