import React from "react";
import { FAMILIES } from "@/components/marketing/landing-data";
import { CountUp } from "@/components/motion/Interactive";

const delay = (ms: number) => ({ "--d": ms }) as React.CSSProperties;

/** The four attack families as an editorial index. */
export function AttackFamilies() {
  return (
    <ol className="relative">
      {FAMILIES.map((family, i) => (
        <li key={family.id} className="group relative" style={{ "--accent": family.accent } as React.CSSProperties}>
          <div data-reveal-line className="h-px bg-white/[0.09]" style={delay(i * 80)} />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-40 transition-opacity duration-700 group-hover:opacity-100"
            style={{
              background:
                "linear-gradient(90deg, color-mix(in oklab, var(--accent) 12%, transparent), transparent 60%), radial-gradient(40% 80% at 100% 50%, color-mix(in oklab, var(--accent) 10%, transparent), transparent 70%)",
            }}
          />
          <div
            data-reveal="left"
            style={delay(120 + i * 80)}
            className="relative grid grid-cols-1 gap-5 py-10 sm:py-12 lg:grid-cols-[64px_minmax(0,0.85fr)_minmax(0,1.25fr)_150px] lg:gap-10"
          >
            <p className="flex items-center gap-2.5 self-start pt-3 font-mono text-[12px] text-slate-500 transition-colors duration-500 group-hover:text-[var(--accent)]">
              <span
                aria-hidden
                className="h-2 w-2 rounded-full"
                style={{ background: family.accent, boxShadow: `0 0 16px 2px ${family.accent}55` }}
              />
              0{i + 1}
            </p>
            <h3 className="text-balance font-display text-[2.4rem] leading-[0.98] tracking-[-0.01em] text-white transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-2 sm:text-[3.1rem]">
              <span
                className="text-grad"
                style={{ backgroundImage: `linear-gradient(100deg, #fff 20%, color-mix(in oklab, ${family.accent} 70%, #fff) 70%, ${family.accent})` }}
              >
                {family.name}
              </span>
            </h3>
            <div>
              <p className="max-w-xl text-pretty text-[16px] leading-relaxed text-slate-400">{family.description}</p>
              <ul className="mt-5 space-y-2">
                {family.examples.map((example, j) => (
                  <li key={example} data-reveal style={delay(320 + j * 110)} className="flex gap-3 font-mono text-[12.5px] leading-relaxed text-slate-300">
                    <span aria-hidden className="select-none" style={{ color: family.accent }}>
                      &gt;
                    </span>
                    <span>{example}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex items-baseline gap-3 lg:block lg:text-right">
              <p className="font-display text-[3.4rem] leading-none" style={{ color: family.accent, textShadow: `0 0 36px ${family.accent}66` }}>
                <CountUp value={family.deep} duration={1400} />
              </p>
              <p className="text-[12.5px] text-slate-500 lg:mt-2">attacks in a deep scan</p>
            </div>
          </div>
        </li>
      ))}
      <li aria-hidden>
        <div data-reveal-line className="h-px bg-white/[0.09]" style={delay(FAMILIES.length * 80)} />
      </li>
    </ol>
  );
}
