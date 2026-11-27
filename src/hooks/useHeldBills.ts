import { useState, useEffect, useCallback } from 'react';
import { CartItem } from '@/components/pos/CartPanel';

export interface HeldBill {
    id: string;
    label: string; // e.g., "Table 1", "Customer: John", or auto-generated
    items: CartItem[];
    customerName?: string;
    customerPhone?: string;
    heldAt: string; // ISO date string
    subtotal: number;
}

const STORAGE_KEY = 'posaws_held_bills';

export function useHeldBills() {
    const [heldBills, setHeldBills] = useState<HeldBill[]>([]);

    // Load from localStorage on mount
    useEffect(() => {
        try {
            const stored = localStorage.getItem(STORAGE_KEY);
            if (stored) {
                const parsed = JSON.parse(stored);
                setHeldBills(parsed);
            }
        } catch (error) {
            console.error('Failed to load held bills:', error);
        }
    }, []);

    // Save to localStorage whenever heldBills changes
    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(heldBills));
        } catch (error) {
            console.error('Failed to save held bills:', error);
        }
    }, [heldBills]);

    /**
     * Hold (park) the current bill
     */
    const holdBill = useCallback((
        items: CartItem[],
        label?: string,
        customerName?: string,
        customerPhone?: string
    ): HeldBill => {
        const subtotal = items.reduce((sum, item) => sum + item.total, 0);

        const newHeldBill: HeldBill = {
            id: `HOLD-${Date.now()}`,
            label: label || `Bill ${heldBills.length + 1}`,
            items,
            customerName,
            customerPhone,
            heldAt: new Date().toISOString(),
            subtotal,
        };

        setHeldBills(prev => [...prev, newHeldBill]);
        return newHeldBill;
    }, [heldBills.length]);

    /**
     * Remove a held bill (when it's resumed or deleted)
     */
    const removeHeldBill = useCallback((id: string) => {
        setHeldBills(prev => prev.filter(bill => bill.id !== id));
    }, []);

    /**
     * Resume a held bill (returns the bill and removes it from held list)
     */
    const resumeBill = useCallback((id: string): HeldBill | null => {
        const bill = heldBills.find(b => b.id === id);
        if (bill) {
            removeHeldBill(id);
            return bill;
        }
        return null;
    }, [heldBills, removeHeldBill]);

    /**
     * Delete all held bills
     */
    const clearAllHeldBills = useCallback(() => {
        setHeldBills([]);
    }, []);

    /**
     * Get count of held bills
     */
    const heldBillsCount = heldBills.length;

    return {
        heldBills,
        heldBillsCount,
        holdBill,
        resumeBill,
        removeHeldBill,
        clearAllHeldBills,
    };
}
