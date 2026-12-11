"use client";

import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { GradientText } from "@/components/ui/GradientText";

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-28 text-center">
      <h1 className="font-display text-[2.75rem] leading-none tracking-[-0.01em] text-white sm:text-[3.5rem]">
        This page <GradientText tone="bloom">broke.</GradientText>
      </h1>
      <p className="mx-auto mt-5 max-w-md text-slate-400">
        Not on purpose, this time. Try loading it again. If it keeps happening, let us know.
      </p>
      <div className="mt-9 flex justify-center gap-3">
        <Button onClick={() => retry()}>Try again</Button>
        <ButtonLink href="/" variant="secondary">
          Go home
        </ButtonLink>
      </div>
    </div>
  );
}
