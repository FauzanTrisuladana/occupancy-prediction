# -*- coding: utf-8 -*-
"""Application configuration for the Occupancy Prediction Backend."""

import os
from pathlib import Path
from urllib.parse import quote_plus


BASE_DIR = Path(__file__).resolve().parent
ARTIFACTS_DIR = BASE_DIR / "artifacts"

FEATURE_COLUMNS = ["Temperature", "Humidity", "Light", "CO2", "HumidityRatio"]

# Exact min/max ranges from ocupancy_dataset.csv
DATASET_FEATURE_RANGES: dict[str, tuple[float, float]] = {
    "Temperature": (19.0, 24.4083333333333),
    "Humidity": (16.745, 39.5),
    "Light": (0.0, 1697.25),
    "CO2": (412.75, 2076.5),
    "HumidityRatio": (0.00267412691390407, 0.00647601323671025),
}

MONITORED_ROOMS: list[str] = [
    "CM201",
    "CU204",
    "CU205",
    "CU206",
    "CU207",
    "CU208",
    "HU206",
    "HU207",
    "HU208",
    "HU209",
]


def get_database_url() -> str:
    """Resolve SQLAlchemy database URL from environment variables."""
    explicit_url = os.environ.get("DATABASE_URL", "").strip()
    if explicit_url:
        return explicit_url

    db_host = (
        os.environ.get("DB_HOST")
        or os.environ.get("MYSQL_HOST")
        or "occupancy-mysql"
    ).strip()
    db_port = (
        os.environ.get("DB_PORT")
        or os.environ.get("MYSQL_PORT")
        or "3306"
    ).strip()
    db_name = (
        os.environ.get("DB_DATABASE")
        or os.environ.get("MYSQL_DATABASE")
        or "occupancy_db"
    ).strip()
    db_user = (
        os.environ.get("DB_USERNAME")
        or os.environ.get("MYSQL_USER")
        or "root"
    ).strip()
    db_password = (
        os.environ.get("DB_PASSWORD")
        if "DB_PASSWORD" in os.environ
        else os.environ.get("MYSQL_PASSWORD", "")
    ).strip()

    auth = (
        f"{quote_plus(db_user)}:{quote_plus(db_password)}"
        if db_password
        else quote_plus(db_user)
    )
    return f"mysql+pymysql://{auth}@{db_host}:{db_port}/{db_name}?charset=utf8mb4"


SECRET_KEY = os.environ.get("SECRET_KEY", "occupancy-prediction-secret-key-change-in-vps")
TOKEN_SALT = "occupancy-auth-token"
TOKEN_MAX_AGE_SECONDS = int(os.environ.get("TOKEN_MAX_AGE_SECONDS", str(60 * 60 * 24 * 7)))

DEFAULT_ADMIN_NAME = os.environ.get("DEFAULT_ADMIN_NAME", "Administrator DTEDI")
DEFAULT_ADMIN_EMAIL = os.environ.get("DEFAULT_ADMIN_EMAIL", "admin@ugm.ac.id")
DEFAULT_ADMIN_PASSWORD = os.environ.get("DEFAULT_ADMIN_PASSWORD", "admin1234")
TIMEZONE_NAME = os.environ.get("TZ", "Asia/Jakarta")
