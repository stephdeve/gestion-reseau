from fastapi import APIRouter, Depends, HTTPException, Query, BackgroundTasks
from sqlalchemy.orm import Session
from app.dependencies import get_current_user
from app.database import get_db
from app.models.user import User
import app.crud_network as crud_net

router = APIRouter()


def _get_mikrotik():
    """Lazy-import to avoid startup crash if library not installed."""
    from app.mikrotik_service import MikrotikService
    import os
    return MikrotikService.get_instance(
        host=os.getenv("MIKROTIK_HOST", "192.168.88.1"),
        port=int(os.getenv("MIKROTIK_PORT", "8728")),
        username=os.getenv("MIKROTIK_USERNAME", "admin"),
        password=os.getenv("MIKROTIK_PASSWORD", ""),
        use_ssl=os.getenv("MIKROTIK_USE_SSL", "false").lower() == "true",
    )


def _require_admin(user: User):
    role = getattr(user, "role", None)
    if role not in ("ROLE_ADMIN", "ROLE_NETWORK_ADMIN"):
        raise HTTPException(status_code=403, detail="Accès réservé aux administrateurs réseau")


@router.get("/status", summary="État du routeur MikroTik")
def get_router_status(
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user)
    try:
        svc = _get_mikrotik()
        status = svc.get_router_status()
        return {"success": True, "data": status}
    except Exception as e:
        return {"success": False, "data": {"connected": False, "error": str(e)}}


@router.get("/interfaces", summary="Interfaces réseau du routeur")
def get_interfaces(
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user)
    svc = _get_mikrotik()
    return {"success": True, "data": svc.get_interfaces()}


@router.get("/dhcp-leases", summary="Baux DHCP actifs")
def get_dhcp_leases(
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user)
    svc = _get_mikrotik()
    return {"success": True, "data": svc.get_dhcp_leases()}


@router.get("/active-connections", summary="Connexions actives")
def get_active_connections(
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user)
    svc = _get_mikrotik()
    return {"success": True, "data": svc.get_active_connections()}


@router.get("/wireless-clients", summary="Clients Wi-Fi connectés")
def get_wireless_clients(
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user)
    svc = _get_mikrotik()
    return {"success": True, "data": svc.get_wireless_clients()}


@router.post("/dhcp-lease/block", summary="Bloquer un appareil par adresse MAC")
def block_device_mac(
    mac_address: str = Query(..., description="Adresse MAC de l'appareil à bloquer"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    try:
        svc = _get_mikrotik()
        svc.block_device(mac_address)
        crud_net.update_device_status_by_mac(db, mac_address, False)
        return {"success": True, "message": f"Appareil {mac_address} bloqué"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/dhcp-lease/unblock", summary="Débloquer un appareil par adresse MAC")
def unblock_device_mac(
    mac_address: str = Query(..., description="Adresse MAC de l'appareil à débloquer"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    try:
        svc = _get_mikrotik()
        svc.unblock_device(mac_address)
        crud_net.update_device_status_by_mac(db, mac_address, True)
        return {"success": True, "message": f"Appareil {mac_address} débloqué"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/firewall/block-ip", summary="Bloquer une adresse IP")
def block_ip(
    ip_address: str = Query(...),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user)
    try:
        svc = _get_mikrotik()
        svc.block_ip(ip_address)
        return {"success": True, "message": f"IP {ip_address} bloquée"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/firewall/unblock-ip", summary="Débloquer une adresse IP")
def unblock_ip(
    ip_address: str = Query(...),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user)
    try:
        svc = _get_mikrotik()
        svc.unblock_ip(ip_address)
        return {"success": True, "message": f"IP {ip_address} débloquée"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/wireless/enable", summary="Activer le Wi-Fi")
def enable_wifi(
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user)
    svc = _get_mikrotik()
    svc.enable_wireless()
    return {"success": True}


@router.post("/wireless/disable", summary="Désactiver le Wi-Fi")
def disable_wifi(
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user)
    svc = _get_mikrotik()
    svc.disable_wireless()
    return {"success": True}


@router.post("/restart", summary="Redémarrer le routeur (Admin uniquement)")
def restart_router(
    current_user: User = Depends(get_current_user),
):
    role = getattr(current_user, "role", None)
    if role != "ROLE_ADMIN":
        raise HTTPException(status_code=403, detail="Réservé aux super-administrateurs")
    svc = _get_mikrotik()
    svc.restart_router()
    return {"success": True, "message": "Redémarrage en cours..."}


@router.post("/sync-devices", summary="Synchroniser les appareils depuis le routeur")
def sync_devices(
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    def do_sync():
        svc = _get_mikrotik()
        svc.sync_devices_to_db(db)
    background_tasks.add_task(do_sync)
    return {"success": True, "message": "Synchronisation lancée en arrière-plan"}
