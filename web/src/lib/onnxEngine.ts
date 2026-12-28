import { computePriorityIndex, computeRecommendedGoal } from "./antiAbuse";
import { parseOnnx, runOnnx, type OnnxModel } from "./onnxLite";
import type {
  FeatureContribution,
  ModelMetadata,
  PawpularityFlags,
  RankedPet,
  RescuePetProfile,
  UrgencyInput,
  UrgencyResult,
} from "./types";

const KLANG_VALLEY_STATES = new Set(["Selangor", "Kuala Lumpur"]);

export interface Engine {
  meta: ModelMetadata;
  urgency: OnnxModel;
  pawpularity: OnnxModel;
}

export function createEngine(meta: ModelMetadata, urgency: Uint8Array, pawpularity: Uint8Array): Engine {
  return { meta, urgency: parseOnnx(urgency), pawpularity: parseOnnx(pawpularity) };
}

let enginePromise: Promise<Engine> | null = null;

/** Downloads both models once (about 30 KB with their metadata). A failed download can be retried. */
export function loadEngine(): Promise<Engine> {
  if (!enginePromise) {
    const get = async (path: string) => {
      const res = await fetch(path);
      if (!res.ok) throw new Error(`Could not load ${path} (${res.status})`);
      return res;
    };
    enginePromise = Promise.all([
      get("/models/model_metadata.json").then((r) => r.json() as Promise<ModelMetadata>),
      get("/models/urgency_model.onnx").then((r) => r.arrayBuffer()),
      get("/models/pawpularity_model.onnx").then((r) => r.arrayBuffer()),
    ])
      .then(([meta, u, p]) => createEngine(meta, new Uint8Array(u), new Uint8Array(p)))
      .catch((err) => {
        enginePromise = null;
        throw err;
      });
  }
  return enginePromise;
}

/**
 * The 19 inputs in the order ml/train_and_export.py trained on. Photo count and story
 * text are left out on purpose, so a rescuer cannot move a pet up by changing them.
 */
export function engineerUrgencyVector(input: UrgencyInput): Float32Array {
  const age = Math.max(0, Math.min(240, Number(input.ageMonths) || 0));
  const fee = Math.max(0, Math.min(3000, Number(input.feeRm) || 0));
  const qty = Math.max(1, Math.min(20, Number(input.quantity) || 1));

  const unsureCount =
    (input.vaccinated === "unsure" ? 1 : 0) +
    (input.dewormed === "unsure" ? 1 : 0) +
    (input.sterilized === "unsure" ? 1 : 0);

  return new Float32Array([
    input.species === "cat" ? 1 : 0, // is_cat
    Math.log1p(age), // log_age
    age <= 3 ? 1 : 0, // is_baby
    age >= 60 ? 1 : 0, // is_senior
    input.isMixedBreed ? 1 : 0, // is_mixed_breed
    input.gender === "female" ? 1 : 0, // gender_female
    input.gender === "mixed" ? 1 : 0, // gender_mixed
    Math.max(1, Math.min(3, Number(input.colorCount) || 1)), // color_count
    Math.max(1, Math.min(4, Number(input.maturitySize) || 2)), // maturity_size
    Math.max(1, Math.min(3, Number(input.furLength) || 1)), // fur_length
    input.vaccinated === "yes" ? 1 : 0, // vaccinated_yes
    input.dewormed === "yes" ? 1 : 0, // dewormed_yes
    input.sterilized === "yes" ? 1 : 0, // sterilized_yes
    unsureCount, // medical_unsure_count
    input.health !== "healthy" ? 1 : 0, // health_injury
    Math.log1p(qty), // log_quantity
    Math.log1p(fee), // log_fee
    fee > 0 ? 1 : 0, // has_fee
    KLANG_VALLEY_STATES.has(input.state) ? 1 : 0, // is_klang_valley
  ]);
}

/**
 * Cross-validation showed the model overstates high risks: where it said 67%,
 * 59% of pets really waited. This maps raw output onto the measured
 * rates by linear interpolation. Bins with under 50 pets are too small to trust.
 */
export function calibrate(raw: number, bins: ModelMetadata["urgency_model"]["calibration"]): number {
  const pts = bins.filter((b) => b.count >= 50).map((b) => [b.predicted, b.actual] as const);
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (!first) return raw;
  if (raw <= first[0]) return first[0] > 0 ? raw * (first[1] / first[0]) : first[1];
  if (raw >= last[0]) return last[1];
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    if (raw <= x1) {
      const [x0, y0] = pts[i - 1];
      return x1 > x0 ? y0 + ((raw - x0) / (x1 - x0)) * (y1 - y0) : y1;
    }
  }
  return raw;
}

