import React from "react";
import { cn } from "@/lib/utils";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "glow" | "cyber";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", isLoading = false, children, disabled, ...props }, ref) => {
    const baseStyles =
      "relative inline-flex items-center justify-center font-semibold rounded-lg transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-cyan-400/60 focus:ring-offset-2 focus:ring-offset-[#05070B] disabled:opacity-45 disabled:pointer-events-none cursor-pointer tracking-wide select-none";

    const variantStyles = {
      primary:
        "bg-gradient-to-r from-cyan-400 via-cyan-500 to-blue-600 hover:from-cyan-300 hover:to-blue-500 text-slate-950 shadow-[0_0_20px_rgba(0,240,255,0.25)] hover:shadow-[0_0_30px_rgba(0,240,255,0.45)] active:scale-[0.97] border border-cyan-300/40",
      glow: "bg-[#00F0FF] hover:bg-[#38F9FF] text-slate-950 font-bold shadow-[0_0_25px_rgba(0,240,255,0.5)] hover:shadow-[0_0_35px_rgba(0,240,255,0.7)] active:scale-[0.97]",
      cyber:
        "bg-gradient-to-r from-cyan-950/80 via-slate-900/90 to-blue-950/80 text-cyan-300 border border-cyan-500/50 hover:border-cyan-400 hover:bg-cyan-950/60 shadow-[0_0_15px_rgba(0,240,255,0.15)] hover:shadow-[0_0_25px_rgba(0,240,255,0.3)] active:scale-[0.97]",
      secondary:
        "bg-slate-800/90 hover:bg-slate-700/90 text-slate-100 border border-white/10 hover:border-white/20 active:scale-[0.97] shadow-sm",
      outline:
        "border border-white/10 hover:border-cyan-500/60 text-slate-300 hover:text-cyan-300 bg-slate-900/50 hover:bg-slate-800/60 active:scale-[0.97]",
      ghost:
        "text-slate-400 hover:text-slate-100 hover:bg-white/[0.05] active:scale-[0.97]",
      danger:
        "bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 hover:border-rose-500/50 shadow-[0_0_15px_rgba(244,63,94,0.15)] active:scale-[0.97]",
    };

    const sizeStyles = {
      sm: "px-3 py-1.5 text-xs gap-1.5",
      md: "px-4 py-2 text-xs uppercase font-mono tracking-wider gap-2",
      lg: "px-6 py-3 text-sm uppercase font-mono tracking-wider gap-2.5",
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
