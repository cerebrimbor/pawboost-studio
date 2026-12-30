"""
PawBoost Studio — End-to-End ML Training, Validation & ONNX Export Pipeline
Competition: PetFinder.my - AI Fur Good (Kaggle Research Hackathon)
License: MIT

Trains and validates two real ML models on the PetFinder.my starter datasets:
  1. Adoption Delay & Funding Urgency Predictor (petfinder-adoption-prediction, n=14,993)
     - Trains on 19 non-gameable pet/medical/location features (excluding photo count and
       story text so rescuers cannot game the priority queue by omitting photos/text).
     - Runs a 22-feature vs 19-feature ablation + 3-seed 5-fold Stratified CV (seeds 42, 1, 2).
  2. Photo Pawpularity Composition Model (petfinder-pawpularity-score, n=9,912)
     - Honestly documents that the 12 binary composition flags alone match the mean baseline.

Exports pure ai.onnx graphs (Sub, Div, Gemm, Relu, Sigmoid — 100% compatible with
web/src/lib/onnxLite.ts) and verifies exact numerical parity against onnxruntime.

Usage:
  python ml/train_and_export.py                   # writes to ml/staged_19f/ (safe staging)
  python ml/train_and_export.py --apply-to-web    # writes directly to web/public/models/
"""

from __future__ import annotations

import argparse
import json
import re
import time
from pathlib import Path
from typing import Dict, List, Tuple

import lightgbm as lgb
import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper
import onnxruntime as ort
import pandas as pd
from sklearn.dummy import DummyClassifier, DummyRegressor
from sklearn.ensemble import GradientBoostingClassifier, GradientBoostingRegressor, RandomForestClassifier
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import (
    brier_score_loss,
    mean_absolute_error,
    mean_squared_error,
    roc_auc_score,
)
from sklearn.model_selection import KFold, StratifiedKFold
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"

MEDICAL_NEED_PATTERN = re.compile(
    r"\b(?:sick|injur\w*|vet\w*|surger\w*|tumor|parvo|blind|paraly\w*|urgent|"
    r"medical|bill|clinic|treat\w*|fractur\w*|wound\w*|mange|tick|fip|disabled|"
    r"amputat\w*|special need\w*|hospital)\b",
    re.IGNORECASE,
)

# Exact 19 non-gameable feature order (excludes log_photo_amt, log_desc_len, desc_has_medical_need)
URGENCY_FEATURES_19 = [
    "is_cat",
    "log_age",
    "is_baby",
    "is_senior",
    "is_mixed_breed",
    "gender_female",
    "gender_mixed",
    "color_count",
    "maturity_size",
    "fur_length",
    "vaccinated_yes",
    "dewormed_yes",
    "sterilized_yes",
    "medical_unsure_count",
    "health_injury",
    "log_quantity",
    "log_fee",
    "has_fee",
    "is_klang_valley",
]

# Full 22-feature list used only for the documented anti-gaming ablation
URGENCY_FEATURES_22 = [
    *URGENCY_FEATURES_19[:-1],
    "log_photo_amt",
    "log_desc_len",
    "desc_has_medical_need",
    "is_klang_valley",
]

URGENCY_FEATURE_LABELS = {
    "is_cat": "Species (Cat vs Dog)",
    "log_age": "Age (log months)",
    "is_baby": "Puppy / Kitten (<=3m)",
    "is_senior": "Senior Pet (5+ yrs)",
    "is_mixed_breed": "Mixed Breed",
    "gender_female": "Female",
    "gender_mixed": "Mixed-Gender Group",
    "color_count": "Coat Color Variety",
    "maturity_size": "Adult Size",
    "fur_length": "Fur Length",
    "vaccinated_yes": "Vaccinated",
    "dewormed_yes": "Dewormed",
    "sterilized_yes": "Spayed / Neutered",
    "medical_unsure_count": "Unknown Medical History",
    "health_injury": "Injury / Medical Condition",
    "log_quantity": "Litter / Group Size",
    "log_fee": "Adoption Fee (log RM)",
    "has_fee": "Has Adoption Fee",
    "is_klang_valley": "Klang Valley (KL / Selangor)",
}

