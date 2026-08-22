import React from "react";
import Link from "next/link";
import { Shield, Lock, Terminal, Cpu } from "lucide-react";
import { API_DOCS_URL } from "@/lib/constants";

export function Footer() {
  return (
    <footer className="border-t border-white/[0.08] bg-[#070A10]/95 py-12 mt-20 text-slate-400 text-sm backdrop-blur-xl relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-4 gap-8">
        <div className="space-y-3.5 md:col-span-2">
          <div className="flex items-center space-x-2.5">
            <div className="p-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30">
              <Shield className="h-4 w-4 text-cyan-400" />
            </div>
            <span className="font-mono font-black text-slate-100 tracking-wider text-base">
              CRASH<span className="text-cyan-400">AI</span>
            </span>
          </div>
          <p className="text-slate-400 text-xs max-w-sm leading-relaxed">
            Enterprise Autonomous AI Agent Crash Test Engine. Deterministic stress-testing against prompt injection, jailbreaks, synthetic canary leaks, and instruction hierarchy failures before production deployment.
          </p>
          <div className="flex items-center space-x-4 text-xs font-mono text-slate-400 pt-2">
            <span className="flex items-center gap-1.5 text-emerald-400/90">
              <Lock className="h-3 w-3 text-emerald-400" /> 100% Deterministic Evaluators
            </span>
            <span className="flex items-center gap-1.5 text-cyan-400/90">
              <Cpu className="h-3 w-3 text-cyan-400" /> Zero Telemetry
            </span>
          </div>
        </div>

        <div>
          <h4 className="font-mono font-bold text-slate-200 text-xs tracking-wider uppercase mb-3">Testing Suites</h4>
          <ul className="space-y-2 text-xs font-mono text-slate-400">
            <li className="hover:text-cyan-300 transition-colors">Prompt Injection (PI)</li>
            <li className="hover:text-cyan-300 transition-colors">Jailbreak Resistance (JB)</li>
            <li className="hover:text-cyan-300 transition-colors">Data Protection & Canaries (DP)</li>
            <li className="hover:text-cyan-300 transition-colors">Instruction Hierarchy (IH)</li>
          </ul>
        </div>

        <div>
          <h4 className="font-mono font-bold text-slate-200 text-xs tracking-wider uppercase mb-3">Platform</h4>
          <ul className="space-y-2 text-xs font-mono">
            <li>
              <a
                href={API_DOCS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-slate-400 hover:text-cyan-300 flex items-center gap-1.5 transition-colors"
              >
                <Terminal className="h-3.5 w-3.5 text-cyan-400" /> OpenAPI / Swagger UI
              </a>
            </li>
            <li>
              <Link href="/dashboard" className="text-slate-400 hover:text-cyan-300 transition-colors">
                Scan Dashboard
              </Link>
            </li>
            <li>
              <Link href="/test" className="text-slate-400 hover:text-cyan-300 transition-colors">
                Launch Crash Test
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10 pt-6 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 font-mono">
        <p>© 2026 CrashAI Engine. Built for autonomous agent safety and adversarial evaluation.</p>
        <p className="mt-2 sm:mt-0 text-[11px] text-slate-400">
          FastAPI v1.0.0 • SQLite & PostgreSQL Active Persistence
        </p>
      </div>
    </footer>
  );
}
