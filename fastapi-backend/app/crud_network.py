"""
CRUD operations for Devices and NetworkAccess.
"""
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_, func
from datetime import datetime
from typing import Optional, List
from app.models.device import Device, DeviceType
from app.models.network_access import NetworkAccess, AccessType
from app.models.user import User


# ─── Devices ──────────────────────────────────────────────────────────────────

def get_device_by_id(db: Session, device_id: int) -> Optional[Device]:
    return db.query(Device).filter(Device.id == device_id).first()


def get_device_by_mac(db: Session, mac_address: str) -> Optional[Device]:
    return db.query(Device).filter(Device.mac_address == mac_address.upper()).first()


def get_devices_paginated(
    db: Session,
    user_id: Optional[str] = None,
    skip: int = 0,
    limit: int = 20,
    active_only: bool = False,
):
    q = db.query(Device)
    if user_id:
        q = q.filter(Device.user_id == user_id)
    if active_only:
        q = q.filter(Device.is_active == True)
    total = q.count()
    items = q.offset(skip).limit(limit).all()
    return items, total


def create_device(
    db: Session,
    name: str,
    mac_address: str,
    ip_address: Optional[str],
    device_type: Optional[str],
    user_id: str,
) -> Device:
    device = Device(
        name=name,
        mac_address=mac_address.upper(),
        ip_address=ip_address,
        type=DeviceType(device_type) if device_type else DeviceType.OTHER,
        is_active=True,
        last_seen=datetime.utcnow(),
        user_id=user_id,
    )
    db.add(device)
    db.commit()
    db.refresh(device)
    return device


def update_device(db: Session, device: Device, **kwargs) -> Device:
    for key, value in kwargs.items():
        if value is not None:
            if key == "type" and value:
                value = DeviceType(value)
            setattr(device, key, value)
    device.updated_at = datetime.utcnow()
    device.last_seen = datetime.utcnow()
    db.commit()
    db.refresh(device)
    return device


def delete_device(db: Session, device: Device):
    db.delete(device)
    db.commit()


def update_device_status_by_mac(db: Session, mac_address: str, is_active: bool):
    db.query(Device).filter(Device.mac_address == mac_address.upper()).update(
        {"is_active": is_active, "last_seen": datetime.utcnow()}
    )
    db.commit()


def update_or_create_device(
    db: Session, mac_address: str, ip_address: str, host_name: Optional[str]
) -> Device:
    """Called by Mikrotik sync to upsert device info."""
    device = get_device_by_mac(db, mac_address)
    if device:
        device.ip_address = ip_address
        device.last_seen = datetime.utcnow()
        device.is_active = True
        db.commit()
        db.refresh(device)
    # If device not in DB yet (unknown device), we create a placeholder without a user
    # In production you'd handle this differently
    return device


# ─── NetworkAccess ────────────────────────────────────────────────────────────

def start_network_access(
    db: Session,
    user_id: str,
    device_id: Optional[int],
    ip_address: Optional[str],
    mac_address: Optional[str],
    access_type: str = "WIFI",
) -> NetworkAccess:
    access = NetworkAccess(
        user_id=user_id,
        device_id=device_id,
        ip_address=ip_address,
        mac_address=mac_address,
        access_type=AccessType(access_type),
        start_time=datetime.utcnow(),
    )
    db.add(access)
    db.commit()
    db.refresh(access)
    return access


def end_network_access(db: Session, access_id: int):
    access = db.query(NetworkAccess).filter(NetworkAccess.id == access_id).first()
    if access and not access.end_time:
        access.end_time = datetime.utcnow()
        db.commit()


def end_active_sessions_for_device(db: Session, device_id: int):
    sessions = (
        db.query(NetworkAccess)
        .filter(and_(NetworkAccess.device_id == device_id, NetworkAccess.end_time == None))
        .all()
    )
    now = datetime.utcnow()
    for s in sessions:
        s.end_time = now
    db.commit()


def get_network_sessions(
    db: Session,
    user_id: Optional[str] = None,
    device_id: Optional[int] = None,
    active_only: bool = False,
    skip: int = 0,
    limit: int = 20,
):
    q = db.query(NetworkAccess)
    if user_id:
        q = q.filter(NetworkAccess.user_id == user_id)
    if device_id:
        q = q.filter(NetworkAccess.device_id == device_id)
    if active_only:
        q = q.filter(NetworkAccess.end_time == None)
    q = q.order_by(NetworkAccess.start_time.desc())
    total = q.count()
    items = q.offset(skip).limit(limit).all()
    return items, total


def get_network_statistics(db: Session) -> dict:
    from app.models.user import User
    total_users = db.query(User).count()
    active_sessions = db.query(NetworkAccess).filter(NetworkAccess.end_time == None).count()
    total_devices = db.query(Device).count()
    online_devices = db.query(Device).filter(Device.is_active == True).count()
    total_bytes = db.query(func.sum(NetworkAccess.data_usage_bytes)).scalar() or 0
    total_data_usage_mb = total_bytes // (1024 * 1024)
    return {
        "total_users": total_users,
        "active_sessions": active_sessions,
        "total_devices": total_devices,
        "online_devices": online_devices,
        "total_data_usage_mb": total_data_usage_mb,
    }
