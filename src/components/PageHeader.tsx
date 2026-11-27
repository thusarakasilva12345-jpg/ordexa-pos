import { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { useTheme } from '@/contexts/ThemeContext';

interface PageHeaderProps {
  children: ReactNode;
  className?: string;
}

export const PageHeader = ({ children, className }: PageHeaderProps) => {
  const { theme } = useTheme();
  
  return (
    <header className={cn("shadow-md bg-gradient-to-r from-primary to-primary/80 text-white", className)}>
      {children}
    </header>
  );
};
