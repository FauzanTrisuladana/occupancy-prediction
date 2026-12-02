# -*- coding: utf-8 -*-
"""Unit tests for tiered SQL chart aggregation on /api/v1/grafik."""

from datetime import datetime, timedelta
import os
from pathlib import Path
import sys
import tempfile
import unittest

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ["SKIP_APP_AUTOINIT"] = "1"

from app import create_app  # noqa: E402
from config import MONITORED_ROOMS  # noqa: E402
from db import SensorReading, create_db_engine, create_session_factory  # noqa: E402
from grafik_service import count_bucket_span, resolve_bucket_tier  # noqa: E402


class GrafikAggregationTestCase(unittest.TestCase):
    """Verify tiered downsampling guarantees <=50 points without truncating range bounds."""

    def test_resolve_bucket_tier_progression(self) -> None:
        base = datetime(2026, 12, 1, 0, 0, 0)
        expectations = [
            (timedelta(minutes=15), 30),
            (timedelta(minutes=45), 60),
            (timedelta(hours=1), 120),
            (timedelta(hours=3), 300),
            (timedelta(hours=6), 600),
            (timedelta(hours=12), 900),
            (timedelta(days=1), 1800),
            (timedelta(days=2), 3600),
            (timedelta(days=7), 14400),
            (timedelta(days=30), 86400),
            (timedelta(days=365), 1209600),
            (timedelta(days=2000), 86400 * 41),
        ]
        for delta, expected_step in expectations:
            step, _label, anchor = resolve_bucket_tier(base, base + delta, max_points=50)
            span = count_bucket_span(base, base + delta, step, anchor)
            self.assertLessEqual(span, 50, msg=f"Span {delta} exceeded 50 buckets at step={step}")
            self.assertGreaterEqual(step, expected_step)
            if delta <= timedelta(days=365):
                self.assertEqual(step, expected_step, msg=f"Unexpected tier for {delta}")

    def test_grafik_endpoint_complete_range_and_averages(self) -> None:
        with tempfile.TemporaryDirectory() as tmp_dir:
            db_file = Path(tmp_dir) / "_test_grafik.sqlite3"
            db_url = f"sqlite:///{db_file}"
            engine = None
            try:
                app = create_app(db_url)
                client = app.test_client()

                engine = create_db_engine(db_url)
                SessionLocal = create_session_factory(engine)

                # Seed > 1,800 rows spanning 2026-11-29 .. 2026-12-01 to prove old limit=1500 truncation is gone
                start = datetime(2026, 11, 29, 0, 0, 0)
                readings: list[SensorReading] = []

                # Known 2-minute bucket on CM201 at 2026-12-01 10:00..10:01 (4 readings = 2 min)
                known_base = datetime(2026, 12, 1, 10, 0, 0)
                known_temps = [20.0, 21.0, 22.0, 23.0]
                known_occs = [1, 1, 1, 0]
                for idx in range(4):
                    readings.append(
                        SensorReading(
                            room_id="CM201",
                            temperature=known_temps[idx],
                            humidity=30.0,
                            light=500.0,
                            co2=800.0,
                            humidity_ratio=0.004,
                            occupancy=known_occs[idx],
                            confidence=96.0,
                            recorded_at=known_base + timedelta(seconds=30 * idx),
                        )
                    )

                # Seed 200 cycles x 10 rooms = 2,000 rows from 2026-11-29 00:00 across 3 days
                for step_idx in range(200):
                    ts = start + timedelta(minutes=21 * step_idx)
                    if known_base <= ts < known_base + timedelta(minutes=2):
                        continue
                    for r_idx, room_id in enumerate(MONITORED_ROOMS):
                        readings.append(
                            SensorReading(
                                room_id=room_id,
                                temperature=21.0 + (r_idx * 0.1),
                                humidity=25.0,
                                light=300.0,
                                co2=600.0,
                                humidity_ratio=0.0035,
                                occupancy=1 if (step_idx + r_idx) % 3 == 0 else 0,
                                confidence=99.0,
                                recorded_at=ts,
                            )
                        )

                # Seed late-night reading on end date 2026-12-01 23:30:00 to verify date-only `to` inclusivity
                readings.append(
                    SensorReading(
                        room_id="CM201",
                        temperature=22.5,
                        humidity=28.0,
                        light=120.0,
                        co2=520.0,
                        humidity_ratio=0.0038,
                        occupancy=1,
                        confidence=98.0,
                        recorded_at=datetime(2026, 12, 1, 23, 30, 0),
                    )
                )

                with SessionLocal() as session:
                    session.add_all(readings)
                    session.commit()

                # 1. Multi-day range for ALL rooms: must stay <= 50 and include Nov 29 + Dec 01
                resp_all = client.get(
                    "/api/v1/grafik?from=2026-11-29&to=2026-12-01&max_points=50"
                )
                self.assertEqual(resp_all.status_code, 200)
                payload_all = resp_all.get_json()
                self.assertTrue(payload_all["success"])
                self.assertEqual(payload_all["aggregation"]["mode"], "tiered_avg")
                self.assertLessEqual(len(payload_all["data"]), 50)
                self.assertGreater(len(payload_all["data"]), 10)
                self.assertTrue(payload_all["data"][0]["ts"].startswith("2026-11-29"))
                self.assertTrue(payload_all["data"][-1]["ts"].startswith("2026-12-01"))

                # 2. 1-hour window on CM201 with dense 30s points in 09:00..10:05
                dense_readings = []
                for idx in range(130):
                    ts = datetime(2026, 12, 1, 9, 0, 0) + timedelta(seconds=30 * idx)
                    if known_base <= ts < known_base + timedelta(minutes=2):
                        continue
                    dense_readings.append(
                        SensorReading(
                            room_id="CM201",
                            temperature=20.5,
                            humidity=26.0,
                            light=400.0,
                            co2=700.0,
                            humidity_ratio=0.0037,
                            occupancy=0,
                            confidence=95.0,
                            recorded_at=ts,
                        )
                    )
                with SessionLocal() as session:
                    session.add_all(dense_readings)
                    session.commit()

                resp_1h = client.get(
                    "/api/v1/grafik?room_id=CM201&from=2026-12-01+09:00:00&to=2026-12-01+10:05:59&max_points=50"
                )
                self.assertEqual(resp_1h.status_code, 200)
                payload_1h = resp_1h.get_json()
                self.assertEqual(payload_1h["aggregation"]["mode"], "tiered_avg")
                self.assertEqual(payload_1h["aggregation"]["bucket_seconds"], 120)
                self.assertLessEqual(len(payload_1h["data"]), 50)

                bucket_10 = next(
                    (item for item in payload_1h["data"] if item["ts"] == "2026-12-01 10:00:00"),
                    None,
                )
                self.assertIsNotNone(bucket_10)
                self.assertAlmostEqual(bucket_10["temperature"], 21.5, places=2)
                self.assertEqual(bucket_10["occupancy"], 1)
                self.assertEqual(bucket_10["occupied_samples"], 3)
                self.assertEqual(bucket_10["total_samples"], 4)
                self.assertAlmostEqual(bucket_10["occupancy_rate"], 75.0, places=1)

                # 3. Date-only `to=2026-12-01` must include late reading at 23:30:00
                resp_date_only = client.get(
                    "/api/v1/grafik?room_id=CM201&from=2026-12-01&to=2026-12-01&max_points=50"
                )
                payload_date_only = resp_date_only.get_json()
                self.assertLessEqual(len(payload_date_only["data"]), 50)
                self.assertGreaterEqual(payload_date_only["data"][-1]["ts"], "2026-12-01 23:00:00")

                # 4. Sparkline mode (RoomDetailDialog): limit=12 without date filters keeps raw rows
                resp_spark = client.get("/api/v1/grafik?room_id=CM201&limit=12")
                payload_spark = resp_spark.get_json()
                self.assertEqual(payload_spark["aggregation"]["mode"], "raw")
                self.assertEqual(len(payload_spark["data"]), 12)
            finally:
                if engine is not None:
                    engine.dispose()


if __name__ == "__main__":
    unittest.main()
