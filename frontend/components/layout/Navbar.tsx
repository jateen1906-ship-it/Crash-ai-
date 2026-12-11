"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, LogOut, Menu, Plus, Settings, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Logo } from "@/components/layout/Logo";
import { ScrambleText } from "@/components/motion/ScrambleText";

interface NavItem {
  href: string;
  label: string;
}

const PUBLIC_LINKS: NavItem[] = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#attacks", label: "Attacks" },
  { href: "/pricing", label: "Pricing" },
  { href: "/#faq", label: "FAQ" },
];

const APP_LINKS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/test", label: "New scan" },
  { href: "/pricing", label: "Pricing" },
];

function isActive(pathname: string, href: string) {
  if (href.startsWith("/#")) return false;
  if (href === "/test") return pathname === "/test";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function initials(nameOrEmail: string) {
  const parts = nameOrEmail.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "U";
}

function UserMenu() {
  const { user, usage, logout } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user) return null;
  const display = user.name || user.email;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2.5 text-sm text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white cursor-pointer"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-500/15 text-xs font-semibold text-brand-200 ring-1 ring-inset ring-brand-400/30">
          {initials(display)}
        </span>
        <span className="hidden max-w-[10rem] truncate lg:inline">{display}</span>
        <ChevronDown className="h-4 w-4 text-slate-500" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-xl border border-white/10 bg-ink-700 shadow-2xl shadow-black/50"
        >
          <div className="border-b border-white/[0.06] px-4 py-3">
            <p className="truncate text-sm font-medium text-white">{user.name || "Your account"}</p>
            <p className="truncate text-xs text-slate-400">{user.email}</p>
            {usage && (
              <p className="mt-2 text-xs text-slate-400">
                <span className="font-medium text-brand-300">{usage.plan.name} plan</span> ·{" "}
                {usage.scans_used}/{usage.plan.monthly_scans} scans this month
              </p>
            )}
          </div>
          <div className="p-1">
            <Link
              href="/account"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-300 hover:bg-white/[0.06] hover:text-white"
            >
              <Settings className="h-4 w-4" /> Account & billing
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                logout();
                router.push("/");
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-300 hover:bg-white/[0.06] hover:text-white cursor-pointer"
            >
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function Navbar() {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const { status, logout, user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const authed = status === "authenticated";
  const links = authed ? APP_LINKS : PUBLIC_LINKS;

  // Close the mobile menu on navigation.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMobileOpen(false);
  }

  // Transparent over the top of the page, solid once the page scrolls under it.
  // It also slides out of the way while reading down the page and returns on the way back up.
  const [scrolled, setScrolled] = useState(false);
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    let frame = 0;
    let lastY = window.scrollY;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      setScrolled(y > 8);
      if (Math.abs(y - lastY) > 6) {
        setTucked(y > lastY && y > 320);
        lastY = y;
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  const solid = scrolled || mobileOpen;
  const hidden = tucked && !mobileOpen;

  return (
    <header
      className={cn(
        "nav-in no-print sticky top-0 z-40 border-b transition-[translate,background-color,border-color,backdrop-filter] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]",
        solid ? "border-white/[0.07] bg-ink-900/72 backdrop-blur-xl" : "border-transparent bg-transparent",
        hidden && "-translate-y-full",
      )}
    >
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6" aria-label="Main">
        <div className="flex items-center gap-10">
          <Logo href={authed ? "/dashboard" : "/"} />
          <div className="hidden items-center gap-0.5 md:flex">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive(pathname, link.href) ? "page" : undefined}
                className={cn(
                  "rounded-full px-3 py-1.5 text-sm transition-colors",
                  isActive(pathname, link.href) ? "bg-white/[0.07] text-white" : "text-slate-400 hover:text-white",
                )}
              >
                <ScrambleText text={link.label} />
              </Link>
            ))}
          </div>
        </div>

        <div className="hidden items-center gap-2 md:flex">
          {status === "loading" ? (
            <div className="h-8 w-32 animate-pulse rounded-full bg-white/[0.04]" />
          ) : authed ? (
            <>
              <ButtonLink href="/test" size="sm">
                <Plus className="h-4 w-4" /> New scan
              </ButtonLink>
              <UserMenu />
            </>
          ) : (
            <>
              <ButtonLink href="/login" variant="ghost" size="sm">
                Sign in
              </ButtonLink>
              <ButtonLink href="/signup" size="sm">
                Start free
              </ButtonLink>
            </>
          )}
        </div>

        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-300 hover:bg-white/[0.06] md:hidden cursor-pointer"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          aria-controls="mobile-menu"
          onClick={() => setMobileOpen((v) => !v)}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </nav>

      {mobileOpen && (
        <div id="mobile-menu" className="border-t border-white/[0.06] bg-ink-900 px-4 pb-5 pt-3 md:hidden">
          <div className="flex flex-col gap-1">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "rounded-lg px-3 py-2.5 text-base",
                  isActive(pathname, link.href) ? "bg-white/[0.06] text-white" : "text-slate-300",
                )}
              >
                {link.label}
              </Link>
            ))}
            {authed && (
              <Link href="/account" onClick={() => setMobileOpen(false)} className="rounded-lg px-3 py-2.5 text-base text-slate-300">
                Account & billing
              </Link>
            )}
          </div>
          <div className="mt-4 border-t border-white/[0.06] pt-4">
            {authed ? (
              <div className="flex items-center justify-between gap-3">
                <span className="truncate text-sm text-slate-400">{user?.email}</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    logout();
                    router.push("/");
                  }}
                >
                  <LogOut className="h-4 w-4" /> Sign out
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <ButtonLink href="/login" variant="outline">
                  Sign in
                </ButtonLink>
                <ButtonLink href="/signup">Start free</ButtonLink>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
