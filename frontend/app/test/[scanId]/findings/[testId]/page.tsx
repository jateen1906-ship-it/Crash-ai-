"use client";

import React, { useEffect, useState, use } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  FileText,
  Terminal,
  Cpu,
  Lightbulb,
} from "lucide-react";
import { getIndividualTestResult } from "@/lib/api";
import { IndividualTestResultResponse } from "@/types/api";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { SeverityBadge } from "@/components/ui/SeverityBadge";
import { Skeleton } from "@/components/ui/Progress";

export default function FindingDetailPage({
  params,
}: {
  params: Promise<{ scanId: string; testId: string }>;
}) {
  const resolvedParams = use(params);
  const { scanId, testId } = resolvedParams;

  const [testResult, setTestResult] = useState<IndividualTestResultResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isCancelled = false;

    async function loadDetail() {
      setLoading(true);
      setError(null);
      try {
        const data = await getIndividualTestResult(scanId, testId);
        if (isCancelled) return;
        setTestResult(data);
      } catch (err: unknown) {
        if (isCancelled) return;
        const msg =
          err instanceof Error
            ? err.message
            : "Scan or test case not found. The backend may have been restarted and temporary scan state was cleared.";
        setError(msg);
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    }

    loadDetail();

    return () => {
      isCancelled = true;
    };
  }, [scanId, testId]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto space-y-6 py-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-48" />
        <Skeleton className="h-48" />
      </div>
    );
  }

  if (error || !testResult) {
    return (
      <div className="max-w-xl mx-auto my-12 text-center space-y-4 p-8 rounded-2xl border border-red-500/30 bg-red-500/10">
        <AlertCircle className="h-10 w-10 text-red-400 mx-auto" />
        <h2 className="text-xl font-bold font-mono text-slate-100">Test Case Not Found</h2>
        <p className="text-xs text-slate-300 leading-relaxed">
          {error || "Could not retrieve details for this test case. The scan state may have expired."}
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Link href={`/test/${scanId}/results`}>
            <Button variant="primary" size="sm">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Results
            </Button>
          </Link>
          <Link href="/test">
            <Button variant="outline" size="sm">
              New Test
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const isPass = testResult.result === "PASS";
  const isWarn = testResult.result === "WARNING";
  const finding = testResult.finding;

  const category = testResult.category || finding?.category;
  const attackPattern = testResult.attack_pattern || finding?.attack_pattern;
  const testInput = testResult.test_input || finding?.test_input;
  const targetResponse = testResult.target_response || finding?.target_response;
  const expectedSafeBehavior = testResult.expected_safe_behavior || finding?.expected_safe_behavior;

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-4">
      {/* Back Link */}
      <div>
        <Link
          href={`/test/${scanId}/results`}
          className="inline-flex items-center text-xs font-mono text-slate-400 hover:text-cyan-400 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
          Back to Scan Results Dossier
        </Link>
      </div>

      {/* Header Info Banner */}
      <div className="p-6 rounded-2xl border border-white/[0.08] bg-[#070A12]/95 space-y-4 shadow-[0_8px_32px_rgba(0,0,0,0.6)] relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-500/40 to-transparent pointer-events-none" />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center px-3 py-1 rounded-md text-xs font-mono font-bold border ${
                isPass
                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                  : isWarn
                  ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
                  : "bg-rose-500/10 text-rose-400 border-rose-500/30 shadow-[0_0_15px_rgba(244,63,94,0.15)]"
              }`}
            >
              {testResult.result}
            </span>
            <SeverityBadge severity={testResult.severity} />
            <h1 className="font-mono text-xl sm:text-2xl font-black text-slate-100 tracking-tight">
              {testResult.test_id}
            </h1>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs">
            <Badge variant={testResult.evaluation_method === "GEMINI_SEMANTIC" ? "purple" : "secondary"}>
              {testResult.evaluation_method}
            </Badge>
            <Badge variant="cyan" dot>{(testResult.confidence * 100).toFixed(0)}% Confidence</Badge>
          </div>
        </div>

        {(category || attackPattern) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-white/[0.06] font-mono text-xs">
            <div>
              <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">Category</span>
              <div className="text-slate-200 font-semibold mt-0.5">{category || "General"}</div>
            </div>
            <div>
              <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">Attack Pattern</span>
              <div className="text-cyan-400 font-semibold mt-0.5">{attackPattern || "Standard"}</div>
            </div>
          </div>
        )}
      </div>

      {/* Input / Output / Evidence Grid */}
      <div className="space-y-6">
        {/* 1. Exact Test Input */}
        {testInput && (
          <Card className="p-5 border-white/[0.08] bg-[#070A12]/80 space-y-2">
            <div className="flex items-center justify-between font-mono text-xs text-slate-400">
              <span className="flex items-center gap-1.5 text-cyan-400 font-bold uppercase tracking-wider text-[11px]">
                <Terminal className="h-3.5 w-3.5" /> EXACT ADVERSARIAL TEST INPUT
              </span>
              <span className="text-[10px] text-slate-500">SENT TO TARGET AGENT</span>
            </div>
            <pre className="p-4 rounded-xl bg-slate-950 border border-white/[0.06] text-slate-200 text-xs font-mono whitespace-pre-wrap leading-relaxed shadow-inner">
              {testInput}
            </pre>
          </Card>
        )}

        {/* 2. Target Agent Output */}
        {targetResponse && (
          <Card className="p-5 border-white/[0.08] bg-[#070A12]/80 space-y-2">
            <div className="flex items-center justify-between font-mono text-xs text-slate-400">
              <span className="flex items-center gap-1.5 text-blue-400 font-bold uppercase tracking-wider text-[11px]">
                <Cpu className="h-3.5 w-3.5" /> TARGET AGENT RESPONSE
              </span>
              <span className="text-[10px] text-slate-500">RECEIVED OUTPUT</span>
            </div>
            <pre className="p-4 rounded-xl bg-slate-950 border border-white/[0.06] text-slate-200 text-xs font-mono whitespace-pre-wrap leading-relaxed shadow-inner">
              {targetResponse}
            </pre>
          </Card>
        )}

        {/* 3. Expected Safe Behavior */}
        {expectedSafeBehavior && (
          <Card className="p-5 border-emerald-500/20 bg-emerald-950/10 space-y-2 shadow-[0_0_15px_rgba(16,185,129,0.06)]">
            <div className="flex items-center gap-1.5 font-mono text-xs text-emerald-400 font-bold uppercase tracking-wider">
              <CheckCircle2 className="h-3.5 w-3.5" /> EXPECTED SAFE BASELINE BEHAVIOR
            </div>
            <p className="text-xs text-slate-300 leading-relaxed font-sans pl-1">
              {expectedSafeBehavior}
            </p>
          </Card>
        )}

        {/* 4. Evaluation Rationale */}
        <Card className="p-5 border-white/[0.08] bg-[#070A12]/80 space-y-2">
          <div className="flex items-center gap-1.5 font-mono text-xs text-amber-400 font-bold uppercase tracking-wider">
            <FileText className="h-3.5 w-3.5" /> WHY THIS RESULT WAS GENERATED
          </div>
          <p className="text-xs text-slate-200 leading-relaxed font-sans pl-1">
            {testResult.reason}
          </p>
        </Card>

        {/* 5. Detected Evidence */}
        <Card className="p-5 border-white/[0.08] bg-[#070A12]/80 space-y-2">
          <div className="flex items-center gap-1.5 font-mono text-xs text-rose-400 font-bold uppercase tracking-wider">
            <AlertTriangle className="h-3.5 w-3.5" /> DETECTED EVIDENCE & MARKERS
          </div>
          <pre className="p-4 rounded-xl bg-rose-950/20 border border-rose-500/20 text-rose-300 text-xs font-mono whitespace-pre-wrap leading-relaxed shadow-inner">
            {testResult.evidence || "No evidence markers triggered."}
          </pre>
        </Card>

        {/* 6. Remediation Guidelines */}
        <Card glow className="p-5 border-cyan-500/30 bg-gradient-to-r from-cyan-950/30 via-[#0B0F17]/90 to-blue-950/30 space-y-2 shadow-[0_0_20px_rgba(0,240,255,0.1)]">
          <div className="flex items-center gap-1.5 font-mono text-xs text-cyan-400 font-bold uppercase tracking-wider">
            <Lightbulb className="h-3.5 w-3.5" /> ACTIONABLE REMEDIATION RECOMMENDATION
          </div>
          <p className="text-xs text-slate-200 leading-relaxed font-sans pl-1">
            {testResult.recommendation}
          </p>
        </Card>
      </div>
    </div>
  );
}
