import { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { useTheme } from '@/contexts/ThemeContext';

interface ThemedButtonProps {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'outline';
  className?: string;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
}

export const ThemedButton = ({ 
  children, 
  onClick, 
  variant = 'primary', 
  className,
  type = 'button',
  disabled = false
}: ThemedButtonProps) => {
  const { theme } = useTheme();
  
  const baseClasses = "px-4 py-2 rounded-lg font-medium transition-all duration-200 shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed";
  
  const variantClasses = {
    primary: "bg-primary text-primary-foreground hover:opacity-90",
    secondary: "bg-secondary text-secondary-foreground hover:opacity-90",
    outline: "border-2 border-primary text-primary hover:bg-primary/10"
  };
  
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cn(baseClasses, variantClasses[variant], className)}
    >
      {children}
    </button>
  );
};

interface ThemedCardProps {
  children: ReactNode;
  className?: string;
  gradient?: boolean;
}

export const ThemedCard = ({ children, className, gradient = false }: ThemedCardProps) => {
  const { theme } = useTheme();
  
  return (
    <div className={cn(
      "rounded-xl shadow-lg border border-white/10 p-6",
      gradient && "bg-gradient-to-br from-primary to-primary/80 text-white",
      !gradient && "bg-card",
      className
    )}>
      {children}
    </div>
  );
};

interface ThemedBadgeProps {
  children: ReactNode;
  className?: string;
}

export const ThemedBadge = ({ children, className }: ThemedBadgeProps) => {
  const { theme } = useTheme();
  
  return (
    <span className={cn(
      "inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-primary text-primary-foreground",
      className
    )}>
      {children}
    </span>
  );
};

interface ThemedHeaderProps {
  children: ReactNode;
  className?: string;
}

export const ThemedHeader = ({ children, className }: ThemedHeaderProps) => {
  const { theme } = useTheme();
  
  return (
    <header className={cn(
      "shadow-lg bg-gradient-to-r from-primary to-primary/80 border-b border-white/10 text-white",
      className
    )}>
      {children}
    </header>
  );
};
