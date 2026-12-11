import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/Button";
import { GradientText } from "@/components/ui/GradientText";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

export default function NotFound() {
  return (
    <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-4 py-28 text-center">
      <div aria-hidden className="bg-grid mask-fade pointer-events-none absolute inset-0" />
      <div className="relative">
        <p className="font-mono text-sm text-slate-500">404</p>
        <h1 className="mt-4 font-display text-[2.75rem] leading-none tracking-[-0.01em] text-white sm:text-[3.5rem]">
          Nothing <GradientText tone="orchid">here.</GradientText>
        </h1>
        <p className="mx-auto mt-5 max-w-md text-slate-400">The link may be old, or the page has moved.</p>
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
