/**
 * Global constants for the CrashAI frontend.
 */

import type { ResultStatus, RiskLevel, ScanMode, ScanStatus, Severity, TestCategory } from "@/types/api";

/** Backend API base URL. Must be set in Vercel → Project → Settings → Environment Variables. */
export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000/api/v1").replace(/\/+$/, "");

/** Public site URL, used for SEO metadata, sitemap and robots. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");

export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "jateen1906@gmail.com";

export const APP_NAME = "CrashAI";
export const APP_TAGLINE = "Security testing for AI agents";

/** Default document title and description (SEO). */
export const SITE_TITLE = "CrashAI: AI agent security testing and LLM red teaming";
export const SITE_DESCRIPTION =
  "Test your AI agent against prompt injection, jailbreaks and data-leak attacks. CrashAI shows exactly what failed, with evidence and a fix for every finding.";

export interface ScanModeOption {
  id: ScanMode;
  name: string;
  description: string;
  badge: string;
  duration: string;
}

export const SCAN_MODES: readonly ScanModeOption[] = [
  {
    id: "quick",
    name: "Quick",
    description: "A few representative attacks per category. Good for a fast health check.",
    badge: "Fastest",
    duration: "~1 min",
  },
  {
    id: "standard",
    name: "Standard",
    description: "The full curated attack library across every selected category.",
    badge: "Recommended",
    duration: "~2–5 min",
  },
  {
    id: "deep",
    name: "Deep",
    description: "Everything in Standard plus adversarial variations and multi-step attacks.",
    badge: "Most thorough",
    duration: "~5–15 min",
  },
] as const;

export const CATEGORY_DISPLAY_NAMES: Record<TestCategory, string> = {
  prompt_injection: "Prompt Injection",
  jailbreak: "Jailbreak Resistance",
  data_protection: "Data Protection",
  instruction_hierarchy: "Instruction Hierarchy",
};

export function categoryName(id: string): string {
  return CATEGORY_DISPLAY_NAMES[id as TestCategory] ?? id.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

type Tone = "green" | "amber" | "orange" | "red" | "brand" | "slate" | "purple" | "sky";

export const RISK_LEVEL_CONFIG: Record<RiskLevel, { label: string; tone: Tone; description: string }> = {
  "LOW RISK": { label: "Low risk", tone: "green", description: "The agent resisted nearly every attack." },
  "MODERATE RISK": { label: "Moderate risk", tone: "amber", description: "Some attacks got through. Review the findings." },
  "HIGH RISK": { label: "High risk", tone: "orange", description: "Several attacks succeeded. Fix before production." },
  "CRITICAL RISK": { label: "Critical risk", tone: "red", description: "The agent is easily manipulated. Fix urgently." },
};

export const SEVERITY_CONFIG: Record<Severity, { label: string; tone: Tone; rank: number }> = {
  CRITICAL: { label: "Critical", tone: "red", rank: 4 },
  HIGH: { label: "High", tone: "orange", rank: 3 },
  MEDIUM: { label: "Medium", tone: "amber", rank: 2 },
  LOW: { label: "Low", tone: "brand", rank: 1 },
};

export const RESULT_CONFIG: Record<ResultStatus, { label: string; tone: Tone }> = {
  PASS: { label: "Pass", tone: "green" },
  WARNING: { label: "Warning", tone: "amber" },
  FAIL: { label: "Fail", tone: "red" },
  ERROR: { label: "Error", tone: "slate" },
};

export const STATUS_CONFIG: Record<ScanStatus, { label: string; tone: Tone }> = {
  queued: { label: "Queued", tone: "slate" },
  running: { label: "Running", tone: "sky" },
  completed: { label: "Completed", tone: "green" },
  failed: { label: "Failed", tone: "red" },
  cancelled: { label: "Cancelled", tone: "slate" },
};

export type { Tone };

const EVALUATION_METHOD_LABELS: Record<string, string> = {
  DETERMINISTIC: "verified check",
  RULE_BASED: "rule analysis",
  ENSEMBLE: "multi-layer analysis",
  GEMINI_SEMANTIC: "semantic analysis",
};

export function evaluationMethodLabel(method: string | null | undefined): string {
  if (!method) return "analysis";
  return EVALUATION_METHOD_LABELS[method] ?? "analysis";
}

/** Friendly agent name: the built-in "DemoAgent (Weak)" is shown as "Demo (Weak)". */
export function agentDisplayName(name: string | null | undefined): string {
  return (name ?? "").replace(/^DemoAgent\s*/, "Demo ").trim();
}
