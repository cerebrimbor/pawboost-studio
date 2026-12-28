"use client";

import React, { useEffect, useRef, useState } from "react";
import { Download, Heart } from "lucide-react";
import {
  analyzeImageCanvas,
  CARD_FINISHES,
  createBlurrySample,
  drawPawCard,
  loadImage,
  photoTips,
  type CardFinish,
} from "@/lib/canvasVision";
import { rm } from "@/lib/format";
import type { CanvasVisualMetrics, RankedPet } from "@/lib/types";
import Bar from "./Bar";
import CountUpNumber from "./CountUpNumber";
import DonationModal from "./DonationModal";
import PhotoInput from "./PhotoInput";

const NAME_MAX = 18;
const MIN_GIFT_RM = 5;
const BURST = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * Math.PI * 2;
  const reach = 90 + (i % 3) * 26;
  return { "--x": `${Math.cos(angle) * reach}px`, "--y": `${Math.sin(angle) * reach}px` } as React.CSSProperties;
});

interface PhotoStudioTabProps {
  pets: RankedPet[];
  onDonate: (petId: string, amountRm: number) => void;
}

export default function PhotoStudioTab({ pets, onDonate }: PhotoStudioTabProps) {
  const [photo, setPhoto] = useState("/pets/oyen-jr.jpg");
  const [isSample, setIsSample] = useState(true);
  const [name, setName] = useState("Oyen");
  const [finish, setFinish] = useState<CardFinish>("emerald");
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [metrics, setMetrics] = useState<CanvasVisualMetrics | null>(null);
  const [helped, setHelped] = useState<{ name: string; shelter: string } | null>(null);
  const [paying, setPaying] = useState<RankedPet | null>(null);
  const [error, setError] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const unlocked = helped !== null;
  // Only pets that can still take the smallest gift, so nobody unlocks a card for less.
  const choices = pets.filter((p) => p.goalRm - p.profile.raisedRm >= MIN_GIFT_RM);
  const [chosenId, setChosenId] = useState("");
  const beneficiary = choices.find((p) => p.profile.id === chosenId) ?? choices[0] ?? null;

  useEffect(() => {
    let current = true;
    setError("");
    loadImage(photo)
      .then((img) => {
        if (!current) return;
        setImage(img);
        setMetrics(analyzeImageCanvas(img).metrics);
      })
      .catch((err: Error) => current && setError(err.message));
    return () => {
      current = false;
    };
  }, [photo]);

  const shownHelped =
    helped ?? (beneficiary && { name: beneficiary.profile.input.name, shelter: beneficiary.profile.shelterName });
  const helpedName = shownHelped?.name;
  const helpedShelter = shownHelped?.shelter;

  useEffect(() => {
    if (!canvasRef.current || !image) return;
    drawPawCard(canvasRef.current, image, {
      petName: name,
      finish,
      helped: helpedName && helpedShelter ? { name: helpedName, shelter: helpedShelter } : null,
      unlocked,
    });
  }, [image, name, finish, helpedName, helpedShelter, unlocked]);

  const choose = (src: string, petName: string, sample: boolean) => {
    setPhoto(src);
    setName(petName);
    setIsSample(sample);
    setHelped(null); // a new photo is a new card
  };

  const download = () => {
    canvasRef.current?.toBlob((blob) => {
      if (!blob) return setError("The card could not be saved. Try again.");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.download = `pawcard-${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-") || "my-pet"}.png`;
      a.href = url;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "image/png");
  };

  const tips = metrics ? photoTips(metrics) : [];
  const measures = metrics && [
    { label: "Sharpness", value: metrics.sharpness },
    { label: "Lighting", value: metrics.exposure },
    { label: "Contrast", value: metrics.contrast },
    { label: "Vibrancy", value: metrics.vibrancy },
    { label: "Framing", value: metrics.centerFocus },
  ];
  const samples = [
    { label: "Sample: Cat portrait", run: () => choose("/pets/oyen-jr.jpg", "Oyen Jr.", true) },
    { label: "Sample: Kampung dog", run: () => choose("/pets/pak-cik-bobo.jpg", "Pak Cik Bobo", true) },
    { label: "Sample: Blurry photo", run: () => choose(createBlurrySample(), "Shadow", true) },
  ];

  return (
    <div className="wrap space-y-8 py-10 md:space-y-10 md:py-14">
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-line pb-8">
        <div>
          <h1 className="page-title">
            Photo Studio. <span className="text-muted">Turn pet portraits into shelter funding.</span>
          </h1>
          <p className="mt-3 max-w-[60ch] text-[16px] leading-relaxed text-muted">
            Add your pet's photo, choose a rescue pet to help, and give RM 5 or more. The money goes to the rescue pet, and you
            get a card with your pet on it to download and share.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {samples.map((s) => (
            <button key={s.label} type="button" onClick={s.run} className="btn-plain !min-h-[44px] !px-3.5 !text-[15px]">
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
        <div className="space-y-6 lg:col-span-7">
          <section className="card p-5 sm:p-6">
            <h2 className="card-title">Source photograph</h2>
            <p className="mb-5 mt-1 text-[15px] text-muted">
              Checked in your browser. Your photo never leaves this device.
            </p>
            <PhotoInput
              label="Your pet's photo"
              error={error}
              onPhotos={([src]) => {
                choose(src, "", false);
                nameRef.current?.focus();
              }}
            />
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="card-name" className="label">
                  Pet name
                </label>
                <input
                  id="card-name"
                  ref={nameRef}
                  value={name}
                  maxLength={NAME_MAX}
                  autoComplete="off"
                  onChange={(e) => setName(e.target.value)}
                  aria-describedby="card-name-hint"
                  className="input"
                />
                <p id="card-name-hint" className="mt-1.5 text-[14px] text-muted">
                  {name.length} of {NAME_MAX} letters
                </p>
              </div>
              <div role="group" aria-labelledby="finish-label">
                <span id="finish-label" className="label">
                  Card finish
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(Object.keys(CARD_FINISHES) as CardFinish[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      aria-pressed={finish === f}
                      onClick={() => setFinish(f)}
                      className="min-h-[46px] rounded-[10px] border border-field bg-white text-[15px] font-medium hover:border-leaf aria-pressed:border-leaf aria-pressed:bg-leaf aria-pressed:text-white"
                    >
                      {CARD_FINISHES[f].label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {metrics && measures && (
            <section className="card p-5 sm:p-6">
              <h2 className="card-title">Visual analysis and coaching</h2>
              <p className="mt-1 text-[15px] text-muted">
                Five picture measurements, each out of 100. They cannot tell how popular a photo will be.
              </p>
              <dl className="mt-5 grid grid-cols-3 gap-x-4 gap-y-5 border-y border-line py-5 sm:grid-cols-5">
                {measures.map((m) => (
                  <div key={m.label}>
                    <dt className="text-[14px] text-muted">{m.label}</dt>
                    <dd className="mb-2 mt-0.5 font-mono text-[22px] font-medium tabular-nums">
                      <CountUpNumber value={m.value} />
                    </dd>
                    <Bar pct={m.value} />
                  </div>
                ))}
              </dl>
              <div aria-live="polite">
                {metrics.looksLikeDocument && (
                  <p className="mt-5 rounded-[10px] bg-blush px-4 py-3 text-[16px]">
                    This looks like a page or a screenshot. PawCards work best with a photo of a pet.
                  </p>
                )}
                {tips.length ? (
                  <ul className="mt-5 space-y-4">
                    {tips.map((t) => (
                      <li key={t.title}>
                        <p className="text-[16px] font-medium">{t.title}</p>
                        <p className="mt-0.5 text-[15px] text-muted">{t.action}</p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-5 text-[16px]">This is a good, clear photo.</p>
                )}
              </div>
            </section>
          )}
        </div>

        <div className="lg:col-span-5">
          <section className="card p-5 sm:p-6 lg:sticky lg:top-[88px]">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="card-title">Collectible PawCard</h2>
              <span className="text-[14px] text-muted">{unlocked ? "HD unlocked" : "Watermarked preview"}</span>
            </div>
            <div className="relative overflow-hidden rounded-2xl">
              <canvas
                ref={canvasRef}
                width={1080}
                height={1440}
                role="img"
                aria-label={`PawCard for ${name.trim() || "your pet"}${unlocked ? "" : ", preview with watermark"}`}
                className="block h-auto w-full bg-leaf-soft"
              />
              {image && (
                <div key={image.src} aria-hidden="true" className="scan pointer-events-none absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-transparent to-white/50" />
              )}
              {unlocked && (
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  {BURST.map((style, i) => (
                    <Heart key={i} style={style} className="burst absolute h-5 w-5 fill-coral text-coral" />
                  ))}
                </div>
              )}
            </div>
            <div className="mt-5">
              {unlocked ? (
                <button type="button" onClick={download} className="btn-main w-full">
                  <Download className="h-5 w-5" aria-hidden />
                  Download HD PawCard
                </button>
              ) : beneficiary ? (
                <>
                  <label htmlFor="card-helps" className="label">
                    Who should your gift help?
                  </label>
                  <select id="card-helps" value={beneficiary.profile.id} onChange={(e) => setChosenId(e.target.value)} className="input mb-3">
                    {choices.map((p) => (
                      <option key={p.profile.id} value={p.profile.id}>
                        {p.profile.input.name}, needs {rm(p.goalRm - p.profile.raisedRm)}
                      </option>
                    ))}
                  </select>
                  <button type="button" disabled={!image} onClick={() => setPaying(beneficiary)} className="btn-main w-full">
                    Give and get this card
                  </button>
                  <p className="mt-3 text-center text-[15px] text-muted">
                    From RM {MIN_GIFT_RM}. {beneficiary.profile.shelterName} gets it, minus the payment fee.
                    {isSample && " This card shows a sample photo. Add your pet to make it yours."}
                  </p>
                </>
              ) : (
                <button type="button" onClick={() => setHelped({ name: "Every pet in line", shelter: "PawBoost Studio" })} className="btn-main w-full">
                  No pet needs a gift now. Get the card free
                </button>
              )}
            </div>
          </section>
        </div>
      </div>

      {paying && (
        <DonationModal
          pet={paying}
          title={`Help ${paying.profile.input.name}, get your PawCard`}
          presets={[5, 10, 20, 50]}
          defaultAmount={10}
          minAmount={MIN_GIFT_RM}
          thanksNote="Your PawCard is ready to download."
          onClose={() => setPaying(null)}
          onSuccess={(amt) => {
            setHelped({ name: paying.profile.input.name, shelter: paying.profile.shelterName });
            onDonate(paying.profile.id, amt);
          }}
        />
      )}
    </div>
  );
}
