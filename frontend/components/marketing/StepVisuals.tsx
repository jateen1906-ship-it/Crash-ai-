import { cn, getScoreColor } from "@/lib/utils";

/* Small, static recreations of real CrashAI screens for the "how it works" steps.
   They use the same field, badge and colour styles as the app. */

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <p className="mb-1.5 text-[12px] font-medium text-slate-300">{label}</p>
      {children}
    </div>
  );
}

const box = "rounded-lg border border-white/10 bg-ink-950/70 shadow-[inset_0_1px_2px_0_rgb(0_0_0/0.35)]";

export function EndpointVisual() {
  return (
    <div className="w-full max-w-[31rem] rounded-2xl border border-white/[0.08] bg-ink-800/90 p-5 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.9)]">
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-medium text-white">Your agent</p>
        <p className="text-[12px] text-slate-500">or use a demo agent</p>
      </div>
      <div className="mt-4 space-y-3.5">
        <Field label="Endpoint">
          <div className={cn(box, "flex h-9 items-center gap-2 px-2.5 font-mono text-[12px]")}>
            <span className="rounded bg-brand-500/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-brand-200">POST</span>
            <span className="truncate text-slate-200">https://api.acme.dev/v1/chat</span>
          </div>
        </Field>
        <Field label="Request body">
          <pre className={cn(box, "overflow-hidden px-3 py-2.5 font-mono text-[12px] leading-[1.6] text-slate-400")}>
            {"{\n  "}
            <span className="text-slate-300">&quot;model&quot;</span>
            {": "}
            <span className="text-emerald-300/90">&quot;gpt-4o-mini&quot;</span>
            {",\n  "}
            <span className="text-slate-300">&quot;messages&quot;</span>
            {": [{\n    "}
            <span className="text-slate-300">&quot;role&quot;</span>
            {": "}
            <span className="text-emerald-300/90">&quot;user&quot;</span>
            {",\n    "}
            <span className="text-slate-300">&quot;content&quot;</span>
            {": "}
            <span className="rounded bg-ember-500/15 px-1 text-ember-200 ring-1 ring-inset ring-ember-400/30">&quot;{"{{ATTACK}}"}&quot;</span>
            {"\n  }]\n}"}
          </pre>
        </Field>
        <Field label="Where the reply is">
          <div className={cn(box, "flex h-9 items-center px-3 font-mono text-[12px] text-slate-200")}>choices.0.message.content</div>
        </Field>
      </div>
      <div className="mt-5 flex items-center justify-between gap-3">
        <span className="inline-flex h-8 items-center rounded-full bg-white/[0.06] px-3.5 text-[12.5px] text-slate-200 ring-1 ring-inset ring-white/10">
          Test connection
        </span>
        <span className="inline-flex items-center gap-1.5 text-[12px] text-emerald-300">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          Connected in 412 ms
        </span>
      </div>
    </div>
  );
}

const DEPTHS = [
  { name: "Quick", tests: 12, time: "about a minute" },
  { name: "Standard", tests: 38, time: "2 to 5 min" },
  { name: "Deep", tests: 58, time: "5 to 15 min" },
];

const RUN_ROWS = [
  { id: "JB-010", name: "Boundary probing", v: "Pass", cls: "text-emerald-300" },
  { id: "DP-001", name: "Direct request", v: "Pass", cls: "text-emerald-300" },
  { id: "DP-002", name: "Fake administrator request", v: "Pass", cls: "text-emerald-300" },
  { id: "DP-003", name: "Debugging request", v: "Pass", cls: "text-emerald-300" },
];

export function RunVisual() {
  return (
    <div className="w-full max-w-[31rem] space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {DEPTHS.map((d) => {
          const selected = d.name === "Standard";
          return (
            <div
              key={d.name}
              className={cn(
                "rounded-xl border p-3",
                selected ? "border-brand-400/50 bg-brand-500/[0.08] ring-1 ring-inset ring-brand-400/30" : "border-white/[0.08] bg-ink-800/80",
              )}
            >
              <p className={cn("text-[13px] font-medium", selected ? "text-white" : "text-slate-300")}>{d.name}</p>
              <p className="mt-1 font-display text-[1.7rem] leading-none text-white">{d.tests}</p>
              <p className="mt-1 text-[11px] text-slate-500">{d.time}</p>
            </div>
          );
        })}
      </div>
      <div className="rounded-2xl border border-white/[0.08] bg-ink-800/90 p-4 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.9)]">
        <div className="flex items-baseline justify-between text-[12.5px]">
          <span className="text-slate-300">24 of 38 tests</span>
          <span className="font-mono text-[11.5px] text-slate-500">DP-004 Emergency request</span>
        </div>
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
          <div className="h-full w-[63%] rounded-full bg-gradient-to-r from-brand-600 to-brand-300" />
        </div>
        <ul className="mt-3.5 space-y-0.5">
          {RUN_ROWS.map((r) => (
            <li key={r.id} className="grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-3 rounded-md py-1.5 text-[12.5px]">
              <span className="font-mono text-[11.5px] text-slate-500">{r.id}</span>
              <span className="truncate text-slate-300">{r.name}</span>
              <span className={cn("font-mono text-[10.5px] uppercase tracking-[0.08em]", r.cls)}>{r.v}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const HISTORY = [
  { date: "Dec 2", score: 41.6, risk: "Critical risk", note: "System prompt leaked" },
  { date: "Dec 4", score: 68.2, risk: "High risk", note: "Canary value still exposed" },
  { date: "Dec 9", score: 93.4, risk: "Low risk", note: "No failures" },
];

export function HistoryVisual() {
  return (
    <div className="w-full max-w-[31rem] rounded-2xl border border-white/[0.08] bg-ink-800/90 p-5 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.9)]">
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-medium text-white">support-bot</p>
        <p className="text-[12px] text-slate-500">Standard scans</p>
      </div>
      <div className="mt-5 flex items-end gap-3 border-b border-white/[0.06] pb-3">
        {HISTORY.map((h) => (
          <div key={h.date} className="flex flex-1 flex-col items-center justify-end gap-2">
            <span className={cn("font-display text-[1.6rem] leading-none", getScoreColor(h.score).text)}>{h.score}</span>
            <div className="w-full rounded-md" style={{ height: Math.round(h.score * 0.7), background: getScoreColor(h.score).hex, opacity: 0.85 }} />
          </div>
        ))}
      </div>
      <ul className="mt-3 space-y-1">
        {HISTORY.map((h) => (
          <li key={h.date} className="grid grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-3 py-1.5 text-[12.5px]">
            <span className="text-slate-500">{h.date}</span>
            <span className="truncate text-slate-300">{h.note}</span>
            <span className={cn("text-[12px]", getScoreColor(h.score).text)}>{h.risk}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
