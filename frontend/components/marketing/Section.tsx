import React from "react";
import { cn } from "@/lib/utils";

/** Full-width page section with an optional hairline top border and a centred content column. */
export function Section({
  id,
  children,
  className,
  innerClassName,
  bordered = true,
  labelledBy,
}: {
  id?: string;
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  bordered?: boolean;
  labelledBy?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      className={cn("relative scroll-mt-20", bordered && "border-t border-white/[0.06]", className)}
    >
      <div className={cn("mx-auto w-full max-w-6xl px-4 py-20 sm:px-6 sm:py-28", innerClassName)}>{children}</div>
    </section>
  );
}

/** Small uppercase monospace label shown above section headings. */
export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("font-mono text-xs font-medium uppercase tracking-[0.16em] text-brand-300", className)}>{children}</p>
  );
}

export function SectionHeading({
  id,
  eyebrow,
  title,
  description,
  align = "left",
  className,
}: {
  id?: string;
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  align?: "left" | "center";
  className?: string;
}) {
  return (
    <div className={cn("max-w-2xl", align === "center" && "mx-auto text-center", className)}>
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <h2
        id={id}
        className="mt-3 text-balance text-[2rem] font-semibold leading-[1.1] tracking-[-0.03em] text-white sm:text-[2.6rem]"
      >
        {title}
      </h2>
      {description && <p className="mt-4 text-pretty text-base leading-relaxed text-slate-400 sm:text-lg">{description}</p>}
    </div>
  );
}
