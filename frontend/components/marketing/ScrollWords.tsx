"use client";

import React, { useEffect, useRef } from "react";
import { useInView } from "@/components/motion/hooks";
import { cn } from "@/lib/utils";
import { gradientSlice, TONES, wordSlices, type Tone } from "@/components/marketing/palette";

type Segment = { text: string; className?: string; tone?: Tone };

/**
 * A paragraph whose words light up one after another as it scrolls through the
 * viewport. Progress lives in one CSS variable (--p) on the paragraph, so a scroll
 * frame costs a single style write. Only opacity changes, so it also runs with
 * reduced motion. Without JavaScript the whole paragraph is simply visible.
 */
export function ScrollWords({ segments, className }: { segments: Segment[]; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const near = useInView(ref, { rootMargin: "25% 0px" });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const p = (vh * 0.86 - rect.top) / (vh * 0.42 + rect.height);
      el.style.setProperty("--p", Math.min(1, Math.max(0, p)).toFixed(4));
    };
    update();
    if (!near) return;
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [near]);

  let index = 0;
  const total = segments.reduce((n, s) => n + s.text.trim().split(/\s+/).length, 0);

  return (
    <p ref={ref} className={cn("scroll-words", className)} style={{ "--n": total, "--p": 1 } as React.CSSProperties}>
      {segments.map((segment, si) => {
        const words = segment.text.trim().split(/\s+/);
        const slices = segment.tone ? wordSlices(words) : null;
        return (
        <span key={si} className={segment.className}>
          {words
            .map((word, wi) => {
              const i = index++;
              const tone = segment.tone;
              return (
                <React.Fragment key={wi}>
                  <span
                    data-w=""
                    className={tone ? "text-grad" : undefined}
                    style={
                      {
                        "--i": i,
                        ...(tone && slices ? { backgroundImage: gradientSlice(TONES[tone], slices[wi][0], slices[wi][1]) } : {}),
                      } as React.CSSProperties
                    }
                  >
                    {word}
                  </span>{" "}
                </React.Fragment>
              );
            })}
        </span>
        );
      })}
    </p>
  );
}
