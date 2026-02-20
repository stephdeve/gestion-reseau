from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from enum import Enum


class DeviceTypeEnum(str, Enum):
    COMPUTER = "COMPUTER"
    SMARTPHONE = "SMARTPHONE"
    TABLET = "TABLET"
    IOT = "IOT"
    OTHER = "OTHER"


class AccessTypeEnum(str, Enum):
    WIRED = "WIRED"
    WIFI = "WIFI"
    VPN = "VPN"


# ─── Device Schemas ───────────────────────────────────────────────────────────

class DeviceCreate(BaseModel):
    name: str
    mac_address: str
    ip_address: Optional[str] = None
    type: Optional[DeviceTypeEnum] = DeviceTypeEnum.OTHER
    user_id: Optional[int] = None  # pour admin; sinon déduit du token


class DeviceUpdate(BaseModel):
    name: Optional[str] = None
    ip_address: Optional[str] = None
    type: Optional[DeviceTypeEnum] = None
    is_active: Optional[bool] = None


class DeviceOut(BaseModel):
    id: int
    name: str
    mac_address: str
    ip_address: Optional[str] = None
    type: Optional[DeviceTypeEnum] = None
    is_active: bool
    last_seen: Optional[datetime] = None
    user_id: int
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# ─── NetworkAccess Schemas ────────────────────────────────────────────────────

class NetworkAccessOut(BaseModel):
    id: int
    user_id: int
    device_id: Optional[int] = None
    start_time: datetime
    end_time: Optional[datetime] = None
    duration_seconds: Optional[int] = None
    ip_address: Optional[str] = None
    mac_address: Optional[str] = None
    access_type: Optional[AccessTypeEnum] = None
    data_usage_bytes: Optional[int] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class NetworkStatisticsOut(BaseModel):
    total_users: int
    active_sessions: int
    total_devices: int
    total_data_usage_mb: int
    online_devices: int


# ─── Mikrotik Schemas ─────────────────────────────────────────────────────────

class RouterStatusOut(BaseModel):
    connected: bool
    system: Optional[dict] = None
    interfaces: Optional[List[dict]] = None
    connected_devices: Optional[int] = None
    error: Optional[str] = None
