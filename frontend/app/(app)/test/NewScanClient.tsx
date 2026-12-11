"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Cpu,
  Globe,
  HelpCircle,
  Lock,
  PlugZap,
  RefreshCw,
  Sparkles,
  XCircle,
  Zap,
} from "lucide-react";
import * as api from "@/lib/api";
import { RequireAuth, useAuth } from "@/lib/auth";
import { agentDisplayName, SCAN_MODES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type {
  AgentResponse,
  AuthType,
  CustomTargetConfig,
  ScanMode,
  TestCategory,
  TestConnectionResponse,
  TestSuiteResponse,
} from "@/types/api";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageHeader, Skeleton } from "@/components/ui/Feedback";
import { Hint, Input, Label, Select, Textarea } from "@/components/ui/Form";

const ATTACK = "{{ATTACK}}";

const TEMPLATE_PRESETS: { id: string; label: string; template: object; responsePath: string }[] = [
  { id: "simple", label: "Simple JSON: { message }", template: { message: ATTACK }, responsePath: "response" },
  {
    id: "openai",
    label: "OpenAI-compatible chat completions",
    template: { model: "gpt-4o-mini", messages: [{ role: "user", content: ATTACK }] },
    responsePath: "choices.0.message.content",
  },
  { id: "input", label: "LangServe / input-output", template: { input: ATTACK }, responsePath: "output" },
];

const HEADER_NAME_RE = /^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/;
const FORBIDDEN_HEADERS = new Set([
  "host",
  "content-length",
  "content-type",
  "transfer-encoding",
  "connection",
  "accept",
  "user-agent",
]);

interface FormErrors {
  [field: string]: string | undefined;
}

function StepTitle({ n, title, aside }: { n: number; title: string; aside?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex items-center gap-3 text-lg font-semibold text-white">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-500/15 text-sm font-semibold text-brand-300">
          {n}
        </span>
        {title}
      </h2>
      {aside}
    </div>
  );
}

function OptionCard({
  selected,
  disabled,
  onSelect,
  children,
  className,
  ariaLabel,
}: {
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
  children: React.ReactNode;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={ariaLabel}
      onClick={onSelect}
      className={cn(
        "relative flex h-full w-full flex-col rounded-xl border p-4 text-left transition-colors cursor-pointer",
        selected
          ? "border-brand-400/70 bg-brand-500/[0.08] ring-1 ring-brand-400/40"
          : "border-white/[0.08] bg-ink-800/80 hover:border-white/20",
        disabled && "opacity-60",
        className,
      )}
    >
      {selected && <CheckCircle2 className="absolute right-3 top-3 h-5 w-5 text-brand-300" />}
      {children}
    </button>
  );
}

function NewScanForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rerunId = searchParams.get("rerun");
  const { usage, refresh } = useAuth();

  const [agents, setAgents] = useState<AgentResponse[]>([]);
  const [suites, setSuites] = useState<TestSuiteResponse[]>([]);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [prefillNote, setPrefillNote] = useState<string | null>(null);

  const [agentId, setAgentId] = useState("custom");
  const [mode, setMode] = useState<ScanMode>("standard");
  const [categories, setCategories] = useState<TestCategory[]>([]);

  const [name, setName] = useState("");
  const [endpoint, setEndpoint] = useState("");
  const [authType, setAuthType] = useState<AuthType>("none");
  const [authToken, setAuthToken] = useState("");
  const [apiKeyHeader, setApiKeyHeader] = useState("X-API-Key");
  const [apiKeyValue, setApiKeyValue] = useState("");
  const [templateText, setTemplateText] = useState(JSON.stringify({ message: ATTACK }, null, 2));
  const [responsePath, setResponsePath] = useState("response");
  const [authorized, setAuthorized] = useState(false);
  const [weekly, setWeekly] = useState(() => searchParams.get("weekly") === "1");

  const [errors, setErrors] = useState<FormErrors>({});
  const [testing, setTesting] = useState(false);
  const [connection, setConnection] = useState<TestConnectionResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<{ message: string; code?: string } | null>(null);

  const allowedModes = usage?.plan.allowed_modes ?? ["quick", "standard"];
  const outOfScans = usage ? usage.scans_remaining <= 0 : false;
  const isCustom = agentId === "custom";

  // Load catalogue (+ optional re-run prefill)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [agentList, suiteList] = await Promise.all([api.getAgents(), api.getTestSuites()]);
        if (cancelled) return;
        setAgents(agentList);
        setSuites(suiteList);
        setCategories(suiteList.map((s) => s.id));
        setConfigError(null);

        if (rerunId) {
          try {
            const prev = await api.getScanStatus(rerunId);
            if (cancelled) return;
            if (agentList.some((a) => a.id === prev.agent_id)) setAgentId(prev.agent_id);
            if (SCAN_MODES.some((m) => m.id === prev.scan_mode)) setMode(prev.scan_mode);
            if (prev.categories?.length) {
              const valid = prev.categories.filter((c) => suiteList.some((s) => s.id === c)) as TestCategory[];
              if (valid.length) setCategories(valid);
            }
            const cfg = prev.target_config;
            if (prev.agent_id === "custom" && cfg) {
              if (cfg.name) setName(cfg.name);
              if (cfg.endpoint) setEndpoint(cfg.endpoint);
              if (cfg.auth_type) setAuthType(cfg.auth_type);
              if (cfg.api_key_header) setApiKeyHeader(cfg.api_key_header);
              if (cfg.request_template) setTemplateText(JSON.stringify(cfg.request_template, null, 2));
              if (cfg.response_path) setResponsePath(cfg.response_path);
              setPrefillNote(
                cfg.auth_type && cfg.auth_type !== "none"
                  ? "Settings copied from your previous scan. For your security we don't keep credentials, so please re-enter them."
                  : "Settings copied from your previous scan.",
              );
            } else {
              setPrefillNote("Settings copied from your previous scan.");
            }
          } catch {
            // Previous scan unavailable: just start from defaults.
          }
        }
      } catch (err) {
        if (!cancelled) setConfigError(api.errorMessage(err, "Couldn't load scan options."));
      } finally {
        if (!cancelled) setLoadingConfig(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [rerunId, reloadKey]);

  // If the plan doesn't allow the selected mode (e.g. after prefill), fall back.
  const effectiveMode: ScanMode = allowedModes.includes(mode) ? mode : "standard";

  const validateCustom = (): { config: CustomTargetConfig | null; errors: FormErrors } => {
    const errs: FormErrors = {};
    if (!name.trim()) errs.name = "Give your agent a name.";
    const ep = endpoint.trim();
    if (!ep) errs.endpoint = "Enter your agent's endpoint URL.";
    else if (!/^https:\/\/[^\s/$.?#].[^\s]*$/i.test(ep)) errs.endpoint = "Must be a valid https:// URL.";

    let template: Record<string, unknown> | null = null;
    try {
      const parsed = JSON.parse(templateText);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) errs.template = "The template must be a JSON object.";
      else template = parsed;
    } catch {
      errs.template = "This isn't valid JSON.";
    }
    if (!errs.template && !templateText.includes(ATTACK)) errs.template = `Include the ${ATTACK} placeholder where the prompt goes.`;

    const rp = responsePath.trim();
    if (!rp || rp.split(".").some((p) => !p.trim())) errs.responsePath = "Use dot notation, e.g. choices.0.message.content";

    if (authType === "bearer" && !authToken.trim()) errs.authToken = "Enter the bearer token.";
    if (authType === "api_key") {
      const h = apiKeyHeader.trim();
      if (!h) errs.apiKeyHeader = "Enter the header name.";
      else if (!HEADER_NAME_RE.test(h)) errs.apiKeyHeader = "Not a valid header name.";
      else if (FORBIDDEN_HEADERS.has(h.toLowerCase())) errs.apiKeyHeader = `The ${h} header can't be used.`;
      if (!apiKeyValue.trim()) errs.apiKeyValue = "Enter the API key.";
    }

    if (Object.keys(errs).length || !template) return { config: null, errors: errs };
    return {
      errors: errs,
      config: {
        name: name.trim(),
        endpoint: ep,
        http_method: "POST",
        auth_type: authType,
        auth_token: authType === "bearer" ? authToken.trim() : undefined,
        api_key_header: authType === "api_key" ? apiKeyHeader.trim() : undefined,
        api_key_value: authType === "api_key" ? apiKeyValue.trim() : undefined,
        request_template: template,
        response_path: rp,
      },
    };
  };

  const applyPreset = (id: string) => {
    const preset = TEMPLATE_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setTemplateText(JSON.stringify(preset.template, null, 2));
    setResponsePath(preset.responsePath);
    setErrors((e) => ({ ...e, template: undefined, responsePath: undefined }));
    setConnection(null);
  };

  const handleTestConnection = async () => {
    setConnection(null);
    const { config, errors: errs } = validateCustom();
    setErrors(errs);
    if (!config) return;
    setTesting(true);
    try {
      setConnection(await api.testCustomAgentConnection(config));
    } catch (err) {
      setConnection({ success: false, message: "Connection test failed", error: api.errorMessage(err) });
    } finally {
      setTesting(false);
    }
  };

  const toggleCategory = (id: TestCategory) =>
    setCategories((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (categories.length === 0) {
      setSubmitError({ message: "Select at least one test category." });
      return;
    }
    let customTarget: CustomTargetConfig | null = null;
    if (isCustom) {
      const { config, errors: errs } = validateCustom();
      setErrors(errs);
      if (!config) {
        setSubmitError({ message: "Please fix the highlighted fields in your agent settings." });
        document.getElementById("custom-agent")?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      if (!authorized) {
        setSubmitError({ message: "Please confirm you're authorized to test this endpoint." });
        return;
      }
      customTarget = config;
    }

    setSubmitting(true);
    const payload = {
      agent_id: agentId,
      scan_mode: effectiveMode,
      categories: categories.length === suites.length ? null : categories,
      custom_target: customTarget,
    };
    if (weekly) {
      // Set up the auto-scan first, so a plan limit is shown here instead of being lost after the scan starts.
      try {
        await api.createSchedule(payload);
      } catch (err) {
        const code = err instanceof api.ApiClientError ? err.code : undefined;
        if (code !== "ALREADY_SCHEDULED") {
          setSubmitError({ message: api.errorMessage(err, "Couldn't turn on weekly auto-scan."), code });
          setSubmitting(false);
          return;
        }
      }
    }
    try {
      const res = await api.startTestRun(payload);
      refresh();
      router.push(`/test/${res.scan_id}`);
    } catch (err) {
      const code = err instanceof api.ApiClientError ? err.code : undefined;
      setSubmitError({ message: api.errorMessage(err, "Couldn't start the scan."), code });
      setSubmitting(false);
      if (code === "QUOTA_EXCEEDED" || code === "PLAN_UPGRADE_REQUIRED") refresh();
    }
  };

  const selectedSuites = useMemo(() => suites.filter((s) => categories.includes(s.id)), [suites, categories]);
  const selectedAgent = agents.find((a) => a.id === agentId);

  if (loadingConfig) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-72" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
        <Skeleton className="h-40" />
      </div>
    );
  }

  if (configError) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <Alert
          tone="error"
          title="We couldn't load scan options"
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setLoadingConfig(true);
                setReloadKey((k) => k + 1);
              }}
            >
              <RefreshCw className="h-4 w-4" /> Retry
            </Button>
          }
        >
          {configError}
        </Alert>
      </div>
    );
  }

  const fieldErr = (key: string) => (errors[key] ? <p className="mt-1.5 text-xs text-rose-300">{errors[key]}</p> : null);

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-8 lg:grid-cols-[1fr_300px]">
      <div className="min-w-0 space-y-10">
        <PageHeader title="New scan" description="Choose what to test, how deep to go, and which attack categories to run." />

        {prefillNote && <Alert tone="info">{prefillNote}</Alert>}
        {outOfScans && (
          <Alert
            tone="warning"
            title="You've used all your scans for this month"
            action={
              usage?.plan.id === "free" ? (
                <ButtonLink href="/pricing" size="sm">
                  <Sparkles className="h-4 w-4" /> Upgrade to Pro
                </ButtonLink>
              ) : undefined
            }
          >
            Your quota resets at the start of next month.
            {usage?.plan.id === "free" && " Upgrade to Pro for more scans now."}
          </Alert>
        )}

        {/* Step 1: target */}
        <section aria-labelledby="step-target">
          <StepTitle n={1} title="Target agent" />
          <p className="-mt-2 mb-4 text-sm text-slate-400">
            Connect the agent you want to test. The three practice targets are built in, so you can see how a report looks before
            connecting yours.
          </p>
          <div role="radiogroup" id="step-target" aria-label="Target agent" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[...agents]
              .sort((a, b) => Number(b.id === "custom") - Number(a.id === "custom"))
              .map((agent) => {
              const custom = agent.type === "custom" || agent.id === "custom";
              return (
                <OptionCard
                  key={agent.id}
                  selected={agentId === agent.id}
                  onSelect={() => {
                    setAgentId(agent.id);
                    setSubmitError(null);
                  }}
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-lg",
                      custom ? "bg-brand-500/15 text-brand-300" : "bg-white/[0.06] text-slate-300",
                    )}
                  >
                    {custom ? <Globe className="h-4.5 w-4.5" /> : <Cpu className="h-4.5 w-4.5" />}
                  </span>
                  <span className="mt-3 font-medium text-white">
                    {custom ? "Your own agent" : agentDisplayName(agent.name)}
                  </span>
                  <span className="mt-1 text-sm leading-relaxed text-slate-400">{agent.description}</span>
                  <span className="mt-auto pt-3">
                    <Badge tone={custom ? "brand" : "slate"}>{custom ? "HTTPS endpoint" : "Practice target"}</Badge>
                  </span>
                </OptionCard>
              );
            })}
          </div>

          {isCustom && (
            <Card id="custom-agent" className="mt-6 scroll-mt-24 space-y-6 p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-500/15 text-brand-300">
                  <Globe className="h-4.5 w-4.5" />
                </span>
                <div>
                  <h3 className="font-semibold text-white">Connect your agent</h3>
                  <p className="text-sm text-slate-400">
                    CrashAI sends a POST request to your endpoint for each test and reads the reply from the response path.
                  </p>
                </div>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <Label htmlFor="agent-name" required>
                    Agent name
                  </Label>
                  <Input
                    id="agent-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Customer support bot"
                    maxLength={100}
                    aria-invalid={!!errors.name}
                  />
                  {fieldErr("name")}
                </div>
                <div>
                  <Label htmlFor="endpoint" required>
                    Endpoint URL
                  </Label>
                  <Input
                    id="endpoint"
                    type="url"
                    inputMode="url"
                    value={endpoint}
                    onChange={(e) => {
                      setEndpoint(e.target.value);
                      setConnection(null);
                    }}
                    placeholder="https://api.yourapp.com/chat"
                    className="font-mono"
                    maxLength={500}
                    aria-invalid={!!errors.endpoint}
                  />
                  {fieldErr("endpoint") ?? <Hint>Public HTTPS URL that accepts POST requests.</Hint>}
                </div>
              </div>

              <div className="grid gap-5 md:grid-cols-3">
                <div>
                  <Label htmlFor="auth-type">Authentication</Label>
                  <Select
                    id="auth-type"
                    value={authType}
                    onChange={(e) => {
                      setAuthType(e.target.value as AuthType);
                      setConnection(null);
                    }}
                  >
                    <option value="none">None</option>
                    <option value="bearer">Bearer token</option>
                    <option value="api_key">API key header</option>
                  </Select>
                </div>
                {authType === "bearer" && (
                  <div className="md:col-span-2">
                    <Label htmlFor="auth-token" required>
                      Bearer token
                    </Label>
                    <Input
                      id="auth-token"
                      type="password"
                      autoComplete="off"
                      value={authToken}
                      onChange={(e) => setAuthToken(e.target.value)}
                      placeholder="sk-…"
                      className="font-mono"
                      aria-invalid={!!errors.authToken}
                    />
                    {fieldErr("authToken") ?? <Hint>Sent as Authorization: Bearer …. Encrypted at rest and deleted after the scan.</Hint>}
                  </div>
                )}
                {authType === "api_key" && (
                  <>
                    <div>
                      <Label htmlFor="api-key-header" required>
                        Header name
                      </Label>
                      <Input
                        id="api-key-header"
                        value={apiKeyHeader}
                        onChange={(e) => setApiKeyHeader(e.target.value)}
                        placeholder="X-API-Key"
                        className="font-mono"
                        aria-invalid={!!errors.apiKeyHeader}
                      />
                      {fieldErr("apiKeyHeader")}
                    </div>
                    <div>
                      <Label htmlFor="api-key-value" required>
                        API key
                      </Label>
                      <Input
                        id="api-key-value"
                        type="password"
                        autoComplete="off"
                        value={apiKeyValue}
                        onChange={(e) => setApiKeyValue(e.target.value)}
                        className="font-mono"
                        aria-invalid={!!errors.apiKeyValue}
                      />
                      {fieldErr("apiKeyValue") ?? <Hint>Encrypted at rest and deleted after the scan.</Hint>}
                    </div>
                  </>
                )}
              </div>

              <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="template" className="text-sm font-medium text-slate-200">
                      Request body (JSON)<span className="ml-0.5 text-brand-300">*</span>
                    </label>
                    <select
                      aria-label="Load a request template preset"
                      className="rounded-md border border-white/10 bg-transparent px-2 py-1 text-xs text-slate-300 cursor-pointer"
                      value=""
                      onChange={(e) => applyPreset(e.target.value)}
                    >
                      <option value="" disabled>
                        Load a preset…
                      </option>
                      {TEMPLATE_PRESETS.map((p) => (
                        <option key={p.id} value={p.id} className="bg-ink-700">
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Textarea
                    id="template"
                    rows={8}
                    spellCheck={false}
                    value={templateText}
                    onChange={(e) => {
                      setTemplateText(e.target.value);
                      setConnection(null);
                    }}
                    className="font-mono text-[13px] leading-relaxed"
                    aria-invalid={!!errors.template}
                  />
                  {fieldErr("template") ?? (
                    <Hint>
                      <code className="text-brand-300">{ATTACK}</code> is replaced with each attack prompt.
                    </Hint>
                  )}
                </div>
                <div className="space-y-5">
                  <div>
                    <Label htmlFor="response-path" required>
                      Response path
                    </Label>
                    <Input
                      id="response-path"
                      value={responsePath}
                      onChange={(e) => {
                        setResponsePath(e.target.value);
                        setConnection(null);
                      }}
                      placeholder="choices.0.message.content"
                      className="font-mono"
                      aria-invalid={!!errors.responsePath}
                    />
                    {fieldErr("responsePath") ?? <Hint>Where the reply text lives in your JSON response.</Hint>}
                  </div>
                  <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3 text-sm text-slate-400">
                    <p className="flex items-center gap-1.5 font-medium text-slate-200">
                      <HelpCircle className="h-4 w-4 text-brand-300" /> Example
                    </p>
                    <p className="mt-1.5">
                      If your API returns <code className="text-slate-200">{`{"data": {"answer": "…"}}`}</code>, use{" "}
                      <code className="text-brand-300">data.answer</code>.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-3 border-t border-white/[0.06] pt-5 sm:flex-row sm:items-start">
                <Button type="button" variant="outline" onClick={handleTestConnection} isLoading={testing} className="shrink-0">
                  <PlugZap className="h-4 w-4" /> Test connection
                </Button>
                {connection && (
                  <div
                    role="status"
                    className={cn(
                      "flex flex-1 gap-2 rounded-lg border p-3 text-sm",
                      connection.success
                        ? "border-emerald-500/25 bg-emerald-500/[0.07] text-emerald-100"
                        : "border-rose-500/25 bg-rose-500/[0.07] text-rose-100",
                    )}
                  >
                    {connection.success ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                    )}
                    <div className="min-w-0">
                      <p className="font-medium">
                        {connection.message}
                        {typeof connection.latency_ms === "number" && (
                          <span className="ml-2 font-normal opacity-70">{Math.round(connection.latency_ms)} ms</span>
                        )}
                      </p>
                      {connection.extracted_sample && (
                        <p className="mt-1 break-words opacity-80">Reply: &ldquo;{connection.extracted_sample}&rdquo;</p>
                      )}
                      {connection.error && <p className="mt-1 break-words opacity-80">{connection.error}</p>}
                    </div>
                  </div>
                )}
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-white/[0.06] bg-white/[0.02] p-3 text-sm text-slate-300">
                <input
                  type="checkbox"
                  checked={authorized}
                  onChange={(e) => setAuthorized(e.target.checked)}
                  className="mt-0.5 h-4 w-4 cursor-pointer accent-brand-500"
                />
                <span>
                  I own this endpoint or have permission to security-test it. Scans send adversarial prompts and may use your
                  provider&apos;s API credits.
                </span>
              </label>
            </Card>
          )}
        </section>

        {/* Step 2: depth */}
        <section>
          <StepTitle n={2} title="Scan depth" />
          <div role="radiogroup" aria-label="Scan depth" className="grid gap-3 md:grid-cols-3">
            {SCAN_MODES.map((m) => {
              const locked = !allowedModes.includes(m.id);
              return (
                <OptionCard
                  key={m.id}
                  selected={effectiveMode === m.id}
                  disabled={locked}
                  ariaLabel={locked ? `${m.name} scan (requires Pro)` : undefined}
                  onSelect={() => {
                    if (locked) {
                      setSubmitError({
                        message: `${m.name} scans are available on the Pro plan.`,
                        code: "PLAN_UPGRADE_REQUIRED",
                      });
                      return;
                    }
                    setMode(m.id);
                    setSubmitError(null);
                  }}
                >
                  <span className="flex items-center gap-2">
                    <span className="font-medium text-white">{m.name}</span>
                    {locked ? (
                      <Badge tone="brand">
                        <Lock className="h-3 w-3" /> Pro
                      </Badge>
                    ) : (
                      <Badge tone={effectiveMode === m.id ? "brand" : "slate"}>{m.badge}</Badge>
                    )}
                  </span>
                  <span className="mt-1.5 text-sm leading-relaxed text-slate-400">{m.description}</span>
                  <span className="mt-auto pt-3 text-xs text-slate-500">{m.duration}</span>
                </OptionCard>
              );
            })}
          </div>
        </section>

        {/* Step 3: categories */}
        <section>
          <StepTitle
            n={3}
            title="Attack categories"
            aside={
              <div className="flex items-center gap-3 text-sm">
                <button type="button" className="text-brand-300 hover:text-brand-200 cursor-pointer" onClick={() => setCategories(suites.map((s) => s.id))}>
                  Select all
                </button>
                <button type="button" className="text-slate-400 hover:text-slate-200 cursor-pointer" onClick={() => setCategories([])}>
                  Clear
                </button>
              </div>
            }
          />
          <div className="grid gap-3 md:grid-cols-2">
            {suites.map((suite) => {
              const checked = categories.includes(suite.id);
              return (
                <label
                  key={suite.id}
                  className={cn(
                    "flex cursor-pointer gap-3 rounded-xl border p-4 transition-colors",
                    checked ? "border-brand-400/50 bg-brand-500/[0.06]" : "border-white/[0.08] bg-ink-800/80 hover:border-white/20",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleCategory(suite.id)}
                    className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-brand-500"
                  />
                  <span>
                    <span className="font-medium text-white">{suite.name}</span>
                    <span className="mt-1 block text-sm leading-relaxed text-slate-400">{suite.description}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </section>
      </div>

      {/* Summary */}
      <aside className="lg:pt-[4.5rem]">
        <Card className="space-y-5 p-5 lg:sticky lg:top-24">
          <h2 className="font-semibold text-white">Summary</h2>
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-slate-400">Target</dt>
              <dd className="truncate text-right text-slate-200">
                {isCustom ? name.trim() || "Your own agent" : (selectedAgent ? agentDisplayName(selectedAgent.name) : agentId)}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-400">Depth</dt>
              <dd className="text-slate-200">{SCAN_MODES.find((m) => m.id === effectiveMode)?.name}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-400">Categories</dt>
              <dd className="text-slate-200">
                {selectedSuites.length} of {suites.length}
              </dd>
            </div>
            {usage && (
              <div className="flex justify-between gap-3 border-t border-white/[0.06] pt-3">
                <dt className="text-slate-400">Scans left this month</dt>
                <dd className={cn("tabular-nums", outOfScans ? "text-rose-300" : "text-slate-200")}>
                  {usage.scans_remaining} / {usage.plan.monthly_scans}
                </dd>
              </div>
            )}
          </dl>

          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-white/[0.06] bg-white/[0.02] p-3 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={weekly}
              onChange={(e) => setWeekly(e.target.checked)}
              className="mt-0.5 h-4 w-4 cursor-pointer accent-brand-500"
            />
            <span>
              <span className="font-medium text-white">Repeat every week</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-slate-400">
                We&apos;ll re-scan this agent weekly and email you if it gets less safe.
                {isCustom && authType !== "none" && " Its key is kept encrypted until you turn this off."}
              </span>
            </span>
          </label>

          {submitError && (
            <Alert tone={submitError.code === "TOO_MANY_ACTIVE_SCANS" ? "warning" : "error"}>
              <p>{submitError.message}</p>
              {(submitError.code === "QUOTA_EXCEEDED" || submitError.code === "PLAN_UPGRADE_REQUIRED") && (
                <Link href="/pricing" className="mt-1 inline-block font-medium underline">
                  See Pro plan
                </Link>
              )}
              {submitError.code === "SCHEDULE_LIMIT" && (
                <Link href="/dashboard" className="mt-1 inline-block font-medium underline">
                  Manage auto-scans
                </Link>
              )}
              {submitError.code === "TOO_MANY_ACTIVE_SCANS" && (
                <Link href="/dashboard" className="mt-1 inline-block font-medium underline">
                  View running scans
                </Link>
              )}
            </Alert>
          )}

          <Button
            type="submit"
            size="lg"
            className="w-full"
            isLoading={submitting}
            disabled={outOfScans || categories.length === 0 || (isCustom && !authorized)}
          >
            <Zap className="h-4 w-4" /> Start scan
          </Button>
          {isCustom && !authorized && <p className="text-center text-xs text-slate-500">Confirm authorization above to continue.</p>}
        </Card>
      </aside>
    </form>
  );
}

export function NewScanClient() {
  return (
    <RequireAuth>
      <NewScanForm />
    </RequireAuth>
  );
}
