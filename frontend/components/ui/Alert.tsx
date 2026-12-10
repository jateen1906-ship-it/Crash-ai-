import React from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

type AlertTone = "info" | "success" | "warning" | "error";

const styles: Record<AlertTone, { box: string; icon: React.ReactNode }> = {
  info: { box: "border-brand-400/25 bg-brand-500/[0.07] text-brand-50", icon: <Info className="h-5 w-5 text-brand-300" /> },
  success: {
    box: "border-emerald-500/25 bg-emerald-500/[0.07] text-emerald-50",
    icon: <CheckCircle2 className="h-5 w-5 text-emerald-300" />,
  },
  warning: {
    box: "border-amber-500/25 bg-amber-500/[0.07] text-amber-50",
    icon: <AlertTriangle className="h-5 w-5 text-amber-300" />,
  },
  error: { box: "border-rose-500/25 bg-rose-500/[0.07] text-rose-50", icon: <XCircle className="h-5 w-5 text-rose-300" /> },
};

export function Alert({
  tone = "info",
  title,
  children,
  action,
  className,
}: {
  tone?: AlertTone;
  title?: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  const s = styles[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-start", s.box, className)}
    >
      <div className="flex flex-1 gap-3">
        <div className="mt-0.5 shrink-0">{s.icon}</div>
        <div className="min-w-0 text-sm leading-relaxed">
          {title && <p className="font-semibold">{title}</p>}
          {children && <div className={cn("opacity-90", title && "mt-0.5")}>{children}</div>}
        </div>
      </div>
      {action && <div className="shrink-0 sm:self-center">{action}</div>}
    </div>
  );
}
