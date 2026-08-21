/**
 * Client-side session storage helper for tracking scans executed in the browser session.
 */

import { RiskLevel, ScanMode, ScanStatus } from "@/types/api";

export interface SessionScanItem {
  scan_id: string;
  agent_id: string;
  scan_mode: ScanMode;
  created_at: string;
  overall_score?: number;
  risk_level?: RiskLevel;
  total_tests?: number;
  failed?: number;
  status: ScanStatus;
}

const STORAGE_KEY = "crashai_session_scans";

export function getSessionScans(): SessionScanItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SessionScanItem[]) : [];
  } catch {
    return [];
  }
}

export function saveSessionScan(scan: SessionScanItem): void {
  if (typeof window === "undefined") return;
  try {
    const current = getSessionScans();
    const filtered = current.filter((s) => s.scan_id !== scan.scan_id);
    const updated = [scan, ...filtered].slice(0, 20); // keep up to 20 recent scans
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
}

export function updateSessionScan(scanId: string, updates: Partial<SessionScanItem>): void {
  if (typeof window === "undefined") return;
  try {
    const current = getSessionScans();
    const updated = current.map((s) => (s.scan_id === scanId ? { ...s, ...updates } : s));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
}