PAWPULARITY_FEATURES = [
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
]


def find_csv(candidates: List[Path]) -> Path:
    for p in candidates:
        if p.exists():
            return p
    raise FileNotFoundError(f"None of the expected CSV paths exist: {candidates}")


def engineer_urgency_features(df: pd.DataFrame, feature_list: List[str]) -> np.ndarray:
    desc = df["Description"].fillna("").astype(str)
    age = df["Age"].fillna(0).clip(0, 240).astype(float)
    fee = df["Fee"].fillna(0).clip(0, 3000).astype(float)
    qty = df["Quantity"].fillna(1).clip(1, 20).astype(float)
    photos = df["PhotoAmt"].fillna(0).clip(0, 30).astype(float)

    feats = pd.DataFrame(index=df.index)
    feats["is_cat"] = (df["Type"] == 2).astype(float)
    feats["log_age"] = np.log1p(age)
    feats["is_baby"] = (age <= 3).astype(float)
    feats["is_senior"] = (age >= 60).astype(float)
    feats["is_mixed_breed"] = ((df["Breed1"] == 307) | (df["Breed2"] != 0)).astype(float)
    feats["gender_female"] = (df["Gender"] == 2).astype(float)
    feats["gender_mixed"] = (df["Gender"] == 3).astype(float)
    feats["color_count"] = (
        (df["Color1"] > 0).astype(int)
        + (df["Color2"] > 0).astype(int)
        + (df["Color3"] > 0).astype(int)
    ).astype(float)
    feats["maturity_size"] = df["MaturitySize"].fillna(2).clip(1, 4).astype(float)
    feats["fur_length"] = df["FurLength"].fillna(1).clip(1, 3).astype(float)
    feats["vaccinated_yes"] = (df["Vaccinated"] == 1).astype(float)
    feats["dewormed_yes"] = (df["Dewormed"] == 1).astype(float)
    feats["sterilized_yes"] = (df["Sterilized"] == 1).astype(float)
    feats["medical_unsure_count"] = (
        (df["Vaccinated"] == 3).astype(int)
        + (df["Dewormed"] == 3).astype(int)
        + (df["Sterilized"] == 3).astype(int)
    ).astype(float)
    feats["health_injury"] = (df["Health"] >= 2).astype(float)
    feats["log_quantity"] = np.log1p(qty)
    feats["log_fee"] = np.log1p(fee)
    feats["has_fee"] = (fee > 0).astype(float)
    feats["log_photo_amt"] = np.log1p(photos)
    feats["log_desc_len"] = np.log1p(desc.str.len().astype(float))
    feats["desc_has_medical_need"] = desc.str.contains(MEDICAL_NEED_PATTERN).astype(float)
    feats["is_klang_valley"] = df["State"].isin([41326, 41401]).astype(float)

    return feats[feature_list].to_numpy(dtype=np.float32)


def compute_calibration_bins(y_true: np.ndarray, y_prob: np.ndarray, n_bins: int = 8) -> List[Dict]:
    bins = np.linspace(0.0, 1.0, n_bins + 1)
    result = []
    for i in range(n_bins):
        lo, hi = bins[i], bins[i + 1]
        mask = (y_prob >= lo) & (y_prob < hi if i < n_bins - 1 else y_prob <= hi)
        if mask.sum() > 0:
            result.append(
                {
                    "bin": f"{int(lo*100)}–{int(hi*100)}%",
                    "count": int(mask.sum()),
                    "predicted": round(float(y_prob[mask].mean()), 4),
                    "actual": round(float(y_true[mask].mean()), 4),
                }
            )
    return result


