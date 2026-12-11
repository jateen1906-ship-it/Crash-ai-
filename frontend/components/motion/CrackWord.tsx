"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const DURATION = 1150;

/**
 * A word that cracks along a jagged line, slips apart with a colour split, and
 * snaps back together. Runs every few seconds and whenever it is hovered.
 * Nothing moves for reduced motion.
 */
export function CrackWord({ text, className }: { text: string; className?: string }) {
  const [breaking, setBreaking] = useState(false);
  const busy = useRef(false);

  const crack = useCallback(() => {
    if (busy.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    busy.current = true;
    setBreaking(true);
    window.setTimeout(() => {
      setBreaking(false);
      busy.current = false;
    }, DURATION);
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // First crack lands just after the headline has risen in, then every few seconds.
    const first = window.setTimeout(crack, 2300);
    const loop = window.setInterval(() => {
      if (document.visibilityState === "visible") crack();
    }, 6800);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(loop);
    };
  }, [crack]);

  return (
    <span className={cn("crack", breaking && "is-breaking", className)} onPointerEnter={crack}>
      <span className="crack-base">{text}</span>
      <span aria-hidden className="crack-half crack-top">
        {text}
      </span>
      <span aria-hidden className="crack-half crack-bottom">
        {text}
      </span>
      <span aria-hidden className="crack-flash" />
    </span>
  );
}
