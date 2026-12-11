import React from "react";
import { cn } from "@/lib/utils";
import { gradientSlice, TONES, wordSlices, type Tone } from "@/components/marketing/palette";

/**
 * Splits a string into word spans for staggered reveals. Each word gets `--wi`
 * (its index, offset by `start`) so CSS can delay it. The spans are aria-hidden;
 * the parent should carry the plain text for screen readers.
 *
 * With `tone`, the words share one continuous gradient from that palette ramp.
 */
export function SplitWords({ text, start = 0, className, tone }: { text: string; start?: number; className?: string; tone?: Tone }) {
  const words = text.split(/\s+/).filter(Boolean);
  const slices = tone ? wordSlices(words) : null;
  return (
    <>
      {words.map((word, i) => (
        <React.Fragment key={`${word}-${i}`}>
          <span
            aria-hidden
            data-text={word}
            className={cn("sw", tone && "text-grad", className)}
            style={
              {
                "--wi": start + i,
                ...(slices && tone ? { backgroundImage: gradientSlice(TONES[tone], slices[i][0], slices[i][1]) } : {}),
              } as React.CSSProperties
            }
          >
            {word}
          </span>
          {i < words.length - 1 ? " " : null}
        </React.Fragment>
      ))}
    </>
  );
}

export function wordCount(text: string) {
  return text.split(/\s+/).filter(Boolean).length;
}
