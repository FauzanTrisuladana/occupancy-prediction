# -*- coding: utf-8 -*-
"""30-second IoT Room Environmental Sensor Simulator bounded strictly by ocupancy_dataset.csv."""

import argparse
import csv
import os
import random
import signal
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import requests

DEFAULT_ROOMS = [
    "CM201",
    "CU204",
    "CU205",
    "CU206",
    "CU207",
    "CU208",
    "HU202A",
    "HU206",
    "HU207",
    "HU208",
    "HU209",
]

FEATURE_COLUMNS = ["Temperature", "Humidity", "Light", "CO2", "HumidityRatio"]
PAYLOAD_KEY_MAP = {
    "Temperature": "temperature",
    "Humidity": "humidity",
    "Light": "light",
    "CO2": "co2",
    "HumidityRatio": "humidity_ratio",
}


class DatasetSampler:
    """Loads ocupancy_dataset.csv and generates realistic payloads strictly inside dataset bounds."""

    def __init__(self, csv_path: Path) -> None:
        if not csv_path.exists():
            raise FileNotFoundError(f"Dataset CSV not found at {csv_path}")

        self.csv_path = csv_path
        self.bounds: dict[str, tuple[float, float]] = {}
        self.occupied_rows: list[dict[str, float]] = []
        self.empty_rows: list[dict[str, float]] = []
        self._load_dataset()

    def _load_dataset(self) -> None:
        mins: dict[str, float] = {col: float("inf") for col in FEATURE_COLUMNS}
        maxs: dict[str, float] = {col: float("-inf") for col in FEATURE_COLUMNS}

        with self.csv_path.open("r", encoding="utf-8", newline="") as handle:
            reader = csv.reader(handle)
            headers = next(reader, None)
            if not headers:
                raise ValueError("Dataset CSV is empty.")

            header_index = {name.strip(): idx for idx, name in enumerate(headers)}
            for row in reader:
                if not row:
                    continue
                # Handle R/pandas exported CSV where row index column has no header
                values = row[1:] if len(row) == len(headers) + 1 else row
                if len(values) < len(headers):
                    continue

                row_vals: dict[str, float] = {}
                for col in FEATURE_COLUMNS:
                    val = float(values[header_index[col]])
                    row_vals[col] = val
                    if val < mins[col]:
                        mins[col] = val
                    if val > maxs[col]:
                        maxs[col] = val

                label = int(float(values[header_index["Occupancy"]]))
                if label == 1:
                    self.occupied_rows.append(row_vals)
                else:
                    self.empty_rows.append(row_vals)

        if not self.occupied_rows or not self.empty_rows:
            raise ValueError("Dataset must contain both Occupancy=1 and Occupancy=0 samples.")

        self.bounds = {col: (mins[col], maxs[col]) for col in FEATURE_COLUMNS}

    def clamp(self, feature: str, value: float) -> float:
        """Clamp value strictly within dataset [min, max] for that feature."""
        min_v, max_v = self.bounds[feature]
        if value < min_v:
            return min_v
        if value > max_v:
            return max_v
        return value

    def sample_reading(
        self,
        target_occupancy: int,
        previous: dict[str, float] | None = None,
        rng: random.Random | None = None,
    ) -> dict[str, float]:
        """Pick a dataset-grounded sample and apply bounded micro-jitter inside dataset min/max."""
        r = rng or random
        pool = self.occupied_rows if target_occupancy == 1 else self.empty_rows
        anchor = r.choice(pool)

        # Blend slightly with previous reading of the same occupancy class for smooth trends
        jitter_scales = {
            "Temperature": 0.08,
            "Humidity": 0.25,
            "Light": 12.0,
            "CO2": 15.0,
            "HumidityRatio": 0.00004,
        }

        reading: dict[str, float] = {}
        for col in FEATURE_COLUMNS:
            base = anchor[col]
            if previous is not None:
                base = 0.65 * base + 0.35 * previous[col]
            delta = r.uniform(-jitter_scales[col], jitter_scales[col])
            # Keep empty rooms with Light=0 at 0 when anchor light is 0
            if col == "Light" and anchor[col] == 0.0 and target_occupancy == 0:
                candidate = 0.0
            else:
                candidate = base + delta
            clamped = self.clamp(col, candidate)
            precision = 6 if col == "HumidityRatio" else 4
            rounded = round(clamped, precision)
            # Re-clamp after rounding to ensure floating rounding never steps past exact min/max
            reading[col] = self.clamp(col, rounded)

        return reading


def resolve_rooms(backend_base_url: str, fallback_rooms: list[str]) -> list[str]:
    """Fetch active monitored room IDs from Backend overview, falling back to the 11 standard rooms."""
    sync_enabled = os.environ.get("SYNC_ROOMS_FROM_BACKEND", "true").lower() in ("1", "true", "yes")
    if not sync_enabled:
        return fallback_rooms

    overview_url = f"{backend_base_url.rstrip('/')}/api/v1/dashboard/overview"
    try:
        resp = requests.get(overview_url, timeout=5)
        if resp.ok:
            rooms_data = (resp.json().get("data") or {}).get("rooms") or []
            rooms = [
                str(item.get("room_id", "")).strip().upper()
                for item in rooms_data
                if item.get("room_id")
            ]
            if rooms:
                return rooms
    except requests.RequestException:
        pass
    return fallback_rooms


