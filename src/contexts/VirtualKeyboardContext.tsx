
import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { VirtualKeyboard } from "@/components/pos/VirtualKeyboard";

interface VirtualKeyboardContextType {
    isKeyboardEnabled: boolean;
    setIsKeyboardEnabled: (enabled: boolean) => void;
    isKeyboardVisible: boolean;
    setIsKeyboardVisible: (visible: boolean) => void;
}

const VirtualKeyboardContext = createContext<VirtualKeyboardContextType | undefined>(undefined);

export function VirtualKeyboardProvider({ children }: { children: ReactNode }) {
    const [isKeyboardEnabled, setIsKeyboardEnabled] = useState(false);
    const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

    // Manage Virtual Keyboard Visibility based on "Enabled" Mode and Focus events
    useEffect(() => {
        const handleFocus = (e: FocusEvent) => {
            const target = e.target as HTMLElement;
            // Only show if Enabled AND target is an input/textarea
            if (isKeyboardEnabled && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
                setIsKeyboardVisible(true);
            }
        };

        const handleBlur = (e: FocusEvent) => {
            // Delay to allow focus to settle (e.g. switching inputs)
            setTimeout(() => {
                const active = document.activeElement;
                // If the new active element is NOT an input, close the keyboard
                // This handles clicking outside (body) or on non-input elements
                if (!active || (active.tagName !== 'INPUT' && active.tagName !== 'TEXTAREA')) {
                    setIsKeyboardVisible(false);
                }
            }, 100);
        };

        // Capture focus and blur events globally
        document.addEventListener('focus', handleFocus, true);
        document.addEventListener('blur', handleBlur, true);

        return () => {
            document.removeEventListener('focus', handleFocus, true);
            document.removeEventListener('blur', handleBlur, true);
        };
    }, [isKeyboardEnabled]);

    // Handle Mode Toggle
    useEffect(() => {
        if (!isKeyboardEnabled) {
            // If disabled, force close
            setIsKeyboardVisible(false);
        } else {
            // If enabled, check if we should show it immediately (already focused)
            const active = document.activeElement;
            if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
                setIsKeyboardVisible(true);
            }
        }
    }, [isKeyboardEnabled]);

    return (
        <VirtualKeyboardContext.Provider value={{ isKeyboardEnabled, setIsKeyboardEnabled, isKeyboardVisible, setIsKeyboardVisible }}>
            {children}
            {/* Global Virtual Keyboard Instance */}
            <VirtualKeyboard
                isVisible={isKeyboardVisible}
                onClose={() => setIsKeyboardVisible(false)}
            />
        </VirtualKeyboardContext.Provider>
    );
}

export function useVirtualKeyboard() {
    const context = useContext(VirtualKeyboardContext);
    if (context === undefined) {
        throw new Error('useVirtualKeyboard must be used within a VirtualKeyboardProvider');
    }
    return context;
}
