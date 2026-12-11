import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/auth/PasswordReset";
import { Spinner } from "@/components/ui/Feedback";

export const metadata: Metadata = {
  title: "Choose a new password",
  robots: { index: false },
  // The reset token is in the URL; never send it to another site.
  referrer: "no-referrer",
};

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="flex justify-center py-24"><Spinner /></div>}>
      <ResetPasswordForm />
    </Suspense>
  );
}
