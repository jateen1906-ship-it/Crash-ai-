"use client";

import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-28 text-center">
      <p className="font-mono text-sm font-medium tracking-[0.16em] text-rose-300">ERROR</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-white sm:text-4xl">Something went wrong</h1>
      <p className="mx-auto mt-4 max-w-md text-slate-400">
        An unexpected error occurred. Please try again. If it keeps happening, contact support.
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
