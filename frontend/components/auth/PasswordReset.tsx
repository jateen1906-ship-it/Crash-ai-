"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, MailCheck } from "lucide-react";
import * as api from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Alert } from "@/components/ui/Alert";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Hint, Input, Label } from "@/components/ui/Form";
import { LogoMark } from "@/components/layout/Logo";

const MIN_PASSWORD = 8;

function Shell({ title, lead, children }: { title: string; lead: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-4 sm:py-8">
      <LogoMark className="h-12 w-12 rounded-xl" glyphClassName="h-6 w-6" />
      <h1 className="mt-6 text-center font-display text-[2.4rem] leading-none tracking-[-0.01em] text-white">{title}</h1>
      <p className="mt-3 max-w-sm text-center text-sm text-slate-400">{lead}</p>
      <Card className="mt-8 w-full p-6 sm:p-8">{children}</Card>
      <p className="mt-6 text-sm text-slate-400">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-brand-300 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = email.trim();
    if (!clean) {
      setError("Please enter your email.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await api.forgotPassword(clean);
      setSentTo(clean);
    } catch (err) {
      setError(api.errorMessage(err, "Couldn't send the reset email. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  if (sentTo) {
    return (
      <Shell title="Check your email" lead="If there's an account for that address, a reset link is on its way.">
        <div className="flex flex-col items-center text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/[0.05] text-slate-300 ring-1 ring-inset ring-white/10">
            <MailCheck className="h-5 w-5" />
          </span>
          <p className="mt-4 text-sm text-slate-300">
            We sent it to <span className="font-medium text-white">{sentTo}</span>. The link works once, for 30 minutes.
          </p>
          <p className="mt-2 text-xs text-slate-500">Nothing after a few minutes? Check spam, or try again.</p>
          <Button variant="outline" className="mt-6 w-full" onClick={() => setSentTo(null)}>
            Use a different email
          </Button>
        </div>
      </Shell>
    );
  }

  return (
    <Shell title="Reset your password" lead="Enter the email you signed up with and we'll send you a link to choose a new password.">
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        {error && <Alert tone="error">{error}</Alert>}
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
        <Button type="submit" className="w-full" size="lg" isLoading={submitting}>
          Send reset link
        </Button>
      </form>
    </Shell>
  );
}

export function ResetPasswordForm() {
  const token = useSearchParams().get("token") ?? "";
  const router = useRouter();
  const { applyToken } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ message: string; expired?: boolean } | null>(null);

  if (!token) {
    return (
      <Shell title="Link not valid" lead="This page needs the link from your reset email.">
        <ButtonLink href="/forgot-password" className="w-full" size="lg">
          Ask for a new link
        </ButtonLink>
      </Shell>
    );
  }

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < MIN_PASSWORD) {
      setError({ message: `Password must be at least ${MIN_PASSWORD} characters.` });
      return;
    }
    if (password !== confirm) {
      setError({ message: "The two passwords don't match." });
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.resetPassword({ token, new_password: password });
      await applyToken(res.access_token);
      router.replace("/dashboard");
    } catch (err) {
      const expired = err instanceof api.ApiClientError && err.code === "INVALID_RESET_TOKEN";
      setError({ message: api.errorMessage(err, "Couldn't reset your password. Please try again."), expired });
      setSubmitting(false);
    }
  };

  return (
    <Shell title="Choose a new password" lead="This signs you out on every other device.">
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        {error && (
          <Alert
            tone="error"
            action={
              error.expired ? (
                <ButtonLink href="/forgot-password" variant="secondary" size="sm">
                  New link
                </ButtonLink>
              ) : undefined
            }
          >
            {error.message}
          </Alert>
        )}
        <div>
          <Label htmlFor="password" required>
            New password
          </Label>
          <div className="relative">
            <Input
              id="password"
              type={show ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pr-10"
              minLength={MIN_PASSWORD}
              maxLength={128}
              required
              autoFocus
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              className="absolute inset-y-0 right-0 flex w-10 cursor-pointer items-center justify-center text-slate-500 hover:text-slate-300"
              aria-label={show ? "Hide password" : "Show password"}
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <Hint>At least {MIN_PASSWORD} characters.</Hint>
        </div>
        <div>
          <Label htmlFor="confirm" required>
            Confirm new password
          </Label>
          <Input
            id="confirm"
            type={show ? "text" : "password"}
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            maxLength={128}
            required
          />
        </div>
        <Button type="submit" className="w-full" size="lg" isLoading={submitting}>
          Set new password
        </Button>
      </form>
    </Shell>
  );
}
