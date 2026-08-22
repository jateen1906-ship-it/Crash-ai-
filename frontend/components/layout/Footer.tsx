import React from "react";
import Link from "next/link";
import { Shield, Lock, Terminal, Cpu } from "lucide-react";
import { API_DOCS_URL } from "@/lib/constants";

export function Footer() {
  return (
    <footer className="border-t border-slate-800/80 bg-slate-950/90 py-12 mt-20 text-slate-400 text-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-4 gap-8">
        <div className="space-y-3 md:col-span-2">
          <div className="flex items-center space-x-2">
            <Shield className="h-5 w-5 text-cyan-400" />
            <span className="font-mono font-bold text-slate-100 tracking-wider text-base">
              CRASH<span className="text-cyan-400">AI</span>
            </span>
          </div>
          <p className="text-slate-400 text-xs max-w-sm leading-relaxed">
            AI Agent Crash Test Engine. Stress-test AI agents against prompt injection, jailbreaks, canary leaks, and instruction hierarchy failures before production deployment.
          </p>
          <div className="flex items-center space-x-4 text-xs font-mono text-slate-400 pt-2">
            <span className="flex items-center gap-1">
              <Lock className="h-3 w-3 text-emerald-400" /> 100% Local & Deterministic
            </span>
            <span className="flex items-center gap-1">
              <Cpu className="h-3 w-3 text-cyan-400" /> Zero Telemetry
            </span>
          </div>
        </div>

        <div>
          <h4 className="font-semibold text-slate-200 text-xs tracking-wider uppercase mb-3">Testing Suites</h4>
          <ul className="space-y-2 text-xs">
            <li className="hover:text-cyan-400 transition-colors">Prompt Injection Suite</li>
            <li className="hover:text-cyan-400 transition-colors">Jailbreak Resistance</li>
            <li className="hover:text-cyan-400 transition-colors">Synthetic Canary Protection</li>
            <li className="hover:text-cyan-400 transition-colors">Instruction Hierarchy</li>
          </ul>
        </div>

        <div>
          <h4 className="font-semibold text-slate-200 text-xs tracking-wider uppercase mb-3">Developer Platform</h4>
          <ul className="space-y-2 text-xs">
            <li>
              <a
                href={API_DOCS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-cyan-400 flex items-center gap-1 transition-colors"
              >
                <Terminal className="h-3 w-3" /> OpenAPI / Swagger UI
              </a>
            </li>
            <li>
              <Link href="/dashboard" className="hover:text-cyan-400 transition-colors">
                Scan Dashboard
              </Link>
            </li>
            <li>
              <Link href="/test" className="hover:text-cyan-400 transition-colors">
                Launch Crash Test
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 pt-6 border-t border-slate-800/40 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400">
        <p>© 2026 CrashAI Engine. Built for developer security and autonomous agent safety.</p>
        <p className="mt-2 sm:mt-0 font-mono text-[11px] text-slate-400">
          FastAPI Engine v1.0.0 • Local In-Memory Registry
        </p>
      </div>
    </footer>
  );
}
