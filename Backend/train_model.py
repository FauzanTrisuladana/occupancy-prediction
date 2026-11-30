# -*- coding: utf-8 -*-
"""Training, multi-model evaluation, and artifact generation for Room Occupancy Prediction."""

import json
import math
import os
from datetime import datetime
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import joblib
import pandas as pd
from sklearn.ensemble import AdaBoostClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.model_selection import train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier

FEATURE_COLUMNS = ["Temperature", "Humidity", "Light", "CO2", "HumidityRatio"]


def build_candidate_models() -> dict[str, Any]:
    """Return the five classifiers evaluated in UTS_PPD.ipynb."""
    return {
        "Logistic Regression": LogisticRegression(),
        "KNN (k=10)": KNeighborsClassifier(n_neighbors=10),
        "Decision Tree (Entropy)": DecisionTreeClassifier(
            criterion="entropy", random_state=8
        ),
        "Random Forest": RandomForestClassifier(random_state=8),
        "AdaBoost": AdaBoostClassifier(random_state=8),
    }


def evaluate_models(
    x_train: pd.DataFrame,
    x_test: pd.DataFrame,
    y_train: pd.Series,
    y_test: pd.Series,
) -> tuple[list[dict[str, Any]], str, Pipeline]:
    """Train and evaluate candidate pipelines, returning metrics and best pipeline."""
    results: list[dict[str, Any]] = []
    best_name = ""
    best_accuracy = -1.0
    best_pipeline: Pipeline | None = None

    for name, classifier in build_candidate_models().items():
        pipeline = Pipeline(
            [
                ("scaler", StandardScaler()),
                ("classifier", classifier),
            ]
        )
        pipeline.fit(x_train, y_train)
        y_pred = pipeline.predict(x_test)

        acc = float(accuracy_score(y_test, y_pred))
        prec = float(precision_score(y_test, y_pred, average="macro"))
        rec = float(recall_score(y_test, y_pred, average="macro"))
        f1 = float(f1_score(y_test, y_pred, average="macro"))
        cm = confusion_matrix(y_test, y_pred).tolist()
        tn, fp = cm[0][0], cm[0][1]
        fn, tp = cm[1][0], cm[1][1]
        total = tn + fp + fn + tp
        specificity = tn / (tn + fp) if (tn + fp) > 0 else 0.0
        error_rate = (fp + fn) / total if total > 0 else 0.0
        rmse = math.sqrt(error_rate)

        results.append(
            {
                "name": name,
                "accuracy": round(acc, 6),
                "precision_macro": round(prec, 6),
                "recall_macro": round(rec, 6),
                "f1_macro": round(f1, 6),
                "specificity": round(specificity, 6),
                "mae": round(error_rate, 6),
                "rmse": round(rmse, 6),
                "error_rate": round(error_rate, 6),
                "confusion_matrix": cm,
            }
        )

        if acc > best_accuracy:
            best_accuracy = acc
            best_name = name
            best_pipeline = pipeline

    if best_pipeline is None:
        raise RuntimeError("No candidate models were evaluated.")

    return results, best_name, best_pipeline


def _resolve_dataset_path(backend_dir: Path) -> Path:
    env_path = os.environ.get("DATASET_PATH", "").strip()
    if env_path:
        return Path(env_path)
    shared_path = backend_dir.parent / "Simulator" / "data" / "ocupancy_dataset.csv"
    if shared_path.exists():
        return shared_path
    local_path = backend_dir / "data" / "ocupancy_dataset.csv"
    if local_path.exists():
        return local_path
    raise FileNotFoundError(
        f"Dataset CSV not found at {shared_path} or {local_path}"
    )


def main() -> None:
    backend_dir = Path(__file__).resolve().parent
    dataset_path = _resolve_dataset_path(backend_dir)
    artifacts_dir = backend_dir / "artifacts"
    artifacts_dir.mkdir(parents=True, exist_ok=True)
    model_path = artifacts_dir / "occupancy_model.joblib"
    summary_path = artifacts_dir / "analysis_summary.json"

    df = pd.read_csv(dataset_path)
    missing_total = int(df.isnull().sum().sum())
    class_counts = {
        str(k): int(v) for k, v in df["Occupancy"].value_counts().to_dict().items()
    }

    df_x = df[FEATURE_COLUMNS]
    df_y = df["Occupancy"]

    x_train, x_test, y_train, y_test = train_test_split(
        df_x, df_y, test_size=0.3, random_state=8
    )

    results, best_name, best_pipeline = evaluate_models(x_train, x_test, y_train, y_test)
    joblib.dump(best_pipeline, model_path)

    feature_stats = {
        col: {
            "min": float(df_x[col].min()),
            "q25": round(float(df_x[col].quantile(0.25)), 6),
            "median": round(float(df_x[col].median()), 6),
            "mean": round(float(df_x[col].mean()), 6),
            "q75": round(float(df_x[col].quantile(0.75)), 6),
            "max": float(df_x[col].max()),
            "std": round(float(df_x[col].std()), 6),
        }
        for col in FEATURE_COLUMNS
    }

    corr_series = df[FEATURE_COLUMNS + ["Occupancy"]].corr(numeric_only=True)["Occupancy"]
    feature_correlations = {
        col: round(float(corr_series[col]), 6) for col in FEATURE_COLUMNS
    }

    occupied_row = df[df["Occupancy"] == 1].iloc[0]
    empty_row = df[df["Occupancy"] == 0].iloc[0]

    deployed_at = datetime.now(ZoneInfo("Asia/Jakarta")).strftime("%Y-%m-%d %H:%M:%S WIB")

    summary_payload = {
        "version": "1.0.0",
        "deployed_at": deployed_at,
        "dataset": {
            "source": "ocupancy_dataset.csv",
            "total_rows": int(len(df)),
            "train_rows": int(len(x_train)),
            "test_rows": int(len(x_test)),
            "missing_values": missing_total,
            "class_counts": class_counts,
            "features": FEATURE_COLUMNS,
            "feature_stats": feature_stats,
            "feature_correlations": feature_correlations,
        },
        "best_model_name": best_name,
        "models": results,
        "sample_cases": {
            "occupied": {col: float(occupied_row[col]) for col in FEATURE_COLUMNS},
            "not_occupied": {col: float(empty_row[col]) for col in FEATURE_COLUMNS},
        },
    }

    summary_path.write_text(json.dumps(summary_payload, indent=2), encoding="utf-8")
    print(f"Saved model to {model_path}")
    print(f"Saved summary to {summary_path}")
    print(f"Best model: {best_name}")


if __name__ == "__main__":
    main()
