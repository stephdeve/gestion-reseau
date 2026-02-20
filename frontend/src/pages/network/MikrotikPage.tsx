import React, { useEffect, useState } from 'react';
import {
  Box, Flex, Grid, Heading, Text, Button, Table, Thead, Tbody, Tr, Th, Td,
  Badge, Spinner, useColorModeValue, HStack, Icon, Alert, AlertIcon,
  Tabs, TabList, TabPanels, Tab, TabPanel, useToast, Stat, StatLabel,
  StatNumber, Card, CardBody, Divider, Input, FormControl, FormLabel, Code,
  Select, IconButton,
} from '@chakra-ui/react';
import {
  FiWifi, FiWifiOff, FiRefreshCw, FiShield, FiActivity, FiServer,
  FiAlertTriangle, FiCheckCircle, FiPlus, FiTrash2, FiLogOut,
} from 'react-icons/fi';
import {
  mikrotikService,
  type RouterStatus,
  type MikrotikAccessUserType,
  type MikrotikAccessUser,
  type MikrotikAccessSession,
  type MikrotikMonitoringSnapshot,
  type MikrotikManagedInterface,
  type MikrotikIpAddress,
  type MikrotikSubnet,
  type MikrotikDhcpLease,
  type MikrotikDhcpNetwork,
  type MikrotikDhcpPool,
  type MikrotikFirewallRule,
  type MikrotikLogEntry,
  type MikrotikSimpleQueue,
  type AlertItem,
} from '../../services/network.service';

