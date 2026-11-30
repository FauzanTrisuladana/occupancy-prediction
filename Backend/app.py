# -*- coding: utf-8 -*-
"""Flask REST API for Room Occupancy Prediction & MySQL Persistence."""

import json
import os
from datetime import datetime, timedelta
from typing import Any

from flask import Flask, jsonify, request
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from sqlalchemy import desc, func, select
from werkzeug.security import check_password_hash, generate_password_hash

from config import (
    DATASET_FEATURE_RANGES,
    SECRET_KEY,
    TOKEN_MAX_AGE_SECONDS,
    TOKEN_SALT,
)
from db import (
    ModelMetadata,
    Room,
    SensorReading,
    User,
    create_db_engine,
    create_session_factory,
    now_local_naive,
)
from ml_service import OccupancyMLService
from seed import seed_initial_data, wait_for_database


def _extract_room_id(ap_or_room: str) -> str:
    cleaned = ap_or_room.strip().upper()
    if not cleaned:
        return ""
    if "-" in cleaned:
        return cleaned.rsplit("-", 1)[-1]
    return cleaned


def _parse_datetime(raw: str | None) -> datetime | None:
    if not raw:
        return None
    cleaned = raw.strip().replace("T", " ")
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M", "%Y-%m-%d"):
        try:
            return datetime.strptime(cleaned, fmt)
        except ValueError:
            continue
    return None


