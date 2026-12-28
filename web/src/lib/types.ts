export interface UrgencyInput {
  name: string;
  species: "dog" | "cat";
  ageMonths: number;
  isMixedBreed: boolean;
  gender: "male" | "female" | "mixed";
  colorCount: number;
  maturitySize: 1 | 2 | 3 | 4; // 1=Small, 2=Medium, 3=Large, 4=Extra Large
  furLength: 1 | 2 | 3; // 1=Short, 2=Medium, 3=Long
  vaccinated: "yes" | "no" | "unsure";
  dewormed: "yes" | "no" | "unsure";
  sterilized: "yes" | "no" | "unsure";
  health: "healthy" | "minor_injury" | "serious_injury";
  quantity: number;
  feeRm: number;
  photoAmt: number;
  description: string;
  state: string;
}

export interface FeatureContribution {
  feature: string;
  on: boolean;
  contribution: number; // positive = more likely to wait
}

export interface UrgencyResult {
  probability: number; // 0..1, chance of waiting over 100 days, adjusted to measured rates
  priorityIndex: number; // 0..100, used only to order the list
  recommendedGoalRm: number;
  goalBreakdown: { item: string; amountRm: number }[];
  reason: string;
  drivers: { label: string; value: number }[]; // positive = longer wait than the average pet
}

export interface PawpularityFlags {
  "Subject Focus": number;
  Eyes: number;
  Face: number;
  Near: number;
  Action: number;
  Accessory: number;
  Group: number;
  Collage: number;
  Human: number;
  Occlusion: number;
  Info: number;
  Blur: number;
}

export interface CanvasVisualMetrics {
  sharpness: number; // 0..100
  exposure: number; // 0..100
  contrast: number; // 0..100
  vibrancy: number; // 0..100
  centerFocus: number; // 0..100
  visualComposite: number; // 0..100, the photo score shown on the card
  looksLikeDocument: boolean;
  dHash: string;
  width: number;
  height: number;
}

export interface CoachingTip {
  title: string;
  points: number; // exact gain in the photo score if the problem is fixed
  action: string;
}

export interface AntiAbuseCheck {
  name: string;
  state: "pass" | "fail" | "waiting";
  detail: string;
}

export interface AntiAbuseReport {
  checks: AntiAbuseCheck[];
  ok: boolean;
}

export interface RescuePetProfile {
  id: string;
  shelterName: string;
  locationLabel: string;
  raisedRm: number;
  donorsCount: number;
  photoUrl: string;
  tagline: string;
  input: UrgencyInput;
  goalRm?: number; // set by the rescuer; demo pets use the estimated care cost
}

export interface RankedPet {
  profile: RescuePetProfile;
  result: UrgencyResult;
  goalRm: number;
}

export interface ModelMetadata {
  project: string;
  generated_at_utc: string;
  total_onnx_size_kb: number;
  inference_cost_per_1k_users_usd: number;
  urgency_model: {
    dataset: string;
    n_samples: number;
    positive_rate: number;
    target_definition: string;
    onnx_file: string;
    onnx_size_kb: number;
    onnx_parity_max_diff: number;
    features: string[];
    feature_labels: Record<string, string>;
    scaler_mean: number[];
    scaler_scale: number[];
    linear_coef: number[];
    linear_intercept: number;
    benchmarks: {
      model: string;
      roc_auc: number;
      brier_score: number;
      cv_time_sec: number;
      deployed: boolean;
    }[];
    ablation_22f_vs_19f: {
      full_22f_roc_auc: number;
      anti_gaming_19f_roc_auc: number;
    };
    calibration: {
      bin: string;
      count: number;
      predicted: number;
      actual: number;
    }[];
    subgroups: {
      group: string;
      count: number;
      actual_rate: number;
      predicted_rate: number;
      roc_auc: number;
      brier: number;
    }[];
    feature_importance: {
      feature: string;
      label: string;
      importance: number;
      direction: string;
      log_odds_coef: number;
    }[];
  };
  pawpularity_model: {
    dataset: string;
    n_samples: number;
    target_mean: number;
    target_std: number;
    onnx_file: string;
    onnx_size_kb: number;
    onnx_parity_max_diff: number;
    features: string[];
    intercept: number;
    coefficients: Record<string, number>;
    composition_effects: {
      feature: string;
      delta_points: number;
      prevalence_pct: number;
    }[];
    benchmarks: {
      model: string;
      rmse: number;
      mae: number;
      cv_time_sec: number;
      deployed: boolean;
    }[];
    honest_limitation_note: string;
  };
}
