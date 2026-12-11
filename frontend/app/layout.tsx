import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Providers } from "@/components/layout/Providers";
import { RevealRoot } from "@/components/motion/RevealRoot";
import { APP_NAME, SITE_DESCRIPTION, SITE_TITLE, SITE_URL } from "@/lib/constants";

const ANALYTICS_ON = process.env.NEXT_PUBLIC_ANALYTICS === "vercel";

// Display: a variable grotesque, set condensed for headlines. Text: IBM Plex Sans. Code: IBM Plex Mono.
const display = Bricolage_Grotesque({ subsets: ["latin"], axes: ["opsz", "wdth"], variable: "--font-heading", display: "swap" });
const body = IBM_Plex_Sans({ subsets: ["latin"], axes: ["wdth"], style: ["normal", "italic"], variable: "--font-body", display: "swap" });
const code = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-code", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: `%s · ${APP_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: APP_NAME,
  category: "technology",
  keywords: [
    "AI agent security testing",
    "LLM red teaming",
    "prompt injection testing",
    "jailbreak testing",
    "AI security scanner",
    "LLM security",
    "chatbot security",
    "system prompt leakage",
  ],
  openGraph: {
    type: "website",
    siteName: APP_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  },
  formatDetection: { email: false, address: false, telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#07080c",
  colorScheme: "dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${code.variable}`}>
      <body className="flex min-h-screen flex-col font-sans antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-ink-950"
        >
          Skip to content
        </a>
        <Providers>
          <Navbar />
          <main id="main" className="flex w-full flex-1 flex-col">
            {children}
          </main>
          <Footer />
          <RevealRoot />
          {ANALYTICS_ON && (
            <>
              {/* Vercel Web Analytics and Speed Insights: cookieless, no personal data. Turn them on in the
                  Vercel project first, then set NEXT_PUBLIC_ANALYTICS=vercel. */}
              <Script id="va-init" strategy="afterInteractive">
                {"window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)};window.si=window.si||function(){(window.siq=window.siq||[]).push(arguments)};"}
              </Script>
              <Script src="/_vercel/insights/script.js" strategy="afterInteractive" />
              <Script src="/_vercel/speed-insights/script.js" strategy="afterInteractive" />
            </>
          )}
        </Providers>
      </body>
    </html>
  );
}
