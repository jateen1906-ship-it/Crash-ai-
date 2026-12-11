import React from "react";
import { cn } from "@/lib/utils";
import { gradientSlice, TONES, type Tone } from "@/components/marketing/palette";

/** A short phrase painted with one of the palette ramps. */
export function GradientText({ children, tone = "sunset", className }: { children: React.ReactNode; tone?: Tone; className?: string }) {
  return (
    <span className={cn("text-grad", className)} style={{ backgroundImage: gradientSlice(TONES[tone], 0, 1) }}>
      {children}
    </span>
  );
}
