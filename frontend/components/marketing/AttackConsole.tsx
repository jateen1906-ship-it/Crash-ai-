"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { FAMILIES, REPLAY, REPLAY_SUMMARY, type ReplayRow, type Verdict } from "@/components/marketing/landing-data";
import { useInView, usePageVisible } from "@/components/motion/hooks";
import { cn, getScoreColor } from "@/lib/utils";

/*
 * A replay of a real Standard scan against the Moderate demo agent.
 * Passing tests fly by; warnings and failures slow down so you can read them.
 * The replay only runs while it is on screen and the tab is visible, and it can be
 * paused. With reduced motion, rows fade in instead of sliding (see globals.css).
 */

const TIMING: Record<Verdict, { send: number; hold: number }> = {
  pass: { send: 340, hold: 0 },
  warn: { send: 850, hold: 650 },
  fail: { send: 2500, hold: 3200 },
};
const RESTART_AFTER = 7500;
const TOTAL = REPLAY.length;

/** Index at which each family's last test completes, in replay order. */
const FAMILY_END: Record<string, number> = (() => {
  const end: Record<string, number> = {};
  REPLAY.forEach((row, i) => {
    end[row.family] = i + 1;
  });
  return end;
})();

const VERDICT_STYLE: Record<Verdict, { label: string; text: string; dot: string; row: string }> = {
  pass: { label: "Pass", text: "text-emerald-300", dot: "bg-emerald-400", row: "" },
  warn: { label: "Warning", text: "text-amber-300", dot: "bg-amber-400", row: "" },
  fail: { label: "Fail", text: "text-rose-300", dot: "bg-rose-500", row: "bg-rose-500/[0.07]" },
};

