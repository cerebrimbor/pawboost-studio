/** Example payment fees for the demo checkout. */
export const FPX_FEE = 0.015;

export const METHODS = [
  { id: "fpx", label: "FPX online banking", feePct: FPX_FEE },
  { id: "tng", label: "Touch 'n Go eWallet", feePct: 0.018 },
  { id: "card", label: "Card", feePct: 0.029 },
];

export function splitDonation(amount: number, feePct: number): { fee: number; net: number } {
  const fee = Math.round(amount * feePct * 100 + 1e-6) / 100;
  return { fee, net: Math.round((amount - fee) * 100) / 100 };
}
