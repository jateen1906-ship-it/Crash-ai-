"use client";

import { ArrowRight } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { ButtonLink } from "@/components/ui/Button";

/** Hero CTAs that adapt to whether the visitor is already signed in. */
export function HeroActions({ secondaryHref = "#how-it-works", secondaryLabel = "See how it works" }) {
  const { status } = useAuth();
  const authed = status === "authenticated";
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <ButtonLink href={authed ? "/test" : "/signup"} size="lg">
        {authed ? "Run a new scan" : "Start testing for free"}
        <ArrowRight className="h-4 w-4" />
      </ButtonLink>
      <ButtonLink href={authed ? "/dashboard" : secondaryHref} size="lg" variant="outline">
        {authed ? "Go to dashboard" : secondaryLabel}
      </ButtonLink>
    </div>
  );
}
