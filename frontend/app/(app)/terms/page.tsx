import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/LegalPage";
import { SUPPORT_EMAIL } from "@/lib/constants";

export const metadata: Metadata = {
  alternates: { canonical: "/terms" },
  title: "Terms of service",
  description: "The terms that govern your use of CrashAI.",
};

export default function TermsPage() {
  const contact = SUPPORT_EMAIL ? <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> : "the contact address listed on our website";
  return (
    <LegalPage title="Terms of service" updated="December 10, 2026">
      <p>
        These terms govern your use of CrashAI (the &quot;Service&quot;). By creating an account or using the Service, you agree to them. If you
        use the Service on behalf of an organization, you agree on its behalf.
      </p>

      <h2>1. Authorized testing only</h2>
      <p>
        CrashAI sends adversarial prompts to AI systems. You may only scan endpoints that you own or that you have explicit permission to test.
        You are responsible for complying with the terms of any third-party provider whose API your agent uses. We may suspend accounts used to
        test systems without authorization or to attack third parties.
      </p>

      <h2>2. Acceptable use</h2>
      <ul>
        <li>Don&apos;t use the Service to disrupt, overload or gain unauthorized access to any system.</li>
        <li>Don&apos;t attempt to bypass usage limits, rate limits or security controls.</li>
        <li>Don&apos;t resell or redistribute the Service without our written permission.</li>
        <li>Don&apos;t use the Service for anything illegal.</li>
      </ul>

      <h2>3. Your account</h2>
      <p>
        Keep your login credentials secure and tell us promptly about any unauthorized use. You are responsible for activity under your
        account.
      </p>

      <h2>4. Plans, billing and cancellation</h2>
      <p>
        Paid plans are billed in advance on a recurring basis through Stripe and renew automatically until cancelled. You can cancel at any time
        from Account &amp; billing; you keep access to paid features until the end of the current billing period. Except where required by
        law, payments are non-refundable. We may change prices with at least 30 days&apos; notice before your next renewal.
      </p>

      <h2>5. Usage limits</h2>
      <p>
        Each plan includes a monthly number of scans. Completed and in-progress scans count toward the limit, including reports you later
        delete. Failed and cancelled scans do not count.
      </p>

      <h2>6. Results and no guarantee</h2>
      <p>
        Scan results are automated assessments meant to help you find weaknesses. They are not a guarantee that an AI system is secure, and
        they may contain false positives or miss vulnerabilities. You remain responsible for the security of your systems.
      </p>

      <h2>7. Your content</h2>
      <p>
        You keep ownership of the configurations you provide and the results generated for you. You grant us the rights needed to operate the
        Service, such as storing your data and sending requests to your endpoints on your behalf.
      </p>

      <h2>8. Availability and changes</h2>
      <p>
        We work to keep the Service available but don&apos;t guarantee uninterrupted operation. We may modify or discontinue features, and
        we&apos;ll give reasonable notice of material changes that affect paid plans.
      </p>

      <h2>9. Disclaimer and limitation of liability</h2>
      <p>
        The Service is provided &quot;as is&quot; without warranties of any kind. To the maximum extent permitted by law, we are not liable for
        indirect, incidental or consequential damages, and our total liability is limited to the amount you paid us in the 12 months before the
        claim.
      </p>

      <h2>10. Termination</h2>
      <p>
        You can delete your account at any time. We may suspend or terminate accounts that violate these terms. Sections that by their nature
        should survive termination will survive.
      </p>

      <h2>11. Changes to these terms</h2>
      <p>
        We may update these terms. If changes are material, we&apos;ll notify you in advance. Continued use after changes take effect means you
        accept them.
      </p>

      <h2>12. Contact</h2>
      <p>Questions about these terms? Contact us at {contact}.</p>
    </LegalPage>
  );
}
