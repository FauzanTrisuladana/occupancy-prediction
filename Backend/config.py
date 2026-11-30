# -*- coding: utf-8 -*-
"""Application configuration for the Occupancy Prediction Backend."""

import os
from pathlib import Path
from urllib.parse import quote_plus


BASE_DIR = Path(__file__).resolve().parent
ARTIFACTS_DIR = BASE_DIR / "artifacts"
FALLBACK_ARTIFACTS_DIR = BASE_DIR / "tugas" / "web" / "artifacts"

FEATURE_COLUMNS = ["Temperature", "Humidity", "Light", "CO2", "HumidityRatio"]

# Exact min/max ranges from deploy-flask/docs/latihan/ocupancy_dataset.csv
DATASET_FEATURE_RANGES: dict[str, tuple[float, float]] = {
    "Temperature": (19.0, 24.4083333333333),
    "Humidity": (16.745, 39.5),
    "Light": (0.0, 1697.25),
    "CO2": (412.75, 2076.5),
    "HumidityRatio": (0.00267412691390407, 0.00647601323671025),
}

MONITORED_ROOMS: list[dict[str, str]] = [
    {"room_id": "CM201", "ap_id": "SENS-CM201", "ip_address": "10.10.2.101"},
    {"room_id": "CU204", "ap_id": "SENS-CU204", "ip_address": "10.10.2.102"},
    {"room_id": "CU205", "ap_id": "SENS-CU205", "ip_address": "10.10.2.103"},
    {"room_id": "CU206", "ap_id": "SENS-CU206", "ip_address": "10.10.2.104"},
    {"room_id": "CU207", "ap_id": "SENS-CU207", "ip_address": "10.10.2.105"},
    {"room_id": "CU208", "ap_id": "SENS-CU208", "ip_address": "10.10.2.106"},
    {"room_id": "HU202A", "ap_id": "SENS-HU202A", "ip_address": "10.10.2.107"},
    {"room_id": "HU206", "ap_id": "SENS-HU206", "ip_address": "10.10.2.108"},
    {"room_id": "HU207", "ap_id": "SENS-HU207", "ip_address": "10.10.2.109"},
    {"room_id": "HU208", "ap_id": "SENS-HU208", "ip_address": "10.10.2.110"},
    {"room_id": "HU209", "ap_id": "SENS-HU209", "ip_address": "10.10.2.111"},
]


def get_database_url() -> str:
    """Resolve SQLAlchemy database URL from environment variables."""
    explicit_url = os.environ.get("DATABASE_URL", "").strip()
    if explicit_url:
        return explicit_url

    mysql_host = os.environ.get("MYSQL_HOST", "mysql").strip()
    mysql_port = os.environ.get("MYSQL_PORT", "3306").strip()
    mysql_db = os.environ.get("MYSQL_DATABASE", "occupancy_db").strip()
    mysql_user = os.environ.get("MYSQL_USER", "occupancy_user").strip()
    mysql_password = os.environ.get("MYSQL_PASSWORD", "occupancy_pass").strip()

    return (
        f"mysql+pymysql://{quote_plus(mysql_user)}:{quote_plus(mysql_password)}"
        f"@{mysql_host}:{mysql_port}/{mysql_db}?charset=utf8mb4"
    )


SECRET_KEY = os.environ.get("SECRET_KEY", "occupancy-prediction-secret-key-change-in-vps")
TOKEN_SALT = "occupancy-auth-token"
TOKEN_MAX_AGE_SECONDS = int(os.environ.get("TOKEN_MAX_AGE_SECONDS", str(60 * 60 * 24 * 7)))

DEFAULT_ADMIN_NAME = os.environ.get("DEFAULT_ADMIN_NAME", "Administrator DTEDI")
DEFAULT_ADMIN_EMAIL = os.environ.get("DEFAULT_ADMIN_EMAIL", "admin@ugm.ac.id")
DEFAULT_ADMIN_PASSWORD = os.environ.get("DEFAULT_ADMIN_PASSWORD", "admin1234")
TIMEZONE_NAME = os.environ.get("TZ", "Asia/Jakarta")
