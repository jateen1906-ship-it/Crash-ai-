"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const SELECTOR =
  "[data-reveal]:not([data-shown]), [data-reveal-line]:not([data-shown]), [data-reveal-split]:not([data-shown])";

/**
 * Reveals elements marked with `data-reveal` or `data-reveal-line` the first time they scroll into view.
 *
 * - Content is server-rendered visible. The hidden state only applies once this observer runs
 *   (it adds `reveal-ready` to <html>), so crawlers and people without JavaScript see everything.
 * - Elements already on screen when a page loads are shown straight away, so nothing flickers.
 * - Stagger with an inline `--d` (milliseconds), e.g. style={{ "--d": 120 }}.
 */
export function RevealRoot() {
  const pathname = usePathname();

  useEffect(() => {
    const showAll = () => document.querySelectorAll<HTMLElement>(SELECTOR).forEach((el) => el.setAttribute("data-shown", ""));

    // Reduced motion still gets the fade; the CSS drops the movement.
    if (typeof IntersectionObserver === "undefined") {
      showAll();
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.setAttribute("data-shown", "");
          io.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.1 },
    );

    const scan = () => {
      const fold = window.innerHeight * 0.92;
      document.querySelectorAll<HTMLElement>(SELECTOR).forEach((el) => {
        if (el.hasAttribute("data-observed")) return;
        el.setAttribute("data-observed", "");
        const rect = el.getBoundingClientRect();
        if (rect.top < fold && rect.bottom > 0) {
          el.setAttribute("data-shown", "");
          return;
        }
        io.observe(el);
      });
      document.documentElement.classList.add("reveal-ready");
    };

    scan();

    let frame = 0;
    const mo = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(scan);
    });
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      io.disconnect();
      mo.disconnect();
      cancelAnimationFrame(frame);
      // Anything that was waiting to be revealed gets picked up again by the next scan.
      document.querySelectorAll("[data-observed]:not([data-shown])").forEach((el) => el.removeAttribute("data-observed"));
    };
  }, [pathname]);

  return null;
}
