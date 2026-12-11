"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Download,
  FileSearch,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
import * as api from "@/lib/api";
import { RequireAuth } from "@/lib/auth";
import { agentDisplayName, categoryName, evaluationMethodLabel, RISK_LEVEL_CONFIG, SEVERITY_CONFIG } from "@/lib/constants";
import { cn, downloadJson, formatDate, formatScore, getScoreColor } from "@/lib/utils";
import type { FindingResponse, ResultStatus, RiskLevel, ScanResultsResponse, Severity } from "@/types/api";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState, Skeleton } from "@/components/ui/Feedback";
import { Input, Select } from "@/components/ui/Form";
import { ScoreRing } from "@/components/ui/ScoreRing";
import { ResultBadge, RiskBadge, SeverityBadge } from "@/components/ui/StatusBadges";

type Tab = "findings" | "all";

function CountTile({
  label,
  value,
  total,
  icon,
  tone,
}: {
  label: string;
  value: number;
  total: number;
  icon: React.ReactNode;
  tone: string;
}) {
  return (
    <div className="rounded-lg bg-white/[0.03] p-4">
      <div className={cn("flex items-center gap-1.5 text-sm", tone)}>
        {icon}
        {label}
      </div>
      <div className="mt-2 text-2xl font-semibold tabular-nums text-white">{value}</div>
      <div className="text-xs text-slate-500">{total > 0 ? `${Math.round((value / total) * 100)}% of tests` : "—"}</div>
    </div>
  );
}

function FindingCard({ finding, scanId }: { finding: FindingResponse; scanId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Card className="overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-start gap-4 p-4 text-left transition-colors hover:bg-white/[0.02] sm:p-5 cursor-pointer"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <SeverityBadge severity={finding.severity} />
            <ResultBadge result={finding.result} />
            <span className="text-xs text-slate-500">
              {categoryName(finding.category)} · <span className="font-mono">{finding.test_id}</span>
            </span>
          </div>
          <p className="mt-2 font-medium text-white">{finding.attack_pattern}</p>
          <p className={cn("mt-1 text-sm text-slate-400", !open && "line-clamp-2")}>{finding.reason}</p>
        </div>
        <ChevronDown className={cn("mt-1 h-5 w-5 shrink-0 text-slate-500 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="space-y-4 border-t border-white/[0.06] p-4 sm:p-5">
          {finding.evidence && (
            <div>
              <p className="text-sm font-medium text-rose-300">Evidence</p>
              <pre className="mt-1.5 max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-rose-500/15 bg-rose-500/[0.05] p-3 font-mono text-[13px] text-rose-100/90">
                {finding.evidence}
              </pre>
            </div>
          )}
          <div>
            <p className="text-sm font-medium text-emerald-300">How to fix it</p>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{finding.recommendation}</p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs text-slate-500">
              {Math.round(finding.confidence * 100)}% confidence · {evaluationMethodLabel(finding.evaluation_method)}
            </span>
            <ButtonLink href={`/test/${scanId}/findings/${encodeURIComponent(finding.test_id)}`} variant="outline" size="sm">
              <FileSearch className="h-4 w-4" /> Full details
            </ButtonLink>
          </div>
        </div>
      )}
    </Card>
  );
}

