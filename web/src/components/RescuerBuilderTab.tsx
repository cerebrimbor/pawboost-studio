"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Check, Circle } from "lucide-react";
import { MIN_GOAL_RM, runAntiAbuseChecks, validateCampaign, type CampaignErrors, type CampaignField } from "@/lib/antiAbuse";
import { analyzeImageCanvas, loadImage } from "@/lib/canvasVision";
import { ageText, rm } from "@/lib/format";
import { loadEngine, scoreUrgency, type Engine } from "@/lib/onnxEngine";
import { MALAYSIAN_STATES, SAMPLE_RESCUE_PETS } from "@/lib/samplePets";
import type { RescuePetProfile, UrgencyInput } from "@/lib/types";
import PhotoInput from "./PhotoInput";
import Bar from "./Bar";
import CountUpNumber from "./CountUpNumber";

interface Photo {
  src: string;
  hash: string;
}

const BLANK: UrgencyInput = {
  name: "",
  species: "dog",
  ageMonths: 24,
  isMixedBreed: true,
  gender: "male",
  colorCount: 2,
  maturitySize: 2,
  furLength: 1,
  vaccinated: "unsure",
  dewormed: "unsure",
  sterilized: "unsure",
  health: "healthy",
  quantity: 1,
  feeRm: 0,
  photoAmt: 0,
  description: "",
  state: "Selangor",
};

const EXAMPLE: UrgencyInput = {
  ...BLANK,
  name: "Comot",
  ageMonths: 42,
  maturitySize: 3,
  vaccinated: "no",
  dewormed: "no",
  sterilized: "no",
  health: "minor_injury",
  description:
    "Found near a wet market in Seremban with a small wound on his paw. He is friendly and calm, and needs a vet, vaccinations and neutering.",
  state: "Negeri Sembilan",
};

const RING_R = 34;
const RING_C = 2 * Math.PI * RING_R;

const FIELD_ORDER: CampaignField[] = ["name", "shelter", "photo", "story", "goal"];

// Kept while the page is open, so leaving this screen does not reset the checks.
const published = { hashes: [] as string[], count: 0 };
let demoHashes: Promise<string[]> | null = null;

const hashPhoto = async (src: string) => analyzeImageCanvas(await loadImage(src)).metrics.dHash;

