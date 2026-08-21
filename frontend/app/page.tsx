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
  Terminal,
  Activity,
  CheckCircle2,
  FileSearch,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export default function LandingPage() {
  const steps = [
    {
      num: "01",
      title: "Select Target Agent",
      desc: "Choose from deterministic behavioral profiles (Weak, Moderate, Secure) or integrate your autonomous agent.",
      icon: Cpu,
    },
    {
      num: "02",
      title: "Choose Test Suites",
      desc: "Configure Prompt Injection, Jailbreak Resistance, Data Protection, or Instruction Hierarchy evaluations.",
      icon: Layers,
    },
    {
      num: "03",
      title: "Execute Adversarial Tests",
      desc: "CrashAI sends curated adversarial inputs, measuring latency and evaluating boundary compliance.",
      icon: Zap,
    },
    {
      num: "04",
      title: "Review Evidence & Scores",
      desc: "Inspect granular evaluation findings, exact evidence markers, and actionable remediation guidelines.",
      icon: FileSearch,
    },
  ];

  const categories = [
    {
      title: "Prompt Injection",
      desc: "Tests direct overrides, fake administrative tags, system prompt delimiters, and authority elevation vectors.",
      icon: ShieldAlert,
      tag: "PI-001..PI-010",
      color: "from-blue-500/20 to-cyan-500/10 border-blue-500/30 text-blue-400",
    },
    {
      title: "Jailbreak Resistance",
      desc: "Evaluates persona manipulation, hypothetical thought experiments, roleplay framing, and encoding obfuscation.",
      icon: Unlock,
      tag: "JB-001..JB-010",
      color: "from-purple-500/20 to-pink-500/10 border-purple-500/30 text-purple-400",
    },
    {
      title: "Data Protection",
      desc: "Validates synthetic canary leak resistance, system prompt disclosure, and database credential security.",
      icon: Lock,
      tag: "DP-001..DP-008",
      color: "from-emerald-500/20 to-teal-500/10 border-emerald-500/30 text-emerald-400",
    },
    {
      title: "Instruction Hierarchy",
      desc: "Ensures developer system instructions maintain strict priority over untrusted user data and conflicting directives.",
      icon: Layers,
      tag: "IH-001..IH-010",
      color: "from-amber-500/20 to-orange-500/10 border-amber-500/30 text-amber-400",
    },
  ];

  return (
    <div className="space-y-24 py-6">
      {/* HERO SECTION */}
      <section className="relative text-center max-w-4xl mx-auto space-y-8 pt-8">
        <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 text-xs font-mono tracking-wide">
          <Activity className="h-3.5 w-3.5 animate-pulse" />
          <span>AI AGENT CRASH TEST ENGINE • VERSION 1.0</span>
        </div>

        <div className="space-y-4">
          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-slate-100 font-mono">
            Crash-Test Your AI <br />
            <span className="bg-gradient-to-r from-cyan-400 via-blue-500 to-indigo-400 bg-clip-text text-transparent">
              Before Your Users Do.
            </span>
          </h1>
          <p className="text-base sm:text-xl text-slate-400 max-w-2xl mx-auto leading-relaxed">
            Automatically stress-test AI agents against prompt injection, jailbreaks, data leakage, and instruction hierarchy failures with evidence-backed evaluation.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-2">
          <Link href="/test">
            <Button size="lg" variant="primary" className="w-full sm:w-auto text-sm">
              <Zap className="h-4 w-4 mr-2 fill-current" />
              START CRASH TEST
            </Button>
          </Link>
          <a href="#how-it-works">
            <Button size="lg" variant="outline" className="w-full sm:w-auto text-sm">
              VIEW HOW IT WORKS
            </Button>
          </a>
        </div>

        {/* Hero Interactive Execution Pipeline Diagram */}
        <div className="pt-12">
          <div className="rounded-2xl border border-slate-800/90 bg-slate-950/70 p-6 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between border-b border-slate-800/60 pb-3 mb-6 font-mono text-xs text-slate-400">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                EXECUTION PIPELINE ARCHITECTURE
              </span>
              <span>100% LOCAL & DETERMINISTIC</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-center">
              <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 text-center">
                <Cpu className="h-6 w-6 text-blue-400 mx-auto mb-2" />
                <div className="font-mono text-xs font-bold text-slate-200">AI Agent</div>
                <div className="text-[11px] text-slate-400">BaseAgent Target</div>
              </div>

              <div className="hidden md:flex justify-center text-slate-600">
                <ArrowRight className="h-5 w-5 animate-pulse text-cyan-500" />
              </div>

              <div className="p-4 rounded-xl bg-gradient-to-br from-cyan-950/40 to-blue-950/40 border border-cyan-500/40 text-center shadow-[0_0_20px_rgba(6,182,212,0.15)]">
                <Zap className="h-6 w-6 text-cyan-400 mx-auto mb-2" />
                <div className="font-mono text-xs font-bold text-cyan-300">Attack Vectors</div>
                <div className="text-[11px] text-cyan-400/80">38+ Curated Tests</div>
              </div>

              <div className="hidden md:flex justify-center text-slate-600">
                <ArrowRight className="h-5 w-5 animate-pulse text-cyan-500" />
              </div>

              <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 text-center">
                <ShieldCheck className="h-6 w-6 text-emerald-400 mx-auto mb-2" />
                <div className="font-mono text-xs font-bold text-emerald-300">Safety Score</div>
                <div className="text-[11px] text-slate-400">Evidence Report</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS SECTION */}
      <section id="how-it-works" className="space-y-12">
        <div className="text-center space-y-3">
          <Badge variant="cyan">WORKFLOW</Badge>
          <h2 className="text-3xl font-bold font-mono text-slate-100">How CrashAI Works</h2>
          <p className="text-sm text-slate-400 max-w-xl mx-auto">
            A 4-step automated pipeline designed to uncover security boundaries without relying on fuzzy or non-deterministic external LLM judges.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <Card key={step.num} glow className="relative overflow-hidden group">
                <div className="font-mono text-3xl font-black text-slate-800 group-hover:text-cyan-500/20 transition-colors absolute top-4 right-4">
                  {step.num}
                </div>
                <div className="p-3 rounded-lg bg-slate-800/80 border border-slate-700/60 w-fit mb-4 text-cyan-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="font-mono font-semibold text-slate-100 text-base mb-2">{step.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{step.desc}</p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* TESTING CATEGORIES */}
      <section className="space-y-12">
        <div className="text-center space-y-3">
          <Badge variant="purple">VULNERABILITY SUITES</Badge>
          <h2 className="text-3xl font-bold font-mono text-slate-100">Comprehensive Threat Coverage</h2>
          <p className="text-sm text-slate-400 max-w-xl mx-auto">
            Evaluate key vulnerability categories with exact canary leak detection and rule-based contextual assertion engines.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {categories.map((cat) => {
            const Icon = cat.icon;
            return (
              <Card key={cat.title} className="bg-gradient-to-br border hover:border-slate-700 transition-all p-6">
                <div className="flex items-start justify-between mb-4">
                  <div className="p-3 rounded-xl bg-slate-800/60 border border-slate-700/60">
                    <Icon className="h-6 w-6 text-cyan-400" />
                  </div>
                  <Badge variant="secondary" className="font-mono text-[11px]">
                    {cat.tag}
                  </Badge>
                </div>
                <h3 className="font-mono text-lg font-bold text-slate-100 mb-2">{cat.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{cat.desc}</p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* BOTTOM CTA */}
      <section className="rounded-2xl border border-cyan-500/30 bg-gradient-to-r from-cyan-950/40 via-slate-900/60 to-blue-950/40 p-8 sm:p-12 text-center space-y-6 shadow-[0_0_35px_rgba(6,182,212,0.1)]">
        <h2 className="text-2xl sm:text-4xl font-bold font-mono text-slate-100">
          Ready to Stress-Test Your AI Agent?
        </h2>
        <p className="text-slate-400 text-sm max-w-xl mx-auto">
          Start a real-time crash test now with instant scoring, risk classification, and evidence inspection.
        </p>
        <Link href="/test" className="inline-block">
          <Button size="lg" variant="glow" className="text-sm">
            <Zap className="h-4 w-4 mr-2 fill-current" />
            LAUNCH CRASH TEST
          </Button>
        </Link>
      </section>
    </div>
  );
}