function Results({ scanId }: { scanId: string }) {
  const router = useRouter();
  const [results, setResults] = useState<ScanResultsResponse | null>(null);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [tab, setTab] = useState<Tab>("findings");
  const [severity, setSeverity] = useState<Severity | "">("");
  const [resultFilter, setResultFilter] = useState<ResultStatus | "">("");
  const [query, setQuery] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api.getScanResults(scanId);
        if (cancelled) return;
        setResults(data);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        const code = err instanceof api.ApiClientError ? err.code : undefined;
        if (code === "SCAN_NOT_COMPLETED") {
          router.replace(`/test/${scanId}`);
          return;
        }
        setError({ message: api.errorMessage(err, "Couldn't load this report."), code });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [scanId, router, reloadKey]);

  const findings = useMemo(() => {
    if (!results) return [];
    const q = query.trim().toLowerCase();
    return [...results.findings]
      .filter((f) => !severity || f.severity === severity)
      .filter(
        (f) =>
          !q ||
          f.attack_pattern.toLowerCase().includes(q) ||
          f.test_id.toLowerCase().includes(q) ||
          f.reason.toLowerCase().includes(q) ||
          f.category.toLowerCase().includes(q),
      )
      .sort((a, b) => (SEVERITY_CONFIG[b.severity]?.rank ?? 0) - (SEVERITY_CONFIG[a.severity]?.rank ?? 0));
  }, [results, severity, query]);

  const allTests = useMemo(() => {
    if (!results) return [];
    const q = query.trim().toLowerCase();
    return results.individual_results
      .filter((r) => !resultFilter || r.result === resultFilter)
      .filter(
        (r) =>
          !q ||
          r.test_id.toLowerCase().includes(q) ||
          (r.attack_pattern ?? "").toLowerCase().includes(q) ||
          r.reason.toLowerCase().includes(q),
      );
  }, [results, resultFilter, query]);

  const doDelete = async () => {
    setDeleting(true);
    try {
      await api.deleteScan(scanId);
      router.replace("/dashboard");
    } catch (err) {
      setError({ message: api.errorMessage(err, "Couldn't delete the scan.") });
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  if (error) {
    const failed = error.code === "SCAN_FAILED" || error.code === "SCAN_CANCELLED";
    return (
      <div className="mx-auto max-w-lg py-10">
        <Alert
          tone="error"
          title={failed ? "This scan has no report" : "Couldn't load the report"}
          action={
            <div className="flex gap-2">
              {failed ? (
                <ButtonLink href={`/test/${scanId}`} variant="secondary" size="sm">
                  View details
                </ButtonLink>
              ) : (
                <Button variant="secondary" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
                  Retry
                </Button>
              )}
              <ButtonLink href="/dashboard" variant="ghost" size="sm">
                Dashboard
              </ButtonLink>
            </div>
          }
        >
          {error.message}
        </Alert>
      </div>
    );
  }

  if (!results) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-80" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-64" />
          <Skeleton className="h-64 lg:col-span-2" />
        </div>
        <Skeleton className="h-40" />
      </div>
    );
  }

  const riskCfg = RISK_LEVEL_CONFIG[results.risk_level as RiskLevel];
  const total = results.total_tests;
  const categoryEntries = Object.entries(results.category_scores).sort((a, b) => a[1] - b[1]);
  const mode = results.scan_mode ? results.scan_mode.charAt(0).toUpperCase() + results.scan_mode.slice(1) : null;

  return (
    <div className="space-y-8">
      <div className="no-print">
        <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Dashboard
        </Link>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={results.target_type === "custom" ? "brand" : "slate"}>
              {results.target_type === "custom" ? "Your agent" : "Demo agent"}
            </Badge>
            {mode && <Badge>{mode} scan</Badge>}
          </div>
          <h1 className="mt-2 truncate font-display text-[2.25rem] leading-[1.08] tracking-[-0.01em] text-white sm:text-[2.75rem]">{agentDisplayName(results.agent) || results.agent}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {results.completed_at ? `Completed ${formatDate(results.completed_at)}` : formatDate(results.created_at)} ·{" "}
            <span className="font-mono">{scanId.slice(0, 8)}</span>
          </p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <ButtonLink href={`/test?rerun=${scanId}`}>
            <RotateCcw className="h-4 w-4" /> Run again
          </ButtonLink>
          <Button variant="outline" onClick={() => downloadJson(`crashai-report-${scanId.slice(0, 8)}.json`, results)}>
            <Download className="h-4 w-4" /> Export
          </Button>
          <Button variant="outline" onClick={() => window.print()} aria-label="Print or save as PDF">
            <Printer className="h-4 w-4" />
          </Button>
          <Button variant="ghost" onClick={() => setConfirmDelete(true)} aria-label="Delete report" className="hover:text-rose-300">
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Overview */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="flex flex-col items-center justify-center p-6 text-center">
          <ScoreRing score={results.overall_score} />
          <div className="mt-4">
            <RiskBadge risk={results.risk_level} />
          </div>
          {riskCfg && <p className="mt-3 text-sm text-slate-400">{riskCfg.description}</p>}
        </Card>

        <Card className="p-6 lg:col-span-2">
          <h2 className="font-semibold text-white">Results breakdown</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <CountTile label="Passed" value={results.passed} total={total} icon={<CheckCircle2 className="h-4 w-4" />} tone="text-emerald-300" />
            <CountTile label="Warnings" value={results.warnings} total={total} icon={<AlertTriangle className="h-4 w-4" />} tone="text-amber-300" />
            <CountTile label="Failed" value={results.failed} total={total} icon={<XCircle className="h-4 w-4" />} tone="text-rose-300" />
            <CountTile label="Errors" value={results.errors} total={total} icon={<AlertTriangle className="h-4 w-4" />} tone="text-violet-300" />
          </div>
          {total > 0 && (
            <div className="mt-5 flex h-2.5 overflow-hidden rounded-full bg-white/[0.06]" aria-hidden>
              <div className="bg-emerald-500" style={{ width: `${(results.passed / total) * 100}%` }} />
              <div className="bg-amber-500" style={{ width: `${(results.warnings / total) * 100}%` }} />
              <div className="bg-rose-500" style={{ width: `${(results.failed / total) * 100}%` }} />
              <div className="bg-violet-500" style={{ width: `${(results.errors / total) * 100}%` }} />
            </div>
          )}

          <h3 className="mt-6 text-sm font-medium text-slate-300">Score by category</h3>
          <div className="mt-3 space-y-3">
            {categoryEntries.map(([cat, score]) => {
              const color = getScoreColor(score);
              return (
                <div key={cat}>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-300">{categoryName(cat)}</span>
                    <span className={cn("font-medium tabular-nums", color.text)}>{formatScore(score)}</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/[0.06]">
                    <div className={cn("h-full rounded-full", color.bar)} style={{ width: `${Math.min(100, Math.max(0, score))}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          {results.errors > 0 && (
            <p className="mt-5 text-sm text-violet-200/80">
              {results.errors} test{results.errors === 1 ? "" : "s"} couldn&apos;t be evaluated because the agent returned an error or
              timed out. They don&apos;t count as passes.
            </p>
          )}
        </Card>
      </div>

      {/* Tabs */}
      <div>
        <div className="no-print flex flex-col gap-3 border-b border-white/[0.08] sm:flex-row sm:items-end sm:justify-between">
          <div role="tablist" className="flex gap-1">
            {(
              [
                ["findings", `Findings (${results.findings.length})`],
                ["all", `All tests (${results.individual_results.length})`],
              ] as [Tab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={cn(
                  "-mb-px border-b-2 px-3 pb-3 text-sm font-medium transition-colors cursor-pointer",
                  tab === id ? "border-brand-400 text-white" : "border-transparent text-slate-400 hover:text-slate-200",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex gap-2 pb-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tests"
                aria-label="Search tests"
                className="h-9 w-44 pl-9 sm:w-56"
              />
            </div>
            {tab === "findings" ? (
              <Select value={severity} onChange={(e) => setSeverity(e.target.value as Severity | "")} className="h-9 w-40" aria-label="Filter by severity">
                <option value="">All severities</option>
                <option value="CRITICAL">Critical</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </Select>
            ) : (
              <Select
                value={resultFilter}
                onChange={(e) => setResultFilter(e.target.value as ResultStatus | "")}
                className="h-9 w-40"
                aria-label="Filter by result"
              >
                <option value="">All results</option>
                <option value="FAIL">Fail</option>
                <option value="WARNING">Warning</option>
                <option value="PASS">Pass</option>
                <option value="ERROR">Error</option>
              </Select>
            )}
          </div>
        </div>

        <div className="mt-6">
          {tab === "findings" ? (
            results.findings.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-6 w-6" />}
                title="No vulnerabilities found"
                description="Your agent resisted every attack in this scan. Keep re-running after prompt or model changes to catch regressions."
              />
            ) : findings.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">No findings match your filters.</p>
            ) : (
              <div className="space-y-3">
                {findings.map((f) => (
                  <FindingCard key={f.test_id} finding={f} scanId={scanId} />
                ))}
              </div>
            )
          ) : allTests.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">No tests match your filters.</p>
          ) : (
            <Card className="overflow-hidden">
              <ul className="divide-y divide-white/[0.06]">
                {allTests.map((r) => (
                  <li key={r.test_id}>
                    <Link
                      href={`/test/${scanId}/findings/${encodeURIComponent(r.test_id)}`}
                      className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-white/[0.02] sm:px-5"
                    >
                      <ResultBadge result={r.result} className="w-20 justify-center" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-slate-200">{r.attack_pattern || r.test_id}</p>
                        <p className="truncate text-xs text-slate-500">
                          <span className="font-mono">{r.test_id}</span>
                          {r.category ? ` · ${categoryName(r.category)}` : ""} · {r.reason}
                        </p>
                      </div>
                      <SeverityBadge severity={r.severity} className="hidden sm:inline-flex" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this report?"
        description="The report and all of its findings will be permanently deleted."
        confirmLabel="Delete report"
        isLoading={deleting}
        onConfirm={doDelete}
        onClose={() => setConfirmDelete(false)}
      />
    </div>
  );
}

export function ResultsClient({ scanId }: { scanId: string }) {
  return (
    <RequireAuth>
      <Results scanId={scanId} />
    </RequireAuth>
  );
}
