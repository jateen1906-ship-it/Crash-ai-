"use client";

import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex flex-col items-center py-24 text-center">
      <h1 className="text-2xl font-semibold tracking-tight text-white">Something went wrong</h1>
      <p className="mt-3 max-w-md text-slate-400">An unexpected error occurred. Please try again. If it keeps happening, contact support.</p>
      <div className="mt-8 flex gap-3">
        <Button onClick={() => retry()}>Try again</Button>
        <ButtonLink href="/" variant="outline">
          Go home
        </ButtonLink>
      </div>
    </div>
  );
}
