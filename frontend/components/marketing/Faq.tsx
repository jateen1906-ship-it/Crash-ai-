import { Plus } from "lucide-react";
import { FAQS } from "@/components/marketing/landing-data";

/** FAQ accordion built on <details>, so it works without JavaScript. */
export function Faq() {
  return (
    <div className="border-t border-white/[0.08]">
      {FAQS.map((item) => (
        <details key={item.q} className="faq-item group border-b border-white/[0.08]">
          <summary className="flex cursor-pointer items-center justify-between gap-6 py-6 text-left text-[17px] text-slate-100 transition-colors hover:text-white">
            {item.q}
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-1 ring-inset ring-white/10 transition-[transform,background-color] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-open:rotate-45 group-open:bg-white/[0.06]">
              <Plus className="h-4 w-4 text-slate-400" aria-hidden />
            </span>
          </summary>
          <p className="max-w-2xl pb-7 pr-12 text-[15.5px] leading-relaxed text-slate-400">{item.a}</p>
        </details>
      ))}
    </div>
  );
}
