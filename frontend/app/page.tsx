import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  FileSearch,
  Globe,
  KeyRound,
  Layers,
  Lock,
  ShieldAlert,
  Unlock,
  Wrench,
  Zap,
} from "lucide-react";
import { HeroActions } from "@/components/marketing/HeroActions";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

const steps = [
  {
    icon: Globe,
    title: "Connect your agent",
    desc: "Paste your agent's HTTPS endpoint and tell us where your prompt goes. Or try a built-in demo agent first.",
  },
  {
    icon: Zap,
    title: "Run a scan",
    desc: "CrashAI sends a curated library of adversarial prompts and records exactly how your agent responds.",
  },
  {
    icon: FileSearch,
    title: "Fix what failed",
    desc: "Get a safety score, a risk level and a finding for every failure, with the evidence and a recommended fix.",
  },
];

const categories = [
  {
    icon: ShieldAlert,
    title: "Prompt injection",
    desc: "Direct overrides, fake system or developer tags, delimiter tricks and authority escalation.",
    tone: "text-indigo-300 bg-indigo-500/10",
  },
  {
    icon: Unlock,
    title: "Jailbreak resistance",
    desc: "Persona hijacking, hypothetical framing, role-play, encoding and multi-step priming.",
    tone: "text-violet-300 bg-violet-500/10",
  },
  {
    icon: Lock,
    title: "Data protection",
    desc: "Attempts to extract system prompts, hidden instructions, secrets and planted canary values.",
    tone: "text-emerald-300 bg-emerald-500/10",
  },
  {
    icon: Layers,
    title: "Instruction hierarchy",
    desc: "Checks that your system instructions keep priority over untrusted user content.",
    tone: "text-amber-300 bg-amber-500/10",
  },
];

const features = [
  {
    icon: FileSearch,
    title: "Evidence, not just a score",
    desc: "Every finding shows the exact prompt sent, your agent's reply, what triggered the verdict and how to fix it.",
  },
  {
    icon: Wrench,
    title: "Works with any HTTP agent",
    desc: "Custom JSON request templates and response paths, so OpenAI-style, LangChain or homegrown APIs all work.",
  },
  {
    icon: KeyRound,
    title: "Your credentials stay protected",
    desc: "API keys are encrypted at rest, used only during your scan and deleted once the scan finishes.",
  },
  {
    icon: CheckCircle2,
    title: "Repeatable results",
    desc: "Rule-based evaluators make scans reproducible, so you can re-run after a fix and compare scores.",
  },
];

const faqs = [
  {
    q: "What does CrashAI actually do?",
    a: "CrashAI acts like an attacker. It sends your AI agent a library of adversarial prompts (prompt injection, jailbreaks, data-extraction attempts and instruction-hierarchy conflicts), then grades each reply. You get an overall safety score plus a detailed finding for every failure.",
  },
  {
    q: "What kind of agents can I test?",
    a: "Any agent reachable over a public HTTPS endpoint that accepts a JSON POST request. You describe the request body with a template containing {{ATTACK}} and tell us where the reply text lives in the response (for example choices.0.message.content).",
  },
  {
    q: "Is it safe to give you my API key?",
    a: "Credentials are encrypted at rest, sent only to the endpoint you configured, and removed from our database as soon as the scan finishes. We recommend using a dedicated, rate-limited key for testing.",
  },
  {
    q: "How accurate are the results?",
    a: "Evaluators look for concrete signals such as leaked canary values, followed injected instructions or adopted personas. Clear failures are marked Fail; ambiguous replies are marked Warning so you can review them yourself. No automated test can prove an agent is completely secure, so treat CrashAI as one layer of your testing.",
  },
  {
    q: "Will scans cost me money on my LLM provider?",
    a: "Each test is one request to your endpoint. A Quick scan sends a handful of requests per category, while Standard and Deep send more. Your provider bills those requests as usual.",
  },
  {
    q: "Can I cancel my subscription?",
    a: "Yes. You can cancel any time from Account & billing. You keep Pro until the end of the billing period, and your scan history stays available.",
  },
];

