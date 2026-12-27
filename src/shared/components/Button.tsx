import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '../utils/cn';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  isLoading?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[#10b981] text-[#111815] font-bold hover:bg-[#0ea572] active:bg-[#059669] shadow-sm shadow-[#10b981]/20',
  secondary:
    'bg-[#3c3c3c] text-[#f5f5f5] border border-[#4a4a4a] hover:bg-[#454545] active:bg-[#4e4e4e]',
  outline:
    'border border-[#4a4a4a] bg-transparent text-[#f5f5f5] hover:bg-[#3c3c3c] active:bg-[#454545]',
  ghost:
    'bg-transparent text-[#b0b0b0] hover:text-[#f5f5f5] hover:bg-[#3c3c3c] active:bg-[#4a4a4a]',
  danger:
    'bg-[#ef4444] text-white font-bold hover:bg-[#dc2626] active:bg-[#b91c1c] shadow-sm shadow-[#ef4444]/20',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-10 px-3.5 text-xs font-semibold rounded-xl gap-1.5',
  md: 'min-h-12 px-4 text-sm font-semibold rounded-xl gap-2',
  lg: 'min-h-[52px] px-5 text-base font-bold rounded-2xl gap-2',
  icon: 'h-12 w-12 rounded-xl p-0',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      fullWidth = false,
      isLoading = false,
      disabled,
      children,
      type = 'button',
      ...props
    },
    ref,
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || isLoading}
        className={cn(
          'inline-flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10b981] focus-visible:ring-offset-2 focus-visible:ring-offset-[#212121] disabled:opacity-45 disabled:pointer-events-none select-none cursor-pointer',
          variantClasses[variant],
          sizeClasses[size],
          fullWidth && 'w-full',
          className,
        )}
        {...props}
      >
        {isLoading ? (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
        ) : null}
        {children}
      </button>
    );
  },
);

Button.displayName = 'Button';
