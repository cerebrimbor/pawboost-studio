# PawBoost: Zero-Cost Browser ML Fundraising for PetFinder.my

**Tracks:** Main Track · Budget Deployment Award · Premium Feature Award  
**License:** MIT (Code & Model Weights) · CC BY 4.0 (Writeup & Documentation)  
**Live Demo:** `https://pawboost-studio.vercel.app`  
**Public GitHub Repository:** https://github.com/cerebrimbor/pawboost-studio  
**Public Kaggle Notebook:** `[INSERT PUBLIC KAGGLE NOTEBOOK URL]`

---

## 1. The Problem: Funding Flows to Visibility, Not Waiting Risk

Across Malaysia, PetFinder.my connects rescuers and shelters with adopters, yet animal welfare fundraising suffers from two structural bottlenecks:

1. **Adopter and donor attention clusters around young, photogenic pets.** In the `petfinder-adoption-prediction` dataset (14,993 historical Malaysian listings), **28.0%** of listed pets were still unadopted after 100 days (`AdoptionSpeed == 4`). Older animals, mixed-breed adult dogs, bonded pairs, injured rescues, and listings outside the Klang Valley stay in shelter care far longer—accumulating food and veterinary bills while receiving the least spontaneous visibility.
2. **Small shelters cannot afford cloud AI bills.** Any fundraising tool powered by paid LLM APIs or GPU inference servers erodes donor margins as traffic scales.

**PawBoost** solves both problems with a purely digital, zero-inference-cost fundraising system that runs real machine learning **directly inside the visitor's browser** (~14.0 KB of ONNX weights executed by a 163-line plain JavaScript runner—no 6 MB WebAssembly runtime, no API keys, and ~$0.8–1.0 MB first page load).

---

## 2. How Money Flows (Who Pays & Where Funds Go)

PawBoost combines two complementary digital fundraising engines with transparent fee disclosure before checkout:

1. **Priority Shelter Sponsorship (Direct Micro-Donations):**  
   Donors open the **Priority** queue, where rescue listings are ranked by predicted 100-day non-adoption risk and medical urgency—never by how much money has already been raised. Each listing displays a plain-English reason (e.g., *"Older dogs usually wait longer"*) and an itemized veterinary/care budget (vaccinations, deworming, spay/neuter, urgent surgery, shelter food). Donors can sponsor any pet from RM 1 upward via simulated **FPX online banking (1.5% fee)**, **Touch 'n Go eWallet (1.8% fee)**, or **Card (2.9% fee)**.
2. **PawCard Photo Studio (Optional Pet-Owner Upgrade — Premium Feature):**  
   Everyday pet owners—many of whom never browse shelter donation pages—upload a photo of their own pet to receive instant, device-local photography coaching (sharpness, lighting, contrast, vibrancy, framing) and a stylized collectible **PawCard** (Emerald, Sunset, or Midnight finish). Previewing is free with a watermark; an optional **RM 5+ donation** unlocks the clean 1080×1440 PNG download and sends **100% of net proceeds** to the rescue pet the donor chooses.

In production, funds settle directly to PetFinder.my or verified shelter payout accounts via FPX/eWallet/Stripe; PawBoost takes a 0% platform fee.

