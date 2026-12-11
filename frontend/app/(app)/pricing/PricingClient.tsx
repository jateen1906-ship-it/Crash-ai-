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
import { GradientText } from "@/components/ui/GradientText";

// Free reads cool, Pro reads warm; each check on Pro takes the next palette colour.
const PRO_CHECKS = ["#f6c35b", "#ff8a5c", "#ff5d8f", "#c47bff", "#7b8cff"];

const INCLUDED = [
  {
    icon: FileSearch,
    title: "Full evidence",
    body: "Every finding shows the prompt, the reply and why it failed.",
    tone: "#ff8a5c",
  },
  {
    icon: Bot,
    title: "Demo agents",
    body: "Built-in targets so you can see a real report in a minute.",
    tone: "#c47bff",
  },
  {
    icon: Globe,
    title: "Your own agent",
    body: "Point a scan at any HTTPS endpoint that takes a message.",
    tone: "#3fd6c6",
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
    <div className="space-y-12">
      <div className="mx-auto max-w-2xl text-center">
        <p className="load-rise mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs font-medium uppercase tracking-[0.14em] text-slate-300">
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-[#f6c35b] to-[#ff5d8f]" />
          Pricing
        </p>
        <h1 className="text-balance font-display text-[2.9rem] leading-[1.02] tracking-[-0.01em] text-white sm:text-[4rem]">
          Two plans. <GradientText tone="sunset">No surprises.</GradientText>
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

      <div className="relative isolate mx-auto max-w-4xl">
        <div aria-hidden className="plans-glow" />
        <div className="grid gap-6 md:grid-cols-2">
          {plans.map((plan, idx) => {
            const pro = plan.id === "pro";
            const price = splitPrice(plan.price_label);
            const current = status === "authenticated" && user?.plan === plan.id;
            return (
              <div
                key={plan.id}
                data-reveal
                data-spotlight
                style={{ "--d": `${idx * 120}ms` } as React.CSSProperties}
                className={cn(
                  "group relative flex flex-col overflow-hidden rounded-3xl border p-7 surface-highlight sm:p-8",
                  pro ? "pro-wash border-white/[0.1]" : "border-white/[0.08] bg-ink-800/80",
                )}
              >
                {pro && <div aria-hidden className="beam" />}
                <div
                  aria-hidden
                  className="tone-glow"
                  style={
                    {
                      "--tone": pro ? "#ff5d8f" : "#3fd6c6",
                    } as React.CSSProperties
                  }
                />
                <div
                  aria-hidden
                  className="edge-line"
                  style={
                    (pro
                      ? { "--edge-a": "#f6c35b", "--edge-b": "#ff5d8f" }
                      : {
                          "--edge-a": "#3fd6c6",
                          "--edge-b": "#6f9bff",
                        }) as React.CSSProperties
                  }
                />
                <div className="relative flex items-center justify-between">
                  <h2 className="font-display text-2xl text-white">{plan.name}</h2>
                  {current ? (
                    <Badge tone="green">Current plan</Badge>
                  ) : (
                    pro && (
                      <span className="rounded-full bg-gradient-to-r from-[#ff8a5c]/20 to-[#c47bff]/20 px-2.5 py-0.5 text-xs font-medium text-[#ffc2a6] ring-1 ring-inset ring-[#ff8a5c]/30">
                        Deep scans
                      </span>
                    )
                  )}
                </div>
                <p className="relative mt-1 text-sm text-slate-400">
                  {pro ? "For teams with an agent in production." : "For trying CrashAI and small projects."}
                </p>
                <div className="relative mt-7 flex items-baseline gap-1.5">
                  {pro ? (
                    <GradientText tone="sunset" className="font-display text-[3.75rem] leading-none">
                      {price.amount}
                    </GradientText>
                  ) : (
                    <span className="font-display text-[3.75rem] leading-none text-white">{price.amount}</span>
                  )}
                  {price.period && <span className="text-slate-500">{price.period}</span>}
                </div>
                <div aria-hidden className="relative mt-7 h-px bg-white/[0.07]" />
                <ul className="relative mt-6 flex-1 space-y-3.5 text-sm">
                  {plan.features.map((feature, i) => {
                    const tone = pro ? PRO_CHECKS[i % PRO_CHECKS.length] : i % 2 ? "#6f9bff" : "#3fd6c6";
                    return (
                      <li key={feature} className="flex gap-3 text-slate-300">
                        <span
                          className="tone-tile mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                          style={{ "--tone": tone } as React.CSSProperties}
                        >
                          <Check className="h-3 w-3" strokeWidth={3} />
                        </span>
                        {feature}
                      </li>
                    );
                  })}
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
      </div>

      <div className="mx-auto max-w-4xl">
        <p data-reveal className="text-center text-xs font-medium uppercase tracking-[0.14em] text-slate-500">
          On every plan
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          {INCLUDED.map((item, i) => (
            <div
              key={item.title}
              data-reveal
              data-spotlight
              style={
                {
                  "--d": `${i * 90}ms`,
                  "--tone": item.tone,
                } as React.CSSProperties
              }
              className="group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-ink-800/60 p-5 surface-highlight"
            >
              <div aria-hidden className="tone-glow" />
              <span className="tone-tile relative flex h-9 w-9 items-center justify-center rounded-xl">
                <item.icon className="h-4 w-4" />
              </span>
              <h3 className="relative mt-4 font-semibold text-white">{item.title}</h3>
              <p className="relative mt-1 text-sm leading-relaxed text-slate-400">{item.body}</p>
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
