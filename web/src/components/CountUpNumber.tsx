"use client";

import React, { useEffect, useRef } from "react";

interface CountUpNumberProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
}

/** Counts from the last value to the new one. Writes to the page directly, so React does not re-render each frame. */
export default function CountUpNumber({ value, decimals = 0, prefix = "", suffix = "" }: CountUpNumberProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef(value);
  const show = (n: number) =>
    `${prefix}${n.toLocaleString("en-MY", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${suffix}`;

  useEffect(() => {
    const from = last.current;
    last.current = value;
    const el = ref.current;
    if (!el || from === value || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / 350);
      el.textContent = show(from + (value - from) * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => {
      cancelAnimationFrame(frame);
      el.textContent = show(value);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return <span ref={ref}>{show(value)}</span>;
}
