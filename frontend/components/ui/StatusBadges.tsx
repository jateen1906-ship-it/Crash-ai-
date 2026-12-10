import React from "react";
import { Badge } from "@/components/ui/Badge";
import { RESULT_CONFIG, RISK_LEVEL_CONFIG, SEVERITY_CONFIG, STATUS_CONFIG } from "@/lib/constants";
import type { ResultStatus, RiskLevel, ScanStatus, Severity } from "@/types/api";

export function RiskBadge({ risk, className }: { risk?: RiskLevel | string | null; className?: string }) {
  if (!risk) return null;
  const cfg = RISK_LEVEL_CONFIG[risk as RiskLevel];
  return (
    <Badge tone={cfg?.tone ?? "slate"} dot className={className}>
      {cfg?.label ?? risk}
    </Badge>
  );
}

export function SeverityBadge({ severity, className }: { severity: Severity | string; className?: string }) {
  const cfg = SEVERITY_CONFIG[severity as Severity];
  return (
    <Badge tone={cfg?.tone ?? "slate"} className={className}>
      {cfg?.label ?? severity}
    </Badge>
  );
}

export function ResultBadge({ result, className }: { result: ResultStatus | string; className?: string }) {
  const cfg = RESULT_CONFIG[result as ResultStatus];
  return (
    <Badge tone={cfg?.tone ?? "slate"} className={className}>
      {cfg?.label ?? result}
    </Badge>
  );
}

export function StatusBadge({ status, className }: { status: ScanStatus | string; className?: string }) {
  const cfg = STATUS_CONFIG[status as ScanStatus];
  const live = status === "running" || status === "queued";
  return (
    <Badge tone={cfg?.tone ?? "slate"} dot pulse={status === "running"} className={className}>
      {cfg?.label ?? status}
      {live && <span className="sr-only"> (in progress)</span>}
    </Badge>
  );
}
