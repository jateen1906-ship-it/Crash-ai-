import React from "react";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl py-4">
      <h1 className="font-display text-[2.6rem] leading-[1.04] tracking-[-0.01em] text-white sm:text-[3.4rem]">{title}</h1>
      <p className="mt-2 text-sm text-slate-500">Last updated {updated}</p>
      <div
        className="mt-10 space-y-6 text-[15px] leading-relaxed text-slate-300
          [&_a]:text-brand-300 [&_a:hover]:underline
          [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-white
          [&_li]:mt-1.5 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6"
      >
        {children}
      </div>
    </article>
  );
}
