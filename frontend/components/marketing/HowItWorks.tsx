"use client";

import React, { useEffect, useRef, useState } from "react";
import { EndpointVisual, HistoryVisual, RunVisual } from "@/components/marketing/StepVisuals";
import { useInView } from "@/components/motion/hooks";
import { cn } from "@/lib/utils";

const ACCENT = "#ff8a5c";
const STEP_GLOW = "radial-gradient(45% 50% at 40% 60%, rgb(255 110 70 / 0.16), transparent 72%)";

const STEPS: { title: string; label: string; body: React.ReactNode; visual: React.ReactNode }[] = [
  {
    title: "Point it at your agent",
    label: "New scan",
    body: (
      <>
        Paste the URL your app already calls and put <code className="rounded bg-ember-500/10 px-1 font-mono text-[0.9em] text-ember-200">{"{{ATTACK}}"}</code>{" "}
        where the user&apos;s message goes. Keys are encrypted while the scan runs and deleted when it ends. Only looking around? Pick
        one of the three demo agents instead.
      </>
    ),
    visual: <EndpointVisual />,
  },
  {
    title: "Pick a depth and let it run",
    label: "Scan running",
    body: (
      <>
        A quick scan sends 12 attacks and finishes in about a minute. Standard sends 38. Deep sends 58, adding multi-step and
        rephrased variations. You can watch it work through them one by one.
      </>
    ),
    visual: <RunVisual />,
  },
  {
    title: "Fix what slipped, then scan again",
    label: "Scan history",
    body: (
      <>
        Every failure comes with the prompt, the reply, the reason it failed and a suggested fix. Tighten your system prompt or
        guardrails, then scan again to see exactly what you fixed. Turn on weekly auto-scan and we&apos;ll email you if a later change
        makes it worse.
      </>
    ),
    visual: <HistoryVisual />,
  },
];

export function HowItWorks() {
  const listRef = useRef<HTMLOListElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);
  const [active, setActive] = useState(0);
  const near = useInView(listRef, { rootMargin: "20% 0px" });

  // The step crossing the middle of the viewport is the active one.
  useEffect(() => {
    const items = stepRefs.current.filter(Boolean) as HTMLLIElement[];
    if (!items.length || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.step));
        }
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    items.forEach((item) => io.observe(item));
    return () => io.disconnect();
  }, []);

  // Progress rail that fills as the steps scroll past.
  useEffect(() => {
    const list = listRef.current;
    const rail = railRef.current;
    if (!list || !rail || !near) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = list.getBoundingClientRect();
      const p = (window.innerHeight * 0.5 - rect.top) / rect.height;
      rail.style.transform = `scaleY(${Math.min(1, Math.max(0, p)).toFixed(4)})`;
    };
    update();
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [near]);

  return (
    <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-20">
      <div className="relative">
        {/* Rail */}
        <div aria-hidden className="absolute bottom-0 left-0 top-0 hidden w-px bg-white/[0.07] lg:block">
          <div
            ref={railRef}
            className="h-full w-full origin-top bg-gradient-to-b from-[#ff8a5c] to-[#ff8a5c]/30"
            style={{ transform: "scaleY(0)" }}
          />
        </div>

        <ol ref={listRef} className="space-y-16 lg:space-y-0">
          {STEPS.map((step, i) => (
            <li
              key={step.title}
              ref={(el) => {
                stepRefs.current[i] = el;
              }}
              data-step={i}
              className="lg:flex lg:min-h-[78vh] lg:items-center lg:pl-12"
            >
              <div
                className={cn(
                  "transition-opacity duration-500",
                  i === active ? "lg:opacity-100" : "lg:opacity-30",
                )}
              >
                <p className="font-mono text-[12px] text-slate-500">
                  <span className="transition-colors duration-500" style={i === active ? { color: ACCENT } : undefined}>
                    0{i + 1}
                  </span>
                  <span className="text-slate-700"> / 03</span>
                </p>
                <h3 className="mt-4 text-balance font-display text-[2.1rem] leading-[1.05] tracking-[-0.01em] text-white sm:text-[2.6rem]">
                  {step.title}
                </h3>
                <p className="mt-4 max-w-md text-pretty text-[16.5px] leading-relaxed text-slate-400">{step.body}</p>
              </div>
              {/* Inline visual on small screens */}
              <div className="relative mt-8 flex justify-center lg:hidden" data-reveal="scale">
                <div aria-hidden className="pointer-events-none absolute inset-0 blur-3xl" style={{ background: STEP_GLOW }} />
                <div className="relative w-full" aria-hidden>
                  {step.visual}
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>

      {/* Sticky visual on large screens */}
      <div aria-hidden className="hidden lg:block">
        <div className="sticky top-[max(6.5rem,calc(50vh-18rem))]">
          <div data-spotlight className="relative h-[33rem] overflow-hidden rounded-[28px] border border-white/[0.08] bg-ink-850/70 shadow-[inset_0_1px_0_0_rgb(255_255_255/0.05)]">
            <div className="bg-grid absolute inset-0 [mask-image:radial-gradient(75%_65%_at_50%_55%,#000,transparent)]" />
            {STEPS.map((step, i) => (
              <div
                key={step.title}
                className={cn(
                  "absolute inset-0 transition-opacity duration-700",
                  i === active ? "opacity-100" : "opacity-0",
                )}
                style={{ background: STEP_GLOW }}
              />
            ))}
            {STEPS.map((step, i) => (
              <div
                key={step.title}
                className={cn(
                  "absolute inset-0 flex items-center justify-center px-8 pb-6 pt-14 transition-[opacity,transform,filter] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]",
                  i === active ? "opacity-100" : "pointer-events-none opacity-0 motion-safe:blur-[6px]",
                  i < active && "motion-safe:-translate-y-6 motion-safe:scale-[0.97]",
                  i > active && "motion-safe:translate-y-6 motion-safe:scale-[0.97]",
                )}
              >
                {step.visual}
              </div>
            ))}
            <div className="absolute inset-x-6 top-5 flex items-center justify-between">
              <div className="flex gap-1.5">
                {STEPS.map((step, i) => (
                  <span
                    key={step.title}
                    className={cn("h-1 rounded-full transition-all duration-500", i === active ? "w-8" : "w-3 bg-white/15")}
                    style={i === active ? { background: ACCENT } : undefined}
                  />
                ))}
              </div>
              <p className="font-mono text-[11.5px] text-slate-500">{STEPS[active].label}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
