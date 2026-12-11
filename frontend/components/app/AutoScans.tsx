"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BellRing, CalendarClock, Pause, Play, Plus, Trash2 } from "lucide-react";
import * as api from "@/lib/api";
import { agentDisplayName } from "@/lib/constants";
import { cn, formatScore, getScoreColor } from "@/lib/utils";
import type { ScheduleNotify, ScheduleResponse } from "@/types/api";
import { Alert } from "@/components/ui/Alert";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Skeleton } from "@/components/ui/Feedback";
import { Select } from "@/components/ui/Form";

/** "Custom AI Agent (Support bot)" -> "Support bot"; "DemoAgent (Weak)" -> "Demo (Weak)". */
export function scheduleName(s: Pick<ScheduleResponse, "target_name" | "agent_id">): string {
  const name = s.target_name || s.agent_id;
  const custom = name.match(/^Custom AI Agent \((.*)\)$/);
  return custom ? custom[1] : agentDisplayName(name);
}

function host(endpoint?: string | null): string | null {
  if (!endpoint) return null;
  try {
    return new URL(endpoint).host;
  } catch {
    return null;
  }
}

function day(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" }).format(date);
}

const STATUS_NOTE: Record<string, { text: string; tone: "warn" | "muted" }> = {
  skipped_quota: { text: "Skipped: no scans left this month. It runs again when your scans reset.", tone: "warn" },
  failed: { text: "Last run couldn't finish. Check the agent is online.", tone: "warn" },
  needs_credentials: { text: "Paused: the saved key couldn't be read. Turn it on again from a new scan.", tone: "warn" },
  waiting: { text: "Waiting for another scan to finish, retrying within the hour.", tone: "muted" },
  queued: { text: "Running now.", tone: "muted" },
};

