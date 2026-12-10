"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";
import { warmUpBackend } from "@/lib/api";
import { AuthProvider } from "@/lib/auth";

function subscribe(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function OfflineBanner() {
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
  if (online) return null;
  return (
    <div role="status" className="no-print flex items-center justify-center gap-2 bg-amber-500/15 px-4 py-2 text-sm text-amber-100">
      <WifiOff className="h-4 w-4" /> You&apos;re offline. We&apos;ll reconnect automatically when your connection is back.
    </div>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    warmUpBackend();
  }, []);

  return (
    <AuthProvider>
      <OfflineBanner />
      {children}
    </AuthProvider>
  );
}
