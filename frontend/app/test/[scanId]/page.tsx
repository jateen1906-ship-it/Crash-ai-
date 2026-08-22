"use client";

import React, { useEffect, useState, use } from "react";
import { useRouter } from "next/navigation";
import {
  XCircle,
  ArrowRight,
  RefreshCw,
  Cpu,
} from "lucide-react";
import { getScanStatus } from "@/lib/api";
import { ScanStatusResponse } from "@/types/api";
import { updateSessionScan } from "@/lib/sessionScans";
import { Progress } from "@/components/ui/Progress";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export default function LiveTestPage({ params }: { params: Promise<{ scanId: string }> }) {
  const router = useRouter();
  const resolvedParams = use(params);
  const scanId = resolvedParams.scanId;

  const [scanState, setScanState] = useState<ScanStatusResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isCancelled = false;
    let pollTimeout: NodeJS.Timeout;

    async function poll() {
      try {
        const data = await getScanStatus(scanId);
        if (isCancelled) return;
        setScanState(data);

        // Update local session storage
        updateSessionScan(scanId, {
          status: data.status,
        });

        if (data.status === "completed") {
          // Delay briefly to allow user to see 100% completion animation
          pollTimeout = setTimeout(() => {
            if (!isCancelled) {
              router.push(`/test/${scanId}/results`);
            }
          }, 800);
          return;
        }

        if (data.status === "failed") {
          setError(data.error || "The test execution encountered an unexpected failure.");
          return;
        }

        // Continue polling every 600ms
        pollTimeout = setTimeout(poll, 600);
      } catch (err: unknown) {
        if (isCancelled) return;
        const msg =
          err instanceof Error
            ? err.message
            : "Scan not found. The backend may have been restarted and temporary scan state was cleared.";
        setError(msg);
      }
    }

    poll();

    return () => {
      isCancelled = true;
      if (pollTimeout) clearTimeout(pollTimeout);
    };
  }, [scanId, router]);

  const progressPercent = scanState?.progress?.percent ?? (scanState?.status === "completed" ? 100 : 0);
  const completedCount = scanState?.progress?.completed ?? 0;
  const totalCount = scanState?.progress?.total ?? 0;
  const currentTest = scanState?.progress?.current_test;

  return (
    <div className="max-w-3xl mx-auto space-y-10 py-8">
      {/* Header */}
      <div className="text-center space-y-3">
        <Badge variant={scanState?.status === "completed" ? "success" : "cyan"} dot className="font-mono text-xs">
          {scanState?.status === "completed" ? "EXECUTION COMPLETE" : "CRASH TEST IN PROGRESS"}
        </Badge>
        <h1 className="text-3xl sm:text-4xl font-black font-mono text-slate-100 tracking-tight">
          Adversarial Test Execution
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 font-mono">
          SCAN ID: <span className="text-cyan-400 font-bold">{scanId}</span>
        </p>
      </div>

      {error ? (
        <Card className="p-8 text-center space-y-4 border-rose-500/30 bg-rose-500/10 shadow-[0_0_30px_rgba(244,63,94,0.15)]">
          <XCircle className="h-10 w-10 text-rose-400 mx-auto" />
          <h2 className="text-lg font-bold font-mono text-slate-100">Scan Notice</h2>
          <p className="text-xs text-slate-300 max-w-md mx-auto leading-relaxed font-sans">{error}</p>
          <div className="flex justify-center gap-3 pt-4">
            <Button onClick={() => router.push("/test")} variant="primary" size="sm">
              <RefreshCw className="h-3.5 w-3.5 mr-2" />
              Configure New Test
            </Button>
            <Button onClick={() => router.push("/dashboard")} variant="outline" size="sm">
              Go to Dashboard
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="p-8 sm:p-10 space-y-8 border-white/[0.08] bg-[#070A12]/95 shadow-[0_8px_32px_rgba(0,0,0,0.6)] relative overflow-hidden">
          {/* Cyber glowing top accent */}
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-cyan-400 via-blue-500 to-indigo-500 shadow-[0_0_12px_#00F0FF]" />

          {/* Laser radar sweep line */}
          <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-cyan-500/[0.08] via-cyan-500/[0.02] to-transparent pointer-events-none animate-radar-sweep border-t border-cyan-400/40" />

          {/* Target Metadata Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pb-6 border-b border-white/[0.06] font-mono text-xs relative z-10">
            <div>
              <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">Target Agent</div>
              <div className="text-slate-200 font-bold mt-1 truncate">
                {scanState?.target_name || (scanState?.agent_id ? `${scanState.agent_id.toUpperCase()} AGENT` : "Loading...")}
              </div>
            </div>
            <div>
              <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">Scan Depth</div>
              <div className="text-cyan-400 font-bold mt-1 uppercase">
                {scanState?.scan_mode || "STANDARD"}
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">Engine State</div>
              <div className="text-emerald-400 font-bold mt-1 flex items-center gap-1.5 uppercase">
                <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399] animate-pulse" />
                {scanState?.status || "QUEUED"}
              </div>
            </div>
          </div>

          {/* Big Progress Display */}
          <div className="space-y-4 text-center py-4 relative z-10">
            <div className="font-mono text-6xl sm:text-7xl font-black text-slate-100 tracking-tight drop-shadow-[0_0_25px_rgba(0,240,255,0.25)]">
              {progressPercent.toFixed(0)}
              <span className="text-2xl sm:text-3xl text-cyan-400 font-bold ml-1">%</span>
            </div>
            <div className="text-xs font-mono text-slate-400">
              <span className="text-slate-200 font-bold">{completedCount}</span> / {totalCount} test vectors executed
            </div>

            <div className="pt-3 max-w-xl mx-auto">
              <Progress value={progressPercent} className="h-2.5" />
            </div>
          </div>

          {/* Current Test Active Card */}
          <div className="p-4 rounded-xl bg-slate-950/80 border border-white/[0.08] flex items-center justify-between font-mono text-xs relative z-10 shadow-inner">
            <div className="flex items-center space-x-3.5">
              <div className="p-2.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 shadow-[0_0_12px_rgba(0,240,255,0.2)]">
                <Cpu className="h-4 w-4 animate-pulse" />
              </div>
              <div>
                <div className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">ACTIVE TEST VECTOR</div>
                <div className="text-slate-100 font-bold text-sm mt-0.5">
                  {currentTest || (scanState?.status === "completed" ? "All Tests Evaluated" : "Initializing test runner...")}
                </div>
              </div>
            </div>
            <Badge variant="cyan" dot className="font-mono text-[10px]">
              LIVE
            </Badge>
          </div>

          {/* Direct link in case auto-redirect doesn't fire */}
          {scanState?.status === "completed" && (
            <div className="pt-4 text-center relative z-10">
              <Button
                onClick={() => router.push(`/test/${scanId}/results`)}
                variant="primary"
                size="md"
              >
                View Full Results Dossier
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
