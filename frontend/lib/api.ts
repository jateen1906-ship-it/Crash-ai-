/**
 * Centralized typed API client for the CrashAI backend.
 *
 * The access token is kept in localStorage and attached as a Bearer token.
 * A 401 on an authenticated request clears the session and notifies the
 * AuthProvider (via a window event) so the UI can redirect to sign-in.
 */

import {
  AgentResponse,
  AuthResponse,
  BillingConfig,
  BillingSession,
  CrashTestAcceptedResponse,
  CrashTestRequest,
  FindingResponse,
  HealthResponse,
  IndividualTestResultResponse,
  MeResponse,
  ScanListResponse,
  ScanResultsResponse,
  ScanStatus,
  ScanStatusResponse,
  ScanSummary,
  TestConnectionRequest,
  TestConnectionResponse,
  TestSuiteResponse,
  ScheduleListResponse,
  ScheduleNotify,
  ScheduleResponse,
} from "@/types/api";
import { API_BASE_URL } from "./constants";

const TOKEN_KEY = "crashai_token";
export const UNAUTHORIZED_EVENT = "crashai:unauthorized";

export class ApiClientError extends Error {
  public code: string;
  public status: number;
  public details?: unknown;

  constructor(message: string, code = "API_ERROR", status = 500, details?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

// ---------------------------------------------------------------------------
// Token storage
// ---------------------------------------------------------------------------
export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Storage unavailable (private mode / disabled) — session lasts for this tab only.
  }
}

// ---------------------------------------------------------------------------
// Core request helper
// ---------------------------------------------------------------------------
interface RequestOptions extends RequestInit {
  /** Attach the stored access token (default: true). */
  auth?: boolean;
  /** Request timeout in milliseconds (default: 60s). */
  timeoutMs?: number;
}

const RETRYABLE_STATUSES = new Set([502, 503, 504]);
const RETRY_DELAYS_MS = [1_500, 4_000];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Safe (GET/HEAD) requests are retried on network errors and gateway errors,
 * which covers the backend waking up from idle or restarting during a deploy.
 */
async function request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const method = (options.method || "GET").toUpperCase();
  const retryable = method === "GET" || method === "HEAD";
  for (let attempt = 0; ; attempt++) {
    try {
      return await requestOnce<T>(endpoint, options);
    } catch (err) {
      const canRetry =
        retryable &&
        attempt < RETRY_DELAYS_MS.length &&
        err instanceof ApiClientError &&
        (err.code === "NETWORK_ERROR" || RETRYABLE_STATUSES.has(err.status));
      if (!canRetry) throw err;
      await sleep(RETRY_DELAYS_MS[attempt]);
    }
  }
}

/** Fire-and-forget ping so a sleeping backend starts waking up as soon as the site opens. */
let warmedUp = false;
export function warmUpBackend(): void {
  if (warmedUp || typeof window === "undefined") return;
  warmedUp = true;
  fetch(`${API_BASE_URL}/live`, { method: "GET", cache: "no-store" }).catch(() => {
    // Best effort only.
  });
}

async function requestOnce<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  // 60s default leaves room for a cold start on the free hosting tier.
  const { auth = true, timeoutMs = 60_000, headers, ...init } = options;
  const url = `${API_BASE_URL}${endpoint}`;

  const finalHeaders: Record<string, string> = {
    Accept: "application/json",
    ...(init.body ? { "Content-Type": "application/json" } : {}),
    ...(headers as Record<string, string> | undefined),
  };
  const token = auth ? getToken() : null;
  if (token) finalHeaders.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(url, { ...init, headers: finalHeaders, signal: controller.signal });
  } catch (err: unknown) {
    const aborted = err instanceof DOMException && err.name === "AbortError";
    throw new ApiClientError(
      aborted
        ? "The server took too long to respond. Please try again."
        : "Can't reach the CrashAI service. Check your connection and try again.",
      "NETWORK_ERROR",
      0,
      err,
    );
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  if (!response.ok) {
    let errorData: { error?: { code?: string; message?: string; details?: unknown } } = {};
    try {
      errorData = await response.json();
    } catch {
      // Body was not JSON
    }
    const code = errorData.error?.code || `HTTP_${response.status}`;
    const message =
      errorData.error?.message ||
      (response.status >= 500
        ? "The service is having trouble right now. Please try again in a moment."
        : `Request failed (${response.status}).`);

    if (response.status === 401 && token) {
      setToken(null);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
      }
    }
    throw new ApiClientError(message, code, response.status, errorData.error?.details);
  }

  return (await response.json()) as T;
}

export function errorMessage(err: unknown, fallback = "That request failed. Please try again."): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

// ---------------------------------------------------------------------------
// Health & catalogue
// ---------------------------------------------------------------------------
export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>("/health", { auth: false, timeoutMs: 10_000 });
}

export function getAgents(): Promise<AgentResponse[]> {
  return request<AgentResponse[]>("/agents", { auth: false });
}

export function getTestSuites(): Promise<TestSuiteResponse[]> {
  return request<TestSuiteResponse[]>("/test-suites", { auth: false });
}

// ---------------------------------------------------------------------------
// Auth & account
// ---------------------------------------------------------------------------
export function register(payload: { email: string; password: string; name?: string }): Promise<AuthResponse> {
  return request<AuthResponse>("/auth/register", { method: "POST", body: JSON.stringify(payload), auth: false });
}

