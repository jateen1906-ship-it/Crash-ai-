import React from "react";
import { cn } from "@/lib/utils";

/**
 * Splits a string into word spans for staggered reveals. Each word gets `--wi`
 * (its index, offset by `start`) so CSS can delay it. Screen readers get the
 * plain text once through the wrapper's aria-label on the parent element.
 */
export function SplitWords({ text, start = 0, className }: { text: string; start?: number; className?: string }) {
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <>
      {words.map((word, i) => (
        <React.Fragment key={`${word}-${i}`}>
          <span aria-hidden data-text={word} className={cn("sw", className)} style={{ "--wi": start + i } as React.CSSProperties}>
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
