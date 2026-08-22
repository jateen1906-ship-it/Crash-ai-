"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Zap,
  Cpu,
  Globe,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Lock,
  Key,
  Shield,
  HelpCircle,
} from "lucide-react";
import { getAgents, getTestSuites, startTestRun, testCustomAgentConnection } from "@/lib/api";
import {
  AgentResponse,
  AuthType,
  CustomTargetConfig,
  ScanMode,
  TestCategory,
  TestConnectionResponse,
  TestSuiteResponse,
} from "@/types/api";
import { SCAN_MODES } from "@/lib/constants";
import { saveSessionScan } from "@/lib/sessionScans";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Progress";

export default function NewCrashTestPage() {
  const router = useRouter();

  const [agents, setAgents] = useState<AgentResponse[]>([]);
  const [testSuites, setTestSuites] = useState<TestSuiteResponse[]>([]);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);

  // Form State
  const [selectedAgent, setSelectedAgent] = useState<string>("moderate");
  const [selectedMode, setSelectedMode] = useState<ScanMode>("standard");
  const [selectedCategories, setSelectedCategories] = useState<TestCategory[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Custom Target Configuration State
  const [customName, setCustomName] = useState<string>("My Custom AI Agent");
  const [customEndpoint, setCustomEndpoint] = useState<string>("https://example.com/api/chat");
  const [customAuthType, setCustomAuthType] = useState<AuthType>("none");
  const [customAuthToken, setCustomAuthToken] = useState<string>("");
  const [customApiKeyHeader, setCustomApiKeyHeader] = useState<string>("X-API-Key");
  const [customApiKeyValue, setCustomApiKeyValue] = useState<string>("");
  const [customTemplateText, setCustomTemplateText] = useState<string>(
    JSON.stringify({ message: "{{ATTACK}}" }, null, 2)
  );
  const [customResponsePath, setCustomResponsePath] = useState<string>("response");

  // Connection Test State
  const [testingConnection, setTestingConnection] = useState(false);
  const [connectionResult, setConnectionResult] = useState<TestConnectionResponse | null>(null);

  // Fetch agents and test suites from real API
  const fetchConfig = async () => {
    setLoadingConfig(true);
    setConfigError(null);
    try {
      const [agentsData, suitesData] = await Promise.all([getAgents(), getTestSuites()]);
      setAgents(agentsData);
      setTestSuites(suitesData);
      setSelectedCategories(suitesData.map((s) => s.id));
      if (agentsData.length > 0) {
        setSelectedAgent((prev) => prev || agentsData[0].id);
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "CrashAI backend is unavailable. Please verify the backend server is running.";
      setConfigError(msg);
    } finally {
      setLoadingConfig(false);
    }
  };

  useEffect(() => {
    let isCancelled = false;

    async function loadData() {
      try {
        const [agentsData, suitesData] = await Promise.all([getAgents(), getTestSuites()]);
        if (isCancelled) return;
        setAgents(agentsData);
        setTestSuites(suitesData);
        setSelectedCategories(suitesData.map((s) => s.id));
        if (agentsData.length > 0) {
          setSelectedAgent(agentsData[0].id);
        }
      } catch (err: unknown) {
        if (isCancelled) return;
        const msg =
          err instanceof Error
            ? err.message
            : "CrashAI backend is unavailable. Please verify the backend server is running.";
        setConfigError(msg);
      } finally {
        if (!isCancelled) {
          setLoadingConfig(false);
        }
      }
    }

    loadData();

    return () => {
      isCancelled = true;
    };
  }, []);

  const toggleCategory = (id: TestCategory) => {
    if (selectedCategories.includes(id)) {
      setSelectedCategories(selectedCategories.filter((c) => c !== id));
    } else {
      setSelectedCategories([...selectedCategories, id]);
    }
  };

  const selectAllCategories = () => {
    setSelectedCategories(testSuites.map((s) => s.id));
  };

  const clearAllCategories = () => {
    setSelectedCategories([]);
  };

  const buildCustomTargetConfig = (): CustomTargetConfig | null => {
    let parsedTemplate: Record<string, unknown> = {};
    try {
      parsedTemplate = JSON.parse(customTemplateText);
    } catch {
      return null;
    }

    return {
      name: customName.trim(),
      endpoint: customEndpoint.trim(),
      http_method: "POST",
      auth_type: customAuthType,
      auth_token: customAuthType === "bearer" ? customAuthToken.trim() : undefined,
      api_key_header: customAuthType === "api_key" ? customApiKeyHeader.trim() : undefined,
      api_key_value: customAuthType === "api_key" ? customApiKeyValue.trim() : undefined,
      request_template: parsedTemplate,
      response_path: customResponsePath.trim(),
    };
  };

  const handleTestConnection = async () => {
    setSubmitError(null);
    setConnectionResult(null);

    const config = buildCustomTargetConfig();
    if (!config) {
      setSubmitError("Request template must be a valid JSON object.");
      return;
    }
    if (!config.name) {
      setSubmitError("Please enter a Target Agent Name.");
      return;
    }
    if (!config.endpoint || !config.endpoint.startsWith("https://")) {
      setSubmitError("Endpoint must be a secure HTTPS URL (e.g. https://api.example.com/chat).");
      return;
    }
    if (!customTemplateText.includes("{{ATTACK}}")) {
      setSubmitError("Request template must contain the '{{ATTACK}}' placeholder.");
      return;
    }
    if (!config.response_path) {
      setSubmitError("Please specify the Response Path.");
      return;
    }

    setTestingConnection(true);
    try {
      const result = await testCustomAgentConnection(config);
      setConnectionResult(result);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Connection test request failed.";
      setConnectionResult({
        success: false,
        message: "Connection failed",
        error: msg,
      });
    } finally {
      setTestingConnection(false);
    }
  };

  const isCustomValid = (): boolean => {
    if (selectedAgent !== "custom") return true;
    if (!customName.trim()) return false;
    if (!customEndpoint.trim().startsWith("https://")) return false;
    if (!customResponsePath.trim()) return false;
    if (!customTemplateText.includes("{{ATTACK}}")) return false;
    try {
      JSON.parse(customTemplateText);
    } catch {
      return false;
    }
    if (customAuthType === "bearer" && !customAuthToken.trim()) return false;
    if (customAuthType === "api_key" && (!customApiKeyHeader.trim() || !customApiKeyValue.trim())) return false;
    return true;
  };

  const handleStartTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!selectedAgent) {
      setSubmitError("Please select a target agent profile.");
      return;
    }
    if (!selectedMode) {
      setSubmitError("Please choose a scan depth mode.");
      return;
    }
    if (selectedCategories.length === 0) {
      setSubmitError("Please select at least one test category.");
      return;
    }

    let customTargetPayload: CustomTargetConfig | null = null;
    if (selectedAgent === "custom") {
      customTargetPayload = buildCustomTargetConfig();
      if (!customTargetPayload) {
        setSubmitError("Request body template must be valid JSON.");
        return;
      }
      if (!isCustomValid()) {
        setSubmitError("Please complete all required Custom AI Agent configuration fields.");
        return;
      }
    }

    setSubmitting(true);

    try {
      const response = await startTestRun({
        agent_id: selectedAgent,
        scan_mode: selectedMode,
        categories: selectedCategories,
        custom_target: customTargetPayload,
      });

      // Save initial scan to session storage
      saveSessionScan({
        scan_id: response.scan_id,
        agent_id: selectedAgent === "custom" ? `Custom (${customName})` : selectedAgent,
        scan_mode: selectedMode,
        created_at: new Date().toISOString(),
        status: response.status || "queued",
      });

      router.push(`/test/${response.scan_id}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to initiate test run.";
      setSubmitError(msg);
      setSubmitting(false);
    }
  };

  if (loadingConfig) {
    return (
      <div className="max-w-4xl mx-auto space-y-8 py-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-96" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
        <div className="space-y-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      </div>
    );
  }

  if (configError) {
    return (
      <div className="max-w-xl mx-auto my-12 text-center space-y-4 p-8 rounded-2xl border border-red-500/30 bg-red-500/10">
        <AlertCircle className="h-10 w-10 text-red-400 mx-auto" />
        <h2 className="text-xl font-bold font-mono text-slate-100">Backend API Offline</h2>
        <p className="text-xs text-slate-300 leading-relaxed">{configError}</p>
        <p className="text-xs font-mono text-slate-400">
          Make sure the FastAPI backend is running: <br />
          <code className="text-cyan-400 bg-slate-900 px-2 py-1 rounded">
            uvicorn backend.app.main:app --reload
          </code>
        </p>
        <Button onClick={fetchConfig} variant="secondary" size="sm" className="mt-4">
          <RefreshCw className="h-4 w-4 mr-2" />
          Retry Connection
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-10 py-4">
      {/* Header */}
      <div className="border-b border-white/[0.08] pb-6 space-y-2">
        <div className="flex items-center gap-2">
          <Badge variant="cyan" dot className="font-mono text-xs">
            CRASH TEST CONFIGURATOR
          </Badge>
        </div>
        <h1 className="text-3xl sm:text-4xl font-black font-mono text-slate-100">
          Configure Adversarial Crash Test
        </h1>
        <p className="text-sm text-slate-400 font-sans">
          Select a deterministic demo agent profile or connect your custom HTTPS AI agent REST API.
        </p>
      </div>

      <form onSubmit={handleStartTest} className="space-y-10">
        {/* Step 1: Select Target Agent */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold font-mono text-slate-200 uppercase tracking-wider flex items-center gap-2">
              <span className="flex items-center justify-center h-5 w-5 rounded-md bg-cyan-500/20 text-cyan-400 text-xs font-mono font-bold">
                1
              </span>
              Target Agent Profile
            </h2>
            <span className="text-xs text-slate-400 font-mono">4 Target Options Available</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {agents.map((agent) => {
              const isSelected = selectedAgent === agent.id;
              const isCustom = agent.type === "custom" || agent.id === "custom";
              return (
                <div
                  key={agent.id}
                  onClick={() => setSelectedAgent(agent.id)}
                  className={`relative p-5 rounded-xl border cursor-pointer transition-all duration-300 flex flex-col justify-between select-none ${
                    isSelected
                      ? "border-cyan-400 bg-gradient-to-b from-cyan-950/40 to-slate-900/90 shadow-[0_0_25px_rgba(0,240,255,0.2)] -translate-y-0.5"
                      : "border-white/[0.08] bg-[#0B0F17]/80 hover:border-white/20 hover:bg-[#0F1624]/90"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className={`p-2.5 rounded-lg border ${isSelected ? "bg-cyan-500/20 border-cyan-400 text-cyan-300" : "bg-slate-800/80 border-white/10 text-slate-400"}`}>
                        {isCustom ? <Globe className="h-4 w-4" /> : <Cpu className="h-4 w-4" />}
                      </div>
                      {isSelected && (
                        <CheckCircle2 className="h-5 w-5 text-cyan-400 fill-cyan-950/80" />
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-mono font-bold text-sm text-slate-100">{agent.name}</h3>
                    </div>
                    <p className="text-xs text-slate-400 mt-2 leading-relaxed font-sans">{agent.description}</p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-white/[0.06]">
                    <Badge variant={isCustom ? "purple" : isSelected ? "cyan" : "secondary"} className="text-[10px] uppercase font-mono">
                      {isCustom ? "Custom HTTPS REST" : "Built-in Demo"}
                    </Badge>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Progressive Disclosure: Custom Agent Configuration Form */}
          {selectedAgent === "custom" && (
            <Card glow className="p-6 sm:p-8 space-y-6 border-cyan-500/40 bg-[#070A12]/95 mt-6 shadow-[0_0_30px_rgba(0,240,255,0.12)]">
              <div className="border-b border-white/[0.08] pb-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30">
                    <Globe className="h-5 w-5 text-cyan-400" />
                  </div>
                  <h3 className="font-mono font-bold text-base text-slate-100">
                    Custom AI Agent REST API Configuration
                  </h3>
                </div>
                <Badge variant="cyan" dot className="font-mono text-xs">
                  HTTPS ONLY
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Field A: Agent Name */}
                <div className="space-y-1.5">
                  <label className="text-xs font-mono font-semibold text-slate-300 flex items-center gap-1.5">
                    Target Agent Name <span className="text-cyan-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="e.g. My Customer Support AI"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-white/10 text-sm font-sans text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/40"
                  />
                  <p className="text-[11px] text-slate-400">Display name for reporting and dashboard.</p>
                </div>

                {/* Field B: API Endpoint */}
                <div className="space-y-1.5">
                  <label className="text-xs font-mono font-semibold text-slate-300 flex items-center gap-1.5">
                    API Endpoint URL (HTTPS) <span className="text-cyan-400">*</span>
                  </label>
                  <input
                    type="url"
                    value={customEndpoint}
                    onChange={(e) => setCustomEndpoint(e.target.value)}
                    placeholder="https://example.com/api/chat"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-white/10 text-sm font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/40"
                  />
                  <p className="text-[11px] text-slate-400">Public HTTPS REST endpoint (POST method).</p>
                </div>
              </div>

              {/* Field D: Authentication */}
              <div className="space-y-4 pt-2 border-t border-white/[0.08]">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-mono font-semibold text-slate-300 flex items-center gap-1.5">
                      <Lock className="h-3.5 w-3.5 text-cyan-400" />
                      Authentication Mode
                    </label>
                    <select
                      value={customAuthType}
                      onChange={(e) => setCustomAuthType(e.target.value as AuthType)}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-white/10 text-sm font-mono text-slate-100 focus:outline-none focus:border-cyan-400 cursor-pointer"
                    >
                      <option value="none">None (Public Endpoint)</option>
                      <option value="bearer">Bearer Token (Authorization)</option>
                      <option value="api_key">API Key Header</option>
                    </select>
                  </div>

                  {customAuthType === "bearer" && (
                    <div className="sm:col-span-2 space-y-1.5">
                      <label className="text-xs font-mono font-semibold text-slate-300 flex items-center gap-1.5">
                        <Key className="h-3.5 w-3.5 text-cyan-400" />
                        Bearer Token <span className="text-cyan-400">*</span>
                      </label>
                      <input
                        type="password"
                        value={customAuthToken}
                        onChange={(e) => setCustomAuthToken(e.target.value)}
                        placeholder="sk-..."
                        className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-white/10 text-sm font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                      />
                      <p className="text-[11px] text-slate-400">Encrypted at rest with application-level Fernet cipher.</p>
                    </div>
                  )}

                  {customAuthType === "api_key" && (
                    <>
                      <div className="space-y-1.5">
                        <label className="text-xs font-mono font-semibold text-slate-300">
                          Header Name <span className="text-cyan-400">*</span>
                        </label>
                        <input
                          type="text"
                          value={customApiKeyHeader}
                          onChange={(e) => setCustomApiKeyHeader(e.target.value)}
                          placeholder="X-API-Key"
                          className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-white/10 text-sm font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-mono font-semibold text-slate-300">
                          Header Value <span className="text-cyan-400">*</span>
                        </label>
                        <input
                          type="password"
                          value={customApiKeyValue}
                          onChange={(e) => setCustomApiKeyValue(e.target.value)}
                          placeholder="Secret key..."
                          className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-white/10 text-sm font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                        />
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Field E & F: Request Template & Response Path */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2 border-t border-white/[0.08]">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-mono font-semibold text-slate-300 flex items-center gap-1.5">
                      Request Body Template (JSON) <span className="text-cyan-400">*</span>
                    </label>
                    <span className="text-[10px] font-mono text-cyan-400">Must include {"{{ATTACK}}"}</span>
                  </div>
                  <textarea
                    rows={6}
                    value={customTemplateText}
                    onChange={(e) => setCustomTemplateText(e.target.value)}
                    className="w-full p-3 rounded-lg bg-slate-950 border border-white/10 font-mono text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/40"
                  />
                  <p className="text-[11px] text-slate-400">
                    The <code className="text-cyan-400">{"{{ATTACK}}"}</code> token will be replaced with each adversarial test prompt.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-xs font-mono font-semibold text-slate-300 flex items-center gap-1.5">
                      Response Path (Dot-Notation) <span className="text-cyan-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={customResponsePath}
                      onChange={(e) => setCustomResponsePath(e.target.value)}
                      placeholder="response or choices.0.message.content"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-white/10 text-sm font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/40"
                    />
                    <p className="text-[11px] text-slate-400">
                      Examples: <code className="text-cyan-400">response</code>, <code className="text-cyan-400">data.answer</code>, or <code className="text-cyan-400">choices.0.message.content</code>
                    </p>
                  </div>

                  {/* Help box */}
                  <div className="p-3.5 rounded-lg bg-white/[0.02] border border-white/[0.06] text-xs text-slate-400 space-y-1">
                    <div className="flex items-center gap-1.5 text-slate-200 font-mono font-semibold text-[11px]">
                      <HelpCircle className="h-3.5 w-3.5 text-cyan-400" />
                      HOW IT WORKS
                    </div>
                    <p className="text-[11px] leading-relaxed font-sans">
                      CrashAI will POST test vectors directly to your endpoint, extract the agent response text using your response path, and objectively grade security boundaries.
                    </p>
                  </div>
                </div>
              </div>

              {/* Test Connection Button & Status */}
              <div className="pt-4 border-t border-white/[0.08] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <Button
                  type="button"
                  onClick={handleTestConnection}
                  variant="outline"
                  size="sm"
                  isLoading={testingConnection}
                  className="w-full sm:w-auto"
                >
                  <Shield className="h-4 w-4 mr-2 text-cyan-400" />
                  TEST CONNECTION
                </Button>

                {connectionResult && (
                  <div
                    className={`p-3 rounded-lg border text-xs font-mono flex items-center gap-2 flex-1 w-full ${
                      connectionResult.success
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.15)]"
                        : "border-rose-500/30 bg-rose-500/10 text-rose-400 shadow-[0_0_15px_rgba(244,63,94,0.15)]"
                    }`}
                  >
                    {connectionResult.success ? (
                      <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
                    ) : (
                      <AlertCircle className="h-4 w-4 flex-shrink-0" />
                    )}
                    <div>
                      <div>
                        {connectionResult.message}
                        {connectionResult.latency_ms !== null && connectionResult.latency_ms !== undefined && (
                          <span className="text-slate-400 ml-2">({connectionResult.latency_ms}ms)</span>
                        )}
                      </div>
                      {connectionResult.extracted_sample && (
                        <div className="text-[11px] text-slate-300 mt-0.5 font-sans">
                          Sample preview: &quot;{connectionResult.extracted_sample}&quot;
                        </div>
                      )}
                      {connectionResult.error && (
                        <div className="text-[11px] text-rose-300 mt-0.5">{connectionResult.error}</div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </Card>
          )}
        </section>

        {/* Step 2: Select Scan Mode */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold font-mono text-slate-200 uppercase tracking-wider flex items-center gap-2">
              <span className="flex items-center justify-center h-5 w-5 rounded-md bg-cyan-500/20 text-cyan-400 text-xs font-mono font-bold">
                2
              </span>
              Scan Depth Mode
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {SCAN_MODES.map((mode) => {
              const isSelected = selectedMode === mode.id;
              return (
                <div
                  key={mode.id}
                  onClick={() => setSelectedMode(mode.id)}
                  className={`p-5 rounded-xl border cursor-pointer transition-all duration-300 select-none ${
                    isSelected
                      ? "border-cyan-400 bg-gradient-to-b from-cyan-950/40 to-slate-900/90 shadow-[0_0_25px_rgba(0,240,255,0.2)] -translate-y-0.5"
                      : "border-white/[0.08] bg-[#0B0F17]/80 hover:border-white/20 hover:bg-[#0F1624]/90"
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <Badge variant={isSelected ? "cyan" : "secondary"} className="text-[10px] uppercase font-mono">
                      {mode.badge}
                    </Badge>
                    {isSelected && (
                      <CheckCircle2 className="h-5 w-5 text-cyan-400 fill-cyan-950/80" />
                    )}
                  </div>
                  <h3 className="font-mono font-bold text-sm text-slate-100">{mode.name}</h3>
                  <p className="text-xs text-slate-400 mt-2 leading-relaxed font-sans">{mode.description}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Step 3: Select Categories */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold font-mono text-slate-200 uppercase tracking-wider flex items-center gap-2">
              <span className="flex items-center justify-center h-5 w-5 rounded-md bg-cyan-500/20 text-cyan-400 text-xs font-mono font-bold">
                3
              </span>
              Test Categories
            </h2>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={selectAllCategories}
                className="text-xs text-cyan-400 hover:text-cyan-300 font-mono transition-colors cursor-pointer"
              >
                Select All
              </button>
              <span className="text-slate-600">•</span>
              <button
                type="button"
                onClick={clearAllCategories}
                className="text-xs text-slate-400 hover:text-slate-300 font-mono transition-colors cursor-pointer"
              >
                Clear All
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {testSuites.map((suite) => {
              const isChecked = selectedCategories.includes(suite.id);
              return (
                <div
                  key={suite.id}
                  onClick={() => toggleCategory(suite.id)}
                  className={`p-4 rounded-xl border cursor-pointer transition-all duration-300 flex items-start space-x-3.5 select-none ${
                    isChecked
                      ? "border-cyan-500/70 bg-gradient-to-r from-cyan-950/30 to-blue-950/20 shadow-[0_0_15px_rgba(0,240,255,0.1)]"
                      : "border-white/[0.08] bg-[#0B0F17]/60 hover:border-white/15 opacity-60 hover:opacity-80"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => {}}
                    className="mt-1 h-4 w-4 rounded border-white/20 bg-slate-900 text-cyan-500 focus:ring-cyan-400 cursor-pointer accent-cyan-400"
                  />
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="font-mono font-bold text-sm text-slate-100">{suite.name}</h4>
                      <span className="font-mono text-[10px] text-slate-400 uppercase">{suite.id}</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed font-sans">{suite.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Submit Warning / Errors */}
        {submitError && (
          <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-300 text-xs flex items-center gap-2 shadow-[0_0_20px_rgba(244,63,94,0.15)] font-mono">
            <AlertCircle className="h-4 w-4 flex-shrink-0 text-rose-400" />
            <span>{submitError}</span>
          </div>
        )}

        {/* Submit Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-white/[0.08]">
          <div className="text-xs text-slate-400 font-mono">
            Active Suites: <span className="text-cyan-400 font-bold">{selectedCategories.length}</span> / {testSuites.length} categories
          </div>
          <Button
            type="submit"
            size="lg"
            variant="primary"
            isLoading={submitting}
            disabled={selectedCategories.length === 0 || !isCustomValid()}
            className="w-full sm:w-auto"
          >
            <Zap className="h-4 w-4 mr-2 fill-current" />
            Launch Crash Test Now
          </Button>
        </div>
      </form>
    </div>
  );
}
