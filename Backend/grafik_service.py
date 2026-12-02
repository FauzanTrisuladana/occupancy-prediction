# -*- coding: utf-8 -*-
"""Tiered SQL time-bucket aggregation for /api/v1/grafik."""

from datetime import datetime, timedelta
import math
from typing import Any

from sqlalchemy import Integer, cast, desc, func, literal, select, text
from sqlalchemy.orm import Session

from db import SensorReading


DEFAULT_MAX_POINTS = 50
MAX_POINTS_LIMIT = 500
EPOCH_NAIVE = datetime(1970, 1, 1, 0, 0, 0)

BUCKET_TIERS: tuple[tuple[int, str], ...] = (
    (30, "30 detik"),
    (60, "1 menit"),
    (120, "2 menit"),
    (300, "5 menit"),
    (600, "10 menit"),
    (900, "15 menit"),
    (1800, "30 menit"),
    (3600, "1 jam"),
    (7200, "2 jam"),
    (14400, "4 jam"),
    (21600, "6 jam"),
    (43200, "12 jam"),
    (86400, "1 hari"),
    (172800, "2 hari"),
    (259200, "3 hari"),
    (604800, "7 hari"),
    (1209600, "14 hari"),
    (2592000, "30 hari"),
)


def resolve_anchor_dt(start_dt: datetime, bucket_seconds: int) -> datetime:
    """Align <=1d buckets to clock midnight via epoch and >1d buckets to start_dt midnight."""
    if bucket_seconds <= 86400:
        return EPOCH_NAIVE
    return datetime(start_dt.year, start_dt.month, start_dt.day, 0, 0, 0)


