import React from "react";
import Link from "next/link";
import { Logo } from "@/components/layout/Logo";
import { APP_TAGLINE, SUPPORT_EMAIL } from "@/lib/constants";

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="no-print mt-20 border-t border-white/[0.06]">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-xs text-sm text-slate-400">
            {APP_TAGLINE}. Find prompt injection, jailbreak and data-leak weaknesses before your users do.
          </p>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-white">Product</h3>
          <ul className="mt-3 space-y-2 text-sm text-slate-400">
            <li><Link className="hover:text-white" href="/#how-it-works">How it works</Link></li>
            <li><Link className="hover:text-white" href="/pricing">Pricing</Link></li>
            <li><Link className="hover:text-white" href="/#faq">FAQ</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-white">Account</h3>
          <ul className="mt-3 space-y-2 text-sm text-slate-400">
            <li><Link className="hover:text-white" href="/signup">Create account</Link></li>
            <li><Link className="hover:text-white" href="/login">Sign in</Link></li>
            <li><Link className="hover:text-white" href="/dashboard">Dashboard</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-white">Company</h3>
          <ul className="mt-3 space-y-2 text-sm text-slate-400">
            <li><Link className="hover:text-white" href="/privacy">Privacy policy</Link></li>
            <li><Link className="hover:text-white" href="/terms">Terms of service</Link></li>
            {SUPPORT_EMAIL && (
              <li><a className="hover:text-white" href={`mailto:${SUPPORT_EMAIL}`}>Contact support</a></li>
            )}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© {year} CrashAI. All rights reserved.</p>
          <p>Only test AI systems you own or are authorized to test.</p>
        </div>
      </div>
    </footer>
  );
}
