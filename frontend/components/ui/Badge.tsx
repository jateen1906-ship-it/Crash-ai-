import React from "react";
import { cn } from "@/lib/utils";

interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "secondary" | "outline" | "success" | "warning" | "danger" | "cyan" | "purple" | "indigo";
  dot?: boolean;
}

export function Badge({ className, variant = "default", dot = false, children, ...props }: BadgeProps) {
  const variantStyles = {
    default: "bg-indigo-500/10 text-indigo-300 border-indigo-500/30",
    indigo: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
    secondary: "bg-slate-800/80 text-slate-300 border-white/10",
    outline: "border-white/10 text-slate-300 bg-black/20",
    success: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    warning: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    danger: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    cyan: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30", // Map cyan calls seamlessly to solid indigo
    purple: "bg-purple-500/15 text-purple-300 border-purple-500/30",
  };

  const dotColors = {
    default: "bg-indigo-400",
    indigo: "bg-indigo-400",
    secondary: "bg-slate-400",
    outline: "bg-slate-400",
    success: "bg-emerald-400",
    warning: "bg-amber-400",
    danger: "bg-rose-400",
    cyan: "bg-indigo-400",
    purple: "bg-purple-400",
  };

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-mono tracking-wider border select-none transition-colors",
        variantStyles[variant],
        className
      )}
      {...props}
    >
      {dot && (
        <span className={cn("h-1.5 w-1.5 rounded-full animate-pulse", dotColors[variant])} />
      )}
      {children}
    </div>
  );
}
