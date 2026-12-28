"use client";

import React from "react";
import { ageText, rm, waitText } from "@/lib/format";
import type { RankedPet } from "@/lib/types";
import Dialog from "./Dialog";
import Progress from "./Progress";
import Receipt from "./Receipt";
import ShareButton from "./ShareButton";

export default function PetDetails({
  pet,
  onClose,
  onSponsor,
}: {
  pet: RankedPet;
  onClose: () => void;
  onSponsor: () => void;
}) {
  const { profile, result, goalRm } = pet;
  const { input } = profile;
  const funded = profile.raisedRm >= goalRm;

  return (
    <Dialog title={input.name} note={`${ageText(input.ageMonths)} old, in ${profile.locationLabel}`} onClose={onClose}>
      <img
        src={profile.photoUrl}
        alt={`${input.name}, a ${input.species}`}
        width={960}
        height={720}
        className="aspect-[4/3] w-full rounded-2xl bg-line object-cover"
      />
      <p className="mt-4 whitespace-pre-line break-words text-[17px] leading-relaxed">{input.description}</p>
      <p className="mt-3 text-[16px]">Cared for by {profile.shelterName}.</p>

      <h3 className="mb-1 mt-6 text-[18px]">What the money pays for</h3>
      <Receipt
        lines={result.goalBreakdown.map((b) => ({ label: b.item, amount: b.amountRm }))}
        total={{ label: "Estimated cost", amount: result.recommendedGoalRm }}
      />
      {goalRm !== result.recommendedGoalRm && (
        <p className="text-[15px] text-muted">The rescuer asked for {rm(goalRm)}. The bill above is our estimate.</p>
      )}

      <h3 className="mb-1 mt-6 text-[18px]">How long {input.name} may wait</h3>
      <p className="text-[16px] leading-relaxed">
        {waitText(result.probability)}. {result.reason}. This comes from 14,993 past PetFinder.my listings.{" "}
        <a href="#validation" className="link">
          How accurate is it?
        </a>
      </p>

      <div className="mt-6 grid gap-3">
        <Progress raised={profile.raisedRm} goal={goalRm} />
        {funded ? (
          <p className="rounded-[10px] bg-leaf-soft px-4 py-3 text-center text-[16px] font-semibold">Fully funded. Thank you!</p>
        ) : (
          <button type="button" onClick={onSponsor} className="btn-main w-full">
            Sponsor {input.name}
          </button>
        )}
        <ShareButton pet={pet} />
      </div>
    </Dialog>
  );
}
