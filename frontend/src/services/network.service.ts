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
  async getStatus(): Promise<RouterStatus> {
    const res = await api.get('/v1/mikrotik/status');
    return res.data?.data;
  },

  async getInterfaces(): Promise<Record<string, string>[]> {
    const res = await api.get('/v1/mikrotik/interfaces');
    return res.data?.data || [];
  },

  async getDhcpLeases(): Promise<Record<string, string>[]> {
    const res = await api.get('/v1/mikrotik/dhcp-leases');
    return res.data?.data || [];
  },

  async getActiveConnections(): Promise<Record<string, string>[]> {
    const res = await api.get('/v1/mikrotik/active-connections');
    return res.data?.data || [];
  },

  async getWirelessClients(): Promise<Record<string, string>[]> {
    const res = await api.get('/v1/mikrotik/wireless-clients');
    return res.data?.data || [];
  },

  async blockDevice(macAddress: string): Promise<void> {
    await api.post('/v1/mikrotik/dhcp-lease/block', null, { params: { mac_address: macAddress } });
  },

  async unblockDevice(macAddress: string): Promise<void> {
    await api.post('/v1/mikrotik/dhcp-lease/unblock', null, { params: { mac_address: macAddress } });
  },

  async blockIp(ipAddress: string): Promise<void> {
    await api.post('/v1/mikrotik/firewall/block-ip', null, { params: { ip_address: ipAddress } });
  },

  async unblockIp(ipAddress: string): Promise<void> {
    await api.post('/v1/mikrotik/firewall/unblock-ip', null, { params: { ip_address: ipAddress } });
  },

  async enableWireless(): Promise<void> {
    await api.post('/v1/mikrotik/wireless/enable');
  },

  async disableWireless(): Promise<void> {
    await api.post('/v1/mikrotik/wireless/disable');
  },

  async restartRouter(): Promise<void> {
    await api.post('/v1/mikrotik/restart');
  },

  async syncDevices(): Promise<void> {
    await api.post('/v1/mikrotik/sync-devices');
  },
};
