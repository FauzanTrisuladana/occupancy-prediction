# -*- coding: utf-8 -*-
"""SQLAlchemy database models and session management for MySQL 8.0."""

from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import (
    Boolean,
    DateTime,
    Double,
    Index,
    Integer,
    SmallInteger,
    String,
    Text,
    create_engine,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker

from config import TIMEZONE_NAME, get_database_url


def now_local_naive() -> datetime:
    """Return current wall-clock time in configured timezone as naive datetime for MySQL DATETIME."""
    return datetime.now(ZoneInfo(TIMEZONE_NAME)).replace(tzinfo=None)


class Base(DeclarativeBase):
    """Declarative base for ORM models."""


class User(Base):
    """Registered operator accounts."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now_local_naive, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=now_local_naive, onupdate=now_local_naive, nullable=False
    )

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "created_at": self.created_at.strftime("%Y-%m-%d %H:%M:%S"),
            "updated_at": self.updated_at.strftime("%Y-%m-%d %H:%M:%S"),
        }


class Room(Base):
    """Monitored rooms and attached IoT sensor node registry."""

    __tablename__ = "rooms"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    room_id: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    ap_id: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    ip_address: Mapped[str] = mapped_column(String(64), nullable=False, default="10.10.2.100")
    snmp_community: Mapped[str] = mapped_column(String(64), nullable=False, default="DHT22-CO2-LUX")
    connection_status: Mapped[str] = mapped_column(String(20), nullable=False, default="ONLINE")
    poll_ok: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    last_poll_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now_local_naive, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=now_local_naive, onupdate=now_local_naive, nullable=False
    )

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "room_id": self.room_id,
            "ap_id": self.ap_id,
            "ip_address": self.ip_address,
            "snmp_community": self.snmp_community,
            "connection_status": self.connection_status,
            "poll_ok": self.poll_ok,
            "last_poll_at": self.last_poll_at.strftime("%Y-%m-%d %H:%M:%S")
            if self.last_poll_at
            else None,
            "created_at": self.created_at.strftime("%Y-%m-%d %H:%M:%S"),
            "updated_at": self.updated_at.strftime("%Y-%m-%d %H:%M:%S"),
        }


class SensorReading(Base):
    """Environmental sensor readings and ML binary occupancy prediction."""

    __tablename__ = "sensor_readings"
    __table_args__ = (
        Index("idx_sensor_room_recorded", "room_id", "recorded_at"),
        Index("idx_sensor_recorded", "recorded_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    room_id: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    temperature: Mapped[float] = mapped_column(Double, nullable=False)
    humidity: Mapped[float] = mapped_column(Double, nullable=False)
    light: Mapped[float] = mapped_column(Double, nullable=False)
    co2: Mapped[float] = mapped_column(Double, nullable=False)
    humidity_ratio: Mapped[float] = mapped_column(Double, nullable=False)
    occupancy: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    confidence: Mapped[float] = mapped_column(Double, nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(DateTime, default=now_local_naive, nullable=False)

    def to_dict(self) -> dict[str, Any]:
        is_occupied = int(self.occupancy) == 1
        return {
            "id": self.id,
            "room_id": self.room_id,
            "temperature": round(float(self.temperature), 4),
            "humidity": round(float(self.humidity), 4),
            "light": round(float(self.light), 4),
            "co2": round(float(self.co2), 4),
            "humidity_ratio": round(float(self.humidity_ratio), 6),
            "occupancy": int(self.occupancy),
            "level": "OCCUPIED" if is_occupied else "EMPTY",
            "status_label": "Ada Orang" if is_occupied else "Tidak Ada Orang",
            "confidence": round(float(self.confidence), 2),
            "ts": self.recorded_at.strftime("%Y-%m-%d %H:%M:%S"),
        }


class ModelMetadata(Base):
    """Persisted metadata and benchmark metrics for the active ML model."""

    __tablename__ = "model_metadata"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    model_name: Mapped[str] = mapped_column(String(120), nullable=False)
    version: Mapped[str] = mapped_column(String(40), nullable=False)
    deployed_at: Mapped[str] = mapped_column(String(64), nullable=False)
    accuracy: Mapped[float] = mapped_column(Double, nullable=False)
    precision_macro: Mapped[float] = mapped_column(Double, nullable=False)
    recall_macro: Mapped[float] = mapped_column(Double, nullable=False)
    f1_macro: Mapped[float] = mapped_column(Double, nullable=False)
    specificity: Mapped[float] = mapped_column(Double, nullable=False)
    mae: Mapped[float] = mapped_column(Double, nullable=False)
    rmse: Mapped[float] = mapped_column(Double, nullable=False)
    confusion_matrix_json: Mapped[str] = mapped_column(Text, nullable=False)
    comparison_json: Mapped[str] = mapped_column(Text, nullable=False)
    feature_correlations_json: Mapped[str] = mapped_column(Text, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now_local_naive, nullable=False)


def create_db_engine(db_url: str | None = None):
    """Create SQLAlchemy engine tuned for MySQL or SQLite test mode."""
    url = db_url or get_database_url()
    if url.startswith("sqlite"):
        return create_engine(
            url,
            connect_args={"check_same_thread": False},
            future=True,
        )
    return create_engine(
        url,
        pool_pre_ping=True,
        pool_recycle=1800,
        pool_size=5,
        max_overflow=10,
        future=True,
    )


def create_session_factory(engine) -> sessionmaker[Session]:
    """Create bound session factory."""
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
