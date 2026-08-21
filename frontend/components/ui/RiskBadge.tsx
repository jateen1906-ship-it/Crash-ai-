import React from "react";
import { SEVERITY_CONFIG, RISK_LEVEL_CONFIG } from "@/lib/constants";
import { cn } from "@/lib/utils";

interface SeverityBadgeProps {
  severity: string;
  className?: string;
}

export function SeverityBadge({ severity, className }: SeverityBadgeProps) {
  const norm = severity.toUpperCase();
  const config = SEVERITY_CONFIG[norm] || {
    label: norm,
    border: "border-slate-700",
    bg: "bg-slate-800",
    text: "text-slate-300",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider border",
        config.border,
        config.bg,
        config.text,
        className
      )}
    >
      {config.label}
    </span>
  );
}

interface RiskBadgeProps {
  riskLevel: string;
  className?: string;
  size?: "sm" | "md" | "lg";
}

export function RiskBadge({ riskLevel, className, size = "md" }: RiskBadgeProps) {
  const norm = riskLevel.toUpperCase();
  const config = RISK_LEVEL_CONFIG[norm] || {
    label: norm,
    border: "border-slate-700",
    bg: "bg-slate-800",
    text: "text-slate-300",
    glow: "",
  };

  const sizeClasses = {
    sm: "px-2.5 py-0.5 text-xs",
    md: "px-3.5 py-1 text-xs font-semibold",
    lg: "px-5 py-1.5 text-sm font-bold tracking-widest",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full uppercase tracking-wider border font-mono transition-all",
        sizeClasses[size],
        config.border,
        config.bg,
        config.text,
        config.glow,
        className
      )}
    >
      {config.label}
    </span>
  );
}