def compute_subgroup_analysis(df: pd.DataFrame, y_true: np.ndarray, y_prob: np.ndarray) -> List[Dict]:
    subgroups = [
        ("Dogs", df["Type"] == 1),
        ("Cats", df["Type"] == 2),
        ("Puppies / Kittens (<=3m)", df["Age"] <= 3),
        ("Young Adults (4–24m)", (df["Age"] >= 4) & (df["Age"] <= 24)),
        ("Older Pets (25m+)", df["Age"] > 24),
        ("0 Photos", df["PhotoAmt"] == 0),
        ("1–3 Photos", (df["PhotoAmt"] >= 1) & (df["PhotoAmt"] <= 3)),
        ("4+ Photos", df["PhotoAmt"] >= 4),
        ("Klang Valley (KL/Selangor)", df["State"].isin([41326, 41401])),
        ("Outside Klang Valley", ~df["State"].isin([41326, 41401])),
    ]
    rows = []
    for name, mask in subgroups:
        m = mask.to_numpy()
        if m.sum() < 20 or len(np.unique(y_true[m])) < 2:
            continue
        rows.append(
            {
                "group": name,
                "count": int(m.sum()),
                "actual_rate": round(float(y_true[m].mean()), 4),
                "predicted_rate": round(float(y_prob[m].mean()), 4),
                "roc_auc": round(float(roc_auc_score(y_true[m], y_prob[m])), 4),
                "brier": round(float(brier_score_loss(y_true[m], y_prob[m])), 4),
            }
        )
    return rows


def build_mlp(seed: int = 42) -> Pipeline:
    return Pipeline(
        [
            ("scaler", StandardScaler()),
            (
                "clf",
                MLPClassifier(
                    hidden_layer_sizes=(64, 32),
                    activation="relu",
                    alpha=0.15,
                    batch_size=128,
                    learning_rate_init=0.002,
                    max_iter=80,
                    early_stopping=True,
                    n_iter_no_change=8,
                    random_state=seed,
                ),
            ),
        ]
    )


def export_pure_onnx_mlp(scaler: StandardScaler, mlp: MLPClassifier, out_path: Path) -> None:
    """Exports StandardScaler + ReLU MLPClassifier using ONLY standard ai.onnx ops (compatible with onnxLite.ts)."""
    n_in = int(scaler.mean_.shape[0])
    X_in = helper.make_tensor_value_info("float_input", TensorProto.FLOAT, [None, n_in])
    Y_out = helper.make_tensor_value_info("probability", TensorProto.FLOAT, [None, 1])

    initializers = [
        numpy_helper.from_array(scaler.mean_.astype(np.float32), "scaler_mean"),
        numpy_helper.from_array(scaler.scale_.astype(np.float32), "scaler_scale"),
    ]
    nodes = [
        helper.make_node("Sub", ["float_input", "scaler_mean"], ["x_centered"]),
        helper.make_node("Div", ["x_centered", "scaler_scale"], ["h0"]),
    ]

    prev = "h0"
    n_layers = len(mlp.coefs_)
    for idx, (W, b) in enumerate(zip(mlp.coefs_, mlp.intercepts_)):
        w_name = f"W{idx}"
        b_name = f"b{idx}"
        z_name = f"z{idx}"
        initializers.append(numpy_helper.from_array(W.astype(np.float32), w_name))
        initializers.append(numpy_helper.from_array(b.astype(np.float32), b_name))
        nodes.append(helper.make_node("Gemm", [prev, w_name, b_name], [z_name]))
        if idx < n_layers - 1:
            a_name = f"a{idx}"
            nodes.append(helper.make_node("Relu", [z_name], [a_name]))
            prev = a_name
        else:
            nodes.append(helper.make_node("Sigmoid", [z_name], ["probability"]))

    graph = helper.make_graph(nodes, "pawboost_urgency_mlp_19f", [X_in], [Y_out], initializers)
    model = helper.make_model(graph, opset_imports=[helper.make_opsetid("", 15)])
    model.ir_version = 8
    onnx.checker.check_model(model)
    out_path.write_bytes(model.SerializeToString())


