import api from './auth.service';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Device {
  id: number;
  name: string;
  mac_address: string;
  ip_address?: string;
  type?: string;
  is_active: boolean;
  last_seen?: string;
  user_id: number | string;
  created_at?: string;
  updated_at?: string;
}

export interface NetworkSession {
  id: number;
  user_id: number | string;
  device_id?: number;
  start_time: string;
  end_time?: string;
  duration_seconds?: number;
  ip_address?: string;
  mac_address?: string;
  access_type?: string;
  data_usage_bytes?: number;
  created_at?: string;
}

export interface NetworkStatistics {
  total_users: number;
  active_sessions: number;
  total_devices: number;
  online_devices: number;
  total_data_usage_mb: number;
}

export interface RouterStatus {
  connected: boolean;
  mock_mode?: boolean;
  system?: Record<string, string>;
  interfaces_count?: number;
  connected_devices?: number;
  error?: string;
}

export type MikrotikAccessUserType = 'hotspot' | 'pppoe';

export interface RouterConfigPublic {
  id: number;
  name: string;
  host: string;
  port: number;
  use_ssl: boolean;
  username: string;
  is_active: boolean;
}

export interface MikrotikAccessUser {
  '.id'?: string;
  name: string;
  password?: string;
  profile?: string;
  disabled?: string;
  service?: string;
  'limit-bytes-total'?: string;
  'limit-uptime'?: string;
}

export interface MikrotikAccessSession {
  '.id'?: string;
  user?: string; // hotspot
  name?: string; // ppp
  service?: string;
  address?: string;
  'mac-address'?: string;
  'caller-id'?: string;
  uptime?: string;
  'bytes-in'?: string;
  'bytes-out'?: string;
}

export interface MikrotikMonitoringSnapshot {
  system: Record<string, string>;
  temperature?: string | null;
  wan: { up: boolean; gateway?: string | null };
  interfaces: {
    active: Array<Record<string, any>>;
    inactive: Array<Record<string, any>>;
    total: number;
  };
  traffic?: Record<string, any> | null;
}

export interface MikrotikManagedInterface {
  name?: string;
  type?: string;
  running?: string;
  disabled?: string;
  comment?: string;
  'mac-address'?: string;
  'rx-errors'?: string;
  'tx-errors'?: string;
  'rx-drops'?: string;
  'tx-drops'?: string;
}

export interface MikrotikIpAddress {
  '.id'?: string;
  address?: string;
  network?: string;
  interface?: string;
  comment?: string;
}

export interface AlertItem {
  id: string;
  router_id?: string | null;
  alert_type: string;
  severity: string;
  title: string;
  message: string;
  acknowledged: boolean;
  created_at?: string | null;
}

export interface MikrotikSubnet {
  network: string;
  interface?: string;
}

export interface MikrotikDhcpPool {
  '.id'?: string;
  name?: string;
  ranges?: string;
}

export interface MikrotikDhcpNetwork {
  '.id'?: string;
  address?: string;
  gateway?: string;
  'dns-server'?: string;
}

export interface MikrotikDhcpLease {
  '.id'?: string;
  address?: string;
  'mac-address'?: string;
  'host-name'?: string;
  status?: string;
  server?: string;
  comment?: string;
  dynamic?: string;
  disabled?: string;
}

export interface MikrotikLogEntry {
  '.id'?: string;
  time?: string;
  topics?: string;
  message?: string;
}

export interface MikrotikSimpleQueue {
  '.id'?: string;
  name?: string;
  target?: string;
  'max-limit'?: string;
  disabled?: string;
  comment?: string;
}

export interface MikrotikFirewallRule {
  '.id'?: string;
  chain?: string;
  action?: string;
  protocol?: string;
  'src-address'?: string;
  'dst-address'?: string;
  'src-port'?: string;
  'dst-port'?: string;
  'in-interface'?: string;
  'out-interface'?: string;
  'src-mac-address'?: string;
  comment?: string;
  disabled?: string;
}

