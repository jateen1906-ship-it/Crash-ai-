import type { Metadata } from "next";
import React from "react";
import Link from "next/link";
import { AttackConsole } from "@/components/marketing/AttackConsole";
import { AttackFamilies } from "@/components/marketing/AttackFamilies";
import { AttackTicker } from "@/components/marketing/AttackTicker";
import { Faq } from "@/components/marketing/Faq";
import { HeroActions } from "@/components/marketing/HeroActions";
import { HeroIntercept } from "@/components/marketing/HeroIntercept";
import { HeroLight } from "@/components/marketing/HeroLight";
import { HeroSparks } from "@/components/marketing/HeroSparks";
import { HowItWorks } from "@/components/marketing/HowItWorks";
import { FAQS } from "@/components/marketing/landing-data";
import { ReportShowcase } from "@/components/marketing/ReportShowcase";
import { ScrollWords } from "@/components/marketing/ScrollWords";
import { Heading, Section } from "@/components/marketing/Section";
import { CrackWord } from "@/components/motion/CrackWord";
import { PointerSpotlight, Tilt } from "@/components/motion/Interactive";
import { SmoothScroll } from "@/components/motion/SmoothScroll";
import { SplitWords } from "@/components/motion/Split";
import { APP_NAME, SITE_DESCRIPTION, SITE_URL, SUPPORT_EMAIL } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { gradientSlice, TONES, wordSlices } from "@/components/marketing/palette";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const d = (ms: number) => ({ "--d": ms }) as React.CSSProperties;

const ACCENT_WORDS = ["on", "purpose."];
const ACCENT_SLICES = wordSlices(ACCENT_WORDS);
const accentGradient = (word: string) => {
  const slice = ACCENT_SLICES[ACCENT_WORDS.indexOf(word)];
  return gradientSlice(TONES.sunset, slice[0], slice[1]);
};

const HEADLINE: { word: string; accent?: boolean; breakBefore?: boolean; crack?: boolean }[] = [
  { word: "We" },
  { word: "break", crack: true },
  { word: "AI" },
  { word: "agents" },
  { word: "on", accent: true, breakBefore: true },
  { word: "purpose.", accent: true },
];

const REPORT_POINTS = [
  { term: "The exact prompt.", detail: "Copy it and reproduce the failure yourself." },
  { term: "The full reply.", detail: "What your agent sent back, with the part that gave it away marked." },
  { term: "Why it got that result.", detail: "The signal that tripped the check, like a planted canary value turning up in the reply." },
  { term: "What to change.", detail: "A specific fix for that finding." },
  { term: "Easy to pass on.", detail: "Download the JSON for your pipeline or print a clean PDF for everyone else." },
];

