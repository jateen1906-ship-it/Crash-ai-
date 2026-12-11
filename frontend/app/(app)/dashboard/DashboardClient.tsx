"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, BarChart3, CheckCircle2, ChevronRight, Plus, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import * as api from "@/lib/api";
import { RequireAuth, useAuth } from "@/lib/auth";
import type { ScanListResponse, ScanStatus, ScanSummary } from "@/types/api";
import { agentDisplayName, categoryName } from "@/lib/constants";
import { cn, formatScore, getScoreColor, timeAgo } from "@/lib/utils";
import { Alert } from "@/components/ui/Alert";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState, PageHeader, ProgressBar, Skeleton } from "@/components/ui/Feedback";
import { Select } from "@/components/ui/Form";
import { RiskBadge, StatusBadge } from "@/components/ui/StatusBadges";
import { UsageCard } from "@/components/app/UsageCard";
import { GradientText } from "@/components/ui/GradientText";
import { CountUp } from "@/components/motion/Interactive";

const PAGE_SIZE = 20;
const ACTIVE: ScanStatus[] = ["queued", "running"];

function scanHref(scan: ScanSummary) {
  if (scan.status === "completed") return `/test/${scan.scan_id}/results`;
  return `/test/${scan.scan_id}`;
}

function modeLabel(mode: string) {
  return mode.charAt(0).toUpperCase() + mode.slice(1);
}

function StatCard({
  icon,
  label,
  value,
  tone,
  edge,
  note,
  delay = 0,
  className,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  /** Card colour: icon tile and corner light. */
  tone: string;
  /** Second colour of the top edge. */
  edge: string;
  /** A short line under the number. */
  note?: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <Card
      data-reveal
      data-spotlight
      className={cn("group relative flex flex-col overflow-hidden p-5", className)}
      style={{ "--tone": tone, "--edge-a": tone, "--edge-b": edge, "--d": `${delay}ms` } as React.CSSProperties}
    >
      <div aria-hidden className="tone-glow" />
      <div aria-hidden className="edge-line" />
      <div className="relative flex items-center gap-2.5 text-sm text-slate-400">
        <span className="tone-tile flex h-8 w-8 items-center justify-center rounded-lg">{icon}</span>
        {label}
      </div>
      <div className="relative mt-4 font-display text-[2.4rem] leading-none tabular-nums text-white">{value}</div>
      {note && <p className="relative mt-auto pt-3 text-xs text-slate-500">{note}</p>}
    </Card>
  );
}

function completedNote(total?: number, completed?: number) {
  if (!total || completed === undefined) return "Finished with a report";
  return `${Math.round((completed / total) * 100)}% of all scans`;
}

function statValue(n: number | null | undefined) {
  return typeof n === "number" ? <CountUp value={n} duration={1100} /> : "—";
}

