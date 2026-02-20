from typing import List, Optional

from sqlalchemy.orm import Session

from .models import RouterConfig


def list_routers(db: Session) -> List[RouterConfig]:
    return db.query(RouterConfig).order_by(RouterConfig.id.asc()).all()


def get_router(db: Session, router_id: int) -> Optional[RouterConfig]:
    return db.query(RouterConfig).filter(RouterConfig.id == router_id).first()


def get_active_router(db: Session) -> Optional[RouterConfig]:
    return db.query(RouterConfig).filter(RouterConfig.is_active.is_(True)).order_by(RouterConfig.id.asc()).first()


def create_router(
    db: Session,
    *,
    name: str,
    host: str,
    port: int,
    use_ssl: bool,
    username: str,
    password: str | None,
    is_active: bool = False,
) -> RouterConfig:
    if is_active:
        db.query(RouterConfig).update({RouterConfig.is_active: False})

    router = RouterConfig(
        name=name,
        host=host,
        port=port,
        use_ssl=use_ssl,
        username=username,
        password=password,
        is_active=is_active,
    )
    db.add(router)
    db.commit()
    db.refresh(router)
    return router


def set_active_router(db: Session, router_id: int) -> Optional[RouterConfig]:
    router = get_router(db, router_id)
    if not router:
        return None
    db.query(RouterConfig).update({RouterConfig.is_active: False})
    router.is_active = True
    db.commit()
    db.refresh(router)
    return router


def delete_router(db: Session, router_id: int) -> bool:
    router = get_router(db, router_id)
    if not router:
        return False
    db.delete(router)
    db.commit()
    return True
