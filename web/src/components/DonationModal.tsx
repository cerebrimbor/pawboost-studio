"use client";

import React, { useState } from "react";
import { FPX_FEE, METHODS, splitDonation } from "@/lib/fees";
import { rm } from "@/lib/format";
import type { RankedPet } from "@/lib/types";
import Dialog from "./Dialog";
import Progress from "./Progress";
import Receipt from "./Receipt";
import ShareButton from "./ShareButton";

interface DonationModalProps {
  pet: RankedPet;
  title: string;
  presets: number[];
  defaultAmount: number;
  minAmount?: number;
  thanksNote?: string;
  onClose: () => void;
  onSuccess: (amountRm: number) => void;
}

export default function DonationModal({
  pet,
  title,
  presets,
  defaultAmount,
  minAmount = 1,
  thanksNote,
  onClose,
  onSuccess,
}: DonationModalProps) {
  // Read once when the dialog opens, so the total does not move after paying.
  const [raisedBefore] = useState(pet.profile.raisedRm);
  const needed = Math.max(0, pet.goalRm - raisedBefore);
  const min = Math.min(minAmount, needed);
  const [amountText, setAmountText] = useState(String(Math.min(defaultAmount, needed)));
  const [methodId, setMethodId] = useState("fpx");
  const [paid, setPaid] = useState(false);

  const name = pet.profile.input.name;
  const shelter = pet.profile.shelterName;
  const amount = /^\d+(\.\d{1,2})?$/.test(amountText.trim()) ? Number(amountText) : NaN;
  const { fee, net } = splitDonation(amount, METHODS.find((m) => m.id === methodId)?.feePct ?? FPX_FEE);
  const error = !Number.isFinite(amount)
    ? "Enter an amount in RM, such as 25."
    : amount < min || amount <= 0
    ? `Give at least ${rm(min)}.`
    : amount > needed
    ? `${name} only needs ${rm(needed)} more.`
    : null;

  if (paid) {
    return (
      <Dialog title="Thank you!" note="This is a demo, so no money was taken." onClose={onClose}>
        <Receipt
          lines={[
            { label: `Your gift to ${name}`, amount },
            { label: "Payment fee", amount: -fee },
          ]}
          total={{ label: `${shelter} gets`, amount: net }}
        />
        {thanksNote && <p className="mt-3 text-[16px]">{thanksNote}</p>}
        <div className="mt-5">
          <Progress raised={raisedBefore + amount} goal={pet.goalRm} />
        </div>
        <div className="mt-6 grid gap-3">
          <button type="button" onClick={onClose} className="btn-main w-full">
            Done
          </button>
          <ShareButton pet={pet} />
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={title} note="This is a demo. You will not be charged." onClose={onClose}>
      <p className="text-[16px]">
        {name} still needs {rm(needed)}. {shelter} looks after {name}.
      </p>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (error) return;
          onSuccess(amount);
          setPaid(true);
        }}
      >
        <label htmlFor="donation-amount" className="label mt-5">
          How much would you like to give? (RM)
        </label>
        <div className="mb-2 grid grid-cols-4 gap-2">
          {presets.map((val) => (
            <button
              key={val}
              type="button"
              aria-pressed={amount === val}
              disabled={val > needed}
              onClick={() => setAmountText(String(val))}
              className="min-h-[48px] rounded-[10px] border border-field text-[16px] font-medium hover:border-leaf disabled:border-line disabled:text-field aria-pressed:border-leaf aria-pressed:bg-leaf aria-pressed:text-white"
            >
              {val}
            </button>
          ))}
        </div>
        <input
          id="donation-amount"
          inputMode="decimal"
          autoComplete="off"
          value={amountText}
          onChange={(e) => setAmountText(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "donation-error" : undefined}
          className="input"
        />
        {error && (
          <p id="donation-error" role="alert" className="error">
            {error}
          </p>
        )}

        <fieldset className="mt-5">
          <legend className="label">Pay with</legend>
          {METHODS.map((m) => (
            <label
              key={m.id}
              className="flex min-h-[48px] cursor-pointer items-center gap-3 border-b border-line text-[16px]"
            >
              <input
                type="radio"
                name="method"
                checked={methodId === m.id}
                onChange={() => setMethodId(m.id)}
                className="h-5 w-5 accent-leaf"
              />
              <span className="flex-1">{m.label}</span>
              <span className="text-muted">{(m.feePct * 100).toFixed(1)}% fee</span>
            </label>
          ))}
        </fieldset>

        {!error && (
          <p className="mt-4 text-[16px]" aria-live="polite">
            The fee is {rm(fee)}, so the shelter gets <strong>{rm(net)}</strong>.
          </p>
        )}
        <button type="submit" disabled={Boolean(error)} className="btn-main mt-4 w-full">
          {error ? "Give" : `Give ${rm(amount)}`}
        </button>
      </form>
    </Dialog>
  );
}
