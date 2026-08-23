"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Shield, LayoutDashboard, Zap } from "lucide-react";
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
    <header className="sticky top-0 z-50 border-b border-white/[0.08] bg-[#090A0F]/85 backdrop-blur-2xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand */}
        <div className="flex items-center space-x-8">
          <Link href="/" className="flex items-center space-x-3 group">
            <div className="relative p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/30 group-hover:border-indigo-400/70 transition-all duration-300 shadow-sm">
              <Shield className="h-5 w-5 text-indigo-400 transition-transform duration-300 group-hover:scale-110" />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono font-black text-lg tracking-wider text-slate-100 flex items-center gap-1">
                CRASH<span className="text-indigo-400">AI</span>
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-semibold tracking-wider uppercase font-mono">
                v1.0
              </span>
            </div>
          </Link>

          {/* Navigation Links */}
          <nav className="hidden md:flex items-center space-x-1.5">
            {navLinks.map((link) => {
              const Icon = link.icon;
              const isActive = pathname === link.href || pathname.startsWith(`${link.href}/`);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    "flex items-center space-x-2 px-3.5 py-1.5 rounded-lg text-xs font-mono font-semibold transition-all duration-200",
                    isActive
                      ? "bg-indigo-600/15 text-indigo-300 border border-indigo-500/30 shadow-sm"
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

        {/* Right side actions & Engine Status */}
        <div className="flex items-center space-x-3.5">
          {/* API Status Pill */}
          <div
            className={cn(
              "flex items-center space-x-2 px-3 py-1 rounded-full text-xs font-mono border transition-all duration-300 select-none",
              apiConnected === true
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                : apiConnected === false
                ? "bg-rose-500/10 border-rose-500/30 text-rose-400"
                : "bg-slate-800/50 border-white/10 text-slate-400"
            )}
            title={
              apiConnected === true
                ? `FastAPI Security Engine Connected (v${apiVersion || "1.0.0"})`
                : "FastAPI Security Engine Offline (start backend uvicorn on port 8000)"
            }
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                apiConnected === true
                  ? "bg-emerald-400 animate-pulse"
                  : apiConnected === false
                  ? "bg-rose-400"
                  : "bg-slate-400"
              )}
            />
            <span className="hidden sm:inline text-[11px] font-semibold">
              {apiConnected === true
                ? "Engine Active"
                : apiConnected === false
                ? "Engine Offline"
                : "Connecting..."}
            </span>
          </div>

          <Link
            href="/test"
            className="flex items-center space-x-1.5 px-4 py-2 rounded-lg text-xs font-mono font-bold uppercase bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm hover:shadow transition-all duration-200 active:scale-95 border border-indigo-400/30"
          >
            <Zap className="h-3.5 w-3.5 fill-current" />
            <span>Launch Test</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