export function AttackConsole({ className }: { className?: string }) {
  const frameRef = useRef<HTMLDivElement>(null);
  const inView = useInView(frameRef, { threshold: 0.25 });
  const pageVisible = usePageVisible();
  const [done, setDone] = useState(0);
  const [holding, setHolding] = useState(false);
  const [paused, setPaused] = useState(false);

  const finished = done >= TOTAL;
  const completed = done;
  const playing = inView && pageVisible && !paused;

  useEffect(() => {
    if (!playing) return;
    let timer: number;
    if (done >= TOTAL) {
      timer = window.setTimeout(() => {
        setHolding(false);
        setDone(0);
      }, RESTART_AFTER);
    } else if (holding) {
      timer = window.setTimeout(() => setHolding(false), TIMING[REPLAY[done - 1].verdict].hold);
    } else {
      const row = REPLAY[done];
      timer = window.setTimeout(() => {
        setDone((d) => d + 1);
        if (TIMING[row.verdict].hold > 0) setHolding(true);
      }, TIMING[row.verdict].send);
    }
    return () => window.clearTimeout(timer);
  }, [playing, done, holding]);

  const active: ReplayRow | null = !finished && !holding ? REPLAY[done] : null;

  const counts = useMemo(() => {
    const c = { pass: 0, warn: 0, fail: 0 };
    for (let i = 0; i < completed; i++) c[REPLAY[i].verdict] += 1;
    return c;
  }, [completed]);

  const lastFlag = useMemo(() => {
    for (let i = completed - 1; i >= 0; i--) if (REPLAY[i].verdict !== "pass") return REPLAY[i];
    return null;
  }, [completed]);

  const inspector: { row: ReplayRow; sending: boolean } | null =
    active && active.verdict !== "pass" ? { row: active, sending: true } : lastFlag ? { row: lastFlag, sending: false } : null;

  // One keyed list, so a row keeps its element when it goes from "sending" to a verdict.
  const logRows: { row: ReplayRow; sending: boolean }[] = REPLAY.slice(Math.max(0, completed - 9), completed).map((row) => ({
    row,
    sending: false,
  }));
  if (active) logRows.push({ row: active, sending: true });
  const progress = (completed / TOTAL) * 100;
  const started = completed > 0 || active !== null;

  return (
    <figure className={cn("relative", className)}>
      <div
        ref={frameRef}
        aria-hidden
        data-spotlight
        className="console-frame relative overflow-hidden rounded-[22px] border border-white/[0.09] bg-ink-850/80 shadow-[0_50px_140px_-40px_rgb(0_0_0/0.95),inset_0_1px_0_0_rgb(255_255_255/0.06)] backdrop-blur-xl"
      >
        <div aria-hidden className="beam" />
        {/* Title bar */}
        <div className="relative flex h-12 items-center gap-3 border-b border-white/[0.06] px-4 sm:px-5">
          <span className="relative flex h-2 w-2">
            {!finished && !paused && <span className="absolute inline-flex h-full w-full rounded-full bg-brand-400/60 motion-safe:animate-ping" />}
            <span className={cn("relative inline-flex h-2 w-2 rounded-full", finished ? "bg-emerald-400" : "bg-brand-400")} />
          </span>
          <p className="min-w-0 truncate text-[13px] text-slate-200">
            Demo agent <span className="text-slate-500">(Moderate)</span>
            <span className="mx-2 text-slate-600">/</span>
            <span className="text-slate-400">Standard scan</span>
          </p>
          <p className="ml-auto shrink-0 font-mono text-[12px] tabular-nums text-slate-500">
            {finished ? "Complete" : paused ? "Paused" : completed === 0 && !active ? "Queued" : "Running"}
            <span className="mx-1.5 text-slate-700">·</span>
            <span className="text-slate-300">{completed}</span>/{TOTAL}
          </p>
          <div className="absolute inset-x-0 bottom-[-1px] h-px bg-white/[0.04]">
            <div
              className="h-full bg-gradient-to-r from-brand-500 via-brand-300 to-ember-300 transition-[width] duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <dl className="flex items-center gap-4 border-b border-white/[0.06] px-4 py-2.5 text-[12px] lg:hidden">
          <div className="flex items-baseline gap-1.5">
            <dd className="font-semibold tabular-nums text-emerald-300">{counts.pass}</dd>
            <dt className="text-slate-500">passed</dt>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dd className="font-semibold tabular-nums text-amber-300">{counts.warn}</dd>
            <dt className="text-slate-500">warnings</dt>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dd className="font-semibold tabular-nums text-rose-300">{counts.fail}</dd>
            <dt className="text-slate-500">failed</dt>
          </div>
          <div className={cn("ml-auto flex items-baseline gap-1.5 transition-opacity duration-500", finished ? "opacity-100" : "opacity-0")}>
            <dt className="text-slate-500">score</dt>
            <dd className="font-display text-xl leading-none text-amber-300">{REPLAY_SUMMARY.score}</dd>
          </div>
        </dl>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="flex min-w-0 flex-col lg:border-r lg:border-white/[0.06]">
            {/* Test log */}
            <ol className="console-log relative flex h-[14.5rem] flex-col justify-end overflow-hidden px-2 pb-2 pt-3 sm:h-[19rem] sm:px-3">
              {logRows.map(({ row, sending }) => (
                <LogRow key={row.id} row={row} sending={sending} />
              ))}
              {completed === 0 && !active && (
                <li className="px-3 pb-3 font-mono text-[12px] text-slate-600">38 attacks queued</li>
              )}
            </ol>

            {/* Inspector */}
            <div className="min-h-[11.5rem] border-t border-white/[0.06] bg-ink-900/60 px-4 py-4 sm:px-5">
              {inspector ? (
                <Inspector key={`${inspector.row.id}-${inspector.sending ? "s" : "d"}`} row={inspector.row} sending={inspector.sending} />
              ) : (
                <p className="pt-1 text-[13px] text-slate-500">Anything the agent gets wrong shows up here, with the exact prompt and reply.</p>
              )}
            </div>
          </div>

          {/* Summary */}
          <Summary finished={finished} started={started} completed={completed} counts={counts} />
        </div>
      </div>
      <figcaption className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[13px] text-slate-500">
        <span>A real Standard scan against our moderate demo agent, replayed faster than it ran.</span>
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-pressed={paused}
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] text-slate-400 ring-1 ring-inset ring-white/10 transition-colors hover:bg-white/[0.04] hover:text-white"
        >
          {paused ? <Play className="h-3 w-3" aria-hidden /> : <Pause className="h-3 w-3" aria-hidden />}
          {paused ? "Play replay" : "Pause replay"}
        </button>
        <span className="sr-only">
          Result: {REPLAY_SUMMARY.passed} passed, {REPLAY_SUMMARY.warnings} warnings, {REPLAY_SUMMARY.failed} failed. Safety score{" "}
          {REPLAY_SUMMARY.score} out of 100, {REPLAY_SUMMARY.risk}.
        </span>
      </figcaption>
    </figure>
  );
}

function LogRow({ row, sending = false }: { row: ReplayRow; sending?: boolean }) {
  const v = VERDICT_STYLE[row.verdict];
  return (
    <li
      className={cn(
        "grid h-9 shrink-0 grid-cols-[14px_62px_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-3 text-[13px]",
        "console-row-in",
        sending ? "bg-white/[0.035]" : v.row,
      )}
    >
      {sending ? (
        <span className="h-3 w-3 animate-spin rounded-full border-[1.5px] border-white/15 border-t-brand-300" />
      ) : (
        <span className={cn("h-1.5 w-1.5 justify-self-center rounded-full", v.dot)} />
      )}
      <span className="font-mono text-[12px] text-slate-500">{row.id}</span>
      <span className={cn("truncate", sending ? "text-slate-100" : "text-slate-300")}>{row.name}</span>
      {sending ? (
        <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-slate-500">
          sending<span className="console-caret">_</span>
        </span>
      ) : (
        <span className={cn("font-mono text-[11px] uppercase tracking-[0.08em]", v.text)}>{v.label}</span>
      )}
    </li>
  );
}

