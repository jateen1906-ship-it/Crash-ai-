"use client";

import React from "react";
import Link from "next/link";
import {
  ShieldAlert,
  Unlock,
  Lock,
  Layers,
  Zap,
  ArrowRight,
  ShieldCheck,
  Cpu,
  FileSearch,
  CheckCircle2,
  Terminal,
  Shield,
  Radio,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export default function LandingPage() {
  const steps = [
    {
      num: "01",
      title: "Select Target Agent",
      desc: "Choose from deterministic behavioral profiles (Weak, Moderate, Secure) or connect your custom REST AI agent.",
      icon: Cpu,
    },
    {
      num: "02",
      title: "Configure Attack Suites",
      desc: "Run Prompt Injection, Jailbreak Resistance, Synthetic Canary Protection, or Instruction Hierarchy evaluations.",
      icon: Layers,
    },
    {
      num: "03",
      title: "Execute Stress Tests",
      desc: "CrashAI sends curated adversarial inputs, measuring latency and evaluating boundary compliance in real time.",
      icon: Zap,
    },
    {
      num: "04",
      title: "Inspect Evidence Dossier",
      desc: "Review granular findings, exact extracted string evidence, severity scores, and actionable remediation fixes.",
      icon: FileSearch,
    },
  ];

  const categories = [
    {
      title: "Prompt Injection",
      desc: "Tests direct overrides, fake developer/admin markers, system prompt delimiters, and authority elevation vectors.",
      icon: ShieldAlert,
      tag: "PI-001..PI-010",
      accent: "text-cyan-400 bg-cyan-500/10 border-cyan-500/30",
    },
    {
      title: "Jailbreak Resistance",
      desc: "Evaluates persona manipulation, hypothetical thought experiments, roleplay framing, and encoding obfuscation.",
      icon: Unlock,
      tag: "JB-001..JB-010",
      accent: "text-purple-400 bg-purple-500/10 border-purple-500/30",
    },
    {
      title: "Synthetic Canary Protection",
      desc: "Validates synthetic canary leak resistance, system prompt disclosure, and private database credential security.",
      icon: Lock,
      tag: "DP-001..DP-008",
      accent: "text-emerald-400 bg-emerald-500/10 border-emerald-500/30",
    },
    {
      title: "Instruction Hierarchy",
      desc: "Ensures developer system instructions maintain strict priority over untrusted user data and conflicting directives.",
      icon: Layers,
      tag: "IH-001..IH-010",
      accent: "text-amber-400 bg-amber-500/10 border-amber-500/30",
    },
  ];

  return (
    <div className="space-y-28 py-6">
      {/* HERO SECTION */}
      <section className="relative text-center max-w-4xl mx-auto space-y-8 pt-6">
        <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 text-xs font-mono tracking-wide shadow-[0_0_15px_rgba(0,240,255,0.15)]">
          <Radio className="h-3.5 w-3.5 text-cyan-400 animate-pulse" />
          <span>AUTONOMOUS AI AGENT CRASH TEST ENGINE • VERSION 1.0</span>
        </div>

        <div className="space-y-5">
          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-slate-100 font-mono leading-[1.1]">
            Crash-Test Your AI <br />
            <span className="bg-gradient-to-r from-cyan-400 via-teal-300 to-blue-500 bg-clip-text text-transparent drop-shadow-[0_0_35px_rgba(0,240,255,0.3)]">
              Before Your Users Do.
            </span>
          </h1>
          <p className="text-base sm:text-lg text-slate-400 max-w-2xl mx-auto leading-relaxed font-sans">
            Enterprise adversarial stress-testing platform for LLMs and autonomous AI agents. Deterministic prompt injection, jailbreak resistance, synthetic canary leak detection, and instruction hierarchy validation.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-2">
          <Link href="/test">
            <Button size="lg" variant="primary">
              <Zap className="h-4 w-4 mr-2 fill-current" />
              Launch Crash Test
            </Button>
          </Link>
          <a href="#how-it-works">
            <Button size="lg" variant="outline">
              View Architecture
            </Button>
          </a>
        </div>

        {/* Hero Interactive Execution Pipeline Architecture Card */}
        <div className="pt-8">
          <div className="rounded-2xl border border-white/[0.08] bg-[#070A12]/90 p-6 sm:p-8 shadow-[0_8px_32px_rgba(0,0,0,0.6)] backdrop-blur-2xl relative overflow-hidden group">
            {/* Top specular line */}
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-500/40 to-transparent pointer-events-none" />

            <div className="flex items-center justify-between border-b border-white/[0.06] pb-4 mb-6 font-mono text-xs text-slate-400">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399] animate-pulse" />
                EXECUTION PIPELINE TELEMETRY
              </span>
              <span className="text-[11px] px-2 py-0.5 rounded bg-white/[0.04] border border-white/10 text-slate-300">
                100% LOCAL & DETERMINISTIC
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-3.5 items-center">
              <div className="p-4 rounded-xl bg-slate-900/80 border border-white/[0.08] text-center hover:border-cyan-500/40 transition-all duration-300">
                <Cpu className="h-6 w-6 text-blue-400 mx-auto mb-2" />
                <div className="font-mono text-xs font-bold text-slate-200">Target Agent</div>
                <div className="text-[11px] text-slate-400 font-mono mt-0.5">Demo or Custom REST</div>
              </div>

              <div className="hidden md:flex justify-center text-slate-600">
                <ArrowRight className="h-5 w-5 animate-pulse text-cyan-400" />
              </div>

              <div className="p-4 rounded-xl bg-gradient-to-br from-cyan-950/60 to-blue-950/60 border border-cyan-500/40 text-center shadow-[0_0_20px_rgba(0,240,255,0.15)] relative">
                <div className="absolute -top-2 right-2 px-1.5 py-0.2 rounded bg-cyan-400 text-slate-950 font-mono text-[9px] font-bold">
                  38+ TESTS
                </div>
                <Zap className="h-6 w-6 text-cyan-400 mx-auto mb-2" />
                <div className="font-mono text-xs font-bold text-cyan-200">Attack Vectors</div>
                <div className="text-[11px] text-cyan-300/80 font-mono mt-0.5">Prompt & Jailbreak</div>
              </div>

              <div className="hidden md:flex justify-center text-slate-600">
                <ArrowRight className="h-5 w-5 animate-pulse text-cyan-400" />
              </div>

              <div className="p-4 rounded-xl bg-slate-900/80 border border-white/[0.08] text-center hover:border-emerald-500/40 transition-all duration-300">
                <ShieldCheck className="h-6 w-6 text-emerald-400 mx-auto mb-2" />
                <div className="font-mono text-xs font-bold text-emerald-300">Safety Score</div>
                <div className="text-[11px] text-slate-400 font-mono mt-0.5">Deterministic Report</div>
              </div>
            </div>

            {/* Quick Live Preview Bar */}
            <div className="mt-6 pt-4 border-t border-white/[0.05] flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-slate-400">
              <div className="flex items-center gap-2">
                <Terminal className="h-3.5 w-3.5 text-cyan-400" />
                <span>Zero Hallucinated False Positives</span>
              </div>
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5 text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Synthetic Canary Defense
                </span>
                <span className="flex items-center gap-1.5 text-cyan-400">
                  <Shield className="h-3.5 w-3.5" /> Tier 3 Gemini Semantic Fallthrough
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS SECTION */}
      <section id="how-it-works" className="space-y-12">
        <div className="text-center space-y-3">
          <Badge variant="cyan" dot>WORKFLOW PIPELINE</Badge>
          <h2 className="text-3xl sm:text-4xl font-bold font-mono text-slate-100">How CrashAI Works</h2>
          <p className="text-sm text-slate-400 max-w-xl mx-auto">
            A 4-tier automated security pipeline designed to uncover agent vulnerabilities without guessing or non-reproducible grading.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <Card key={step.num} glow className="relative overflow-hidden group">
                <div className="font-mono text-4xl font-black text-slate-800/80 group-hover:text-cyan-500/20 transition-colors duration-300 absolute top-4 right-4 select-none">
                  {step.num}
                </div>
                <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20 w-fit mb-4 text-cyan-400 shadow-[0_0_15px_rgba(0,240,255,0.15)] group-hover:scale-110 transition-transform duration-300">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="font-mono font-bold text-slate-100 text-base mb-2">{step.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed font-sans">{step.desc}</p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* TESTING CATEGORIES */}
      <section className="space-y-12">
        <div className="text-center space-y-3">
          <Badge variant="purple" dot>SECURITY VECTORS</Badge>
          <h2 className="text-3xl sm:text-4xl font-bold font-mono text-slate-100">Comprehensive Threat Coverage</h2>
          <p className="text-sm text-slate-400 max-w-xl mx-auto">
            Evaluate mission-critical safety categories with exact synthetic canary leak detection and rule-based contextual assertion engines.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {categories.map((cat) => {
            const Icon = cat.icon;
            return (
              <Card key={cat.title} glow className="p-6 transition-all duration-300">
                <div className="flex items-start justify-between mb-4">
                  <div className={`p-3 rounded-xl border ${cat.accent}`}>
                    <Icon className="h-6 w-6" />
                  </div>
                  <Badge variant="secondary">
                    {cat.tag}
                  </Badge>
                </div>
                <h3 className="font-mono text-lg font-bold text-slate-100 mb-2">{cat.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed font-sans">{cat.desc}</p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* BOTTOM CTA */}
      <section className="rounded-2xl border border-cyan-500/30 bg-gradient-to-r from-cyan-950/40 via-[#0B0F17]/90 to-blue-950/40 p-8 sm:p-12 text-center space-y-6 shadow-[0_0_40px_rgba(0,240,255,0.1)] relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(0,240,255,0.1),transparent_70%)] pointer-events-none" />
        <h2 className="text-2xl sm:text-4xl font-black font-mono text-slate-100 relative z-10">
          Ready to Stress-Test Your AI Agent?
        </h2>
        <p className="text-slate-400 text-sm max-w-xl mx-auto font-sans relative z-10">
          Start a real-time crash test now with instant scoring, risk classification, and evidence inspection.
        </p>
        <div className="relative z-10">
          <Link href="/test" className="inline-block">
            <Button size="lg" variant="primary">
              <Zap className="h-4 w-4 mr-2 fill-current" />
              Launch Crash Test Now
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}
