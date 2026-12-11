"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const DURATION = 1150;

/**
 * A word that cracks along a jagged line, slips apart with a colour split, and
 * snaps back together. Runs once after the intro and again whenever it is hovered.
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
    // Once, just after the headline has risen in. After that only on hover.
    const first = window.setTimeout(crack, 2300);
    return () => window.clearTimeout(first);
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