def run_cycle(
    sampler: DatasetSampler,
    backend_base_url: str,
    rooms: list[str],
    room_states: dict[str, int],
    room_prev_readings: dict[str, dict[str, float]],
    tz_name: str,
    rng: random.Random,
) -> tuple[int, int]:
    """Send one reading per room to Backend /api/v1/ingest."""
    ingest_url = f"{backend_base_url.rstrip('/')}/api/v1/ingest"
    recorded_at = datetime.now(ZoneInfo(tz_name)).strftime("%Y-%m-%d %H:%M:%S")

    ok_count = 0
    fail_count = 0

    for room_id in rooms:
        current_state = room_states.get(room_id, 1 if rng.random() < 0.35 else 0)
        # 20% probability to transition state each 30s tick for lively simulation
        if rng.random() < 0.20:
            current_state = 1 - current_state
            prev_same_state = None
        else:
            prev_same_state = room_prev_readings.get(room_id)

        room_states[room_id] = current_state
        sample = sampler.sample_reading(current_state, previous=prev_same_state, rng=rng)
        room_prev_readings[room_id] = sample

        payload: dict[str, Any] = {
            "room_id": room_id,
            "recorded_at": recorded_at,
        }
        for col, api_key in PAYLOAD_KEY_MAP.items():
            payload[api_key] = sample[col]

        try:
            resp = requests.post(ingest_url, json=payload, timeout=10)
            if resp.ok:
                ok_count += 1
                res_data = resp.json().get("data", {})
                status_label = res_data.get("status_label", "-")
                conf = res_data.get("confidence", "-")
                print(
                    f"[{recorded_at}] {room_id:<6} -> {status_label} ({conf}%) "
                    f"| T={sample['Temperature']:.2f}C H={sample['Humidity']:.1f}% "
                    f"L={sample['Light']:.1f}lx CO2={sample['CO2']:.1f}ppm HR={sample['HumidityRatio']:.6f}",
                    flush=True,
                )
            else:
                fail_count += 1
                print(
                    f"[{recorded_at}] {room_id:<6} -> ERROR {resp.status_code}: {resp.text}",
                    file=sys.stderr,
                    flush=True,
                )
        except requests.RequestException as exc:
            fail_count += 1
            print(
                f"[{recorded_at}] {room_id:<6} -> REQUEST FAILED: {exc}",
                file=sys.stderr,
                flush=True,
            )

    return ok_count, fail_count


def main() -> None:
    parser = argparse.ArgumentParser(description="Room Occupancy Sensor Simulator")
    parser.add_argument("--once", action="store_true", help="Run a single simulation cycle and exit.")
    args = parser.parse_args()

    default_csv = Path(__file__).resolve().parent / "data" / "ocupancy_dataset.csv"
    csv_path = Path(os.environ.get("DATASET_PATH", str(default_csv)))
    backend_url = os.environ.get("BACKEND_URL", "http://backend:8000").strip()
    if backend_url.endswith("/api/v1/ingest"):
        backend_url = backend_url[: -len("/api/v1/ingest")]

    interval_seconds = max(5, int(os.environ.get("INTERVAL_SECONDS", "30")))
    tz_name = os.environ.get("TZ", "Asia/Jakarta")

    env_rooms = os.environ.get("SIMULATOR_ROOMS", "").strip()
    fallback_rooms = (
        [r.strip().upper() for r in env_rooms.split(",") if r.strip()]
        if env_rooms
        else list(DEFAULT_ROOMS)
    )

    sampler = DatasetSampler(csv_path)
    print(f"[SIMULATOR] Loaded dataset {csv_path}")
    print(f"[SIMULATOR] Feature bounds: {sampler.bounds}", flush=True)
    print(f"[SIMULATOR] Target backend: {backend_url} | Interval: {interval_seconds}s", flush=True)

    rng = random.Random()
    room_states: dict[str, int] = {
        room_id: (1 if idx % 3 == 0 else 0) for idx, room_id in enumerate(fallback_rooms)
    }
    room_prev_readings: dict[str, dict[str, float]] = {}

    running = True

    def _stop_handler(_signum, _frame):
        nonlocal running
        running = False
        print("[SIMULATOR] Shutdown signal received.", flush=True)

    signal.signal(signal.SIGTERM, _stop_handler)
    signal.signal(signal.SIGINT, _stop_handler)

    while running:
        cycle_start = time.monotonic()
        rooms = resolve_rooms(backend_url, fallback_rooms)
        ok_count, fail_count = run_cycle(
            sampler=sampler,
            backend_base_url=backend_url,
            rooms=rooms,
            room_states=room_states,
            room_prev_readings=room_prev_readings,
            tz_name=tz_name,
            rng=rng,
        )
        print(
            f"[SIMULATOR] Cycle complete: ok={ok_count}, failed={fail_count}",
            flush=True,
        )

        if args.once or os.environ.get("RUN_ONCE") == "1":
            break

        elapsed = time.monotonic() - cycle_start
        sleep_for = max(1.0, interval_seconds - elapsed)
        # Sleep in 1s increments so SIGTERM exits promptly
        slept = 0.0
        while running and slept < sleep_for:
            chunk = min(1.0, sleep_for - slept)
            time.sleep(chunk)
            slept += chunk


if __name__ == "__main__":
    main()