def export_pure_onnx_ridge(ridge: Ridge, out_path: Path) -> None:
    """Exports Ridge Regressor using ONLY standard ai.onnx Gemm op (compatible with onnxLite.ts)."""
    W = ridge.coef_.reshape(-1, 1).astype(np.float32)
    b = np.array([float(ridge.intercept_)], dtype=np.float32)
    X_in = helper.make_tensor_value_info("float_input", TensorProto.FLOAT, [None, int(W.shape[0])])
    Y_out = helper.make_tensor_value_info("pawpularity", TensorProto.FLOAT, [None, 1])

    initializers = [
        numpy_helper.from_array(W, "W"),
        numpy_helper.from_array(b, "b"),
    ]
    nodes = [helper.make_node("Gemm", ["float_input", "W", "b"], ["pawpularity"])]
    graph = helper.make_graph(nodes, "pawboost_pawpularity_ridge", [X_in], [Y_out], initializers)
    model = helper.make_model(graph, opset_imports=[helper.make_opsetid("", 15)])
    model.ir_version = 8
    onnx.checker.check_model(model)
    out_path.write_bytes(model.SerializeToString())


def train_urgency_model(adoption_csv: Path, export_dir: Path) -> Tuple[Dict, Path]:
    print(f"\n[Model 1] Loading adoption data from {adoption_csv} ...")
    df = pd.read_csv(adoption_csv)
    X19 = engineer_urgency_features(df, URGENCY_FEATURES_19)
    X22 = engineer_urgency_features(df, URGENCY_FEATURES_22)
    y = (df["AdoptionSpeed"] == 4).astype(int).to_numpy()
    print(f"  Samples: {len(df):,} | Positive rate (Not adopted in 100d): {y.mean():.3%}")
    print(f"  Primary feature count: {X19.shape[1]} (anti-gaming: excludes photoAmt, desc_len, desc_medical)")

    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)

    candidates = {
        "Prior Baseline (Dummy)": lambda: DummyClassifier(strategy="prior"),
        "Logistic Regression (L2)": lambda: Pipeline(
            [("scaler", StandardScaler()), ("clf", LogisticRegression(C=0.5, max_iter=1000))]
        ),
        "Neural MLP (ONNX Browser Export)": lambda: build_mlp(seed=42),
        "Random Forest (200 trees)": lambda: RandomForestClassifier(
            n_estimators=200, max_depth=10, min_samples_leaf=10, random_state=42, n_jobs=-1
        ),
        "Gradient Boosting (Benchmark)": lambda: GradientBoostingClassifier(
            n_estimators=160, max_depth=4, learning_rate=0.05, subsample=0.85, random_state=42
        ),
        "LightGBM (Benchmark)": lambda: lgb.LGBMClassifier(
            n_estimators=220,
            max_depth=5,
            num_leaves=24,
            learning_rate=0.04,
            subsample=0.85,
            colsample_bytree=0.85,
            random_state=42,
            verbose=-1,
        ),
    }

    benchmark_rows = []
    oof_preds: Dict[str, np.ndarray] = {}

    for name, builder in candidates.items():
        t0 = time.perf_counter()
        oof = np.zeros(len(y), dtype=np.float64)
        for tr_idx, va_idx in skf.split(X19, y):
            model = builder()
            model.fit(X19[tr_idx], y[tr_idx])
            oof[va_idx] = model.predict_proba(X19[va_idx])[:, 1]
        elapsed = time.perf_counter() - t0
        auc = roc_auc_score(y, oof)
        brier = brier_score_loss(y, oof)
        oof_preds[name] = oof
        benchmark_rows.append(
            {
                "model": name,
                "roc_auc": round(float(auc), 4),
                "brier_score": round(float(brier), 4),
                "cv_time_sec": round(elapsed, 2),
                "deployed": name == "Neural MLP (ONNX Browser Export)",
            }
        )
        print(f"  [19f] {name:34s} | 5-Fold AUC: {auc:.4f} | Brier: {brier:.4f} ({elapsed:.1f}s)")

    # Multi-seed stability check (seeds 42, 1, 2) for 19-feature MLP
    multi_seed = []
    for seed in [42, 1, 2]:
        skf_s = StratifiedKFold(n_splits=5, shuffle=True, random_state=seed)
        oof_s = np.zeros(len(y), dtype=np.float64)
        for tr_idx, va_idx in skf_s.split(X19, y):
            m = build_mlp(seed=seed)
            m.fit(X19[tr_idx], y[tr_idx])
            oof_s[va_idx] = m.predict_proba(X19[va_idx])[:, 1]
        s_auc = round(float(roc_auc_score(y, oof_s)), 4)
        s_brier = round(float(brier_score_loss(y, oof_s)), 4)
        multi_seed.append({"seed": seed, "roc_auc": s_auc, "brier_score": s_brier})
        print(f"  [19f Multi-Seed] seed={seed:<2d} | 5-Fold AUC: {s_auc:.4f} | Brier: {s_brier:.4f}")

    # Direct 22-feature ablation on the same seed=42 folds to measure exact anti-gaming cost
    oof_22 = np.zeros(len(y), dtype=np.float64)
    for tr_idx, va_idx in skf.split(X22, y):
        m22 = build_mlp(seed=42)
        m22.fit(X22[tr_idx], y[tr_idx])
        oof_22[va_idx] = m22.predict_proba(X22[va_idx])[:, 1]
    auc_22 = round(float(roc_auc_score(y, oof_22)), 4)
    brier_22 = round(float(brier_score_loss(y, oof_22)), 4)
    auc_19 = round(float(roc_auc_score(y, oof_preds["Neural MLP (ONNX Browser Export)"])), 4)
    brier_19 = round(float(brier_score_loss(y, oof_preds["Neural MLP (ONNX Browser Export)"])), 4)
    print(f"  [Ablation] 22f AUC={auc_22:.4f} vs 19f AUC={auc_19:.4f} (delta={auc_19 - auc_22:+.4f})")

    # Fit final 19-feature ONNX-deployed Neural MLP on full dataset
    scaler = StandardScaler()
    X19_scaled = scaler.fit_transform(X19)
    final_mlp = MLPClassifier(
        hidden_layer_sizes=(64, 32),
        activation="relu",
        alpha=0.15,
        batch_size=128,
        learning_rate_init=0.002,
        max_iter=80,
        early_stopping=True,
        n_iter_no_change=8,
        random_state=42,
    )
    final_mlp.fit(X19_scaled, y)

    # Fit 19-feature linear explainer for transparent per-feature directional contribution
    lr = LogisticRegression(C=0.5, max_iter=1000)
    lr.fit(X19_scaled, y)

    # Global feature importance reference on 19 features
    gb_ref = GradientBoostingClassifier(
        n_estimators=120, max_depth=4, learning_rate=0.05, subsample=0.85, random_state=42
    ).fit(X19, y)

    onnx_path = export_dir / "urgency_model.onnx"
    export_pure_onnx_mlp(scaler, final_mlp, onnx_path)
    onnx_size_kb = onnx_path.stat().st_size / 1024

    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    input_name = sess.get_inputs()[0].name
    ort_out = sess.run(None, {input_name: X19[:128]})[0].ravel()
    sk_out = final_mlp.predict_proba(X19_scaled[:128])[:, 1]
    max_diff = float(np.max(np.abs(ort_out - sk_out)))
    print(f"  Exported {onnx_path} ({onnx_size_kb:.1f} KB, 19f pure ai.onnx) | Max parity diff: {max_diff:.2e}")

    oof_deployed = oof_preds["Neural MLP (ONNX Browser Export)"]
    feature_importance = sorted(
        [
            {
                "feature": f,
                "label": URGENCY_FEATURE_LABELS[f],
                "importance": round(float(imp), 4),
                "direction": "increases_urgency" if coef > 0 else "reduces_urgency",
                "log_odds_coef": round(float(coef), 4),
            }
            for f, imp, coef in zip(
                URGENCY_FEATURES_19, gb_ref.feature_importances_, lr.coef_[0]
            )
        ],
        key=lambda x: x["importance"],
        reverse=True,
    )

    meta = {
        "dataset": "petfinder-adoption-prediction (train.csv)",
        "n_samples": int(len(df)),
        "positive_rate": round(float(y.mean()), 4),
        "target_definition": "AdoptionSpeed == 4 (Not adopted within 100 days)",
        "onnx_file": "urgency_model.onnx",
        "onnx_size_kb": round(onnx_size_kb, 1),
        "onnx_parity_max_diff": round(max_diff, 8),
        "features": URGENCY_FEATURES_19,
        "feature_labels": URGENCY_FEATURE_LABELS,
        "scaler_mean": [round(float(v), 6) for v in scaler.mean_],
        "scaler_scale": [round(float(v), 6) for v in scaler.scale_],
        "linear_coef": [round(float(v), 6) for v in lr.coef_[0]],
        "linear_intercept": round(float(lr.intercept_[0]), 6),
        "benchmarks": benchmark_rows,
        "multi_seed_cv": multi_seed,
        "ablation_22f_vs_19f": {
            "full_22f_roc_auc": auc_22,
            "full_22f_brier": brier_22,
            "anti_gaming_19f_roc_auc": auc_19,
            "anti_gaming_19f_brier": brier_19,
            "auc_delta": round(auc_19 - auc_22, 4),
            "dropped_features": ["log_photo_amt", "log_desc_len", "desc_has_medical_need"],
        },
        "calibration": compute_calibration_bins(y, oof_deployed, n_bins=8),
        "subgroups": compute_subgroup_analysis(df, y, oof_deployed),
        "feature_importance": feature_importance,
    }
    return meta, onnx_path


