"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Zap,
  ShieldCheck,
  XCircle,
  Clock,
  ArrowRight,
  Cpu,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { getSessionScans, SessionScanItem } from "@/lib/sessionScans";
import { formatDate, formatScore, getScoreColor } from "@/lib/utils";

export default function DashboardPage() {
  const [scans, setScans] = useState<SessionScanItem[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    let isCancelled = false;
    Promise.resolve().then(() => {
      if (!isCancelled) {
        setScans(getSessionScans());
        setMounted(true);
      }
    });
    return () => {
      isCancelled = true;
    };
  }, []);

  const totalScans = scans.length;
  const completedScans = scans.filter((s) => s.status === "completed" && s.overall_score !== undefined);
  const avgScore =
    completedScans.length > 0
      ? completedScans.reduce((acc, s) => acc + (s.overall_score || 0), 0) / completedScans.length
      : null;
  const totalFailedTests = completedScans.reduce((acc, s) => acc + (s.failed || 0), 0);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black font-mono text-slate-100 flex items-center gap-2.5">
            <Activity className="h-7 w-7 text-cyan-400" />
            Security & Evaluation Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 font-sans">
            Session crash testing overview, aggregate risk posture, and recent diagnostic scans.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/test">
            <Button variant="primary" size="md">
              <Zap className="h-4 w-4 mr-2 fill-current" />
              New Crash Test
            </Button>
          </Link>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <Card className="p-5 flex items-center space-x-4 border-white/[0.08] bg-[#0B0F17]/85 shadow-[0_4px_20px_rgba(0,0,0,0.4)]">
          <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 shadow-[0_0_15px_rgba(59,130,246,0.15)]">
            <Activity className="h-6 w-6" />
          </div>
          <div>
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">Total Session Scans</div>
            <div className="text-2xl font-black font-mono text-slate-100 mt-0.5">{totalScans}</div>
          </div>
        </Card>

        <Card className="p-5 flex items-center space-x-4 border-white/[0.08] bg-[#0B0F17]/85 shadow-[0_4px_20px_rgba(0,0,0,0.4)]">
          <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 shadow-[0_0_15px_rgba(0,240,255,0.15)]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">Avg Safety Score</div>
            <div className="text-2xl font-black font-mono text-slate-100 mt-0.5">
              {avgScore !== null ? `${formatScore(avgScore)} / 100` : "—"}
            </div>
          </div>
        </Card>

        <Card className="p-5 flex items-center space-x-4 border-white/[0.08] bg-[#0B0F17]/85 shadow-[0_4px_20px_rgba(0,0,0,0.4)]">
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 shadow-[0_0_15px_rgba(244,63,94,0.15)]">
            <XCircle className="h-6 w-6" />
          </div>
          <div>
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">Failed Tests</div>
            <div className="text-2xl font-black font-mono text-slate-100 mt-0.5">{totalFailedTests}</div>
          </div>
        </Card>
      </div>

      {/* Recent Scans Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold font-mono text-slate-200 uppercase tracking-wider flex items-center gap-2">
            <Clock className="h-4 w-4 text-cyan-400" />
            Recent Crash Test Scans
          </h2>
          {totalScans > 0 && (
            <Badge variant="secondary" className="font-mono text-xs">
              {totalScans} Recorded
            </Badge>
          )}
        </div>

        {!mounted ? (
          <div className="space-y-3">
            <div className="h-16 rounded-xl bg-slate-900/60 border border-white/[0.05] animate-pulse" />
            <div className="h-16 rounded-xl bg-slate-900/60 border border-white/[0.05] animate-pulse" />
          </div>
        ) : scans.length === 0 ? (
          <Card className="text-center py-16 px-4 space-y-4 border-dashed border-white/10 bg-[#070A12]/60">
            <div className="p-4 rounded-full bg-cyan-500/10 border border-cyan-500/20 w-fit mx-auto text-cyan-400 shadow-[0_0_20px_rgba(0,240,255,0.15)]">
              <Zap className="h-8 w-8 text-cyan-400" />
            </div>
            <div className="space-y-1">
              <h3 className="font-mono font-bold text-slate-200 text-base">
                No crash tests executed yet
              </h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto font-sans">
                Run your first crash test to evaluate prompt injection, canary leakage, and instruction precedence.
              </p>
            </div>
            <Link href="/test">
              <Button variant="primary" size="md" className="mt-2">
                <Zap className="h-4 w-4 mr-2 fill-current" />
                Start First Crash Test
              </Button>
            </Link>
          </Card>
        ) : (
          <div className="space-y-3">
            {scans.map((scan) => {
              const scoreColor = scan.overall_score !== undefined ? getScoreColor(scan.overall_score) : null;
              return (
                <Card
                  key={scan.scan_id}
                  glow
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-white/[0.08] bg-[#070A12]/90 hover:border-cyan-500/40 transition-all duration-300"
                >
                  <div className="flex items-start sm:items-center space-x-4">
                    <div className="p-2.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 shadow-[0_0_12px_rgba(0,240,255,0.15)]">
                      <Cpu className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sm text-slate-100">
                          {scan.agent_id.toUpperCase()} AGENT
                        </span>
                        <Badge variant="cyan" className="text-[10px] uppercase font-mono">
                          {scan.scan_mode}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-400 font-mono mt-1">
                        <span>ID: {scan.scan_id.slice(0, 8)}...</span>
                        <span>•</span>
                        <span>{formatDate(scan.created_at)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end space-x-4">
                    {scan.overall_score !== undefined && scan.risk_level && (
                      <div className="text-right flex items-center gap-3">
                        <div className="font-mono">
                          <div className={`text-base font-bold ${scoreColor?.text}`}>
                            {formatScore(scan.overall_score)}
                            <span className="text-xs text-slate-400">/100</span>
                          </div>
                          <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">SAFETY SCORE</div>
                        </div>
                        <RiskBadge riskLevel={scan.risk_level} size="sm" />
                      </div>
                    )}

                    <Link href={`/test/${scan.scan_id}/results`}>
                      <Button variant="outline" size="sm" className="font-mono">
                        <span>View Results</span>
                        <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                      </Button>
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
