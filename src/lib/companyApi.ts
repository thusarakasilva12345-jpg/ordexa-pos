
import { apiFetch } from './api';

export interface CompanyProfile {
    id: string;
    name: string;
    viewed_name: string;
    email: string;
    phone: string;
    phone_2?: string;
    phone_3?: string;
    phone_4?: string;
    slogan?: string;
    company_initials: string;
    avatar_color: string;
    created_at: string;
}

export async function getCompanySettings() {
    return apiFetch<any>('/company/settings');
}

export async function updateCompanySettings(settings: any) {
    return apiFetch<any>('/company/settings', {
        method: 'PUT',
        body: JSON.stringify({ settings }),
    });
}

export async function getCompanyProfile() {
    return apiFetch<CompanyProfile>('/company/profile');
}

export async function updateCompanyProfile(data: Partial<CompanyProfile>) {
    return apiFetch<CompanyProfile>('/company/profile', {
        method: 'PATCH',
        body: JSON.stringify(data),
    });
}
