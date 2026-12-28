import React from "react";
import { rm } from "@/lib/format";

/** Costs written out line by line with a total, like a vet's bill. */
export default function Receipt({
  lines,
  total,
}: {
  lines: { label: string; amount: number }[];
  total: { label: string; amount: number };
}) {
  return (
    <dl className="text-[16px] tabular-nums">
      {lines.map((l) => (
        <div key={l.label} className="flex justify-between gap-4 py-1.5">
          <dt>{l.label}</dt>
          <dd>{l.amount < 0 ? `-${rm(-l.amount)}` : rm(l.amount)}</dd>
        </div>
      ))}
      <div className="mt-1.5 flex justify-between gap-4 border-t border-ink py-2.5 font-semibold">
        <dt>{total.label}</dt>
        <dd>{rm(total.amount)}</dd>
      </div>
    </dl>
  );
}
