import React from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2 rounded-lg" aria-label="CrashAI home">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 shadow-md shadow-indigo-950/50">
        <ShieldCheck className="h-4.5 w-4.5 text-white" strokeWidth={2.25} />
      </span>
      <span className="text-[17px] font-semibold tracking-tight text-white">
        Crash<span className="text-indigo-300">AI</span>
      </span>
    </Link>
  );
}
