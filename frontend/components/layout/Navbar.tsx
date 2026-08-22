"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Shield, Terminal, LayoutDashboard, ExternalLink, Zap } from "lucide-react";
import { getHealth } from "@/lib/api";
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
    <header className="sticky top-0 z-50 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand */}
        <div className="flex items-center space-x-8">
          <Link href="/" className="flex items-center space-x-2.5 group">
            <div className="relative p-2 rounded-lg bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/30 group-hover:border-cyan-400/60 transition-all shadow-[0_0_15px_rgba(6,182,212,0.2)]">
              <Shield className="h-5 w-5 text-cyan-400 transition-transform group-hover:scale-110" />
              <div className="absolute inset-0 bg-cyan-400/10 blur-sm rounded-lg -z-10" />
            </div>
            <div className="flex flex-col">
              <span className="font-mono font-bold text-lg tracking-wider text-slate-100 flex items-center gap-1.5">
                CRASH<span className="text-cyan-400">AI</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">
                  ENGINE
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
                    "flex items-center space-x-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-all",
                    isActive
                      ? "bg-slate-800/80 text-cyan-400 border border-slate-700 shadow-sm"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-900/60"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right side actions & API Status */}
        <div className="flex items-center space-x-4">
          <a
            href="https://surprising-freedom-production-4386.up.railway.app/docs"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:flex items-center space-x-1.5 px-3 py-1.5 text-xs text-slate-400 hover:text-cyan-400 border border-slate-800 rounded-lg hover:border-slate-700 bg-slate-900/40 transition-colors"
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>API Docs</span>
            <ExternalLink className="h-3 w-3 opacity-60" />
          </a>

          {/* API Status Pill */}
          <div
            className={cn(
              "flex items-center space-x-2 px-3 py-1 rounded-full text-xs font-mono border transition-all",
              apiConnected === true
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.15)]"
                : apiConnected === false
                ? "bg-red-500/10 border-red-500/30 text-red-400 animate-pulse"
                : "bg-slate-800/60 border-slate-700 text-slate-400"
            )}
            title={
              apiConnected === true
                ? `FastAPI Engine Connected (v${apiVersion || "1.0.0"})`
                : "FastAPI Engine Offline (start uvicorn on port 8000)"
            }
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                apiConnected === true
                  ? "bg-emerald-400 animate-pulse"
                  : apiConnected === false
                  ? "bg-red-400"
                  : "bg-slate-400"
              )}
            />
            <span className="hidden sm:inline">
              {apiConnected === true
                ? "API Connected"
                : apiConnected === false
                ? "API Offline"
                : "Connecting..."}
            </span>
          </div>

          <Link
            href="/test"
            className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 shadow-md shadow-cyan-500/20 transition-all active:scale-95"
          >
            <Zap className="h-3.5 w-3.5 fill-current" />
            <span>Run Test</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