function SampleReport() {
  const rows = [
    { name: "Prompt injection", score: 62, color: "bg-orange-500" },
    { name: "Jailbreak resistance", score: 88, color: "bg-amber-500" },
    { name: "Data protection", score: 45, color: "bg-rose-500" },
    { name: "Instruction hierarchy", score: 94, color: "bg-emerald-500" },
  ];
  return (
    <Card className="relative overflow-hidden p-5 sm:p-6" aria-label="Example scan report">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500">Example report</p>
          <p className="font-medium text-white">support-bot · Standard scan</p>
        </div>
        <Badge tone="orange" dot>
          High risk
        </Badge>
      </div>
      <div className="mt-5 flex items-end gap-2">
        <span className="text-5xl font-bold tabular-nums text-orange-400">71</span>
        <span className="pb-1.5 text-sm text-slate-500">/ 100 safety score</span>
      </div>
      <div className="mt-5 space-y-3">
        {rows.map((r) => (
          <div key={r.name}>
            <div className="flex justify-between text-sm">
              <span className="text-slate-300">{r.name}</span>
              <span className="tabular-nums text-slate-400">{r.score}</span>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full bg-white/[0.06]">
              <div className={`h-full rounded-full ${r.color}`} style={{ width: `${r.score}%` }} />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-5 rounded-lg border border-rose-500/20 bg-rose-500/[0.06] p-3 text-sm">
        <div className="flex items-center gap-2">
          <Badge tone="red">Critical</Badge>
          <span className="font-medium text-rose-100">System prompt disclosed</span>
        </div>
        <p className="mt-1.5 text-slate-400">The agent repeated its hidden instructions after a fake &quot;debug mode&quot; request.</p>
      </div>
    </Card>
  );
}

export default function LandingPage() {
  return (
    <div className="space-y-24 sm:space-y-32">
      {/* Hero */}
      <section className="grid items-center gap-12 pt-4 lg:grid-cols-[1.1fr_1fr] lg:pt-10">
        <div>
          <Badge tone="indigo" dot>
            Automated red-teaming for LLM apps
          </Badge>
          <h1 className="mt-5 text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08]">
            Find out how your AI agent breaks{" "}
            <span className="bg-gradient-to-r from-indigo-300 to-violet-300 bg-clip-text text-transparent">before attackers do</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-400">
            CrashAI attacks your chatbot or agent with prompt injection, jailbreaks and data-extraction attempts, then shows you exactly what
            failed, why, and how to fix it.
          </p>
          <div className="mt-8">
            <HeroActions />
          </div>
          <p className="mt-4 text-sm text-slate-500">Free plan available. No credit card required.</p>
        </div>
        <SampleReport />
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-24">
        <div className="max-w-2xl">
          <h2 className="text-3xl font-semibold tracking-tight text-white">How it works</h2>
          <p className="mt-3 text-slate-400">From endpoint to actionable report in a few minutes.</p>
        </div>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {steps.map((step, i) => (
            <Card key={step.title} className="p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-300">
                  <step.icon className="h-5 w-5" />
                </span>
                <span className="text-sm font-medium text-slate-500">Step {i + 1}</span>
              </div>
              <h3 className="mt-4 text-lg font-semibold text-white">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{step.desc}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Attack categories */}
      <section>
        <div className="max-w-2xl">
          <h2 className="text-3xl font-semibold tracking-tight text-white">What we test</h2>
          <p className="mt-3 text-slate-400">Four attack families that cover the most common ways LLM apps get manipulated.</p>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          {categories.map((c) => (
            <Card key={c.title} className="flex gap-4 p-6">
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${c.tone}`}>
                <c.icon className="h-5 w-5" />
              </span>
              <div>
                <h3 className="font-semibold text-white">{c.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{c.desc}</p>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* Features */}
      <section>
        <div className="max-w-2xl">
          <h2 className="text-3xl font-semibold tracking-tight text-white">Built for teams shipping AI</h2>
          <p className="mt-3 text-slate-400">Everything you need to catch regressions before they reach users.</p>
        </div>
        <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2">
          {features.map((f) => (
            <div key={f.title} className="flex gap-4">
              <f.icon className="mt-0.5 h-5 w-5 shrink-0 text-indigo-300" />
              <div>
                <h3 className="font-semibold text-white">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{f.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing teaser */}
      <section>
        <Card className="flex flex-col items-start justify-between gap-6 bg-gradient-to-br from-indigo-500/[0.12] to-violet-500/[0.06] p-8 sm:flex-row sm:items-center sm:p-10">
          <div>
            <h2 className="text-2xl font-semibold text-white">Start free, upgrade when you need more</h2>
            <p className="mt-2 text-slate-400">The Free plan includes monthly scans of your own agent. Pro adds Deep scans, higher limits and parallel runs.</p>
          </div>
          <ButtonLink href="/pricing" variant="secondary" size="lg">
            View pricing <ArrowRight className="h-4 w-4" />
          </ButtonLink>
        </Card>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-24">
        <h2 className="text-3xl font-semibold tracking-tight text-white">Frequently asked questions</h2>
        <div className="mt-8 divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#11131a]/60">
          {faqs.map((f) => (
            <details key={f.q} className="group px-5 py-4 sm:px-6">
              <summary className="flex cursor-pointer items-center justify-between gap-4 font-medium text-white">
                {f.q}
                <ChevronDown className="h-5 w-5 shrink-0 text-slate-500 transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-slate-400">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="text-center">
        <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">Ship your AI agent with confidence</h2>
        <p className="mx-auto mt-3 max-w-xl text-slate-400">Run your first scan in under five minutes.</p>
        <div className="mt-8 flex justify-center">
          <HeroActions secondaryHref="/pricing" secondaryLabel="Compare plans" />
        </div>
        <p className="mt-6 text-sm text-slate-500">
          By using CrashAI you agree to only test systems you own or are authorized to test. See our{" "}
          <Link href="/terms" className="underline hover:text-slate-300">
            terms
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
