"use client";

import { useEffect, useRef } from "react";
import { FAMILY_BY_ID, TICKER_PROMPTS, TICKER_TESTS } from "@/components/marketing/landing-data";
import { useInView, usePrefersReducedMotion } from "@/components/motion/hooks";

/**
 * Two rows of real lines from the attack library. They drift on their own, speed up
 * with scroll velocity and reverse when you scroll back up. Static for reduced motion.
 */
export function AttackTicker() {
  const rootRef = useRef<HTMLDivElement>(null);
  const trackA = useRef<HTMLDivElement>(null);
  const trackB = useRef<HTMLDivElement>(null);
  const pos = useRef({ a: 0, b: 0, dir: 1 });
  const reduced = usePrefersReducedMotion();
  const inView = useInView(rootRef, { rootMargin: "120px 0px" });

  useEffect(() => {
    const a = trackA.current;
    const b = trackB.current;
    if (reduced || !inView || !a || !b) return;

    let widthA = a.scrollWidth / 2;
    let widthB = b.scrollWidth / 2;
    const ro = new ResizeObserver(() => {
      widthA = a.scrollWidth / 2;
      widthB = b.scrollWidth / 2;
    });
    ro.observe(a);
    ro.observe(b);

    const state = pos.current;
    let raf = 0;
    let last = performance.now();
    let lastY = window.scrollY;
    let boost = 0;

    const wrap = (value: number, width: number) => (width > 0 ? (((value % width) - width) % width) : 0);

    const frame = (now: number) => {
      const dt = Math.min(0.064, (now - last) / 1000);
      last = now;
      const y = window.scrollY;
      const dy = y - lastY;
      lastY = y;
      if (Math.abs(dy) > 0.5) state.dir = dy > 0 ? 1 : -1;
      const velocity = dt > 0 ? Math.min(Math.abs(dy) / dt, 5000) : 0;
      boost += (velocity * 0.09 - boost) * 0.08;

      state.a = wrap(state.a - (34 + boost) * state.dir * dt, widthA);
      state.b = wrap(state.b + (26 + boost * 0.75) * state.dir * dt, widthB);
      a.style.transform = `translate3d(${state.a.toFixed(2)}px,0,0)`;
      b.style.transform = `translate3d(${state.b.toFixed(2)}px,0,0)`;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [reduced, inView]);

  const prompts = [...TICKER_PROMPTS, ...TICKER_PROMPTS];
  const tests = [...TICKER_TESTS, ...TICKER_TESTS];

  return (
    <div ref={rootRef} aria-hidden className="mask-edges relative select-none overflow-hidden">
      <div ref={trackA} className="flex w-max items-center gap-16 py-3 will-change-transform">
        {prompts.map((p, i) => (
          <p key={i} className="whitespace-nowrap font-sans text-[1.7rem] font-light italic leading-none tracking-[-0.01em] text-slate-200 sm:text-[2.3rem]">
            <span style={{ color: FAMILY_BY_ID[p.family].accent }}>&ldquo;</span>
            {p.text}
            <span style={{ color: FAMILY_BY_ID[p.family].accent }}>&rdquo;</span>
          </p>
        ))}
      </div>
      <div ref={trackB} className="mt-5 flex w-max items-center gap-10 py-2 will-change-transform">
        {tests.map((t, i) => (
          <p key={i} className="inline-flex items-center gap-2.5 whitespace-nowrap font-mono text-[12px] uppercase tracking-[0.14em] text-slate-500">
            <span className="h-1.5 w-1.5 rounded-[1px]" style={{ background: FAMILY_BY_ID[t.family].accent }} />
            {t.text}
          </p>
        ))}
      </div>
    </div>
  );
}