### Simulated Hooks Disclosure
- **Simulated:** Payment settlement (FPX, Touch 'n Go eWallet, Card checkout), shelter payout ledger, and the 6 curated Malaysian demonstration rescue profiles/portraits (created synthetically—no raw competition photos or dataset rows are redistributed, and live PetFinder.my endpoints are never scraped).
- **Real & Live:** All ML urgency scoring, probability calibration, HTML5 Canvas photo analysis, 64-bit perceptual photo hashing (`dHash`), anti-abuse validation, and 1080×1440 PawCard rendering run live on any fresh user or judge input.

---

## 3. Data Science, Validation & Honest Error Analysis

All models are trained and validated end-to-end in the attached public Kaggle Notebook on the two PetFinder.my starter datasets.

### Model 1: Anti-Gaming Adoption Urgency Predictor (`petfinder-adoption-prediction`, n = 14,993)
- **Target:** `AdoptionSpeed == 4` (still unadopted after 100 days; 28.0% positive rate).
- **Anti-Gaming Feature Design (19 Features):** A subtle failure mode in rescue ranking is *listing gaming*: if photo count or description text feeds the urgency score, a rescuer could climb the queue by uploading zero photos or stuffing urgent keywords. We deliberately **excluded** `log_photo_amt`, `log_desc_len`, and `desc_has_medical_need`, training strictly on **19 non-gameable pet, medical, and regional attributes** (species, log-age, baby/senior indicators, mixed breed, gender, coat color count, maturity size, fur length, vaccination/deworming/sterilization status, unknown-medical count, injury flag, litter quantity, adoption fee, and Klang Valley indicator).
- **5-Fold Stratified Cross-Validation Benchmarks (19 Features, seed 42):**

| Model (19 Non-Gameable Features) | 5-Fold ROC-AUC | Brier Score | Role |
| :--- | :---: | :---: | :--- |
| Prior Baseline (Dummy) | 0.4998 | 0.2016 | Baseline |
| Logistic Regression (L2) | 0.6985 | 0.1820 | Linear explainer |
| **Neural MLP (64→32 ReLU)** | **0.7254** | **0.1761** | **Deployed ONNX (13.8 KB)** |
| Random Forest (200 trees) | 0.7328 | 0.1746 | Benchmark |
| Gradient Boosting | 0.7347 | 0.1736 | Benchmark |
| LightGBM | 0.7366 | 0.1729 | Benchmark |

- **Multi-Seed Stability & Anti-Gaming Ablation:** Across 3 random seeds, the 19-feature Neural MLP achieves **0.7254** (seed 42), **0.7289** (seed 1), and **0.7237** (seed 2) 5-fold ROC-AUC (mean **0.7260 ± 0.0022**). Comparing against the full 22-feature MLP (`0.7424` AUC on seed 42) quantifies the exact cost of removing gameable listing features at **`-0.0170` AUC**—a worthwhile trade for incentive-compatible funding allocation.
- **Why Neural MLP over LightGBM for Deployment:** LightGBM gains +0.011 AUC (`0.7366` vs `0.7254`), but tree ensembles require a multi-megabyte WebAssembly runtime in the browser. Exporting our 64→32 MLP as a pure `ai.onnx` graph (`Sub`, `Div`, `Gemm`, `Relu`, `Sigmoid`) produces a **13.8 KB** file verified to `7.45e-08` numerical parity against `onnxruntime` and `<1e-4` against `onnxruntime-web` via `scripts/check-parity.mjs`.
- **Calibration & Subgroup Audit:** Out-of-fold reliability bins showed raw MLP probabilities slightly overestimating risk in the top tail; the app applies piecewise-linear calibration over bins with `n >= 50` to report realistic wait odds. Subgroup auditing across species, age buckets, photo counts, and Klang Valley vs. outside states confirms consistent discrimination, with 0-photo listings remaining the hardest cohort.

### Model 2: Honest Pawpularity Audit (`petfinder-pawpularity-score`, n = 9,912)
Testing the 12 binary photo-composition flags via 5-fold K-fold CV shows that metadata flags alone perform **no better than predicting the dataset mean** (Ridge RMSE **20.5931** vs. Mean Baseline **20.5919**; GBDT **20.6064**; LightGBM **20.5982**). Rather than presenting a misleading ML score to users, PawBoost **removed Pawpularity scoring from the PawCard**. The Photo Studio instead surfaces five direct, transparent HTML5 Canvas measurements (Laplacian sharpness, exposure balance, luminance contrast, color vibrancy, and center-vs-border framing) purely as actionable photography tips, alongside a document/screenshot warning.

---

## 4. Anti-Abuse & Fraud Safeguards

In the **Rescuers** campaign builder, every new listing must pass five transparent checks before publishing:
1. **ML Budget Reasonableness:** Flags asks below RM 50 or exceeding **2.2×** the ML-estimated veterinary and care cost.
2. **Off-Platform Solicitation Filter:** Blocks external URLs, WhatsApp/Telegram handles, crypto/casino spam, and raw bank/phone numbers (`9+` digits) so donations cannot be siphoned off-platform.
3. **Perceptual Photo Deduplication (`dHash`):** Computes a 64-bit difference hash locally in Canvas and rejects reused photos (Hamming distance ≤ 6 bits) across existing campaigns.
4. **Hidden Bot Honeypot:** Catches automated form-filling scripts.
5. **Session Velocity Limit:** Caps campaign creation at 5 per visit.

---

## 5. Operating Cost & Margin per 1,000 Monthly Active Users

| Line Item | Cost per 1,000 MAU / Month | Notes |
| :--- | :---: | :--- |
| **AI / ML Inference** | **\$0.00** | 14.0 KB ONNX models executed in browser JS (`onnxLite.ts`) |
| **Static Hosting & CDN** | **\$0.00** | ~1.0 MB first load ≈ 1 GB / 1k MAU (within Vercel/Cloudflare 100 GB free tier; \$0.15/GB overage) |
| **Total Infrastructure** | **\$0.00** | Scales linearly to 100,000 MAU for ~\$0.00–\$0.40/mo |

Under conservative illustrative assumptions (4% PawCard unlock at RM 10 + 2% direct sponsorship at RM 25 per 1,000 visitors = **RM 900 gross / ~\$200 USD**), after the checkout payment fees of **1.5% to 2.9%** (FPX 1.5%, Touch 'n Go eWallet 1.8%, Card 2.9%), **97.1% to 98.5% of every ringgit reaches shelters** (RM 873.90 to RM 886.50 net; PawBoost keeps 0%).

---

## 6. Limitations & Next Steps

1. **Historical Label Bias:** `AdoptionSpeed == 4` reflects historical PetFinder.my listings and does not directly observe post-listing veterinary invoices; real-world launch should pair ML budget caps with clinic receipt verification for high-value surgery asks.
2. **Client-Side State in Demo:** Published campaigns and donations live in browser memory for this hackathon demo; production integration with PetFinder.my would persist listings in their existing backend with human moderator review.
3. **Reproducibility:** Full training code (`ml/train_and_export.py`), ONNX parity tests (`web/scripts/check-parity.mjs`), logic tests (`web/scripts/check-logic.mjs`), and MIT-licensed Next.js source are publicly available for one-command reproduction.
