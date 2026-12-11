"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { errorMessage, getAuthOptions } from "@/lib/api";
import { safeNextPath } from "@/lib/utils";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Hint, Input, Label } from "@/components/ui/Form";
import { LogoMark } from "@/components/layout/Logo";

const MIN_PASSWORD = 8;

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const isSignup = mode === "signup";
  const { status, login, register } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeNextPath(searchParams.get("next"));

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canReset, setCanReset] = useState(false);

  // "Forgot password?" only shows when the server can send reset emails.
  useEffect(() => {
    if (isSignup) return;
    let cancelled = false;
    getAuthOptions()
      .then((o) => !cancelled && setCanReset(o.password_reset))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isSignup]);

  // Already signed in → go straight to the destination.
  useEffect(() => {
    if (status === "authenticated") router.replace(next);
  }, [status, next, router]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError("Please enter your email and password.");
      return;
    }
    if (isSignup) {
      if (password.length < MIN_PASSWORD) {
        setError(`Password must be at least ${MIN_PASSWORD} characters.`);
        return;
      }
      if (!acceptTerms) {
        setError("Please accept the terms of service to continue.");
        return;
      }
    }
    setSubmitting(true);
    setSlow(false);
    const slowTimer = setTimeout(() => setSlow(true), 5_000);
    try {
      if (isSignup) await register(cleanEmail, password, name.trim() || undefined);
      else await login(cleanEmail, password);
      router.replace(next);
    } catch (err) {
      setError(errorMessage(err));
      setSubmitting(false);
    } finally {
      clearTimeout(slowTimer);
      setSlow(false);
    }
  };

  const otherHref = `${isSignup ? "/login" : "/signup"}${next !== "/dashboard" ? `?next=${encodeURIComponent(next)}` : ""}`;

  return (
    <div className="relative mx-auto flex max-w-md flex-col items-center py-4 sm:py-8">
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-16 h-64 w-[30rem] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(255_98_54/0.16),rgb(59_124_255/0.08)_55%,transparent)] blur-2xl"
      />
      <LogoMark className="relative h-12 w-12 rounded-xl" glyphClassName="h-6 w-6" />
      <h1 className="relative mt-6 text-center font-display text-[2.6rem] leading-none tracking-[-0.01em] text-white">
        {isSignup ? "Create your free account" : "Sign in"}
      </h1>
      <p className="relative mt-3 text-center text-sm text-slate-400">
        {isSignup ? "10 free scans a month. No card needed." : "Use the email and password you signed up with."}
      </p>

      <Card className="relative mt-8 w-full p-6 sm:p-8">
        <form onSubmit={onSubmit} className="space-y-5" noValidate>
          {error && <Alert tone="error">{error}</Alert>}

          {isSignup && (
            <div>
              <Label htmlFor="name">Name</Label>
              <Input
                id="name"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ada Lovelace"
                maxLength={100}
              />
            </div>
          )}

          <div>
            <Label htmlFor="email" required>
              Email
            </Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              required
              autoFocus
            />
          </div>

          <div>
            <div className="flex items-baseline justify-between gap-3">
              <Label htmlFor="password" required>
                Password
              </Label>
              {!isSignup && canReset && (
                <Link href="/forgot-password" className="text-xs text-slate-400 hover:text-white">
                  Forgot password?
                </Link>
              )}
            </div>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete={isSignup ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pr-10"
                required
                minLength={isSignup ? MIN_PASSWORD : undefined}
                maxLength={128}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-slate-500 hover:text-slate-300 cursor-pointer"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {isSignup && <Hint>At least {MIN_PASSWORD} characters.</Hint>}
          </div>

          {isSignup && (
            <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-400">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                className="mt-0.5 h-4 w-4 cursor-pointer accent-brand-500"
              />
              <span>
                I agree to the{" "}
                <Link href="/terms" className="text-brand-300 hover:underline" target="_blank">
                  terms of service
                </Link>{" "}
                and{" "}
                <Link href="/privacy" className="text-brand-300 hover:underline" target="_blank">
                  privacy policy
                </Link>
                , and will only test systems I&apos;m authorized to test.
              </span>
            </label>
          )}

          <Button type="submit" className="w-full" size="lg" isLoading={submitting}>
            {isSignup ? "Create account" : "Sign in"}
          </Button>
          {submitting && slow && (
            <p role="status" className="text-center text-xs text-slate-400">
              The server is waking up. The first sign-in can take up to a minute, so keep this page open.
            </p>
          )}
        </form>
      </Card>

      {isSignup && (
        <p className="relative mt-5 text-center text-xs text-slate-500">Free plan · No credit card required</p>
      )}
      <p className="relative mt-6 text-sm text-slate-400">
        {isSignup ? "Already have an account? " : "New to CrashAI? "}
        <Link href={otherHref} className="font-medium text-brand-300 hover:underline">
          {isSignup ? "Sign in" : "Create a free account"}
        </Link>
      </p>
    </div>
  );
}
