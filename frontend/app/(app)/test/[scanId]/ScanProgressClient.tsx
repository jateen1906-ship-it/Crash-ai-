"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Ban, Clock, Loader2, RotateCcw, XCircle } from "lucide-react";
import * as api from "@/lib/api";
import { RequireAuth, useAuth } from "@/lib/auth";
import { agentDisplayName, categoryName } from "@/lib/constants";
import { formatDuration, secondsSince } from "@/lib/utils";
import type { ScanStatusResponse } from "@/types/api";
import { Alert } from "@/components/ui/Alert";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ProgressBar, Skeleton } from "@/components/ui/Feedback";
import { StatusBadge } from "@/components/ui/StatusBadges";

const BASE_INTERVAL = 1500;
const MAX_INTERVAL = 10000;

function useElapsed(since: string | null | undefined, active: boolean) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [active]);
  return since ? secondsSince(since) : 0;
}

function ScanProgress({ scanId }: { scanId: string }) {
  const router = useRouter();
  const { refresh } = useAuth();
  const [scan, setScan] = useState<ScanStatusResponse | null>(null);
  const [fatal, setFatal] = useState<{ message: string; status?: number } | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopped = useRef(false);

  useEffect(() => {
    stopped.current = false;
    let failures = 0;

    async function poll() {
      if (stopped.current) return;
      let delay = BASE_INTERVAL;
      try {
        const data = await api.getScanStatus(scanId);
        if (stopped.current) return;
        failures = 0;
        setReconnecting(false);
        setScan(data);
        if (data.status === "completed") {
          stopped.current = true;
          refresh();
          router.replace(`/test/${scanId}/results`);
          return;
        }
        if (data.status === "failed" || data.status === "cancelled") {
          stopped.current = true;
          refresh();
          return;
        }
        if (data.status === "queued") delay = 2500;
      } catch (err) {
        if (stopped.current) return;
        const status = err instanceof api.ApiClientError ? err.status : 0;
        if (status === 404 || status === 401 || status === 403) {
          stopped.current = true;
          setFatal({ message: api.errorMessage(err), status });
          return;
        }
        failures += 1;
        setReconnecting(failures >= 2);
        delay = Math.min(MAX_INTERVAL, BASE_INTERVAL * 2 ** failures);
      }
      // Poll less often when the tab is hidden.
      if (document.visibilityState === "hidden") delay = Math.max(delay, 8000);
      timer.current = setTimeout(poll, delay);
    }

    poll();
    const onVisible = () => {
      if (document.visibilityState === "visible" && !stopped.current) {
        if (timer.current) clearTimeout(timer.current);
        poll();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped.current = true;
      if (timer.current) clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [scanId, router, refresh]);

  const active = scan?.status === "queued" || scan?.status === "running";
  const elapsed = useElapsed(scan?.started_at || scan?.created_at, !!active);

  const doCancel = async () => {
    setCancelling(true);
    setCancelError(null);
    try {
      await api.cancelScan(scanId);
      setConfirmCancel(false);
      const data = await api.getScanStatus(scanId).catch(() => null);
      if (data) setScan(data);
      stopped.current = true;
      if (timer.current) clearTimeout(timer.current);
      refresh();
    } catch (err) {
      setCancelError(api.errorMessage(err, "Couldn't cancel the scan."));
      setConfirmCancel(false);
    } finally {
      setCancelling(false);
    }
  };

  if (fatal) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <Alert
          tone="error"
          title={fatal.status === 404 ? "Scan not found" : "Can't show this scan"}
          action={<ButtonLink href="/dashboard" variant="secondary" size="sm">Dashboard</ButtonLink>}
        >
          {fatal.status === 404 ? "This scan doesn't exist or belongs to another account." : fatal.message}
        </Alert>
      </div>
    );
  }

  if (!scan) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 py-6">
        <Skeleton className="h-8 w-60" />
        <Skeleton className="h-56" />
      </div>
    );
  }

  const progress = scan.progress;
  const percent = progress?.percent ?? 0;
  const target = agentDisplayName(scan.target_name) || (scan.target_type === "custom" ? "Custom agent" : scan.agent_id);

  return (
    <div className="mx-auto max-w-2xl space-y-6 py-2">
      <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Dashboard
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[2.25rem] leading-[1.08] tracking-[-0.01em] text-white">{target}</h1>
          <p className="mt-1 text-sm text-slate-400">
            {scan.scan_mode.charAt(0).toUpperCase() + scan.scan_mode.slice(1)} scan
            {scan.categories?.length ? ` · ${scan.categories.map(categoryName).join(", ")}` : " · All categories"}
          </p>
        </div>
        <StatusBadge status={scan.status} />
      </div>

      {reconnecting && active && (
        <Alert tone="warning">Connection to the server was interrupted. Retrying automatically…</Alert>
      )}
      {cancelError && <Alert tone="error">{cancelError}</Alert>}

      {active && (
        <Card className="p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <Loader2 className="h-5 w-5 animate-spin text-brand-300" />
            <p className="font-medium text-white">
              {scan.status === "queued"
                ? scan.queue_position && scan.queue_position > 1
                  ? `Waiting in queue (position ${scan.queue_position})`
                  : "Starting your scan…"
                : "Attacking your agent…"}
            </p>
          </div>

          <div className="mt-6">
            <div className="mb-2 flex items-baseline justify-between text-sm">
              <span className="text-slate-400">
                {progress && progress.total > 0 ? `${progress.completed} of ${progress.total} tests` : "Preparing tests"}
              </span>
              <span className="text-lg font-semibold tabular-nums text-white">{Math.round(percent)}%</span>
            </div>
            <ProgressBar value={percent} className="h-2.5" label="Scan progress" />
          </div>

          <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
            <div className="rounded-lg bg-white/[0.03] p-3">
              <dt className="flex items-center gap-1.5 text-slate-500">
                <Clock className="h-3.5 w-3.5" /> Elapsed
              </dt>
              <dd className="mt-1 tabular-nums text-slate-200">{formatDuration(elapsed)}</dd>
            </div>
            <div className="rounded-lg bg-white/[0.03] p-3">
              <dt className="text-slate-500">Current test</dt>
              <dd className="mt-1 truncate font-mono text-[13px] text-slate-200">{progress?.current_test || "—"}</dd>
            </div>
          </dl>

          <p className="mt-6 text-sm text-slate-500">
            You can leave this page. The scan keeps running and will appear on your dashboard when it&apos;s done.
          </p>

          <div className="mt-6 flex flex-wrap gap-2 border-t border-white/[0.06] pt-5">
            <Button variant="outline" onClick={() => setConfirmCancel(true)}>
              <Ban className="h-4 w-4" /> Cancel scan
            </Button>
            <ButtonLink href="/dashboard" variant="ghost">
              Back to dashboard
            </ButtonLink>
          </div>
        </Card>
      )}

      {scan.status === "failed" && (
        <Card className="p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-rose-400" />
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-white">The scan couldn&apos;t finish</h2>
              <p className="mt-1 break-words text-sm text-slate-400">
                {scan.error || "The scan stopped before it could finish."}
              </p>
              {scan.target_type === "custom" && (
                <p className="mt-3 text-sm text-slate-500">
                  Common causes: the endpoint is down or slow, credentials are wrong, or the response path doesn&apos;t match your API&apos;s
                  reply. Use <span className="text-slate-300">Test connection</span> on the new-scan page to check.
                </p>
              )}
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            <ButtonLink href={`/test?rerun=${scanId}`}>
              <RotateCcw className="h-4 w-4" /> Try again
            </ButtonLink>
            <ButtonLink href="/dashboard" variant="outline">
              Dashboard
            </ButtonLink>
          </div>
        </Card>
      )}

      {scan.status === "cancelled" && (
        <Card className="p-6 sm:p-8">
          <h2 className="text-lg font-semibold text-white">Scan cancelled</h2>
          <p className="mt-1 text-sm text-slate-400">This scan was stopped before it finished. No report was produced.</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <ButtonLink href={`/test?rerun=${scanId}`}>
              <RotateCcw className="h-4 w-4" /> Run again
            </ButtonLink>
            <ButtonLink href="/dashboard" variant="outline">
              Dashboard
            </ButtonLink>
          </div>
        </Card>
      )}

      {scan.status === "completed" && (
        <Card className="flex items-center gap-3 p-6">
          <Loader2 className="h-5 w-5 animate-spin text-brand-300" /> Opening your report…
        </Card>
      )}

      <ConfirmDialog
        open={confirmCancel}
        title="Cancel this scan?"
        description="The scan will stop and no report will be generated. Cancelled scans don't count toward your monthly usage."
        confirmLabel="Cancel scan"
        cancelLabel="Keep running"
        isLoading={cancelling}
        onConfirm={doCancel}
        onClose={() => setConfirmCancel(false)}
      />
    </div>
  );
}

export function ScanProgressClient({ scanId }: { scanId: string }) {
  return (
    <RequireAuth>
      <ScanProgress scanId={scanId} />
    </RequireAuth>
  );
}
