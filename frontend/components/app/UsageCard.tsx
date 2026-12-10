"use client";

import Link from "next/link";
import { Sparkles } from "lucide-react";
import type { Usage } from "@/types/api";
import { cn, formatShortDate } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { ProgressBar } from "@/components/ui/Feedback";

export function UsageCard({ usage, className }: { usage: Usage; className?: string }) {
  const limit = usage.plan.monthly_scans;
  const pct = limit > 0 ? (usage.scans_used / limit) * 100 : 100;
  const isFree = usage.plan.id === "free";
  const low = usage.scans_remaining <= Math.max(1, Math.floor(limit * 0.2));
  // period_end is exclusive (start of next month); show the reset day.
  const resetLabel = formatShortDate(usage.period_end);

  return (
    <Card className={cn("p-5", className)}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-400">
          <span className="font-medium text-white">{usage.plan.name} plan</span> · usage this month
        </p>
        {isFree && (
          <Link href="/pricing" className="inline-flex items-center gap-1 text-sm font-medium text-indigo-300 hover:text-indigo-200">
            <Sparkles className="h-4 w-4" /> Upgrade
          </Link>
        )}
      </div>
      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="text-3xl font-semibold tabular-nums text-white">{usage.scans_used}</span>
        <span className="text-sm text-slate-500">/ {limit} scans</span>
      </div>
      <ProgressBar
        value={pct}
        className="mt-3"
        barClassName={pct >= 100 ? "bg-rose-500" : low ? "bg-amber-500" : "bg-indigo-500"}
        label="Monthly scan usage"
      />
      <p className="mt-2 text-xs text-slate-500">
        {usage.scans_remaining > 0
          ? `${usage.scans_remaining} remaining · resets ${resetLabel}`
          : `Limit reached · resets ${resetLabel}`}
      </p>
    </Card>
  );
}
