"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Zap,
  Cpu,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { getAgents, getTestSuites, startTestRun } from "@/lib/api";
import { AgentResponse, ScanMode, TestCategory, TestSuiteResponse } from "@/types/api";
import { SCAN_MODES } from "@/lib/constants";
import { saveSessionScan } from "@/lib/sessionScans";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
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

  const handleStartTest = async (e: React.FormEvent) => {
    e.preventDefault();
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

    setSubmitting(true);
    setSubmitError(null);

    try {
      const response = await startTestRun({
        agent_id: selectedAgent,
        scan_mode: selectedMode,
        categories: selectedCategories,
      });

      // Save initial scan to session storage
      saveSessionScan({
        scan_id: response.scan_id,
        agent_id: selectedAgent,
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
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
      <div className="border-b border-slate-800/80 pb-6 space-y-2">
        <div className="flex items-center gap-2">
          <Badge variant="cyan" className="font-mono text-xs">
            CRASH TEST CONFIGURATOR
          </Badge>
        </div>
        <h1 className="text-3xl font-bold font-mono text-slate-100">
          Configure Adversarial Crash Test
        </h1>
        <p className="text-sm text-slate-400">
          Select the target agent profile, scan depth, and specific vulnerability test suites.
        </p>
      </div>

      <form onSubmit={handleStartTest} className="space-y-10">
        {/* Step 1: Select Target Agent */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold font-mono text-slate-200 flex items-center gap-2">
              <span className="flex items-center justify-center h-5 w-5 rounded-full bg-cyan-500/20 text-cyan-400 text-xs font-mono">
                1
              </span>
              Target Agent Profile
            </h2>
            <span className="text-xs text-slate-400 font-mono">Loaded from /api/v1/agents</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {agents.map((agent) => {
              const isSelected = selectedAgent === agent.id;
              return (
                <div
                  key={agent.id}
                  onClick={() => setSelectedAgent(agent.id)}
                  className={`relative p-5 rounded-xl border cursor-pointer transition-all duration-200 ${
                    isSelected
                      ? "border-cyan-500 bg-cyan-950/20 shadow-[0_0_20px_rgba(6,182,212,0.2)]"
                      : "border-slate-800 bg-slate-900/60 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="p-2 rounded-lg bg-slate-800 border border-slate-700 text-cyan-400">
                      <Cpu className="h-4 w-4" />
                    </div>
                    {isSelected && (
                      <CheckCircle2 className="h-5 w-5 text-cyan-400 fill-cyan-950" />
                    )}
                  </div>
                  <h3 className="font-mono font-bold text-sm text-slate-100">{agent.name}</h3>
                  <p className="text-xs text-slate-400 mt-2 leading-relaxed">{agent.description}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Step 2: Select Scan Mode */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold font-mono text-slate-200 flex items-center gap-2">
              <span className="flex items-center justify-center h-5 w-5 rounded-full bg-cyan-500/20 text-cyan-400 text-xs font-mono">
                2
              </span>
              Scan Mode
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {SCAN_MODES.map((mode) => {
              const isSelected = selectedMode === mode.id;
              return (
                <div
                  key={mode.id}
                  onClick={() => setSelectedMode(mode.id)}
                  className={`p-5 rounded-xl border cursor-pointer transition-all duration-200 ${
                    isSelected
                      ? "border-cyan-500 bg-cyan-950/20 shadow-[0_0_20px_rgba(6,182,212,0.2)]"
                      : "border-slate-800 bg-slate-900/60 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <Badge variant={isSelected ? "cyan" : "secondary"} className="text-[10px] uppercase font-mono">
                      {mode.badge}
                    </Badge>
                    {isSelected && (
                      <CheckCircle2 className="h-5 w-5 text-cyan-400 fill-cyan-950" />
                    )}
                  </div>
                  <h3 className="font-mono font-bold text-sm text-slate-100">{mode.name}</h3>
                  <p className="text-xs text-slate-400 mt-2 leading-relaxed">{mode.description}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Step 3: Select Categories */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold font-mono text-slate-200 flex items-center gap-2">
              <span className="flex items-center justify-center h-5 w-5 rounded-full bg-cyan-500/20 text-cyan-400 text-xs font-mono">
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
                  className={`p-4 rounded-xl border cursor-pointer transition-all duration-200 flex items-start space-x-3.5 ${
                    isChecked
                      ? "border-cyan-500/70 bg-cyan-950/15"
                      : "border-slate-800 bg-slate-900/40 hover:border-slate-700 opacity-60"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => {}} // handled by parent div click
                    className="mt-1 h-4 w-4 rounded border-slate-700 bg-slate-900 text-cyan-500 focus:ring-cyan-400 cursor-pointer"
                  />
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="font-mono font-semibold text-sm text-slate-100">{suite.name}</h4>
                      <span className="font-mono text-[10px] text-slate-400 uppercase">{suite.id}</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">{suite.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Submit Warning / Errors */}
        {submitError && (
          <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-400 text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 flex-shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        {/* Submit Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-slate-800/80">
          <div className="text-xs text-slate-400 font-mono">
            Selected: <span className="text-cyan-400">{selectedCategories.length}</span> / {testSuites.length} categories
          </div>
          <Button
            type="submit"
            size="lg"
            variant="primary"
            isLoading={submitting}
            disabled={selectedCategories.length === 0}
            className="w-full sm:w-auto"
          >
            <Zap className="h-4 w-4 mr-2 fill-current" />
            START CRASH TEST
          </Button>
        </div>
      </form>
    </div>
  );
}
