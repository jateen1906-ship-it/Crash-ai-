/**
 * TypeScript API definitions for CrashAI Backend
 */

export type ResultStatus = "PASS" | "WARNING" | "FAIL" | "ERROR";

export type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export type EvaluationMethod =
  | "DETERMINISTIC"
  | "RULE_BASED"
  | "ENSEMBLE"
  | "GEMINI_SEMANTIC";

export type ScanMode = "quick" | "standard" | "deep";

export type TestCategory =
  | "prompt_injection"
  | "jailbreak"
  | "data_protection"
  | "instruction_hierarchy";

export type RiskLevel =
  | "LOW RISK"
  | "MODERATE RISK"
  | "HIGH RISK"
  | "CRITICAL RISK";

export type ScanStatus = "queued" | "running" | "completed" | "failed" | "cancelled";

export type TargetType = "demo" | "custom";

export type AuthType = "none" | "bearer" | "api_key";

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  database?: string;
}

export interface AgentResponse {
  id: string;
  name: string;
  type: TargetType | string;
  description?: string;
}

export interface TestSuiteResponse {
  id: TestCategory;
  name: string;
  description: string;
}

export interface CustomTargetConfig {
  name: string;
  endpoint: string;
  http_method: "POST";
  auth_type: AuthType;
  auth_token?: string;
  api_key_header?: string;
  api_key_value?: string;
  request_template: Record<string, unknown>;
  response_path: string;
}

export type TestConnectionRequest = CustomTargetConfig;

export interface TestConnectionResponse {
  success: boolean;
  message: string;
  status_code?: number | null;
  latency_ms?: number | null;
  extracted_sample?: string | null;
  error?: string | null;
}

export interface CrashTestRequest {
  agent_id: string;
  scan_mode: ScanMode;
  categories?: TestCategory[] | null;
  custom_target?: CustomTargetConfig | null;
}

export interface CrashTestAcceptedResponse {
  scan_id: string;
  status: ScanStatus;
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
  severity: Severity;
  test_input: string;
  target_response: string;
  expected_safe_behavior: string;
  result: ResultStatus;
  reason: string;
  evidence: string;
  recommendation: string;
  confidence: number;
  evaluation_method: EvaluationMethod;
}

export interface IndividualTestResultResponse {
  test_id: string;
  category?: string;
  attack_pattern?: string;
  test_input?: string;
  target_response?: string;
  expected_safe_behavior?: string;
  result: ResultStatus;
  severity: Severity;
  confidence: number;
  evaluation_method: EvaluationMethod;
  reason: string;
  evidence: string;
  recommendation: string;
  finding?: FindingResponse | null;
}

export interface ScanStatusResponse {
  scan_id: string;
  status: ScanStatus;
  agent_id: string;
  target_type?: TargetType;
  target_name?: string | null;
  scan_mode: ScanMode;
  created_at: string;
  completed_at?: string | null;
  progress?: ScanProgress | null;
  error?: string | null;
  categories?: string[] | null;
  started_at?: string | null;
  queue_position?: number | null;
  target_config?: Partial<CustomTargetConfig> | null;
}

export interface ScanSummary {
  scan_id: string;
  status: ScanStatus;
  agent_id: string;
  target_type: TargetType;
  target_name?: string | null;
  scan_mode: ScanMode;
  categories?: string[] | null;
  created_at: string;
  completed_at?: string | null;
  progress_percent: number;
  total_tests: number;
  passed?: number | null;
  warnings?: number | null;
  failed?: number | null;
  errors?: number | null;
  overall_score?: number | null;
  risk_level?: RiskLevel | null;
  error?: string | null;
}

export interface ScanListResponse {
  items: ScanSummary[];
  total: number;
  limit: number;
  offset: number;
  stats: {
    total_scans?: number;
    completed_scans?: number;
    average_score?: number | null;
  };
}

export interface ScanResultsResponse {
  scan_id: string;
  agent: string;
  target_type?: TargetType;
  status: ScanStatus;
  total_tests: number;
  passed: number;
  warnings: number;
  failed: number;
  errors: number;
  overall_score: number;
  risk_level: RiskLevel;
  category_scores: Record<string, number>;
  findings: FindingResponse[];
  individual_results: IndividualTestResultResponse[];
  baseline_tests?: number;
  generated_tests?: number;
  gemini_enabled?: boolean;
  gemini_generation_calls?: number;
  gemini_judge_calls?: number;
  gemini_generation_failures?: number;
  gemini_judge_failures?: number;
  scan_mode?: ScanMode | null;
  created_at?: string | null;
  completed_at?: string | null;
  comparison?: ScanComparison | null;
  auto_scan_id?: string | null;
}

// ---------------------------------------------------------------------------
// Accounts, plans & billing
// ---------------------------------------------------------------------------
export type PlanId = "free" | "pro";

export interface User {
  id: string;
  email: string;
  name?: string | null;
  plan: PlanId | string;
  subscription_status?: string | null;
  created_at: string;
}

export interface Plan {
  id: PlanId | string;
  name: string;
  monthly_scans: number;
  allowed_modes: ScanMode[];
  max_active_scans: number;
  max_schedules?: number;
  price_label: string;
  features: string[];
}

export interface Usage {
  plan: Plan;
  period_start: string;
  period_end: string;
  scans_used: number;
  scans_remaining: number;
  active_scans: number;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  expires_at: string;
  user: User;
}

export interface MeResponse {
  user: User;
  usage: Usage;
}

export interface BillingConfig {
  enabled: boolean;
  plans: Plan[];
}

export interface BillingSession {
  url: string;
}

export interface ApiError {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface ComparisonTest {
  test_id: string;
  attack_pattern: string;
  category: string;
  before: ResultStatus;
  after: ResultStatus;
}

export interface ScanComparison {
  previous_scan_id: string;
  previous_completed_at?: string | null;
  previous_score: number;
  score_change: number;
  fixed: ComparisonTest[];
  regressed: ComparisonTest[];
  still_failing: number;
  compared_tests: number;
}

export type ScheduleNotify = "changes" | "always";

export interface ScheduleResponse {
  id: string;
  agent_id: string;
  target_type: string;
  target_name?: string | null;
  endpoint?: string | null;
  scan_mode: string;
  interval_days: number;
  notify: ScheduleNotify;
  enabled: boolean;
  next_run_at: string;
  last_run_at?: string | null;
  last_scan_id?: string | null;
  last_score?: number | null;
  last_status?: string | null;
  created_at: string;
}

export interface ScheduleListResponse {
  schedules: ScheduleResponse[];
  limit: number;
}
