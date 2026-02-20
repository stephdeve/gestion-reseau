from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from typing import Optional, List
from app.dependencies import get_current_user
from app.database import get_db
from app.models.user import User
import app.crud_network as crud_net
from app.schemas.network import DeviceCreate, DeviceUpdate, DeviceOut

router = APIRouter()


def _to_out(device) -> dict:
    return {
        "id": device.id,
        "name": device.name,
        "mac_address": device.mac_address,
        "ip_address": device.ip_address,
        "type": device.type.value if device.type else None,
        "is_active": device.is_active,
        "last_seen": device.last_seen,
        "user_id": device.user_id,
        "created_at": device.created_at,
        "updated_at": device.updated_at,
    }


@router.get("/", summary="Lister tous les appareils")
def list_devices(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=200),
    active_only: bool = Query(False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Admins see all; normal users see their own
    is_admin = getattr(current_user, "role", None) in ("ROLE_ADMIN", "ROLE_NETWORK_ADMIN")
    user_filter = None if is_admin else current_user.id
    items, total = crud_net.get_devices_paginated(db, user_id=user_filter, skip=skip, limit=limit, active_only=active_only)
    return {
        "success": True,
        "data": {
            "items": [_to_out(d) for d in items],
            "total": total,
            "skip": skip,
            "limit": limit,
        }
    }


@router.get("/my-devices", summary="Mes appareils")
def my_devices(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items, total = crud_net.get_devices_paginated(db, user_id=current_user.id, skip=skip, limit=limit)
    return {
        "success": True,
        "data": {"items": [_to_out(d) for d in items], "total": total}
    }


@router.get("/{device_id}", summary="Détail d'un appareil")
def get_device(
    device_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    device = crud_net.get_device_by_id(db, device_id)
    if not device:
        raise HTTPException(status_code=404, detail="Appareil introuvable")
    is_admin = getattr(current_user, "role", None) in ("ROLE_ADMIN", "ROLE_NETWORK_ADMIN")
    if not is_admin and device.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Accès interdit")
    return {"success": True, "data": _to_out(device)}


@router.post("/", status_code=201, summary="Enregistrer un appareil")
def register_device(
    body: DeviceCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = crud_net.get_device_by_mac(db, body.mac_address)
    if existing:
        raise HTTPException(status_code=409, detail=f"Un appareil avec l'adresse MAC {body.mac_address} est déjà enregistré")

    is_admin = getattr(current_user, "role", None) in ("ROLE_ADMIN", "ROLE_NETWORK_ADMIN")
    target_user_id = body.user_id if (is_admin and body.user_id) else current_user.id

    device = crud_net.create_device(
        db,
        name=body.name,
        mac_address=body.mac_address,
        ip_address=body.ip_address,
        device_type=body.type,
        user_id=target_user_id,
    )
    # Start a network access session
    crud_net.start_network_access(
        db,
        user_id=target_user_id,
        device_id=device.id,
        ip_address=body.ip_address,
        mac_address=body.mac_address,
    )
    return {"success": True, "data": _to_out(device)}


@router.put("/{device_id}", summary="Modifier un appareil")
def update_device(
    device_id: int,
    body: DeviceUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    device = crud_net.get_device_by_id(db, device_id)
    if not device:
        raise HTTPException(status_code=404, detail="Appareil introuvable")
    is_admin = getattr(current_user, "role", None) in ("ROLE_ADMIN", "ROLE_NETWORK_ADMIN")
    if not is_admin and device.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Accès interdit")

    # If deactivating device, end active sessions
    if body.is_active is False:
        crud_net.end_active_sessions_for_device(db, device_id)

    updated = crud_net.update_device(
        db, device,
        name=body.name,
        ip_address=body.ip_address,
        type=body.type,
        is_active=body.is_active,
    )
    return {"success": True, "data": _to_out(updated)}


@router.delete("/{device_id}", summary="Supprimer un appareil")
def delete_device(
    device_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    device = crud_net.get_device_by_id(db, device_id)
    if not device:
        raise HTTPException(status_code=404, detail="Appareil introuvable")
    is_admin = getattr(current_user, "role", None) in ("ROLE_ADMIN", "ROLE_NETWORK_ADMIN")
    if not is_admin and device.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Accès interdit")

    crud_net.end_active_sessions_for_device(db, device_id)
    crud_net.delete_device(db, device)
    return {"success": True}


@router.put("/{device_id}/status", summary="Activer / Désactiver un appareil")
def update_device_status(
    device_id: int,
    active: bool = Query(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    device = crud_net.get_device_by_id(db, device_id)
    if not device:
        raise HTTPException(status_code=404, detail="Appareil introuvable")
    is_admin = getattr(current_user, "role", None) in ("ROLE_ADMIN", "ROLE_NETWORK_ADMIN")
    if not is_admin and device.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Accès interdit")
    if not active:
        crud_net.end_active_sessions_for_device(db, device_id)
    crud_net.update_device(db, device, is_active=active)
    return {"success": True}


@router.get("/by-mac/{mac_address}", summary="Trouver par adresse MAC")
def get_by_mac(
    mac_address: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    device = crud_net.get_device_by_mac(db, mac_address)
    if not device:
        raise HTTPException(status_code=404, detail="Appareil introuvable")
    return {"success": True, "data": _to_out(device)}
