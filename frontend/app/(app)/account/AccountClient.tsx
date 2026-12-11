"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CreditCard, KeyRound, LogOut, ShieldAlert, Sparkles, User as UserIcon } from "lucide-react";
import * as api from "@/lib/api";
import { RequireAuth, useAuth } from "@/lib/auth";
import { formatShortDate } from "@/lib/utils";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { PageHeader } from "@/components/ui/Feedback";
import { Hint, Input, Label } from "@/components/ui/Form";
import { UsageCard } from "@/components/app/UsageCard";

function ProfileSection() {
  const { user, refresh } = useAuth();
  const [name, setName] = useState(user?.name ?? "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await api.updateProfile({ name: name.trim() || null });
      await refresh();
      setMessage({ tone: "success", text: "Profile updated." });
    } catch (err) {
      setMessage({ tone: "error", text: api.errorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-6">
      <CardHeader icon={<UserIcon className="h-4 w-4" />} title="Profile" description="How you appear in CrashAI." />
      <form onSubmit={save} className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="profile-name">Name</Label>
            <Input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoComplete="name" />
          </div>
          <div>
            <Label htmlFor="profile-email">Email</Label>
            <Input id="profile-email" value={user?.email ?? ""} disabled />
          </div>
        </div>
        {message && <Alert tone={message.tone}>{message.text}</Alert>}
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-slate-500">Member since {formatShortDate(user?.created_at)}</p>
          <Button type="submit" variant="secondary" isLoading={saving} disabled={(user?.name ?? "") === name.trim()}>
            Save changes
          </Button>
        </div>
      </form>
    </Card>
  );
}

function BillingSection() {
  const { user, usage } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isPro = user?.plan === "pro";

  const openPortal = async () => {
    setBusy(true);
    setError(null);
    try {
      const session = await api.openBillingPortal();
      window.location.assign(session.url);
    } catch (err) {
      setError(api.errorMessage(err, "Couldn't open the billing portal."));
      setBusy(false);
    }
  };

  return (
    <Card className="p-6">
      <CardHeader
        icon={<CreditCard className="h-4 w-4" />}
        title="Plan & billing"
        description={
          isPro && !user?.subscription_status
            ? "Pro is on for your account, free of charge."
            : isPro
              ? "Manage your subscription, payment method and invoices."
              : "You're on the Free plan."
        }
        action={
          <Badge tone={isPro ? "brand" : "slate"}>
            {usage?.plan.name ?? (isPro ? "Pro" : "Free")}
            {user?.subscription_status && user.subscription_status !== "active" ? ` · ${user.subscription_status.replace(/_/g, " ")}` : ""}
          </Badge>
        }
      />
      {user?.subscription_status === "past_due" && (
        <Alert tone="warning" className="mt-5">
          Your last payment failed. Update your payment method to keep Pro.
        </Alert>
      )}
      <div className="mt-5 grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
        {usage && <UsageCard usage={usage} className="bg-transparent" showUpgrade={false} />}
        <div className="flex flex-col gap-2">
          {isPro && !user?.subscription_status ? null : isPro ? (
            <Button onClick={openPortal} isLoading={busy} variant="secondary">
              Manage subscription
            </Button>
          ) : (
            <ButtonLink href="/pricing">
              <Sparkles className="h-4 w-4" /> Upgrade to Pro
            </ButtonLink>
          )}
        </div>
      </div>
      {error && (
        <Alert tone="error" className="mt-4">
          {error}
        </Alert>
      )}
    </Card>
  );
}

function SecuritySection() {
  const { applyToken, logout } = useAuth();
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [confirmLogoutAll, setConfirmLogoutAll] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const change = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (next.length < 8) {
      setMessage({ tone: "error", text: "New password must be at least 8 characters." });
      return;
    }
    setSaving(true);
    try {
      const res = await api.changePassword({ current_password: current, new_password: next });
      await applyToken(res.access_token);
      setCurrent("");
      setNext("");
      setMessage({ tone: "success", text: "Password changed. Other devices have been signed out." });
    } catch (err) {
      setMessage({ tone: "error", text: api.errorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const logoutEverywhere = async () => {
    setLoggingOut(true);
    try {
      await api.logoutAll();
    } catch {
      // Even if the request fails, sign out locally.
    }
    logout();
    router.replace("/login");
  };

  return (
    <Card className="p-6">
      <CardHeader icon={<KeyRound className="h-4 w-4" />} title="Security" description="Change your password and manage sessions." />
      <form onSubmit={change} className="mt-5 space-y-4">
        {/* Hidden username field helps password managers */}
        <input type="text" name="username" autoComplete="username" className="hidden" readOnly />
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="current-password">Current password</Label>
            <Input
              id="current-password"
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              required
            />
          </div>
          <div>
            <Label htmlFor="new-password">New password</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              minLength={8}
              maxLength={128}
              required
            />
            <Hint>At least 8 characters.</Hint>
          </div>
        </div>
        {message && <Alert tone={message.tone}>{message.text}</Alert>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
          <Button variant="ghost" onClick={() => setConfirmLogoutAll(true)}>
            <LogOut className="h-4 w-4" /> Sign out of all devices
          </Button>
          <Button type="submit" variant="secondary" isLoading={saving} disabled={!current || !next}>
            Change password
          </Button>
        </div>
      </form>
      <ConfirmDialog
        open={confirmLogoutAll}
        title="Sign out everywhere?"
        description="You'll be signed out on every device, including this one."
        confirmLabel="Sign out everywhere"
        tone="primary"
        isLoading={loggingOut}
        onConfirm={logoutEverywhere}
        onClose={() => setConfirmLogoutAll(false)}
      />
    </Card>
  );
}

function DangerZone() {
  const { logout, user } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const doDelete = async () => {
    if (!password) {
      setError("Enter your password to confirm.");
      return;
    }
    setDeleting(true);
    setError(null);
    try {
      await api.deleteAccount(password);
      logout();
      router.replace("/");
    } catch (err) {
      setError(api.errorMessage(err));
      setDeleting(false);
    }
  };

  return (
    <Card className="border-rose-500/20 p-6">
      <CardHeader
        icon={<ShieldAlert className="h-4 w-4" />}
        title="Delete account"
        description="Permanently delete your account, all scans and reports. This can't be undone."
        action={
          <Button variant="outline" className="border-rose-500/30 text-rose-200 hover:bg-rose-500/10" onClick={() => setOpen(true)}>
            Delete account
          </Button>
        }
      />
      <ConfirmDialog
        open={open}
        title="Delete your account?"
        description={
          <>
            This permanently deletes <span className="text-slate-200">{user?.email}</span>, every scan and report.
            {user?.plan === "pro" && user?.subscription_status && " Your Pro subscription will be cancelled immediately."}
          </>
        }
        confirmLabel="Delete my account"
        isLoading={deleting}
        onConfirm={doDelete}
        onClose={() => {
          setOpen(false);
          setPassword("");
          setError(null);
        }}
      >
        <Label htmlFor="delete-password">Confirm with your password</Label>
        <Input
          id="delete-password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <p className="mt-2 text-sm text-rose-300">{error}</p>}
      </ConfirmDialog>
    </Card>
  );
}

function CheckoutBanner() {
  const searchParams = useSearchParams();
  const { user, refresh } = useAuth();
  const success = searchParams.get("checkout") === "success";
  const attempts = useRef(0);

  // Stripe's webhook can arrive a few seconds after the redirect: poll briefly.
  useEffect(() => {
    if (!success || user?.plan === "pro") return;
    const id = setInterval(() => {
      attempts.current += 1;
      refresh();
      if (attempts.current >= 10) clearInterval(id);
    }, 2000);
    return () => clearInterval(id);
  }, [success, user?.plan, refresh]);

  if (!success) return null;
  return user?.plan === "pro" ? (
    <Alert tone="success" title="You're on Pro.">
      Your subscription is active. Deep scans and the higher monthly limit are on now.
    </Alert>
  ) : (
    <Alert tone="info" title="Payment received">
      We&apos;re activating your Pro plan. This usually takes a few seconds.
    </Alert>
  );
}

function Account() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Account & billing" description="Manage your profile, plan and security settings." />
      <CheckoutBanner />
      <BillingSection />
      <ProfileSection />
      <SecuritySection />
      <DangerZone />
    </div>
  );
}

export function AccountClient() {
  return (
    <RequireAuth>
      <Account />
    </RequireAuth>
  );
}
