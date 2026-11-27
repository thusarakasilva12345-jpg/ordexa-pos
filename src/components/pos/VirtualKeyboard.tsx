import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Button } from "@/components/ui/button";
import { cn } from '@/lib/utils';

interface VirtualKeyboardProps {
    isVisible: boolean;
    onClose: () => void;
}

export const VirtualKeyboard: React.FC<VirtualKeyboardProps> = ({ isVisible, onClose }) => {
    const [isShift, setIsShift] = useState(false);
    const [activeInput, setActiveInput] = useState<HTMLInputElement | HTMLTextAreaElement | null>(null);
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

    useEffect(() => {
        const handleCollapse = (e: any) => setIsSidebarCollapsed(e.detail?.isCollapsed ?? false);
        window.addEventListener('sidebar-collapse-change', handleCollapse);
        return () => window.removeEventListener('sidebar-collapse-change', handleCollapse);
    }, []);

    useEffect(() => {
        const handleFocus = (e: FocusEvent) => {
            const target = e.target as HTMLElement;
            if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
                setActiveInput(target as HTMLInputElement | HTMLTextAreaElement);
            }
        };

        document.addEventListener('focus', handleFocus, true);
        return () => document.removeEventListener('focus', handleFocus, true);
    }, []);

    const handleKeyPress = (key: string) => {
        // Use activeInput or fall back to document.activeElement
        let targetInput = activeInput;
        if (!targetInput) {
            const active = document.activeElement;
            if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
                targetInput = active as HTMLInputElement | HTMLTextAreaElement;
                setActiveInput(targetInput); // Update state for future presses
            }
        }

        // Fallback: Look for any focused input (handles dialog/portal focus issues)
        if (!targetInput) {
            const focusedInput = document.querySelector('input:focus, textarea:focus') as HTMLInputElement | HTMLTextAreaElement | null;
            if (focusedInput) {
                targetInput = focusedInput;
                setActiveInput(targetInput);
            }
        }

        // Final fallback: Check for inputs marked for virtual keyboard
        if (!targetInput) {
            const markedInput = document.querySelector('[data-virtual-keyboard-input="true"]') as HTMLInputElement | HTMLTextAreaElement | null;
            if (markedInput) {
                targetInput = markedInput;
                setActiveInput(targetInput);
            }
        }

        if (!targetInput) return;

        // For number inputs, only allow numeric characters
        const isNumberInput = (targetInput as HTMLInputElement).type === 'number';

        const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
            window.HTMLInputElement.prototype,
            "value"
        )?.set;

        let newValue = targetInput.value;

        if (key === 'BACKSPACE') {
            newValue = newValue.slice(0, -1);
        } else if (key === 'SPACE') {
            if (!isNumberInput) newValue += ' ';
        } else if (key === 'SHIFT') {
            setIsShift(!isShift);
            return;
        } else if (key === 'CLEAR') {
            newValue = '';
        } else if (key === '00') {
            // Special handling for double zero
            newValue += '00';
        } else if (key === '.') {
            // Allow decimal only if not already present
            if (!newValue.includes('.')) {
                newValue += '.';
            }
        } else {
            // For number inputs, only allow digits
            if (isNumberInput && !/^[0-9]$/.test(key)) {
                return; // Ignore non-numeric keys for number inputs
            }
            newValue += isShift ? key.toUpperCase() : key.toLowerCase();
            if (isShift) setIsShift(false);
        }

        if (nativeInputValueSetter) {
            nativeInputValueSetter.call(targetInput, newValue);
            const event = new Event("input", { bubbles: true });
            targetInput.dispatchEvent(event);
        }
    };

    if (!isVisible) return null;

    // Keyboard layout
    const row1 = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
    const row2 = ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'];
    const row3 = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'];
    const row4 = ['Z', 'X', 'C', 'V', 'B', 'N', 'M'];

    // Numpad layout
    const numpad = [
        ['7', '8', '9'],
        ['4', '5', '6'],
        ['1', '2', '3'],
        ['0', '00', '.']
    ];

    const KeyButton = ({ keyVal, className, children }: { keyVal: string; className?: string; children?: React.ReactNode }) => (
        <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleKeyPress(keyVal)}
            className={cn(
                "flex-1 h-12 rounded-lg font-bold text-xl transition-all duration-100",
                "bg-card border border-border shadow-sm text-foreground",
                "hover:bg-accent active:bg-accent/80 active:scale-95",
                className
            )}
        >
            {children || (isShift ? keyVal : keyVal.toLowerCase())}
        </button>
    );

    const NumpadButton = ({ keyVal, className }: { keyVal: string; className?: string }) => (
        <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleKeyPress(keyVal)}
            className={cn(
                "flex-1 h-12 rounded-lg font-bold text-2xl transition-all duration-100",
                "bg-card border border-border shadow-sm text-foreground",
                "hover:bg-accent active:bg-accent/80 active:scale-95",
                className
            )}
        >
            {keyVal}
        </button>
    );


    // Keyboard content with updated z-index and layout constraint
    const sidebarWidth = isSidebarCollapsed ? '5rem' : '16rem';
    // On large screens, Cart is 1/3 of remaining space. So right offset is (100vw - sidebarWidth) / 3

    const divStyle = {
        '--sidebar-width': sidebarWidth,
        '--right-offset': `calc((100vw - ${sidebarWidth}) / 3)`
    } as React.CSSProperties;

    const keyboardContent = (
        // Position at bottom, constrained layout on LG screens
        <div
            style={divStyle}
            onMouseDown={(e) => e.preventDefault()}
            className="fixed bottom-0 left-0 right-0 lg:left-[var(--sidebar-width)] lg:right-[var(--right-offset)] z-[9999] bg-background/95 backdrop-blur-md border-t border-border shadow-2xl animate-in slide-in-from-bottom duration-300"
        >
            {/* Header */}
            <div className="flex items-center justify-between px-3 py-1 bg-muted/50 border-b border-border/50">
                <span className="text-foreground font-bold text-sm tracking-wide opacity-70">⌨️ KEYBOARD</span>
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-foreground hover:bg-destructive hover:text-destructive-foreground rounded-full"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={onClose}
                >
                    <X className="w-5 h-5" />
                </Button>
            </div>

            {/* Main Keyboard Area */}
            <div className="flex gap-2 p-2">
                {/* Left Side - QWERTY Keyboard */}
                <div className="flex-[3] flex flex-col gap-1.5">
                    {/* Row 1 - Numbers + Backspace */}
                    <div className="flex gap-1">
                        {row1.map(key => <KeyButton key={key} keyVal={key}>{key}</KeyButton>)}
                        <KeyButton keyVal="BACKSPACE" className="flex-[1.5] bg-muted">⌫</KeyButton>
                    </div>

                    {/* Row 2 - QWERTY */}
                    <div className="flex gap-1">
                        {row2.map(key => <KeyButton key={key} keyVal={key} />)}
                    </div>

                    {/* Row 3 - ASDF */}
                    <div className="flex gap-1">
                        {row3.map(key => <KeyButton key={key} keyVal={key} />)}
                        <KeyButton keyVal="CLEAR" className="flex-[1.8] bg-orange-500 text-white border-orange-600 hover:bg-orange-600">Clear</KeyButton>
                    </div>

                    {/* Row 4 - ZXCV */}
                    <div className="flex gap-1">
                        <KeyButton
                            keyVal="SHIFT"
                            className={cn("flex-[1.5]", isShift ? "bg-blue-500 text-white border-blue-600" : "bg-muted")}
                        >
                            ⇧
                        </KeyButton>
                        {row4.map(key => <KeyButton key={key} keyVal={key} />)}
                        <KeyButton
                            keyVal="SHIFT"
                            className={cn("flex-[1.5]", isShift ? "bg-blue-500 text-white border-blue-600" : "bg-muted")}
                        >
                            ⇧
                        </KeyButton>
                    </div>

                    {/* Row 5 - Space + Done */}
                    <div className="flex gap-2 mt-0.5">
                        <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleKeyPress('SPACE')}
                            className="flex-[3] h-12 rounded-lg font-bold text-xl bg-card border border-border shadow-sm text-foreground hover:bg-accent active:bg-accent/80 active:scale-[0.98] transition-all"
                        >
                            Space
                        </button>
                        <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={onClose}
                            className="flex-1 h-12 rounded-lg font-bold text-xl bg-green-500 text-white border border-green-600 shadow-sm hover:bg-green-600 active:scale-95 transition-all"
                        >
                            ✓ Done
                        </button>
                    </div>
                </div>

                {/* Right Side - Numpad */}
                <div className="flex-1 flex flex-col gap-1.5 bg-muted/40 rounded-lg p-1.5 border border-border/50">
                    <div className="text-center text-muted-foreground font-bold text-[10px] uppercase tracking-wider">Numpad</div>
                    {numpad.map((row, rowIndex) => (
                        <div key={rowIndex} className="flex gap-1">
                            {row.map(key => <NumpadButton key={key} keyVal={key} />)}
                        </div>
                    ))}
                    {/* Numpad Backspace */}
                    <div className="flex">
                        <NumpadButton keyVal="BACKSPACE" className="bg-red-500/90 text-white border-red-600 hover:bg-red-600 text-sm" />
                    </div>
                </div>
            </div>
        </div>
    );

    return createPortal(keyboardContent, document.body);
};

// Unused - kept for compatibility
export const KeyboardStyles = () => null;

