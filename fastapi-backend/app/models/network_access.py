from sqlalchemy import Column, String, DateTime, ForeignKey, Enum as SAEnum, BigInteger
from sqlalchemy.orm import relationship
from datetime import datetime
import enum
from .base import Base
from sqlalchemy.dialects.mysql import VARCHAR


class AccessType(str, enum.Enum):
    WIRED = "WIRED"
    WIFI = "WIFI"
    VPN = "VPN"


class NetworkAccess(Base):
    __tablename__ = "network_accesses"

    id = Column(BigInteger, primary_key=True, autoincrement=True)
    user_id = Column(VARCHAR(50, collation="utf8mb4_unicode_ci"), ForeignKey("users.id"), nullable=False)
    device_id = Column(BigInteger, ForeignKey("devices.id"), nullable=True)
    start_time = Column(DateTime, nullable=False, default=datetime.utcnow)
    end_time = Column(DateTime, nullable=True)
    ip_address = Column(String(45), nullable=True)
    mac_address = Column(String(17), nullable=True)
    access_type = Column(SAEnum(AccessType), default=AccessType.WIFI)
    data_usage_bytes = Column(BigInteger, nullable=True, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="network_accesses")
    device = relationship("Device", back_populates="network_accesses")
