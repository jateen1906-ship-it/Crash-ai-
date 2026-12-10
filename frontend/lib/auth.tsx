"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import * as api from "@/lib/api";
import { UNAUTHORIZED_EVENT } from "@/lib/api";
import type { Usage, User } from "@/types/api";

type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  usage: Usage | null;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name?: string) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
  applyToken: (token: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);

  const clear = useCallback(() => {
    api.setToken(null);
    setUser(null);
    setUsage(null);
    setStatus("unauthenticated");
  }, []);

  const refresh = useCallback(async () => {
    if (!api.getToken()) {
      clear();
      return;
    }
    try {
      const me = await api.getMe();
      setUser(me.user);
      setUsage(me.usage);
      setStatus("authenticated");
    } catch (err) {
      if (err instanceof api.ApiClientError && err.status === 401) {
        clear();
      } else {
        // Transient network/server error: keep the current session state (and token),
        // only resolving a still-pending initial load. A later refresh can recover.
        setStatus((prev) => (prev === "loading" ? "unauthenticated" : prev));
      }
    }
  }, [clear]);

  // Initial session restore
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!api.getToken()) {
        if (!cancelled) setStatus("unauthenticated");
        return;
      }
      try {
        const me = await api.getMe();
        if (cancelled) return;
        setUser(me.user);
        setUsage(me.usage);
        setStatus("authenticated");
      } catch (err) {
        if (cancelled) return;
        if (err instanceof api.ApiClientError && err.status === 401) api.setToken(null);
        setStatus("unauthenticated");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // React to expired/revoked sessions detected by any API call
  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      setUsage(null);
      setStatus("unauthenticated");
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const applyToken = useCallback(async (token: string) => {
    api.setToken(token);
    const me = await api.getMe();
    setUser(me.user);
    setUsage(me.usage);
    setStatus("authenticated");
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.login({ email, password });
      await applyToken(res.access_token);
    },
    [applyToken],
  );

  const register = useCallback(
    async (email: string, password: string, name?: string) => {
      const res = await api.register({ email, password, name: name || undefined });
      await applyToken(res.access_token);
    },
    [applyToken],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, usage, login, register, logout: clear, refresh, applyToken }),
    [status, user, usage, login, register, clear, refresh, applyToken],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

/** Client-side guard: renders children only for signed-in users, otherwise redirects to /login. */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === "unauthenticated") {
      const next = pathname && pathname !== "/login" ? `?next=${encodeURIComponent(pathname)}` : "";
      router.replace(`/login${next}`);
    }
  }, [status, router, pathname]);

  if (status !== "authenticated") {
    return (
      <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-live="polite">
        <div className="flex items-center gap-3 text-sm text-slate-400">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-600 border-t-indigo-400" />
          {status === "loading" ? "Loading your workspace…" : "Redirecting to sign in…"}
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