const MikrotikPage: React.FC = () => {
  const [routerStatus, setRouterStatus] = useState<RouterStatus | null>(null);
  const [routerId, setRouterId] = useState<number | undefined>(undefined);
  const [interfaces, setInterfaces] = useState<any[]>([]);
  const [legacyDhcpLeases, setLegacyDhcpLeases] = useState<any[]>([]);
  const [wifiClients, setWifiClients] = useState<any[]>([]);
  const [connections, setConnections] = useState<any[]>([]);
  const [monitoring, setMonitoring] = useState<MikrotikMonitoringSnapshot | null>(null);
  const [monitoringIsLoading, setMonitoringIsLoading] = useState(false);
  const [managedIfaces, setManagedIfaces] = useState<MikrotikManagedInterface[]>([]);
  const [ifacesIsLoading, setIfacesIsLoading] = useState(false);
  const [selectedIface, setSelectedIface] = useState<string>('');
  const [selectedIfaceTraffic, setSelectedIfaceTraffic] = useState<Record<string, any> | null>(null);
  const [ipAddresses, setIpAddresses] = useState<MikrotikIpAddress[]>([]);
  const [subnets, setSubnets] = useState<MikrotikSubnet[]>([]);
  const [publicWanIp, setPublicWanIp] = useState<string | null>(null);
  const [ipIsLoading, setIpIsLoading] = useState(false);
  const [newIp, setNewIp] = useState({ address: '', iface: '', comment: '' });
  const [dhcpPools, setDhcpPools] = useState<MikrotikDhcpPool[]>([]);
  const [dhcpNetworks, setDhcpNetworks] = useState<MikrotikDhcpNetwork[]>([]);
  const [dhcpMgmtLeases, setDhcpMgmtLeases] = useState<MikrotikDhcpLease[]>([]);
  const [dhcpIsLoading, setDhcpIsLoading] = useState(false);
  const [fwRules, setFwRules] = useState<MikrotikFirewallRule[]>([]);
  const [fwIsLoading, setFwIsLoading] = useState(false);
  const [newFw, setNewFw] = useState({
    chain: 'input',
    action: 'accept',
    protocol: 'tcp',
    dst_port: '',
    src_address: '',
    dst_address: '',
    comment: '',
    disabled: false,
  });

  const [logType, setLogType] = useState<'all' | 'system' | 'firewall' | 'auth' | 'error'>('all');
  const [logs, setLogs] = useState<MikrotikLogEntry[]>([]);
  const [logsIsLoading, setLogsIsLoading] = useState(false);
  const [logsLimit, setLogsLimit] = useState('200');

  const [simpleQueues, setSimpleQueues] = useState<MikrotikSimpleQueue[]>([]);
  const [qosIsLoading, setQosIsLoading] = useState(false);
  const [newQueue, setNewQueue] = useState({
    name: '',
    target: '',
    up: '1M',
    down: '5M',
    comment: '',
  });

  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [alertsIsLoading, setAlertsIsLoading] = useState(false);
  const [showAckedAlerts, setShowAckedAlerts] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [wifiEnabled, setWifiEnabled] = useState(true);
  const [blockMac, setBlockMac] = useState('');
  const [blockIp, setBlockIp] = useState('');

  const [accessType, setAccessType] = useState<MikrotikAccessUserType>('hotspot');
  const [accessUsers, setAccessUsers] = useState<MikrotikAccessUser[]>([]);
  const [accessSessions, setAccessSessions] = useState<MikrotikAccessSession[]>([]);
  const [accessIsLoading, setAccessIsLoading] = useState(false);
  const [newAccessUser, setNewAccessUser] = useState({
    username: '',
    password: '',
    profile: 'default',
    quota_mb: '',
    duration: '',
  });

  const toast = useToast();
  const bg = useColorModeValue('gray.50', 'gray.900');
  const cardBg = useColorModeValue('white', 'gray.800');
  const border = useColorModeValue('gray.200', 'gray.700');

  const load = async (silent = false) => {
    if (!silent) setIsLoading(true);
    setIsRefreshing(true);
    try {
      const [status, ifaces, leases, wifi, conns] = await Promise.allSettled([
        mikrotikService.getStatus(routerId),
        mikrotikService.getInterfaces(routerId),
        mikrotikService.getDhcpLeasesLegacy(routerId),
        mikrotikService.getWirelessClients(routerId),
        mikrotikService.getActiveConnections(routerId),
      ]);
      if (status.status === 'fulfilled') setRouterStatus(status.value);
      if (ifaces.status === 'fulfilled') setInterfaces(ifaces.value);
      if (leases.status === 'fulfilled') setLegacyDhcpLeases(leases.value);
      if (wifi.status === 'fulfilled') setWifiClients(wifi.value);
      if (conns.status === 'fulfilled') setConnections(conns.value);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  const loadAlerts = async (silent = false) => {
    if (!silent) setAlertsIsLoading(true);
    try {
      const items = await mikrotikService.listAlerts({ limit: 200, acknowledged: showAckedAlerts ? undefined : false });
      setAlerts(items);
    } catch (e: any) {
      toast({ title: 'Erreur alertes', description: e.response?.data?.detail || e.message, status: 'error', duration: 4000 });
    } finally {
      if (!silent) setAlertsIsLoading(false);
    }
  };

  const loadQos = async () => {
    setQosIsLoading(true);
    try {
      const items = await mikrotikService.listSimpleQueues(routerId);
      setSimpleQueues(items);
    } catch (e: any) {
      toast({ title: 'Erreur QoS', description: e.response?.data?.detail || e.message, status: 'error', duration: 4000 });
    } finally {
      setQosIsLoading(false);
    }
  };

  const loadLogs = async () => {
    setLogsIsLoading(true);
    try {
      const lim = logsLimit.trim() ? parseInt(logsLimit.trim(), 10) : 200;
      const items = await mikrotikService.getLogs({
        log_type: logType,
        limit: Number.isNaN(lim as any) ? 200 : lim,
        ...(routerId ? { router_id: routerId } : {}),
      });
      setLogs(items);
    } catch (e: any) {
      toast({ title: 'Erreur logs', description: e.response?.data?.detail || e.message, status: 'error', duration: 4000 });
    } finally {
      setLogsIsLoading(false);
    }
  };

  const loadFirewall = async () => {
    setFwIsLoading(true);
    try {
      const items = await mikrotikService.listFirewallRules(routerId);
      setFwRules(items);
    } catch (e: any) {
      toast({ title: 'Erreur firewall', description: e.response?.data?.detail || e.message, status: 'error', duration: 4000 });
    } finally {
      setFwIsLoading(false);
    }
  };

  const loadDhcp = async () => {
    setDhcpIsLoading(true);
    try {
      const [poolsData, leasesData] = await Promise.all([
        mikrotikService.getDhcpPools(routerId),
        mikrotikService.getDhcpLeases(routerId),
      ]);
      setDhcpPools(poolsData.items || []);
      setDhcpNetworks(poolsData.networks || []);
      setDhcpMgmtLeases(leasesData || []);
    } catch (e: any) {
      toast({ title: 'Erreur DHCP', description: e.response?.data?.detail || e.message, status: 'error', duration: 4000 });
    } finally {
      setDhcpIsLoading(false);
    }
  };

  const loadIp = async () => {
    setIpIsLoading(true);
    try {
      const [ips, subs, pub] = await Promise.all([
        mikrotikService.listIpAddresses(routerId),
        mikrotikService.listSubnets(routerId),
        mikrotikService.getPublicWanIp(routerId),
      ]);
      setIpAddresses(ips);
      setSubnets(subs);
      setPublicWanIp(pub);
      if (!newIp.iface && managedIfaces.length > 0) {
        setNewIp((p) => ({ ...p, iface: managedIfaces[0].name || '' }));
      }
    } catch (e: any) {
      toast({ title: 'Erreur IP', description: e.response?.data?.detail || e.message, status: 'error', duration: 4000 });
    } finally {
      setIpIsLoading(false);
    }
  };

  const loadManagedIfaces = async () => {
    setIfacesIsLoading(true);
    try {
      const items = await mikrotikService.listManagedInterfaces(routerId);
      setManagedIfaces(items);
      if (!selectedIface && items.length > 0) {
        setSelectedIface(items[0].name || '');
      }
    } catch (e: any) {
      toast({ title: 'Erreur interfaces', description: e.response?.data?.detail || e.message, status: 'error', duration: 4000 });
    } finally {
      setIfacesIsLoading(false);
    }
  };

  const loadSelectedIfaceTraffic = async (silent = false) => {
    if (!selectedIface) return;
    try {
      const t = await mikrotikService.getInterfaceTraffic(selectedIface, routerId);
      setSelectedIfaceTraffic(t);
    } catch {
      if (!silent) {
        toast({ title: 'Erreur trafic', status: 'error', duration: 2500 });
      }
    }
  };

  const loadMonitoring = async (silent = false) => {
    if (!silent) setMonitoringIsLoading(true);
    try {
      const snap = await mikrotikService.getMonitoringSnapshot({ router_id: routerId });
      setMonitoring(snap);
    } catch (e: any) {
      toast({ title: 'Erreur monitoring', description: e.response?.data?.detail || e.message, status: 'error', duration: 4000 });
    } finally {
      setMonitoringIsLoading(false);
    }
  };

  const loadAccess = async () => {
    setAccessIsLoading(true);
    try {
      const [users, sessions] = await Promise.all([
        mikrotikService.listAccessUsers(accessType),
        mikrotikService.listAccessSessions(accessType),
      ]);
      setAccessUsers(users);
      setAccessSessions(sessions);
    } catch (e: any) {
      toast({ title: 'Erreur', description: e.response?.data?.detail || e.message, status: 'error', duration: 4000 });
    } finally {
      setAccessIsLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    loadMonitoring();
    const t = setInterval(() => loadMonitoring(true), 5000);
    return () => clearInterval(t);
  }, [routerId]);

  useEffect(() => {
    loadManagedIfaces();
  }, [routerId]);

  useEffect(() => {
    loadIp();
  }, [routerId]);

  useEffect(() => {
    loadDhcp();
  }, [routerId]);

  useEffect(() => {
    loadFirewall();
  }, [routerId]);

  useEffect(() => {
    loadLogs();
  }, [routerId, logType]);

  useEffect(() => {
    loadQos();
  }, [routerId]);

  useEffect(() => {
    loadAlerts();
    const t = setInterval(() => loadAlerts(true), 60_000);
    return () => clearInterval(t);
  }, [showAckedAlerts]);

  useEffect(() => {
    loadSelectedIfaceTraffic(true);
    const t = setInterval(() => loadSelectedIfaceTraffic(true), 2000);
    return () => clearInterval(t);
  }, [selectedIface, routerId]);

  useEffect(() => {
    loadAccess();
  }, [accessType]);

  const action = async (fn: () => Promise<any>, msg: string) => {
    try {
      await fn();
      toast({ title: msg, status: 'success', duration: 3000 });
      setTimeout(() => load(true), 1000);
    } catch (e: any) {
      toast({ title: 'Erreur', description: e.response?.data?.detail || e.message, status: 'error', duration: 4000 });
    }
  };

  const bytesToMb = (v?: string) => {
    const n = v ? parseInt(v, 10) : 0;
    if (!n || Number.isNaN(n)) return '—';
    return `${Math.round(n / 1024 / 1024)} MB`;
  };

  const bpsToHuman = (v?: string) => {
    const n = v ? parseInt(v, 10) : 0;
    if (!n || Number.isNaN(n)) return '—';
    if (n > 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)} Gbps`;
    if (n > 1_000_000) return `${(n / 1_000_000).toFixed(2)} Mbps`;
    if (n > 1_000) return `${(n / 1_000).toFixed(2)} Kbps`;
    return `${n} bps`;
  };

  const sessionUsername = (s: MikrotikAccessSession) => (accessType === 'hotspot' ? s.user : s.name) || '—';

  const handleCreateAccessUser = async () => {
    if (!newAccessUser.username || !newAccessUser.password) {
      toast({ title: 'Username et mot de passe requis', status: 'warning', duration: 3000 });
      return;
    }
    const quotaMb = newAccessUser.quota_mb.trim() ? parseInt(newAccessUser.quota_mb.trim(), 10) : null;
    const duration = newAccessUser.duration.trim() ? newAccessUser.duration.trim() : null;

    await action(
      () =>
        mikrotikService.createAccessUser({
          user_type: accessType,
          username: newAccessUser.username.trim(),
          password: newAccessUser.password,
          profile: newAccessUser.profile || 'default',
          quota_mb: Number.isNaN(quotaMb as any) ? null : quotaMb,
          duration,
        }),
      'Utilisateur créé'
    );

    setNewAccessUser({ username: '', password: '', profile: 'default', quota_mb: '', duration: '' });
    await loadAccess();
  };

  const handleDeleteAccessUser = async (username: string) => {
    if (!confirm(`Supprimer l'utilisateur "${username}" ?`)) return;
    await action(() => mikrotikService.deleteAccessUser(accessType, username), 'Utilisateur supprimé');
    await loadAccess();
  };

  const handleSetQuota = async (username: string, quotaMb?: number | null) => {
    await action(
      () => mikrotikService.setAccessUserQuota({ user_type: accessType, username, quota_mb: quotaMb ?? null }),
      'Quota mis à jour'
    );
    await loadAccess();
  };

  const handleSetDuration = async (username: string, duration?: string | null) => {
    await action(
      () => mikrotikService.setAccessUserDuration({ user_type: accessType, username, duration: duration ?? null }),
      'Durée mise à jour'
    );
    await loadAccess();
  };

  const handleDisconnect = async (username: string) => {
    await action(() => mikrotikService.disconnectAccessUser(accessType, username), 'Utilisateur déconnecté');
    await loadAccess();
  };

  const handleToggleIface = async (ifaceName: string, enabled: boolean) => {
    await action(() => mikrotikService.setInterfaceState({ interface: ifaceName, enabled }, routerId), 'Interface mise à jour');
    await loadManagedIfaces();
  };

  const handleEditIfaceComment = async (ifaceName: string, current?: string) => {
    const v = prompt('Description / commentaire :', current || '');
    if (v === null) return;
    await action(() => mikrotikService.setInterfaceComment({ interface: ifaceName, comment: v }, routerId), 'Description mise à jour');
    await loadManagedIfaces();
  };

  const handleAddIp = async () => {
    if (!newIp.address || !newIp.iface) {
      toast({ title: 'Adresse et interface requises', status: 'warning', duration: 3000 });
      return;
    }
    await action(
      () => mikrotikService.addIpAddress({ address: newIp.address.trim(), interface: newIp.iface, comment: newIp.comment || null }, routerId),
      'IP ajoutée'
    );
    setNewIp({ address: '', iface: newIp.iface, comment: '' });
    await loadIp();
  };

  const handleDeleteIp = async (ip: MikrotikIpAddress) => {
    const label = ip.address || ip['.id'] || '';
    if (!confirm(`Supprimer IP ${label} ?`)) return;
    await action(
      () => mikrotikService.deleteIpAddress({ address_id: ip['.id'], address: ip.address }, routerId),
      'IP supprimée'
    );
    await loadIp();
  };

  const handleReserveLease = async (lease: MikrotikDhcpLease) => {
    const mac = lease['mac-address'];
    if (!mac) {
      toast({ title: 'MAC manquante', status: 'warning', duration: 2500 });
      return;
    }
    await action(
      () => mikrotikService.reserveDhcp({ mac_address: mac, comment: lease.comment || null }, routerId),
      'Réservation DHCP appliquée'
    );
    await loadDhcp();
  };

  const handleBlockLease = async (lease: MikrotikDhcpLease) => {
    const mac = lease['mac-address'];
    if (!mac) {
      toast({ title: 'MAC manquante', status: 'warning', duration: 2500 });
      return;
    }
    await action(() => mikrotikService.blockDhcp(mac, routerId), 'Appareil bloqué');
  };

  const handleToggleFirewallRule = async (rule: MikrotikFirewallRule) => {
    const id = rule['.id'];
    if (!id) return;
    const disabled = String(rule.disabled).toLowerCase() === 'true';
    const enabled = disabled;
    if (!confirm(`Confirmer la modification: ${enabled ? 'activer' : 'désactiver'} la règle ${id} ?`)) return;
    await action(
      () => mikrotikService.setFirewallRuleEnabled({ rule_id: id, enabled }, routerId),
      'Règle mise à jour'
    );
    await loadFirewall();
  };

  const handleAddQueue = async () => {
    if (!newQueue.name.trim() || !newQueue.target.trim()) {
      toast({ title: 'Nom et cible requis', status: 'warning', duration: 2500 });
      return;
    }
    if (!confirm("Confirmer l'ajout de cette limitation QoS ?")) return;
    await action(
      () => mikrotikService.addSimpleQueue({
        name: newQueue.name.trim(),
        target: newQueue.target.trim(),
        max_limit_up: newQueue.up.trim(),
        max_limit_down: newQueue.down.trim(),
        comment: newQueue.comment.trim() || null,
      }, routerId),
      'Limitation ajoutée'
    );
    setNewQueue({ name: '', target: '', up: newQueue.up, down: newQueue.down, comment: '' });
    await loadQos();
  };

  const handleAckAlert = async (a: AlertItem) => {
    if (!confirm(`Acquitter l'alerte: ${a.title} ?`)) return;
    await action(() => mikrotikService.ackAlert(a.id), 'Alerte acquittée');
    await loadAlerts(true);
  };

  const handleEditQueueLimits = async (q: MikrotikSimpleQueue) => {
    const id = q['.id'];
    if (!id) return;
    const current = String(q['max-limit'] || '');
    const parts = current.includes('/') ? current.split('/') : ['', ''];
    const up = prompt('Nouvelle limite upload (ex: 2M):', parts[0] || '');
    if (up === null) return;
    const down = prompt('Nouvelle limite download (ex: 10M):', parts[1] || '');
    if (down === null) return;
    if (!confirm(`Confirmer la modification des limites pour ${q.name || id} ?`)) return;
    await action(
      () => mikrotikService.updateSimpleQueue({ queue_id: id, max_limit_up: up.trim(), max_limit_down: down.trim() }, routerId),
      'Limites mises à jour'
    );
    await loadQos();
  };

  const handleAssociateIpToQueue = async (q: MikrotikSimpleQueue) => {
    const id = q['.id'];
    if (!id) return;
    const v = prompt('IP cible (ex: 192.168.88.10/32):', q.target || '');
    if (v === null) return;
    if (!confirm(`Confirmer l'association IP pour ${q.name || id} ?`)) return;
    await action(
      () => mikrotikService.updateSimpleQueue({ queue_id: id, target: v.trim() }, routerId),
      'Cible mise à jour'
    );
    await loadQos();
  };

  const handleDeleteFirewallRule = async (rule: MikrotikFirewallRule) => {
    const id = rule['.id'];
    if (!id) return;
    if (!confirm(`⚠️ Confirmer la suppression de la règle ${id} ?`)) return;
    await action(() => mikrotikService.deleteFirewallRule(id, routerId), 'Règle supprimée');
    await loadFirewall();
  };

  const handleMoveFirewallRule = async (rule: MikrotikFirewallRule, direction: 'up' | 'down') => {
    const id = rule['.id'];
    if (!id) return;
    const idx = fwRules.findIndex((r) => r['.id'] === id);
    if (idx < 0) return;
    const destIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (destIdx < 0 || destIdx >= fwRules.length) return;
    const destinationId = fwRules[destIdx]?.['.id'];
    if (!destinationId) return;
    if (!confirm(`Confirmer le réordonnancement: déplacer ${id} ${direction === 'up' ? 'au-dessus' : 'en-dessous'} de ${destinationId} ?`)) return;
    await action(
      () => mikrotikService.moveFirewallRule({ rule_id: id, destination: destinationId }, routerId),
      'Règles réordonnées'
    );
    await loadFirewall();
  };

  const handleAddFirewallRule = async () => {
    if (!confirm("Confirmer l'ajout de cette règle firewall ?")) return;
    await action(
      () =>
        mikrotikService.addFirewallRule(
          {
            chain: newFw.chain,
            action: newFw.action,
            protocol: newFw.protocol || null,
            dst_port: newFw.dst_port || null,
            src_address: newFw.src_address || null,
            dst_address: newFw.dst_address || null,
            comment: newFw.comment || null,
            disabled: !!newFw.disabled,
          },
          routerId
        ),
      'Règle ajoutée'
    );
    setNewFw((p) => ({ ...p, dst_port: '', src_address: '', dst_address: '', comment: '' }));
    await loadFirewall();
  };

  if (isLoading) {
    return (
      <Flex h="60vh" align="center" justify="center">
        <Spinner size="xl" color="brand.500" />
      </Flex>
    );
  }

  return (
    <Box bg={bg} minH="100vh" p={6}>
      <Flex justify="space-between" align="center" mb={6}>
        <Box>
          <Heading size="lg">Gestion MikroTik</Heading>
          <Text color="gray.500" mt={1}>Administration du routeur réseau</Text>
        </Box>
        <Button leftIcon={<FiRefreshCw />} variant="outline" size="sm" isLoading={isRefreshing} onClick={() => load(true)}>
          Actualiser
        </Button>
      </Flex>

      {/* Supervision temps réel */}
      <Box bg={cardBg} borderRadius="xl" borderWidth="1px" borderColor={border} p={5} mb={6}>
        <Flex justify="space-between" align="center" mb={4}>
          <Text fontWeight="semibold" fontSize="lg">Supervision en temps réel</Text>
          <Button leftIcon={<FiRefreshCw />} size="sm" variant="outline" isLoading={monitoringIsLoading} onClick={() => loadMonitoring()}>
            Rafraîchir
          </Button>
        </Flex>

        <Grid templateColumns={{ base: '1fr', md: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }} gap={4}>
          <Card>
            <CardBody>
              <Stat>
                <StatLabel>Trafic entrant</StatLabel>
                <StatNumber fontSize="xl">{bpsToHuman(monitoring?.traffic?.['rx-bits-per-second'])}</StatNumber>
              </Stat>
            </CardBody>
          </Card>
          <Card>
            <CardBody>
              <Stat>
                <StatLabel>Trafic sortant</StatLabel>
                <StatNumber fontSize="xl">{bpsToHuman(monitoring?.traffic?.['tx-bits-per-second'])}</StatNumber>
              </Stat>
            </CardBody>
          </Card>
          <Card>
            <CardBody>
              <Stat>
                <StatLabel>CPU</StatLabel>
                <StatNumber fontSize="xl">{monitoring?.system?.['cpu-load'] ? `${monitoring.system['cpu-load']}%` : '—'}</StatNumber>
              </Stat>
            </CardBody>
          </Card>
          <Card>
            <CardBody>
              <Stat>
                <StatLabel>RAM libre</StatLabel>
                <StatNumber fontSize="xl">
                  {monitoring?.system?.['free-memory']
                    ? `${Math.round(parseInt(monitoring.system['free-memory'], 10) / 1024 / 1024)} Mo`
                    : '—'}
                </StatNumber>
              </Stat>
            </CardBody>
          </Card>
        </Grid>

        <Grid templateColumns={{ base: '1fr', md: 'repeat(3, 1fr)' }} gap={4} mt={4}>
          <Card>
            <CardBody>
              <HStack justify="space-between">
                <Text color="gray.500">Température</Text>
                <Badge colorScheme={monitoring?.temperature ? 'orange' : 'gray'}>
                  {monitoring?.temperature || 'Non supportée'}
                </Badge>
              </HStack>
            </CardBody>
          </Card>
          <Card>
            <CardBody>
              <HStack justify="space-between">
                <Text color="gray.500">WAN</Text>
                <Badge colorScheme={monitoring?.wan?.up ? 'green' : 'red'}>
                  {monitoring?.wan?.up ? 'UP' : 'DOWN'}
                </Badge>
              </HStack>
              <Text fontSize="sm" color="gray.500" mt={1}>
                Gateway: <Code>{monitoring?.wan?.gateway || '—'}</Code>
              </Text>
            </CardBody>
          </Card>
          <Card>
            <CardBody>
              <HStack justify="space-between">
                <Text color="gray.500">Interfaces</Text>
                <HStack>
                  <Badge colorScheme="green">{monitoring?.interfaces?.active?.length ?? 0} actives</Badge>
                  <Badge colorScheme="gray">{monitoring?.interfaces?.inactive?.length ?? 0} inactives</Badge>
                </HStack>
              </HStack>
            </CardBody>
          </Card>
        </Grid>
      </Box>

      {/* Router Status */}
      {routerStatus && (
        <Alert
          status={routerStatus.connected ? 'success' : 'error'}
          borderRadius="xl" mb={6} variant="left-accent"
        >
          <AlertIcon />
          <Box flex="1">
            <Text fontWeight="bold">
              {routerStatus.connected ? ' Routeur connecté' : ' Routeur hors ligne'}
              {routerStatus.mock_mode && ' (mode démonstration)'}
            </Text>
            {routerStatus.system && (
              <HStack spacing={4} mt={1} fontSize="sm" color="gray.600">
                <Text>Version : <Code>{routerStatus.system.version}</Code></Text>
                <Text>Uptime : <Code>{routerStatus.system.uptime}</Code></Text>
                <Text>CPU : <Code>{routerStatus.system['cpu-load']}%</Code></Text>
                <Text>RAM libre : <Code>{Math.round(parseInt(routerStatus.system['free-memory'] || '0') / 1024 / 1024)} Mo</Code></Text>
              </HStack>
            )}
          </Box>
        </Alert>
      )}

      {/* Quick actions */}
      <Box bg={cardBg} borderRadius="xl" borderWidth="1px" borderColor={border} p={5} mb={6}>
        <Text fontWeight="semibold" mb={4} fontSize="lg">Actions rapides</Text>
        <Grid templateColumns={{ base: '1fr', md: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' }} gap={4}>
          {/* Toggle WiFi */}
          <Box borderWidth="1px" borderRadius="lg" p={4} borderColor={border}>
            <Text fontWeight="medium" mb={2}>Wi-Fi</Text>
            <HStack>
              <Button leftIcon={<FiWifi />} colorScheme="green" size="sm"
                onClick={() => action(mikrotikService.enableWireless, 'Wi-Fi activé')}>
                Activer
              </Button>
              <Button leftIcon={<FiWifiOff />} colorScheme="orange" size="sm"
                onClick={() => action(mikrotikService.disableWireless, 'Wi-Fi désactivé')}>
                Désactiver
              </Button>
            </HStack>
          </Box>

          {/* Block MAC */}
          <Box borderWidth="1px" borderRadius="lg" p={4} borderColor={border}>
            <Text fontWeight="medium" mb={2}>Bloquer par MAC</Text>
            <HStack>
              <Input size="sm" fontFamily="mono" placeholder="AA:BB:CC:DD:EE:FF"
                value={blockMac} onChange={e => setBlockMac(e.target.value)} />
              <Button size="sm" colorScheme="red"
                onClick={() => action(() => mikrotikService.blockDevice(blockMac), `MAC ${blockMac} bloquée`)}>
                Bloquer
              </Button>
              <Button size="sm" colorScheme="gray"
                onClick={() => action(() => mikrotikService.unblockDevice(blockMac), `MAC ${blockMac} débloquée`)}>
                Débloquer
              </Button>
            </HStack>
          </Box>

          {/* Block IP */}
          <Box borderWidth="1px" borderRadius="lg" p={4} borderColor={border}>
            <Text fontWeight="medium" mb={2}>Bloquer par IP</Text>
            <HStack>
              <Input size="sm" fontFamily="mono" placeholder="192.168.88.10"
                value={blockIp} onChange={e => setBlockIp(e.target.value)} />
              <Button size="sm" colorScheme="red"
                onClick={() => action(() => mikrotikService.blockIp(blockIp), `IP ${blockIp} bloquée`)}>
                Bloquer
              </Button>
              <Button size="sm" colorScheme="gray"
                onClick={() => action(() => mikrotikService.unblockIp(blockIp), `IP ${blockIp} débloquée`)}>
                Débloquer
              </Button>
            </HStack>
          </Box>
        </Grid>
      </Box>

      {/* Data tables */}
      <Box bg={cardBg} borderRadius="xl" borderWidth="1px" borderColor={border} overflow="hidden">
        <Tabs colorScheme="blue">
          <TabList px={4} pt={2} borderBottomWidth="1px" borderColor={border}>
            <Tab>Interfaces ({interfaces.length})</Tab>
            <Tab>Baux DHCP ({legacyDhcpLeases.length})</Tab>
            <Tab>Clients Wi-Fi ({wifiClients.length})</Tab>
            <Tab>Connexions actives ({connections.length})</Tab>
            <Tab>Hotspot / PPPoE</Tab>
            <Tab>Gestion interfaces</Tab>
            <Tab>Adresses IP</Tab>
            <Tab>DHCP</Tab>
            <Tab>Firewall</Tab>
            <Tab>Logs</Tab>
            <Tab>Queue / QoS</Tab>
            <Tab>Alertes</Tab>
          </TabList>
          <TabPanels>
            {/* Interfaces */}
            <TabPanel p={0}>
              <Box overflowX="auto">
                <Table size="sm">
                  <Thead bg={useColorModeValue('gray.50', 'gray.700')}>
                    <Tr><Th>Nom</Th><Th>Type</Th><Th>MAC</Th><Th>État</Th></Tr>
                  </Thead>
                  <Tbody>
                    {interfaces.map((iface, i) => (
                      <Tr key={i} _hover={{ bg: useColorModeValue('gray.50', 'gray.700') }}>
                        <Td fontWeight="medium">{iface.name}</Td>
                        <Td><Badge>{iface.type}</Badge></Td>
                        <Td fontFamily="mono" fontSize="sm">{iface['mac-address'] || '—'}</Td>
                        <Td>
                          <Badge colorScheme={iface.running === 'true' ? 'green' : 'red'}>
                            {iface.running === 'true' ? 'Actif' : iface.disabled === 'true' ? 'Désactivé' : 'Inactif'}
                          </Badge>
                        </Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              </Box>
            </TabPanel>

            {/* DHCP Leases */}
            <TabPanel p={0}>
              <Box overflowX="auto">
                <Table size="sm">
                  <Thead bg={useColorModeValue('gray.50', 'gray.700')}>
                    <Tr><Th>MAC</Th><Th>IP</Th><Th>Hostname</Th><Th>Statut</Th><Th>Actions</Th></Tr>
                  </Thead>
                  <Tbody>
                    {legacyDhcpLeases.map((l, i) => (
                      <Tr key={i} _hover={{ bg: useColorModeValue('gray.50', 'gray.700') }}>
                        <Td fontFamily="mono" fontSize="sm">{l['mac-address']}</Td>
                        <Td fontFamily="mono" fontSize="sm">{l.address}</Td>
                        <Td>{l['host-name'] || '—'}</Td>
                        <Td><Badge colorScheme={l.status === 'bound' ? 'green' : 'gray'}>{l.status}</Badge></Td>
                        <Td>
                          <Button size="xs" colorScheme="red" variant="ghost"
                            onClick={() => action(() => mikrotikService.blockDevice(l['mac-address']), `${l['mac-address']} bloquée`)}>
                            Bloquer
                          </Button>
                        </Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              </Box>
            </TabPanel>

            {/* WiFi clients */}
            <TabPanel p={0}>
              <Box overflowX="auto">
                <Table size="sm">
                  <Thead bg={useColorModeValue('gray.50', 'gray.700')}>
                    <Tr><Th>Interface</Th><Th>MAC</Th><Th>Signal</Th><Th>Débit</Th><Th>Actions</Th></Tr>
                  </Thead>
                  <Tbody>
                    {wifiClients.length === 0
                      ? <Tr><Td colSpan={5} textAlign="center" py={6} color="gray.400">Aucun client Wi-Fi</Td></Tr>
                      : wifiClients.map((c, i) => (
                        <Tr key={i}>
                          <Td>{c.interface}</Td>
                          <Td fontFamily="mono" fontSize="sm">{c['mac-address']}</Td>
                          <Td>{c['signal-strength']} dBm</Td>
                          <Td>{c['tx-rate']}</Td>
                          <Td>
                            <Button size="xs" colorScheme="red" variant="ghost"
                              onClick={() => action(() => mikrotikService.blockDevice(c['mac-address']), 'Client bloqué')}>
                              Bloquer
                            </Button>
                          </Td>
                        </Tr>
                      ))}
                  </Tbody>
                </Table>
              </Box>
            </TabPanel>

            {/* Active connections */}
            <TabPanel p={0}>
              <Box overflowX="auto">
                <Table size="sm">
                  <Thead bg={useColorModeValue('gray.50', 'gray.700')}>
                    <Tr><Th>Source</Th><Th>Destination</Th><Th>Protocole</Th></Tr>
                  </Thead>
                  <Tbody>
                    {connections.length === 0
                      ? <Tr><Td colSpan={3} textAlign="center" py={6} color="gray.400">Aucune connexion active</Td></Tr>
                      : connections.slice(0, 50).map((c, i) => (
                        <Tr key={i} _hover={{ bg: useColorModeValue('gray.50', 'gray.700') }}>
                          <Td fontFamily="mono" fontSize="sm">{c['src-address']}</Td>
                          <Td fontFamily="mono" fontSize="sm">{c['dst-address']}</Td>
                          <Td><Badge colorScheme={c.protocol === 'tcp' ? 'blue' : 'orange'}>{c.protocol}</Badge></Td>
                        </Tr>
                      ))}
                  </Tbody>
                </Table>
              </Box>
            </TabPanel>

            {/* Hotspot / PPPoE user management */}
            <TabPanel p={4}>
              <Flex justify="space-between" align="center" mb={4} gap={3} flexWrap="wrap">
                <HStack spacing={3}>
                  <Text fontWeight="semibold">Gestion des utilisateurs</Text>
                  <Select
                    size="sm"
                    value={accessType}
                    onChange={(e) => setAccessType(e.target.value as MikrotikAccessUserType)}
                    w="180px"
                  >
                    <option value="hotspot">Hotspot</option>
                    <option value="pppoe">PPPoE</option>
                  </Select>
                </HStack>
                <HStack>
                  <Button leftIcon={<FiRefreshCw />} size="sm" variant="outline" isLoading={accessIsLoading} onClick={loadAccess}>
                    Actualiser
                  </Button>
                </HStack>
              </Flex>

              <Box borderWidth="1px" borderRadius="lg" borderColor={border} p={4} mb={5}>
                <Text fontWeight="medium" mb={3}>Créer un utilisateur</Text>
                <Grid templateColumns={{ base: '1fr', md: 'repeat(6, 1fr)' }} gap={3} alignItems="end">
                  <FormControl>
                    <FormLabel>Username</FormLabel>
                    <Input size="sm" value={newAccessUser.username} onChange={(e) => setNewAccessUser(p => ({ ...p, username: e.target.value }))} />
                  </FormControl>
                  <FormControl>
                    <FormLabel>Mot de passe</FormLabel>
                    <Input size="sm" value={newAccessUser.password} onChange={(e) => setNewAccessUser(p => ({ ...p, password: e.target.value }))} />
                  </FormControl>
                  <FormControl>
                    <FormLabel>Profil</FormLabel>
                    <Input size="sm" value={newAccessUser.profile} onChange={(e) => setNewAccessUser(p => ({ ...p, profile: e.target.value }))} />
                  </FormControl>
                  <FormControl>
                    <FormLabel>Quota (MB)</FormLabel>
                    <Input size="sm" placeholder="ex: 1024" value={newAccessUser.quota_mb} onChange={(e) => setNewAccessUser(p => ({ ...p, quota_mb: e.target.value }))} />
                  </FormControl>
                  <FormControl>
                    <FormLabel>Durée (limit-uptime)</FormLabel>
                    <Input size="sm" placeholder="ex: 1h, 1d, 00:30:00" value={newAccessUser.duration} onChange={(e) => setNewAccessUser(p => ({ ...p, duration: e.target.value }))} />
                  </FormControl>
                  <Button leftIcon={<FiPlus />} colorScheme="blue" size="sm" onClick={handleCreateAccessUser}>
                    Créer
                  </Button>
                </Grid>
              </Box>

              <Grid templateColumns={{ base: '1fr', lg: '1fr 1fr' }} gap={5}>
                <Box borderWidth="1px" borderRadius="lg" borderColor={border} overflow="hidden">
                  <Flex px={4} py={3} justify="space-between" align="center" borderBottomWidth="1px" borderColor={border}>
                    <Text fontWeight="medium">Utilisateurs ({accessUsers.length})</Text>
                  </Flex>
                  <Box overflowX="auto">
                    <Table size="sm">
                      <Thead bg={useColorModeValue('gray.50', 'gray.700')}>
                        <Tr>
                          <Th>Username</Th>
                          <Th>Profil</Th>
                          <Th>Quota</Th>
                          <Th>Durée</Th>
                          <Th>Actions</Th>
                        </Tr>
                      </Thead>
                      <Tbody>
                        {accessUsers.length === 0 ? (
                          <Tr><Td colSpan={5} textAlign="center" py={6} color="gray.400">Aucun utilisateur</Td></Tr>
                        ) : accessUsers.map((u) => (
                          <Tr key={u['.id'] || u.name} _hover={{ bg: useColorModeValue('gray.50', 'gray.700') }}>
                            <Td fontWeight="medium">{u.name}</Td>
                            <Td>{u.profile || 'default'}</Td>
                            <Td>{bytesToMb(u['limit-bytes-total'])}</Td>
                            <Td>{u['limit-uptime'] || '—'}</Td>
                            <Td>
                              <HStack spacing={1}>
                                <IconButton
                                  aria-label="Quota"
                                  icon={<FiShield />}
                                  size="xs"
                                  variant="ghost"
                                  onClick={() => {
                                    const v = prompt('Quota en MB (laisser vide pour supprimer la limite):');
                                    const mb = v && v.trim() ? parseInt(v.trim(), 10) : null;
                                    handleSetQuota(u.name, Number.isNaN(mb as any) ? null : mb);
                                  }}
                                />
                                <IconButton
                                  aria-label="Durée"
                                  icon={<FiActivity />}
                                  size="xs"
                                  variant="ghost"
                                  onClick={() => {
                                    const v = prompt("Durée (ex: 1h, 1d, 00:30:00) - vide pour enlever:");
                                    const dur = v && v.trim() ? v.trim() : null;
                                    handleSetDuration(u.name, dur);
                                  }}
                                />
                                <IconButton
                                  aria-label="Déconnecter"
                                  icon={<FiLogOut />}
                                  size="xs"
                                  variant="ghost"
                                  onClick={() => handleDisconnect(u.name)}
                                />
                                <IconButton
                                  aria-label="Supprimer"
                                  icon={<FiTrash2 />}
                                  size="xs"
                                  variant="ghost"
                                  colorScheme="red"
                                  onClick={() => handleDeleteAccessUser(u.name)}
                                />
                              </HStack>
                            </Td>
                          </Tr>
                        ))}
                      </Tbody>
                    </Table>
                  </Box>
                </Box>

                <Box borderWidth="1px" borderRadius="lg" borderColor={border} overflow="hidden">
                  <Flex px={4} py={3} justify="space-between" align="center" borderBottomWidth="1px" borderColor={border}>
                    <Text fontWeight="medium">Sessions actives ({accessSessions.length})</Text>
                  </Flex>
                  <Box overflowX="auto">
                    <Table size="sm">
                      <Thead bg={useColorModeValue('gray.50', 'gray.700')}>
                        <Tr>
                          <Th>Utilisateur</Th>
                          <Th>IP</Th>
                          <Th>MAC</Th>
                          <Th>Uptime</Th>
                          <Th>Data</Th>
                          <Th>Actions</Th>
                        </Tr>
                      </Thead>
                      <Tbody>
                        {accessSessions.length === 0 ? (
                          <Tr><Td colSpan={6} textAlign="center" py={6} color="gray.400">Aucune session active</Td></Tr>
                        ) : accessSessions.map((s) => {
                          const uname = sessionUsername(s);
                          const mac = accessType === 'hotspot' ? s['mac-address'] : s['caller-id'];
                          const data = `${bytesToMb(s['bytes-in'])} / ${bytesToMb(s['bytes-out'])}`;
                          return (
                            <Tr key={s['.id'] || `${uname}-${s.address}`} _hover={{ bg: useColorModeValue('gray.50', 'gray.700') }}>
                              <Td fontWeight="medium">{uname}</Td>
                              <Td fontFamily="mono" fontSize="sm">{s.address || '—'}</Td>
                              <Td fontFamily="mono" fontSize="sm">{mac || '—'}</Td>
                              <Td>{s.uptime || '—'}</Td>
                              <Td fontSize="sm">{data}</Td>
                              <Td>
                                <Button size="xs" colorScheme="red" variant="ghost" onClick={() => handleDisconnect(uname)}>
                                  Déconnecter
                                </Button>
                              </Td>
                            </Tr>
                          );
                        })}
                      </Tbody>
                    </Table>
                  </Box>
                </Box>
              </Grid>
            </TabPanel>

            {/* Interfaces management */}
            <TabPanel p={4}>
              <Flex justify="space-between" align="center" mb={4} gap={3} flexWrap="wrap">
                <Text fontWeight="semibold">Gestion des interfaces réseau</Text>
                <HStack>
                  <Button leftIcon={<FiRefreshCw />} size="sm" variant="outline" isLoading={ifacesIsLoading} onClick={loadManagedIfaces}>
                    Actualiser
                  </Button>
                </HStack>
              </Flex>

              <Grid templateColumns={{ base: '1fr', lg: '2fr 1fr' }} gap={5}>
                <Box borderWidth="1px" borderRadius="lg" borderColor={border} overflow="hidden">
                  <Box overflowX="auto">
                    <Table size="sm">
                      <Thead bg={useColorModeValue('gray.50', 'gray.700')}>
                        <Tr>
                          <Th>Nom</Th>
                          <Th>Type</Th>
                          <Th>Description</Th>
                          <Th>État</Th>
                          <Th>Erreurs</Th>
                          <Th>Actions</Th>
                        </Tr>
                      </Thead>
                      <Tbody>
                        {managedIfaces.length === 0 ? (
                          <Tr><Td colSpan={6} textAlign="center" py={8} color="gray.400">Aucune interface</Td></Tr>
                        ) : managedIfaces.map((i) => {
                          const name = i.name || '';
                          const isRunning = String(i.running).toLowerCase() === 'true';
                          const isDisabled = String(i.disabled).toLowerCase() === 'true';
                          const enabled = !isDisabled;
                          const errs = `${i['rx-errors'] || '0'}/${i['tx-errors'] || '0'}`;
                          const drops = `${i['rx-drops'] || '0'}/${i['tx-drops'] || '0'}`;
                          return (
                            <Tr key={name} _hover={{ bg: useColorModeValue('gray.50', 'gray.700') }}>
                              <Td fontWeight="medium">
                                <Button size="xs" variant="ghost" onClick={() => setSelectedIface(name)}>
                                  {name}
                                </Button>
                              </Td>
                              <Td><Badge>{i.type || '—'}</Badge></Td>
                              <Td>{i.comment || '—'}</Td>
                              <Td>
                                <Badge colorScheme={enabled ? (isRunning ? 'green' : 'orange') : 'red'}>
                                  {enabled ? (isRunning ? 'UP' : 'DOWN') : 'DISABLED'}
                                </Badge>
                              </Td>
                              <Td>
                                <Text fontSize="xs" color="gray.500">Err RX/TX: <Code>{errs}</Code></Text>
                                <Text fontSize="xs" color="gray.500">Drops RX/TX: <Code>{drops}</Code></Text>
                              </Td>
                              <Td>
                                <HStack spacing={1}>
                                  <IconButton
                                    aria-label="Activer/Désactiver"
                                    icon={enabled ? <FiWifiOff /> : <FiWifi />}
                                    size="xs"
                                    variant="ghost"
                                    onClick={() => handleToggleIface(name, !enabled)}
                                  />
                                  <IconButton
                                    aria-label="Modifier description"
                                    icon={<FiActivity />}
                                    size="xs"
                                    variant="ghost"
                                    onClick={() => handleEditIfaceComment(name, i.comment)}
                                  />
                                </HStack>
                              </Td>
                            </Tr>
                          );
                        })}
                      </Tbody>
                    </Table>
                  </Box>
                </Box>

                <Box borderWidth="1px" borderRadius="lg" borderColor={border} p={4}>
                  <Text fontWeight="medium" mb={3}>Débit en temps réel</Text>
                  <FormControl mb={3}>
                    <FormLabel>Interface</FormLabel>
                    <Select size="sm" value={selectedIface} onChange={(e) => setSelectedIface(e.target.value)}>
                      {managedIfaces.map((i) => (
                        <option key={i.name} value={i.name}>{i.name}</option>
                      ))}
                    </Select>
                  </FormControl>
                  <Divider mb={3} />
                  <Text fontSize="sm" color="gray.500">RX</Text>
                  <Text fontWeight="semibold" mb={2}>{bpsToHuman(selectedIfaceTraffic?.['rx-bits-per-second'])}</Text>
                  <Text fontSize="sm" color="gray.500">TX</Text>
                  <Text fontWeight="semibold">{bpsToHuman(selectedIfaceTraffic?.['tx-bits-per-second'])}</Text>
                  <Button mt={4} size="sm" variant="outline" leftIcon={<FiRefreshCw />} onClick={() => loadSelectedIfaceTraffic()}>
                    Rafraîchir
                  </Button>
                </Box>
              </Grid>
            </TabPanel>

            {/* IP address management */}
            <TabPanel p={4}>
              <Flex justify="space-between" align="center" mb={4} gap={3} flexWrap="wrap">
                <Box>
                  <Text fontWeight="semibold">Gestion des adresses IP</Text>
                  <Text fontSize="sm" color="gray.500">IP publique WAN: <Code>{publicWanIp || '—'}</Code></Text>
                </Box>
                <Button leftIcon={<FiRefreshCw />} size="sm" variant="outline" isLoading={ipIsLoading} onClick={loadIp}>
                  Actualiser
                </Button>
              </Flex>

              <Box borderWidth="1px" borderRadius="lg" borderColor={border} p={4} mb={5}>
                <Text fontWeight="medium" mb={3}>Ajouter une IP</Text>
                <Grid templateColumns={{ base: '1fr', md: '2fr 1fr 2fr auto' }} gap={3} alignItems="end">
                  <FormControl isRequired>
                    <FormLabel>Adresse (CIDR)</FormLabel>
                    <Input size="sm" placeholder="192.168.88.2/24" value={newIp.address} onChange={(e) => setNewIp((p) => ({ ...p, address: e.target.value }))} />
                  </FormControl>
                  <FormControl isRequired>
                    <FormLabel>Interface</FormLabel>
                    <Select size="sm" value={newIp.iface} onChange={(e) => setNewIp((p) => ({ ...p, iface: e.target.value }))}>
                      <option value="">—</option>
                      {managedIfaces.map((i) => (
                        <option key={i.name} value={i.name}>{i.name}</option>
                      ))}
                    </Select>
                  </FormControl>
                  <FormControl>
                    <FormLabel>Commentaire</FormLabel>
                    <Input size="sm" placeholder="LAN / WAN" value={newIp.comment} onChange={(e) => setNewIp((p) => ({ ...p, comment: e.target.value }))} />
                  </FormControl>
                  <Button size="sm" colorScheme="blue" leftIcon={<FiPlus />} onClick={handleAddIp}>
                    Ajouter
                  </Button>
                </Grid>
              </Box>

              <Grid templateColumns={{ base: '1fr', lg: '2fr 1fr' }} gap={5}>
                <Box borderWidth="1px" borderRadius="lg" borderColor={border} overflow="hidden">
                  <Box overflowX="auto">
                    <Table size="sm">
                      <Thead bg={useColorModeValue('gray.50', 'gray.700')}>
                        <Tr>
                          <Th>Adresse</Th>
                          <Th>Réseau</Th>
                          <Th>Interface</Th>
                          <Th>Commentaire</Th>
                          <Th>Actions</Th>
                        </Tr>
                      </Thead>
                      <Tbody>
                        {ipAddresses.length === 0 ? (
                          <Tr><Td colSpan={5} textAlign="center" py={8} color="gray.400">Aucune IP configurée</Td></Tr>
                        ) : ipAddresses.map((ip) => (
                          <Tr key={ip['.id'] || ip.address} _hover={{ bg: useColorModeValue('gray.50', 'gray.700') }}>
                            <Td fontFamily="mono" fontSize="sm">{ip.address || '—'}</Td>
                            <Td fontFamily="mono" fontSize="sm">{ip.network || '—'}</Td>
                            <Td>{ip.interface || '—'}</Td>
                            <Td>{ip.comment || '—'}</Td>
                            <Td>
                              <Button size="xs" colorScheme="red" variant="ghost" onClick={() => handleDeleteIp(ip)}>
                                Supprimer
                              </Button>
                            </Td>
                          </Tr>
                        ))}
                      </Tbody>
                    </Table>
                  </Box>
                </Box>

                <Box borderWidth="1px" borderRadius="lg" borderColor={border} p={4}>
                  <Text fontWeight="medium" mb={3}>Sous-réseaux configurés</Text>
                  {subnets.length === 0 ? (
                    <Text color="gray.400">Aucun sous-réseau</Text>
                  ) : (
                    <Box>
                      {subnets.map((s, idx) => (
                        <Box key={idx} mb={2}>
                          <Badge mr={2}>{s.interface || '—'}</Badge>
                          <Code>{s.network}</Code>
                        </Box>
                      ))}
                    </Box>
                  )}
                </Box>
              </Grid>
            </TabPanel>

            {/* DHCP management */}
            <TabPanel p={4}>
              <Flex justify="space-between" align="center" mb={4} gap={3} flexWrap="wrap">
                <Text fontWeight="semibold">Gestion DHCP</Text>
                <Button leftIcon={<FiRefreshCw />} size="sm" variant="outline" isLoading={dhcpIsLoading} onClick={loadDhcp}>
                  Actualiser
                </Button>
              </Flex>

              <Grid templateColumns={{ base: '1fr', lg: '1fr 2fr' }} gap={5}>
                <Box borderWidth="1px" borderRadius="lg" borderColor={border} p={4}>
                  <Text fontWeight="medium" mb={3}>Pool DHCP</Text>
                  {dhcpPools.length === 0 ? (
                    <Text color="gray.400">Aucun pool</Text>
                  ) : dhcpPools.map((p) => (
                    <Box key={p['.id'] || p.name} mb={2}>
                      <Badge mr={2}>{p.name || 'pool'}</Badge>
                      <Code>{p.ranges || '—'}</Code>
                    </Box>
                  ))}
                  <Divider my={4} />
                  <Text fontWeight="medium" mb={3}>Sous-réseaux DHCP</Text>
                  {dhcpNetworks.length === 0 ? (
                    <Text color="gray.400">Aucun réseau DHCP</Text>
                  ) : dhcpNetworks.map((n) => (
                    <Box key={n['.id'] || n.address} mb={2}>
                      <Code>{n.address}</Code>
                      <Text fontSize="sm" color="gray.500">Gateway: <Code>{n.gateway || '—'}</Code></Text>
                    </Box>
                  ))}
                </Box>

                <Box borderWidth="1px" borderRadius="lg" borderColor={border} overflow="hidden">
                  <Box overflowX="auto">
                    <Table size="sm">
                      <Thead bg={useColorModeValue('gray.50', 'gray.700')}>
                        <Tr>
                          <Th>IP</Th>
                          <Th>MAC</Th>
                          <Th>Host</Th>
                          <Th>Statut</Th>
                          <Th>Actions</Th>
                        </Tr>
                      </Thead>
                      <Tbody>
                        {dhcpMgmtLeases.length === 0 ? (
                          <Tr><Td colSpan={5} textAlign="center" py={8} color="gray.400">Aucun client</Td></Tr>
                        ) : dhcpMgmtLeases.map((l) => (
                          <Tr key={l['.id'] || `${l.address}-${l['mac-address']}`} _hover={{ bg: useColorModeValue('gray.50', 'gray.700') }}>
                            <Td fontFamily="mono" fontSize="sm">{l.address || '—'}</Td>
                            <Td fontFamily="mono" fontSize="sm">{l['mac-address'] || '—'}</Td>
                            <Td>{l['host-name'] || '—'}</Td>
                            <Td><Badge colorScheme={l.status === 'bound' ? 'green' : 'gray'}>{l.status || '—'}</Badge></Td>
                            <Td>
                              <HStack spacing={1}>
                                <Button size="xs" variant="ghost" onClick={() => handleReserveLease(l)}>
                                  Réserver
                                </Button>
                                <Button size="xs" colorScheme="red" variant="ghost" onClick={() => handleBlockLease(l)}>
                                  Bloquer
                                </Button>
                              </HStack>
                            </Td>
                          </Tr>
                        ))}
                      </Tbody>
                    </Table>
                  </Box>
                </Box>
              </Grid>
            </TabPanel>

            {/* Firewall management */}
            <TabPanel p={4}>
              <Flex justify="space-between" align="center" mb={4} gap={3} flexWrap="wrap">
                <Text fontWeight="semibold">Firewall & Sécurité</Text>
                <Button leftIcon={<FiRefreshCw />} size="sm" variant="outline" isLoading={fwIsLoading} onClick={loadFirewall}>
                  Actualiser
                </Button>
              </Flex>

              <Box borderWidth="1px" borderRadius="lg" borderColor={border} p={4} mb={5}>
                <Text fontWeight="medium" mb={3}>Ajouter une règle</Text>
                <Grid templateColumns={{ base: '1fr', md: 'repeat(7, 1fr)' }} gap={3} alignItems="end">
                  <FormControl>
                    <FormLabel>Chain</FormLabel>
                    <Select size="sm" value={newFw.chain} onChange={(e) => setNewFw((p) => ({ ...p, chain: e.target.value }))}>
                      <option value="input">input</option>
                      <option value="forward">forward</option>
                      <option value="output">output</option>
                    </Select>
                  </FormControl>
                  <FormControl>
                    <FormLabel>Action</FormLabel>
                    <Select size="sm" value={newFw.action} onChange={(e) => setNewFw((p) => ({ ...p, action: e.target.value }))}>
                      <option value="accept">accept</option>
                      <option value="drop">drop</option>
                      <option value="reject">reject</option>
                    </Select>
                  </FormControl>
                  <FormControl>
                    <FormLabel>Proto</FormLabel>
                    <Select size="sm" value={newFw.protocol} onChange={(e) => setNewFw((p) => ({ ...p, protocol: e.target.value }))}>
                      <option value="tcp">tcp</option>
                      <option value="udp">udp</option>
                      <option value="icmp">icmp</option>
                      <option value="">(any)</option>
                    </Select>
                  </FormControl>
                  <FormControl>
                    <FormLabel>Dst port</FormLabel>
                    <Input size="sm" placeholder="22" value={newFw.dst_port} onChange={(e) => setNewFw((p) => ({ ...p, dst_port: e.target.value }))} />
                  </FormControl>
                  <FormControl>
                    <FormLabel>Src addr</FormLabel>
                    <Input size="sm" placeholder="1.2.3.4" value={newFw.src_address} onChange={(e) => setNewFw((p) => ({ ...p, src_address: e.target.value }))} />
                  </FormControl>
                  <FormControl>
                    <FormLabel>Comment</FormLabel>
                    <Input size="sm" placeholder="Allow SSH" value={newFw.comment} onChange={(e) => setNewFw((p) => ({ ...p, comment: e.target.value }))} />
                  </FormControl>
                  <Button size="sm" colorScheme="blue" leftIcon={<FiPlus />} onClick={handleAddFirewallRule}>
                    Ajouter
                  </Button>
                </Grid>
              </Box>

              <Box borderWidth="1px" borderRadius="lg" borderColor={border} overflow="hidden">
                <Box overflowX="auto">
                  <Table size="sm">
                    <Thead bg={useColorModeValue('gray.50', 'gray.700')}>
                      <Tr>
                        <Th>#</Th>
                        <Th>Chain</Th>
                        <Th>Action</Th>
                        <Th>Proto</Th>
                        <Th>Ports</Th>
                        <Th>Comment</Th>
                        <Th>État</Th>
                        <Th>Actions</Th>
                      </Tr>
                    </Thead>
                    <Tbody>
                      {fwRules.length === 0 ? (
                        <Tr><Td colSpan={8} textAlign="center" py={8} color="gray.400">Aucune règle</Td></Tr>
                      ) : fwRules.map((r, idx) => {
                        const id = r['.id'] || '';
                        const disabled = String(r.disabled).toLowerCase() === 'true';
                        return (
                          <Tr key={id || idx} _hover={{ bg: useColorModeValue('gray.50', 'gray.700') }}>
                            <Td fontFamily="mono" fontSize="xs">{idx + 1}</Td>
                            <Td><Badge>{r.chain || '—'}</Badge></Td>
                            <Td><Badge colorScheme={r.action === 'drop' ? 'red' : 'green'}>{r.action || '—'}</Badge></Td>
                            <Td>{r.protocol || '—'}</Td>
                            <Td fontFamily="mono" fontSize="xs">{(r['dst-port'] || r['src-port'] || '—') as any}</Td>
                            <Td>{r.comment || '—'}</Td>
                            <Td><Badge colorScheme={disabled ? 'gray' : 'blue'}>{disabled ? 'Désactivée' : 'Active'}</Badge></Td>
                            <Td>
                              <HStack spacing={1}>
                                <Button size="xs" variant="ghost" onClick={() => handleMoveFirewallRule(r, 'up')}>↑</Button>
                                <Button size="xs" variant="ghost" onClick={() => handleMoveFirewallRule(r, 'down')}>↓</Button>
                                <Button size="xs" variant="ghost" onClick={() => handleToggleFirewallRule(r)}>
                                  {disabled ? 'Activer' : 'Désactiver'}
                                </Button>
                                <Button size="xs" colorScheme="red" variant="ghost" onClick={() => handleDeleteFirewallRule(r)}>
                                  Supprimer
                                </Button>
                              </HStack>
                            </Td>
                          </Tr>
                        );
                      })}
                    </Tbody>
                  </Table>
                </Box>
              </Box>
            </TabPanel>

            {/* Logs management */}
            <TabPanel p={4}>
              <Flex justify="space-between" align="center" mb={4} gap={3} flexWrap="wrap">
                <HStack spacing={3}>
                  <Text fontWeight="semibold">Gestion des logs</Text>
                  <Select size="sm" value={logType} onChange={(e) => setLogType(e.target.value as any)} w={{ base: '170px', md: '220px' }}>
                    <option value="all">Tous</option>
                    <option value="system">Système</option>
                    <option value="firewall">Firewall</option>
                    <option value="auth">Authentification</option>
                    <option value="error">Erreurs</option>
                  </Select>
                  <Input size="sm" w="110px" value={logsLimit} onChange={(e) => setLogsLimit(e.target.value)} placeholder="limit" />
                </HStack>
                <Button leftIcon={<FiRefreshCw />} size="sm" variant="outline" isLoading={logsIsLoading} onClick={loadLogs}>
                  Actualiser
                </Button>
              </Flex>

              <Box borderWidth="1px" borderRadius="lg" borderColor={border} overflow="hidden">
                <Box overflowX="auto">
                  <Table size="sm">
                    <Thead bg={useColorModeValue('gray.50', 'gray.700')}>
                      <Tr>
                        <Th>Heure</Th>
                        <Th>Topics</Th>
                        <Th>Message</Th>
                      </Tr>
                    </Thead>
                    <Tbody>
                      {logs.length === 0 ? (
                        <Tr><Td colSpan={3} textAlign="center" py={8} color="gray.400">Aucun log</Td></Tr>
                      ) : logs.map((l, idx) => (
                        <Tr key={l['.id'] || idx} _hover={{ bg: useColorModeValue('gray.50', 'gray.700') }}>
                          <Td fontFamily="mono" fontSize="sm">{l.time || '—'}</Td>
                          <Td fontFamily="mono" fontSize="xs">{l.topics || '—'}</Td>
                          <Td>{l.message || '—'}</Td>
                        </Tr>
                      ))}
                    </Tbody>
                  </Table>
                </Box>
              </Box>
            </TabPanel>

            {/* QoS management */}
            <TabPanel p={4}>
              <Flex justify="space-between" align="center" mb={4} gap={3} flexWrap="wrap">
                <Text fontWeight="semibold">Gestion des files d'attente (Queue / QoS)</Text>
                <Button leftIcon={<FiRefreshCw />} size="sm" variant="outline" isLoading={qosIsLoading} onClick={loadQos}>
                  Actualiser
                </Button>
              </Flex>

              <Box borderWidth="1px" borderRadius="lg" borderColor={border} p={4} mb={5}>
                <Text fontWeight="medium" mb={3}>Ajouter une limitation</Text>
                <Grid templateColumns={{ base: '1fr', md: 'repeat(6, 1fr)' }} gap={3} alignItems="end">
                  <FormControl>
                    <FormLabel>Nom</FormLabel>
                    <Input size="sm" value={newQueue.name} onChange={(e) => setNewQueue((p) => ({ ...p, name: e.target.value }))} />
                  </FormControl>
                  <FormControl>
                    <FormLabel>Cible (IP/32)</FormLabel>
                    <Input size="sm" placeholder="192.168.88.10/32" value={newQueue.target} onChange={(e) => setNewQueue((p) => ({ ...p, target: e.target.value }))} />
                  </FormControl>
                  <FormControl>
                    <FormLabel>Upload</FormLabel>
                    <Input size="sm" placeholder="2M" value={newQueue.up} onChange={(e) => setNewQueue((p) => ({ ...p, up: e.target.value }))} />
                  </FormControl>
                  <FormControl>
                    <FormLabel>Download</FormLabel>
                    <Input size="sm" placeholder="10M" value={newQueue.down} onChange={(e) => setNewQueue((p) => ({ ...p, down: e.target.value }))} />
                  </FormControl>
                  <FormControl>
                    <FormLabel>Commentaire</FormLabel>
                    <Input size="sm" value={newQueue.comment} onChange={(e) => setNewQueue((p) => ({ ...p, comment: e.target.value }))} />
                  </FormControl>
                  <Button size="sm" colorScheme="blue" leftIcon={<FiPlus />} onClick={handleAddQueue}>
                    Ajouter
                  </Button>
                </Grid>
              </Box>

              <Box borderWidth="1px" borderRadius="lg" borderColor={border} overflow="hidden">
                <Box overflowX="auto">
                  <Table size="sm">
                    <Thead bg={useColorModeValue('gray.50', 'gray.700')}>
                      <Tr>
                        <Th>Nom</Th>
                        <Th>Cible</Th>
                        <Th>Max-limit</Th>
                        <Th>Comment</Th>
                        <Th>Actions</Th>
                      </Tr>
                    </Thead>
                    <Tbody>
                      {simpleQueues.length === 0 ? (
                        <Tr><Td colSpan={5} textAlign="center" py={8} color="gray.400">Aucune limitation</Td></Tr>
                      ) : simpleQueues.map((q) => (
                        <Tr key={q['.id'] || q.name} _hover={{ bg: useColorModeValue('gray.50', 'gray.700') }}>
                          <Td fontWeight="medium">{q.name || '—'}</Td>
                          <Td fontFamily="mono" fontSize="sm">{q.target || '—'}</Td>
                          <Td fontFamily="mono" fontSize="sm">{q['max-limit'] || '—'}</Td>
                          <Td>{q.comment || '—'}</Td>
                          <Td>
                            <HStack spacing={1}>
                              <Button size="xs" variant="ghost" onClick={() => handleEditQueueLimits(q)}>
                                Modifier limites
                              </Button>
                              <Button size="xs" variant="ghost" onClick={() => handleAssociateIpToQueue(q)}>
                                Associer IP
                              </Button>
                            </HStack>
                          </Td>
                        </Tr>
                      ))}
                    </Tbody>
                  </Table>
                </Box>
              </Box>
            </TabPanel>

            {/* Alerts */}
            <TabPanel p={4}>
              <Flex justify="space-between" align="center" mb={4} gap={3} flexWrap="wrap">
                <HStack spacing={3}>
                  <Text fontWeight="semibold">Alertes & Notifications</Text>
                  <Button size="sm" variant={showAckedAlerts ? 'solid' : 'outline'} onClick={() => setShowAckedAlerts((p) => !p)}>
                    {showAckedAlerts ? 'Inclut acquittées' : 'Masquer acquittées'}
                  </Button>
                </HStack>
                <Button leftIcon={<FiRefreshCw />} size="sm" variant="outline" isLoading={alertsIsLoading} onClick={() => loadAlerts()}>
                  Actualiser
                </Button>
              </Flex>

              <Box borderWidth="1px" borderRadius="lg" borderColor={border} overflow="hidden">
                <Box overflowX="auto">
                  <Table size="sm">
                    <Thead bg={useColorModeValue('gray.50', 'gray.700')}>
                      <Tr>
                        <Th>Date</Th>
                        <Th>Type</Th>
                        <Th>Sévérité</Th>
                        <Th>Titre</Th>
                        <Th>Message</Th>
                        <Th>État</Th>
                        <Th>Actions</Th>
                      </Tr>
                    </Thead>
                    <Tbody>
                      {alerts.length === 0 ? (
                        <Tr><Td colSpan={7} textAlign="center" py={8} color="gray.400">Aucune alerte</Td></Tr>
                      ) : alerts.map((a) => {
                        const sev = (a.severity || '').toLowerCase();
                        const sevColor = sev === 'critical' ? 'red' : sev === 'warning' ? 'orange' : 'blue';
                        return (
                          <Tr key={a.id} _hover={{ bg: useColorModeValue('gray.50', 'gray.700') }}>
                            <Td fontFamily="mono" fontSize="xs">{a.created_at ? new Date(a.created_at).toLocaleString() : '—'}</Td>
                            <Td fontFamily="mono" fontSize="xs">{a.alert_type}</Td>
                            <Td><Badge colorScheme={sevColor}>{a.severity}</Badge></Td>
                            <Td fontWeight="medium">{a.title}</Td>
                            <Td whiteSpace="pre-wrap">{a.message}</Td>
                            <Td><Badge colorScheme={a.acknowledged ? 'gray' : 'green'}>{a.acknowledged ? 'Acquittée' : 'Active'}</Badge></Td>
                            <Td>
                              <HStack spacing={1}>
                                {!a.acknowledged && (
                                  <Button size="xs" variant="ghost" onClick={() => handleAckAlert(a)}>
                                    Acquitter
                                  </Button>
                                )}
                              </HStack>
                            </Td>
                          </Tr>
                        );
                      })}
                    </Tbody>
                  </Table>
                </Box>
              </Box>
              <Text mt={3} fontSize="sm" color="gray.500">Actualisation automatique toutes les 60s.</Text>
            </TabPanel>
          </TabPanels>
        </Tabs>
      </Box>

      {/* Danger zone */}
      <Box bg={cardBg} borderRadius="xl" borderWidth="1px" borderColor="red.200" p={5} mt={6}>
        <Text fontWeight="semibold" color="red.500" mb={3}>Zone dangereuse</Text>
        <Button
          colorScheme="red" variant="outline"
          onClick={() => {
            if (confirm(' Redémarrer le routeur MikroTik ? Cela coupera toutes les connexions.'))
              action(mikrotikService.restartRouter, 'Redémarrage du routeur en cours...');
          }}
        >
          Redémarrer le routeur
        </Button>
      </Box>
    </Box>
  );
};

export default MikrotikPage;
