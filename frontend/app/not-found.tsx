import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/Button";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

export default function NotFound() {
  return (
    <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-4 py-28 text-center">
      <div aria-hidden className="bg-grid mask-fade pointer-events-none absolute inset-0" />
      <div className="relative">
        <p className="font-mono text-sm font-medium tracking-[0.16em] text-brand-300">404</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-[-0.035em] text-white sm:text-5xl">Page not found</h1>
        <p className="mx-auto mt-4 max-w-md text-slate-400">The page you&apos;re looking for doesn&apos;t exist or has been moved.</p>
        <div className="mt-9 flex justify-center gap-3">
          <ButtonLink href="/">Go home</ButtonLink>
          <ButtonLink href="/dashboard" variant="secondary">
            Dashboard
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
