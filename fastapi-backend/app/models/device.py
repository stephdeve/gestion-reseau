from sqlalchemy import Column, String, Boolean, DateTime, ForeignKey, Enum as SAEnum, BigInteger
from sqlalchemy.orm import relationship
from datetime import datetime
import enum
from .base import Base, TimestampMixin
from sqlalchemy.dialects.mysql import VARCHAR


class DeviceType(str, enum.Enum):
    COMPUTER = "COMPUTER"
    SMARTPHONE = "SMARTPHONE"
    TABLET = "TABLET"
    IOT = "IOT"
    OTHER = "OTHER"


class Device(Base, TimestampMixin):
    __tablename__ = "devices"

    id = Column(BigInteger, primary_key=True, autoincrement=True)
    name = Column(String(255), nullable=False)
    mac_address = Column(String(17), nullable=False, unique=True)
    ip_address = Column(String(45), nullable=True)
    type = Column(SAEnum(DeviceType), nullable=True, default=DeviceType.OTHER)
    is_active = Column(Boolean, default=True, nullable=False)
    last_seen = Column(DateTime, nullable=True)

    user_id = Column(VARCHAR(50, collation="utf8mb4_unicode_ci"), ForeignKey("users.id"), nullable=False)
    user = relationship("User", back_populates="devices")
    network_accesses = relationship("NetworkAccess", back_populates="device", cascade="all, delete-orphan")
