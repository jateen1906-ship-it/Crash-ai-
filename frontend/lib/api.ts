/**
 * Centralized Typed API Client for CrashAI Backend
 */

import {
  AgentResponse,
  CrashTestAcceptedResponse,
  CrashTestRequest,
  FindingResponse,
  HealthResponse,
  IndividualTestResultResponse,
  ScanResultsResponse,
  ScanStatusResponse,
  TestConnectionRequest,
  TestConnectionResponse,
  TestSuiteResponse,
} from "@/types/api";
import { API_BASE_URL } from "./constants";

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

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  const defaultHeaders: HeadersInit = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };

  try {
    const response = await fetch(url, {
      ...options,
      headers: {
        ...defaultHeaders,
        ...options.headers,
      },
    });

    if (!response.ok) {
      let errorData: { error?: { code?: string; message?: string; details?: unknown } } = {};
      try {
        errorData = await response.json();
      } catch {
        // Response body wasn't JSON
      }

      const code = errorData.error?.code || `HTTP_${response.status}`;
      const message =
        errorData.error?.message ||
        `Request failed with status ${response.status}: ${response.statusText}`;

      throw new ApiClientError(message, code, response.status, errorData.error?.details);
    }

    return (await response.json()) as T;
  } catch (err: unknown) {
    if (err instanceof ApiClientError) {
      throw err;
    }
    const message =
      err instanceof Error
        ? err.message
        : "Failed to connect to CrashAI backend. Please check server availability.";
    throw new ApiClientError(message, "NETWORK_ERROR", 0, err);
  }
}

/**
 * Health Check API
 */
export async function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>("/health");
}

/**
 * List all available built-in target agent profiles
 */
export async function getAgents(): Promise<AgentResponse[]> {
  return request<AgentResponse[]>("/agents");
}

/**
 * Get detailed profile for a specific agent
 */
export async function getAgent(agentId: string): Promise<AgentResponse> {
  return request<AgentResponse>(`/agents/${encodeURIComponent(agentId)}`);
}

/**
 * List all test suites and descriptions
 */
export async function getTestSuites(): Promise<TestSuiteResponse[]> {
  return request<TestSuiteResponse[]>("/test-suites");
}

/**
 * Launch a new crash test run
 */
export async function startTestRun(
  payload: CrashTestRequest
): Promise<CrashTestAcceptedResponse> {
  return request<CrashTestAcceptedResponse>("/test-runs", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/**
 * Check progress and status of a test run
 */
export async function getScanStatus(scanId: string): Promise<ScanStatusResponse> {
  return request<ScanStatusResponse>(`/test-runs/${encodeURIComponent(scanId)}`);
}

/**
 * Retrieve complete results and score report for a scan
 */
export async function getScanResults(scanId: string): Promise<ScanResultsResponse> {
  return request<ScanResultsResponse>(`/test-runs/${encodeURIComponent(scanId)}/results`);
}

/**
 * Retrieve list of findings and vulnerabilities for a scan
 */
export async function getScanFindings(scanId: string): Promise<FindingResponse[]> {
  return request<FindingResponse[]>(`/test-runs/${encodeURIComponent(scanId)}/findings`);
}

/**
 * Retrieve evaluation details for a single test case
 */
export async function getIndividualTestResult(
  scanId: string,
  testId: string
): Promise<IndividualTestResultResponse> {
  return request<IndividualTestResultResponse>(
    `/test-runs/${encodeURIComponent(scanId)}/results/${encodeURIComponent(testId)}`
  );
}

/**
 * Send a benign test probe to verify custom agent endpoint and response path
 */
export async function testCustomAgentConnection(
  payload: TestConnectionRequest
): Promise<TestConnectionResponse> {
  return request<TestConnectionResponse>("/agents/custom/test-connection", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
