from fastapi import APIRouter, Depends, HTTPException, Query, BackgroundTasks
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.dependencies import get_current_user
from app.database import get_db
from app.models.user import User
import app.crud_network as crud_net
import app.crud_router as crud_router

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


def _get_mikrotik_for_router(db: Session, router_id: int | None):
    from app.mikrotik_service import MikrotikService
    if router_id is not None:
        rc = crud_router.get_router(db, router_id)
        if not rc:
            raise HTTPException(status_code=404, detail="Routeur introuvable")
        return MikrotikService.from_config(
            host=rc.host,
            port=rc.port,
            username=rc.username,
            password=rc.password or "",
            use_ssl=bool(rc.use_ssl),
        )

    active = crud_router.get_active_router(db)
    if active:
        return MikrotikService.from_config(
            host=active.host,
            port=active.port,
            username=active.username,
            password=active.password or "",
            use_ssl=bool(active.use_ssl),
        )

    # fallback to env-based singleton
    return _get_mikrotik()


def _require_admin(user: User):
    role = getattr(user, "role", None)
    if role not in ("ROLE_ADMIN", "ROLE_NETWORK_ADMIN"):
        raise HTTPException(status_code=403, detail="Accès réservé aux administrateurs réseau")


class AccessUserCreate(BaseModel):
    user_type: str  # hotspot | pppoe
    username: str
    password: str
    profile: str = "default"
    quota_mb: int | None = None
    duration: str | None = None


class AccessUserUpdateQuota(BaseModel):
    user_type: str
    username: str
    quota_mb: int | None = None


class AccessUserUpdateDuration(BaseModel):
    user_type: str
    username: str
    duration: str | None = None


class MonitoringSnapshotRequest(BaseModel):
    wan_interface: str | None = None


class InterfaceSetStateRequest(BaseModel):
    interface: str
    enabled: bool


class InterfaceSetCommentRequest(BaseModel):
    interface: str
    comment: str | None = None


class IpAddressAddRequest(BaseModel):
    address: str
    interface: str
    comment: str | None = None


class IpAddressDeleteRequest(BaseModel):
    address_id: str | None = None
    address: str | None = None


class DhcpReserveRequest(BaseModel):
    mac_address: str
    address: str | None = None
    server: str | None = None
    comment: str | None = None


class FirewallRuleAddRequest(BaseModel):
    chain: str
    action: str
    protocol: str | None = None
    src_address: str | None = None
    dst_address: str | None = None
    src_port: str | None = None
    dst_port: str | None = None
    in_interface: str | None = None
    out_interface: str | None = None
    src_mac_address: str | None = None
    comment: str | None = None
    disabled: bool = False


class FirewallRuleSetEnabledRequest(BaseModel):
    rule_id: str
    enabled: bool


class FirewallRuleMoveRequest(BaseModel):
    rule_id: str
    destination: str


class SimpleQueueAddRequest(BaseModel):
    name: str
    target: str
    max_limit_up: str
    max_limit_down: str
    comment: str | None = None
    disabled: bool = False


class SimpleQueueUpdateRequest(BaseModel):
    queue_id: str
    name: str | None = None
    target: str | None = None
    max_limit_up: str | None = None
    max_limit_down: str | None = None
    comment: str | None = None
    disabled: bool | None = None


@router.get("/logs", summary="Afficher les logs système MikroTik")
def get_logs(
    log_type: str | None = Query(None, description="system | firewall | auth | error | all"),
    limit: int = Query(200, ge=1, le=1000),
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)

    topics_any: list[str] | None
    if not log_type or log_type == "all":
        topics_any = None
    elif log_type == "system":
        topics_any = ["system"]
    elif log_type == "firewall":
        topics_any = ["firewall"]
    elif log_type == "auth":
        topics_any = ["account", "login", "auth"]
    elif log_type == "error":
        topics_any = ["error", "critical", "warning"]
    else:
        raise HTTPException(status_code=400, detail="log_type invalide")

    items = svc.list_logs(topics_any=topics_any, limit=limit)
    return {"success": True, "data": {"items": items}}


