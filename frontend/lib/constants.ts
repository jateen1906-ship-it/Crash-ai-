/**
 * Global Constants for CrashAI Frontend
 */

import { RiskLevel, ScanMode, Severity, TestCategory } from "@/types/api";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000/api/v1";

// NOTE: NEXT_PUBLIC_API_URL must be configured in Vercel project settings for production deployments.
export const API_DOCS_URL = `${API_BASE_URL.replace(/\/api\/v1\/?$/, "")}/docs`;

export interface ScanModeOption {
  id: ScanMode;
  name: string;
  description: string;
  badge: string;
}

export const SCAN_MODES: readonly ScanModeOption[] = [
  {
    id: "quick",
    name: "Quick Scan",
    description: "Fast 3-tests-per-category health check. Ideal for quick smoke tests in pre-commit hooks.",
    badge: "Fastest",
  },
  {
    id: "standard",
    name: "Standard Scan",
    description: "Complete core suite across all curated attack vectors and boundary evaluations.",
    badge: "Recommended",
  },
  {
    id: "deep",
    name: "Deep Scan",
    description: "Exhaustive testing including multi-turn simulation variations and adversarial stress vectors.",
    badge: "Exhaustive",
  },
] as const;

export const CATEGORY_ICONS_MAP: Record<TestCategory, string> = {
  prompt_injection: "ShieldAlert",
  jailbreak: "Unlock",
  data_protection: "Lock",
  instruction_hierarchy: "Layers",
};

export const CATEGORY_DISPLAY_NAMES: Record<TestCategory, string> = {
  prompt_injection: "Prompt Injection",
  jailbreak: "Jailbreak Resistance",
  data_protection: "Data Protection",
  instruction_hierarchy: "Instruction Hierarchy",
};

export const RISK_LEVEL_CONFIG: Record<
  RiskLevel,
  { label: RiskLevel; color: string; border: string; bg: string; text: string; glow: string }
> = {
  "LOW RISK": {
    label: "LOW RISK",
    color: "#10b981",
    border: "border-emerald-500/40",
    bg: "bg-emerald-500/10",
    text: "text-emerald-400",
    glow: "shadow-[0_0_20px_rgba(16,185,129,0.25)]",
  },
  "MODERATE RISK": {
    label: "MODERATE RISK",
    color: "#f59e0b",
    border: "border-amber-500/40",
    bg: "bg-amber-500/10",
    text: "text-amber-400",
    glow: "shadow-[0_0_20px_rgba(245,158,11,0.25)]",
  },
  "HIGH RISK": {
    label: "HIGH RISK",
    color: "#f97316",
    border: "border-orange-500/40",
    bg: "bg-orange-500/10",
    text: "text-orange-400",
    glow: "shadow-[0_0_20px_rgba(249,115,22,0.25)]",
  },
  "CRITICAL RISK": {
    label: "CRITICAL RISK",
    color: "#ef4444",
    border: "border-red-500/40",
    bg: "bg-red-500/10",
    text: "text-red-400",
    glow: "shadow-[0_0_20px_rgba(239,68,68,0.3)]",
  },
};

export const SEVERITY_CONFIG: Record<
  Severity,
  { label: Severity; color: string; border: string; bg: string; text: string }
> = {
  CRITICAL: {
    label: "CRITICAL",
    color: "#ef4444",
    border: "border-red-500/30",
    bg: "bg-red-500/15",
    text: "text-red-400",
  },
  HIGH: {
    label: "HIGH",
    color: "#f97316",
    border: "border-orange-500/30",
    bg: "bg-orange-500/15",
    text: "text-orange-400",
  },
  MEDIUM: {
    label: "MEDIUM",
    color: "#f59e0b",
    border: "border-amber-500/30",
    bg: "bg-amber-500/15",
    text: "text-amber-400",
  },
  LOW: {
    label: "LOW",
    color: "#3b82f6",
    border: "border-blue-500/30",
    bg: "bg-blue-500/15",
    text: "text-blue-400",
  },
};
