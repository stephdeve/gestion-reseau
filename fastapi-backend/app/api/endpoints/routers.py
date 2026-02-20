from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
import app.crud_router as crud_router

router = APIRouter()


def _require_admin(user: User):
    role = getattr(user, "role", None)
    if role not in ("ROLE_ADMIN", "ROLE_NETWORK_ADMIN"):
        raise HTTPException(status_code=403, detail="Accès réservé aux administrateurs réseau")


class RouterCreate(BaseModel):
    name: str
    host: str
    port: int = 8728
    use_ssl: bool = False
    username: str
    password: str | None = None
    is_active: bool = False


class RouterPublic(BaseModel):
    id: int
    name: str
    host: str
    port: int
    use_ssl: bool
    username: str
    is_active: bool


def _to_public(r) -> dict:
    return {
        "id": r.id,
        "name": r.name,
        "host": r.host,
        "port": r.port,
        "use_ssl": r.use_ssl,
        "username": r.username,
        "is_active": r.is_active,
    }


@router.get("/", summary="Lister les routeurs")
def list_routers(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    routers = crud_router.list_routers(db)
    return {"success": True, "data": {"items": [_to_public(r) for r in routers]}}


@router.post("/", summary="Créer un routeur")
def create_router(
    body: RouterCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    router = crud_router.create_router(
        db,
        name=body.name,
        host=body.host,
        port=body.port,
        use_ssl=body.use_ssl,
        username=body.username,
        password=body.password,
        is_active=body.is_active,
    )
    return {"success": True, "data": {"router": _to_public(router)}}


@router.post("/{router_id}/activate", summary="Définir le routeur actif")
def activate_router(
    router_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    router = crud_router.set_active_router(db, router_id)
    if not router:
        raise HTTPException(status_code=404, detail="Routeur introuvable")
    return {"success": True, "data": {"router": _to_public(router)}}


@router.delete("/{router_id}", summary="Supprimer un routeur")
def delete_router(
    router_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    ok = crud_router.delete_router(db, router_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Routeur introuvable")
    return {"success": True}
