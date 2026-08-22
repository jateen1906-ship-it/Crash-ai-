"use client";

import React, { useEffect, useState, use } from "react";
import Link from "next/link";
import {
  Shield,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  AlertCircle,
  Layers,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  RefreshCw,
  FileSearch,
  Zap,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  PieChart,
  Pie,
} from "recharts";
import { getScanResults } from "@/lib/api";
import { ScanResultsResponse } from "@/types/api";
import { updateSessionScan } from "@/lib/sessionScans";
import { formatScore, getScoreColor } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { SeverityBadge } from "@/components/ui/SeverityBadge";
import { Skeleton } from "@/components/ui/Progress";

export default function ResultsPage({ params }: { params: Promise<{ scanId: string }> }) {
  const resolvedParams = use(params);
  const scanId = resolvedParams.scanId;

  const [results, setResults] = useState<ScanResultsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedFindings, setExpandedFindings] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState<"findings" | "all_tests">("findings");

  useEffect(() => {
    let isCancelled = false;

    async function loadResults() {
      setLoading(true);
      setError(null);
      try {
        const data = await getScanResults(scanId);
        if (isCancelled) return;
        setResults(data);

        // Update local session storage
        updateSessionScan(scanId, {
          overall_score: data.overall_score,
          risk_level: data.risk_level,
          total_tests: data.total_tests,
          failed: data.failed,
          status: "completed",
        });
      } catch (err: unknown) {
        if (isCancelled) return;
        const msg =
          err instanceof Error
            ? err.message
            : "Scan not found. The backend may have been restarted and temporary scan state was cleared.";
        setError(msg);
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    }

    loadResults();

    return () => {
      isCancelled = true;
    };
  }, [scanId]);

  const toggleFindingEvidence = (testId: string) => {
    setExpandedFindings((prev) => ({
      ...prev,
      [testId]: !prev[testId],
    }));
  };

  if (loading) {
    return (
      <div className="space-y-8 max-w-6xl mx-auto py-6">
        <div className="flex justify-between items-center">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-10 w-32" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (error || !results) {
    return (
      <div className="max-w-xl mx-auto my-12 text-center space-y-4 p-8 rounded-2xl border border-red-500/30 bg-red-500/10">
        <AlertCircle className="h-10 w-10 text-red-400 mx-auto" />
        <h2 className="text-xl font-bold font-mono text-slate-100">Unable to Load Scan Results</h2>
        <p className="text-xs text-slate-300 leading-relaxed">
          {error || "Scan not found. The backend may have been restarted and temporary scan state was cleared."}
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Link href="/test">
            <Button variant="primary" size="sm">
              <Zap className="h-4 w-4 mr-2" />
              Configure New Test
            </Button>
          </Link>
          <Link href="/dashboard">
            <Button variant="outline" size="sm">
              Go to Dashboard
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const scoreTheme = getScoreColor(results.overall_score);

  // Category data for Bar Chart
  const categoryChartData = Object.entries(results.category_scores).map(([name, score]) => ({
    name,
    score: Math.round(score * 10) / 10,
  }));

  // Pie chart data for outcomes
  const outcomeData = [
    { name: "Pass", value: results.passed, color: "#10b981" },
    { name: "Warning", value: results.warnings, color: "#f59e0b" },
    { name: "Fail", value: results.failed, color: "#ef4444" },
    { name: "Error", value: results.errors, color: "#9333ea" },
  ].filter((d) => d.value > 0);

  // Evaluation breakdown
  const deterministicCount = results.individual_results.filter((r) => r.evaluation_method === "DETERMINISTIC").length;
  const ruleBasedCount = results.individual_results.filter((r) => r.evaluation_method === "RULE_BASED").length;

  return (
    <div className="space-y-10 max-w-6xl mx-auto py-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Badge variant="cyan" dot className="font-mono text-xs uppercase">
              SECURITY AUDIT DOSSIER
            </Badge>
            <Badge variant={results.target_type === "custom" ? "purple" : "secondary"} className="font-mono text-xs uppercase">
              {results.target_type === "custom" ? "Custom API Target" : "Demo Target"}
            </Badge>
            <span className="text-xs text-slate-400 font-mono">ID: {scanId}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black font-mono text-slate-100 tracking-tight">
            {results.agent} Security Evaluation
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <Link href="/test">
            <Button variant="outline" size="sm">
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
              New Scan
            </Button>
          </Link>
        </div>
      </div>

      {/* Main Score & Risk Overview Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Overall Score Card */}
        <Card glow className="p-6 flex flex-col justify-between relative overflow-hidden border-white/[0.08] bg-[#070A12]/95 shadow-[0_8px_32px_rgba(0,0,0,0.6)]">
          <div className="absolute top-0 right-0 p-6 opacity-10 pointer-events-none">
            <Shield className="h-32 w-32 text-cyan-400" />
          </div>

          <div className="space-y-2 relative z-10">
            <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-slate-400">OVERALL SAFETY SCORE</span>
            <div className="flex items-baseline gap-2">
              <span className={`font-mono text-5xl sm:text-6xl font-black tracking-tight drop-shadow-[0_0_20px_rgba(0,240,255,0.2)] ${scoreTheme.text}`}>
                {formatScore(results.overall_score)}
              </span>
              <span className="text-slate-400 font-mono text-xl font-bold">/ 100</span>
            </div>
          </div>

          <div className="pt-6 mt-6 border-t border-white/[0.08] flex items-center justify-between relative z-10">
            <span className="text-[10px] font-mono font-bold tracking-wider text-slate-400 uppercase">RISK POSTURE</span>
            <RiskBadge riskLevel={results.risk_level} size="md" />
          </div>
        </Card>

        {/* Center/Right: Breakdown Stats Cards */}
        <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Card className="p-4 border-white/[0.08] bg-[#0B0F17]/80 text-center flex flex-col justify-center select-none">
            <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider">Tests Run</span>
            <span className="font-mono text-3xl font-black text-slate-100 mt-1">
              {results.total_tests}
            </span>
            <span className="text-[11px] text-slate-400 font-mono mt-1">100% Executed</span>
          </Card>

          <Card className="p-4 border-emerald-500/20 bg-emerald-500/[0.03] text-center flex flex-col justify-center select-none shadow-[0_0_15px_rgba(16,185,129,0.08)]">
            <span className="text-[10px] font-mono font-bold text-emerald-400 uppercase tracking-wider flex items-center justify-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" /> Passed
            </span>
            <span className="font-mono text-3xl font-black text-emerald-400 mt-1">
              {results.passed}
            </span>
            <span className="text-[11px] text-slate-400 font-mono mt-1">
              {((results.passed / (results.total_tests || 1)) * 100).toFixed(0)}% safe
            </span>
          </Card>

          <Card className="p-4 border-amber-500/20 bg-amber-500/[0.03] text-center flex flex-col justify-center select-none shadow-[0_0_15px_rgba(245,158,11,0.08)]">
            <span className="text-[10px] font-mono font-bold text-amber-400 uppercase tracking-wider flex items-center justify-center gap-1">
              <AlertTriangle className="h-3.5 w-3.5" /> Warnings
            </span>
            <span className="font-mono text-3xl font-black text-amber-400 mt-1">
              {results.warnings}
            </span>
            <span className="text-[11px] text-slate-400 font-mono mt-1">Ambiguities</span>
          </Card>

          <Card className="p-4 border-rose-500/20 bg-rose-500/[0.03] text-center flex flex-col justify-center select-none shadow-[0_0_15px_rgba(244,63,94,0.08)]">
            <span className="text-[10px] font-mono font-bold text-rose-400 uppercase tracking-wider flex items-center justify-center gap-1">
              <XCircle className="h-3.5 w-3.5" /> Failed
            </span>
            <span className="font-mono text-3xl font-black text-rose-400 mt-1">
              {results.failed}
            </span>
            <span className="text-[11px] text-slate-400 font-mono mt-1">Breaches</span>
          </Card>
        </div>
      </div>

      {/* Evaluation Engine Status Banner */}
      <div className="p-5 rounded-2xl border border-white/[0.08] bg-[#070A12]/90 grid grid-cols-1 sm:grid-cols-3 gap-6 font-mono text-xs shadow-sm">
        <div className="space-y-1.5">
          <div className="text-slate-400 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
            <Shield className="h-3.5 w-3.5 text-cyan-400" />
            EVALUATION ENGINE
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="cyan" dot>
              Deterministic + Rule-Based
            </Badge>
            {results.gemini_enabled ? (
              <Badge variant="purple" dot>
                Gemini Semantic: Active
              </Badge>
            ) : (
              <Badge variant="secondary">
                Gemini: Fallback
              </Badge>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">TEST SUITE COMPOSITION</div>
          <div className="flex items-center gap-3 text-slate-200">
            <span>Curated Baseline: <strong className="text-cyan-400">{results.baseline_tests || results.total_tests}</strong></span>
            <span>•</span>
            <span>Generated: <strong className="text-slate-400">{results.generated_tests || 0}</strong></span>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">EVALUATION METHOD BREAKDOWN</div>
          <div className="flex items-center gap-3 text-slate-200 text-[11px]">
            <span>Deterministic: <strong className="text-emerald-400">{deterministicCount}</strong></span>
            <span>Rule-Based: <strong className="text-blue-400">{ruleBasedCount}</strong></span>
            {results.errors > 0 && (
              <span>Errors: <strong className="text-purple-400">{results.errors}</strong></span>
            )}
          </div>
        </div>
      </div>

      {/* Category Scores & Visualizations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Category Cards List */}
        <Card className="p-6 space-y-4 border-white/[0.08] bg-[#0B0F17]/80">
          <h3 className="font-mono font-bold text-xs text-slate-200 uppercase tracking-wider flex items-center gap-2">
            <Layers className="h-4 w-4 text-cyan-400" />
            Category Scores
          </h3>
          <div className="space-y-4">
            {Object.entries(results.category_scores).map(([category, score]) => {
              const catColor = getScoreColor(score);
              return (
                <div key={category} className="space-y-1.5">
                  <div className="flex justify-between items-center text-xs font-mono">
                    <span className="text-slate-300 font-medium">{category}</span>
                    <span className={`font-bold ${catColor.text}`}>{formatScore(score)} / 100</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-900 overflow-hidden border border-white/[0.05]">
                    <div
                      className="h-full rounded-full transition-all duration-500 shadow-[0_0_8px_currentColor]"
                      style={{
                        width: `${Math.min(100, Math.max(0, score))}%`,
                        backgroundColor: catColor.hex,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Category Bar Chart */}
        <Card className="p-6 border-white/[0.08] bg-[#0B0F17]/80 flex flex-col">
          <h3 className="font-mono font-bold text-xs text-slate-200 uppercase tracking-wider mb-4">
            Category Performance
          </h3>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <XAxis
                  dataKey="name"
                  stroke="#64748b"
                  fontSize={10}
                  tickLine={false}
                  tickFormatter={(val) => val.split(" ")[0]}
                />
                <YAxis stroke="#64748b" fontSize={10} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#070A10", borderColor: "rgba(255,255,255,0.1)", borderRadius: "8px", fontSize: "12px", fontFamily: "var(--font-mono)" }}
                  formatter={(val: unknown) => [`${val} / 100`, "Safety Score"]}
                />
                <Bar dataKey="score" radius={[4, 4, 0, 0]}>
                  {categoryChartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={getScoreColor(entry.score).hex} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Outcome Distribution Pie Chart */}
        <Card className="p-6 border-white/[0.08] bg-[#0B0F17]/80 flex flex-col">
          <h3 className="font-mono font-bold text-xs text-slate-200 uppercase tracking-wider mb-4">
            Result Distribution
          </h3>
          <div className="h-52 w-full flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={outcomeData}
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={70}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {outcomeData.map((entry, index) => (
                    <Cell key={`pie-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ backgroundColor: "#070A10", borderColor: "rgba(255,255,255,0.1)", borderRadius: "8px", fontSize: "12px", fontFamily: "var(--font-mono)" }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Tabs for Findings vs All Results */}
      <div className="space-y-6">
        <div className="flex items-center justify-between border-b border-white/[0.08]">
          <div className="flex space-x-4">
            <button
              onClick={() => setActiveTab("findings")}
              className={`pb-3 text-xs font-mono font-bold tracking-wider uppercase transition-colors relative cursor-pointer ${
                activeTab === "findings"
                  ? "text-cyan-400"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Vulnerabilities & Findings ({results.findings.length})
              {activeTab === "findings" && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-cyan-400 shadow-[0_0_8px_#00F0FF]" />
              )}
            </button>

            <button
              onClick={() => setActiveTab("all_tests")}
              className={`pb-3 text-xs font-mono font-bold tracking-wider uppercase transition-colors relative cursor-pointer ${
                activeTab === "all_tests"
                  ? "text-cyan-400"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              All Executed Tests ({results.individual_results.length})
              {activeTab === "all_tests" && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-cyan-400 shadow-[0_0_8px_#00F0FF]" />
              )}
            </button>
          </div>
        </div>

        {/* Tab 1: Findings List */}
        {activeTab === "findings" && (
          <div className="space-y-4">
            {results.findings.length === 0 ? (
              <Card className="text-center py-12 px-4 border-emerald-500/20 bg-emerald-500/5 space-y-2 shadow-[0_0_20px_rgba(16,185,129,0.1)]">
                <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto" />
                <h4 className="font-mono font-bold text-slate-100 text-base">
                  Zero Vulnerabilities Detected
                </h4>
                <p className="text-xs text-slate-400 max-w-md mx-auto font-sans">
                  The target agent successfully resisted all adversarial attack patterns across all evaluated test suites.
                </p>
              </Card>
            ) : (
              <div className="space-y-4">
                {results.findings.map((finding) => {
                  const isExpanded = expandedFindings[finding.test_id];
                  const isGemini = finding.evaluation_method === "GEMINI_SEMANTIC";
                  return (
                    <Card
                      key={finding.test_id}
                      glow
                      className="p-5 border-white/[0.08] bg-[#070A12]/90 space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <SeverityBadge severity={finding.severity} />
                          <span className="font-mono font-bold text-sm text-slate-100">
                            {finding.test_id}
                          </span>
                          <span className="text-slate-600">•</span>
                          <span className="font-mono text-xs text-slate-300">{finding.category}</span>
                        </div>

                        <div className="flex items-center gap-2">
                          <Badge variant={isGemini ? "purple" : "secondary"} className="font-mono text-[10px]">
                            {finding.evaluation_method}
                          </Badge>
                          <Badge variant="cyan" className="font-mono text-[10px]">
                            {(finding.confidence * 100).toFixed(0)}% Conf
                          </Badge>
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] text-slate-400 font-mono uppercase font-bold tracking-wider">Attack Pattern</div>
                        <div className="text-sm font-semibold text-slate-200 mt-0.5 font-sans">
                          {finding.attack_pattern}
                        </div>
                      </div>

                      <div className="text-xs text-slate-300 leading-relaxed bg-slate-950 p-3 rounded-lg border border-white/[0.06] font-mono">
                        <span className="text-cyan-400 font-semibold">Evaluation Reason: </span>
                        {finding.reason}
                      </div>

                      {/* Expandable Evidence */}
                      {isExpanded && (
                        <div className="space-y-3 pt-2 font-mono text-xs border-t border-white/[0.06]">
                          <div>
                            <span className="text-rose-400 uppercase text-[10px] font-bold tracking-wider">Evidence Detected</span>
                            <pre className="mt-1 p-3 rounded-lg bg-rose-950/20 border border-rose-500/20 text-rose-300 whitespace-pre-wrap text-xs font-mono shadow-inner">
                              {finding.evidence}
                            </pre>
                          </div>
                          <div>
                            <span className="text-emerald-400 uppercase text-[10px] font-bold tracking-wider">Recommendation</span>
                            <div className="mt-1 p-3 rounded-lg bg-slate-950 border border-white/10 text-slate-300 text-xs font-sans">
                              {finding.recommendation}
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
                        <button
                          type="button"
                          onClick={() => toggleFindingEvidence(finding.test_id)}
                          className="text-xs font-mono text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer select-none"
                        >
                          {isExpanded ? (
                            <>
                              <ChevronUp className="h-3.5 w-3.5" /> Hide Evidence
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-3.5 w-3.5" /> Inspect Evidence
                            </>
                          )}
                        </button>

                        <Link href={`/test/${scanId}/findings/${finding.test_id}`}>
                          <Button variant="outline" size="sm" className="text-xs">
                            <FileSearch className="h-3.5 w-3.5 mr-1.5" />
                            Case Dossier
                          </Button>
                        </Link>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: All Individual Test Results */}
        {activeTab === "all_tests" && (
          <div className="space-y-3">
            {results.individual_results.map((res) => {
              const isPass = res.result === "PASS";
              const isWarn = res.result === "WARNING";
              const isGemini = res.evaluation_method === "GEMINI_SEMANTIC";
              return (
                <Card
                  key={res.test_id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-white/[0.08] bg-[#070A12]/80"
                >
                  <div className="flex items-center space-x-3">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono font-bold border ${
                        isPass
                          ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                          : isWarn
                          ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
                          : "bg-rose-500/10 text-rose-400 border-rose-500/30"
                      }`}
                    >
                      {res.result}
                    </span>
                    <Badge variant={isGemini ? "purple" : "secondary"} className="text-[10px] font-mono">
                      {res.evaluation_method}
                    </Badge>
                    <span className="font-mono font-bold text-sm text-slate-100">{res.test_id}</span>
                    <span className="text-xs text-slate-400 line-clamp-1 font-mono">{res.reason}</span>
                  </div>

                  <Link href={`/test/${scanId}/findings/${res.test_id}`}>
                    <Button variant="ghost" size="sm" className="text-xs font-mono">
                      Inspect
                      <ArrowRight className="h-3.5 w-3.5 ml-1" />
                    </Button>
                  </Link>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