def count_bucket_span(
    min_dt: datetime,
    max_dt: datetime,
    bucket_seconds: int,
    anchor_dt: datetime,
) -> int:
    """Count inclusive aligned buckets between min_dt and max_dt."""
    start_sec = int((min_dt - anchor_dt).total_seconds())
    end_sec = int((max_dt - anchor_dt).total_seconds())
    return (end_sec // bucket_seconds) - (start_sec // bucket_seconds) + 1


def resolve_bucket_tier(
    min_dt: datetime,
    max_dt: datetime,
    max_points: int = DEFAULT_MAX_POINTS,
) -> tuple[int, str, datetime]:
    """Select the finest bucket tier that guarantees at most max_points buckets."""
    safe_max = max(1, min(MAX_POINTS_LIMIT, int(max_points)))
    for step, label in BUCKET_TIERS:
        anchor = resolve_anchor_dt(min_dt, step)
        if count_bucket_span(min_dt, max_dt, step, anchor) <= safe_max:
            return step, label, anchor

    anchor = resolve_anchor_dt(min_dt, 86400 * 2)
    total_seconds = max(1, int((max_dt - anchor).total_seconds()) + 1)
    days = max(31, math.ceil(total_seconds / safe_max / 86400))
    while count_bucket_span(min_dt, max_dt, days * 86400, anchor) > safe_max:
        days += 1
    return days * 86400, f"{days} hari", anchor


def next_bucket_tier(
    current_step: int,
    min_dt: datetime,
    max_dt: datetime,
) -> tuple[int, str, datetime]:
    """Advance to the next coarser bucket tier if a rare boundary overflow occurs."""
    for step, label in BUCKET_TIERS:
        if step > current_step:
            return step, label, resolve_anchor_dt(min_dt, step)
    days = max(31, math.ceil(current_step / 86400) + 1)
    return days * 86400, f"{days} hari", resolve_anchor_dt(min_dt, days * 86400)


def _bucket_index_expr(session: Session, anchor_dt: datetime, bucket_seconds: int):
    """Build dialect-aware SQL expression computing integer time-bucket index."""
    dialect = session.bind.dialect.name if session.bind is not None else "mysql"
    if dialect == "sqlite":
        anchor_epoch = int((anchor_dt - EPOCH_NAIVE).total_seconds())
        diff_expr = cast(func.strftime("%s", SensorReading.recorded_at), Integer) - anchor_epoch
        return cast(diff_expr / bucket_seconds, Integer)

    anchor_str = anchor_dt.strftime("%Y-%m-%d %H:%M:%S")
    diff_expr = func.timestampdiff(
        text("SECOND"),
        literal(anchor_str),
        SensorReading.recorded_at,
    )
    return func.floor(diff_expr / bucket_seconds)


def _format_aggregated_rows(
    grouped_rows: list[Any],
    room_param: str,
    anchor_dt: datetime,
    bucket_seconds: int,
) -> list[dict[str, Any]]:
    """Convert SQL aggregate tuples into /api/v1/grafik response items."""
    is_all_rooms = not room_param
    output: list[dict[str, Any]] = []

    for row in grouped_rows:
        bucket_idx = int(row.bucket_idx)
        bucket_dt = anchor_dt + timedelta(seconds=bucket_idx * bucket_seconds)
        sample_count = int(row.sample_count or 0)
        occ_sum = int(row.occ_sum or 0)
        avg_occ = float(row.avg_occ or 0.0)
        room_count = int(row.room_count or 1)
        occ_rate = round(avg_occ * 100.0, 1)

        if is_all_rooms:
            if sample_count == room_count:
                est_occ_rooms = occ_sum
            else:
                est_occ_rooms = int(round(avg_occ * room_count))
            binary_occ = 1 if est_occ_rooms >= 1 else 0
        else:
            est_occ_rooms = None
            binary_occ = 1 if avg_occ >= 0.5 else 0

        item: dict[str, Any] = {
            "ts": bucket_dt.strftime("%Y-%m-%d %H:%M:%S"),
            "room_id": "ALL" if is_all_rooms else room_param,
            "temperature": round(float(row.avg_temp), 2),
            "humidity": round(float(row.avg_hum), 2),
            "light": round(float(row.avg_light), 2),
            "co2": round(float(row.avg_co2), 2),
            "humidity_ratio": round(float(row.avg_hr), 6),
            "occupancy": binary_occ,
            "occupancy_rate": occ_rate,
            "occupied_samples": occ_sum,
            "total_samples": sample_count,
            "level": "OCCUPIED" if binary_occ == 1 else "EMPTY",
            "status_label": "Ada Orang" if binary_occ == 1 else "Tidak Ada Orang",
            "confidence": round(float(row.avg_conf), 2),
        }
        if is_all_rooms:
            item["occupied_rooms_count"] = est_occ_rooms
            item["total_rooms_count"] = room_count

        output.append(item)

    return output


def _execute_bucket_query(
    session: Session,
    filters: list[Any],
    anchor_dt: datetime,
    bucket_seconds: int,
):
    bucket_expr = _bucket_index_expr(session, anchor_dt, bucket_seconds).label("bucket_idx")
    stmt = (
        select(
            bucket_expr,
            func.avg(SensorReading.temperature).label("avg_temp"),
            func.avg(SensorReading.humidity).label("avg_hum"),
            func.avg(SensorReading.light).label("avg_light"),
            func.avg(SensorReading.co2).label("avg_co2"),
            func.avg(SensorReading.humidity_ratio).label("avg_hr"),
            func.avg(SensorReading.confidence).label("avg_conf"),
            func.avg(SensorReading.occupancy).label("avg_occ"),
            func.sum(SensorReading.occupancy).label("occ_sum"),
            func.count(SensorReading.id).label("sample_count"),
            func.count(func.distinct(SensorReading.room_id)).label("room_count"),
        )
        .where(*filters)
        .group_by(bucket_expr)
        .order_by(bucket_expr.asc())
    )
    return session.execute(stmt).all()


def query_grafik_series(
    session: Session,
    room_param: str,
    start_dt: datetime | None,
    end_dt: datetime | None,
    limit: int | None,
    max_points: int = DEFAULT_MAX_POINTS,
    has_explicit_range: bool = False,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Fetch raw or tiered SQL-aggregated chart series within [start_dt, end_dt]."""
    safe_max = max(1, min(MAX_POINTS_LIMIT, int(max_points)))
    filters: list[Any] = []
    if room_param:
        filters.append(SensorReading.room_id == room_param)
    if start_dt is not None:
        filters.append(SensorReading.recorded_at >= start_dt)
    if end_dt is not None:
        filters.append(SensorReading.recorded_at <= end_dt)

    # Preserve fast un-aggregated tail mode for sparklines (e.g. RoomDetailDialog limit=12)
    if not has_explicit_range and limit is not None and limit <= safe_max:
        if room_param:
            rows = session.execute(
                select(SensorReading)
                .where(*filters)
                .order_by(desc(SensorReading.recorded_at), desc(SensorReading.id))
                .limit(limit)
            ).scalars().all()
            rows.reverse()
            data_out = [r.to_dict() for r in rows]
            return data_out, {
                "mode": "raw",
                "bucket_seconds": 30,
                "bucket_label": "30 detik (mentah)",
                "point_count": len(data_out),
                "raw_count": len(data_out),
                "max_points": safe_max,
            }

        recent_ts = session.execute(
            select(SensorReading.recorded_at)
            .where(*filters)
            .distinct()
            .order_by(desc(SensorReading.recorded_at))
            .limit(limit)
        ).scalars().all()
        if not recent_ts:
            return [], {
                "mode": "empty",
                "bucket_seconds": 30,
                "bucket_label": "30 detik",
                "point_count": 0,
                "raw_count": 0,
                "max_points": safe_max,
            }
        filters.append(SensorReading.recorded_at >= min(recent_ts))

    stats = session.execute(
        select(
            func.min(SensorReading.recorded_at),
            func.max(SensorReading.recorded_at),
            func.count(SensorReading.id),
            func.count(func.distinct(SensorReading.recorded_at)),
        ).where(*filters)
    ).one()
    min_dt, max_dt, raw_count, distinct_ts = stats
    raw_count = int(raw_count or 0)
    distinct_ts = int(distinct_ts or 0)

    if raw_count == 0 or min_dt is None or max_dt is None:
        return [], {
            "mode": "empty",
            "bucket_seconds": 30,
            "bucket_label": "30 detik",
            "point_count": 0,
            "raw_count": 0,
            "max_points": safe_max,
        }

    # If the actual distinct timestamps inside the selected range are already <= max_points,
    # keep full 30s resolution without coarsening.
    if distinct_ts <= safe_max:
        if room_param and raw_count <= safe_max:
            rows = session.execute(
                select(SensorReading)
                .where(*filters)
                .order_by(SensorReading.recorded_at.asc(), SensorReading.id.asc())
            ).scalars().all()
            data_out = [r.to_dict() for r in rows]
            return data_out, {
                "mode": "raw",
                "bucket_seconds": 30,
                "bucket_label": "30 detik (mentah)",
                "point_count": len(data_out),
                "raw_count": raw_count,
                "max_points": safe_max,
            }

        grouped_rows = _execute_bucket_query(session, filters, EPOCH_NAIVE, 30)
        if len(grouped_rows) <= safe_max:
            data_out = _format_aggregated_rows(grouped_rows, room_param, EPOCH_NAIVE, 30)
            return data_out, {
                "mode": "raw" if room_param else "cycle_avg",
                "bucket_seconds": 30,
                "bucket_label": "30 detik (mentah)" if room_param else "30 detik (rata-rata ruangan)",
                "point_count": len(data_out),
                "raw_count": raw_count,
                "max_points": safe_max,
            }

    bucket_seconds, bucket_label, anchor_dt = resolve_bucket_tier(
        min_dt, max_dt, max_points=safe_max
    )
    grouped_rows = _execute_bucket_query(session, filters, anchor_dt, bucket_seconds)

    while len(grouped_rows) > safe_max:
        bucket_seconds, bucket_label, anchor_dt = next_bucket_tier(
            bucket_seconds, min_dt, max_dt
        )
        grouped_rows = _execute_bucket_query(session, filters, anchor_dt, bucket_seconds)

    data_out = _format_aggregated_rows(grouped_rows, room_param, anchor_dt, bucket_seconds)
    return data_out, {
        "mode": "tiered_avg",
        "bucket_seconds": bucket_seconds,
        "bucket_label": bucket_label,
        "point_count": len(data_out),
        "raw_count": raw_count,
        "max_points": safe_max,
    }