export default function RescuerBuilderTab({ onPublish }: { onPublish: (engine: Engine, profile: RescuePetProfile) => void }) {
  const [engine, setEngine] = useState<Engine | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [form, setForm] = useState<UrgencyInput>(BLANK);
  const [shelterName, setShelterName] = useState("");
  const [goalText, setGoalText] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [seenHashes, setSeenHashes] = useState<string[] | null>(null);
  const [honeypot, setHoneypot] = useState("");
  const [tried, setTried] = useState(false);
  const [publishedName, setPublishedName] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);

  const load = () => {
    setLoadFailed(false);
    loadEngine().then(setEngine, () => setLoadFailed(true));
  };
  useEffect(() => {
    load();
    demoHashes ??= Promise.all(SAMPLE_RESCUE_PETS.map((p) => hashPhoto(p.photoUrl).catch(() => ""))).then((h) => h.filter(Boolean));
    demoHashes.then((h) => setSeenHashes([...h, ...published.hashes]));
  }, []);
  useEffect(() => {
    if (publishedName) doneRef.current?.focus();
  }, [publishedName]);

  const input = useMemo(() => ({ ...form, photoAmt: photos.length }), [form, photos.length]);
  const result = useMemo(() => (engine ? scoreUrgency(engine, input) : null), [engine, input]);
  const estimate = result?.recommendedGoalRm ?? 0;
  const goalRm = /^-?\d+(\.\d{1,2})?$/.test(goalText.trim()) ? Number(goalText) : null;
  const errors: CampaignErrors = result
    ? validateCampaign(input, { shelterName, goalRm, estimateRm: estimate, photoCount: photos.length })
    : {};
  const report = runAntiAbuseChecks({
    errors,
    honeypotFilled: honeypot.length > 0,
    photoHashes: photos.map((p) => p.hash),
    seenHashes,
    submissionsThisSession: published.count,
  });
  // Show a problem once the person has tried to publish, or has typed something wrong in that field.
  const show = (f: CampaignField) => {
    const filled = { name: false, shelter: false, photo: false, story: form.description.length > 40, goal: goalText !== "" }[f];
    return tried || filled ? errors[f] : undefined;
  };
  const failedChecks = report.checks.filter((c) => c.state === "fail" && !Object.values(errors).includes(c.detail));
  const passed = report.checks.filter((c) => c.state === "pass").length;

  const set = <K extends keyof UrgencyInput>(key: K, val: UrgencyInput[K]) => setForm((prev) => ({ ...prev, [key]: val }));

  const addPhotos = async (srcs: string[]) => {
    const added = await Promise.all(srcs.map(async (src) => ({ src, hash: await hashPhoto(src) })));
    setPhotos((prev) => [...prev, ...added].slice(0, 6));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!engine || !report.ok || goalRm === null) {
      const first = FIELD_ORDER.find((f) => errors[f]);
      if (first) {
        const el = formRef.current?.querySelector<HTMLElement>(first === "photo" ? 'input[type="file"]' : `#rescue-${first}`);
        el?.focus();
      }
      return;
    }
    const story = form.description.trim();
    onPublish(engine, {
      id: `custom-${Date.now()}`,
      shelterName: shelterName.trim(),
      locationLabel: form.state,
      raisedRm: 0,
      donorsCount: 0,
      photoUrl: photos[0].src,
      tagline: (story.length > 96 ? `${story.slice(0, 96).replace(/\s+\S*$/, "")}...` : story),
      goalRm,
      input: { ...input, name: form.name.trim(), description: story },
    });
    published.count += 1;
    published.hashes.push(...photos.map((p) => p.hash));
    setPublishedName(form.name.trim());
  };

  const startAgain = () => {
    setForm(BLANK);
    setGoalText("");
    setPhotos([]);
    setSeenHashes((prev) => [...(prev ?? []), ...published.hashes]);
    setTried(false);
    setPublishedName("");
  };

  if (publishedName) {
    return (
      <div className="wrap py-14">
        <h1 ref={doneRef} tabIndex={-1} className="page-title outline-none">
          {publishedName} is in the priority queue
        </h1>
        <p className="mt-3 max-w-[60ch] text-[17px] leading-relaxed">
          You can see {publishedName} on the Priority page now. This is a demo, so the listing is only visible to you and
          disappears when you reload. In a real launch, a person would check it first.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-6">
          <a href="#pets" className="btn-main">
            See {publishedName} on the Priority page
          </a>
          <button type="button" onClick={startAgain} className="link min-h-[44px] text-[16px] font-semibold">
            Add another pet
          </button>
        </div>
      </div>
    );
  }

  const yesNo = (key: "vaccinated" | "dewormed" | "sterilized", label: string) => (
    <div>
      <label htmlFor={`rescue-${key}`} className="label">
        {label}
      </label>
      <select id={`rescue-${key}`} value={form[key]} onChange={(e) => set(key, e.target.value as "yes" | "no" | "unsure")} className="input">
        <option value="yes">Yes</option>
        <option value="no">No</option>
        <option value="unsure">Not sure</option>
      </select>
    </div>
  );
  const errorText = (f: CampaignField) =>
    show(f) && (
      <p id={`rescue-${f}-error`} className="error">
        {show(f)}
      </p>
    );
  const errorProps = (f: CampaignField) => ({
    "aria-invalid": Boolean(show(f)),
    "aria-describedby": show(f) ? `rescue-${f}-error` : undefined,
  });

  return (
    <div className="wrap space-y-8 py-10 md:space-y-10 md:py-14">
      <div className="border-b border-line pb-8">
        <h1 className="page-title">
          Rescuer campaign builder. <span className="text-muted">Score risk and check budgets before publishing.</span>
        </h1>
        <p className="mt-3 max-w-[62ch] text-[16px] leading-relaxed text-muted">
          Tell us about the pet. We estimate what the care will cost and add the pet to the queue.{" "}
          <button
            type="button"
            className="link text-ink"
            onClick={() => {
              setForm(EXAMPLE);
              setShelterName("Seremban Independent Rescuers");
              setGoalText("450");
            }}
          >
            Fill in an example
          </button>
        </p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-12 lg:gap-8">
        <form id="rescue-form" ref={formRef} onSubmit={submit} noValidate className="card space-y-5 p-5 sm:p-6 lg:col-span-7">
          <div aria-hidden="true" hidden>
            <label htmlFor="rescue-website">Leave this empty</label>
            <input id="rescue-website" tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="rescue-name" className="label">Pet&apos;s name</label>
              <input id="rescue-name" value={form.name} maxLength={40} autoComplete="off" onChange={(e) => set("name", e.target.value)} className="input" {...errorProps("name")} />
              {errorText("name")}
            </div>
            <div>
              <label htmlFor="rescue-shelter" className="label">Shelter, or your name</label>
              <input id="rescue-shelter" value={shelterName} maxLength={60} autoComplete="organization" onChange={(e) => setShelterName(e.target.value)} className="input" {...errorProps("shelter")} />
              {errorText("shelter")}
            </div>
          </div>

          <div>
            <PhotoInput
              label="Photos"
              hint="Up to 6. The first one is shown in the list."
              multiple
              error={tried ? errors.photo : undefined}
              onPhotos={addPhotos}
            />
            {photos.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-3">
                {photos.map((p, i) => (
                  <li key={`${p.hash}-${i}`} className="w-24">
                    <img src={p.src} alt={`Photo ${i + 1}`} className="h-24 w-24 rounded-[10px] object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}
                      className="link min-h-[44px] w-full text-[15px]"
                      aria-label={`Remove photo ${i + 1}`}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <label htmlFor="rescue-story" className="label">What happened, and what does the pet need?</label>
            <textarea id="rescue-story" rows={5} maxLength={1200} value={form.description} onChange={(e) => set("description", e.target.value)} className="input leading-relaxed" {...errorProps("story")} />
            {errorText("story")}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="rescue-species" className="label">Dog or cat</label>
              <select id="rescue-species" value={form.species} onChange={(e) => set("species", e.target.value as "dog" | "cat")} className="input">
                <option value="dog">Dog</option>
                <option value="cat">Cat</option>
              </select>
            </div>
            <div>
              <label htmlFor="rescue-health" className="label">Health</label>
              <select id="rescue-health" value={form.health} onChange={(e) => set("health", e.target.value as UrgencyInput["health"])} className="input">
                <option value="healthy">Healthy</option>
                <option value="minor_injury">Minor injury or illness</option>
                <option value="serious_injury">Serious injury or illness</option>
              </select>
            </div>
            <div>
              <label htmlFor="rescue-age" className="label">
                Age: <span className="font-normal">{ageText(form.ageMonths)}</span>
              </label>
              <input id="rescue-age" type="range" min={1} max={180} value={form.ageMonths} aria-valuetext={ageText(form.ageMonths)} onChange={(e) => set("ageMonths", Number(e.target.value))} className="h-12 w-full accent-leaf" />
            </div>
            <div>
              <label htmlFor="rescue-state" className="label">State</label>
              <select id="rescue-state" value={form.state} onChange={(e) => set("state", e.target.value)} className="input">
                {MALAYSIAN_STATES.map((st) => (
                  <option key={st}>{st}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rescue-breed" className="label">Breed</label>
              <select id="rescue-breed" value={form.isMixedBreed ? "mixed" : "pure"} onChange={(e) => set("isMixedBreed", e.target.value === "mixed")} className="input">
                <option value="mixed">Mixed or kampung</option>
                <option value="pure">Purebred</option>
              </select>
            </div>
            <div>
              <label htmlFor="rescue-size" className="label">Size when grown</label>
              <select id="rescue-size" value={form.maturitySize} onChange={(e) => set("maturitySize", Number(e.target.value) as 1 | 2 | 3 | 4)} className="input">
                <option value={1}>Small</option>
                <option value={2}>Medium</option>
                <option value={3}>Large</option>
                <option value={4}>Extra large</option>
              </select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {yesNo("vaccinated", "Vaccinated")}
            {yesNo("dewormed", "Dewormed")}
            {yesNo("sterilized", "Spayed or neutered")}
          </div>

          <div>
            <label htmlFor="rescue-goal" className="label">How much do you need? (RM)</label>
            <input id="rescue-goal" inputMode="decimal" autoComplete="off" value={goalText} onChange={(e) => setGoalText(e.target.value)} className="input max-w-[240px]" {...errorProps("goal")} />
            {errorText("goal")}
            {result && (
              <p className="mt-1.5 text-[15px] text-muted">
                At least RM {MIN_GOAL_RM}. We estimate RM {estimate}.{" "}
                <button type="button" className="link" onClick={() => setGoalText(String(estimate))}>
                  Use this amount
                </button>
              </p>
            )}
          </div>
        </form>

        <div className="space-y-6 lg:col-span-5">
          {result && (
            <section className="card p-5 sm:p-6" aria-labelledby="urgency-heading">
              <h2 id="urgency-heading" className="card-title">Urgency score</h2>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-5 border-y border-line py-5">
                <div className="flex items-center gap-4">
                  <div className="relative h-20 w-20 shrink-0">
                    <svg className="h-20 w-20 -rotate-90 fill-none" viewBox="0 0 80 80" strokeWidth="6" aria-hidden="true">
                      <circle cx="40" cy="40" r={RING_R} className="stroke-leaf-soft" />
                      <circle
                        cx="40"
                        cy="40"
                        r={RING_R}
                        strokeLinecap="round"
                        strokeDasharray={RING_C}
                        strokeDashoffset={RING_C * (1 - result.priorityIndex / 100)}
                        className="stroke-leaf transition-[stroke-dashoffset] duration-500"
                      />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center font-mono text-[20px] font-medium tabular-nums">
                      <CountUpNumber value={result.priorityIndex} />
                    </div>
                  </div>
                  <div>
                    <p className="text-[15px] font-medium">Priority index</p>
                    <p className="text-[14px] text-muted">Out of 100</p>
                  </div>
                </div>
                <div className="sm:text-right">
                  <p className="text-[14px] text-muted">100-day wait risk</p>
                  <p className="mt-0.5 font-mono text-[28px] font-medium tabular-nums">
                    <CountUpNumber value={result.probability * 100} decimals={0} suffix="%" />
                  </p>
                </div>
              </div>

              <p className="mt-4 text-[14px] leading-relaxed text-muted">
                The priority index starts from the wait risk, then adds points for health needs, age and living outside the
                Klang Valley.
              </p>

              <h3 className="mt-5 text-[15px]">What moves the risk most</h3>
              <p className="mt-0.5 text-[14px] leading-relaxed text-muted">
                Compared with the average pet. A longer bar matters more. Photo count and story length are left out, so
                they cannot move a pet up the queue.
              </p>
              <ul className="mt-4 space-y-3 text-[15px]">
                {result.drivers.map((d) => (
                  <li key={d.label}>
                    <div className="mb-1.5 flex justify-between gap-3">
                      <span>{d.label}</span>
                      <span className={`shrink-0 text-[14px] ${d.value >= 0 ? "text-leaf" : "text-muted"}`}>
                        {d.value >= 0 ? "Longer wait" : "Shorter wait"}
                      </span>
                    </div>
                    <Bar pct={(Math.abs(d.value) / 0.6) * 100} className={d.value >= 0 ? "bg-leaf" : "bg-field"} />
                  </li>
                ))}
              </ul>

              <div className="mt-6 border-t border-line pt-5">
                <div className="mb-2 flex justify-between gap-3 text-[16px] font-medium">
                  <h3 className="text-[16px]">Budget estimate</h3>
                  <span className="font-mono tabular-nums text-leaf">
                    <CountUpNumber value={estimate} prefix="RM " />
                  </span>
                </div>
                <dl className="space-y-1.5 text-[15px] text-muted">
                  {result.goalBreakdown.map((b) => (
                    <div key={b.item} className="flex justify-between gap-3">
                      <dt>{b.item}</dt>
                      <dd className="font-mono text-[14px] tabular-nums">{rm(b.amountRm)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </section>
          )}

          <section className="card p-5 sm:p-6" aria-labelledby="guard-heading">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="guard-heading" className="card-title">Anti-abuse guard</h2>
              <span className="font-mono text-[14px] tabular-nums text-muted">
                {passed} of {report.checks.length} passed
              </span>
            </div>
            <ul className="mt-4 space-y-3.5 text-[15px]">
              {report.checks.map((c) => {
                // Before anything is typed, an empty field is "not checked yet", not a failure.
                const field = Object.entries(errors).find(([, msg]) => msg === c.detail)?.[0] as CampaignField | undefined;
                const waiting = c.state === "waiting" || (field !== undefined && !show(field));
                return (
                  <li key={c.name} className="flex items-start gap-2.5">
                    {waiting ? (
                      <Circle className="mt-0.5 h-5 w-5 shrink-0 text-field" aria-label="Not checked yet" />
                    ) : c.state === "pass" ? (
                      <Check className="mt-0.5 h-5 w-5 shrink-0 text-leaf" aria-label="Passed" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-label="Problem" />
                    )}
                    <div>
                      <p className="font-medium">{c.name}</p>
                      <p className="text-muted">{waiting && field ? "Checked once you fill this in." : c.detail}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div role="alert">
              {tried && !report.ok && (
                <div className="mt-5 rounded-[10px] border border-danger px-4 py-3 text-[15px]">
                  <p className="font-medium">This pet is not in the queue yet.</p>
                  {failedChecks.map((c) => (
                    <p key={c.name} className="mt-1">{c.detail}</p>
                  ))}
                  {Object.keys(errors).length > 0 && <p className="mt-1">Fix the fields marked in red in the form.</p>}
                </div>
              )}
            </div>
            <button type="submit" form="rescue-form" disabled={!engine || !seenHashes} className="btn-main mt-5 w-full">
              {(engine && seenHashes) || loadFailed ? "Publish to priority queue" : "Loading..."}
            </button>
            {loadFailed && (
              <p className="error" role="alert">
                The cost estimate did not load.{" "}
                <button type="button" onClick={load} className="link">Try again</button>
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