def create_app(db_url: str | None = None) -> Flask:
    """Create and configure API-only Flask application instance."""
    app = Flask(__name__, static_folder=None, template_folder=None)
    app.config["SECRET_KEY"] = SECRET_KEY

    engine = create_db_engine(db_url)
    SessionLocal = create_session_factory(engine)
    ml_service = OccupancyMLService()
    serializer = URLSafeTimedSerializer(SECRET_KEY)

    wait_for_database(engine)
    with SessionLocal() as session:
        seed_initial_data(session, ml_service)

    def _issue_token(user: User) -> str:
        return serializer.dumps({"uid": user.id, "email": user.email}, salt=TOKEN_SALT)

    def _get_current_user(session) -> User | None:
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return None
        token = auth_header[7:].strip()
        if not token:
            return None
        try:
            data = serializer.loads(token, salt=TOKEN_SALT, max_age=TOKEN_MAX_AGE_SECONDS)
            uid = int(data.get("uid", 0))
            return session.get(User, uid)
        except (BadSignature, SignatureExpired, ValueError, TypeError):
            return None

    @app.before_request
    def handle_preflight():
        if request.method == "OPTIONS":
            return ("", 204)

    @app.after_request
    def add_cors_headers(response):
        response.headers["Access-Control-Allow-Origin"] = "*"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, PATCH, DELETE, OPTIONS"
        return response

    @app.route("/", methods=["GET"])
    @app.route("/health", methods=["GET"])
    @app.route("/api/health", methods=["GET"])
    def health():
        with SessionLocal() as session:
            session.execute(select(func.count(Room.id))).scalar_one()
        return jsonify(
            {
                "success": True,
                "status": "ok",
                "service": "occupancy-prediction-backend",
                "model": ml_service.summary.get("best_model_name", "Decision Tree (Entropy)"),
                "last_sync": now_local_naive().strftime("%Y-%m-%d %H:%M:%S"),
            }
        )

    # ------------------------------------------------------------------
    # Authentication Endpoints
    # ------------------------------------------------------------------
    @app.route("/api/login", methods=["POST"])
    def login():
        payload = request.get_json(silent=True) or {}
        email = str(payload.get("email") or "").strip().lower()
        password = str(payload.get("password") or "")

        errors: dict[str, list[str]] = {}
        if not email:
            errors["email"] = ["Email wajib diisi."]
        if not password:
            errors["password"] = ["Kata sandi wajib diisi."]
        if errors:
            return jsonify({"message": "Validasi gagal.", "errors": errors}), 422

        with SessionLocal() as session:
            user = session.execute(
                select(User).where(func.lower(User.email) == email)
            ).scalar_one_or_none()
            if user is None or not check_password_hash(user.password_hash, password):
                return (
                    jsonify(
                        {
                            "message": "Email atau kata sandi salah.",
                            "errors": {"email": ["Kredensial tidak valid."]},
                        }
                    ),
                    401,
                )

            token = _issue_token(user)
            return jsonify(
                {
                    "message": "Login berhasil",
                    "access_token": token,
                    "token_type": "Bearer",
                    "user": user.to_dict(),
                }
            )

    @app.route("/api/register", methods=["POST"])
    def register():
        payload = request.get_json(silent=True) or {}
        name = str(payload.get("name") or "").strip()
        email = str(payload.get("email") or "").strip().lower()
        password = str(payload.get("password") or "")

        errors: dict[str, list[str]] = {}
        if not name:
            errors["name"] = ["Nama lengkap wajib diisi."]
        if not email or "@" not in email:
            errors["email"] = ["Format email tidak valid."]
        if len(password) < 8:
            errors["password"] = ["Kata sandi minimal 8 karakter."]
        if errors:
            return jsonify({"message": "Validasi gagal.", "errors": errors}), 422

        with SessionLocal() as session:
            existing = session.execute(
                select(User).where(func.lower(User.email) == email)
            ).scalar_one_or_none()
            if existing is not None:
                return (
                    jsonify(
                        {
                            "message": "Email sudah terdaftar.",
                            "errors": {"email": ["Email ini sudah digunakan."]},
                        }
                    ),
                    422,
                )

            user = User(
                name=name,
                email=email,
                password_hash=generate_password_hash(password),
            )
            session.add(user)
            session.commit()
            session.refresh(user)

            token = _issue_token(user)
            return (
                jsonify(
                    {
                        "message": "Registrasi berhasil",
                        "access_token": token,
                        "token_type": "Bearer",
                        "user": user.to_dict(),
                    }
                ),
                201,
            )

    @app.route("/api/logout", methods=["POST"])
    def logout():
        return jsonify({"message": "Logout berhasil, token telah dihapus."})

    @app.route("/api/user", methods=["GET"])
    def current_user():
        with SessionLocal() as session:
            user = _get_current_user(session)
            if user is None:
                return jsonify({"message": "Unauthenticated."}), 401
            return jsonify(user.to_dict())

    # ------------------------------------------------------------------
    # Simulator Sensor Ingestion Endpoint
    # ------------------------------------------------------------------
    @app.route("/api/v1/ingest", methods=["POST"])
    def ingest_sensor_data():
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify({"success": False, "message": "Payload JSON tidak valid."}), 400

        raw_room_id = str(payload.get("room_id") or "").strip().upper()
        if not raw_room_id:
            return jsonify({"success": False, "message": "Field 'room_id' wajib diisi."}), 422

        features, errors = ml_service.validate_features(payload)
        if errors:
            return (
                jsonify(
                    {
                        "success": False,
                        "message": "Data sensor di luar rentang atau tidak valid.",
                        "errors": errors,
                    }
                ),
                422,
            )

        recorded_at = _parse_datetime(payload.get("recorded_at")) or now_local_naive()
        prediction = ml_service.predict(features)

        with SessionLocal() as session:
            room = session.execute(
                select(Room).where(Room.room_id == raw_room_id)
            ).scalar_one_or_none()
            if room is None:
                return (
                    jsonify(
                        {
                            "success": False,
                            "message": f"Ruangan '{raw_room_id}' tidak terdaftar sebagai node sensor.",
                        }
                    ),
                    404,
                )

            room.connection_status = "ONLINE"
            room.poll_ok = True
            room.last_poll_at = recorded_at

            reading = SensorReading(
                room_id=raw_room_id,
                temperature=features["Temperature"],
                humidity=features["Humidity"],
                light=features["Light"],
                co2=features["CO2"],
                humidity_ratio=features["HumidityRatio"],
                occupancy=prediction["occupancy"],
                confidence=prediction["confidence"],
                recorded_at=recorded_at,
            )
            session.add(reading)
            session.commit()
            session.refresh(reading)

            return (
                jsonify(
                    {
                        "success": True,
                        "message": "Data sensor berhasil disimpan dan diprediksi.",
                        "data": {
                            **reading.to_dict(),
                            "prob_empty": prediction["prob_empty"],
                            "prob_occupied": prediction["prob_occupied"],
                        },
                    }
                ),
                201,
            )

    # ------------------------------------------------------------------
    # Dashboard & Live Room Endpoints
    # ------------------------------------------------------------------
    @app.route("/api/v1/dashboard/overview", methods=["GET"])
    def dashboard_overview():
        with SessionLocal() as session:
            rooms = session.execute(
                select(Room).order_by(Room.room_id.asc())
            ).scalars().all()

            latest_subq = (
                select(
                    SensorReading.room_id,
                    func.max(SensorReading.id).label("max_id"),
                )
                .group_by(SensorReading.room_id)
                .subquery()
            )
            latest_rows = session.execute(
                select(SensorReading).join(
                    latest_subq, SensorReading.id == latest_subq.c.max_id
                )
            ).scalars().all()
            latest_by_room = {row.room_id: row for row in latest_rows}

            room_items: list[dict[str, Any]] = []
            occupied_count = 0
            empty_count = 0
            latest_sync: datetime | None = None

            for room in rooms:
                reading = latest_by_room.get(room.room_id)
                if reading is not None:
                    is_occ = int(reading.occupancy) == 1
                    if is_occ:
                        occupied_count += 1
                    else:
                        empty_count += 1
                    if latest_sync is None or reading.recorded_at > latest_sync:
                        latest_sync = reading.recorded_at
                    room_items.append(
                        {
                            "room_id": room.room_id,
                            "ap_id": room.ap_id,
                            "occupancy": int(reading.occupancy),
                            "level": "OCCUPIED" if is_occ else "EMPTY",
                            "status_label": "Ada Orang" if is_occ else "Tidak Ada Orang",
                            "confidence": round(float(reading.confidence), 2),
                            "temperature": round(float(reading.temperature), 2),
                            "humidity": round(float(reading.humidity), 2),
                            "light": round(float(reading.light), 2),
                            "co2": round(float(reading.co2), 2),
                            "humidity_ratio": round(float(reading.humidity_ratio), 6),
                            "last_sync": reading.recorded_at.strftime("%Y-%m-%d %H:%M:%S"),
                            "poll_ok": room.poll_ok,
                            "connection_status": room.connection_status,
                            "last_poll_at": room.last_poll_at.strftime("%Y-%m-%d %H:%M:%S")
                            if room.last_poll_at
                            else None,
                        }
                    )
                else:
                    empty_count += 1
                    room_items.append(
                        {
                            "room_id": room.room_id,
                            "ap_id": room.ap_id,
                            "occupancy": 0,
                            "level": "EMPTY",
                            "status_label": "Tidak Ada Orang",
                            "confidence": 0.0,
                            "last_sync": None,
                            "poll_ok": room.poll_ok,
                            "connection_status": room.connection_status,
                            "last_poll_at": room.last_poll_at.strftime("%Y-%m-%d %H:%M:%S")
                            if room.last_poll_at
                            else None,
                        }
                    )

            sync_str = (
                latest_sync.strftime("%Y-%m-%d %H:%M:%S")
                if latest_sync
                else now_local_naive().strftime("%Y-%m-%d %H:%M:%S")
            )
            return jsonify(
                {
                    "success": True,
                    "message": "Data dashboard berhasil diambil.",
                    "last_sync": sync_str,
                    "total_rooms": len(room_items),
                    "occupied_rooms": occupied_count,
                    "empty_rooms": empty_count,
                    "data": {
                        "rooms": room_items,
                    },
                }
            )

    @app.route("/api/v1/rooms/<room_id>/live", methods=["GET"])
    def room_live_detail(room_id: str):
        target_room = room_id.strip().upper()
        with SessionLocal() as session:
            room = session.execute(
                select(Room).where(Room.room_id == target_room)
            ).scalar_one_or_none()
            if room is None:
                return (
                    jsonify(
                        {
                            "success": False,
                            "message": f"Ruangan {target_room} tidak memiliki sensor terdaftar.",
                        }
                    ),
                    404,
                )

            latest = session.execute(
                select(SensorReading)
                .where(SensorReading.room_id == target_room)
                .order_by(desc(SensorReading.id))
                .limit(1)
            ).scalar_one_or_none()

            if latest is None:
                return jsonify(
                    {
                        "success": True,
                        "message": "Menunggu data sensor pertama.",
                        "data": {
                            "room_id": room.room_id,
                            "ap_id": room.ap_id,
                            "ip_address": room.ip_address,
                            "last_sync": None,
                            "occupancy": 0,
                            "level": "EMPTY",
                            "status_label": "Tidak Ada Orang",
                            "confidence": 0.0,
                            "accuracy_percent": 0.0,
                            "poll_ok": room.poll_ok,
                            "connection_status": room.connection_status,
                            "last_poll_at": room.last_poll_at.strftime("%Y-%m-%d %H:%M:%S")
                            if room.last_poll_at
                            else None,
                            "metrics": {
                                "temperature": 0.0,
                                "humidity": 0.0,
                                "light": 0.0,
                                "co2": 0.0,
                                "humidity_ratio": 0.0,
                            },
                        },
                    }
                )

            is_occ = int(latest.occupancy) == 1
            return jsonify(
                {
                    "success": True,
                    "message": "Data live ruangan berhasil diambil.",
                    "data": {
                        "room_id": room.room_id,
                        "ap_id": room.ap_id,
                        "ip_address": room.ip_address,
                        "last_sync": latest.recorded_at.strftime("%Y-%m-%d %H:%M:%S"),
                        "occupancy": int(latest.occupancy),
                        "level": "OCCUPIED" if is_occ else "EMPTY",
                        "status_label": "Ada Orang" if is_occ else "Tidak Ada Orang",
                        "confidence": round(float(latest.confidence), 2),
                        "accuracy_percent": round(float(latest.confidence), 2),
                        "poll_ok": room.poll_ok,
                        "connection_status": room.connection_status,
                        "last_poll_at": room.last_poll_at.strftime("%Y-%m-%d %H:%M:%S")
                        if room.last_poll_at
                        else None,
                        "metrics": {
                            "temperature": round(float(latest.temperature), 2),
                            "humidity": round(float(latest.humidity), 2),
                            "light": round(float(latest.light), 2),
                            "co2": round(float(latest.co2), 2),
                            "humidity_ratio": round(float(latest.humidity_ratio), 6),
                        },
                    },
                }
            )

    # ------------------------------------------------------------------
    # Grafik Time-Series Endpoint
    # ------------------------------------------------------------------
    @app.route("/api/v1/grafik", methods=["GET"])
    def grafik_history():
        room_param = (request.args.get("room_id") or "").strip().upper()
        if room_param == "ALL":
            room_param = ""

        from_param = request.args.get("from") or request.args.get("start_date")
        to_param = request.args.get("to") or request.args.get("end_date")
        range_param = (request.args.get("range") or "").strip()

        try:
            limit = max(1, min(5000, int(request.args.get("limit", 1500))))
        except ValueError:
            limit = 1500

        start_dt = _parse_datetime(from_param)
        end_dt = _parse_datetime(to_param)
        if start_dt is None and range_param:
            now = now_local_naive()
            delta_map = {
                "1h": timedelta(hours=1),
                "3h": timedelta(hours=3),
                "6h": timedelta(hours=6),
                "12h": timedelta(hours=12),
                "1d": timedelta(days=1),
                "2d": timedelta(days=2),
                "7d": timedelta(days=7),
            }
            if range_param in delta_map:
                start_dt = now - delta_map[range_param]
                end_dt = end_dt or now

        with SessionLocal() as session:
            stmt = select(SensorReading)
            if room_param:
                stmt = stmt.where(SensorReading.room_id == room_param)
            if start_dt is not None:
                stmt = stmt.where(SensorReading.recorded_at >= start_dt)
            if end_dt is not None:
                stmt = stmt.where(SensorReading.recorded_at <= end_dt)

            rows = session.execute(
                stmt.order_by(desc(SensorReading.recorded_at), desc(SensorReading.id)).limit(limit)
            ).scalars().all()
            rows.reverse()

            if not room_param and rows:
                # Aggregate multiple rooms per timestamp bucket (down to 10-sec resolution)
                buckets: dict[str, list[SensorReading]] = {}
                for r in rows:
                    bucket_key = r.recorded_at.strftime("%Y-%m-%d %H:%M") + f":{int(r.recorded_at.second // 15) * 15:02d}"
                    buckets.setdefault(bucket_key, []).append(r)

                aggregated: list[dict[str, Any]] = []
                for ts_key in sorted(buckets.keys()):
                    items = buckets[ts_key]
                    n = len(items)
                    avg_temp = sum(i.temperature for i in items) / n
                    avg_hum = sum(i.humidity for i in items) / n
                    avg_light = sum(i.light for i in items) / n
                    avg_co2 = sum(i.co2 for i in items) / n
                    avg_hr = sum(i.humidity_ratio for i in items) / n
                    any_occ = 1 if any(int(i.occupancy) == 1 for i in items) else 0
                    occ_count = sum(1 for i in items if int(i.occupancy) == 1)
                    avg_conf = sum(i.confidence for i in items) / n

                    aggregated.append(
                        {
                            "ts": ts_key,
                            "room_id": "ALL",
                            "temperature": round(avg_temp, 2),
                            "humidity": round(avg_hum, 2),
                            "light": round(avg_light, 2),
                            "co2": round(avg_co2, 2),
                            "humidity_ratio": round(avg_hr, 6),
                            "occupancy": any_occ,
                            "occupied_rooms_count": occ_count,
                            "total_rooms_count": n,
                            "level": "OCCUPIED" if any_occ == 1 else "EMPTY",
                            "status_label": "Ada Orang" if any_occ == 1 else "Tidak Ada Orang",
                            "confidence": round(avg_conf, 2),
                        }
                    )
                data_out = aggregated
            else:
                data_out = [r.to_dict() for r in rows]

            return jsonify(
                {
                    "success": True,
                    "message": "Data grafik sensor berhasil diambil.",
                    "filter": {
                        "room_id": room_param or "all",
                        "from": start_dt.strftime("%Y-%m-%d %H:%M:%S") if start_dt else None,
                        "to": end_dt.strftime("%Y-%m-%d %H:%M:%S") if end_dt else None,
                        "range": range_param or None,
                    },
                    "data": data_out,
                }
            )

    # ------------------------------------------------------------------
    # Model Info Endpoint (Figma 13:72 + UTS_PPD.ipynb)
    # ------------------------------------------------------------------
    @app.route("/api/v1/model/info", methods=["GET"])
    def model_info():
        summary = ml_service.summary
        dataset_info = summary.get("dataset", {})

        with SessionLocal() as session:
            meta = session.execute(
                select(ModelMetadata).where(ModelMetadata.is_active.is_(True))
            ).scalar_one_or_none()

        if meta is not None:
            cm = json.loads(meta.confusion_matrix_json)
            models_comp = json.loads(meta.comparison_json)
            correlations = json.loads(meta.feature_correlations_json)
            active_model = {
                "model_name": meta.model_name,
                "version": meta.version,
                "deployed_at": meta.deployed_at,
                "accuracy": meta.accuracy,
                "precision_macro": meta.precision_macro,
                "recall_macro": meta.recall_macro,
                "f1_macro": meta.f1_macro,
                "specificity": meta.specificity,
                "mae": meta.mae,
                "rmse": meta.rmse,
                "error_rate": meta.mae,
                "confusion_matrix": cm,
            }
        else:
            best_name = summary.get("best_model_name", "Decision Tree (Entropy)")
            models_comp = summary.get("models", [])
            best = next((m for m in models_comp if m.get("name") == best_name), models_comp[0])
            correlations = dataset_info.get("feature_correlations", {})
            active_model = {
                "model_name": best_name,
                "version": summary.get("version", "1.0.0"),
                "deployed_at": summary.get("deployed_at", "-"),
                "accuracy": best.get("accuracy"),
                "precision_macro": best.get("precision_macro"),
                "recall_macro": best.get("recall_macro"),
                "f1_macro": best.get("f1_macro"),
                "specificity": best.get("specificity"),
                "mae": best.get("mae"),
                "rmse": best.get("rmse"),
                "error_rate": best.get("error_rate"),
                "confusion_matrix": best.get("confusion_matrix"),
            }

        return jsonify(
            {
                "success": True,
                "message": "Informasi model machine learning berhasil diambil.",
                "data": {
                    **active_model,
                    "pipeline_steps": ["StandardScaler", "DecisionTreeClassifier(criterion='entropy')"],
                    "target_classes": {"0": "Tidak Ada Orang", "1": "Ada Orang"},
                    "dataset": {
                        "total_rows": dataset_info.get("total_rows", 20560),
                        "train_rows": dataset_info.get("train_rows", 14392),
                        "test_rows": dataset_info.get("test_rows", 6168),
                        "missing_values": dataset_info.get("missing_values", 0),
                        "class_counts": dataset_info.get("class_counts", {"0": 15810, "1": 4750}),
                        "features": dataset_info.get("features", []),
                        "feature_stats": dataset_info.get("feature_stats", {}),
                        "feature_ranges": {
                            k: {"min": v[0], "max": v[1]}
                            for k, v in DATASET_FEATURE_RANGES.items()
                        },
                        "feature_correlations": correlations,
                    },
                    "models_comparison": models_comp,
                },
            }
        )

    # ------------------------------------------------------------------
    # Sensor Node / AP Management Endpoints
    # ------------------------------------------------------------------
    @app.route("/api/v1/admin/ap", methods=["GET"])
    def list_aps():
        with SessionLocal() as session:
            rooms = session.execute(
                select(Room).order_by(Room.room_id.asc())
            ).scalars().all()
            return jsonify(
                {
                    "success": True,
                    "message": "Daftar sensor ruangan berhasil diambil.",
                    "data": [r.to_dict() for r in rooms],
                }
            )

    @app.route("/api/v1/admin/ap", methods=["POST"])
    def create_ap():
        payload = request.get_json(silent=True) or {}
        ap_id = str(payload.get("ap_id") or "").strip().upper()
        ip_address = str(payload.get("ip_address") or "").strip()
        snmp_community = str(payload.get("snmp_community") or "Temp-Hum-Light-CO2").strip()
        room_id = str(payload.get("room_id") or _extract_room_id(ap_id)).strip().upper()

        errors: dict[str, list[str]] = {}
        if not ap_id:
            errors["ap_id"] = ["Sensor / AP ID wajib diisi."]
        if not ip_address:
            errors["ip_address"] = ["IP Address wajib diisi."]
        if not snmp_community:
            errors["snmp_community"] = ["Tipe sensor wajib diisi."]
        if errors:
            return jsonify({"success": False, "message": "Validasi gagal.", "errors": errors}), 422

        with SessionLocal() as session:
            dup = session.execute(
                select(Room).where((Room.ap_id == ap_id) | (Room.room_id == room_id))
            ).scalar_one_or_none()
            if dup is not None:
                return (
                    jsonify(
                        {
                            "success": False,
                            "message": f"Sensor/Ruangan '{ap_id}' ({room_id}) sudah terdaftar.",
                            "errors": {"ap_id": ["ID sensor atau ruangan sudah ada."]},
                        }
                    ),
                    422,
                )

            room = Room(
                room_id=room_id,
                ap_id=ap_id,
                ip_address=ip_address,
                snmp_community=snmp_community,
                connection_status="ONLINE",
                poll_ok=True,
                last_poll_at=now_local_naive(),
            )
            session.add(room)
            session.commit()
            session.refresh(room)
            return (
                jsonify(
                    {
                        "success": True,
                        "message": "Sensor ruangan berhasil ditambahkan.",
                        "data": room.to_dict(),
                    }
                ),
                201,
            )

    @app.route("/api/v1/admin/ap/<ap_id>", methods=["GET"])
    def get_ap(ap_id: str):
        key = ap_id.strip().upper()
        with SessionLocal() as session:
            room = session.execute(
                select(Room).where((Room.ap_id == key) | (Room.room_id == key))
            ).scalar_one_or_none()
            if room is None:
                return jsonify({"success": False, "message": "Sensor tidak ditemukan."}), 404
            return jsonify({"success": True, "message": "OK", "data": room.to_dict()})

    @app.route("/api/v1/admin/ap/<ap_id>/status", methods=["GET"])
    def check_ap_status(ap_id: str):
        key = ap_id.strip().upper()
        with SessionLocal() as session:
            room = session.execute(
                select(Room).where((Room.ap_id == key) | (Room.room_id == key))
            ).scalar_one_or_none()
            if room is None:
                return jsonify({"success": False, "message": "Sensor tidak ditemukan."}), 404
            return jsonify(
                {
                    "success": True,
                    "message": "Status sensor aktif.",
                    "data": {
                        "ap_id": room.ap_id,
                        "ip_address": room.ip_address,
                        "connection_status": room.connection_status,
                        "poll_ok": room.poll_ok,
                        "last_poll_at": room.last_poll_at.strftime("%Y-%m-%d %H:%M:%S")
                        if room.last_poll_at
                        else None,
                        "n_clients": 0,
                        "snmp_probe_ok": room.poll_ok,
                    },
                }
            )

    @app.route("/api/v1/admin/ap/<ap_id>", methods=["PUT"])
    def update_ap(ap_id: str):
        key = ap_id.strip().upper()
        payload = request.get_json(silent=True) or {}
        ip_address = str(payload.get("ip_address") or "").strip()
        snmp_community = str(payload.get("snmp_community") or "").strip()

        with SessionLocal() as session:
            room = session.execute(
                select(Room).where((Room.ap_id == key) | (Room.room_id == key))
            ).scalar_one_or_none()
            if room is None:
                return jsonify({"success": False, "message": "Sensor tidak ditemukan."}), 404
            if ip_address:
                room.ip_address = ip_address
            if snmp_community:
                room.snmp_community = snmp_community
            session.commit()
            session.refresh(room)
            return jsonify(
                {
                    "success": True,
                    "message": "Data sensor berhasil diperbarui.",
                    "data": room.to_dict(),
                }
            )

    @app.route("/api/v1/admin/ap/<ap_id>", methods=["DELETE"])
    def delete_ap(ap_id: str):
        key = ap_id.strip().upper()
        with SessionLocal() as session:
            room = session.execute(
                select(Room).where((Room.ap_id == key) | (Room.room_id == key))
            ).scalar_one_or_none()
            if room is None:
                return jsonify({"success": False, "message": "Sensor tidak ditemukan."}), 404
            session.delete(room)
            session.commit()
            return jsonify(
                {
                    "success": True,
                    "message": "Sensor ruangan berhasil dihapus dari pemantauan.",
                }
            )

    return app


if __name__ == "__main__":
    application = create_app()
    port = int(os.environ.get("PORT", 8000))
    application.run(host="0.0.0.0", port=port, debug=False)
else:
    app = create_app() if os.environ.get("SKIP_APP_AUTOINIT") != "1" else None
