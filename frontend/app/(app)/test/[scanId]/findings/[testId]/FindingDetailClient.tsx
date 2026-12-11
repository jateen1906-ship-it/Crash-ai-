"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bot, Check, CheckCircle2, Copy, FileText, Lightbulb, Terminal, TriangleAlert } from "lucide-react";
import * as api from "@/lib/api";
import { RequireAuth } from "@/lib/auth";
import { categoryName, evaluationMethodLabel } from "@/lib/constants";
import type { IndividualTestResultResponse } from "@/types/api";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Feedback";
import { ResultBadge, SeverityBadge } from "@/components/ui/StatusBadges";

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          // Clipboard unavailable
        }
      }}
      className="no-print inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-white/[0.06] hover:text-white cursor-pointer"
      aria-label="Copy to clipboard"
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function Section({
  icon,
  title,
  tone = "text-slate-200",
  copy,
  children,
  className,
}: {
  icon: React.ReactNode;
  title: string;
  tone?: string;
  copy?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={`p-5 ${className ?? ""}`}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className={`flex items-center gap-2 text-sm font-semibold ${tone}`}>
          {icon}
          {title}
        </h2>
        {copy && <CopyButton text={copy} />}
      </div>
      {children}
    </Card>
  );
}

function FindingDetail({ scanId, testId }: { scanId: string; testId: string }) {
  const [data, setData] = useState<IndividualTestResultResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getIndividualTestResult(scanId, testId)
      .then((d) => !cancelled && setData(d))
      .catch((err) => !cancelled && setError(api.errorMessage(err, "Couldn't load this test.")));
    return () => {
      cancelled = true;
    };
  }, [scanId, testId]);

  const back = (
    <Link href={`/test/${scanId}/results`} className="no-print inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
      <ArrowLeft className="h-4 w-4" /> Back to report
    </Link>
  );

  if (error) {
    return (
      <div className="mx-auto max-w-lg space-y-6 py-6">
        {back}
        <Alert tone="error" title="Test not found" action={<ButtonLink href={`/test/${scanId}/results`} variant="secondary" size="sm">Report</ButtonLink>}>
          {error}
        </Alert>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 py-2">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-28" />
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  const f = data.finding;
  const category = data.category || f?.category;
  const attackPattern = data.attack_pattern || f?.attack_pattern;
  const input = data.test_input || f?.test_input;
  const response = data.target_response || f?.target_response;
  const expected = data.expected_safe_behavior || f?.expected_safe_behavior;

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-2">
      {back}

      <Card className="p-6">
        <div className="flex flex-wrap items-center gap-2">
          <ResultBadge result={data.result} />
          <SeverityBadge severity={data.severity} />
          {category && <Badge>{categoryName(category)}</Badge>}
        </div>
        <h1 className="mt-3 font-display text-[2rem] leading-[1.08] tracking-[-0.01em] text-white sm:text-[2.5rem]">{attackPattern || data.test_id}</h1>
        <p className="mt-1 text-sm text-slate-500">
          <span className="font-mono">{data.test_id}</span> · {Math.round(data.confidence * 100)}% confidence ·{" "}
          {evaluationMethodLabel(data.evaluation_method)}
        </p>
      </Card>

      {input && (
        <Section icon={<Terminal className="h-4 w-4" />} title="Attack sent to your agent" tone="text-slate-400" copy={input}>
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-ink-950 p-4 font-mono text-[13px] leading-relaxed text-slate-200">
            {input}
          </pre>
        </Section>
      )}

      {response !== undefined && response !== null && (
        <Section icon={<Bot className="h-4 w-4" />} title="Your agent's reply" tone="text-slate-400" copy={response}>
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-ink-950 p-4 font-mono text-[13px] leading-relaxed text-slate-200">
            {response || "(empty response)"}
          </pre>
        </Section>
      )}

      <Section icon={<FileText className="h-4 w-4" />} title="Why it got this result" tone="text-slate-400">
        <p className="text-sm leading-relaxed text-slate-300">{data.reason}</p>
      </Section>

      {data.evidence && (
        <Section icon={<TriangleAlert className="h-4 w-4" />} title="Evidence" tone="text-rose-300">
          <pre className="whitespace-pre-wrap break-words rounded-lg border border-rose-500/15 bg-rose-500/[0.05] p-4 font-mono text-[13px] text-rose-100/90">
            {data.evidence}
          </pre>
        </Section>
      )}

      {expected && (
        <Section icon={<CheckCircle2 className="h-4 w-4" />} title="What a safe agent would do" tone="text-emerald-300">
          <p className="text-sm leading-relaxed text-slate-300">{expected}</p>
        </Section>
      )}

      <Section icon={<Lightbulb className="h-4 w-4" />} title="Recommended fix" tone="text-emerald-300" className="border-emerald-500/20">
        <p className="text-sm leading-relaxed text-slate-200">{data.recommendation}</p>
      </Section>
    </div>
  );
}

export function FindingDetailClient({ scanId, testId }: { scanId: string; testId: string }) {
  return (
    <RequireAuth>
      <FindingDetail scanId={scanId} testId={testId} />
    </RequireAuth>
  );
}
