"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { FAMILY_BY_ID, TICKER_PROMPTS } from "@/components/marketing/landing-data";
import { usePageVisible, usePrefersReducedMotion } from "@/components/motion/hooks";

const TYPE_MS = 26;
const HOLD_MS = 2300;
const GAP_MS = 450;

/**
 * A single line above the headline that types out real prompts from the attack
 * library, one after another. With reduced motion the lines swap without typing.
 */
export function HeroIntercept() {
  const reduced = usePrefersReducedMotion();
  const visible = usePageVisible();
  const [index, setIndex] = useState(0);
  const [chars, setChars] = useState(0);
  const [leaving, setLeaving] = useState(false);

  const prompt = TICKER_PROMPTS[index % TICKER_PROMPTS.length];
  const family = FAMILY_BY_ID[prompt.family];
  const full = prompt.text.length;
  const shown = reduced ? full : chars;

  useEffect(() => {
    if (!visible) return;
    let timer: number;
    if (reduced) {
      timer = window.setTimeout(() => setIndex((i) => i + 1), 4200);
    } else if (leaving) {
      timer = window.setTimeout(() => {
        setLeaving(false);
        setChars(0);
        setIndex((i) => i + 1);
      }, GAP_MS);
    } else if (chars < full) {
      // Start a beat after the headline has landed.
      timer = window.setTimeout(() => setChars((c) => c + 1), chars === 0 && index === 0 ? 1300 : TYPE_MS);
    } else {
      timer = window.setTimeout(() => setLeaving(true), HOLD_MS);
    }
    return () => window.clearTimeout(timer);
  }, [visible, reduced, leaving, chars, full, index]);

  return (
    <div className="intercept load-rise flex w-full max-w-[40rem] items-center gap-3 rounded-full border border-white/[0.08] bg-white/[0.03] py-1.5 pl-2 pr-4 backdrop-blur-md" style={{ "--d": 60 } as CSSProperties}>
      <span className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white/[0.05] px-2.5 py-1 text-[11.5px] text-slate-300">
        <span className="relative flex h-1.5 w-1.5">
          <span className="absolute inline-flex h-full w-full rounded-full motion-safe:animate-ping" style={{ background: family.accent, opacity: 0.6 }} />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full" style={{ background: family.accent }} />
        </span>
        <span key={family.id} className="intercept-label">{family.name}</span>
      </span>
      <span
        aria-hidden
        className={`-ml-1 flex min-w-0 items-center font-mono text-[12px] text-slate-400 transition-[opacity,filter] duration-300 sm:text-[12.5px] ${leaving ? "opacity-0 blur-[3px]" : "opacity-100"}`}
      >
        <span className="min-w-0 truncate pl-1">{prompt.text.slice(0, shown)}</span>
        <span className="console-caret ml-px inline-block h-[1.05em] w-[0.5em] shrink-0 bg-ember-300/80" />
      </span>
      <span className="sr-only">Example attacks from the CrashAI library, such as: {TICKER_PROMPTS[0].text}</span>
    </div>
  );
}