function JsonLd() {
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: APP_NAME,
        url: SITE_URL,
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        name: APP_NAME,
        url: SITE_URL,
        publisher: { "@id": `${SITE_URL}/#organization` },
      },
      {
        "@type": "SoftwareApplication",
        name: APP_NAME,
        url: SITE_URL,
        description: SITE_DESCRIPTION,
        applicationCategory: "SecurityApplication",
        operatingSystem: "Web",
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD", description: "Free plan" },
        publisher: { "@id": `${SITE_URL}/#organization` },
      },
      {
        "@type": "FAQPage",
        mainEntity: FAQS.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

export default function LandingPage() {
  return (
    <>
      <JsonLd />
      <SmoothScroll />
      <PointerSpotlight />
      <div aria-hidden className="scroll-progress" />
      <div aria-hidden className="aurora">
        <span />
        <span />
        <span />
        <span />
      </div>

      {/* Hero */}
      <section aria-labelledby="hero-title" className="relative -mt-16 overflow-hidden pt-16">
        <div className="absolute inset-0 [mask-image:linear-gradient(to_bottom,#000_62%,transparent_98%)]">
          <div className="scroll-drift absolute inset-0">
            <HeroLight />
          </div>
          <HeroSparks className="absolute inset-0 h-full w-full" />
        </div>
        <div className="relative mx-auto max-w-6xl px-5 sm:px-8">
          <div className="hero-exit pb-16 pt-12 sm:pb-20 sm:pt-20 lg:pt-24">
            <HeroIntercept />
            <h1
              id="hero-title"
              className="mt-9 max-w-[15ch] font-display text-[3.5rem] leading-[0.94] tracking-[-0.012em] text-white sm:max-w-none sm:text-[5.4rem] lg:text-[7rem]"
            >
              {HEADLINE.map((w, i) => (
                <React.Fragment key={w.word}>
                  {w.breakBefore && <br className="hidden sm:block" />}
                  <span className="word-mask">
                    <span
                      className={cn("word-rise", w.accent && "sheen text-grad")}
                      data-text={w.accent ? w.word : undefined}
                      style={{ "--i": i, ...(w.accent ? { backgroundImage: accentGradient(w.word) } : {}) } as React.CSSProperties}
                    >
                      {w.crack ? <CrackWord text={w.word} /> : w.word}
                    </span>
                  </span>{" "}
                </React.Fragment>
              ))}
            </h1>
            <p className="load-rise mt-8 max-w-[36rem] text-pretty text-[17px] leading-relaxed text-slate-300 sm:text-[19px]" style={d(560)}>
              CrashAI sends your agent the messages strangers will eventually try: injected instructions, fake admin notes, role-play
              jailbreaks, polite requests for its system prompt. Then it shows you every reply that gave something away, and what to
              change.
            </p>
            <div className="load-rise mt-10" style={d(700)}>
              <HeroActions />
            </div>
            <p className="load-rise mt-6 flex items-center gap-2 text-[13px] text-slate-500" style={d(820)}>
              <span aria-hidden className="h-1 w-1 rounded-full bg-emerald-400/80" />
              10 free scans a month. No card needed.
            </p>
          </div>

          <div className="scroll-tilt pb-20 sm:pb-28">
            <div className="load-rise-console relative" style={d(900)}>
              <div aria-hidden className="console-glow" />
              <Tilt max={2.6}>
                <AttackConsole />
              </Tilt>
            </div>
          </div>
        </div>
      </section>

      {/* Lines from the attack library */}
      <section aria-label="Lines from the attack library" className="relative pb-8 pt-6 sm:pt-10">
        <AttackTicker />
        <p className="mx-auto mt-8 max-w-6xl px-5 text-[13px] text-slate-500 sm:px-8">
          Real lines from the attack library. A deep scan sends 58 of them.
        </p>
      </section>

      {/* Why */}
      <section aria-label="Why CrashAI exists" className="relative">
        <div className="mx-auto max-w-6xl px-5 py-28 sm:px-8 sm:py-44">
          <ScrollWords
            className="max-w-[22ch] font-display text-[2.2rem] leading-[1.1] tracking-[-0.012em] text-white sm:max-w-[24ch] sm:text-[3.4rem] lg:text-[4.1rem]"
            segments={[
              { text: "You gave your agent a system prompt, a few tools and a polite voice." },
              { text: "Then strangers start typing.", tone: "sunset" },
              {
                text: "They paste orders into support tickets, claim to be your developer, and ask very nicely for the hidden prompt. CrashAI tries all of it first and writes down every place your agent gave in.",
              },
            ]}
          />
        </div>
      </section>

      {/* How it works */}
      <Section id="how-it-works" labelledBy="how-title" innerClassName="pt-8 sm:pt-12">
        <Heading
          id="how-title"
          title="It talks to your agent the way your users do."
          accent="the way your users do."
          tone="tide"
          aside="Over HTTPS, through the endpoint your app already calls. Nothing to install."
        />
        <div className="mt-16 lg:mt-6">
          <HowItWorks />
        </div>
      </Section>

      {/* Attack families */}
      <section id="attacks" aria-labelledby="attacks-title" className="relative scroll-mt-20 overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,transparent,#000_10%,#000_86%,transparent)]">
          <div className="parallax-y absolute -left-40 top-[12%] h-[28rem] w-[28rem] rounded-full bg-[#ff8a5c]/[0.1] blur-[130px]" />
          <div className="parallax-y absolute -left-48 top-[38%] h-[30rem] w-[30rem] rounded-full bg-[#b49cff]/[0.12] blur-[130px]" />
          <div className="parallax-y absolute -right-40 top-[30%] h-[26rem] w-[26rem] rounded-full bg-[#ff5d8f]/[0.08] blur-[130px]" />
          <div className="parallax-y absolute -right-48 top-[58%] h-[30rem] w-[30rem] rounded-full bg-[#f0c35a]/[0.09] blur-[130px]" />
          <div className="parallax-y absolute -left-32 top-[78%] h-[26rem] w-[26rem] rounded-full bg-[#60a0ff]/[0.1] blur-[130px]" />
        </div>
        <div className="relative mx-auto max-w-6xl px-5 py-24 sm:px-8 sm:py-32">
          <Heading
            id="attacks-title"
            title="Four ways agents get talked into things."
            accent="talked into things."
            tone="bloom"
            aside="Every scan draws on the same library. Deeper scans send more of it."
          />
          <div className="mt-16 sm:mt-20">
            <AttackFamilies />
          </div>
        </div>
      </section>

      {/* Report */}
      <Section id="report" labelledBy="report-title">
        <div className="grid grid-cols-1 gap-14 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-20">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <Heading id="report-title" title="A report you can hand to whoever has to fix it." accent="has to fix it." tone="sun" />
            <dl className="mt-10 space-y-4 text-[15.5px] leading-relaxed">
              {REPORT_POINTS.map((p, i) => (
                <div key={p.term} data-reveal style={d(120 + i * 70)}>
                  <dt className="inline font-medium text-white">{p.term}</dt> <dd className="inline text-slate-400">{p.detail}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div data-reveal="scale" className="relative">
            <div aria-hidden className="report-glow" />
            <div className="relative">
              <ReportShowcase />
            </div>
          </div>
        </div>
      </Section>

      {/* FAQ */}
      <Section id="faq" labelledBy="faq-title">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.4fr)] lg:gap-20">
          <div>
            <Heading id="faq-title" title="Fair questions." accent="questions." tone="orchid" />
            <p data-reveal style={d(90)} className="mt-6 max-w-xs text-[15.5px] leading-relaxed text-slate-400">
              Something missing?{" "}
              {SUPPORT_EMAIL ? (
                <a href={`mailto:${SUPPORT_EMAIL}`} className="text-white underline decoration-white/30 underline-offset-4 hover:decoration-white">
                  Write to us
                </a>
              ) : (
                <Link href="/pricing" className="text-white underline decoration-white/30 underline-offset-4 hover:decoration-white">
                  See what each plan includes
                </Link>
              )}
              .
            </p>
          </div>
          <div data-reveal style={d(120)}>
            <Faq />
          </div>
        </div>
      </Section>

      {/* Closing call to action */}
      <section aria-labelledby="cta-title" className="relative overflow-hidden">
        <HeroLight variant="cta" />
        <HeroSparks className="absolute inset-0 h-full w-full [mask-image:linear-gradient(to_bottom,transparent,#000_35%)]" density={0.55} />
        <div className="relative mx-auto max-w-6xl px-5 pb-32 pt-16 sm:px-8 sm:pb-44 sm:pt-24">
          <h2
            id="cta-title"
            data-reveal-split
            className="max-w-[17ch] text-balance font-display text-[3rem] leading-[0.98] tracking-[-0.02em] text-white sm:text-[4.6rem] lg:text-[5.6rem]"
          >
            <span className="sr-only">Find out what your agent says to strangers.</span>
            <SplitWords text="Find out what your agent says" />{" "}
            <span>
              <SplitWords text="to strangers." start={6} className="sheen" tone="sunset" />
            </span>
          </h2>
          <div className="mt-12 flex flex-col gap-8 sm:flex-row sm:items-end sm:justify-between">
            <p data-reveal style={d(90)} className="max-w-md text-[17px] leading-relaxed text-slate-300">
              Start with a demo agent or your own endpoint. The free plan includes 10 scans a month.
            </p>
            <div data-reveal style={d(160)}>
              <HeroActions secondaryHref="/pricing" secondaryLabel="Compare plans" />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
