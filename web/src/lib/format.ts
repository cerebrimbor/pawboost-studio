export const rm = (n: number) =>
  `RM\u00a0${Number.isInteger(n) ? n.toLocaleString("en-MY") : n.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function ageText(months: number): string {
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const y = years ? `${years} ${years === 1 ? "year" : "years"}` : "";
  const m = rest ? `${rest} ${rest === 1 ? "month" : "months"}` : "";
  return [y, m].filter(Boolean).join(" ") || "Under 1 month";
}

export function waitText(probability: number): string {
  const n = Math.max(1, Math.round(probability * 10));
  return `About ${n} in 10 similar pets wait over 100 days`;
}

/** Adds a full stop unless the text already ends with one (shortened stories end in "..."). */
export const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);

/** The two biggest costs in words, such as "Urgent surgery and recovery, spay or neuter surgery and more". */
export function mainCosts(breakdown: { item: string; amountRm: number }[]): string {
  const [first, second, ...others] = [...breakdown].sort((a, b) => b.amountRm - a.amountRm).map((b) => b.item);
  if (!second) return first ?? "";
  const next = second.charAt(0).toLowerCase() + second.slice(1);
  return others.length ? `${first}, ${next} and more` : `${first} and ${next}`;
}
