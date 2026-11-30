# -*- coding: utf-8 -*-
"""Database initialization and idempotent seeding for MySQL."""

import json
import time
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session
from werkzeug.security import generate_password_hash

from config import (
    DEFAULT_ADMIN_EMAIL,
    DEFAULT_ADMIN_NAME,
    DEFAULT_ADMIN_PASSWORD,
    MONITORED_ROOMS,
)
from db import Base, ModelMetadata, Room, SensorReading, User, now_local_naive
from ml_service import OccupancyMLService


def wait_for_database(engine, max_retries: int = 30, delay_seconds: float = 2.0) -> None:
    """Wait until database accepts connections and ensure tables exist."""
    last_err: Exception | None = None
    for attempt in range(1, max_retries + 1):
        try:
            with engine.connect() as conn:
                conn.exec_driver_sql("SELECT 1")
            Base.metadata.create_all(bind=engine)
            return
        except OperationalError as exc:
            last_err = exc
            print(f"[DB] Waiting for database ({attempt}/{max_retries}): {exc}")
            time.sleep(delay_seconds)
    raise RuntimeError(f"Could not connect to database after {max_retries} attempts: {last_err}")


def seed_initial_data(session: Session, ml_service: OccupancyMLService) -> None:
    """Seed default user, 11 monitored rooms, model metadata, and initial sensor readings."""
    # 1. Default admin user
    existing_user = session.execute(
        select(User).where(User.email == DEFAULT_ADMIN_EMAIL)
    ).scalar_one_or_none()
    if existing_user is None:
        session.add(
            User(
                name=DEFAULT_ADMIN_NAME,
                email=DEFAULT_ADMIN_EMAIL,
                password_hash=generate_password_hash(DEFAULT_ADMIN_PASSWORD),
            )
        )

    # 2. 11 monitored rooms on Floor 2 DTEDI SV UGM
    existing_rooms = {
        r.room_id: r for r in session.execute(select(Room)).scalars().all()
    }
    now = now_local_naive()
    for room_cfg in MONITORED_ROOMS:
        if room_cfg["room_id"] not in existing_rooms:
            session.add(
                Room(
                    room_id=room_cfg["room_id"],
                    ap_id=room_cfg["ap_id"],
                    ip_address=room_cfg["ip_address"],
                    snmp_community="Temp-Hum-Light-CO2",
                    connection_status="ONLINE",
                    poll_ok=True,
                    last_poll_at=now,
                )
            )

    # 3. Model metadata from analysis_summary.json
    summary: dict[str, Any] = ml_service.summary
    best_name = summary.get("best_model_name", "Decision Tree (Entropy)")
    models_list = summary.get("models", [])
    best_metrics = next(
        (m for m in models_list if m.get("name") == best_name),
        models_list[0] if models_list else {},
    )
    existing_meta = session.execute(
        select(ModelMetadata).where(ModelMetadata.is_active.is_(True))
    ).scalar_one_or_none()

    if existing_meta is None and best_metrics:
        cm = best_metrics.get("confusion_matrix", [[4716, 24], [32, 1396]])
        tn, fp = cm[0][0], cm[0][1]
        fn, tp = cm[1][0], cm[1][1]
        total = tn + fp + fn + tp
        specificity = best_metrics.get(
            "specificity", round(tn / (tn + fp), 6) if (tn + fp) else 0.0
        )
        mae = best_metrics.get("mae", round((fp + fn) / total, 6) if total else 0.0)
        rmse = best_metrics.get("rmse", round(((fp + fn) / total) ** 0.5, 6) if total else 0.0)

        session.add(
            ModelMetadata(
                model_name=best_name,
                version=summary.get("version", "1.0.0"),
                deployed_at=summary.get("deployed_at", now.strftime("%Y-%m-%d %H:%M:%S WIB")),
                accuracy=float(best_metrics.get("accuracy", 0.990921)),
                precision_macro=float(best_metrics.get("precision_macro", 0.988179)),
                recall_macro=float(best_metrics.get("recall_macro", 0.986264)),
                f1_macro=float(best_metrics.get("f1_macro", 0.987217)),
                specificity=float(specificity),
                mae=float(mae),
                rmse=float(rmse),
                confusion_matrix_json=json.dumps(cm),
                comparison_json=json.dumps(models_list),
                feature_correlations_json=json.dumps(
                    summary.get("dataset", {}).get("feature_correlations", {})
                ),
                is_active=True,
            )
        )

    # 4. Initial baseline reading per monitored room if empty
    reading_count = session.execute(select(func.count(SensorReading.id))).scalar_one()
    if reading_count == 0:
        sample_cases = summary.get("sample_cases", {})
        occupied_sample = sample_cases.get(
            "occupied",
            {
                "Temperature": 23.7,
                "Humidity": 26.272,
                "Light": 585.2,
                "CO2": 749.2,
                "HumidityRatio": 0.004764,
            },
        )
        empty_sample = sample_cases.get(
            "not_occupied",
            {
                "Temperature": 20.6,
                "Humidity": 24.5,
                "Light": 0.0,
                "CO2": 445.0,
                "HumidityRatio": 0.00368,
            },
        )

        for idx, room_cfg in enumerate(MONITORED_ROOMS):
            sample = occupied_sample if idx % 3 == 0 else empty_sample
            pred = ml_service.predict(sample)
            session.add(
                SensorReading(
                    room_id=room_cfg["room_id"],
                    temperature=float(sample["Temperature"]),
                    humidity=float(sample["Humidity"]),
                    light=float(sample["Light"]),
                    co2=float(sample["CO2"]),
                    humidity_ratio=float(sample["HumidityRatio"]),
                    occupancy=pred["occupancy"],
                    confidence=pred["confidence"],
                    recorded_at=now,
                )
            )

    session.commit()
