"use client";

import type React from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import type { Usage } from "@/types/api";
import { cn, formatShortDate } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { ProgressBar } from "@/components/ui/Feedback";

export function UsageCard({
  usage,
  className,
  showUpgrade = true,
}: {
  usage: Usage;
  className?: string;
  /** Hide the inline upgrade link where the page already offers one. */
  showUpgrade?: boolean;
}) {
  const limit = usage.plan.monthly_scans;
  const pct = limit > 0 ? (usage.scans_used / limit) * 100 : 100;
  const isFree = usage.plan.id === "free";
  const low = usage.scans_remaining <= Math.max(1, Math.floor(limit * 0.2));
  // period_end is exclusive (start of next month); show the reset day.
  const resetLabel = formatShortDate(usage.period_end);

  return (
    <Card
      data-reveal
      data-spotlight
      className={cn("group relative overflow-hidden p-5", className)}
      style={{ "--tone": "#ff8a5c", "--edge-a": "#f6c35b", "--edge-b": "#ff5d8f" } as React.CSSProperties}
    >
      <div aria-hidden className="tone-glow" />
      <div aria-hidden className="edge-line" />
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-white">{usage.plan.name} plan</p>
          <p className="text-xs text-slate-500">Usage this month</p>
        </div>
        {isFree && showUpgrade && (
          <Link href="/pricing" className="relative z-[4] inline-flex shrink-0 items-center gap-1 text-sm font-medium text-[#ffb08a] transition-colors hover:text-[#ffd2bd]">
            <Sparkles className="h-4 w-4" /> Upgrade
          </Link>
        )}
      </div>
      <div className="relative mt-4 flex items-baseline gap-1.5">
        <span className="font-display text-[2.4rem] leading-none tabular-nums text-white">{usage.scans_used}</span>
        <span className="text-sm text-slate-500">/ {limit} scans</span>
      </div>
      <ProgressBar
        value={pct}
        className="relative mt-3"
        barClassName={
          pct >= 100
            ? "from-rose-500 via-rose-400 to-rose-400"
            : low
              ? "from-[#f6c35b] via-[#fbab5f] to-[#ff8a5c]"
              : "from-[#f6c35b] via-[#ff8a5c] to-[#ff5d8f]"
        }
        label="Monthly scan usage"
      />
      <p className="relative mt-2 text-xs text-slate-500">
        {usage.scans_remaining > 0
          ? `${usage.scans_remaining} remaining · resets ${resetLabel}`
          : `Limit reached · resets ${resetLabel}`}
      </p>
    </Card>
  );
}