@router.get("/qos/simple-queues", summary="Voir les limitations de bande passante (Simple Queues)")
def list_simple_queues(
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    items = svc.list_simple_queues()
    return {"success": True, "data": {"items": items}}


@router.post("/qos/simple-queues", summary="Ajouter une limitation QoS (Simple Queue)")
def add_simple_queue(
    body: SimpleQueueAddRequest,
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    max_limit = f"{body.max_limit_up}/{body.max_limit_down}"
    svc.add_simple_queue(
        name=body.name,
        target=body.target,
        max_limit=max_limit,
        comment=body.comment,
        disabled=body.disabled,
    )
    return {"success": True}


@router.post("/qos/simple-queues/update", summary="Modifier une limitation QoS (upload/download + IP)")
def update_simple_queue(
    body: SimpleQueueUpdateRequest,
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    max_limit = None
    if body.max_limit_up is not None or body.max_limit_down is not None:
        if body.max_limit_up is None or body.max_limit_down is None:
            raise HTTPException(status_code=400, detail="max_limit_up et max_limit_down doivent être fournis ensemble")
        max_limit = f"{body.max_limit_up}/{body.max_limit_down}"
    svc.update_simple_queue(
        queue_id=body.queue_id,
        name=body.name,
        target=body.target,
        max_limit=max_limit,
        comment=body.comment,
        disabled=body.disabled,
    )
    return {"success": True}


@router.get("/status", summary="État du routeur MikroTik")
def get_router_status(
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None, description="ID routeur (optionnel)"),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    try:
        svc = _get_mikrotik_for_router(db, router_id)
        status = svc.get_router_status()
        return {"success": True, "data": status}
    except Exception as e:
        return {"success": False, "data": {"connected": False, "error": str(e)}}


@router.get("/test-connection", summary="Tester la connexion au routeur MikroTik")
def test_connection(
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None, description="ID routeur (optionnel)"),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    return {"success": True, "data": svc.test_connection()}


@router.get("/monitoring/snapshot", summary="Snapshot supervision temps réel (CPU/RAM/traffic/WAN/interfaces/temp)")
def monitoring_snapshot(
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    wan_interface: str | None = Query(None, description="Interface WAN à monitorer (optionnel)"),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    return {"success": True, "data": svc.get_monitoring_snapshot(wan_interface=wan_interface)}


@router.get("/monitoring/traffic", summary="Trafic entrant/sortant sur une interface")
def monitoring_traffic(
    interface: str = Query(..., description="Nom de l'interface (ex: ether1)"),
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    return {"success": True, "data": svc.get_interface_traffic(interface)}


@router.get("/ip/addresses", summary="Lister les IP configurées")
def list_ip_addresses(
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    return {"success": True, "data": {"items": svc.list_ip_addresses()}}


@router.post("/ip/addresses", summary="Ajouter une IP")
def add_ip_address(
    body: IpAddressAddRequest,
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    svc.add_ip_address(address=body.address, interface=body.interface, comment=body.comment)
    return {"success": True}


@router.delete("/ip/addresses", summary="Supprimer une IP")
def delete_ip_address(
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    address_id: str | None = Query(None),
    address: str | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    deleted = svc.remove_ip_address(address_id=address_id, address=address)
    return {"success": True, "data": {"deleted": deleted}}


@router.get("/ip/public-wan", summary="Voir IP publique WAN")
def get_public_wan_ip(
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    return {"success": True, "data": {"public_ip": svc.get_public_wan_ip()}}


@router.get("/ip/subnets", summary="Voir sous-réseaux configurés")
def list_subnets(
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    return {"success": True, "data": {"items": svc.list_configured_subnets()}}


@router.get("/dhcp/pools", summary="Voir pool DHCP")
def dhcp_pools(
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    return {"success": True, "data": {"items": svc.list_dhcp_pools(), "networks": svc.list_dhcp_networks()}}


@router.get("/dhcp/leases", summary="Lister les clients connectés DHCP")
def dhcp_leases(
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    return {"success": True, "data": {"items": svc.list_dhcp_leases()}}


@router.post("/dhcp/reserve", summary="Réserver une IP (bail statique)")
def dhcp_reserve(
    body: DhcpReserveRequest,
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    if body.address:
        svc.reserve_ip_static(mac_address=body.mac_address, address=body.address, server=body.server, comment=body.comment)
        return {"success": True, "data": {"mode": "static"}}
    ok = svc.reserve_ip_from_lease(mac_address=body.mac_address)
    if not ok:
        raise HTTPException(status_code=404, detail="Bail introuvable pour cette MAC")
    return {"success": True, "data": {"mode": "make-static"}}


@router.post("/dhcp/block", summary="Bloquer un appareil (MAC)")
def dhcp_block(
    mac_address: str = Query(...),
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    svc.block_device_dhcp(mac_address=mac_address)
    return {"success": True}


@router.get("/firewall/rules", summary="Voir les règles firewall existantes")
def firewall_list(
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    return {"success": True, "data": {"items": svc.list_firewall_rules()}}


@router.post("/firewall/rules", summary="Ajouter une règle firewall")
def firewall_add(
    body: FirewallRuleAddRequest,
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    rule = {
        "chain": body.chain,
        "action": body.action,
        "protocol": body.protocol,
        "src-address": body.src_address,
        "dst-address": body.dst_address,
        "src-port": body.src_port,
        "dst-port": body.dst_port,
        "in-interface": body.in_interface,
        "out-interface": body.out_interface,
        "src-mac-address": body.src_mac_address,
        "comment": body.comment,
        "disabled": "true" if body.disabled else "false",
    }
    rule = {k: v for k, v in rule.items() if v is not None and v != ""}
    svc.add_firewall_rule(rule)
    return {"success": True}


@router.delete("/firewall/rules", summary="Supprimer une règle firewall")
def firewall_delete(
    rule_id: str = Query(...),
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    svc.delete_firewall_rule(rule_id)
    return {"success": True}


@router.post("/firewall/rules/enabled", summary="Activer / désactiver une règle")
def firewall_set_enabled(
    body: FirewallRuleSetEnabledRequest,
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    svc.set_firewall_rule_enabled(body.rule_id, body.enabled)
    return {"success": True}


@router.post("/firewall/rules/move", summary="Réordonner les règles")
def firewall_move(
    body: FirewallRuleMoveRequest,
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    svc.move_firewall_rule(body.rule_id, body.destination)
    return {"success": True}


@router.get("/monitoring/interfaces", summary="Interfaces actives/inactives")
def monitoring_interfaces(
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    items = svc.get_interfaces_state()
    active = [i for i in items if str(i.get("running")).lower() == "true" and str(i.get("disabled")).lower() != "true"]
    inactive = [i for i in items if i not in active]
    return {"success": True, "data": {"active": active, "inactive": inactive, "total": len(items)}}


@router.get("/monitoring/wan", summary="Statut WAN")
def monitoring_wan(
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    return {"success": True, "data": svc.get_wan_status()}


@router.get("/interfaces/managed", summary="Lister interfaces (avec erreurs RX/TX si dispo)")
def list_managed_interfaces(
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    base = svc.get_interfaces_state()
    eth = svc.get_ethernet_stats() or []
    eth_by_name = {e.get("name"): e for e in eth}
    out = []
    for i in base:
        name = i.get("name")
        e = eth_by_name.get(name) or {}
        out.append({
            **i,
            "rx-errors": e.get("rx-errors"),
            "tx-errors": e.get("tx-errors"),
            "rx-drops": e.get("rx-drops"),
            "tx-drops": e.get("tx-drops"),
        })
    return {"success": True, "data": {"items": out}}


@router.post("/interfaces/state", summary="Activer / Désactiver une interface")
def set_interface_state(
    body: InterfaceSetStateRequest,
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    svc.set_interface_enabled(body.interface, body.enabled)
    return {"success": True}


@router.post("/interfaces/comment", summary="Modifier description/commentaire d'une interface")
def set_interface_comment(
    body: InterfaceSetCommentRequest,
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    svc.set_interface_comment(body.interface, body.comment)
    return {"success": True}


@router.get("/interfaces/traffic", summary="Voir débit en temps réel sur une interface")
def interface_traffic(
    interface: str = Query(...),
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    return {"success": True, "data": svc.get_interface_traffic(interface)}


@router.get("/interfaces", summary="Interfaces réseau du routeur")
def get_interfaces(
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    return {"success": True, "data": svc.get_interfaces()}


@router.get("/dhcp-leases", summary="Baux DHCP actifs")
def get_dhcp_leases(
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    return {"success": True, "data": svc.get_dhcp_leases()}


@router.get("/active-connections", summary="Connexions actives")
def get_active_connections(
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    return {"success": True, "data": svc.get_active_connections()}


@router.get("/wireless-clients", summary="Clients Wi-Fi connectés")
def get_wireless_clients(
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    return {"success": True, "data": svc.get_wireless_clients()}


@router.post("/dhcp-lease/block", summary="Bloquer un appareil par adresse MAC")
def block_device_mac(
    mac_address: str = Query(..., description="Adresse MAC de l'appareil à bloquer"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    router_id: int | None = Query(None),
):
    _require_admin(current_user)
    try:
        svc = _get_mikrotik_for_router(db, router_id)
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
    router_id: int | None = Query(None),
):
    _require_admin(current_user)
    try:
        svc = _get_mikrotik_for_router(db, router_id)
        svc.unblock_device(mac_address)
        crud_net.update_device_status_by_mac(db, mac_address, True)
        return {"success": True, "message": f"Appareil {mac_address} débloqué"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/firewall/block-ip", summary="Bloquer une adresse IP")
def block_ip(
    ip_address: str = Query(...),
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    try:
        svc = _get_mikrotik_for_router(db, router_id)
        svc.block_ip(ip_address)
        return {"success": True, "message": f"IP {ip_address} bloquée"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/firewall/unblock-ip", summary="Débloquer une adresse IP")
def unblock_ip(
    ip_address: str = Query(...),
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    try:
        svc = _get_mikrotik_for_router(db, router_id)
        svc.unblock_ip(ip_address)
        return {"success": True, "message": f"IP {ip_address} débloquée"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/wireless/enable", summary="Activer le Wi-Fi")
def enable_wifi(
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    svc.enable_wireless()
    return {"success": True}


@router.post("/wireless/disable", summary="Désactiver le Wi-Fi")
def disable_wifi(
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    svc.disable_wireless()
    return {"success": True}


@router.post("/restart", summary="Redémarrer le routeur (Admin uniquement)")
def restart_router(
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    role = getattr(current_user, "role", None)
    if role != "ROLE_ADMIN":
        raise HTTPException(status_code=403, detail="Réservé aux super-administrateurs")
    svc = _get_mikrotik_for_router(db, router_id)
    svc.restart_router()
    return {"success": True, "message": "Redémarrage en cours..."}


@router.post("/sync-devices", summary="Synchroniser les appareils depuis le routeur")
def sync_devices(
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    router_id: int | None = Query(None),
):
    _require_admin(current_user)
    def do_sync():
        svc = _get_mikrotik_for_router(db, router_id)
        svc.sync_devices_to_db(db)
    background_tasks.add_task(do_sync)
    return {"success": True, "message": "Synchronisation lancée en arrière-plan"}


@router.get("/access-users", summary="Lister les utilisateurs Hotspot / PPPoE")
def list_access_users(
    user_type: str = Query(..., description="hotspot | pppoe"),
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    svc = _get_mikrotik_for_router(db, router_id)
    if user_type not in ("hotspot", "pppoe"):
        raise HTTPException(status_code=400, detail="user_type invalide")
    return {"success": True, "data": svc.list_access_users(user_type)}


@router.post("/access-users", summary="Créer un utilisateur Hotspot / PPPoE")
def create_access_user(
    body: AccessUserCreate,
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    if body.user_type not in ("hotspot", "pppoe"):
        raise HTTPException(status_code=400, detail="user_type invalide")
    svc = _get_mikrotik_for_router(db, router_id)
    quota_bytes = int(body.quota_mb * 1024 * 1024) if body.quota_mb is not None else None
    svc.create_access_user(
        body.user_type,
        username=body.username,
        password=body.password,
        profile=body.profile,
        limit_bytes_total=quota_bytes,
        validity=body.duration,
    )
    return {"success": True}


@router.delete("/access-users", summary="Supprimer un utilisateur Hotspot / PPPoE")
def delete_access_user(
    user_type: str = Query(..., description="hotspot | pppoe"),
    username: str = Query(...),
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    if user_type not in ("hotspot", "pppoe"):
        raise HTTPException(status_code=400, detail="user_type invalide")
    svc = _get_mikrotik_for_router(db, router_id)
    deleted = svc.delete_access_user(user_type, username=username)
    return {"success": True, "data": {"deleted": deleted}}


@router.put("/access-users/quota", summary="Définir quota data (MB)")
def set_quota(
    body: AccessUserUpdateQuota,
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    if body.user_type not in ("hotspot", "pppoe"):
        raise HTTPException(status_code=400, detail="user_type invalide")
    svc = _get_mikrotik_for_router(db, router_id)
    quota_bytes = int(body.quota_mb * 1024 * 1024) if body.quota_mb is not None else None
    svc.set_user_quota_bytes(body.user_type, username=body.username, limit_bytes_total=quota_bytes)
    return {"success": True}


@router.put("/access-users/duration", summary="Définir durée d’accès (limit-uptime)")
def set_duration(
    body: AccessUserUpdateDuration,
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    if body.user_type not in ("hotspot", "pppoe"):
        raise HTTPException(status_code=400, detail="user_type invalide")
    svc = _get_mikrotik_for_router(db, router_id)
    svc.set_user_validity(body.user_type, username=body.username, validity=body.duration)
    return {"success": True}


@router.get("/access-sessions", summary="Voir temps de connexion (sessions actives)")
def list_access_sessions(
    user_type: str = Query(..., description="hotspot | pppoe"),
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    if user_type not in ("hotspot", "pppoe"):
        raise HTTPException(status_code=400, detail="user_type invalide")
    svc = _get_mikrotik_for_router(db, router_id)
    return {"success": True, "data": svc.list_active_sessions(user_type)}


@router.post("/access-sessions/disconnect", summary="Déconnecter un utilisateur")
def disconnect_access_user(
    user_type: str = Query(..., description="hotspot | pppoe"),
    username: str = Query(...),
    current_user: User = Depends(get_current_user),
    router_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)
    if user_type not in ("hotspot", "pppoe"):
        raise HTTPException(status_code=400, detail="user_type invalide")
    svc = _get_mikrotik_for_router(db, router_id)
    disconnected = svc.disconnect_user(user_type, username=username)
    return {"success": True, "data": {"disconnected": disconnected}}
