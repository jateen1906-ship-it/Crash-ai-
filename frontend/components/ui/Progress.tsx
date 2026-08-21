import React from "react";
import { cn } from "@/lib/utils";

interface ProgressProps {
  value: number;
  max?: number;
  className?: string;
  barClassName?: string;
  showGlow?: boolean;
}

export function Progress({
  value,
  max = 100,
  className,
  barClassName,
  showGlow = true,
}: ProgressProps) {
  const percentage = Math.min(100, Math.max(0, (value / max) * 100));

  return (
    <div
      className={cn(
        "relative h-2.5 w-full overflow-hidden rounded-full bg-slate-800/80 border border-slate-700/50",
        className
      )}
    >
      <div
        className={cn(
          "h-full rounded-full transition-all duration-300 ease-out bg-gradient-to-r from-cyan-500 via-blue-500 to-indigo-500",
          showGlow && "shadow-[0_0_15px_rgba(6,182,212,0.5)]",
          barClassName
        )}
        style={{ width: `${percentage}%` }}
      />
    </div>
  );
}

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse rounded-md bg-slate-800/60 border border-slate-700/40", className)}
      {...props}
    />
  );
}
