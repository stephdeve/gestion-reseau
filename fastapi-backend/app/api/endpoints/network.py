from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import Optional
from datetime import datetime
from app.dependencies import get_current_user
from app.database import get_db
from app.models.user import User
import app.crud_network as crud_net

router = APIRouter()


def _session_out(s) -> dict:
    from datetime import datetime
    duration = None
    if s.start_time:
        end = s.end_time or datetime.utcnow()
        duration = int((end - s.start_time).total_seconds())
    return {
        "id": s.id,
        "user_id": s.user_id,
        "device_id": s.device_id,
        "start_time": s.start_time,
        "end_time": s.end_time,
        "duration_seconds": duration,
        "ip_address": s.ip_address,
        "mac_address": s.mac_address,
        "access_type": s.access_type.value if s.access_type else None,
        "data_usage_bytes": s.data_usage_bytes or 0,
        "created_at": s.created_at,
    }


def _require_admin(user: User):
    role = getattr(user, "role", None)
    if role not in ("ROLE_ADMIN", "ROLE_NETWORK_ADMIN"):
        raise HTTPException(status_code=403, detail="Accès réservé aux administrateurs réseau")


@router.get("/statistics", summary="Statistiques globales du réseau")
def get_statistics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    stats = crud_net.get_network_statistics(db)
    return {"success": True, "data": stats}


@router.get("/dashboard", summary="Tableau de bord réseau")
def get_dashboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    stats = crud_net.get_network_statistics(db)

    # Active sessions with device info
    sessions, _ = crud_net.get_network_sessions(db, active_only=True, limit=10)
    recent_sessions = [_session_out(s) for s in sessions]

    return {
        "success": True,
        "data": {
            "statistics": stats,
            "recent_active_sessions": recent_sessions,
        }
    }


@router.get("/sessions", summary="Toutes les sessions réseau")
def get_sessions(
    user_id: Optional[str] = Query(None),
    device_id: Optional[int] = Query(None),
    active_only: bool = Query(False),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    items, total = crud_net.get_network_sessions(db, user_id=user_id, device_id=device_id, active_only=active_only, skip=skip, limit=limit)
    return {
        "success": True,
        "data": {"items": [_session_out(s) for s in items], "total": total, "skip": skip, "limit": limit}
    }


@router.get("/sessions/active", summary="Sessions actives")
def get_active_sessions(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    items, total = crud_net.get_network_sessions(db, active_only=True, skip=skip, limit=limit)
    return {
        "success": True,
        "data": {"items": [_session_out(s) for s in items], "total": total}
    }


@router.get("/sessions/user/{user_id}", summary="Sessions d'un utilisateur")
def get_user_sessions(
    user_id: str,
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    is_admin = getattr(current_user, "role", None) in ("ROLE_ADMIN", "ROLE_NETWORK_ADMIN")
    if not is_admin and current_user.id != user_id:
        raise HTTPException(status_code=403, detail="Accès interdit")
    items, total = crud_net.get_network_sessions(db, user_id=user_id, skip=skip, limit=limit)
    return {
        "success": True,
        "data": {"items": [_session_out(s) for s in items], "total": total}
    }


@router.get("/sessions/device/{device_id}", summary="Sessions d'un appareil")
def get_device_sessions(
    device_id: int,
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items, total = crud_net.get_network_sessions(db, device_id=device_id, skip=skip, limit=limit)
    return {
        "success": True,
        "data": {"items": [_session_out(s) for s in items], "total": total}
    }


@router.post("/sessions/{session_id}/end", summary="Terminer une session manuellement")
def end_session(
    session_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    crud_net.end_network_access(db, session_id)
    return {"success": True}
