import React from "react";
import { rm } from "@/lib/format";

export default function Progress({ raised, goal }: { raised: number; goal: number }) {
  const pct = Math.min(100, Math.floor((raised / goal) * 100));
  return (
    <div>
      <p className="text-[16px] tabular-nums">
        <strong className="font-semibold">{rm(raised)}</strong> <span className="text-muted">of {rm(goal)} given</span>
      </p>
      <div
        role="progressbar"
        aria-label="Given so far"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-2 h-2.5 overflow-hidden rounded-full bg-blush"
      >
        <div className="h-full rounded-full bg-coral transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
