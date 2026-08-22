import React from "react";
import { SEVERITY_CONFIG, RISK_LEVEL_CONFIG } from "@/lib/constants";
import { RiskLevel, Severity } from "@/types/api";
import { cn } from "@/lib/utils";

interface SeverityBadgeProps {
  severity: Severity;
  className?: string;
}

export function SeverityBadge({ severity, className }: SeverityBadgeProps) {
  const config = SEVERITY_CONFIG[severity] || {
    label: severity,
    border: "border-slate-700",
    bg: "bg-slate-800",
    text: "text-slate-300",
  };

  const dotColor = {
    CRITICAL: "bg-rose-400 shadow-[0_0_8px_rgba(244,63,94,0.8)]",
    HIGH: "bg-orange-400 shadow-[0_0_8px_rgba(249,115,22,0.8)]",
    MEDIUM: "bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.8)]",
    LOW: "bg-blue-400 shadow-[0_0_8px_rgba(59,130,246,0.8)]",
  }[severity] || "bg-slate-400";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider border select-none",
        config.border,
        config.bg,
        config.text,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full animate-pulse", dotColor)} />
      {config.label}
    </span>
  );
}

interface RiskBadgeProps {
  riskLevel: RiskLevel;
  className?: string;
  size?: "sm" | "md" | "lg";
}

export function RiskBadge({ riskLevel, className, size = "md" }: RiskBadgeProps) {
  const config = RISK_LEVEL_CONFIG[riskLevel] || {
    label: riskLevel,
    border: "border-slate-700",
    bg: "bg-slate-800",
    text: "text-slate-300",
    glow: "",
  };

  const dotColor = {
    "CRITICAL RISK": "bg-rose-400 shadow-[0_0_10px_rgba(244,63,94,1)]",
    "HIGH RISK": "bg-orange-400 shadow-[0_0_10px_rgba(249,115,22,1)]",
    "MODERATE RISK": "bg-amber-400 shadow-[0_0_10px_rgba(245,158,11,1)]",
    "LOW RISK": "bg-emerald-400 shadow-[0_0_10px_rgba(16,185,129,1)]",
  }[riskLevel] || "bg-slate-400";

  const sizeClasses = {
    sm: "px-2.5 py-0.5 text-[10px] gap-1.5",
    md: "px-3.5 py-1 text-xs font-semibold gap-2",
    lg: "px-5 py-2 text-sm font-bold tracking-widest gap-2.5",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-lg uppercase tracking-wider border font-mono transition-all duration-300 select-none shadow-sm",
        sizeClasses[size],
        config.border,
        config.bg,
        config.text,
        config.glow,
        className
      )}
    >
      <span className={cn("h-2 w-2 rounded-full animate-pulse", dotColor)} />
      {config.label}
    </span>
  );
}
