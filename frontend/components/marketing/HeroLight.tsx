"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * Background light for the hero and the closing call to action: a warm ember light
 * from one side and a cool azure light from the other, crossing behind the content.
 * On devices with a mouse a soft light follows the cursor. All layers are CSS
 * (see .light-* in globals.css), so nothing animates for reduced-motion users.
 */
export function HeroLight({ className, variant = "hero" }: { className?: string; variant?: "hero" | "cta" }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fine = window.matchMedia("(pointer: fine)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fine || reduced) return;

    let raf = 0;
    let tx = 0.5;
    let ty = 0.35;
    let x = tx;
    let y = ty;
    let inside = false;

    const tick = () => {
      x += (tx - x) * 0.075;
      y += (ty - y) * 0.075;
      el.style.setProperty("--mx", `${(x * 100).toFixed(2)}%`);
      el.style.setProperty("--my", `${(y * 100).toFixed(2)}%`);
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.0008 ? requestAnimationFrame(tick) : 0;
    };

    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const over = e.clientY >= r.top && e.clientY <= r.bottom;
      if (over !== inside) {
        inside = over;
        el.style.setProperty("--cursor-on", over ? "1" : "0");
      }
      if (!over) return;
      tx = (e.clientX - r.left) / r.width;
      ty = (e.clientY - r.top) / r.height;
      if (!raf) raf = requestAnimationFrame(tick);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div ref={ref} aria-hidden className={cn("light-root pointer-events-none absolute inset-0 overflow-hidden", `light-${variant}`, className)}>
      <div className="light-azure" />
      <div className="light-bloom" />
      <div className="light-ember" />
      <div className="light-rays light-rays-ember" />
      <div className="light-rays light-rays-azure" />
      <div className="light-horizon" />
      <div className="light-cursor" />
      <div className="light-grain grain" />
      <div className="light-fade" />
    </div>
  );
}