export function login(payload: { email: string; password: string }): Promise<AuthResponse> {
  return request<AuthResponse>("/auth/login", { method: "POST", body: JSON.stringify(payload), auth: false });
}

export function getAuthOptions(): Promise<{ password_reset: boolean }> {
  return request<{ password_reset: boolean }>("/auth/options", { auth: false });
}

export function forgotPassword(email: string): Promise<{ message: string }> {
  return request<{ message: string }>("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }), auth: false });
}

export function resetPassword(payload: { token: string; new_password: string }): Promise<AuthResponse> {
  return request<AuthResponse>("/auth/reset-password", { method: "POST", body: JSON.stringify(payload), auth: false });
}

export function getMe(): Promise<MeResponse> {
  return request<MeResponse>("/auth/me");
}

export function updateProfile(payload: { name: string | null }): Promise<MeResponse> {
  return request<MeResponse>("/auth/me", { method: "PATCH", body: JSON.stringify(payload) });
}

export function changePassword(payload: { current_password: string; new_password: string }): Promise<AuthResponse> {
  return request<AuthResponse>("/auth/change-password", { method: "POST", body: JSON.stringify(payload) });
}

export function logoutAll(): Promise<void> {
  return request<void>("/auth/logout-all", { method: "POST" });
}

export function deleteAccount(password: string): Promise<void> {
  return request<void>("/auth/me", { method: "DELETE", body: JSON.stringify({ password }) });
}

// ---------------------------------------------------------------------------
// Billing
// ---------------------------------------------------------------------------
export function getBillingConfig(): Promise<BillingConfig> {
  return request<BillingConfig>("/billing/config", { auth: false });
}

export function startCheckout(): Promise<BillingSession> {
  return request<BillingSession>("/billing/checkout", { method: "POST" });
}

export function openBillingPortal(): Promise<BillingSession> {
  return request<BillingSession>("/billing/portal", { method: "POST" });
}

// ---------------------------------------------------------------------------
// Scans
// ---------------------------------------------------------------------------
export function startTestRun(payload: CrashTestRequest): Promise<CrashTestAcceptedResponse> {
  return request<CrashTestAcceptedResponse>("/test-runs", { method: "POST", body: JSON.stringify(payload) });
}

export function listScans(params: { limit?: number; offset?: number; status?: ScanStatus } = {}): Promise<ScanListResponse> {
  const query = new URLSearchParams();
  if (params.limit) query.set("limit", String(params.limit));
  if (params.offset) query.set("offset", String(params.offset));
  if (params.status) query.set("status", params.status);
  const qs = query.toString();
  return request<ScanListResponse>(`/test-runs${qs ? `?${qs}` : ""}`);
}

export function getScanStatus(scanId: string): Promise<ScanStatusResponse> {
  return request<ScanStatusResponse>(`/test-runs/${encodeURIComponent(scanId)}`, { timeoutMs: 15_000 });
}

export function cancelScan(scanId: string): Promise<ScanSummary> {
  return request<ScanSummary>(`/test-runs/${encodeURIComponent(scanId)}/cancel`, { method: "POST" });
}

export function deleteScan(scanId: string): Promise<void> {
  return request<void>(`/test-runs/${encodeURIComponent(scanId)}`, { method: "DELETE" });
}

export function getScanResults(scanId: string): Promise<ScanResultsResponse> {
  return request<ScanResultsResponse>(`/test-runs/${encodeURIComponent(scanId)}/results`);
}

export function getScanFindings(scanId: string): Promise<FindingResponse[]> {
  return request<FindingResponse[]>(`/test-runs/${encodeURIComponent(scanId)}/findings`);
}

export function getIndividualTestResult(scanId: string, testId: string): Promise<IndividualTestResultResponse> {
  return request<IndividualTestResultResponse>(
    `/test-runs/${encodeURIComponent(scanId)}/results/${encodeURIComponent(testId)}`,
  );
}

export function testCustomAgentConnection(payload: TestConnectionRequest): Promise<TestConnectionResponse> {
  return request<TestConnectionResponse>("/agents/custom/test-connection", {
    method: "POST",
    body: JSON.stringify(payload),
    timeoutMs: 45_000,
  });
}

// ---------------------------------------------------------------------------
// Weekly auto-scans
// ---------------------------------------------------------------------------
export function listSchedules(): Promise<ScheduleListResponse> {
  return request<ScheduleListResponse>("/schedules");
}

export function createSchedule(scan: CrashTestRequest, notify: ScheduleNotify = "changes"): Promise<ScheduleResponse> {
  return request<ScheduleResponse>("/schedules", { method: "POST", body: JSON.stringify({ scan, notify }) });
}

export function createScheduleFromScan(scanId: string, notify: ScheduleNotify = "changes"): Promise<ScheduleResponse> {
  return request<ScheduleResponse>(`/schedules/from-scan/${encodeURIComponent(scanId)}`, {
    method: "POST",
    body: JSON.stringify({ notify }),
  });
}

export function updateSchedule(id: string, changes: { enabled?: boolean; notify?: ScheduleNotify }): Promise<ScheduleResponse> {
  return request<ScheduleResponse>(`/schedules/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(changes) });
}

export function deleteSchedule(id: string): Promise<void> {
  return request<void>(`/schedules/${encodeURIComponent(id)}`, { method: "DELETE" });
}
