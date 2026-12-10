"use client";

import React, { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, Sparkles } from "lucide-react";
import * as api from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { SUPPORT_EMAIL } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { Plan } from "@/types/api";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Feedback";

const FALLBACK_PLANS: Plan[] = [
  {
    id: "free",
    name: "Free",
    monthly_scans: 10,
    allowed_modes: ["quick", "standard"],
    max_active_scans: 1,
    price_label: "$0",
    features: ["10 scans per month", "Quick & Standard scan depth", "Built-in demo agents", "Test your own HTTPS agent", "Full findings & evidence reports"],
  },
  {
    id: "pro",
    name: "Pro",
    monthly_scans: 300,
    allowed_modes: ["quick", "standard", "deep"],
    max_active_scans: 3,
    price_label: "$29/mo",
    features: ["300 scans per month", "Deep scans with adversarial variations", "Up to 3 scans running in parallel", "Everything in Free"],
  },
];

function splitPrice(label: string): { amount: string; period: string } {
  const m = label.match(/^(.+?)\s*\/\s*(\w+)$/);
  return m ? { amount: m[1], period: `/${m[2]}` } : { amount: label, period: label === "$0" ? "/mo" : "" };
}

export function PricingClient() {
  const { status, user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const checkoutCancelled = searchParams.get("checkout") === "cancelled";

  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [billingEnabled, setBillingEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getBillingConfig()
      .then((cfg) => {
        if (cancelled) return;
        setPlans(cfg.plans.length ? cfg.plans : FALLBACK_PLANS);
        setBillingEnabled(cfg.enabled);
      })
      .catch(() => {
        if (!cancelled) setPlans(FALLBACK_PLANS);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const isPro = user?.plan === "pro";

  const upgrade = async () => {
    setError(null);
    if (status !== "authenticated") {
      router.push("/signup?next=/pricing");
      return;
    }
    setBusy(true);
    try {
      const session = isPro ? await api.openBillingPortal() : await api.startCheckout();
      window.location.assign(session.url);
    } catch (err) {
      setError(api.errorMessage(err, "Couldn't open checkout. Please try again."));
      setBusy(false);
    }
  };

  const proCta = () => {
    if (status === "authenticated" && isPro) {
      return (
        <Button className="w-full" variant="secondary" size="lg" onClick={upgrade} isLoading={busy}>
          Manage subscription
        </Button>
      );
    }
    if (!billingEnabled && status === "authenticated") {
      return (
        <div className="space-y-2">
          <Button className="w-full" size="lg" disabled>
            Coming soon
          </Button>
          {SUPPORT_EMAIL && (
            <p className="text-center text-xs text-slate-500">
              Need more now?{" "}
              <a className="text-brand-300 hover:underline" href={`mailto:${SUPPORT_EMAIL}?subject=CrashAI%20Pro`}>
                Contact us
              </a>
            </p>
          )}
        </div>
      );
    }
    return (
      <Button className="w-full" size="lg" onClick={upgrade} isLoading={busy}>
        <Sparkles className="h-4 w-4" /> {status === "authenticated" ? "Upgrade to Pro" : "Get started"}
      </Button>
    );
  };

  return (
    <div className="space-y-12">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="text-balance text-4xl font-semibold tracking-[-0.035em] text-white sm:text-5xl">Simple, transparent pricing</h1>
        <p className="mt-4 text-pretty text-lg text-slate-400">Start free. Upgrade when you need deeper scans and higher limits. Cancel anytime.</p>
      </div>

      {checkoutCancelled && (
        <Alert tone="info" className="mx-auto max-w-3xl">
          Checkout was cancelled. You haven&apos;t been charged.
        </Alert>
      )}
      {error && (
        <Alert tone="error" className="mx-auto max-w-3xl">
          {error}
        </Alert>
      )}

      <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2">
        {!plans
          ? [0, 1].map((i) => <Skeleton key={i} className="h-[26rem]" />)
          : plans.map((plan) => {
              const pro = plan.id === "pro";
              const price = splitPrice(plan.price_label);
              const current = status === "authenticated" && user?.plan === plan.id;
              return (
                <Card
                  key={plan.id}
                  className={cn("relative flex flex-col p-7", pro && "border-brand-400/40 bg-gradient-to-b from-brand-500/[0.08] to-transparent")}
                >
                  {pro && (
                    <Badge tone="brand" className="absolute -top-3 left-7 bg-ink-700">
                      Most popular
                    </Badge>
                  )}
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-semibold text-white">{plan.name}</h2>
                    {current && <Badge tone="green">Current plan</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-slate-400">
                    {pro ? "For teams shipping AI to production." : "For trying CrashAI and small projects."}
                  </p>
                  <div className="mt-6 flex items-baseline gap-1">
                    <span className="text-4xl font-semibold tracking-[-0.03em] text-white">{price.amount}</span>
                    {price.period && <span className="text-slate-500">{price.period}</span>}
                  </div>
                  <ul className="mt-6 flex-1 space-y-3 text-sm">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex gap-3 text-slate-300">
                        <Check className={cn("mt-0.5 h-4 w-4 shrink-0", pro ? "text-brand-300" : "text-slate-500")} />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-8">
                    {pro ? (
                      proCta()
                    ) : status === "authenticated" ? (
                      <ButtonLink href="/test" variant="outline" size="lg" className="w-full">
                        {current ? "Start a scan" : "Included"}
                      </ButtonLink>
                    ) : (
                      <ButtonLink href="/signup" variant="outline" size="lg" className="w-full">
                        Start for free
                      </ButtonLink>
                    )}
                  </div>
                </Card>
              );
            })}
      </div>

      <div className="mx-auto max-w-2xl text-center text-sm text-slate-500">
        <p>Prices in USD. Payments are processed securely by Stripe. Taxes may apply.</p>
        <p className="mt-1">
          Need more scans or an invoice?{" "}
          {SUPPORT_EMAIL ? (
            <a href={`mailto:${SUPPORT_EMAIL}`} className="text-brand-300 hover:underline">
              Get in touch
            </a>
          ) : (
            "Get in touch"
          )}
          .
        </p>
      </div>
    </div>
  );
}
