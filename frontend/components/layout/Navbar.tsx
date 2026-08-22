"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Shield, Terminal, LayoutDashboard, ExternalLink, Zap } from "lucide-react";
import { getHealth } from "@/lib/api";
import { API_DOCS_URL } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function Navbar() {
  const pathname = usePathname();
  const [apiConnected, setApiConnected] = useState<boolean | null>(null);
  const [apiVersion, setApiVersion] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    async function checkHealth() {
      try {
        const data = await getHealth();
        if (isMounted) {
          setApiConnected(data.status === "healthy");
          setApiVersion(data.version);
        }
      } catch {
        if (isMounted) {
          setApiConnected(false);
        }
      }
    }

    checkHealth();
    const interval = setInterval(checkHealth, 10000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  const navLinks = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/test", label: "New Crash Test", icon: Zap },
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.08] bg-[#05070B]/85 backdrop-blur-2xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand */}
        <div className="flex items-center space-x-8">
          <Link href="/" className="flex items-center space-x-3 group">
            <div className="relative p-2 rounded-xl bg-gradient-to-br from-cyan-500/20 via-cyan-500/10 to-blue-600/20 border border-cyan-500/30 group-hover:border-cyan-400/80 transition-all duration-300 shadow-[0_0_20px_rgba(0,240,255,0.2)] group-hover:shadow-[0_0_30px_rgba(0,240,255,0.4)]">
              <Shield className="h-5 w-5 text-cyan-400 transition-transform duration-300 group-hover:scale-110" />
              <div className="absolute inset-0 bg-cyan-400/20 blur-md rounded-xl -z-10" />
            </div>
            <div className="flex flex-col">
              <span className="font-mono font-black text-lg tracking-wider text-slate-100 flex items-center gap-1.5">
                CRASH<span className="text-cyan-400 text-glow">AI</span>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 font-semibold tracking-widest uppercase">
                  v1.0
                </span>
              </span>
            </div>
          </Link>

          {/* Navigation Links */}
          <nav className="hidden md:flex items-center space-x-1">
            {navLinks.map((link) => {
              const Icon = link.icon;
              const isActive = pathname === link.href || pathname.startsWith(`${link.href}/`);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    "flex items-center space-x-2 px-3.5 py-1.5 rounded-lg text-xs font-mono font-medium transition-all duration-200",
                    isActive
                      ? "bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 shadow-[0_0_15px_rgba(0,240,255,0.15)]"
                      : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right side actions & API Status */}
        <div className="flex items-center space-x-3.5">
          <a
            href={API_DOCS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:flex items-center space-x-1.5 px-3 py-1.5 text-xs font-mono text-slate-400 hover:text-cyan-300 border border-white/[0.08] rounded-lg hover:border-cyan-500/40 bg-white/[0.02] hover:bg-cyan-500/[0.05] transition-all duration-200"
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>API Docs</span>
            <ExternalLink className="h-3 w-3 opacity-50" />
          </a>

          {/* API Status Pill */}
          <div
            className={cn(
              "flex items-center space-x-2 px-3 py-1 rounded-full text-xs font-mono border transition-all duration-300 select-none",
              apiConnected === true
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.2)]"
                : apiConnected === false
                ? "bg-rose-500/10 border-rose-500/30 text-rose-400 animate-pulse"
                : "bg-slate-800/50 border-white/10 text-slate-400"
            )}
            title={
              apiConnected === true
                ? `FastAPI Security Engine Connected (v${apiVersion || "1.0.0"})`
                : "FastAPI Security Engine Offline (start uvicorn on port 8000)"
            }
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                apiConnected === true
                  ? "bg-emerald-400 shadow-[0_0_8px_#34d399] animate-pulse"
                  : apiConnected === false
                  ? "bg-rose-400 shadow-[0_0_8px_#f87171]"
                  : "bg-slate-400"
              )}
            />
            <span className="hidden sm:inline text-[11px] font-semibold">
              {apiConnected === true
                ? "Engine Ready"
                : apiConnected === false
                ? "Engine Offline"
                : "Connecting..."}
            </span>
          </div>

          <Link
            href="/test"
            className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold uppercase bg-gradient-to-r from-cyan-400 via-cyan-500 to-blue-600 hover:from-cyan-300 hover:to-blue-500 text-slate-950 shadow-[0_0_20px_rgba(0,240,255,0.3)] hover:shadow-[0_0_25px_rgba(0,240,255,0.5)] transition-all duration-200 active:scale-95 border border-cyan-300/40"
          >
            <Zap className="h-3.5 w-3.5 fill-current" />
            <span>Launch Test</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
