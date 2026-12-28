import React from "react";

/** A thin bar that grows in once and then follows its value. */
export default function Bar({ pct, className = "bg-leaf" }: { pct: number; className?: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-leaf-soft" aria-hidden="true">
      <div
        className={`grow h-full origin-left rounded-full transition-[width] duration-300 ${className}`}
        style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
      />
    </div>
  );
}
