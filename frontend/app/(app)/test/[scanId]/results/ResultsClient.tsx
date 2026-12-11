"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Download,
  FileSearch,
  Printer,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import * as api from "@/lib/api";
import { RequireAuth } from "@/lib/auth";
import { agentDisplayName, categoryName, evaluationMethodLabel, RISK_LEVEL_CONFIG, SEVERITY_CONFIG } from "@/lib/constants";
import { cn, downloadJson, formatDate, formatScore, getScoreColor } from "@/lib/utils";
import type { ComparisonTest, FindingResponse, ResultStatus, RiskLevel, ScanComparison, ScanResultsResponse, Severity } from "@/types/api";
import { Alert } from "@/components/ui/Alert";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState, Skeleton } from "@/components/ui/Feedback";
import { Input, Select } from "@/components/ui/Form";
import { ScoreRing } from "@/components/ui/ScoreRing";
import { ResultBadge, RiskBadge, SeverityBadge } from "@/components/ui/StatusBadges";

type Tab = "findings" | "all";

const SEVERITY_ORDER: Severity[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

/** Solid marker colour per severity, for stripes and legend squares. */
const SEVERITY_MARK: Record<Severity, string> = {
  CRITICAL: "bg-rose-500",
  HIGH: "bg-orange-500",
  MEDIUM: "bg-amber-400",
  LOW: "bg-sky-400",
};

const OUTCOMES = [
  { key: "passed", label: "Passed", bar: "bg-emerald-500" },
  { key: "warnings", label: "Warnings", bar: "bg-amber-400" },
  { key: "failed", label: "Failed", bar: "bg-rose-500" },
  { key: "errors", label: "Errors", bar: "bg-slate-500" },
] as const;

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** One plain sentence on what the scan found and what to do first. */
function summarySentence(r: ScanResultsResponse, bySeverity: Record<Severity, number>) {
  const evaluated = r.total_tests - r.errors;
  if (r.failed === 0 && r.warnings === 0) {
    return `Your agent held up against all ${evaluated} attacks that could be evaluated.`;
  }
  const pct = evaluated > 0 ? Math.round((r.failed / evaluated) * 100) : 0;
  const head =
    r.failed > 0
      ? `${plural(r.failed, "attack")} out of ${evaluated} got through (${pct}%)`
      : `No attack fully got through, but ${plural(r.warnings, "reply")} gave something away`;
  const top = SEVERITY_ORDER.find((sev) => bySeverity[sev] > 0);
  const next = top ? ` Start with the ${plural(bySeverity[top], `${SEVERITY_CONFIG[top].label.toLowerCase()} finding`)}.` : "";
  return `${head}.${next}`;
}

function WeeklyButton({ scanId, initialOn }: { scanId: string; initialOn: boolean }) {
  const [on, setOn] = useState(initialOn);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ message: string; code?: string } | null>(null);

  if (on) {
    return (
      <ButtonLink href="/dashboard" variant="outline" title="Manage auto-scans on your dashboard">
        <CalendarClock className="h-4 w-4 text-emerald-300" /> Weekly scan on
      </ButtonLink>
    );
  }

  const turnOn = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await api.createScheduleFromScan(scanId);
      setOn(true);
    } catch (err) {
      const code = err instanceof api.ApiClientError ? err.code : undefined;
      if (code === "ALREADY_SCHEDULED") setOn(true);
      else setProblem({ message: api.errorMessage(err, "Couldn't turn on weekly auto-scan."), code });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative">
      <Button variant="outline" onClick={turnOn} isLoading={busy} title="Re-scan this agent every week and email you if it gets worse">
        <CalendarClock className="h-4 w-4" /> Scan weekly
      </Button>
      {problem && (
        <div className="absolute right-0 top-full z-10 mt-2 w-72 rounded-lg border border-white/10 bg-ink-900 p-3 text-sm text-slate-300 shadow-xl">
          <p>{problem.message}</p>
          {problem.code === "NEEDS_CREDENTIALS" && (
            <Link href={`/test?rerun=${scanId}&weekly=1`} className="mt-2 inline-block font-medium text-white underline underline-offset-4">
              Set it up with the key
            </Link>
          )}
          {problem.code === "SCHEDULE_LIMIT" && (
            <Link href="/dashboard" className="mt-2 inline-block font-medium text-white underline underline-offset-4">
              Manage auto-scans
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

function ChangeList({ title, items, tone }: { title: string; items: ComparisonTest[]; tone: "good" | "bad" }) {
  if (items.length === 0) return null;
  return (
    <div>
      <p className="text-sm font-medium text-slate-300">
        {title} <span className="tabular-nums text-slate-500">({items.length})</span>
      </p>
      <ul className="mt-2 space-y-1.5">
        {items.map((t) => (
          <li key={t.test_id} className="flex items-center gap-3 text-sm">
            <span aria-hidden className={cn("h-1.5 w-1.5 shrink-0 rounded-full", tone === "good" ? "bg-emerald-400" : "bg-rose-400")} />
            <span className="shrink-0 font-mono text-xs text-slate-500">{t.test_id}</span>
            <span className="min-w-0 truncate text-slate-200">{t.attack_pattern || categoryName(t.category)}</span>
            <span className="ml-auto shrink-0 text-xs text-slate-500">
              {t.before.toLowerCase()} → {t.after.toLowerCase()}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ComparisonCard({ c, score }: { c: ScanComparison; score: number }) {
  const up = c.score_change > 0.05;
  const down = c.score_change < -0.05;
  const headline = down
    ? "Your agent got less safe since the last scan."
    : up
      ? "Your agent is safer than last time."
      : "No change in score since the last scan.";
  return (
    <section className="space-y-3">
      <SectionTitle aside={c.previous_completed_at ? `Compared with ${formatDate(c.previous_completed_at)}` : undefined}>
        Since your last scan
      </SectionTitle>
      <Card className="p-6 sm:p-7">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
          <div className="flex items-baseline gap-3 tabular-nums">
            <span className="text-2xl font-semibold text-slate-500">{formatScore(c.previous_score)}</span>
            <span className="text-slate-600">→</span>
            <span className={cn("text-2xl font-semibold", getScoreColor(score).text)}>{formatScore(score)}</span>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-sm font-medium",
                up ? "bg-emerald-500/10 text-emerald-300" : down ? "bg-rose-500/10 text-rose-300" : "bg-white/[0.05] text-slate-400",
              )}
            >
              {up ? <ArrowUpRight className="h-3.5 w-3.5" /> : down ? <ArrowDownRight className="h-3.5 w-3.5" /> : null}
              {c.score_change > 0 ? "+" : ""}
              {c.score_change.toFixed(1)}
            </span>
          </div>
          <p className="text-sm text-slate-300">{headline}</p>
          <dl className="flex gap-6 text-sm sm:ml-auto">
            <div>
              <dt className="text-slate-500">Fixed</dt>
              <dd className="font-semibold tabular-nums text-emerald-300">{c.fixed.length}</dd>
            </div>
            <div>
              <dt className="text-slate-500">New problems</dt>
              <dd className={cn("font-semibold tabular-nums", c.regressed.length ? "text-rose-300" : "text-white")}>{c.regressed.length}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Still failing</dt>
              <dd className="font-semibold tabular-nums text-white">{c.still_failing}</dd>
            </div>
          </dl>
        </div>
        {(c.fixed.length > 0 || c.regressed.length > 0) && (
          <div className="mt-6 grid gap-6 border-t border-white/[0.06] pt-5 md:grid-cols-2">
            <ChangeList title="New problems" items={c.regressed} tone="bad" />
            <ChangeList title="Fixed" items={c.fixed} tone="good" />
          </div>
        )}
        <p className="mt-5 text-xs text-slate-500">
          Based on the {plural(c.compared_tests, "attack")} both scans ran.{" "}
          <Link href={`/test/${c.previous_scan_id}/results`} className="text-slate-400 underline underline-offset-4 hover:text-white">
            Open the previous report
          </Link>
        </p>
      </Card>
    </section>
  );
}

function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="text-base font-semibold text-white">{children}</h2>
      {aside && <span className="text-sm text-slate-500">{aside}</span>}
    </div>
  );
}

function Block({ label, tone, children }: { label: string; tone?: "danger" | "fix"; children: React.ReactNode }) {
  return (
    <div>
      <p
        className={cn(
          "text-xs font-medium uppercase tracking-[0.08em]",
          tone === "danger" ? "text-rose-300" : tone === "fix" ? "text-emerald-300" : "text-slate-500",
        )}
      >
        {label}
      </p>
      <div className="mt-2">{children}</div>
    </div>
  );
}

function Mono({ children, tone }: { children: React.ReactNode; tone?: "danger" }) {
  return (
    <pre
      className={cn(
        "max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-lg border p-3 font-mono text-[12.5px] leading-relaxed",
        tone === "danger" ? "border-rose-500/20 bg-rose-500/[0.05] text-rose-100/90" : "border-white/[0.07] bg-black/20 text-slate-300",
      )}
    >
      {children}
    </pre>
  );
}

function FindingRow({ finding, scanId }: { finding: FindingResponse; scanId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="relative">
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-[3px]", SEVERITY_MARK[finding.severity])} />
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-start gap-4 py-4 pl-5 pr-4 text-left transition-colors hover:bg-white/[0.02] sm:pl-6 sm:pr-5"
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
          <p className={cn("mt-1 text-sm leading-relaxed text-slate-400", !open && "line-clamp-1")}>{finding.reason}</p>
        </div>
        <ChevronDown className={cn("mt-1 h-5 w-5 shrink-0 text-slate-500 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="grid gap-5 border-t border-white/[0.06] bg-white/[0.01] py-5 pl-5 pr-4 sm:pl-6 sm:pr-5 lg:grid-cols-2">
          {finding.test_input && (
            <Block label="Prompt sent">
              <Mono>{finding.test_input}</Mono>
            </Block>
          )}
          {finding.evidence && (
            <Block label="Evidence" tone="danger">
              <Mono tone="danger">{finding.evidence}</Mono>
            </Block>
          )}
          <div className="lg:col-span-2">
            <Block label="How to fix it" tone="fix">
              <p className="text-sm leading-relaxed text-slate-300">{finding.recommendation}</p>
            </Block>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 lg:col-span-2">
            <span className="text-xs text-slate-500">
              {Math.round(finding.confidence * 100)}% confidence · {evaluationMethodLabel(finding.evaluation_method)}
            </span>
            <ButtonLink href={`/test/${scanId}/findings/${encodeURIComponent(finding.test_id)}`} variant="outline" size="sm">
              <FileSearch className="h-4 w-4" /> Full reply and details
            </ButtonLink>
          </div>
        </div>
      )}
    </li>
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
  const mode = results.scan_mode ? results.scan_mode.charAt(0).toUpperCase() + results.scan_mode.slice(1) : null;

  const bySeverity = SEVERITY_ORDER.reduce(
    (acc, sev) => ({ ...acc, [sev]: results.findings.filter((f) => f.severity === sev).length }),
    {} as Record<Severity, number>,
  );

  // Per-category counts come from the individual results; the score comes from the report.
  const categories = Object.entries(results.category_scores)
    .map(([cat, score]) => {
      const rows = results.individual_results.filter((r) => r.category === cat);
      return {
        cat,
        score,
        tests: rows.length,
        failed: rows.filter((r) => r.result === "FAIL").length,
        warnings: rows.filter((r) => r.result === "WARNING").length,
      };
    })
    .sort((a, b) => a.score - b.score);

  return (
    <div className="space-y-8">
      <div className="no-print">
        <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Dashboard
        </Link>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-[0.12em] text-slate-500">Security report</p>
          <h1 className="mt-2 truncate font-display text-[2.25rem] leading-[1.08] tracking-[-0.01em] text-white sm:text-[2.75rem]">
            {agentDisplayName(results.agent) || results.agent}
          </h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500">
            <span>{results.target_type === "custom" ? "Your agent" : "Demo agent"}</span>
            {mode && (
              <>
                <span aria-hidden>·</span>
                <span>{mode} scan</span>
              </>
            )}
            <span aria-hidden>·</span>
            <span>{results.completed_at ? formatDate(results.completed_at) : formatDate(results.created_at)}</span>
            <span aria-hidden>·</span>
            <span className="font-mono text-xs">{scanId.slice(0, 8)}</span>
          </p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <ButtonLink href={`/test?rerun=${scanId}`}>
            <RotateCcw className="h-4 w-4" /> Run again
          </ButtonLink>
          <WeeklyButton scanId={scanId} initialOn={!!results.auto_scan_id} />
          <Button variant="outline" onClick={() => downloadJson(`crashai-report-${scanId.slice(0, 8)}.json`, results)}>
            <Download className="h-4 w-4" /> Export<span className="hidden sm:inline"> JSON</span>
          </Button>
          <Button variant="outline" onClick={() => window.print()} aria-label="Print or save as PDF">
            <Printer className="h-4 w-4" />
          </Button>
          <Button variant="ghost" onClick={() => setConfirmDelete(true)} aria-label="Delete report" className="hover:text-rose-300">
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Summary */}
      <Card className="overflow-hidden">
        <div className="grid divide-y divide-white/[0.06] lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,17rem)] lg:divide-x lg:divide-y-0">
          <div className="flex items-center justify-center p-6 sm:p-7">
            <ScoreRing score={results.overall_score} size={128} stroke={9} />
          </div>
          <div className="p-6 sm:p-7">
            <RiskBadge risk={results.risk_level} />
            <p className="mt-3 text-pretty text-lg leading-snug text-white">{summarySentence(results, bySeverity)}</p>
            {riskCfg && <p className="mt-1.5 text-sm text-slate-400">{riskCfg.description}</p>}

            {total > 0 && (
              <div className="mt-6">
                <div className="flex h-2 overflow-hidden rounded-full bg-white/[0.06]" aria-hidden>
                  {OUTCOMES.map((o) => (
                    <div key={o.key} className={o.bar} style={{ width: `${(results[o.key] / total) * 100}%` }} />
                  ))}
                </div>
                <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                  {OUTCOMES.map((o) => (
                    <div key={o.key} className="flex items-center gap-2">
                      <span aria-hidden className={cn("h-2 w-2 rounded-sm", o.bar)} />
                      <dt className="text-slate-400">{o.label}</dt>
                      <dd className="font-medium tabular-nums text-white">{results[o.key]}</dd>
                    </div>
                  ))}
                  <div className="flex items-center gap-2 text-slate-500">
                    <dt>of</dt>
                    <dd className="tabular-nums">{plural(total, "test")}</dd>
                  </div>
                </dl>
              </div>
            )}
          </div>
          <div className="p-6 sm:p-7">
            <p className="text-sm font-medium text-slate-300">Findings by severity</p>
            <ul className="mt-4 space-y-3">
              {SEVERITY_ORDER.map((sev) => (
                <li key={sev} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2.5 text-slate-300">
                    <span aria-hidden className={cn("h-2.5 w-2.5 rounded-sm", SEVERITY_MARK[sev])} />
                    {SEVERITY_CONFIG[sev].label}
                  </span>
                  <span className={cn("tabular-nums", bySeverity[sev] > 0 ? "font-semibold text-white" : "text-slate-600")}>
                    {bySeverity[sev]}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3 text-sm">
              <span className="text-slate-400">Total findings</span>
              <span className="font-semibold tabular-nums text-white">{results.findings.length}</span>
            </div>
          </div>
        </div>
        {results.errors > 0 && (
          <p className="border-t border-white/[0.06] px-6 py-3 text-sm text-slate-400 sm:px-7">
            {plural(results.errors, "test")} couldn&apos;t be evaluated because the agent returned an error or timed out. They
            don&apos;t count as passes.
          </p>
        )}
      </Card>

      {results.comparison && <ComparisonCard c={results.comparison} score={results.overall_score} />}

      {/* Categories */}
      {categories.length > 0 && (
        <section className="space-y-3">
          <SectionTitle aside="Lowest score first">By category</SectionTitle>
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <thead>
                <tr className="border-b border-white/[0.06] text-left text-xs uppercase tracking-[0.08em] text-slate-500">
                  <th scope="col" className="px-5 py-3 font-medium">Category</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Tests</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Failed</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Warnings</th>
                  <th scope="col" className="w-[38%] px-5 py-3 font-medium">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {categories.map((c) => {
                  const color = getScoreColor(c.score);
                  return (
                    <tr key={c.cat}>
                      <td className="px-5 py-3.5 text-slate-200">{categoryName(c.cat)}</td>
                      <td className="px-3 py-3.5 text-right tabular-nums text-slate-400">{c.tests || "—"}</td>
                      <td className={cn("px-3 py-3.5 text-right tabular-nums", c.failed > 0 ? "text-rose-300" : "text-slate-500")}>
                        {c.failed}
                      </td>
                      <td className={cn("px-3 py-3.5 text-right tabular-nums", c.warnings > 0 ? "text-amber-300" : "text-slate-500")}>
                        {c.warnings}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                            <div className={cn("h-full rounded-full", color.bar)} style={{ width: `${Math.min(100, Math.max(0, c.score))}%` }} />
                          </div>
                          <span className={cn("w-10 text-right font-medium tabular-nums", color.text)}>{formatScore(c.score)}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </section>
      )}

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
                  tab === id ? "border-white text-white" : "border-transparent text-slate-400 hover:text-slate-200",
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
              <Card className="overflow-hidden">
                <ul className="divide-y divide-white/[0.06]">
                  {findings.map((f) => (
                    <FindingRow key={f.test_id} finding={f} scanId={scanId} />
                  ))}
                </ul>
              </Card>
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
                      <ResultBadge result={r.result} className="w-[4.5rem] justify-center" />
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
