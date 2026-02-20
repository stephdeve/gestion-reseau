import uuid
from enum import Enum as PyEnum

from sqlalchemy import Column, String, Text, Enum, Boolean
from sqlalchemy.dialects.mysql import VARCHAR

from .base import Base, TimestampMixin

UUID_LEN = 50


class AlertSeverity(PyEnum):
    INFO = "info"
    WARNING = "warning"
    CRITICAL = "critical"


class AlertType(PyEnum):
    ROUTER_DOWN = "router_down"
    CPU_HIGH = "cpu_high"
    INTRUSION = "intrusion"


class Alert(Base, TimestampMixin):
    __tablename__ = "alerts"

    id = Column(VARCHAR(UUID_LEN, collation="utf8mb4_unicode_ci"), primary_key=True, default=lambda: str(uuid.uuid4()))
    router_id = Column(String(50), nullable=True)
    alert_type = Column(Enum(AlertType), nullable=False)
    severity = Column(Enum(AlertSeverity), nullable=False, default=AlertSeverity.WARNING)
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    acknowledged = Column(Boolean, default=False, nullable=False)
