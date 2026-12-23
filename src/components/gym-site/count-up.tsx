"use client";

import { useEffect, useRef } from "react";

const group = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");

/** A figure that counts up the first time it is seen. The real value is what the server sends. */
export function CountUp({ value, plain }: { value: number; plain?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const show = (n: number) => (el.textContent = plain ? String(n) : group(n));
    let frame = 0;
    const seen = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      seen.disconnect();
      const start = performance.now();
      // Years start close to the end: counting from zero would look like an error.
      const from = plain ? value - 30 : 0;
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / 1600);
        show(Math.round(from + (value - from) * (1 - (1 - p) ** 4)));
        if (p < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    seen.observe(el);
    return () => {
      seen.disconnect();
      cancelAnimationFrame(frame);
      show(value);
    };
  }, [value, plain]);
  return <span ref={ref}>{plain ? value : group(value)}</span>;
}
