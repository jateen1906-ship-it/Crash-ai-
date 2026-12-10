import React from "react";
import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/constants";

const tones: Record<Tone, string> = {
  green: "bg-emerald-500/10 text-emerald-300 ring-emerald-500/25",
  amber: "bg-amber-500/10 text-amber-300 ring-amber-500/25",
  orange: "bg-orange-500/10 text-orange-300 ring-orange-500/25",
  red: "bg-rose-500/10 text-rose-300 ring-rose-500/25",
  indigo: "bg-indigo-500/10 text-indigo-300 ring-indigo-500/25",
  purple: "bg-violet-500/10 text-violet-300 ring-violet-500/25",
  sky: "bg-sky-500/10 text-sky-300 ring-sky-500/25",
  slate: "bg-white/[0.05] text-slate-300 ring-white/10",
};

const dots: Record<Tone, string> = {
  green: "bg-emerald-400",
  amber: "bg-amber-400",
  orange: "bg-orange-400",
  red: "bg-rose-400",
  indigo: "bg-indigo-400",
  purple: "bg-violet-400",
  sky: "bg-sky-400",
  slate: "bg-slate-400",
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
  dot?: boolean;
  pulse?: boolean;
}

export function Badge({ tone = "slate", dot, pulse, className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        tones[tone],
        className,
      )}
      {...props}
    >
      {dot && (
        <span className="relative flex h-1.5 w-1.5">
          {pulse && <span className={cn("absolute inline-flex h-full w-full animate-ping rounded-full opacity-60", dots[tone])} />}
          <span className={cn("relative inline-flex h-1.5 w-1.5 rounded-full", dots[tone])} />
        </span>
      )}
      {children}
    </span>
  );
}
