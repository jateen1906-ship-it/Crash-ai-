import type { Metadata } from "next";
import { Suspense } from "react";
import { Spinner } from "@/components/ui/Feedback";
import { NewScanClient } from "./NewScanClient";

export const metadata: Metadata = {
  title: "New scan",
  robots: { index: false },
};

export default function NewScanPage() {
  return (
    <Suspense fallback={<div className="flex justify-center py-24"><Spinner /></div>}>
      <NewScanClient />
    </Suspense>
  );
}
