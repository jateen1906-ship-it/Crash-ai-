import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/LegalPage";
import { SUPPORT_EMAIL } from "@/lib/constants";

export const metadata: Metadata = {
  alternates: { canonical: "/privacy" },
  title: "Privacy policy",
  description: "How CrashAI collects, uses and protects your data.",
};

export default function PrivacyPage() {
  const contact = SUPPORT_EMAIL ? <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> : "the contact address listed on our website";
  return (
    <LegalPage title="Privacy policy" updated="December 10, 2026">
      <p>
        This policy explains what information CrashAI (&quot;we&quot;, &quot;us&quot;) collects when you use our website and service, how we use
        it, and the choices you have.
      </p>

      <h2>Information we collect</h2>
      <ul>
        <li>
          <strong>Account information:</strong> your email address, optional name, and a securely hashed version of your password. We never
          store your password in plain text.
        </li>
        <li>
          <strong>Scan configuration:</strong> the endpoint URL, request template and response path you provide for the agents you test.
        </li>
        <li>
          <strong>Credentials for your agent:</strong> bearer tokens or API keys you enter are encrypted at rest, used only to call the endpoint
          you configured during your scan, and deleted from our database when the scan finishes. If you turn on weekly auto-scan for an
          agent, its key stays encrypted so the weekly scan can run, and is deleted as soon as you turn the auto-scan off or delete your
          account.
        </li>
        <li>
          <strong>Auto-scan emails:</strong> if you turn on weekly auto-scan, we email the address on your account when a scan finds your
          agent got less safe (or after every scan, if you choose). You can change or stop this from your dashboard.
        </li>
        <li>
          <strong>Scan results:</strong> the test prompts we send, your agent&apos;s replies, and the resulting scores and findings.
        </li>
        <li>
          <strong>Billing information:</strong> payments are handled by Stripe. We receive a customer ID and subscription status, but never
          your full card number.
        </li>
        <li>
          <strong>Technical data:</strong> IP addresses and request logs used for security, rate limiting and troubleshooting.
        </li>
      </ul>

      <h2>How we use information</h2>
      <ul>
        <li>To provide the service: run scans, generate reports, and show your history.</li>
        <li>To manage your account and subscription.</li>
        <li>To protect the service against abuse, fraud and attacks.</li>
        <li>To communicate with you about your account or important service changes.</li>
      </ul>
      <p>We do not sell your personal information, and we do not use your agent&apos;s replies to train AI models.</p>

      <h2>Sharing</h2>
      <p>
        We share information only with service providers that help us run CrashAI (such as hosting, database and payment providers), under
        agreements that require them to protect it, or when required by law.
      </p>

      <h2>Retention and deletion</h2>
      <p>
        Scan reports are kept until you delete them or your account. When you delete a report, its contents are removed immediately; a minimal
        record (date and status) is retained to enforce plan limits. When you delete your account, your profile, scans and reports are
        permanently deleted.
      </p>

      <h2>Security</h2>
      <p>
        We use encryption in transit (HTTPS), encryption at rest for agent credentials, hashed passwords, and access controls that keep each
        account&apos;s data separate. No system is perfectly secure, so please use dedicated, limited-scope keys for testing.
      </p>

      <h2>Your rights</h2>
      <p>
        You can access and update your profile, export your reports, and delete your account at any time from Account &amp; billing.
        Depending on where you live, you may have additional rights. Contact us at {contact} to exercise them.
      </p>

      <h2>Changes</h2>
      <p>We may update this policy. If changes are significant, we&apos;ll notify you by email or in the app.</p>

      <h2>Contact</h2>
      <p>Questions about privacy? Reach us at {contact}.</p>
    </LegalPage>
  );
}
