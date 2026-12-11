"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { ButtonLink } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { Magnetic } from "@/components/motion/Interactive";

/** Primary call to action plus one quiet text link. Adapts to signed-in visitors. */
export function HeroActions({
  secondaryHref = "#report",
  secondaryLabel = "See a sample report",
  className,
}: {
  secondaryHref?: string;
  secondaryLabel?: string;
  className?: string;
}) {
  const { status } = useAuth();
  const authed = status === "authenticated";
  return (
    <div className={cn("flex flex-wrap items-center gap-x-7 gap-y-4", className)}>
      <Magnetic>
        <ButtonLink href={authed ? "/test" : "/signup"} size="lg" className="btn-shine group/btn">
          {authed ? "Run a scan" : "Test your agent free"}
          <ArrowRight className="-mr-1 h-4 w-4 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/btn:translate-x-1" aria-hidden />
        </ButtonLink>
      </Magnetic>
      <Link
        href={authed ? "/dashboard" : secondaryHref}
        className="link-sweep group inline-flex items-center gap-1.5 pb-0.5 text-[15px] text-slate-300 transition-colors hover:text-white"
      >
        {authed ? "Open your dashboard" : secondaryLabel}
        <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" aria-hidden />
      </Link>
    </div>
  );
}
