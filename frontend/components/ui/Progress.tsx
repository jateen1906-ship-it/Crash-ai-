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
        "relative h-2 w-full overflow-hidden rounded-full bg-slate-900/80 border border-white/[0.08] shadow-inner",
        className
      )}
    >
      <div
        className={cn(
          "h-full rounded-full transition-all duration-500 ease-out bg-gradient-to-r from-cyan-500 via-blue-500 to-indigo-500 relative",
          showGlow && "shadow-[0_0_12px_rgba(0,240,255,0.6)]",
          barClassName
        )}
        style={{ width: `${percentage}%` }}
      >
        {/* Leading edge light point */}
        {percentage > 0 && percentage < 100 && (
          <div className="absolute right-0 top-0 bottom-0 w-2 bg-white rounded-full blur-[1px] shadow-[0_0_8px_#ffffff]" />
        )}
      </div>
    </div>
  );
}

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse rounded-lg bg-slate-800/40 border border-white/[0.05]", className)}
      {...props}
    />
  );
}
