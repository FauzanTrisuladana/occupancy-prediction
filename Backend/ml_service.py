# -*- coding: utf-8 -*-
"""ML inference service and dataset range validation."""

import json
import math
from pathlib import Path
from typing import Any

import joblib
import pandas as pd

from config import (
    ARTIFACTS_DIR,
    DATASET_FEATURE_RANGES,
    FALLBACK_ARTIFACTS_DIR,
    FEATURE_COLUMNS,
)


def _resolve_artifact_path(filename: str) -> Path:
    primary = ARTIFACTS_DIR / filename
    if primary.exists():
        return primary
    fallback = FALLBACK_ARTIFACTS_DIR / filename
    if fallback.exists():
        return fallback
    raise FileNotFoundError(f"ML artifact '{filename}' not found in {ARTIFACTS_DIR} or {FALLBACK_ARTIFACTS_DIR}")


class OccupancyMLService:
    """Loads the trained Scikit-Learn pipeline and validates/predicts sensor payloads."""

    def __init__(self) -> None:
        self.model_path = _resolve_artifact_path("occupancy_model.joblib")
        self.summary_path = _resolve_artifact_path("analysis_summary.json")
        self.pipeline = joblib.load(self.model_path)
        self.summary: dict[str, Any] = json.loads(
            self.summary_path.read_text(encoding="utf-8")
        )

    def validate_features(self, payload: dict[str, Any]) -> tuple[dict[str, float], list[str]]:
        """Parse and strictly validate 5 sensor features against dataset min/max bounds."""
        field_aliases: dict[str, list[str]] = {
            "Temperature": ["temperature", "Temperature"],
            "Humidity": ["humidity", "Humidity"],
            "Light": ["light", "Light"],
            "CO2": ["co2", "CO2"],
            "HumidityRatio": ["humidity_ratio", "HumidityRatio"],
        }

        parsed: dict[str, float] = {}
        errors: list[str] = []

        for feature_name in FEATURE_COLUMNS:
            raw_value = None
            for key in field_aliases[feature_name]:
                if key in payload and payload[key] is not None and payload[key] != "":
                    raw_value = payload[key]
                    break

            if raw_value is None:
                errors.append(f"Field '{feature_name}' wajib diisi.")
                continue

            try:
                numeric_val = float(raw_value)
            except (TypeError, ValueError):
                errors.append(f"Field '{feature_name}' harus berupa angka valid.")
                continue

            if not math.isfinite(numeric_val):
                errors.append(f"Field '{feature_name}' tidak boleh NaN atau Infinity.")
                continue

            min_val, max_val = DATASET_FEATURE_RANGES[feature_name]
            if numeric_val < min_val or numeric_val > max_val:
                errors.append(
                    f"Field '{feature_name}' ({numeric_val}) di luar rentang dataset [{min_val}, {max_val}]."
                )
                continue

            parsed[feature_name] = numeric_val

        return parsed, errors

    def predict(self, features: dict[str, float]) -> dict[str, Any]:
        """Run binary occupancy inference (0 = Tidak Ada Orang, 1 = Ada Orang)."""
        df_input = pd.DataFrame(
            [[features[col] for col in FEATURE_COLUMNS]],
            columns=FEATURE_COLUMNS,
        )
        pred_class = int(self.pipeline.predict(df_input)[0])

        if hasattr(self.pipeline, "predict_proba"):
            probs = self.pipeline.predict_proba(df_input)[0]
            prob_empty = round(float(probs[0]) * 100.0, 2)
            prob_occupied = round(float(probs[1]) * 100.0, 2)
            confidence = round(float(max(probs)) * 100.0, 2)
        else:
            prob_empty = 100.0 if pred_class == 0 else 0.0
            prob_occupied = 100.0 if pred_class == 1 else 0.0
            confidence = 100.0

        is_occupied = pred_class == 1
        return {
            "occupancy": pred_class,
            "level": "OCCUPIED" if is_occupied else "EMPTY",
            "status_label": "Ada Orang" if is_occupied else "Tidak Ada Orang",
            "confidence": confidence,
            "prob_empty": prob_empty,
            "prob_occupied": prob_occupied,
        }
