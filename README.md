# PawBoost Studio — PetFinder.my AI Fur Good

**Submission for [PetFinder.my - AI Fur Good](https://www.kaggle.com/competitions/petfinder-ai-fur-good) (Kaggle Research Hackathon)**  
**License:** MIT (Code & Trained Model Weights) · CC BY 4.0 (Documentation)

## Live Demo (Zero API Keys · $0.00 / 1,000 MAU Inference Cost)
- **PawBoost Studio (Full 4-Tab Web App):** https://pawboost-studio.vercel.app

## Overview
A zero-cost, browser-first digital fundraising system for PetFinder.my, shelters, and independent Malaysian rescuers. Two real, 5-fold cross-validated ML models (**14.0 KB total ONNX payload**) execute **100% client-side**. PawBoost Studio reads the ONNX files with a small JavaScript runner (`web/src/lib/onnxLite.ts`, checked against `onnxruntime-web` by `web/scripts/check-parity.mjs`):

1. **Model 1 — Adoption Urgency Predictor (`urgency_model.onnx`, 13.8 KB):** Trained on 14,993 PetFinder.my profiles (`petfinder-adoption-prediction`, 19 inputs, 5-Fold Stratified CV ROC-AUC **0.7254**, Brier **0.1761**) to predict 100-day non-adoption risk (`AdoptionSpeed == 4`) and size evidence-backed veterinary budgets. Photo count and story text are left out so the queue cannot be gamed. With them, ROC-AUC would be 0.7424.
2. **Model 2: Photo Pawpularity (`pawpularity_model.onnx`, 0.2 KB):** Trained on 9,912 photo records. In 5-fold cross-validation it did no better than guessing the average (RMSE 20.593 against 20.592), so PawBoost Studio does not use it to score photos. PawCard photo tips use simple in-browser image measurements. A demo donation of RM 5 or more removes the PawCard watermark and goes to the rescue pet the donor picks, minus the payment fee.
3. **Abuse checks (PawBoost Studio):** a required photo that no other campaign uses and that is not added twice, a goal close to the estimated cost, no links or payment details in the story, a hidden trap field for bots, and a limit of 5 campaigns per visit.

## Repository Structure
- `ml/train_and_export.py` — End-to-end 5-fold CV training, subgroup error analysis, calibration, and pure `ai.onnx` export
- `ml/build_kaggle_notebook.py` — Generates the public Kaggle Notebook
- `notebooks/pawboost-studio-ai-fur-good.ipynb` — Reproducible Kaggle Notebook (supports `/kaggle/input/petfinder-ai-fur-good/`)
- `web/` — **PawBoost Studio** (Next.js 15 + TypeScript + Tailwind + a small ONNX runner)
- `LICENSE` — MIT License

> **Dataset Notice:** Per competition rules, raw PetFinder.my competition datasets (`data/*.csv`) are excluded from this repository. Download them from Kaggle to re-run `ml/train_and_export.py`.

## Local Reproduction
```bash
# 1. Train & export ONNX models (place Kaggle starter CSVs in data/)
python ml/train_and_export.py
python ml/build_kaggle_notebook.py

# 2. Run PawBoost Studio
cd web && npm install && npm run dev
```
