"""
MikroTik router integration service.
Uses the 'routeros-api' library (pure Python, no Java).
Falls back to mock data if connection fails (for dev without a real router).
"""
import logging
from typing import Optional, List, Dict, Any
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
                {"name": "ether1", "type": "ether", "running": "true", "disabled": "false", "mac-address": "AA:BB:CC:DD:EE:01"},
                {"name": "wlan1", "type": "wlan", "running": "true", "disabled": "false", "mac-address": "AA:BB:CC:DD:EE:02"},
                {"name": "bridge", "type": "bridge", "running": "true", "disabled": "false", "mac-address": "AA:BB:CC:DD:EE:03"},
            ],
            "/ip/dhcp-server/lease": [
                {"mac-address": "AA:BB:CC:11:22:33", "address": "192.168.88.10", "host-name": "PC-Bureau", "status": "bound"},
                {"mac-address": "BB:CC:DD:44:55:66", "address": "192.168.88.11", "host-name": "iPhone-Jean", "status": "bound"},
                {"mac-address": "CC:DD:EE:77:88:99", "address": "192.168.88.12", "host-name": "Laptop-Marie", "status": "bound"},
            ],
            "/ip/firewall/connection": [
                {"src-address": "192.168.88.10:52341", "dst-address": "8.8.8.8:53", "protocol": "udp"},
                {"src-address": "192.168.88.11:44231", "dst-address": "1.1.1.1:443", "protocol": "tcp"},
            ],
            "/interface/wireless/registration-table": [
                {"interface": "wlan1", "mac-address": "BB:CC:DD:44:55:66", "signal-strength": "-65", "tx-rate": "54Mbps"},
                {"interface": "wlan1", "mac-address": "CC:DD:EE:77:88:99", "signal-strength": "-72", "tx-rate": "48Mbps"},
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
