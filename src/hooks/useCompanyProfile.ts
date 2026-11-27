import { useState, useEffect } from 'react';
import { getCompanyProfile, updateCompanyProfile as apiUpdateCompanyProfile, CompanyProfile } from '@/lib/companyApi';
import { getDatabase } from '@/lib/db';
import { useToast } from '@/hooks/use-toast';

export function useCompanyProfile() {
    const [profile, setProfile] = useState<CompanyProfile | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const { toast } = useToast();

    const loadProfile = async () => {
        setIsLoading(true);
        try {
            // 1. Try to load from offline DB first for speed/offline support
            const db = await getDatabase();
            const cachedProfile = await db.get('metadata', 'company_profile');

            if (cachedProfile && cachedProfile.value) {
                setProfile(cachedProfile.value as CompanyProfile);
            }

            // 2. Fetch fresh data from API if online
            if (navigator.onLine) {
                try {
                    const freshProfile = await getCompanyProfile();
                    if (freshProfile) {
                        setProfile(freshProfile);
                        // Update cache
                        await db.put('metadata', {
                            key: 'company_profile',
                            value: freshProfile,
                            updatedAt: new Date().toISOString()
                        });
                    }
                } catch (apiError) {
                    console.warn('Failed to fetch fresh company profile, using cache', apiError);
                }
            }
        } catch (error) {
            console.error('Error loading company profile:', error);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        loadProfile();
    }, []);

    const updateProfile = async (updates: Partial<CompanyProfile>) => {
        try {
            // Optimistic update
            const updatedProfile = profile ? { ...profile, ...updates } : (updates as CompanyProfile);
            setProfile(updatedProfile);

            // Save to API
            const result = await apiUpdateCompanyProfile(updates);

            // Update cache with confirmed result
            const db = await getDatabase();
            await db.put('metadata', {
                key: 'company_profile',
                value: result,
                updatedAt: new Date().toISOString()
            });

            setProfile(result);
            return result;
        } catch (error: any) {
            // Revert optimistic update on error (reload from cache/API)
            loadProfile();
            throw error;
        }
    };

    return {
        profile,
        updateProfile,
        isLoading,
        refreshProfile: loadProfile
    };
}