function ScheduleRow({
  s,
  onChange,
  onDelete,
}: {
  s: ScheduleResponse;
  onChange: (id: string, changes: { enabled?: boolean; notify?: ScheduleNotify }) => Promise<void>;
  onDelete: (s: ScheduleResponse) => void;
}) {
  const [busy, setBusy] = useState(false);
  const run = async (changes: { enabled?: boolean; notify?: ScheduleNotify }) => {
    setBusy(true);
    try {
      await onChange(s.id, changes);
    } finally {
      setBusy(false);
    }
  };
  const note = s.last_status ? STATUS_NOTE[s.last_status] : undefined;
  const endpointHost = host(s.endpoint);

  return (
    <li className="flex flex-col gap-4 px-4 py-4 sm:px-5 lg:flex-row lg:items-center">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="truncate font-medium text-white">{scheduleName(s)}</span>
          {!s.enabled && (
            <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-slate-400">
              Paused
            </span>
          )}
        </div>
        <p className="mt-1 text-sm text-slate-400">
          {endpointHost ? <span className="font-mono text-xs text-slate-500">{endpointHost} · </span> : null}
          {s.scan_mode.charAt(0).toUpperCase() + s.scan_mode.slice(1)} scan every week
          {s.enabled ? (
            <>
              {" "}
              · next on <span className="text-slate-300">{day(s.next_run_at)}</span>
            </>
          ) : null}
        </p>
        {note && s.enabled && (
          <p className={cn("mt-1.5 text-xs", note.tone === "warn" ? "text-amber-300" : "text-slate-500")}>{note.text}</p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {typeof s.last_score === "number" && s.last_scan_id ? (
          <Link
            href={`/test/${s.last_scan_id}/results`}
            className="text-sm text-slate-400 hover:text-white"
            title="Open the latest report"
          >
            Last score{" "}
            <span className={cn("font-semibold tabular-nums", getScoreColor(s.last_score).text)}>{formatScore(s.last_score)}</span>
          </Link>
        ) : null}
        <label className="flex items-center gap-2 text-sm text-slate-400">
          <BellRing className="h-4 w-4 text-slate-500" aria-hidden />
          <span className="sr-only">Email me</span>
          <Select
            value={s.notify}
            disabled={busy}
            onChange={(e) => run({ notify: e.target.value as ScheduleNotify })}
            className="h-9 w-auto py-0 text-sm"
            aria-label={`Email alerts for ${scheduleName(s)}`}
          >
            <option value="changes">Email me only if it gets worse</option>
            <option value="always">Email me after every scan</option>
          </Select>
        </label>
        <Button
          variant="outline"
          size="sm"
          isLoading={busy}
          onClick={() => run({ enabled: !s.enabled })}
          aria-label={s.enabled ? `Pause auto-scan for ${scheduleName(s)}` : `Resume auto-scan for ${scheduleName(s)}`}
        >
          {s.enabled ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {s.enabled ? "Pause" : "Resume"}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onDelete(s)}
          aria-label={`Turn off auto-scan for ${scheduleName(s)}`}
          className="hover:text-rose-300"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </li>
  );
}

export function AutoScans() {
  const [items, setItems] = useState<ScheduleResponse[] | null>(null);
  const [limit, setLimit] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<ScheduleResponse | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.listSchedules();
      setItems(res.schedules);
      setLimit(res.limit);
      setError(null);
    } catch (err) {
      setError(api.errorMessage(err, "Couldn't load your auto-scans."));
      setItems((prev) => prev ?? []);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    load();
  }, [load]);

  const change = async (id: string, changes: { enabled?: boolean; notify?: ScheduleNotify }) => {
    try {
      const updated = await api.updateSchedule(id, changes);
      setItems((prev) => (prev ?? []).map((s) => (s.id === id ? updated : s)));
      setError(null);
    } catch (err) {
      setError(api.errorMessage(err, "Couldn't save that change."));
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await api.deleteSchedule(toDelete.id);
      setItems((prev) => (prev ?? []).filter((s) => s.id !== toDelete.id));
      setToDelete(null);
    } catch (err) {
      setError(api.errorMessage(err, "Couldn't turn off that auto-scan."));
    } finally {
      setDeleting(false);
    }
  };

  if (items === null) return <Skeleton className="h-28" />;

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <CalendarClock className="h-4 w-4 text-slate-500" aria-hidden />
          <h2 className="font-semibold text-white">Weekly auto-scans</h2>
          {limit > 0 && (
            <span className="text-sm tabular-nums text-slate-500">
              {items.length} of {limit}
            </span>
          )}
        </div>
        {items.length > 0 && items.length < limit && (
          <ButtonLink href="/test" variant="ghost" size="sm">
            <Plus className="h-4 w-4" /> Add an agent
          </ButtonLink>
        )}
      </div>

      {error && (
        <div className="px-4 pt-4 sm:px-5">
          <Alert tone="error">{error}</Alert>
        </div>
      )}

      {items.length === 0 ? (
        <div className="flex flex-col gap-3 px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="max-w-xl text-sm leading-relaxed text-slate-400">
            Agents change: a new prompt, model or tool can open a hole that was closed last week. Turn on auto-scan and we&apos;ll
            re-test your agent every week and email you if it gets less safe.
          </p>
          <ButtonLink href="/test" variant="secondary" size="sm" className="shrink-0">
            <Plus className="h-4 w-4" /> Set one up
          </ButtonLink>
        </div>
      ) : (
        <ul className="divide-y divide-white/[0.06]">
          {items.map((s) => (
            <ScheduleRow key={s.id} s={s} onChange={change} onDelete={setToDelete} />
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={!!toDelete}
        title="Turn off weekly auto-scan?"
        description={
          <>
            {toDelete ? scheduleName(toDelete) : "This agent"} won&apos;t be scanned automatically anymore, and any saved key for it is
            deleted. Past reports stay in your history.
          </>
        }
        confirmLabel="Turn off"
        isLoading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setToDelete(null)}
      />
    </Card>
  );
}
