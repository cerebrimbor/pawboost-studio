import type { AntiAbuseCheck, AntiAbuseReport, UrgencyInput } from "./types";

const KLANG_VALLEY_STATES = new Set(["Selangor", "Kuala Lumpur"]);
const SPAM_RE =
  /(https?:\/\/|www\.|t\.me\b|wa\.me\b|bit\.ly|whats\s?app|telegram|crypto|bitcoin|forex|casino|bank\s+transfer|\b\d{9,}\b)/i;

export const MIN_GOAL_RM = 50;
export const MAX_GOAL_RATIO = 2.2;
export const MIN_STORY_CHARS = 25;
const MAX_PER_SESSION = 5;
/** Photos whose 64-bit fingerprints differ in this many bits or fewer count as the same picture. */
const DUPLICATE_BITS = 6;
/** Stricter inside one campaign, where several similar photos of the same pet are normal. */
const SAME_UPLOAD_BITS = 2;

export function computeRecommendedGoal(input: UrgencyInput, urgencyProb: number): {
  recommendedGoalRm: number;
  goalBreakdown: { item: string; amountRm: number }[];
} {
  const breakdown: { item: string; amountRm: number }[] = [];
  const animals = Math.min(Math.max(1, input.quantity), 3);

  if (input.vaccinated !== "yes") breakdown.push({ item: "Vaccinations", amountRm: 65 * animals });
  if (input.dewormed !== "yes") breakdown.push({ item: "Deworming and flea treatment", amountRm: 35 * animals });
  if (input.sterilized !== "yes") {
    breakdown.push({ item: "Spay or neuter surgery", amountRm: (input.species === "dog" ? 180 : 120) * animals });
  }
  if (input.health === "minor_injury") breakdown.push({ item: "Vet check and wound care", amountRm: 160 });
  else if (input.health === "serious_injury") breakdown.push({ item: "Urgent surgery and recovery", amountRm: 380 });

  const careMonths = urgencyProb >= 0.45 ? 2 : 1;
  breakdown.push({
    item: `${careMonths === 1 ? "1 month" : `${careMonths} months`} of food and shelter`,
    amountRm: careMonths * (input.species === "dog" ? 75 : 55) * animals,
  });

  // Items always add up to the goal shown, so nothing is rounded here.
  return { recommendedGoalRm: breakdown.reduce((sum, x) => sum + x.amountRm, 0), goalBreakdown: breakdown };
}

export function computePriorityIndex(input: UrgencyInput, urgencyProb: number): number {
  const urgencyComponent = Math.min(1, urgencyProb / 0.65) * 60;
  const medicalBoost =
    input.health === "serious_injury"
      ? 22
      : input.health === "minor_injury"
      ? 14
      : input.vaccinated !== "yes" || input.sterilized !== "yes"
      ? 8
      : 2;
  const regionalBoost = KLANG_VALLEY_STATES.has(input.state) ? 4 : 10;
  const seniorBoost = input.ageMonths >= 60 ? 8 : input.ageMonths >= 24 ? 4 : 0;

  return Math.max(5, Math.min(99, Math.round(urgencyComponent + medicalBoost + regionalBoost + seniorBoost)));
}

export type CampaignField = "name" | "shelter" | "goal" | "story" | "photo";
export type CampaignErrors = Partial<Record<CampaignField, string>>;

/** Things that must be right before a campaign can go live. Used by the form and again on publish. */
export function validateCampaign(
  input: UrgencyInput,
  opts: { shelterName: string; goalRm: number | null; estimateRm: number; photoCount: number }
): CampaignErrors {
  const errors: CampaignErrors = {};
  const maxGoal = Math.floor(opts.estimateRm * MAX_GOAL_RATIO);
  if (!input.name.trim()) errors.name = "Enter the pet's name.";
  if (!opts.shelterName.trim()) errors.shelter = "Enter your shelter or your own name.";
  if (opts.goalRm === null || !Number.isFinite(opts.goalRm)) errors.goal = "Enter how much you need in RM.";
  else if (opts.goalRm < MIN_GOAL_RM) errors.goal = `The goal must be at least RM ${MIN_GOAL_RM}.`;
  else if (opts.goalRm > maxGoal) {
    errors.goal = `That is much more than care like this usually costs. Enter RM ${maxGoal} or less.`;
  }
  const story = input.description.trim();
  if (story.length < MIN_STORY_CHARS) errors.story = `Write at least ${MIN_STORY_CHARS} characters about the pet.`;
  else if (SPAM_RE.test(story)) {
    errors.story = "Remove links, phone numbers and outside payment details. Donations only go through this page.";
  }
  if (opts.photoCount < 1) errors.photo = "Add at least one photo of the pet.";
  return errors;
}

export function hammingDistance(a: string, b: string): number {
  if (a.length !== b.length) return 64;
  let bits = 0;
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) {
      bits += x & 1;
      x >>= 1;
    }
  }
  return bits;
}

export function runAntiAbuseChecks(opts: {
  errors: CampaignErrors;
  honeypotFilled: boolean;
  photoHashes: string[];
  seenHashes: string[] | null; // null until the other campaigns' photos have been read
  submissionsThisSession: number;
}): AntiAbuseReport {
  const seen = opts.seenHashes;
  const duplicate = opts.photoHashes.some((h) => seen?.some((s) => hammingDistance(h, s) <= DUPLICATE_BITS));
  const repeated = opts.photoHashes.some((h, i) =>
    opts.photoHashes.slice(0, i).some((s) => hammingDistance(h, s) <= SAME_UPLOAD_BITS)
  );
  const hasPhoto = opts.photoHashes.length > 0;
  const checks: AntiAbuseCheck[] = [
    {
      name: "Sensible goal",
      state: opts.errors.goal ? "fail" : "pass",
      detail: opts.errors.goal ?? "Close to what this care usually costs.",
    },
    {
      name: "Story has no links or payment details",
      state: opts.errors.story ? "fail" : "pass",
      detail: opts.errors.story ?? "Nothing asks donors to pay somewhere else.",
    },
    {
      name: "New photo",
      state: !hasPhoto || !seen ? "waiting" : duplicate || repeated ? "fail" : "pass",
      detail: !hasPhoto
        ? "Checked once you add a photo."
        : !seen
        ? "Checking the photo."
        : duplicate
        ? "This photo is already used by another campaign. Add a different one."
        : repeated
        ? "The same photo was added twice. Remove one of them."
        : "Not used by another campaign on this page.",
    },
    {
      name: "No sign of a bot",
      state: opts.honeypotFilled ? "fail" : "pass",
      detail: opts.honeypotFilled ? "A hidden field was filled in." : "Nothing suspicious found.",
    },
    {
      name: "Not too many at once",
      state: opts.submissionsThisSession >= MAX_PER_SESSION ? "fail" : "pass",
      detail:
        opts.submissionsThisSession >= MAX_PER_SESSION
          ? `Only ${MAX_PER_SESSION} campaigns can be added per visit.`
          : `${opts.submissionsThisSession} of ${MAX_PER_SESSION} campaigns added this visit.`,
    },
  ];
  return {
    checks,
    ok: Object.keys(opts.errors).length === 0 && checks.every((c) => c.state === "pass"),
  };
}
