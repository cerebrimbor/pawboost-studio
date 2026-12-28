"use client";

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Camera, HeartHandshake, PawPrint, Table2 } from "lucide-react";
import { rankPets, type Engine } from "@/lib/onnxEngine";
import type { ModelMetadata, RankedPet, RescuePetProfile } from "@/lib/types";
import DonationModal from "./DonationModal";
import ModelEconomicsTab from "./ModelEconomicsTab";
import PawBoostLogo from "./PawBoostLogo";
import PetDetails from "./PetDetails";
import PhotoStudioTab from "./PhotoStudioTab";
import PriorityFeedTab from "./PriorityFeedTab";
import RescuerBuilderTab from "./RescuerBuilderTab";

const TABS = [
  { id: "pets", label: "Priority", icon: PawPrint, title: "PawBoost Studio: help the pets who wait longest" },
  { id: "studio", label: "Photo Studio", icon: Camera, title: "Photo Studio | PawBoost Studio" },
  { id: "rescuers", label: "Rescuers", icon: HeartHandshake, title: "Raise money for a rescue | PawBoost Studio" },
  { id: "validation", label: "Validation", icon: Table2, title: "How well the models work | PawBoost Studio" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

export default function App({ initialPets, metadata }: { initialPets: RankedPet[]; metadata: ModelMetadata }) {
  // The address holds the screen (#studio, #pets/<id>), so Back, refresh and shared links work.
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => "");
  const [tabPart, petId] = hash.slice(1).split("/");
  const tab: TabId = TABS.find((t) => t.id === tabPart)?.id ?? "pets";

  const [pets, setPets] = useState(initialPets);
  const [sponsorId, setSponsorId] = useState<string | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    document.title = TABS.find((t) => t.id === tab)!.title;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
  }, [tab]);

  const donate = useCallback((id: string, amountRm: number) => {
    setPets((prev) =>
      prev.map((p) =>
        p.profile.id === id ? { ...p, profile: { ...p.profile, raisedRm: p.profile.raisedRm + amountRm } } : p
      )
    );
  }, []);

  const publish = useCallback((engine: Engine, profile: RescuePetProfile) => {
    setPets((prev) => rankPets(engine, [...prev.map((p) => p.profile), profile]));
  }, []);

  const detail = tab === "pets" && petId ? pets.find((p) => p.profile.id === petId) : undefined;
  const sponsored = pets.find((p) => p.profile.id === sponsorId);

  return (
    <div className="flex min-h-[100dvh] flex-col pb-[calc(64px+env(safe-area-inset-bottom))] md:pb-0">
      <a href="#main" onClick={(e) => { e.preventDefault(); mainRef.current?.focus(); }} className="btn-main sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-line bg-page">
        <div className="wrap flex h-16 items-center justify-between gap-6 md:h-[72px]">
          <a href="#pets" className="flex min-h-[44px] items-center gap-2.5 text-[20px] font-medium tracking-[-0.02em]">
            <PawBoostLogo size={34} />
            PawBoost Studio
          </a>
          <nav aria-label="Main" className="hidden h-full gap-1 md:flex">
            {TABS.map((t) => (
              <a
                key={t.id}
                href={`#${t.id}`}
                aria-current={tab === t.id ? "page" : undefined}
                className="flex items-center border-b-2 border-transparent px-3 pt-0.5 text-[16px] font-medium text-muted hover:text-ink aria-[current=page]:border-leaf aria-[current=page]:text-ink"
              >
                {t.label}
              </a>
            ))}
          </nav>
          <a href="#studio" className="btn-main !min-h-[44px] hidden lg:inline-flex">
            Create PawCard
          </a>
        </div>

      </header>

      <main ref={mainRef} id="main" key={tab} tabIndex={-1} className="rise flex-1 outline-none">
        {tab === "pets" && <PriorityFeedTab pets={pets} onSponsor={setSponsorId} />}
        {tab === "studio" && <PhotoStudioTab pets={pets} onDonate={donate} />}
        {tab === "rescuers" && <RescuerBuilderTab onPublish={publish} />}
        {tab === "validation" && <ModelEconomicsTab metadata={metadata} />}
      </main>

      <footer className="border-t border-line bg-page py-8 text-[15px] text-muted">
        <div className="wrap">
          <p className="max-w-[70ch]">
            PawBoost Studio is a demo built for the PetFinder.my AI Fur Good hackathon. The pets, photos and shelters are made
            up, and no real money moves. The code is open source under the MIT licence.
          </p>
        </div>
      </footer>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {TABS.map((t) => (
          <a
            key={t.id}
            href={`#${t.id}`}
            aria-current={tab === t.id ? "page" : undefined}
            className="flex h-16 flex-col items-center justify-center gap-1 text-[13px] font-medium text-muted aria-[current=page]:bg-leaf-soft aria-[current=page]:text-leaf-dark"
          >
            <t.icon className="h-5 w-5" aria-hidden />
            {t.label}
          </a>
        ))}
      </nav>

      {detail && !sponsored && (
        <PetDetails
          key={detail.profile.id}
          pet={detail}
          onClose={() => (window.location.hash = "pets")}
          onSponsor={() => setSponsorId(detail.profile.id)}
        />
      )}
      {sponsored && (
        <DonationModal
          pet={sponsored}
          title={`Sponsor ${sponsored.profile.input.name}`}
          presets={[10, 25, 50, 100]}
          defaultAmount={25}
          onClose={() => setSponsorId(null)}
          onSuccess={(amt) => donate(sponsored.profile.id, amt)}
        />
      )}
    </div>
  );
}