function ScanRow({ scan, onDelete }: { scan: ScanSummary; onDelete: (scan: ScanSummary) => void }) {
  const router = useRouter();
  const href = scanHref(scan);
  const active = ACTIVE.includes(scan.status);
  const score = scan.overall_score;
  const target = agentDisplayName(scan.target_name) || (scan.target_type === "custom" ? "Custom agent" : scan.agent_id);
  const cats = scan.categories?.length ? scan.categories.map(categoryName).join(", ") : "All categories";

  return (
    <li
      className="group relative flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-white/[0.025] sm:flex-row sm:items-center sm:gap-6 sm:px-5"
      style={{ "--tone": score !== null && score !== undefined ? getScoreColor(score).hex : active ? "#6f9bff" : "#64748b" } as React.CSSProperties}
    >
      <span aria-hidden className="row-accent" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={href} className="truncate font-medium text-white after:absolute after:inset-0 hover:underline">
            {target}
          </Link>
          <StatusBadge status={scan.status} />
          {scan.target_type === "demo" && <span className="text-xs text-slate-500">Demo</span>}
        </div>
        <p className="mt-1 truncate text-sm text-slate-500">
          {modeLabel(scan.scan_mode)} scan · {cats} · {timeAgo(scan.created_at)}
        </p>
        {scan.status === "failed" && scan.error && <p className="mt-1 line-clamp-1 text-sm text-rose-300/80">{scan.error}</p>}
        {active && (
          <div className="mt-2 flex max-w-sm items-center gap-3">
            <ProgressBar value={scan.progress_percent} className="h-1.5" />
            <span className="text-xs tabular-nums text-slate-400">{Math.round(scan.progress_percent)}%</span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-4 sm:justify-end">
        {scan.status === "completed" && score !== null && score !== undefined && (
          <div className="flex items-center gap-3">
            <RiskBadge risk={scan.risk_level} className="hidden md:inline-flex" />
            <div className="text-right">
              <div className={cn("tone-text-glow font-display text-2xl leading-none tabular-nums", getScoreColor(score).text)}>{formatScore(score)}</div>
              <div className="mt-1 text-xs text-slate-500">
                {scan.failed ?? 0} failed / {scan.total_tests}
              </div>
            </div>
          </div>
        )}
        <div className="relative z-10 ml-auto flex items-center gap-1 sm:ml-0">
          {!active && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Delete scan of ${target}`}
              onClick={() => onDelete(scan)}
              className="text-slate-500 hover:text-rose-300"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
          <Button variant="ghost" size="sm" aria-label="Open" onClick={() => router.push(href)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </li>
  );
}

function Dashboard() {
  const { user, usage, refresh } = useAuth();
  const [data, setData] = useState<ScanListResponse | null>(null);
  const [items, setItems] = useState<ScanSummary[]>([]);
  const [filter, setFilter] = useState<ScanStatus | "">("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<ScanSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const itemsRef = useRef<ScanSummary[]>([]);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // Fetches the first page (or as many rows as are already shown). Only sets state
  // after the request resolves; callers flip `loading` on themselves when needed.
  const load = useCallback(
    async (opts: { silent?: boolean } = {}) => {
      try {
        const limit = Math.max(PAGE_SIZE, itemsRef.current.length);
        const res = await api.listScans({ limit, offset: 0, status: filter || undefined });
        setData(res);
        setItems(res.items);
        setError(null);
      } catch (err) {
        if (!opts.silent) setError(api.errorMessage(err, "Couldn't load your scans."));
      } finally {
        setLoading(false);
      }
    },
    [filter],
  );

  useEffect(() => {
    load();
  }, [load]);

  const changeFilter = (value: ScanStatus | "") => {
    itemsRef.current = [];
    setLoading(true);
    setFilter(value);
  };

  const retry = () => {
    setLoading(true);
    setError(null);
    load();
  };

  // Keep in-flight scans fresh.
  const hasActive = items.some((s) => ACTIVE.includes(s.status));
  useEffect(() => {
    if (!hasActive) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") {
        load({ silent: true });
      }
    }, 4000);
    return () => clearInterval(id);
  }, [hasActive, load]);

  // When active scans finish, usage numbers change.
  const prevActive = useRef(hasActive);
  useEffect(() => {
    if (prevActive.current && !hasActive) refresh();
    prevActive.current = hasActive;
  }, [hasActive, refresh]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const res = await api.listScans({ limit: PAGE_SIZE, offset: items.length, status: filter || undefined });
      setItems((prev) => {
        const seen = new Set(prev.map((s) => s.scan_id));
        return [...prev, ...res.items.filter((s) => !seen.has(s.scan_id))];
      });
      setData((prev) => (prev ? { ...prev, total: res.total } : res));
    } catch (err) {
      setError(api.errorMessage(err, "Couldn't load more scans."));
    } finally {
      setLoadingMore(false);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await api.deleteScan(toDelete.scan_id);
      setItems((prev) => prev.filter((s) => s.scan_id !== toDelete.scan_id));
      setData((prev) => (prev ? { ...prev, total: Math.max(0, prev.total - 1) } : prev));
      setToDelete(null);
      load({ silent: true });
    } catch (err) {
      setError(api.errorMessage(err, "Couldn't delete the scan."));
      setToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const stats = data?.stats ?? {};
  const firstName = user?.name?.split(" ")[0];
  const total = data?.total ?? 0;
  const noScansAtAll = !loading && !error && total === 0 && !filter;

  return (
    <div className="space-y-8">
      <PageHeader
        title={
          <>
            Your <GradientText tone="tide">scans</GradientText>
          </>
        }
        description={firstName ? `Signed in as ${firstName}. Results, history and this month's usage.` : "Results, history and this month's usage."}
        actions={
          <ButtonLink href="/test">
            <Plus className="h-4 w-4" /> New scan
          </ButtonLink>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {usage ? <UsageCard usage={usage} className="col-span-2 lg:col-span-1" /> : <Skeleton className="col-span-2 h-36 lg:col-span-1" />}
        <StatCard
          icon={<Activity className="h-4 w-4" />}
          label="Total scans"
          value={statValue(stats.total_scans)}
          tone="#6f9bff"
          edge="#c47bff"
          note="All time"
          delay={80}
        />
        <StatCard
          icon={<CheckCircle2 className="h-4 w-4" />}
          label="Completed"
          value={statValue(stats.completed_scans)}
          tone="#3fd6c6"
          edge="#6f9bff"
          note={completedNote(stats.total_scans, stats.completed_scans)}
          delay={160}
        />
        <StatCard
          icon={<BarChart3 className="h-4 w-4" />}
          label="Average score"
          tone="#c47bff"
          edge="#ff5d8f"
          note="Across completed scans, out of 100"
          className="col-span-2 lg:col-span-1"
          delay={240}
          value={
            stats.average_score !== null && stats.average_score !== undefined ? (
              <span className={cn("tone-text-glow", getScoreColor(stats.average_score).text)}>{formatScore(stats.average_score)}</span>
            ) : (
              "—"
            )
          }
        />
      </div>

      {error && (
        <Alert
          tone="error"
          action={
            <Button variant="secondary" size="sm" onClick={retry}>
              <RefreshCw className="h-4 w-4" /> Retry
            </Button>
          }
        >
          {error}
        </Alert>
      )}

      {noScansAtAll ? (
        <EmptyState
          icon={<ShieldCheck className="h-6 w-6 text-[#ffb08a]" />}
          title="Run your first scan"
          description="Try a built-in demo agent to see what a report looks like, or connect your own agent's HTTPS endpoint."
          action={
            <ButtonLink href="/test">
              <Plus className="h-4 w-4" /> Start a scan
            </ButtonLink>
          }
        />
      ) : (
        <Card data-reveal className="relative overflow-hidden" style={{ "--d": "200ms" } as React.CSSProperties}>
          <div aria-hidden className="dusk-line absolute inset-x-0 top-0" />
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3 sm:px-5">
            <h2 className="font-semibold text-white">
              Scan history {total > 0 && <span className="font-normal text-slate-500">({total})</span>}
            </h2>
            <div className="flex items-center gap-2">
              <label htmlFor="status-filter" className="sr-only">
                Filter by status
              </label>
              <Select
                id="status-filter"
                value={filter}
                onChange={(e) => changeFilter(e.target.value as ScanStatus | "")}
                className="h-9 w-40"
              >
                <option value="">All scans</option>
                <option value="completed">Completed</option>
                <option value="running">Running</option>
                <option value="queued">Queued</option>
                <option value="failed">Failed</option>
                <option value="cancelled">Cancelled</option>
              </Select>
            </div>
          </div>

          {loading ? (
            <div className="space-y-3 p-5">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-slate-500">No scans match this filter.</p>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {items.map((scan) => (
                <ScanRow key={scan.scan_id} scan={scan} onDelete={setToDelete} />
              ))}
            </ul>
          )}

          {!loading && items.length < total && (
            <div className="border-t border-white/[0.06] p-3 text-center">
              <Button variant="ghost" size="sm" onClick={loadMore} isLoading={loadingMore}>
                Load more
              </Button>
            </div>
          )}
        </Card>
      )}

      <ConfirmDialog
        open={!!toDelete}
        title="Delete this scan?"
        description="The report and all of its findings will be permanently deleted. This doesn't give back used scans."
        confirmLabel="Delete scan"
        isLoading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}

export function DashboardClient() {
  return (
    <RequireAuth>
      <Dashboard />
    </RequireAuth>
  );
}
