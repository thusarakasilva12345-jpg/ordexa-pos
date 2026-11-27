import React from 'react';
import { useTheme } from '@/contexts/ThemeContext';

interface OrdexaLogoProps {
    className?: string;
    variant?: 'auto' | 'light' | 'dark';
}

export const OrdexaLogo = ({ className = "", variant = 'auto' }: OrdexaLogoProps) => {
    const { theme } = useTheme();

    // Logo dark = for dark themes (white/light colored logo text)
    // Logo light = for light themes (dark colored logo text)
    let logoSrc: string;

    if (variant === 'auto') {
        // Use light logo (white text) on dark theme, dark logo (black text) on light theme
        logoSrc = theme === 'dark' ? '/logo-light.png' : '/logo-dark.png';
    } else {
        // If variant is explicitly 'dark', we want the dark theme version (light logo)
        // If variant is explicitly 'light', we want the light theme version (dark logo)
        // Wait, 'variant' usually means "I want the dark VARIANT of the logo" or "I want the logo FOR dark mode"?
        // Let's assume variant='dark' means "dark colored logo" (for light bg) based on standard naming, 
        // BUT the user request implies they want it "theme wise". 

        // Let's stick to the file naming convention we deduced:
        // logo-dark.png = Dark Text
        // logo-light.png = Light Text

        // If I request variant="dark", I probably want the dark text logo.
        // If I request variant="light", I probably want the light text logo.
        logoSrc = variant === 'dark' ? '/logo-dark.png' : '/logo-light.png';
    }

    return (
        <img
            src={logoSrc}
            alt="Logo"
            className={className}
        />
    );
};
