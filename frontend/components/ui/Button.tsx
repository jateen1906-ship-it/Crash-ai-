import React from "react";
import { cn } from "@/lib/utils";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "solid";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", isLoading = false, children, disabled, ...props }, ref) => {
    const baseStyles =
      "relative inline-flex items-center justify-center font-semibold rounded-xl transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:ring-offset-2 focus:ring-offset-[#090A0F] disabled:opacity-40 disabled:pointer-events-none cursor-pointer select-none";

    const variantStyles = {
      primary:
        "bg-indigo-600 hover:bg-indigo-500 text-white shadow-md hover:shadow-indigo-500/20 active:scale-[0.98] border border-indigo-400/30",
      solid:
        "bg-white hover:bg-slate-100 text-slate-950 font-bold active:scale-[0.98] shadow-sm",
      secondary:
        "bg-slate-800/90 hover:bg-slate-700/90 text-slate-100 border border-white/10 hover:border-white/20 active:scale-[0.98]",
      outline:
        "border border-white/10 hover:border-indigo-500/50 text-slate-200 hover:text-white bg-slate-900/60 hover:bg-slate-800/80 active:scale-[0.98]",
      ghost:
        "text-slate-400 hover:text-slate-100 hover:bg-white/[0.06] active:scale-[0.98]",
      danger:
        "bg-rose-600 hover:bg-rose-500 text-white shadow-sm active:scale-[0.98] border border-rose-400/30",
    };

    const sizeStyles = {
      sm: "px-3 py-1.5 text-xs gap-1.5 font-medium",
      md: "px-4 py-2 text-xs uppercase font-mono font-bold tracking-wider gap-2",
      lg: "px-6 py-3 text-sm uppercase font-mono font-bold tracking-wider gap-2.5",
    };

    return (
      <button
        ref={ref}
        className={cn(baseStyles, variantStyles[variant], sizeStyles[size], className)}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading && (
          <svg
            className="animate-spin -ml-1 mr-1.5 h-3.5 w-3.5 text-current"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
        )}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";
