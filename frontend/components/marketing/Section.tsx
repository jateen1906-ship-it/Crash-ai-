import React from "react";
import { cn } from "@/lib/utils";
import { SplitWords, wordCount } from "@/components/motion/Split";
import type { Tone } from "@/components/marketing/palette";

/** Full-width page section with a centred content column. */
export function Section({
  id,
  children,
  className,
  innerClassName,
  labelledBy,
}: {
  id?: string;
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  labelledBy?: string;
}) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={cn("relative scroll-mt-20", className)}>
      <div className={cn("mx-auto w-full max-w-6xl px-5 py-24 sm:px-8 sm:py-32", innerClassName)}>{children}</div>
    </section>
  );
}

/**
 * Serif section heading. `title` is the statement in white; the optional `aside`
 * continues the same heading in grey, the way an editor would write it.
 */
export function Heading({
  id,
  title,
  aside,
  lead,
  className,
  size = "lg",
  accent,
  tone = "bloom",
}: {
  id?: string;
  /** The end of `title` to paint with a gradient from `tone`. */
  accent?: string;
  tone?: Tone;
  title: React.ReactNode;
  aside?: React.ReactNode;
  lead?: React.ReactNode;
  className?: string;
  size?: "lg" | "xl";
}) {
  const splittable = typeof title === "string" && (aside === undefined || typeof aside === "string");
  const headingClass = cn(
    size === "xl" ? "text-[2.75rem] sm:text-[4rem] lg:text-[4.75rem]" : "text-[2.5rem] sm:text-[3.4rem] lg:text-[3.9rem]",
    // After the size classes: tailwind-merge drops a leading-* that comes before a text-* size.
    "text-balance font-display leading-[1.04] tracking-[-0.015em] text-white",
  );

  return (
    <div className={cn("max-w-3xl", className)}>
      {splittable ? (
        // Words rise in one after another (see [data-reveal-split] in globals.css).
        <h2 id={id} data-reveal-split className={headingClass}>
          <span className="sr-only">
            {title}
            {aside ? ` ${aside}` : ""}
          </span>
          {(() => {
            const t = title as string;
            if (!accent || !t.endsWith(accent)) return <SplitWords text={t} />;
            const head = t.slice(0, t.length - accent.length).trim();
            return (
              <>
                {head && <SplitWords text={head} />} <SplitWords text={accent} start={wordCount(head)} tone={tone} />
              </>
            );
          })()}
          {aside && (
            <span className="text-slate-500">
              {" "}
              <SplitWords text={aside as string} start={wordCount(title as string)} />
            </span>
          )}
        </h2>
      ) : (
        <h2 id={id} data-reveal className={headingClass}>
          {title}
          {aside && <span className="text-slate-500"> {aside}</span>}
        </h2>
      )}
      {lead && (
        <p data-reveal style={{ "--d": 90 } as React.CSSProperties} className="mt-6 max-w-xl text-pretty text-[17px] leading-relaxed text-slate-400">
          {lead}
        </p>
      )}
    </div>
  );
}
