"use client";

import { useEffect, useRef } from "react";

type Spark = { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number; phase: number; warm: boolean; sprite: number };

/**
 * Slow embers drifting up through the hero light. Drawn on one canvas with
 * pre-rendered glow sprites, paused off screen, and skipped entirely for
 * reduced motion.
 */
export function HeroSparks({ className, density = 1 }: { className?: string; density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const sprite = (color: string) => {
      const s = document.createElement("canvas");
      s.width = s.height = 64;
      const g = s.getContext("2d")!;
      const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, "rgba(255,255,255,1)");
      grad.addColorStop(0.12, color);
      grad.addColorStop(0.4, color.replace(/[\d.]+\)$/, "0.18)"));
      grad.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
      return s;
    };
    // Warm embers in gold, ember and rose; cool ones in azure and orchid.
    const warmSprites = [sprite("rgba(255,138,92,0.9)"), sprite("rgba(246,195,91,0.9)"), sprite("rgba(255,93,143,0.85)")];
    const coolSprites = [sprite("rgba(120,175,255,0.85)"), sprite("rgba(196,123,255,0.85)")];

    let w = 0;
    let h = 0;
    let dpr = 1;
    let sparks: Spark[] = [];

    const spawn = (initial: boolean): Spark => {
      // Most embers rise from the warm source on the right; a few cool ones on the left.
      const warm = Math.random() < 0.72;
      const x = warm ? w * (0.45 + Math.random() * 0.6) : w * Math.random() * 0.4;
      const max = 9 + Math.random() * 10;
      return {
        x,
        y: initial ? Math.random() * h : h + 10,
        vx: (Math.random() - 0.6) * 7,
        vy: -(10 + Math.random() * 26),
        r: 0.6 + Math.random() * 1.7,
        life: initial ? Math.random() * max : 0,
        max,
        phase: Math.random() * Math.PI * 2,
        warm,
        sprite: Math.floor(Math.random() * 6),
      };
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = rect.width;
      h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const count = Math.round(Math.min(90, (w * h) / 16000) * density);
      sparks = Array.from({ length: count }, () => spawn(true));
    };
    resize();

    let raf = 0;
    let last = performance.now();
    let running = false;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        s.life += dt;
        if (s.life > s.max || s.y < -20) {
          sparks[i] = spawn(false);
          continue;
        }
        s.phase += dt * 1.3;
        s.x += (s.vx + Math.sin(s.phase) * 6) * dt;
        s.y += s.vy * dt;
        const t = s.life / s.max;
        const fade = Math.min(1, t * 5) * Math.min(1, (1 - t) * 3);
        const twinkle = 0.75 + Math.sin(s.phase * 3.1) * 0.25;
        const size = s.r * 9;
        ctx.globalAlpha = fade * twinkle * (s.warm ? 0.85 : 0.6);
        const set = s.warm ? warmSprites : coolSprites;
        ctx.drawImage(set[s.sprite % set.length], s.x - size / 2, s.y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };

    const start = () => {
      if (running) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };

    const io = new IntersectionObserver(([entry]) => (entry.isIntersecting ? start() : stop()));
    io.observe(canvas);
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVisibility);
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    return () => {
      stop();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [density]);

  return <canvas ref={ref} aria-hidden className={className} />;
}
