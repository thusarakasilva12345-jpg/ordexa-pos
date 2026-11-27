/**
 * Universal Page Theme Wrapper
 * Wraps any page content with themed header
 */
import { ReactNode } from 'react';
import { useTheme } from '@/contexts/ThemeContext';
import { cn } from '@/lib/utils';

interface PageWrapperProps {
  children: ReactNode;
  title?: string;
  headerContent?: ReactNode;
}

export const PageWrapper = ({ children, title, headerContent }: PageWrapperProps) => {
  const { theme } = useTheme();
  
  return (
    <div className="min-h-screen bg-background flex flex-col">
      {title && (
        <header className="shadow-lg bg-gradient-to-r from-primary to-primary/80 border-b border-white/10 py-4 px-6 text-white">
          <div className="container mx-auto">
            <div className="flex items-center justify-between">
              <h1 className="text-2xl font-bold text-white">{title}</h1>
              {headerContent}
            </div>
          </div>
        </header>
      )}
      <div className="flex-1">
        {children}
      </div>
    </div>
  );
};
