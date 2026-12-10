import type { Metadata } from "next";
import { Suspense } from "react";
import { Spinner } from "@/components/ui/Feedback";
import { AccountClient } from "./AccountClient";

export const metadata: Metadata = {
  title: "Account & billing",
  robots: { index: false },
};

export default function AccountPage() {
  return (
    <Suspense fallback={<div className="flex justify-center py-24"><Spinner /></div>}>
      <AccountClient />
    </Suspense>
  );
}
