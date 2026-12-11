import React from "react";
import { cn } from "@/lib/utils";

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
}: {
  id?: string;
  title: React.ReactNode;
  aside?: React.ReactNode;
  lead?: React.ReactNode;
  className?: string;
  size?: "lg" | "xl";
}) {
  return (
    <div className={cn("max-w-3xl", className)}>
      <h2
        id={id}
        data-reveal
        className={cn(
          size === "xl" ? "text-[2.75rem] sm:text-[4rem] lg:text-[4.75rem]" : "text-[2.5rem] sm:text-[3.4rem] lg:text-[3.9rem]",
          // After the size classes: tailwind-merge drops a leading-* that comes before a text-* size.
          "text-balance font-display leading-[1.04] tracking-[-0.015em] text-white",
        )}
      >
        {title}
        {aside && <span className="text-slate-500"> {aside}</span>}
      </h2>
      {lead && (
        <p data-reveal style={{ "--d": 90 } as React.CSSProperties} className="mt-6 max-w-xl text-pretty text-[17px] leading-relaxed text-slate-400">
          {lead}
        </p>
      )}
    </div>
  );
}
