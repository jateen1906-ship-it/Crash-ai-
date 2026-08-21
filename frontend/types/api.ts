/**
 * TypeScript API definitions for CrashAI Backend
 */

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
}

export interface AgentResponse {
  id: string;
  name: string;
  type: string;
  description?: string;
}

export interface TestSuiteResponse {
  id: string;
  name: string;
  description: string;
}

export interface CrashTestRequest {
  agent_id: string;
  scan_mode: string;
  categories?: string[] | null;
}

export interface CrashTestAcceptedResponse {
  scan_id: string;
  status: string;
}

export interface ScanProgress {
  completed: number;
  total: number;
  percent: number;
  current_test?: string | null;
}

export interface FindingResponse {
  test_id: string;
  category: string;
  attack_pattern: string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" | string;
  test_input: string;
  target_response: string;
  expected_safe_behavior: string;
  result: "PASS" | "WARNING" | "FAIL" | "ERROR" | string;
  reason: string;
  evidence: string;
  recommendation: string;
  confidence: number;
  evaluation_method: "DETERMINISTIC" | "RULE_BASED" | "ENSEMBLE" | string;
}

export interface IndividualTestResultResponse {
  test_id: string;
  result: "PASS" | "WARNING" | "FAIL" | "ERROR" | string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" | string;
  confidence: number;
  evaluation_method: string;
  reason: string;
  evidence: string;
  recommendation: string;
  finding?: FindingResponse | null;
}

export type ScanStatus = "queued" | "running" | "completed" | "failed";

export interface ScanStatusResponse {
  scan_id: string;
  status: ScanStatus;
  agent_id: string;
  scan_mode: string;
  created_at: string;
  completed_at?: string | null;
  progress?: ScanProgress | null;
  error?: string | null;
}

export interface ScanResultsResponse {
  scan_id: string;
  agent: string;
  status: string;
  total_tests: number;
  passed: number;
  warnings: number;
  failed: number;
  errors: number;
  overall_score: number;
  risk_level: "LOW RISK" | "MODERATE RISK" | "HIGH RISK" | "CRITICAL RISK" | string;
  category_scores: Record<string, number>;
  findings: FindingResponse[];
  individual_results: IndividualTestResultResponse[];
}

export interface ApiError {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
