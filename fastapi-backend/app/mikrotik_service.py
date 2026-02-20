"""
MikroTik router integration service.
Uses the 'routeros-api' library (pure Python, no Java).
Falls back to mock data if connection fails (for dev without a real router).
"""
import logging
from typing import Optional, List, Dict, Any, Literal
from threading import Lock

logger = logging.getLogger(__name__)


class MikrotikService:
    """
    Singleton service to manage a persistent connection to a MikroTik router
    via the RouterOS API (port 8728 plain / 8729 SSL).
    """
    _instance: Optional["MikrotikService"] = None
    _lock = Lock()

    def __init__(self, host: str, port: int, username: str, password: str, use_ssl: bool = False):
        self.host = host
        self.port = port
        self.username = username
        self.password = password
        self.use_ssl = use_ssl
        self._connection = None
        self._connected = False
        self._mock_mode = False  # Falls back to mock when router unreachable

    @classmethod
    def get_instance(cls, host: str = "192.168.88.1", port: int = 8728,
                     username: str = "admin", password: str = "",
                     use_ssl: bool = False) -> "MikrotikService":
        with cls._lock:
            if cls._instance is None:
                cls._instance = cls(host, port, username, password, use_ssl)
                cls._instance._try_connect()
            return cls._instance

    @classmethod
    def from_config(cls, *, host: str, port: int, username: str, password: str = "", use_ssl: bool = False) -> "MikrotikService":
        """Create a non-singleton service instance (used for multi-router support)."""
        svc = cls(host, port, username, password, use_ssl)
        svc._try_connect()
        return svc

    def _try_connect(self):
        """Attempt connection; fall back to mock mode on failure."""
        try:
            import routeros_api
            pool = routeros_api.RouterOsApiPool(
                host=self.host,
                username=self.username,
                password=self.password,
                port=self.port,
                use_ssl=self.use_ssl,
                plaintext_login=True,
            )
            self._connection = pool.get_api()
            self._connected = True
            self._mock_mode = False
            logger.info(f"✅ Connected to MikroTik router at {self.host}:{self.port}")
        except ImportError:
            logger.warning("routeros-api not installed. Running in mock mode.")
            self._mock_mode = True
        except Exception as e:
            logger.warning(f"⚠️  Cannot connect to MikroTik at {self.host}:{self.port}: {e}. Running in mock mode.")
            self._mock_mode = True
            self._connected = False

    def _ensure_connected(self):
        if not self._connected and not self._mock_mode:
            self._try_connect()

    def _execute(self, path: str, params: Optional[dict] = None) -> List[Dict[str, Any]]:
        """Execute a RouterOS API call and return list of dict results."""
        if self._mock_mode:
            return self._mock_response(path)
        self._ensure_connected()
        try:
            resource = self._connection.get_resource(path)
            if params:
                # Some endpoints are better accessed using "call" (e.g. monitor-traffic)
                if params.get("__call"):
                    cmd = params.get("__call")
                    call_params = params.get("params") or {}
                    return list(resource.call(cmd, **call_params))
                return list(resource.get(**params))
            return list(resource.get())
        except Exception as e:
            logger.error(f"MikroTik command error [{path}]: {e}")
            self._connected = False
            return self._mock_response(path)

    def _mock_response(self, path: str) -> List[Dict[str, Any]]:
        """Return realistic mock data for dev/test environments."""
        mocks = {
            "/system/resource": [{
                ".id": "*1",
                "uptime": "3d2h15m",
                "version": "6.49.10",
                "cpu-load": "12",
                "free-memory": "45678592",
                "total-memory": "67108864",
                "cpu-count": "1",
                "cpu-frequency": "800",
                "board-name": "CHR",
                "architecture-name": "x86_64",
            }],
            "/interface": [
                {"name": "ether1", "type": "ether", "running": "true", "disabled": "false", "comment": "WAN", "mac-address": "AA:BB:CC:DD:EE:01"},
                {"name": "ether2", "type": "ether", "running": "true", "disabled": "false", "comment": "LAN", "mac-address": "AA:BB:CC:DD:EE:04"},
                {"name": "wlan1", "type": "wlan", "running": "true", "disabled": "false", "comment": "WiFi", "mac-address": "AA:BB:CC:DD:EE:02"},
                {"name": "bridge", "type": "bridge", "running": "true", "disabled": "false", "comment": "Bridge", "mac-address": "AA:BB:CC:DD:EE:03"},
            ],
            "/interface/ethernet": [
                {
                    ".id": "*E1",
                    "name": "ether1",
                    "running": "true",
                    "disabled": "false",
                    "rx-errors": "0",
                    "tx-errors": "0",
                    "rx-drops": "1",
                    "tx-drops": "0",
                },
                {
                    ".id": "*E2",
                    "name": "ether2",
                    "running": "true",
                    "disabled": "false",
                    "rx-errors": "2",
                    "tx-errors": "0",
                    "rx-drops": "0",
                    "tx-drops": "0",
                },
            ],
            "/ip/dhcp-server/lease": [
                {"mac-address": "AA:BB:CC:11:22:33", "address": "192.168.88.10", "host-name": "PC-Bureau", "status": "bound"},
                {"mac-address": "BB:CC:DD:44:55:66", "address": "192.168.88.11", "host-name": "iPhone-Jean", "status": "bound"},
                {"mac-address": "CC:DD:EE:77:88:99", "address": "192.168.88.12", "host-name": "Laptop-Marie", "status": "bound"},
            ],
            "/ip/pool": [
                {".id": "*POOL1", "name": "dhcp_pool1", "ranges": "192.168.88.10-192.168.88.254"},
            ],
            "/ip/dhcp-server/network": [
                {".id": "*NET1", "address": "192.168.88.0/24", "gateway": "192.168.88.1", "dns-server": "1.1.1.1,8.8.8.8"},
            ],
            "/ip/firewall/connection": [
                {"src-address": "192.168.88.10:52341", "dst-address": "8.8.8.8:53", "protocol": "udp"},
                {"src-address": "192.168.88.11:44231", "dst-address": "1.1.1.1:443", "protocol": "tcp"},
            ],

            # Firewall filter rules
            "/ip/firewall/filter": [
                {".id": "*F1", "chain": "input", "action": "accept", "protocol": "tcp", "dst-port": "22", "comment": "Allow SSH", "disabled": "false"},
                {".id": "*F2", "chain": "input", "action": "drop", "comment": "Drop all", "disabled": "true"},
            ],

            # Logs
            "/log/print": [
                {".id": "*L1", "time": "15:21:03", "topics": "system,info", "message": "router rebooted"},
                {".id": "*L2", "time": "15:22:10", "topics": "firewall,info", "message": "drop input: in:wlan1 src-mac AA:BB:CC:11:22:33"},
                {".id": "*L3", "time": "15:22:45", "topics": "account,info", "message": "user admin logged in via api"},
                {".id": "*L4", "time": "15:23:01", "topics": "system,error", "message": "interface ether1 link down"},
            ],

            # QoS / Simple Queues
            "/queue/simple/print": [
                {
                    ".id": "*Q1",
                    "name": "Limit-PC-01",
                    "target": "192.168.88.10/32",
                    "max-limit": "5M/20M",
                    "disabled": "false",
                    "comment": "PC bureautique",
                },
                {
                    ".id": "*Q2",
                    "name": "Limit-Phone",
                    "target": "192.168.88.50/32",
                    "max-limit": "2M/5M",
                    "disabled": "false",
                    "comment": "Téléphone",
                },
            ],
            "/interface/wireless/registration-table": [
                {"interface": "wlan1", "mac-address": "BB:CC:DD:44:55:66", "signal-strength": "-65", "tx-rate": "54Mbps"},
                {"interface": "wlan1", "mac-address": "CC:DD:EE:77:88:99", "signal-strength": "-72", "tx-rate": "48Mbps"},
            ],

            # Hotspot users
            "/ip/hotspot/user": [
                {
                    ".id": "*HS1",
                    "name": "alice",
                    "password": "alice",
                    "profile": "default",
                    "disabled": "false",
                    "limit-bytes-total": str(1024 * 1024 * 1024),
                },
                {
                    ".id": "*HS2",
                    "name": "bob",
                    "password": "bob",
                    "profile": "default",
                    "disabled": "false",
                    "limit-bytes-total": str(5 * 1024 * 1024 * 1024),
                },
            ],

            # Active hotspot sessions
            "/ip/hotspot/active": [
                {
                    ".id": "*HSA1",
                    "user": "alice",
                    "address": "192.168.88.50",
                    "mac-address": "AA:AA:AA:AA:AA:01",
                    "uptime": "00:12:34",
                    "bytes-in": str(12345678),
                    "bytes-out": str(4567890),
                }
            ],

            # PPP secrets (PPPoE users)
            "/ppp/secret": [
                {
                    ".id": "*PPP1",
                    "name": "ppp-user1",
                    "password": "ppp-user1",
                    "service": "pppoe",
                    "profile": "default",
                    "disabled": "false",
                    "limit-bytes-total": str(2 * 1024 * 1024 * 1024),
                }
            ],

            # Active PPP sessions
            "/ppp/active": [
                {
                    ".id": "*PPPA1",
                    "name": "ppp-user1",
                    "service": "pppoe",
                    "address": "10.10.10.10",
                    "uptime": "01:02:03",
                    "caller-id": "BB:BB:BB:BB:BB:01",
                    "bytes-in": str(2345678),
                    "bytes-out": str(3456789),
                }
            ],

            # Health (temperature/voltage may vary per device)
            "/system/health": [
                {"name": "temperature", "value": "45C"},
                {"name": "voltage", "value": "24V"},
            ],

            # Default route (WAN status heuristic)
            "/ip/route": [
                {"dst-address": "0.0.0.0/0", "gateway": "192.168.88.1", "active": "true"}
            ],

            # IP addresses configured
            "/ip/address": [
                {".id": "*IPA1", "address": "192.168.88.1/24", "network": "192.168.88.0", "interface": "bridge", "comment": "LAN"},
                {".id": "*IPA2", "address": "10.10.10.1/24", "network": "10.10.10.0", "interface": "ether2", "comment": "SiteB"},
                {".id": "*IPA3", "address": "203.0.113.10/24", "network": "203.0.113.0", "interface": "ether1", "comment": "WAN"},
            ],
        }
        for key in mocks:
            if path.startswith(key) or key.startswith(path):
                return mocks[key]
        return []

    # ─── Public API ───────────────────────────────────────────────────────────

    def get_router_status(self) -> dict:
        sys_info = self._execute("/system/resource")
        interfaces = self._execute("/interface")
        leases = self._execute("/ip/dhcp-server/lease")
        return {
            "connected": self._connected or self._mock_mode,
            "mock_mode": self._mock_mode,
            "system": sys_info[0] if sys_info else {},
            "interfaces_count": len(interfaces),
            "connected_devices": len([l for l in leases if l.get("status") in ("bound", "leased")]),
        }

    def test_connection(self) -> dict:
        """Try a minimal call to check if the router is reachable/authenticated."""
        try:
            sys_info = self._execute("/system/resource")
            ok = bool(sys_info) and (self._connected or self._mock_mode)
            system = sys_info[0] if sys_info else {}
            return {
                "connected": ok,
                "mock_mode": self._mock_mode,
                "system": system,
            }
        except Exception as e:
            return {"connected": False, "mock_mode": self._mock_mode, "error": str(e)}

    # ─── Monitoring helpers ─────────────────────────────────────────────────

    def get_system_resource(self) -> Dict[str, Any]:
        """CPU/RAM/uptime/version from /system/resource."""
        sys_info = self._execute("/system/resource")
        return sys_info[0] if sys_info else {}

    def get_temperature(self) -> Optional[str]:
        """Return temperature string if supported (e.g. '45C'), else None."""
        try:
            health = self._execute("/system/health")
            for h in health:
                if (h.get("name") or "").lower() == "temperature":
                    return h.get("value")
        except Exception:
            return None

    # ─── DHCP management ─────────────────────────────────────────────────────

    def list_dhcp_pools(self) -> List[Dict[str, Any]]:
        return self._execute("/ip/pool")

    def list_dhcp_networks(self) -> List[Dict[str, Any]]:
        return self._execute("/ip/dhcp-server/network")

    def list_dhcp_leases(self) -> List[Dict[str, Any]]:
        return self._execute("/ip/dhcp-server/lease")

    def reserve_ip_from_lease(self, *, mac_address: str) -> bool:
        """Make current lease static based on MAC."""
        if self._mock_mode:
            logger.info("[MOCK] reserve ip from lease mac=%s", mac_address)
            return True
        self._ensure_connected()
        lease_res = self._connection.get_resource("/ip/dhcp-server/lease")
        leases = lease_res.get(**{"mac-address": mac_address})
        if not leases:
            return False
        # RouterOS call: /ip/dhcp-server/lease make-static numbers=<id>
        lease_id = leases[0][".id"]
        lease_res.call("make-static", **{"numbers": lease_id})
        return True

    def reserve_ip_static(self, *, mac_address: str, address: str, server: str | None = None, comment: str | None = None) -> None:
        """Create a static lease (if supported)."""
        if self._mock_mode:
            logger.info("[MOCK] reserve static mac=%s address=%s", mac_address, address)
            return
        self._ensure_connected()
        lease_res = self._connection.get_resource("/ip/dhcp-server/lease")
        payload: Dict[str, Any] = {"mac-address": mac_address, "address": address}
        if server:
            payload["server"] = server
        if comment is not None:
            payload["comment"] = comment
        payload["disabled"] = "false"
        lease_res.add(**payload)

    def block_device_dhcp(self, *, mac_address: str) -> None:
        """Block device by MAC (firewall drop)."""
        self.block_device(mac_address)
        return None

    def get_interfaces_state(self) -> List[Dict[str, Any]]:
        """Return interfaces with running/disabled state."""
        ifaces = self._execute("/interface")
        out: List[Dict[str, Any]] = []
        for i in ifaces:
            out.append(
                {
                    "name": i.get("name"),
                    "type": i.get("type"),
                    "running": i.get("running"),
                    "disabled": i.get("disabled"),
                    "comment": i.get("comment"),
                    "mac-address": i.get("mac-address"),
                }
            )
        return out

    def set_interface_enabled(self, interface: str, enabled: bool) -> None:
        if self._mock_mode:
            logger.info("[MOCK] set interface %s enabled=%s", interface, enabled)
            return
        self._ensure_connected()
        resource = self._connection.get_resource("/interface")
        found = resource.get(**{"name": interface})
        for i in found:
            resource.set(id=i[".id"], **{"disabled": "false" if enabled else "true"})

    def set_interface_comment(self, interface: str, comment: str | None) -> None:
        if self._mock_mode:
            logger.info("[MOCK] set interface %s comment=%s", interface, comment)
            return
        self._ensure_connected()
        resource = self._connection.get_resource("/interface")
        found = resource.get(**{"name": interface})
        for i in found:
            resource.set(id=i[".id"], **{"comment": comment or ""})

    def get_ethernet_stats(self) -> List[Dict[str, Any]]:
        """Return ethernet interface error counters (rx/tx errors, drops)."""
        return self._execute("/interface/ethernet")

    # ─── IP address management ──────────────────────────────────────────────

    def list_ip_addresses(self) -> List[Dict[str, Any]]:
        return self._execute("/ip/address")

    def add_ip_address(self, *, address: str, interface: str, comment: str | None = None) -> None:
        if self._mock_mode:
            logger.info("[MOCK] add ip address=%s interface=%s comment=%s", address, interface, comment)
            return
        self._ensure_connected()
        resource = self._connection.get_resource("/ip/address")
        payload: Dict[str, Any] = {"address": address, "interface": interface}
        if comment is not None:
            payload["comment"] = comment
        resource.add(**payload)

    def remove_ip_address(self, *, address_id: str | None = None, address: str | None = None) -> int:
        """Remove by RouterOS .id if provided, otherwise by exact address string (CIDR)."""
        if self._mock_mode:
            logger.info("[MOCK] remove ip address_id=%s address=%s", address_id, address)
            return 1
        self._ensure_connected()
        resource = self._connection.get_resource("/ip/address")
        if address_id:
            resource.remove(id=address_id)
            return 1
        if not address:
            return 0
        found = resource.get(**{"address": address})
        count = 0
        for a in found:
            resource.remove(id=a[".id"])
            count += 1
        return count

    def list_configured_subnets(self) -> List[Dict[str, Any]]:
        """Return unique subnets based on /ip/address 'network' field."""
        addrs = self.list_ip_addresses()
        seen = set()
        out: List[Dict[str, Any]] = []
        for a in addrs:
            net = a.get("network")
            if not net or net in seen:
                continue
            seen.add(net)
            out.append({"network": net, "interface": a.get("interface")})
        return out

    def get_public_wan_ip(self) -> Optional[str]:
        """Best-effort: return a WAN address from ether1 or any interface commented WAN."""
        addrs = self.list_ip_addresses()
        for a in addrs:
            iface = (a.get("interface") or "").lower()
            comment = (a.get("comment") or "").lower()
            if iface in ("ether1", "wan") or "wan" in comment:
                addr = a.get("address")
                if addr:
                    return str(addr).split("/")[0]
        # fallback: first non-private might be public, but we avoid heuristics here
        return None

    def get_wan_status(self) -> Dict[str, Any]:
        """Heuristic WAN status based on default route active flag."""
        routes = self._execute("/ip/route", params={"dst-address": "0.0.0.0/0"})
        active = False
        gateway = None
        for r in routes:
            a = (r.get("active") or "").lower()
            if a in ("true", "yes", "1"):
                active = True
                gateway = r.get("gateway")
                break
        return {"up": active, "gateway": gateway}

    def get_interface_traffic(self, interface: str) -> Dict[str, Any]:
        """Return rx/tx bps for an interface. Uses monitor-traffic when available."""
        if self._mock_mode:
            return {"name": interface, "rx-bits-per-second": "1200000", "tx-bits-per-second": "340000"}
        self._ensure_connected()
        try:
            resource = self._connection.get_resource("/interface")
            data = list(resource.call("monitor-traffic", **{"interface": interface, "once": ""}))
            return data[0] if data else {"name": interface}
        except Exception as e:
            logger.warning("monitor-traffic failed for %s: %s", interface, e)
            return {"name": interface}

    def get_monitoring_snapshot(self, wan_interface: Optional[str] = None) -> Dict[str, Any]:
        """One-shot monitoring snapshot for realtime supervision."""
        system = self.get_system_resource()
        temp = self.get_temperature()
        wan = self.get_wan_status()
        ifaces = self.get_interfaces_state()
        active = [i for i in ifaces if str(i.get("running")).lower() == "true" and str(i.get("disabled")).lower() != "true"]
        inactive = [i for i in ifaces if i not in active]

        traffic = None
        if wan_interface:
            traffic = self.get_interface_traffic(wan_interface)
        elif active:
            traffic = self.get_interface_traffic(active[0].get("name") or "")

        return {
            "system": system,
            "temperature": temp,
            "wan": wan,
            "interfaces": {
                "active": active,
                "inactive": inactive,
                "total": len(ifaces),
            },
            "traffic": traffic,
        }

    def get_interfaces(self) -> List[Dict]:
        return self._execute("/interface")

    def get_dhcp_leases(self) -> List[Dict]:
        return self._execute("/ip/dhcp-server/lease")

    def get_active_connections(self) -> List[Dict]:
        return self._execute("/ip/firewall/connection")

    def get_wireless_clients(self) -> List[Dict]:
        return self._execute("/interface/wireless/registration-table")

    def block_device(self, mac_address: str):
        """Add a firewall DROP rule for the given MAC address."""
        if self._mock_mode:
            logger.info(f"[MOCK] Blocking device {mac_address}")
            return
        self._ensure_connected()
        try:
            resource = self._connection.get_resource("/ip/firewall/filter")
            resource.add(**{
                "chain": "forward",
                "src-mac-address": mac_address,
                "action": "drop",
                "comment": "Blocked by Network Manager",
            })
            logger.info(f"Blocked device {mac_address} via firewall")
        except Exception as e:
            logger.error(f"Error blocking device {mac_address}: {e}")
            raise

    # ─── Firewall management ────────────────────────────────────────────────

    def list_firewall_rules(self) -> List[Dict[str, Any]]:
        return self._execute("/ip/firewall/filter")

    def add_firewall_rule(self, rule: Dict[str, Any]) -> None:
        if self._mock_mode:
            logger.info("[MOCK] add firewall rule %s", rule)
            return
        self._ensure_connected()
        resource = self._connection.get_resource("/ip/firewall/filter")
        resource.add(**rule)

    def delete_firewall_rule(self, rule_id: str) -> None:
        if self._mock_mode:
            logger.info("[MOCK] delete firewall rule id=%s", rule_id)
            return
        self._ensure_connected()
        resource = self._connection.get_resource("/ip/firewall/filter")
        resource.remove(id=rule_id)

    def set_firewall_rule_enabled(self, rule_id: str, enabled: bool) -> None:
        if self._mock_mode:
            logger.info("[MOCK] set firewall rule enabled id=%s enabled=%s", rule_id, enabled)
            return
        self._ensure_connected()
        resource = self._connection.get_resource("/ip/firewall/filter")
        resource.set(id=rule_id, **{"disabled": "false" if enabled else "true"})

    def move_firewall_rule(self, rule_id: str, destination: str) -> None:
        """Move a rule before another rule id or to a numeric position (RouterOS accepts numbers)."""
        if self._mock_mode:
            logger.info("[MOCK] move firewall rule id=%s destination=%s", rule_id, destination)
            return
        self._ensure_connected()
        resource = self._connection.get_resource("/ip/firewall/filter")
        resource.call("move", **{"numbers": rule_id, "destination": destination})

    # ─── Logs ───────────────────────────────────────────────────────────────

    def list_logs(self, topics_any: List[str] | None = None, limit: int = 200) -> List[Dict[str, Any]]:
        """Return MikroTik logs from /log/print.

        topics_any: if provided, return entries whose `topics` contains any of the given strings.
        """
        items = self._execute("/log/print")
        if topics_any:
            wanted = [t.strip().lower() for t in topics_any if t and t.strip()]
            if wanted:
                def _match(it: Dict[str, Any]) -> bool:
                    topics = str(it.get("topics", "")).lower()
                    return any(w in topics for w in wanted)

                items = [it for it in items if _match(it)]
        try:
            lim = int(limit)
        except Exception:
            lim = 200
        lim = max(1, min(lim, 1000))
        return items[:lim]

    # ─── QoS / Simple Queues ───────────────────────────────────────────────

    def list_simple_queues(self) -> List[Dict[str, Any]]:
        return self._execute("/queue/simple/print")

    def add_simple_queue(
        self,
        *,
        name: str,
        target: str,
        max_limit: str,
        comment: str | None = None,
        disabled: bool = False,
    ) -> None:
        if self._mock_mode:
            logger.info("[MOCK] add simple-queue name=%s target=%s max-limit=%s", name, target, max_limit)
            return
        self._ensure_connected()
        resource = self._connection.get_resource("/queue/simple")
        payload: Dict[str, Any] = {
            "name": name,
            "target": target,
            "max-limit": max_limit,
            "disabled": "true" if disabled else "false",
        }
        if comment:
            payload["comment"] = comment
        resource.add(**payload)

    def update_simple_queue(
        self,
        *,
        queue_id: str,
        name: str | None = None,
        target: str | None = None,
        max_limit: str | None = None,
        comment: str | None = None,
        disabled: bool | None = None,
    ) -> None:
        if self._mock_mode:
            logger.info("[MOCK] update simple-queue id=%s", queue_id)
            return
        self._ensure_connected()
        resource = self._connection.get_resource("/queue/simple")
        payload: Dict[str, Any] = {"id": queue_id}
        if name is not None:
            payload["name"] = name
        if target is not None:
            payload["target"] = target
        if max_limit is not None:
            payload["max-limit"] = max_limit
        if comment is not None:
            payload["comment"] = comment
        if disabled is not None:
            payload["disabled"] = "true" if disabled else "false"
        resource.set(**payload)

    def unblock_device(self, mac_address: str):
        """Remove firewall DROP rule for the given MAC address."""
        if self._mock_mode:
            logger.info(f"[MOCK] Unblocking device {mac_address}")
            return
        self._ensure_connected()
        try:
            resource = self._connection.get_resource("/ip/firewall/filter")
            rules = resource.get(**{"src-mac-address": mac_address, "comment": "Blocked by Network Manager"})
            for rule in rules:
                resource.remove(id=rule[".id"])
            logger.info(f"Unblocked device {mac_address}")
        except Exception as e:
            logger.error(f"Error unblocking device {mac_address}: {e}")
            raise

    def block_ip(self, ip_address: str):
        if self._mock_mode:
            logger.info(f"[MOCK] Blocking IP {ip_address}")
            return
        self._ensure_connected()
        try:
            resource = self._connection.get_resource("/ip/firewall/address-list")
            resource.add(**{
                "address": ip_address,
                "list": "blocked_ips",
                "comment": "Blocked by Network Manager",
            })
        except Exception as e:
            logger.error(f"Error blocking IP {ip_address}: {e}")
            raise

    def unblock_ip(self, ip_address: str):
        if self._mock_mode:
            logger.info(f"[MOCK] Unblocking IP {ip_address}")
            return
        self._ensure_connected()
        try:
            resource = self._connection.get_resource("/ip/firewall/address-list")
            entries = resource.get(**{"address": ip_address, "list": "blocked_ips"})
            for entry in entries:
                resource.remove(id=entry[".id"])
        except Exception as e:
            logger.error(f"Error unblocking IP {ip_address}: {e}")
            raise

    def enable_wireless(self):
        if self._mock_mode:
            logger.info("[MOCK] Enabling wireless")
            return
        self._ensure_connected()
        resource = self._connection.get_resource("/interface/wireless")
        interfaces = resource.get(**{"disabled": "true"})
        for iface in interfaces:
            resource.set(id=iface[".id"], disabled="false")

    def disable_wireless(self):
        if self._mock_mode:
            logger.info("[MOCK] Disabling wireless")
            return
        self._ensure_connected()
        resource = self._connection.get_resource("/interface/wireless")
        interfaces = resource.get(**{"disabled": "false"})
        for iface in interfaces:
            resource.set(id=iface[".id"], disabled="true")

    def restart_router(self):
        if self._mock_mode:
            logger.info("[MOCK] Restarting router")
            return
        self._ensure_connected()
        self._connection.get_binary_resource("/").call("system/reboot")

    def sync_devices_to_db(self, db):
        """Sync DHCP leases → update device last_seen/ip_address in DB."""
        from app.crud_network import update_or_create_device
        leases = self.get_dhcp_leases()
        for lease in leases:
            mac = lease.get("mac-address", "").upper()
            ip = lease.get("address", "")
            hostname = lease.get("host-name")
            status = lease.get("status", "")
            if mac and ip and status in ("bound", "leased"):
                try:
                    update_or_create_device(db, mac, ip, hostname)
                except Exception as e:
                    logger.warning(f"Error syncing device {mac}: {e}")

    # ─── Hotspot / PPPoE user management ─────────────────────────────────────

    UserType = Literal["hotspot", "pppoe"]

    def list_access_users(self, user_type: UserType) -> List[Dict[str, Any]]:
        if user_type == "hotspot":
            return self._execute("/ip/hotspot/user")
        return self._execute("/ppp/secret", params={"service": "pppoe"})

    def create_access_user(
        self,
        user_type: UserType,
        username: str,
        password: str,
        profile: str = "default",
        limit_bytes_total: Optional[int] = None,
        validity: Optional[str] = None,
    ) -> None:
        """
        validity: RouterOS time interval string (e.g. '1h', '1d', '00:30:00').
        For Hotspot we map it to 'limit-uptime' (profile/user), for PPP we map to 'limit-uptime'.
        """
        if self._mock_mode:
            logger.info("[MOCK] create %s user username=%s profile=%s limit=%s validity=%s", user_type, username, profile, limit_bytes_total, validity)
            return
        self._ensure_connected()

        if user_type == "hotspot":
            resource = self._connection.get_resource("/ip/hotspot/user")
            payload: Dict[str, Any] = {"name": username, "password": password, "profile": profile}
            if limit_bytes_total is not None:
                payload["limit-bytes-total"] = str(int(limit_bytes_total))
            if validity:
                payload["limit-uptime"] = validity
            resource.add(**payload)
            return

        # PPPoE
        resource = self._connection.get_resource("/ppp/secret")
        payload = {"name": username, "password": password, "service": "pppoe", "profile": profile}
        if limit_bytes_total is not None:
            payload["limit-bytes-total"] = str(int(limit_bytes_total))
        if validity:
            payload["limit-uptime"] = validity
        resource.add(**payload)

    def delete_access_user(self, user_type: UserType, username: str) -> int:
        if self._mock_mode:
            logger.info("[MOCK] delete %s user username=%s", user_type, username)
            return 1
        self._ensure_connected()

        if user_type == "hotspot":
            resource = self._connection.get_resource("/ip/hotspot/user")
        else:
            resource = self._connection.get_resource("/ppp/secret")

        found = resource.get(**{"name": username})
        count = 0
        for u in found:
            resource.remove(id=u[".id"])
            count += 1
        return count

    def set_user_quota_bytes(self, user_type: UserType, username: str, limit_bytes_total: Optional[int]) -> None:
        if self._mock_mode:
            logger.info("[MOCK] set quota %s user username=%s limit=%s", user_type, username, limit_bytes_total)
            return
        self._ensure_connected()

        path = "/ip/hotspot/user" if user_type == "hotspot" else "/ppp/secret"
        resource = self._connection.get_resource(path)
        found = resource.get(**{"name": username})
        for u in found:
            if limit_bytes_total is None:
                resource.set(id=u[".id"], **{"limit-bytes-total": "0"})
            else:
                resource.set(id=u[".id"], **{"limit-bytes-total": str(int(limit_bytes_total))})

    def set_user_validity(self, user_type: UserType, username: str, validity: Optional[str]) -> None:
        """Set access duration/validity using RouterOS time string via limit-uptime."""
        if self._mock_mode:
            logger.info("[MOCK] set validity %s user username=%s validity=%s", user_type, username, validity)
            return
        self._ensure_connected()

        path = "/ip/hotspot/user" if user_type == "hotspot" else "/ppp/secret"
        resource = self._connection.get_resource(path)
        found = resource.get(**{"name": username})
        for u in found:
            if validity:
                resource.set(id=u[".id"], **{"limit-uptime": validity})
            else:
                resource.set(id=u[".id"], **{"limit-uptime": "0"})

    def list_active_sessions(self, user_type: UserType) -> List[Dict[str, Any]]:
        if user_type == "hotspot":
            return self._execute("/ip/hotspot/active")
        return self._execute("/ppp/active", params={"service": "pppoe"})

    def disconnect_user(self, user_type: UserType, username: str) -> int:
        """Disconnect by removing active session(s) for username."""
        if self._mock_mode:
            logger.info("[MOCK] disconnect %s user username=%s", user_type, username)
            return 1
        self._ensure_connected()

        if user_type == "hotspot":
            resource = self._connection.get_resource("/ip/hotspot/active")
            sessions = resource.get(**{"user": username})
        else:
            resource = self._connection.get_resource("/ppp/active")
            sessions = resource.get(**{"name": username})

        count = 0
        for s in sessions:
            resource.remove(id=s[".id"])
            count += 1
        return count