// ─── Devices service ──────────────────────────────────────────────────────────

export const devicesService = {
  async listDevices(params?: { skip?: number; limit?: number; active_only?: boolean }) {
    const res = await api.get('/v1/devices/', { params });
    return res.data?.data || { items: [], total: 0 };
  },

  async myDevices(params?: { skip?: number; limit?: number }) {
    const res = await api.get('/v1/devices/my-devices', { params });
    return res.data?.data || { items: [], total: 0 };
  },

  async getDevice(id: number): Promise<Device> {
    const res = await api.get(`/v1/devices/${id}`);
    return res.data?.data;
  },

  async registerDevice(data: {
    name: string;
    mac_address: string;
    ip_address?: string;
    type?: string;
    user_id?: number;
  }): Promise<Device> {
    const res = await api.post('/v1/devices/', data);
    return res.data?.data;
  },

  async updateDevice(id: number, data: Partial<Device>): Promise<Device> {
    const res = await api.put(`/v1/devices/${id}`, data);
    return res.data?.data;
  },

  async deleteDevice(id: number): Promise<void> {
    await api.delete(`/v1/devices/${id}`);
  },

  async toggleDeviceStatus(id: number, active: boolean): Promise<void> {
    await api.put(`/v1/devices/${id}/status`, null, { params: { active } });
  },

  async getByMac(macAddress: string): Promise<Device> {
    const res = await api.get(`/v1/devices/by-mac/${macAddress}`);
    return res.data?.data;
  },
};

// ─── Network service ──────────────────────────────────────────────────────────

export const networkService = {
  async getStatistics(): Promise<NetworkStatistics> {
    const res = await api.get('/v1/network/statistics');
    return res.data?.data;
  },

  async getDashboard() {
    const res = await api.get('/v1/network/dashboard');
    return res.data?.data;
  },

  async getSessions(params?: {
    user_id?: string;
    device_id?: number;
    active_only?: boolean;
    skip?: number;
    limit?: number;
  }) {
    const res = await api.get('/v1/network/sessions', { params });
    return res.data?.data || { items: [], total: 0 };
  },

  async getActiveSessions(params?: { skip?: number; limit?: number }) {
    const res = await api.get('/v1/network/sessions/active', { params });
    return res.data?.data || { items: [], total: 0 };
  },

  async getUserSessions(userId: string, params?: { skip?: number; limit?: number }) {
    const res = await api.get(`/v1/network/sessions/user/${userId}`, { params });
    return res.data?.data || { items: [], total: 0 };
  },

  async endSession(sessionId: number): Promise<void> {
    await api.post(`/v1/network/sessions/${sessionId}/end`);
  },
};

// ─── MikroTik service ─────────────────────────────────────────────────────────

