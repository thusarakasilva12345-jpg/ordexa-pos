/**
 * Disable mouse wheel scroll on number inputs
 * Prevents accidental value changes when scrolling
 */

export const disableNumberInputScroll = () => {
  // Prevent wheel events on number inputs
  const handleWheel = (e: WheelEvent) => {
    const target = e.target as HTMLInputElement;
    if (target && target.type === 'number') {
      target.blur(); // Remove focus to prevent scroll change
      e.preventDefault();
    }
  };

  // Add event listener
  document.addEventListener('wheel', handleWheel, { passive: false });

  // Return cleanup function
  return () => {
    document.removeEventListener('wheel', handleWheel);
  };
};

/**
 * Hook to disable number input scroll in React components
 */
export const useDisableNumberInputScroll = () => {
  if (typeof window !== 'undefined') {
    // Add global event listener on mount
    const cleanup = disableNumberInputScroll();
    
    // Return cleanup function for React
    return cleanup;
  }
};
