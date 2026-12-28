"use client";

import React, { useState } from "react";
import type { RankedPet } from "@/lib/types";

/** Opens the phone's share sheet where there is one, and copies the link everywhere else. */
export default function ShareButton({ pet }: { pet: RankedPet }) {
  const [status, setStatus] = useState("");
  const { id, tagline, input } = pet.profile;
  // Pets added in this demo only exist in this browser, so their link opens the list.
  const hash = id.startsWith("custom-") ? "#pets" : `#pets/${id}`;

  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    try {
      if (navigator.share) await navigator.share({ title: `Help ${input.name}`, text: tagline, url });
      else {
        await navigator.clipboard.writeText(url);
        setStatus("Link copied. Paste it anywhere.");
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") setStatus("Sharing did not work. Copy the address from your browser.");
    }
  };

  return (
    <div>
      <button type="button" onClick={share} className="btn-plain w-full">
        Share {input.name}&apos;s story
      </button>
      <p role="status" className="mt-1.5 text-center text-[15px] text-muted empty:hidden">
        {status}
      </p>
    </div>
  );
}
