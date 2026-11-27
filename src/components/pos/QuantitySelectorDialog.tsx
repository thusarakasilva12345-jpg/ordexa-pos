import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ItemSearchResult } from "@/lib/itemsApi";
import { useTheme } from "@/contexts/ThemeContext";
import { useVirtualKeyboard } from "@/contexts/VirtualKeyboardContext";
import { cn } from "@/lib/utils";

interface QuantitySelectorDialogProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (item: ItemSearchResult, quantity: number) => void;
    item: ItemSearchResult | null;
}

export function QuantitySelectorDialog({ isOpen, onClose, onConfirm, item }: QuantitySelectorDialogProps) {
    const [quantity, setQuantity] = useState<string>("");
    const [pressedButton, setPressedButton] = useState<number | null>(null);
    const [isFocused, setIsFocused] = useState(false);
    const { currentTheme } = useTheme();
    const { isKeyboardEnabled } = useVirtualKeyboard();
    const pressTimerRef = useRef<NodeJS.Timeout | null>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (isOpen) {
            setQuantity("");
        }
    }, [isOpen]);

    const handleQuickQty = (qty: number) => {
        if (item) {
            onConfirm(item, qty);
            onClose();
        }
    };

    const handleCustomSubmit = () => {
        const qty = parseInt(quantity);
        if (item && qty > 0) {
            onConfirm(item, qty);
            onClose();
        }
    };

    const handlePressStart = (num: number) => {
        pressTimerRef.current = setTimeout(() => {
            console.log('🔥 ENLARGE TRIGGERED for button', num);
            setPressedButton(num);
        }, 150); // 150ms = 0.15 seconds to trigger - VERY FAST!
    };

    const handlePressEnd = (num: number) => {
        if (pressTimerRef.current) {
            clearTimeout(pressTimerRef.current);
            pressTimerRef.current = null;
        }

        // Reset the enlarged button
        setPressedButton(null);

        // ALWAYS add the item when button is released
        handleQuickQty(num);
    };

    const handlePressCancel = () => {
        if (pressTimerRef.current) {
            clearTimeout(pressTimerRef.current);
            pressTimerRef.current = null;
        }
        setPressedButton(null);
    };

    if (!item) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent
                className="sm:max-w-4xl"
                onOpenAutoFocus={(e) => {
                    // If virtual keyboard is enabled, prevent auto-focus (user taps Custom to focus)
                    // If virtual keyboard is disabled, focus the Custom input for immediate typing
                    if (isKeyboardEnabled) {
                        e.preventDefault();
                    } else {
                        // Allow focus to happen, then focus our input
                        e.preventDefault();
                        setTimeout(() => inputRef.current?.focus(), 0);
                    }
                }}
            >
                <DialogHeader>
                    <DialogTitle className="text-4xl">Select Quantity for {item.itemName}</DialogTitle>
                    <DialogDescription className="text-xl">
                        Hold any number to see it enlarged, or click to add instantly
                    </DialogDescription>
                </DialogHeader>

                <div className="flex flex-col gap-6 py-6 font-sans">
                    {/* Custom Input & Add - Moved to Top */}
                    <div className="flex gap-4 items-center transition-all duration-300">
                        <Input
                            ref={inputRef}
                            type="number"
                            placeholder="Custom"
                            value={quantity}
                            onChange={(e) => setQuantity(e.target.value)}
                            onFocus={() => {
                                // Ensure this input is tracked by VirtualKeyboard
                                // Re-dispatch focus event for VirtualKeyboard to pick up
                                if (inputRef.current) {
                                    const focusEvent = new FocusEvent('focus', { bubbles: true });
                                    inputRef.current.dispatchEvent(focusEvent);
                                }
                            }}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') handleCustomSubmit();
                            }}
                            className="h-24 text-center font-bold border-2 text-5xl focus:ring-4 focus:ring-primary/20"
                            style={{ fontSize: '3.5rem', fontWeight: '700' }}
                            data-virtual-keyboard-input="true"
                        />
                        <Button
                            onClick={handleCustomSubmit}
                            className={cn(
                                "h-24 px-10 text-3xl font-bold text-white bg-gradient-to-r shadow-lg flex-shrink-0",
                                currentTheme.colors.primaryDark
                            )}
                            disabled={!quantity || parseInt(quantity) <= 0}
                        >
                            Add
                        </Button>
                    </div>

                    {/* Number Grid - Below */}
                    <div className="grid grid-cols-5 gap-4 relative">
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map((num) => (
                            <Button
                                key={num}
                                variant="outline"
                                className="h-20 text-4xl font-bold hover:bg-primary hover:text-white transition-all duration-200 border-2"
                                onClick={() => handleQuickQty(num)}
                            >
                                {num}
                            </Button>
                        ))}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
