"use client";

import React, { useEffect, useState } from "react";
import { GATEWAY_FPX_RM, GATEWAY_WALLET_PCT } from "@/lib/fees";
import { calibrate, PAWPULARITY_FLAGS, predictPawpularity, loadEngine, type Engine } from "@/lib/onnxEngine";
import type { ModelMetadata, PawpularityFlags } from "@/lib/types";
import Bar from "./Bar";
import CountUpNumber from "./CountUpNumber";

/** Size of a first visit to the front page, rounded up from the production build. */
const FIRST_VISIT_MB = 1.0;
const FREE_GB = 100;
const USD_PER_EXTRA_GB = 0.15;
const PAWCARD_RM = 10;
const GIFT_RM = 25;
const START_FLAGS = Object.fromEntries(
  PAWPULARITY_FLAGS.map((k) => [k, ["Subject Focus", "Eyes", "Face", "Near"].includes(k) ? 1 : 0])
) as unknown as PawpularityFlags;

const count = (n: number) => n.toLocaleString("en-MY");
const pct = (n: number, d = 0) => `${(n * 100).toFixed(d)}%`;

function Table({ head, rows, bold }: { head: string[]; rows: (string | number)[][]; bold?: number }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={head.join(", ")}>
      <table className="w-full text-left text-[15px]">
        <thead>
          <tr className="border-b border-field text-[14px] text-muted">
            {head.map((h) => (
              <th key={h} scope="col" className="whitespace-nowrap py-2.5 pr-4 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r, ri) => (
            <tr key={r[0]} className={ri === bold ? "bg-leaf-soft font-medium" : ""}>
              <th scope="row" className={`py-2.5 pr-4 ${ri === bold ? "pl-2 font-medium" : "font-normal"}`}>{r[0]}</th>
              {r.slice(1).map((c, i) => (
                <td key={i} className="whitespace-nowrap py-2.5 pr-4 font-mono text-[14px] tabular-nums">{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ModelEconomicsTab({ metadata }: { metadata: ModelMetadata }) {
  const [visitors, setVisitors] = useState(5000);
  const [cardPct, setCardPct] = useState(4);
  const [giftPct, setGiftPct] = useState(2);

  const [flags, setFlags] = useState<PawpularityFlags>(START_FLAGS);
  const [engine, setEngine] = useState<Engine | null>(null);
  useEffect(() => {
    loadEngine().then(setEngine, () => undefined); // only powers the photo facts demo
  }, []);

  const um = metadata.urgency_model;
  const pm = metadata.pawpularity_model;
  const ablation = um.ablation_22f_vs_19f;
  const noPhoto = um.subgroups.find((g) => g.group === "0 Photos");
  const used = um.benchmarks.findIndex((b) => b.deployed);
  const cards = Math.round((visitors * cardPct) / 100);
  const gifts = Math.round((visitors * giftPct) / 100);
  const gross = cards * PAWCARD_RM + gifts * GIFT_RM;
  // FPX charges a flat fee per gift, so it is the dearest way to take small gifts. Lead with it, never flatter.
  const netFpx = Math.round(gross - (cards + gifts) * GATEWAY_FPX_RM);
  const netWallet = Math.round(gross * (1 - GATEWAY_WALLET_PCT));
  const gb = (visitors * FIRST_VISIT_MB) / 1024;
  const hosting = Math.max(0, gb - FREE_GB) * USD_PER_EXTRA_GB;

  const kpis = [
    { label: "Inference cost at any scale", value: "$0.00", sub: "Runs in the visitor's browser" },
    { label: "Total ONNX payload", value: `${metadata.total_onnx_size_kb.toFixed(1)} KB`, sub: `${um.onnx_size_kb} KB + ${pm.onnx_size_kb} KB` },
    { label: "Urgency model ROC-AUC", value: ablation.anti_gaming_19f_roc_auc.toFixed(3), sub: "5-fold test. A coin flip is 0.5" },
    { label: "Net to shelters", value: "91 to 98%", sub: "FPX lowest, e-wallet highest" },
  ];
  const sliders = [
    { id: "ev-visitors", label: "Visitors a month", value: visitors, text: count(visitors), min: 1000, max: 100000, step: 1000, set: setVisitors },
    { id: "ev-cards", label: "Unlock a PawCard (RM 10)", value: cardPct, text: `${cardPct}%`, min: 0, max: 10, step: 0.5, set: setCardPct },
    { id: "ev-gifts", label: "Sponsor a pet (RM 25)", value: giftPct, text: `${giftPct}%`, min: 0, max: 10, step: 0.5, set: setGiftPct },
  ];
  const results = [
    { label: "AI inference cost", value: <>$0.00</>, sub: "No server needed" },
    { label: "Static hosting", value: <CountUpNumber value={hosting} decimals={2} prefix="$" />, sub: `About ${gb < 10 ? gb.toFixed(1) : Math.round(gb)} GB a month` },
    { label: "Raised a month", value: <CountUpNumber value={gross} prefix="RM " />, sub: "PawCards and gifts" },
    { label: "Shelters get", value: <CountUpNumber value={netFpx} prefix="RM " />, sub: `By FPX. By e-wallet, RM ${count(netWallet)}` },
  ];

  return (
    <div className="wrap space-y-6 py-10 md:space-y-8 md:py-14">
      <div className="border-b border-line pb-8">
        <h1 className="page-title">
          Validation and unit economics. <span className="text-muted">Zero server inference at any scale.</span>
        </h1>
        <p className="mt-3 max-w-[68ch] text-[16px] leading-relaxed text-muted">
          Tested on {count(um.n_samples)} past PetFinder.my listings and {count(pm.n_samples)} photos. Every listing was
          scored by a model that had never seen it (5-fold cross-validation).
        </p>
      </div>

      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="card p-5">
            <dt className="text-[14px] text-muted">{k.label}</dt>
            <dd className="mt-1.5 font-mono text-[30px] font-medium leading-tight tabular-nums">{k.value}</dd>
            <dd className="mt-1 text-[14px] text-muted">{k.sub}</dd>
          </div>
        ))}
      </dl>

      <section className="card p-5 sm:p-8">
        <h2 className="text-[22px]">Monthly operating cost simulator</h2>
        <p className="mt-1 text-[15px] text-muted">
          These are assumptions, not results. Nobody has donated yet, so move the sliders to try your own.
        </p>
        <div className="mt-6 grid gap-8 md:grid-cols-2">
          <div className="space-y-4">
            {sliders.map((s) => (
              <div key={s.id}>
                <label htmlFor={s.id} className="flex justify-between gap-3 text-[15px]">
                  <span className="text-muted">{s.label}</span>
                  <span className="font-mono font-medium tabular-nums">{s.text}</span>
                </label>
                <input
                  id={s.id}
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step}
                  value={s.value}
                  aria-valuetext={s.text}
                  onChange={(e) => s.set(Number(e.target.value))}
                  className="h-11 w-full accent-leaf"
                />
              </div>
            ))}
          </div>
          <dl className="grid grid-cols-2 content-start gap-x-4 gap-y-7 border-t border-line pt-6 md:border-l md:border-t-0 md:pl-8 md:pt-0">
            {results.map((r) => (
              <div key={r.label}>
                <dt className="text-[14px] text-muted">{r.label}</dt>
                <dd className="mt-1 font-mono text-[22px] font-medium tabular-nums sm:text-[26px]">{r.value}</dd>
                <dd className="text-[14px] text-muted">{r.sub}</dd>
              </div>
            ))}
          </dl>
        </div>
        <p className="mt-6 text-[14px] text-muted">
          Hosting assumes {FIRST_VISIT_MB.toFixed(1)} MB per visitor, {FREE_GB} GB free, then ${USD_PER_EXTRA_GB} per GB.
          Check your host&apos;s current prices. Payment fees use Billplz&apos;s 2026 rates with tax: RM 1.25 a gift for FPX,
          1.5% for e-wallets. The demo checkout shows simpler example fees.
        </p>
      </section>

      <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
        <section className="card p-5 sm:p-6 lg:col-span-7">
          <h2 className="text-[20px]">Model 1: Adoption urgency</h2>
          <p className="mb-5 mt-1 text-[15px] leading-relaxed text-muted">
            Will this pet still be waiting after 100 days? {pct(um.positive_rate)} were. Higher ROC-AUC is better, lower
            Brier score is better. We use the small neural network because it runs on the visitor&apos;s own phone.
          </p>
          <Table
            head={["Model", "ROC-AUC", "Brier"]}
            bold={used}
            rows={um.benchmarks.map((b) => [
              b.model.replace(" (Benchmark)", "").replace("(ONNX Browser Export)", "(used here)").replace("Prior Baseline (Dummy)", "Same guess for every pet"),
              b.roc_auc.toFixed(3),
              b.brier_score.toFixed(3),
            ])}
          />
        </section>

        <section className="card p-5 sm:p-6 lg:col-span-5">
          <h2 className="text-[20px]">Probability calibration</h2>
          <p className="mt-1 text-[15px] leading-relaxed text-muted">
            The raw model was too sure about high risks, so the app shows a corrected figure. The correction uses these
            same results, so it still needs checking on new listings.
          </p>
          <ul className="mt-5 space-y-4">
            {um.calibration.map((b) => (
              <li key={b.bin} className="text-[14px]">
                <div className="mb-1.5 flex flex-wrap justify-between gap-x-3">
                  <span>
                    Model said {pct(b.predicted)} <span className="text-muted">({count(b.count)} pets)</span>
                  </span>
                  <span className="text-muted">
                    <strong className="font-medium text-ink">{pct(b.actual)} waited</strong>, app shows{" "}
                    {pct(calibrate(b.predicted, um.calibration))}
                  </span>
                </div>
                <Bar pct={b.actual * 100} />
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[14px] text-muted">Groups under 50 pets are too small to use for the correction.</p>
        </section>
      </div>

      <section className="card p-5 sm:p-6">
        <h2 className="text-[20px]">Subgroup error analysis</h2>
        <p className="mb-5 mt-1 max-w-[80ch] text-[15px] leading-relaxed text-muted">
          The model never sees photo count or story text, so a rescuer cannot move a pet up by changing them. That costs a
          little accuracy: ROC-AUC is {ablation.anti_gaming_19f_roc_auc.toFixed(3)} instead of{" "}
          {ablation.full_22f_roc_auc.toFixed(3)}.
          {noPhoto &&
            ` It also means the model underrates pets listed without a photo: it expected ${pct(noPhoto.predicted_rate)} to wait, and ${pct(noPhoto.actual_rate)} did.`}
        </p>
        <Table
          head={["Group", "Pets", "Expected", "Really waited", "ROC-AUC", "Brier"]}
          rows={um.subgroups.map((g) => [
            g.group.replace("\u2013", " to ").replace("(<=3m)", "(up to 3 months)").replace("m)", " months)").replace("m+)", " months and over)"),
            count(g.count),
            pct(g.predicted_rate),
            pct(g.actual_rate),
            g.roc_auc.toFixed(3),
            g.brier.toFixed(3),
          ])}
        />
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="text-[20px]">Model 2: Photo Pawpularity</h2>
        <p className="mb-6 mt-2 max-w-[80ch] text-[15px] leading-relaxed text-muted">
          The 12 yes-or-no photo facts did not predict how popular a photo was. In 5-fold tests the model&apos;s error
          (RMSE) was about the same as always guessing the average, so the app does not use it to score photos. The photo
          tips are simple picture measurements and have not been tested against popularity.
        </p>
        <div className="grid gap-8 md:grid-cols-2">
          <Table
            head={["Model", "RMSE", "MAE"]}
            rows={pm.benchmarks.map((b) => [b.model, b.rmse.toFixed(3), b.mae.toFixed(3)])}
          />
          <dl className="grid content-start gap-x-8 text-[15px] sm:grid-cols-2">
            {pm.composition_effects.slice(0, 8).map((e) => (
              <div key={e.feature} className="flex justify-between py-1.5">
                <dt>{e.feature}</dt>
                <dd className="font-mono text-[14px] tabular-nums text-muted">
                  {e.delta_points >= 0 ? "+" : ""}
                  {e.delta_points}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <h3 className="mt-8 text-[17px]">Try the photo facts</h3>
        <p className="mt-1 text-[15px] text-muted">Switch any of the 12 on or off to see what this model predicts.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {PAWPULARITY_FLAGS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={flags[k] === 1}
              onClick={() => setFlags((prev) => ({ ...prev, [k]: prev[k] ? 0 : 1 }))}
              className="min-h-[44px] rounded-[10px] border border-field bg-white px-3.5 text-[15px] font-medium hover:border-leaf aria-pressed:border-leaf aria-pressed:bg-leaf aria-pressed:text-white"
            >
              {k}
            </button>
          ))}
        </div>
        {engine && (
          <p className="mt-5 text-[16px]" aria-live="polite">
            Model prediction:{" "}
            <strong className="font-mono font-medium">
              <CountUpNumber value={predictPawpularity(engine, flags)} decimals={1} />
            </strong>{" "}
            <span className="text-muted">out of 100. The average photo scores {pm.target_mean.toFixed(1)}.</span>
          </p>
        )}
      </section>
    </div>
  );
}
