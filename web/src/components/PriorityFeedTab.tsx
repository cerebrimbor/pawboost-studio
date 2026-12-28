"use client";

import React, { useState } from "react";
import { FPX_FEE, splitDonation } from "@/lib/fees";
import { mainCosts, sentence, waitText } from "@/lib/format";
import type { RankedPet } from "@/lib/types";
import Progress from "./Progress";
import Receipt from "./Receipt";

const FILTERS = [
  { id: "all", label: "All pets" },
  { id: "dog", label: "Dogs" },
  { id: "cat", label: "Cats" },
] as const;

const isFunded = (p: RankedPet) => p.profile.raisedRm >= p.goalRm;

/** Two wide cards then rows of three, so no row is left with a gap. */
function wideCards(count: number): number {
  if (count % 3 === 0) return 0;
  return count % 3 === 2 ? 2 : Math.min(count, 4);
}

/** Says in words why the model put a pet where it is. */
function WhyHere({ pet, title }: { pet: RankedPet; title: string }) {
  return (
    <div className="rounded-[10px] bg-leaf-soft px-4 py-3 text-[15px] leading-relaxed">
      <p className="font-medium">{title}</p>
      <p>
        {waitText(pet.result.probability)}. {pet.result.reason}.
        {pet.profile.input.health !== "healthy" && " Needs a vet too."}
      </p>
    </div>
  );
}

function MoneyFor({ pet }: { pet: RankedPet }) {
  return (
    <p className="mt-2 text-[15px] leading-relaxed">
      <span className="text-muted">Pays for:</span> {mainCosts(pet.result.goalBreakdown)}.
    </p>
  );
}

export default function PriorityFeedTab({ pets, onSponsor }: { pets: RankedPet[]; onSponsor: (petId: string) => void }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const first: RankedPet | undefined = pets.find((p) => !isFunded(p)) ?? pets[0];
  if (!first) {
    return (
      <div className="wrap py-14">
        <h1 className="page-title">No pets are in line right now</h1>
        <p className="mt-3 text-[17px]">
          <a href="#rescuers" className="link">Add a pet that needs help</a>
        </p>
      </div>
    );
  }
  const rest = pets.filter((p) => p !== first && (filter === "all" || p.profile.input.species === filter));
  const { fee, net } = splitDonation(25, FPX_FEE);
  const { profile: top } = first;
  const topName = top.input.name;
  const wide = wideCards(rest.length);

  return (
    <>
      <section className="bg-blush">
        <div className="wrap grid items-center gap-8 py-8 md:grid-cols-2 md:gap-14 md:py-14">
          <div>
            <h1 className="text-[42px] leading-[1.04] tracking-[-0.04em] sm:text-[56px]">
              Help the pets who wait longest
            </h1>
            <p className="mt-5 max-w-[42ch] text-[18px] leading-relaxed">
              PawBoost Studio finds the rescue pets likely to wait longest for a home, and shows what their care costs.
            </p>
            {!isFunded(first) && (
              <button type="button" onClick={() => onSponsor(top.id)} className="btn-main mt-7">
                Sponsor {topName}
              </button>
            )}
          </div>
          <article className="overflow-hidden rounded-2xl bg-white">
            <img
              src={top.photoUrl}
              alt={`${topName}, a ${top.input.species}`}
              width={960}
              height={720}
              fetchPriority="high"
              className="aspect-[16/10] w-full object-cover"
            />
            <div className="p-5 sm:p-6">
              <h2 className="text-[22px]">{topName} is first in line</h2>
              <p className="mt-0.5 text-[15px] text-muted">
                {top.shelterName}, {top.locationLabel}
              </p>
              <p className="mb-4 mt-2 text-[16px] leading-relaxed">
                {sentence(top.tagline)}{" "}
                <a href={`#pets/${top.id}`} className="link">
                  Read the story
                </a>
              </p>
              <Progress raised={top.raisedRm} goal={first.goalRm} />
              <MoneyFor pet={first} />
              <div className="mt-4">
                <WhyHere pet={first} title={`Why ${topName} is first`} />
              </div>
            </div>
          </article>
        </div>
      </section>

      <section aria-labelledby="queue-heading" className="wrap py-12 md:py-16">
        <h2 id="queue-heading" className="text-[30px] leading-tight md:text-[36px]">
          Next in line
        </h2>
        <p className="mt-2 max-w-[62ch] text-[17px] leading-relaxed text-muted">
          The order comes from how long similar pets waited in the past, and from who needs a vet. Money given does not
          change it. When a pet reaches its goal, gifts go to the next one.
        </p>
        <div role="group" aria-label="Show" className="mt-6 flex gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
              className="min-h-[44px] rounded-[10px] border border-field bg-white px-4 text-[16px] font-medium hover:border-leaf aria-pressed:border-leaf aria-pressed:bg-leaf aria-pressed:text-white"
            >
              {f.label}
            </button>
          ))}
        </div>

        <ol className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-6">
          {rest.map((pet, i) => {
            const { profile, goalRm } = pet;
            const name = profile.input.name;
            const isWide = i < wide;
            return (
              <li key={profile.id} className={`card flex flex-col overflow-hidden ${isWide ? "lg:col-span-3" : "lg:col-span-2"}`}>
                <img
                  src={profile.photoUrl}
                  alt={`${name}, a ${profile.input.species}`}
                  width={960}
                  height={720}
                  loading="lazy"
                  className={`w-full bg-leaf-soft object-cover ${isWide ? "aspect-[16/10]" : "aspect-[4/3]"}`}
                />
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="break-words text-[21px] leading-tight">
                    <a href={`#pets/${profile.id}`} className="hover:underline">
                      {name}
                    </a>
                  </h3>
                  <p className="mt-0.5 text-[15px] text-muted">
                    {profile.shelterName}, {profile.locationLabel}
                  </p>
                  <p className="mb-4 mt-3 break-words text-[16px] leading-relaxed">{sentence(profile.tagline)}</p>
                  <WhyHere pet={pet} title={`Why ${name} is in line`} />
                  <div className="mt-auto pt-5">
                    <Progress raised={profile.raisedRm} goal={goalRm} />
                    <MoneyFor pet={pet} />
                    {isFunded(pet) ? (
                      <p className="mt-4 rounded-[10px] bg-leaf-soft px-4 py-3 text-center text-[16px] font-medium">Fully funded</p>
                    ) : (
                      <button type="button" onClick={() => onSponsor(profile.id)} className="btn-plain mt-4 w-full">
                        Sponsor {name}
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section aria-labelledby="money-heading" className="bg-leaf-soft">
        <div className="wrap grid items-center gap-8 py-12 md:grid-cols-2 md:gap-14 md:py-16">
          <div>
            <h2 id="money-heading" className="text-[30px] leading-tight md:text-[36px]">
              Where RM 25 goes
            </h2>
            <p className="mt-3 max-w-[48ch] text-[17px] leading-relaxed">
              PawBoost Studio keeps nothing. The payment company takes its fee and the shelter gets the rest. You see both
              amounts before you give.
            </p>
          </div>
          <div className="rounded-2xl bg-white p-6">
            <Receipt
              lines={[
                { label: "You give", amount: 25 },
                { label: "FPX payment fee", amount: -fee },
              ]}
              total={{ label: "The shelter gets", amount: net }}
            />
          </div>
        </div>
      </section>
    </>
  );
}
