import React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** CrashAI mark: a shield with a fracture line, drawn on a 24x24 grid. */
export function LogoGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden className={className}>
      <path
        d="M12 2.75 5 5.6v5.65c0 4.35 2.95 8.1 7 9.5 4.05-1.4 7-5.15 7-9.5V5.6L12 2.75Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path d="m12.9 7-2.6 4.6h3.4L11.1 17" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function LogoMark({ className, glyphClassName }: { className?: string; glyphClassName?: string }) {
  return (
    <span
      className={cn(
        "flex h-8 w-8 items-center justify-center rounded-[9px] bg-gradient-to-b from-brand-400 to-brand-600 text-white",
        "shadow-[inset_0_1px_0_0_rgb(255_255_255/0.3),0_6px_16px_-6px_rgb(59_124_255/0.8)]",
        className,
      )}
    >
      <LogoGlyph className={cn("h-[18px] w-[18px]", glyphClassName)} />
    </span>
  );
}

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2.5 rounded-lg" aria-label="CrashAI home">
      <LogoMark />
      <span className="text-[17px] font-semibold tracking-[-0.02em] text-white">CrashAI</span>
    </Link>
  );
}
