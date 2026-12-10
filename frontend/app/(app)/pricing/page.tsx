import type { Metadata } from "next";
import { Suspense } from "react";
import { Spinner } from "@/components/ui/Feedback";
import { PricingClient } from "./PricingClient";

export const metadata: Metadata = {
  alternates: { canonical: "/pricing" },
  title: "Pricing",
  description: "Start free and upgrade to CrashAI Pro for deep scans, higher monthly limits and parallel runs.",
};

export default function PricingPage() {
  return (
    <Suspense fallback={<div className="flex justify-center py-24"><Spinner /></div>}>
      <PricingClient />
    </Suspense>
  );
}