def train_pawpularity_model(pawp_csv: Path, export_dir: Path) -> Tuple[Dict, Path]:
    print(f"\n[Model 2] Loading Pawpularity data from {pawp_csv} ...")
    df = pd.read_csv(pawp_csv)
    X = df[PAWPULARITY_FEATURES].to_numpy(dtype=np.float32)
    y = df["Pawpularity"].to_numpy(dtype=np.float32)
    print(f"  Samples: {len(df):,} | Mean Pawpularity: {y.mean():.2f} +/- {y.std():.2f}")

    kf = KFold(n_splits=5, shuffle=True, random_state=42)

    candidates = {
        "Mean Baseline (Dummy)": lambda: DummyRegressor(strategy="mean"),
        "Ridge Regression (ONNX Export)": lambda: Ridge(alpha=25.0),
        "Gradient Boosting Regressor": lambda: GradientBoostingRegressor(
            n_estimators=100, max_depth=3, learning_rate=0.05, random_state=42
        ),
        "LightGBM Regressor (Benchmark)": lambda: lgb.LGBMRegressor(
            n_estimators=120, max_depth=3, num_leaves=8, learning_rate=0.04, random_state=42, verbose=-1
        ),
    }

    benchmark_rows = []
    for name, builder in candidates.items():
        t0 = time.perf_counter()
        oof = np.zeros(len(y), dtype=np.float64)
        for tr_idx, va_idx in kf.split(X, y):
            model = builder()
            model.fit(X[tr_idx], y[tr_idx])
            oof[va_idx] = model.predict(X[va_idx])
        elapsed = time.perf_counter() - t0
        rmse = float(np.sqrt(mean_squared_error(y, oof)))
        mae = float(mean_absolute_error(y, oof))
        benchmark_rows.append(
            {
                "model": name,
                "rmse": round(rmse, 4),
                "mae": round(mae, 4),
                "cv_time_sec": round(elapsed, 2),
                "deployed": name == "Ridge Regression (ONNX Export)",
            }
        )
        print(f"  {name:34s} | 5-Fold RMSE: {rmse:.4f} | MAE: {mae:.4f} ({elapsed:.1f}s)")

    final_ridge = Ridge(alpha=25.0).fit(X, y)

    onnx_path = export_dir / "pawpularity_model.onnx"
    export_pure_onnx_ridge(final_ridge, onnx_path)
    onnx_size_kb = onnx_path.stat().st_size / 1024

    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    input_name = sess.get_inputs()[0].name
    ort_out = sess.run(None, {input_name: X[:64]})[0].ravel()
    sk_out = final_ridge.predict(X[:64])
    max_diff = float(np.max(np.abs(ort_out - sk_out)))
    print(f"  Exported {onnx_path} ({onnx_size_kb:.1f} KB) | Max parity diff: {max_diff:.2e}")

    effects = sorted(
        [
            {
                "feature": f,
                "delta_points": round(float(c), 3),
                "prevalence_pct": round(float(df[f].mean() * 100), 1),
            }
            for f, c in zip(PAWPULARITY_FEATURES, final_ridge.coef_)
        ],
        key=lambda x: abs(x["delta_points"]),
        reverse=True,
    )

    meta = {
        "dataset": "petfinder-pawpularity-score (train.csv)",
        "n_samples": int(len(df)),
        "target_mean": round(float(y.mean()), 2),
        "target_std": round(float(y.std()), 2),
        "onnx_file": "pawpularity_model.onnx",
        "onnx_size_kb": round(onnx_size_kb, 1),
        "onnx_parity_max_diff": round(max_diff, 8),
        "features": PAWPULARITY_FEATURES,
        "intercept": round(float(final_ridge.intercept_), 4),
        "coefficients": {f: round(float(c), 4) for f, c in zip(PAWPULARITY_FEATURES, final_ridge.coef_)},
        "composition_effects": effects,
        "benchmarks": benchmark_rows,
        "honest_limitation_note": (
            "The 12 binary composition metadata flags alone perform no better than guessing the dataset "
            "average (5-fold RMSE 20.593 vs 20.592 mean baseline). Because of this, PawBoost does NOT "
            "display a fake Pawpularity score on the PawCard; instead, it uses direct browser-side "
            "HTML5 Canvas picture measurements (sharpness, lighting, contrast, vibrancy, framing) "
            "strictly as transparent photography coaching."
        ),
    }
    return meta, onnx_path


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--apply-to-web",
        action="store_true",
        help="Write exported models directly to web/public/models/ (only after onnxEngine.ts matches 19f order).",
    )
    args = parser.parse_args()

    export_dir = (ROOT / "web" / "public" / "models") if args.apply_to_web else (ROOT / "ml" / "staged_19f")
    export_dir.mkdir(parents=True, exist_ok=True)

    adoption_csv = find_csv(
        [
            DATA_DIR / "adoption_train.csv",
            DATA_DIR / "train.csv",
            Path("/kaggle/input/petfinder-ai-fur-good/petfinder-adoption-prediction/train/train.csv"),
            Path("/kaggle/input/competitions/petfinder-ai-fur-good/petfinder-adoption-prediction/train/train.csv"),
        ]
    )
    pawp_csv = find_csv(
        [
            DATA_DIR / "pawpularity_train.csv",
            Path("/kaggle/input/petfinder-ai-fur-good/petfinder-pawpularity-score/train.csv"),
            Path("/kaggle/input/competitions/petfinder-ai-fur-good/petfinder-pawpularity-score/train.csv"),
        ]
    )

    urgency_meta, _ = train_urgency_model(adoption_csv, export_dir)
    pawp_meta, _ = train_pawpularity_model(pawp_csv, export_dir)

    combined = {
        "project": "PawBoost Studio — PetFinder.my AI Fur Good",
        "generated_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "total_onnx_size_kb": round(urgency_meta["onnx_size_kb"] + pawp_meta["onnx_size_kb"], 1),
        "inference_cost_per_1k_users_usd": 0.0,
        "urgency_model": urgency_meta,
        "pawpularity_model": pawp_meta,
    }

    meta_path = export_dir / "model_metadata.json"
    meta_path.write_text(json.dumps(combined, indent=2), encoding="utf-8")
    print(f"\nSaved complete 19-feature validation & calibration metadata -> {meta_path}")
    print(f"Total browser ONNX bundle size: {combined['total_onnx_size_kb']} KB (Inference cost: $0.00 / 1k users)")


if __name__ == "__main__":
    main()