export const mikrotikService = {
  async getStatus(routerId?: number): Promise<RouterStatus> {
    const res = await api.get('/v1/mikrotik/status', { params: routerId ? { router_id: routerId } : undefined });
    return res.data?.data;
  },

  async testConnection(routerId?: number): Promise<RouterStatus> {
    const res = await api.get('/v1/mikrotik/test-connection', { params: routerId ? { router_id: routerId } : undefined });
    return res.data?.data;
  },

  async getMonitoringSnapshot(params?: { router_id?: number; wan_interface?: string }): Promise<MikrotikMonitoringSnapshot> {
    const res = await api.get('/v1/mikrotik/monitoring/snapshot', { params });
    return res.data?.data;
  },

  async listManagedInterfaces(routerId?: number): Promise<MikrotikManagedInterface[]> {
    const res = await api.get('/v1/mikrotik/interfaces/managed', { params: routerId ? { router_id: routerId } : undefined });
    return res.data?.data?.items || [];
  },

  async setInterfaceState(body: { interface: string; enabled: boolean }, routerId?: number): Promise<void> {
    await api.post('/v1/mikrotik/interfaces/state', body, { params: routerId ? { router_id: routerId } : undefined });
  },

  async setInterfaceComment(body: { interface: string; comment?: string | null }, routerId?: number): Promise<void> {
    await api.post('/v1/mikrotik/interfaces/comment', body, { params: routerId ? { router_id: routerId } : undefined });
  },

  async getInterfaceTraffic(interfaceName: string, routerId?: number): Promise<Record<string, any>> {
    const res = await api.get('/v1/mikrotik/interfaces/traffic', { params: { interface: interfaceName, ...(routerId ? { router_id: routerId } : {}) } });
    return res.data?.data || {};
  },

  async listIpAddresses(routerId?: number): Promise<MikrotikIpAddress[]> {
    const res = await api.get('/v1/mikrotik/ip/addresses', { params: routerId ? { router_id: routerId } : undefined });
    return res.data?.data?.items || [];
  },

  async addIpAddress(body: { address: string; interface: string; comment?: string | null }, routerId?: number): Promise<void> {
    await api.post('/v1/mikrotik/ip/addresses', body, { params: routerId ? { router_id: routerId } : undefined });
  },

  async deleteIpAddress(params: { address_id?: string; address?: string }, routerId?: number): Promise<number> {
    const res = await api.delete('/v1/mikrotik/ip/addresses', { params: { ...(routerId ? { router_id: routerId } : {}), ...params } });
    return res.data?.data?.deleted ?? 0;
  },

  async getPublicWanIp(routerId?: number): Promise<string | null> {
    const res = await api.get('/v1/mikrotik/ip/public-wan', { params: routerId ? { router_id: routerId } : undefined });
    return res.data?.data?.public_ip ?? null;
  },

  async listSubnets(routerId?: number): Promise<MikrotikSubnet[]> {
    const res = await api.get('/v1/mikrotik/ip/subnets', { params: routerId ? { router_id: routerId } : undefined });
    return res.data?.data?.items || [];
  },

  async getDhcpPools(routerId?: number): Promise<{ items: MikrotikDhcpPool[]; networks: MikrotikDhcpNetwork[] }> {
    const res = await api.get('/v1/mikrotik/dhcp/pools', { params: routerId ? { router_id: routerId } : undefined });
    return res.data?.data || { items: [], networks: [] };
  },

  async getDhcpLeases(routerId?: number): Promise<MikrotikDhcpLease[]> {
    const res = await api.get('/v1/mikrotik/dhcp/leases', { params: routerId ? { router_id: routerId } : undefined });
    return res.data?.data?.items || [];
  },

  async reserveDhcp(body: { mac_address: string; address?: string | null; server?: string | null; comment?: string | null }, routerId?: number): Promise<void> {
    await api.post('/v1/mikrotik/dhcp/reserve', body, { params: routerId ? { router_id: routerId } : undefined });
  },

  async blockDhcp(macAddress: string, routerId?: number): Promise<void> {
    await api.post('/v1/mikrotik/dhcp/block', null, { params: { mac_address: macAddress, ...(routerId ? { router_id: routerId } : {}) } });
  },

  async listFirewallRules(routerId?: number): Promise<MikrotikFirewallRule[]> {
    const res = await api.get('/v1/mikrotik/firewall/rules', { params: routerId ? { router_id: routerId } : undefined });
    return res.data?.data?.items || [];
  },

  async addFirewallRule(body: {
    chain: string;
    action: string;
    protocol?: string | null;
    src_address?: string | null;
    dst_address?: string | null;
    src_port?: string | null;
    dst_port?: string | null;
    in_interface?: string | null;
    out_interface?: string | null;
    src_mac_address?: string | null;
    comment?: string | null;
    disabled?: boolean;
  }, routerId?: number): Promise<void> {
    await api.post('/v1/mikrotik/firewall/rules', body, { params: routerId ? { router_id: routerId } : undefined });
  },

  async deleteFirewallRule(ruleId: string, routerId?: number): Promise<void> {
    await api.delete('/v1/mikrotik/firewall/rules', { params: { rule_id: ruleId, ...(routerId ? { router_id: routerId } : {}) } });
  },

  async setFirewallRuleEnabled(body: { rule_id: string; enabled: boolean }, routerId?: number): Promise<void> {
    await api.post('/v1/mikrotik/firewall/rules/enabled', body, { params: routerId ? { router_id: routerId } : undefined });
  },

  async moveFirewallRule(body: { rule_id: string; destination: string }, routerId?: number): Promise<void> {
    await api.post('/v1/mikrotik/firewall/rules/move', body, { params: routerId ? { router_id: routerId } : undefined });
  },

  async getLogs(params?: { log_type?: 'system' | 'firewall' | 'auth' | 'error' | 'all'; limit?: number; router_id?: number }): Promise<MikrotikLogEntry[]> {
    const res = await api.get('/v1/mikrotik/logs', { params });
    return res.data?.data?.items || [];
  },

  async listSimpleQueues(routerId?: number): Promise<MikrotikSimpleQueue[]> {
    const res = await api.get('/v1/mikrotik/qos/simple-queues', { params: routerId ? { router_id: routerId } : undefined });
    return res.data?.data?.items || [];
  },

  async addSimpleQueue(body: {
    name: string;
    target: string;
    max_limit_up: string;
    max_limit_down: string;
    comment?: string | null;
    disabled?: boolean;
  }, routerId?: number): Promise<void> {
    await api.post('/v1/mikrotik/qos/simple-queues', body, { params: routerId ? { router_id: routerId } : undefined });
  },

  async updateSimpleQueue(body: {
    queue_id: string;
    name?: string | null;
    target?: string | null;
    max_limit_up?: string | null;
    max_limit_down?: string | null;
    comment?: string | null;
    disabled?: boolean | null;
  }, routerId?: number): Promise<void> {
    await api.post('/v1/mikrotik/qos/simple-queues/update', body, { params: routerId ? { router_id: routerId } : undefined });
  },

  async listAlerts(params?: { skip?: number; limit?: number; acknowledged?: boolean }): Promise<AlertItem[]> {
    const res = await api.get('/v1/alerts/', { params });
    return res.data?.data?.items || [];
  },

  async ackAlert(alertId: string): Promise<void> {
    await api.post('/v1/alerts/ack', { alert_id: alertId });
  },

  async getInterfaces(routerId?: number): Promise<Record<string, string>[]> {
    const res = await api.get('/v1/mikrotik/interfaces', { params: routerId ? { router_id: routerId } : undefined });
    return res.data?.data || [];
  },

  async getDhcpLeasesLegacy(routerId?: number): Promise<Record<string, string>[]> {
    const res = await api.get('/v1/mikrotik/dhcp-leases', { params: routerId ? { router_id: routerId } : undefined });
    return res.data?.data || [];
  },

  async getActiveConnections(routerId?: number): Promise<Record<string, string>[]> {
    const res = await api.get('/v1/mikrotik/active-connections', { params: routerId ? { router_id: routerId } : undefined });
    return res.data?.data || [];
  },

  async getWirelessClients(routerId?: number): Promise<Record<string, string>[]> {
    const res = await api.get('/v1/mikrotik/wireless-clients', { params: routerId ? { router_id: routerId } : undefined });
    return res.data?.data || [];
  },

  async blockDevice(macAddress: string, routerId?: number): Promise<void> {
    await api.post('/v1/mikrotik/dhcp-lease/block', null, { params: { mac_address: macAddress, ...(routerId ? { router_id: routerId } : {}) } });
  },

  async unblockDevice(macAddress: string, routerId?: number): Promise<void> {
    await api.post('/v1/mikrotik/dhcp-lease/unblock', null, { params: { mac_address: macAddress, ...(routerId ? { router_id: routerId } : {}) } });
  },

  async blockIp(ipAddress: string, routerId?: number): Promise<void> {
    await api.post('/v1/mikrotik/firewall/block-ip', null, { params: { ip_address: ipAddress, ...(routerId ? { router_id: routerId } : {}) } });
  },

  async unblockIp(ipAddress: string, routerId?: number): Promise<void> {
    await api.post('/v1/mikrotik/firewall/unblock-ip', null, { params: { ip_address: ipAddress, ...(routerId ? { router_id: routerId } : {}) } });
  },

  async enableWireless(routerId?: number): Promise<void> {
    await api.post('/v1/mikrotik/wireless/enable', null, { params: routerId ? { router_id: routerId } : undefined });
  },

  async disableWireless(routerId?: number): Promise<void> {
    await api.post('/v1/mikrotik/wireless/disable', null, { params: routerId ? { router_id: routerId } : undefined });
  },

  async restartRouter(routerId?: number): Promise<void> {
    await api.post('/v1/mikrotik/restart', null, { params: routerId ? { router_id: routerId } : undefined });
  },

  async syncDevices(routerId?: number): Promise<void> {
    await api.post('/v1/mikrotik/sync-devices', null, { params: routerId ? { router_id: routerId } : undefined });
  },

  async listAccessUsers(userType: MikrotikAccessUserType, routerId?: number): Promise<MikrotikAccessUser[]> {
    const res = await api.get('/v1/mikrotik/access-users', { params: { user_type: userType, ...(routerId ? { router_id: routerId } : {}) } });
    return res.data?.data || [];
  },

  async createAccessUser(body: {
    user_type: MikrotikAccessUserType;
    username: string;
    password: string;
    profile?: string;
    quota_mb?: number | null;
    duration?: string | null;
  }, routerId?: number): Promise<void> {
    await api.post('/v1/mikrotik/access-users', body, { params: routerId ? { router_id: routerId } : undefined });
  },

  async deleteAccessUser(userType: MikrotikAccessUserType, username: string, routerId?: number): Promise<number> {
    const res = await api.delete('/v1/mikrotik/access-users', { params: { user_type: userType, username, ...(routerId ? { router_id: routerId } : {}) } });
    return res.data?.data?.deleted ?? 0;
  },

  async setAccessUserQuota(body: {
    user_type: MikrotikAccessUserType;
    username: string;
    quota_mb?: number | null;
  }, routerId?: number): Promise<void> {
    await api.put('/v1/mikrotik/access-users/quota', body, { params: routerId ? { router_id: routerId } : undefined });
  },

  async setAccessUserDuration(body: {
    user_type: MikrotikAccessUserType;
    username: string;
    duration?: string | null;
  }, routerId?: number): Promise<void> {
    await api.put('/v1/mikrotik/access-users/duration', body, { params: routerId ? { router_id: routerId } : undefined });
  },

  async listAccessSessions(userType: MikrotikAccessUserType, routerId?: number): Promise<MikrotikAccessSession[]> {
    const res = await api.get('/v1/mikrotik/access-sessions', { params: { user_type: userType, ...(routerId ? { router_id: routerId } : {}) } });
    return res.data?.data || [];
  },

  async disconnectAccessUser(userType: MikrotikAccessUserType, username: string, routerId?: number): Promise<number> {
    const res = await api.post('/v1/mikrotik/access-sessions/disconnect', null, {
      params: { user_type: userType, username, ...(routerId ? { router_id: routerId } : {}) },
    });
    return res.data?.data?.disconnected ?? 0;
  },
};

export const routersService = {
  async listRouters(): Promise<RouterConfigPublic[]> {
    const res = await api.get('/v1/routers/');
    return res.data?.data?.items || [];
  },

  async createRouter(body: {
    name: string;
    host: string;
    port: number;
    use_ssl: boolean;
    username: string;
    password?: string | null;
    is_active?: boolean;
  }): Promise<RouterConfigPublic> {
    const res = await api.post('/v1/routers/', body);
    return res.data?.data?.router;
  },

  async activateRouter(routerId: number): Promise<RouterConfigPublic> {
    const res = await api.post(`/v1/routers/${routerId}/activate`);
    return res.data?.data?.router;
  },

  async deleteRouter(routerId: number): Promise<void> {
    await api.delete(`/v1/routers/${routerId}`);
  },
};
