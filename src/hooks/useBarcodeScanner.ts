/**
 * USB Barcode Scanner Hook
 * Detects and handles USB barcode scanner input
 * 
 * How it works:
 * - Barcode scanners act as keyboard input devices
 * - They type the barcode quickly and press Enter
 * - This hook detects rapid keyboard input patterns
 * - Filters out normal typing vs scanner input
 */

import { useEffect, useRef, useCallback } from 'react';

interface BarcodeScannerOptions {
  onScan: (barcode: string) => void;
  onError?: (error: string) => void;
  minLength?: number;
  maxLength?: number;
  scanTimeout?: number; // Time window for scanner input (ms)
  endChar?: string; // Character that ends scan (usually Enter)
  enabled?: boolean;
}

export const useBarcodeScanner = ({
  onScan,
  onError,
  minLength = 4,
  maxLength = 50,
  scanTimeout = 100, // Scanners type very fast (50-100ms)
  endChar = 'Enter',
  enabled = true
}: BarcodeScannerOptions) => {
  const scanBuffer = useRef<string>('');
  const scanTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastKeypressTime = useRef<number>(0);

  const resetBuffer = useCallback(() => {
    scanBuffer.current = '';
    if (scanTimeoutRef.current) {
      clearTimeout(scanTimeoutRef.current);
      scanTimeoutRef.current = null;
    }
  }, []);

  const processScan = useCallback((barcode: string) => {
    const trimmed = barcode.trim();
    
    // Validate barcode length
    if (trimmed.length < minLength) {
      onError?.(`Barcode too short: ${trimmed.length} characters (minimum ${minLength})`);
      return;
    }
    
    if (trimmed.length > maxLength) {
      onError?.(`Barcode too long: ${trimmed.length} characters (maximum ${maxLength})`);
      return;
    }
    
    // Valid scan - call callback
    onScan(trimmed);
  }, [onScan, onError, minLength, maxLength]);

  useEffect(() => {
    if (!enabled) return;

    const handleKeyPress = (e: KeyboardEvent) => {
      // Ignore if user is typing in input/textarea (except specific barcode search fields)
      const target = e.target as HTMLElement;
      const isInputField = target.tagName === 'INPUT' || 
                          target.tagName === 'TEXTAREA' ||
                          target.isContentEditable;
      
      // Check if this is the dedicated barcode search field
      const placeholder = (target as HTMLInputElement).placeholder;
      const isBarcodeSearchField = placeholder?.toLowerCase().includes('scan barcode') ||
                                   target.id === 'barcode-search';
      
      const currentTime = Date.now();
      const timeDiff = currentTime - lastKeypressTime.current;
      
      // CRITICAL: If user is typing in ANY input field (including search)
      // ONLY accept it as scanner input if it's VERY fast (scanner speed)
      if (isInputField && !isBarcodeSearchField) {
        // For search fields, ignore scanner hook completely
        // Let the search component handle the input naturally
        return;
      }
      
      // If this is the end character (Enter)
      if (e.key === endChar) {
        if (scanBuffer.current.length > 0) {
          // Only process if input was scanner-speed
          const isScannerSpeed = scanBuffer.current.length > 3 && timeDiff < scanTimeout;
          
          if (isScannerSpeed) {
            processScan(scanBuffer.current);
          }
          
          resetBuffer();
        }
        
        return;
      }
      
      // Ignore special keys
      if (e.key.length > 1 && e.key !== 'Enter') {
        return;
      }
      
      // Scanner types very fast (< 100ms between chars)
      // Normal typing is slower (> 100ms)
      const isScannerSpeed = timeDiff < scanTimeout;
      
      // If typing slowly and buffer has content, it's manual typing - ignore
      if (!isScannerSpeed && timeDiff > scanTimeout * 2 && scanBuffer.current.length > 0) {
        // Manual typing detected - don't add to buffer
        resetBuffer();
        return;
      }
      
      // Add character to buffer
      scanBuffer.current += e.key;
      lastKeypressTime.current = currentTime;
      
      // Auto-reset buffer if no input for a while
      if (scanTimeoutRef.current) {
        clearTimeout(scanTimeoutRef.current);
      }
      
      scanTimeoutRef.current = setTimeout(() => {
        // Only show incomplete scan error if it looks like scanner input
        // (more than 8 chars typed very quickly - typical barcode length)
        if (scanBuffer.current.length >= 8) {
          const avgSpeed = (currentTime - lastKeypressTime.current) / scanBuffer.current.length;
          if (avgSpeed < scanTimeout * 2) {
            onError?.(`Incomplete scan: ${scanBuffer.current}`);
          }
        }
        resetBuffer();
      }, scanTimeout * 10); // Wait longer before showing error
    };

    // Listen for keyboard events
    document.addEventListener('keypress', handleKeyPress);
    
    return () => {
      document.removeEventListener('keypress', handleKeyPress);
      resetBuffer();
    };
  }, [enabled, endChar, scanTimeout, processScan, resetBuffer, onError]);

  return {
    resetBuffer,
    currentBuffer: scanBuffer.current
  };
};

/**
 * Example Usage:
 * 
 * const MyComponent = () => {
 *   useBarcodeScanner({
 *     onScan: (barcode) => {
 *       console.log('Scanned:', barcode);
 *       // Search for item by barcode
 *       searchItem(barcode);
 *     },
 *     onError: (error) => {
 *       toast({ title: 'Scanner Error', description: error });
 *     },
 *     enabled: true
 *   });
 * 
 *   return <div>Component content</div>;
 * };
 */
