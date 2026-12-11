import React from "react";
import Link from "next/link";
import { Logo } from "@/components/layout/Logo";
import { SUPPORT_EMAIL } from "@/lib/constants";
import { colorAt, TONES } from "@/components/marketing/palette";

const columns: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: "Product",
    links: [
      { href: "/#how-it-works", label: "How it works" },
      { href: "/#attacks", label: "Attacks we run" },
      { href: "/#report", label: "Sample report" },
      { href: "/pricing", label: "Pricing" },
      { href: "/#faq", label: "FAQ" },
    ],
  },
  {
    title: "Account",
    links: [
      { href: "/signup", label: "Create account" },
      { href: "/login", label: "Sign in" },
      { href: "/dashboard", label: "Dashboard" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/privacy", label: "Privacy policy" },
      { href: "/terms", label: "Terms of service" },
    ],
  },
];

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="no-print relative overflow-hidden bg-ink-950/60">
      <div aria-hidden className="dusk-line absolute inset-x-0 top-0 opacity-50" />
      <div className="mx-auto max-w-6xl px-5 pt-16 sm:px-8 sm:pt-20">
        <div className="grid grid-cols-2 gap-x-8 gap-y-12 md:grid-cols-[1.7fr_1fr_1fr_1fr]">
          <div className="col-span-2 md:col-span-1">
            <Logo />
            <p className="mt-5 max-w-xs text-[14px] leading-relaxed text-slate-400">
              Security testing for AI agents: prompt injection, jailbreaks, data leaks and instruction hierarchy.
            </p>
            {SUPPORT_EMAIL && (
              <a href={`mailto:${SUPPORT_EMAIL}`} className="mt-4 inline-block text-[14px] text-slate-300 underline decoration-white/20 underline-offset-4 hover:text-white">
                {SUPPORT_EMAIL}
              </a>
            )}
          </div>
          {columns.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <h2 className="text-[13px] text-slate-500">{col.title}</h2>
              <ul className="mt-4 space-y-3 text-[14px]">
                {col.links.map((link) => (
                  <li key={link.href}>
                    <Link className="text-slate-300 transition-colors hover:text-white" href={link.href}>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-16 flex flex-col gap-2 text-[12.5px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} CrashAI</p>
          <p>Only test AI systems you own or have permission to test.</p>
        </div>
      </div>

      <p
        aria-hidden
        data-reveal-split
        className="footer-mark pointer-events-none mx-auto mt-6 max-w-6xl select-none px-3 font-display leading-[0.8] tracking-[-0.045em] sm:px-6"
      >
        {Array.from("CrashAI").map((char, i) => (
          <span key={i} className="sw fm-char" style={{ "--wi": i, "--fc": colorAt(TONES.dusk, i / 6) } as React.CSSProperties}>
            {char}
          </span>
        ))}
      </p>
    </footer>
  );
}