export function scoreUrgency(engine: Engine, input: UrgencyInput): UrgencyResult {
  const um = engine.meta.urgency_model;
  const vec = engineerUrgencyVector(input);
  const probability = calibrate(runOnnx(engine.urgency, vec), um.calibration);

  // Direction of each feature, from the logistic regression trained on the same data.
  const contributions: FeatureContribution[] = um.features
    .map((feature, i) => ({
      feature,
      on: vec[i] !== 0,
      contribution: ((vec[i] - um.scaler_mean[i]) / (um.scaler_scale[i] || 1)) * um.linear_coef[i],
    }))
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));

  const { recommendedGoalRm, goalBreakdown } = computeRecommendedGoal(input, probability);
  return {
    probability,
    priorityIndex: computePriorityIndex(input, probability),
    recommendedGoalRm,
    goalBreakdown,
    drivers: contributions
      .slice(0, 6)
      .map((c) => ({ label: driverLabel(input, c, um.feature_labels), value: c.contribution })),
    reason: plainReason(input, probability, contributions),
  };
}

/** Names what is true of this pet, so an unticked fact does not read as if it applied. */
function driverLabel(input: UrgencyInput, c: FeatureContribution, labels: Record<string, string>): string {
  const names: Record<string, [on: string, off: string]> = {
    is_cat: ["Cat", "Dog"],
    is_baby: ["3 months or younger", "Older than 3 months"],
    is_senior: ["5 years or older", "Under 5 years"],
    is_mixed_breed: ["Mixed breed", "Purebred"],
    gender_female: ["Female", "Not female"],
    gender_mixed: ["Mixed-gender group", "Not a mixed-gender group"],
    vaccinated_yes: ["Vaccinated", "Not known to be vaccinated"],
    dewormed_yes: ["Dewormed", "Not known to be dewormed"],
    sterilized_yes: ["Spayed or neutered", "Not known to be spayed or neutered"],
    medical_unsure_count: ["Medical history not known", "Medical history known"],
    health_injury: ["Injured or ill", "Healthy"],
    has_fee: ["Adoption fee", "No adoption fee"],
    is_klang_valley: ["In the Klang Valley", "Outside the Klang Valley"],
  };
  const plain: Record<string, string> = {
    log_age: "Age",
    color_count: "Number of colours",
    maturity_size: "Size when grown",
    fur_length: "Fur length",
    log_quantity: input.quantity > 1 ? "Must stay together" : "One pet, not a group",
    log_fee: input.feeRm > 0 ? "Size of adoption fee" : "Free to adopt",
  };
  return names[c.feature]?.[c.on ? 0 : 1] ?? plain[c.feature] ?? labels[c.feature] ?? c.feature;
}

function plainReason(input: UrgencyInput, probability: number, contributions: FeatureContribution[]): string {
  const animals = input.species === "dog" ? "dogs" : "cats";
  if (probability < 0.28) {
    return input.ageMonths <= 6
      ? `Young ${animals} often find homes quickly, but still need care money`
      : "More likely than most to find a home soon, but still needs care money";
  }
  const phrases: Record<string, (on: boolean) => string | null> = {
    log_age: () => (input.ageMonths >= 12 ? `Older ${animals} usually wait longer` : null),
    is_baby: (on) => (on ? null : `Grown ${animals} usually wait longer than ${input.species === "dog" ? "puppies" : "kittens"}`),
    health_injury: (on) => (on ? "Injured or sick pets often wait longer" : null),
    is_mixed_breed: (on) => (on ? `Mixed-breed ${animals} often wait longer` : null),
    log_quantity: () => (input.quantity > 1 ? "Pets that must stay together often wait longer" : null),
    is_klang_valley: (on) => (on ? null : "Pets outside the Klang Valley often wait longer"),
    medical_unsure_count: (on) => (on ? "Pets with unknown medical history often wait longer" : null),
  };
  // A bonded pair is the clearest thing to tell a donor, so it goes first.
  if (input.quantity > 1) return phrases.log_quantity(true)!;
  for (const c of contributions) {
    if (c.contribution <= 0) continue;
    const phrase = phrases[c.feature]?.(c.on);
    if (phrase) return phrase;
  }
  return "Similar pets often wait longer for a home";
}

export function rankPets(engine: Engine, pets: RescuePetProfile[]): RankedPet[] {
  return pets
    .map((profile) => {
      const result = scoreUrgency(engine, profile.input);
      return { profile, result, goalRm: profile.goalRm ?? result.recommendedGoalRm };
    })
    .sort((a, b) => b.result.priorityIndex - a.result.priorityIndex || b.result.probability - a.result.probability);
}

export const PAWPULARITY_FLAGS: (keyof PawpularityFlags)[] = [
  "Subject Focus",
  "Eyes",
  "Face",
  "Near",
  "Action",
  "Accessory",
  "Group",
  "Collage",
  "Human",
  "Occlusion",
  "Info",
  "Blur",
];

/** Raw output of the Pawpularity model. It is no better than guessing the average, so it never affects the card. */
export function predictPawpularity(engine: Engine, flags: PawpularityFlags): number {
  return runOnnx(engine.pawpularity, Float32Array.from(PAWPULARITY_FLAGS, (k) => (flags[k] ? 1 : 0)));
}
