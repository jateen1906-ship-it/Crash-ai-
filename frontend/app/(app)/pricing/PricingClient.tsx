"use client";

import React, { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, FileSearch, Globe, Bot } from "lucide-react";
import * as api from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { SUPPORT_EMAIL } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { Plan } from "@/types/api";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";

const INCLUDED = [
  {
    icon: FileSearch,
    title: "Full evidence",
    body: "Every finding shows the prompt, the reply and why it failed.",
  },
  {
    icon: Bot,
    title: "Demo agents",
    body: "Built-in targets so you can see a real report in a minute.",
  },
  {
    icon: Globe,
    title: "Your own agent",
    body: "Point a scan at any HTTPS endpoint that takes a message.",
  },
];

const FALLBACK_PLANS: Plan[] = [
  {
    id: "free",
    name: "Free",
    monthly_scans: 10,
    allowed_modes: ["quick", "standard"],
    max_active_scans: 1,
    price_label: "$0",
    features: [
      "10 scans per month",
      "Quick & Standard scan depth",
      "Built-in demo agents",
      "Test your own HTTPS agent",
      "Weekly auto-scan of 1 agent, with email alerts",
      "Full findings & evidence reports",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    monthly_scans: 300,
    allowed_modes: ["quick", "standard", "deep"],
    max_active_scans: 3,
    price_label: "$29/mo",
    features: ["300 scans per month", "Deep scans with adversarial variations", "Up to 3 scans running in parallel", "Weekly auto-scans of up to 10 agents", "Everything in Free"],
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

  // Show the known plans straight away; the server's copy replaces them when it answers
  // (the API can take a while to wake up).
  const [plans, setPlans] = useState<Plan[]>(FALLBACK_PLANS);
  const [billingEnabled, setBillingEnabled] = useState(false);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getBillingConfig()
      .then((cfg) => {
        if (cancelled) return;
        if (cfg.plans.length) setPlans(cfg.plans);
        setBillingEnabled(cfg.enabled);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setConfigLoaded(true);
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
    if (status === "authenticated" && isPro && !user?.subscription_status) {
      return (
        <Button className="w-full" variant="secondary" size="lg" disabled>
          You&apos;re on Pro
        </Button>
      );
    }
    if (status === "authenticated" && isPro) {
      return (
        <Button className="w-full" variant="secondary" size="lg" onClick={upgrade} isLoading={busy}>
          Manage subscription
        </Button>
      );
    }
    if (status === "authenticated" && !configLoaded) {
      return (
        <Button className="w-full" size="lg" isLoading disabled>
          Upgrade to Pro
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
        {status === "authenticated" ? "Upgrade to Pro" : "Get started"}
      </Button>
    );
  };

  return (
    <div className="space-y-14">
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-500">Pricing</p>
        <h1 className="mt-4 text-balance font-display text-[2.9rem] leading-[1.02] tracking-[-0.01em] text-white sm:text-[4rem]">
          Two plans. <span className="text-slate-400">No surprises.</span>
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-pretty text-lg text-slate-400">
          Free covers quick and standard scans. Pro adds deep scans and a much higher monthly limit. Cancel whenever you like.
        </p>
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
        {plans.map((plan, idx) => {
          const pro = plan.id === "pro";
          const price = splitPrice(plan.price_label);
          const current = status === "authenticated" && user?.plan === plan.id;
          return (
            <div
              key={plan.id}
              data-reveal
              data-spotlight
              style={{ "--d": `${idx * 100}ms` } as React.CSSProperties}
              className={cn(
                "surface-highlight relative flex flex-col rounded-2xl border p-7 sm:p-8",
                pro ? "border-ember-400/30 bg-ink-800/90" : "border-white/[0.08] bg-ink-800/70",
              )}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white">{plan.name}</h2>
                {current ? (
                  <Badge tone="green">Current plan</Badge>
                ) : (
                  pro && (
                    <span className="rounded-full bg-ember-500/10 px-2.5 py-0.5 text-xs font-medium text-ember-300 ring-1 ring-inset ring-ember-400/25">
                      Includes deep scans
                    </span>
                  )
                )}
              </div>
              <p className="mt-1 text-sm text-slate-400">
                {pro ? "For teams with an agent in production." : "For trying CrashAI and small projects."}
              </p>
              <div className="mt-7 flex items-baseline gap-1.5">
                <span className="font-display text-[3.5rem] leading-none text-white">{price.amount}</span>
                {price.period && <span className="text-slate-500">{price.period}</span>}
              </div>
              <div aria-hidden className="mt-7 h-px bg-white/[0.07]" />
              <ul className="mt-6 flex-1 space-y-3 text-sm">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex gap-3 text-slate-300">
                    <Check className={cn("mt-0.5 h-4 w-4 shrink-0", pro ? "text-ember-300" : "text-slate-500")} />
                    {feature}
                  </li>
                ))}
              </ul>
              <div className="relative z-[4] mt-8">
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
            </div>
          );
        })}
      </div>

      <div className="mx-auto max-w-4xl">
        <p className="text-center text-xs font-medium uppercase tracking-[0.14em] text-slate-500">On every plan</p>
        <div className="mt-5 grid gap-px overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.06] sm:grid-cols-3">
          {INCLUDED.map((item) => (
            <div key={item.title} className="bg-ink-850 p-5">
              <item.icon className="h-4 w-4 text-slate-400" />
              <h3 className="mt-3 text-sm font-semibold text-white">{item.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-400">{item.body}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mx-auto max-w-2xl text-center text-sm text-slate-500">
        <p>Prices in USD. Payments go through Stripe. Taxes may apply.</p>
        {SUPPORT_EMAIL && (
          <p className="mt-1">
            Need more scans or an invoice?{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="text-brand-300 hover:underline">
              Get in touch
            </a>
            .
          </p>
        )}
      </div>
    </div>
  );
}
