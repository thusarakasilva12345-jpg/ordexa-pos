import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Building2, Save, Crown, Users, Plus, Pencil, Trash2, Shield, User, Loader2, Lock, Unlock, Settings as SettingsIcon } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { getUsers, createUser, updateUser, deleteUser, lockUser, unlockUser, User as UserData } from '@/lib/userApi';
import { useAuth } from '@/contexts/AuthContext';
import { getCompanySettings, updateCompanySettings, getCompanyProfile, updateCompanyProfile } from '@/lib/companyApi';
import { Switch } from '@/components/ui/switch';
import { useCompanyName } from '@/hooks/useCompanyName';
import { useCompanyProfile } from '@/hooks/useCompanyProfile';

export default function Settings() {
  const { toast } = useToast();
  const { user: currentUser, refreshUser } = useAuth();
  const [companyName, setCompanyName] = useState('');
  const [officialName, setOfficialName] = useState('');
  const [slogan, setSlogan] = useState('');
  const [phone, setPhone] = useState('');
  const [phone2, setPhone2] = useState('');
  const [phone3, setPhone3] = useState('');
  const [phone4, setPhone4] = useState('');
  const [originalCompanyName, setOriginalCompanyName] = useState('');
  const [planName, setPlanName] = useState('Basic');
  const [maxUsers, setMaxUsers] = useState(5);
  const [isSaving, setIsSaving] = useState(false);
  const { setCompanyName: setGlobalCompanyName } = useCompanyName();
  const { profile, updateProfile, refreshProfile } = useCompanyProfile();

  // Company Settings State
  const [companySettings, setCompanySettings] = useState<any>({});

  // User Management State
  const [users, setUsers] = useState<UserData[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [isUserDialogOpen, setIsUserDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserData | null>(null);
  const [isEditingCompany, setIsEditingCompany] = useState(false);
  const [userForm, setUserForm] = useState({
    username: '',
    fullName: '',
    password: '',
    email: '',
    role: 'Cashier' as 'Admin' | 'Manager' | 'Cashier',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isAdmin = currentUser?.role === 'admin' || currentUser?.role === 'super_admin';

  useEffect(() => {
    // Initial load from user context if available
    if (currentUser?.company_viewed_name) {
      setCompanyName(currentUser.company_viewed_name);
      setOriginalCompanyName(currentUser.company_viewed_name);
    } else {
      const savedName = localStorage.getItem('company_name') || 'My Cafe';
      setCompanyName(savedName);
      setOriginalCompanyName(savedName);
    }
  }, [currentUser]);

  // Load Company Profile
  useEffect(() => {
    if (profile) {
      setCompanyName(profile.viewed_name || profile.name);
      setOriginalCompanyName(profile.viewed_name || profile.name);
      setOfficialName(profile.name);
      setSlogan(profile.slogan || '');
      setPhone(profile.phone || '');
      setPhone2(profile.phone_2 || '');
      setPhone3(profile.phone_3 || '');
      setPhone4(profile.phone_4 || '');
    }
  }, [profile]);

  useEffect(() => {
    if (isAdmin) {
      loadUsers();
    }
  }, [isAdmin]);

  // Load Company Settings
  useEffect(() => {
    if (currentUser?.company_id) {
      loadSettings();
    }
  }, [currentUser?.company_id]);

  const loadSettings = async () => {
    try {
      const settings = await getCompanySettings();
      setCompanySettings(settings || {});
    } catch (error) {
      console.error('❌ Failed to load company settings:', error);
    }
  };

  const handleSettingChange = async (key: string, value: any) => {
    if (!isAdmin) {
      toast({
        title: "Access Denied",
        description: "Only admins can change these settings",
        variant: "destructive"
      });
      return;
    }

    const newSettings = { ...companySettings, [key]: value };
    setCompanySettings(newSettings); // Optimistic UI update

    try {
      await updateCompanySettings(newSettings);
      // Refresh user context so other pages (like Selling) get the updated settings
      await refreshUser();
      toast({
        title: "Settings Updated",
        description: "Company settings have been saved",
      });
    } catch (error: any) {
      setCompanySettings(companySettings); // Revert on error
      toast({
        title: "Update Failed",
        description: error.message || "Failed to save settings",
        variant: "destructive"
      });
    }
  };

  const loadUsers = async () => {
    setIsLoadingUsers(true);
    try {
      const response = await getUsers();
      setUsers(response.users);
      setMaxUsers(response.maxUsers);
      setPlanName(response.packageName);

    } catch (error: any) {
      console.error('Failed to load users:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to load users',
        variant: 'destructive',
      });
    } finally {
      setIsLoadingUsers(false);
    }
  };

  const handleSaveCompany = async () => {
    if (!companyName.trim()) {
      toast({
        title: 'Validation Error',
        description: 'Company name cannot be empty',
        variant: 'destructive',
      });
      return;
    }

    setIsSaving(true);
    try {
      // Update via API
      await updateProfile({
        viewed_name: companyName.trim(),
        slogan: slogan.trim(),
        phone: phone.trim(),
        phone_2: phone2.trim(),
        phone_3: phone3.trim(),
        phone_4: phone4.trim(),
      });

      // Update global state via hook (which handles local storage and event)
      setGlobalCompanyName(companyName.trim());
      setOriginalCompanyName(companyName.trim());

      // Refresh user to get updated profile in context
      await refreshUser();
      await refreshProfile();

      toast({
        title: 'Success',
        description: 'Company display name updated successfully',
      });

      setIsEditingCompany(false);
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to update company name',
        variant: 'destructive',
      });
      console.error('Error saving settings:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelEdit = () => {
    setCompanyName(originalCompanyName);
    setIsEditingCompany(false);
  };

  const handleAddUser = () => {
    if (users.length >= maxUsers) {
      toast({
        title: 'Limit Reached',
        description: `Your package allows a maximum of ${maxUsers} users. Please upgrade your plan.`,
        variant: 'destructive',
      });
      return;
    }
    setEditingUser(null);
    setUserForm({
      username: '',
      fullName: '',
      password: '',
      email: '',
      role: 'Cashier',
    });
    setIsUserDialogOpen(true);
  };

  const handleEditUser = (user: UserData) => {
    setEditingUser(user);
    setUserForm({
      username: user.username,
      fullName: user.fullName,
      password: '',
      email: user.email || '',
      role: user.role,
    });
    setIsUserDialogOpen(true);
  };

  const handleDeleteUser = async (userId: string) => {
    if (!confirm('Are you sure you want to delete this user? This action cannot be undone.')) {
      return;
    }

    try {
      await deleteUser(userId);
      toast({
        title: 'Success',
        description: 'User deleted successfully',
      });
      loadUsers();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to delete user',
        variant: 'destructive',
      });
    }
  };

  const handleLockUser = async (userId: string | number, username: string) => {
    if (String(userId) === String(currentUser?.id)) {
      toast({
        title: 'Error',
        description: 'You cannot lock your own account',
        variant: 'destructive',
      });
      return;
    }

    if (!confirm(`Are you sure you want to lock ${username}? They will not be able to log in until unlocked.`)) {
      return;
    }

    try {
      await lockUser(userId);
      toast({
        title: 'Success',
        description: `User ${username} has been locked`,
      });
      loadUsers();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to lock user',
        variant: 'destructive',
      });
    }
  };

  const handleUnlockUser = async (userId: string, username: string) => {
    try {
      await unlockUser(userId);
      toast({
        title: 'Success',
        description: `User ${username} has been unlocked`,
      });
      loadUsers();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to unlock user',
        variant: 'destructive',
      });
    }
  };

  const handleSubmitUser = async () => {
    if (!userForm.username.trim() || !userForm.fullName.trim()) {
      toast({
        title: 'Validation Error',
        description: 'Username and full name are required',
        variant: 'destructive',
      });
      return;
    }

    if (!editingUser && !userForm.password.trim()) {
      toast({
        title: 'Validation Error',
        description: 'Password is required for new users',
        variant: 'destructive',
      });
      return;
    }

    if (!editingUser && userForm.password.length < 6) {
      toast({
        title: 'Validation Error',
        description: 'Password must be at least 6 characters',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingUser) {
        await updateUser(editingUser.id, {
          username: userForm.username,
          fullName: userForm.fullName,
          password: userForm.password || undefined,
          email: userForm.email || undefined,
          role: userForm.role,
        });
        toast({
          title: 'Success',
          description: 'User updated successfully',
        });
      } else {
        await createUser({
          username: userForm.username,
          fullName: userForm.fullName,
          password: userForm.password,
          email: userForm.email || undefined,
          role: userForm.role,
        });
        toast({
          title: 'Success',
          description: 'User created successfully',
        });
      }
      setIsUserDialogOpen(false);
      loadUsers();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to save user',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case 'Admin': return 'bg-red-500';
      case 'Manager': return 'bg-blue-500';
      case 'Cashier': return 'bg-green-500';
      default: return 'bg-gray-500';
    }
  };

  const getRoleIcon = (role: string) => {
    switch (role) {
      case 'Admin': return <Shield className="h-3 w-3" />;
      case 'Manager': return <Users className="h-3 w-3" />;
      case 'Cashier': return <User className="h-3 w-3" />;
      default: return null;
    }
  };

  const hasChanges =
    companyName.trim() !== originalCompanyName ||
    slogan.trim() !== (profile?.slogan || '').trim() ||
    phone.trim() !== (profile?.phone || '').trim() ||
    phone2.trim() !== (profile?.phone_2 || '').trim() ||
    phone3.trim() !== (profile?.phone_3 || '').trim() ||
    phone4.trim() !== (profile?.phone_4 || '').trim();

  return (
    <div className="h-full flex flex-col bg-background">
      {/* Header */}
      <div className="border-b bg-card px-6 py-4">
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">Manage your account and application preferences</p>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto">
        <Tabs defaultValue="general" className="h-full">
          <div className="border-b bg-card px-6">
            <TabsList className="bg-transparent h-12">
              <TabsTrigger value="general" className="gap-2">
                <Building2 className="h-4 w-4" />
                General
              </TabsTrigger>
              <TabsTrigger value="users" className="gap-2">
                <Users className="h-4 w-4" />
                Users
              </TabsTrigger>
              <TabsTrigger value="advance" className="gap-2">
                <SettingsIcon className="h-4 w-4" />
                Advance
              </TabsTrigger>
              <TabsTrigger value="subscription" className="gap-2">
                <Crown className="h-4 w-4" />
                Subscription
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="p-6">
            {/* General Tab */}
            <TabsContent value="general" className="mt-0 space-y-6">
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle>Company Information</CardTitle>
                      <CardDescription>
                        Update your company details and branding
                      </CardDescription>
                    </div>
                    {!isEditingCompany && (
                      <Button onClick={() => setIsEditingCompany(true)} variant="outline" className="gap-2">
                        <Pencil className="h-4 w-4" />
                        Edit
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="companyName">Company Name</Label>
                      {isEditingCompany ? (
                        <Input
                          id="companyName"
                          placeholder="Enter company name"
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          disabled={isSaving}
                          autoFocus
                        />
                      ) : (
                        <div className="flex items-center h-10 px-3 py-2 text-sm border rounded-md bg-muted/50">
                          {companyName}
                        </div>
                      )}
                      <p className="text-xs text-muted-foreground">
                        This is the display name shown in the application
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="slogan">Company Slogan</Label>
                      {isEditingCompany ? (
                        <Input
                          id="slogan"
                          placeholder="Enter company slogan (e.g. Your favorite café)"
                          value={slogan}
                          onChange={(e) => setSlogan(e.target.value)}
                          disabled={isSaving}
                        />
                      ) : (
                        <div className="flex items-center h-10 px-3 py-2 text-sm border rounded-md bg-muted/50">
                          {slogan || <span className="text-muted-foreground italic">No slogan set</span>}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="phone">Phone 1 (Main)</Label>
                      {isEditingCompany ? (
                        <Input
                          id="phone"
                          placeholder="Enter main phone number"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          disabled={isSaving}
                        />
                      ) : (
                        <div className="flex items-center h-10 px-3 py-2 text-sm border rounded-md bg-muted/50">
                          {phone || <span className="text-muted-foreground italic">No phone set</span>}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="phone2">Phone 2</Label>
                      {isEditingCompany ? (
                        <Input
                          id="phone2"
                          placeholder="Enter 2nd phone number"
                          value={phone2}
                          onChange={(e) => setPhone2(e.target.value)}
                          disabled={isSaving}
                        />
                      ) : (
                        <div className="flex items-center h-10 px-3 py-2 text-sm border rounded-md bg-muted/50">
                          {phone2 || <span className="text-muted-foreground italic">--</span>}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="phone3">Phone 3</Label>
                      {isEditingCompany ? (
                        <Input
                          id="phone3"
                          placeholder="Enter 3rd phone number"
                          value={phone3}
                          onChange={(e) => setPhone3(e.target.value)}
                          disabled={isSaving}
                        />
                      ) : (
                        <div className="flex items-center h-10 px-3 py-2 text-sm border rounded-md bg-muted/50">
                          {phone3 || <span className="text-muted-foreground italic">--</span>}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="phone4">Phone 4</Label>
                      {isEditingCompany ? (
                        <Input
                          id="phone4"
                          placeholder="Enter 4th phone number"
                          value={phone4}
                          onChange={(e) => setPhone4(e.target.value)}
                          disabled={isSaving}
                        />
                      ) : (
                        <div className="flex items-center h-10 px-3 py-2 text-sm border rounded-md bg-muted/50">
                          {phone4 || <span className="text-muted-foreground italic">--</span>}
                        </div>
                      )}
                    </div>
                    <div className="space-y-2">
                      <Label>Official Name</Label>
                      <div className="flex items-center h-10 px-3 py-2 text-sm border rounded-md bg-muted/50 text-muted-foreground">
                        {officialName || 'Loading...'}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Registered legal name (Contact admin to change)
                      </p>
                    </div>
                  </div>

                  {isEditingCompany && (
                    <div className="flex gap-2">
                      <Button
                        onClick={handleSaveCompany}
                        disabled={isSaving || !companyName.trim()}
                        className="gap-2"
                      >
                        <Save className="h-4 w-4" />
                        {isSaving ? 'Saving...' : 'Save Changes'}
                      </Button>
                      <Button
                        onClick={handleCancelEdit}
                        variant="outline"
                        disabled={isSaving}
                      >
                        Cancel
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>System Information</CardTitle>
                  <CardDescription>
                    Application version and technical details
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-6 md:grid-cols-3">
                    <div>
                      <Label className="text-xs text-muted-foreground">Version</Label>
                      <p className="text-lg font-semibold mt-1">2.4.0</p>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Database</Label>
                      <p className="text-lg font-semibold mt-1">PostgreSQL 16</p>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Last Updated</Label>
                      <p className="text-lg font-semibold mt-1">December 3, 2025</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Users Tab */}
            <TabsContent value="users" className="mt-0">
              {!isAdmin ? (
                <Card>
                  <CardContent className="p-8 text-center">
                    <Shield className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                    <p className="text-lg font-semibold mb-2">Admin Access Required</p>
                    <p className="text-muted-foreground">
                      You need admin privileges to manage users
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle>User Management</CardTitle>
                        <CardDescription>
                          Add and manage users ({users.length}/{maxUsers} used)
                        </CardDescription>
                      </div>
                      <Button onClick={handleAddUser} className="gap-2" disabled={users.length >= maxUsers}>
                        <Plus className="h-4 w-4" />
                        {users.length >= maxUsers ? 'Limit Reached' : 'Add User'}
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {isLoadingUsers ? (
                      <div className="flex items-center justify-center p-8">
                        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                      </div>
                    ) : (
                      <>
                        <div className="rounded-md border">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Username</TableHead>
                                <TableHead>Full Name</TableHead>
                                <TableHead>Role</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Created</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {users.length === 0 ? (
                                <TableRow>
                                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                                    No users found. Click "Add User" to create one.
                                  </TableCell>
                                </TableRow>
                              ) : (
                                users.map((user) => (
                                  <TableRow key={user.id}>
                                    <TableCell className="font-medium">{user.username}</TableCell>
                                    <TableCell>{user.fullName}</TableCell>
                                    <TableCell>
                                      <Badge className={`${getRoleBadgeColor(user.role)} gap-1`}>
                                        {getRoleIcon(user.role)}
                                        {user.role}
                                      </Badge>
                                    </TableCell>
                                    <TableCell>
                                      <Badge variant={user.active ? 'default' : 'secondary'}>
                                        {user.active ? 'Active' : 'Inactive'}
                                      </Badge>
                                      {user.locked && (
                                        <Badge variant="destructive" className="ml-2">
                                          <Lock className="h-3 w-3 mr-1" />
                                          Locked
                                        </Badge>
                                      )}
                                    </TableCell>
                                    <TableCell>{new Date(user.createdAt).toLocaleDateString()}</TableCell>
                                    <TableCell className="text-right">
                                      <div className="flex justify-end gap-2">
                                        {user.locked ? (
                                          <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => handleUnlockUser(user.id, user.username)}
                                            className="text-green-600 hover:text-green-700"
                                            disabled={!isAdmin}
                                          >
                                            <Unlock className="h-4 w-4" />
                                          </Button>
                                        ) : (
                                          <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => handleLockUser(user.id, user.username)}
                                            className="text-orange-600 hover:text-orange-700"
                                            disabled={!isAdmin || String(user.id) === String(currentUser?.id)}
                                          >
                                            <Lock className="h-4 w-4" />
                                          </Button>
                                        )}
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          onClick={() => handleEditUser(user)}
                                          disabled={!isAdmin}
                                        >
                                          <Pencil className="h-4 w-4" />
                                        </Button>
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          onClick={() => handleDeleteUser(String(user.id))}
                                          className="text-red-600 hover:text-red-700"
                                          disabled={!isAdmin || String(user.id) === String(currentUser?.id)}
                                        >
                                          <Trash2 className="h-4 w-4" />
                                        </Button>
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                ))
                              )}
                            </TableBody>
                          </Table>
                        </div>

                        <div className="mt-4 text-sm text-muted-foreground">
                          <p className="font-semibold mb-2">Role Permissions:</p>
                          <ul className="space-y-1 ml-4">
                            <li className="flex items-center gap-2">
                              <Shield className="h-3 w-3 text-red-500" />
                              <strong>Admin:</strong> Full system access, manage users and settings
                            </li>
                            <li className="flex items-center gap-2">
                              <Users className="h-3 w-3 text-blue-500" />
                              <strong>Manager:</strong> Access to reports and inventory management
                            </li>
                            <li className="flex items-center gap-2">
                              <User className="h-3 w-3 text-green-500" />
                              <strong>Cashier:</strong> Point of sale and basic transactions only
                            </li>
                          </ul>
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            {/* Advance Tab */}
            <TabsContent value="advance" className="mt-0">
              {!isAdmin ? (
                <Card>
                  <CardContent className="p-8 text-center">
                    <Shield className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                    <p className="text-lg font-semibold mb-2">Admin Access Required</p>
                    <p className="text-muted-foreground">
                      You need admin privileges to modify advanced settings
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <CardHeader>
                    <CardTitle>Advanced Settings</CardTitle>
                    <CardDescription>
                      Configure advanced application behavior and inventory controls
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="flex items-center justify-between space-x-2">
                      <div className="flex flex-col space-y-1">
                        <Label htmlFor="over-stock" className="text-base font-medium">
                          Allow Selling Over Stock
                        </Label>
                        <span className="text-sm text-muted-foreground">
                          When enabled, cashiers can sell items even if the stock count is zero or insufficient, resulting in negative stock.
                        </span>
                      </div>
                      <Switch
                        id="over-stock"
                        checked={companySettings.allowSellingOverStock || false}
                        onCheckedChange={(checked) => handleSettingChange('allowSellingOverStock', checked)}
                      />
                    </div>
                    {/* Potentially other advanced settings here */}
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            {/* Subscription Tab */}
            <TabsContent value="subscription" className="mt-0">
              <Card>
                <CardHeader>
                  <CardTitle>Subscription Plan</CardTitle>
                  <CardDescription>
                    Your current plan and billing information
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between p-6 border rounded-lg bg-gradient-to-br from-yellow-50 to-orange-50 dark:from-yellow-950/20 dark:to-orange-950/20">
                    <div className="space-y-2">
                      <div className="flex items-center gap-3">
                        <h3 className="text-2xl font-bold capitalize text-primary">{planName}</h3>
                        <Badge className="bg-gradient-to-r from-yellow-500 to-orange-500">
                          Active
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        Unlimited transactions • Multi-user access • Advanced reports
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-4xl font-bold">₹999</p>
                      <p className="text-sm text-muted-foreground">per month</p>
                    </div>
                  </div>

                  <div className="mt-6 grid gap-4 md:grid-cols-2">
                    <div className="p-4 border rounded-lg">
                      <p className="text-sm text-muted-foreground">Next billing date</p>
                      <p className="text-lg font-semibold mt-1">January 3, 2026</p>
                    </div>
                    <div className="p-4 border rounded-lg">
                      <p className="text-sm text-muted-foreground">Payment method</p>
                      <p className="text-lg font-semibold mt-1">Credit Card •••• 4242</p>
                    </div>
                  </div>

                  <div className="mt-6 flex gap-3">
                    <Button variant="outline">Change Plan</Button>
                    <Button variant="outline">Update Payment Method</Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </div>
        </Tabs>
      </div>

      {/* User Dialog */}
      <Dialog open={isUserDialogOpen} onOpenChange={setIsUserDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingUser ? 'Edit User' : 'Add New User'}</DialogTitle>
            <DialogDescription>
              {editingUser ? 'Update user information and permissions' : 'Create a new user account with username, password and role'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="username">Username *</Label>
              <Input
                id="username"
                placeholder="Enter username"
                value={userForm.username}
                onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="fullName">Full Name *</Label>
              <Input
                id="fullName"
                placeholder="Enter full name"
                value={userForm.fullName}
                onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })}
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email (optional)</Label>
              <Input
                id="email"
                type="email"
                placeholder="Enter email address"
                value={userForm.email}
                onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">
                Password {editingUser ? '(leave blank to keep current)' : '*'}
              </Label>
              <Input
                id="password"
                type="password"
                placeholder={editingUser ? "Enter new password (optional)" : "Enter password (min 6 characters)"}
                value={userForm.password}
                onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                disabled={isSubmitting}
              />
              {!editingUser && (
                <p className="text-xs text-muted-foreground">
                  Minimum 6 characters required
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="role">Role *</Label>
              <Select
                value={userForm.role}
                onValueChange={(value: any) => setUserForm({ ...userForm, role: value })}
                disabled={isSubmitting}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Cashier">
                    <div className="flex items-center gap-2">
                      <User className="h-4 w-4 text-green-500" />
                      Cashier
                    </div>
                  </SelectItem>
                  <SelectItem value="Manager">
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-blue-500" />
                      Manager
                    </div>
                  </SelectItem>
                  <SelectItem value="Admin">
                    <div className="flex items-center gap-2">
                      <Shield className="h-4 w-4 text-red-500" />
                      Admin
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {userForm.role === 'Admin' && 'Full system access and user management'}
                {userForm.role === 'Manager' && 'Access to reports and inventory management'}
                {userForm.role === 'Cashier' && 'Point of sale and basic transactions only'}
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsUserDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSubmitUser} disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : editingUser ? 'Update User' : 'Create User'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
