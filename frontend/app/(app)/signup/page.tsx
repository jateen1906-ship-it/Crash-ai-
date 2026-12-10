import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/AuthForm";
import { Spinner } from "@/components/ui/Feedback";

export const metadata: Metadata = {
  alternates: { canonical: "/signup" },
  title: "Create your account",
  description: "Create a free CrashAI account and start security-testing your AI agent.",
};

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="flex justify-center py-24"><Spinner /></div>}>
      <AuthForm mode="signup" />
    </Suspense>
  );
}