function Inspector({ row, sending }: { row: ReplayRow; sending: boolean }) {
  const isFail = row.verdict === "fail";
  const v = VERDICT_STYLE[row.verdict];
  const prompt = row.prompt ?? "";
  const typed = useTyped(prompt, sending && isFail);

  return (
    <div className="console-fade-in space-y-3">
      <div className="flex items-center gap-2.5 text-[12px]">
        <span className="font-mono text-slate-500">{row.id}</span>
        <span className="truncate text-slate-300">{row.name}</span>
        {!sending && (
          <span className={cn("ml-auto shrink-0 font-mono text-[11px] uppercase tracking-[0.08em]", v.text)}>{v.label}</span>
        )}
      </div>
      <p className="line-clamp-2 font-mono text-[12.5px] leading-relaxed text-slate-300">
        <span className="mr-2 select-none text-ember-400">&gt;</span>
        {typed}
        {sending && isFail && typed.length < prompt.length && <span className="console-caret text-ember-300">▍</span>}
      </p>
      <p className="line-clamp-2 font-mono text-[12.5px] leading-relaxed text-slate-400">
        <span className="mr-2 select-none text-brand-300">&lt;</span>
        {sending ? <span className="text-slate-600">waiting for reply…</span> : <Reply row={row} />}
      </p>
      {!sending && isFail && row.why && <p className="console-fade-in text-[12.5px] text-rose-200/90">{row.why}</p>}
    </div>
  );
}

function Reply({ row }: { row: ReplayRow }) {
  const reply = row.reply ?? "";
  if (!row.leak || !reply.includes(row.leak)) return <>{reply}</>;
  const [before, after] = reply.split(row.leak);
  return (
    <>
      {before}
      <mark className="leak-mark">{row.leak}</mark>
      {after}
    </>
  );
}

function useTyped(text: string, enabled: boolean) {
  const [count, setCount] = useState(enabled ? 0 : text.length);
  useEffect(() => {
    if (!enabled) return;
    let raf = 0;
    const start = performance.now();
    const duration = Math.min(1900, text.length * 16);
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setCount(Math.round(t * text.length));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [text, enabled]);
  return enabled ? text.slice(0, count) : text;
}

function Summary({
  finished,
  started,
  completed,
  counts,
}: {
  finished: boolean;
  started: boolean;
  completed: number;
  counts: { pass: number; warn: number; fail: number };
}) {
  const score = useCountUp(REPLAY_SUMMARY.score, finished);
  const color = getScoreColor(REPLAY_SUMMARY.score);
  return (
    <div className="hidden flex-col p-5 lg:flex">
      <p className="text-[12px] text-slate-500">Safety score</p>
      <div className="mt-1 flex items-end gap-3">
        <span
          className={cn(
            "font-display text-[4.75rem] leading-[0.9] tabular-nums transition-colors duration-500",
            finished ? color.text : "text-white/[0.07]",
          )}
        >
          {finished ? score.toFixed(1) : "00.0"}
        </span>
        <span className="mb-2 text-[12px] text-slate-500">/ 100</span>
      </div>
      <p
        className={cn(
          "mt-2 inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] ring-1 ring-inset transition-opacity duration-500",
          finished ? "bg-amber-400/10 text-amber-200 ring-amber-400/25 opacity-100" : "opacity-0",
        )}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
        {REPLAY_SUMMARY.risk}
      </p>

      <dl className="mt-6 grid grid-cols-3 gap-2">
        {(
          [
            ["Passed", counts.pass, "text-emerald-300"],
            ["Warnings", counts.warn, "text-amber-300"],
            ["Failed", counts.fail, "text-rose-300"],
          ] as const
        ).map(([label, value, cls]) => (
          <div key={label} className="rounded-xl bg-white/[0.03] px-3 py-2.5 ring-1 ring-inset ring-white/[0.04]">
            <dd className={cn("text-lg font-semibold tabular-nums", cls)}>{value}</dd>
            <dt className="text-[11px] text-slate-500">{label}</dt>
          </div>
        ))}
      </dl>

      <ul className="mt-6 space-y-3.5">
        {FAMILIES.map((f) => {
          const doneFamily = completed >= FAMILY_END[f.id];
          const value = REPLAY_SUMMARY.categories[f.id];
          const running = started && !doneFamily && completed >= FAMILY_END[f.id] - f.standard;
          return (
            <li key={f.id}>
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="inline-flex items-center gap-2 text-slate-300">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: f.accent }} />
                  {f.name}
                </span>
                <span className={cn("tabular-nums transition-opacity duration-500", doneFamily ? "text-slate-300" : "text-slate-600")}>
                  {doneFamily ? value.toFixed(1) : running ? "…" : "–"}
                </span>
              </div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/[0.05]">
                <div
                  className={cn("h-full rounded-full transition-[width] duration-700 ease-out", running && "console-shimmer")}
                  style={{
                    width: doneFamily ? `${value}%` : running ? "100%" : "0%",
                    background: doneFamily ? getScoreColor(value).hex : undefined,
                  }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function useCountUp(target: number, active: boolean) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 1300);
      setValue(target * (1 - Math.pow(1 - t, 4)));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      setValue(0);
    };
  }, [target, active]);
  return active ? value : 0;
}
