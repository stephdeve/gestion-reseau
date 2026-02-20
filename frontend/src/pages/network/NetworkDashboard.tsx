import React, { useEffect, useState } from 'react';
import {
  Box, Flex, Grid, GridItem, Heading, Text, Stat, StatLabel, StatNumber, StatHelpText,
  Badge, Spinner, Table, Thead, Tbody, Tr, Th, Td, Button, HStack,
  useColorModeValue, Icon, Alert, AlertIcon, Tabs, TabList, TabPanels, Tab, TabPanel,
  useToast, Tooltip,
} from '@chakra-ui/react';
import { FiWifi, FiServer, FiUsers, FiActivity, FiRefreshCw, FiDatabase } from 'react-icons/fi';
import { mikrotikService, networkService, type NetworkStatistics, type RouterStatus } from '../../services/network.service';

const StatCard: React.FC<{ icon: any; label: string; value: string | number; sub?: string; color?: string }> = ({
  icon, label, value, sub, color = 'brand.500',
}) => {
  const bg = useColorModeValue('white', 'gray.800');
  return (
    <Box bg={bg} borderRadius="xl" p={6} boxShadow="sm" borderWidth="1px" borderColor={useColorModeValue('gray.100', 'gray.700')}>
      <HStack spacing={4}>
        <Box p={3} borderRadius="lg" bg={`${color.split('.')[0]}.50`}>
          <Icon as={icon} boxSize={6} color={color} />
        </Box>
        <Stat>
          <StatLabel color="gray.500" fontSize="sm">{label}</StatLabel>
          <StatNumber fontSize="2xl">{value}</StatNumber>
          {sub && <StatHelpText mb={0}>{sub}</StatHelpText>}
        </Stat>
      </HStack>
    </Box>
  );
};

const NetworkDashboard: React.FC = () => {
  const [stats, setStats] = useState<NetworkStatistics | null>(null);
  const [routerStatus, setRouterStatus] = useState<RouterStatus | null>(null);
  const [dhcpLeases, setDhcpLeases] = useState<Record<string, string>[]>([]);
  const [activeSessions, setActiveSessions] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const toast = useToast();
  const bg = useColorModeValue('gray.50', 'gray.900');
  const cardBg = useColorModeValue('white', 'gray.800');
  const border = useColorModeValue('gray.200', 'gray.700');

  const load = async (silent = false) => {
    if (!silent) setIsLoading(true);
    setIsRefreshing(true);
    try {
      const [statsData, routerData, leasesData, sessionsData] = await Promise.allSettled([
        networkService.getStatistics(),
        mikrotikService.getStatus(),
        mikrotikService.getDhcpLeases(),
        networkService.getActiveSessions({ limit: 10 }),
      ]);
      if (statsData.status === 'fulfilled') setStats(statsData.value);
      if (routerData.status === 'fulfilled') setRouterStatus(routerData.value);
      if (leasesData.status === 'fulfilled') setDhcpLeases(leasesData.value);
      if (sessionsData.status === 'fulfilled') setActiveSessions(sessionsData.value.items || []);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleSync = async () => {
    try {
      await mikrotikService.syncDevices();
      toast({ title: 'Synchronisation lancée', status: 'success', duration: 3000 });
      setTimeout(() => load(true), 2000);
    } catch {
      toast({ title: 'Erreur de synchronisation', status: 'error', duration: 3000 });
    }
  };

  const handleBlockIp = async (ip: string) => {
    try {
      await mikrotikService.blockIp(ip);
      toast({ title: `IP ${ip} bloquée`, status: 'warning', duration: 3000 });
    } catch {
      toast({ title: 'Erreur', status: 'error', duration: 3000 });
    }
  };

  if (isLoading) {
    return (
      <Flex h="60vh" align="center" justify="center">
        <Spinner size="xl" thickness="4px" color="brand.500" />
      </Flex>
    );
  }

  return (
    <Box bg={bg} minH="100vh" p={6}>
      {/* Header */}
      <Flex justify="space-between" align="center" mb={6}>
        <Box>
          <Heading size="lg">Tableau de bord réseau</Heading>
          <Text color="gray.500" mt={1}>Gestion et supervision du réseau MikroTik</Text>
        </Box>
        <HStack spacing={3}>
          <Button
            leftIcon={<FiRefreshCw />}
            variant="outline"
            size="sm"
            isLoading={isRefreshing}
            onClick={() => load(true)}
          >
            Actualiser
          </Button>
          <Button leftIcon={<FiDatabase />} colorScheme="blue" size="sm" onClick={handleSync}>
            Synchroniser
          </Button>
        </HStack>
      </Flex>

      {/* Router status banner */}
      {routerStatus && (
        <Alert status={routerStatus.connected ? 'success' : 'error'} borderRadius="lg" mb={6}>
          <AlertIcon />
          {routerStatus.connected
            ? `Routeur MikroTik connecté${routerStatus.mock_mode ? ' (mode démonstration)' : ''}`
            : `Routeur MikroTik hors ligne : ${routerStatus.error || 'connexion impossible'}`}
          {routerStatus.system && (
            <Text ml={4} fontSize="sm" color="gray.600">
              v{routerStatus.system.version} • Uptime : {routerStatus.system.uptime} • CPU : {routerStatus.system['cpu-load']}%
            </Text>
          )}
        </Alert>
      )}

      {/* Statistics cards */}
      <Grid templateColumns={{ base: '1fr', md: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }} gap={4} mb={6}>
        <StatCard icon={FiUsers} label="Utilisateurs" value={stats?.total_users ?? 0} color="blue.500" />
        <StatCard icon={FiActivity} label="Sessions actives" value={stats?.active_sessions ?? 0} sub="en ce moment" color="green.500" />
        <StatCard icon={FiServer} label="Appareils enregistrés" value={stats?.total_devices ?? 0} sub={`${stats?.online_devices ?? 0} en ligne`} color="purple.500" />
        <StatCard icon={FiDatabase} label="Data consommée" value={`${stats?.total_data_usage_mb ?? 0} Mo`} color="orange.500" />
      </Grid>

      {/* Main content tabs */}
      <Box bg={cardBg} borderRadius="xl" borderWidth="1px" borderColor={border} overflow="hidden">
        <Tabs colorScheme="blue">
          <TabList px={4} pt={2} borderBottomWidth="1px" borderColor={border}>
            <Tab>Baux DHCP ({dhcpLeases.length})</Tab>
            <Tab>Sessions actives ({activeSessions.length})</Tab>
          </TabList>

          <TabPanels>
            {/* DHCP Leases */}
            <TabPanel p={0}>
              <Box overflowX="auto">
                <Table size="sm">
                  <Thead bg={useColorModeValue('gray.50', 'gray.700')}>
                    <Tr>
                      <Th>Adresse MAC</Th>
                      <Th>Adresse IP</Th>
                      <Th>Nom d'hôte</Th>
                      <Th>Statut</Th>
                      <Th>Actions</Th>
                    </Tr>
                  </Thead>
                  <Tbody>
                    {dhcpLeases.length === 0 ? (
                      <Tr><Td colSpan={5} textAlign="center" py={8} color="gray.400">Aucun bail DHCP</Td></Tr>
                    ) : dhcpLeases.map((lease, i) => (
                      <Tr key={i} _hover={{ bg: useColorModeValue('gray.50', 'gray.700') }}>
                        <Td fontFamily="mono" fontSize="sm">{lease['mac-address']}</Td>
                        <Td fontFamily="mono" fontSize="sm">{lease.address}</Td>
                        <Td>{lease['host-name'] || '—'}</Td>
                        <Td>
                          <Badge colorScheme={lease.status === 'bound' ? 'green' : 'gray'}>
                            {lease.status || 'inconnu'}
                          </Badge>
                        </Td>
                        <Td>
                          <HStack spacing={1}>
                            <Tooltip label="Bloquer par MAC">
                              <Button size="xs" colorScheme="red" variant="ghost"
                                onClick={() => mikrotikService.blockDevice(lease['mac-address']).then(() =>
                                  toast({ title: `MAC ${lease['mac-address']} bloquée`, status: 'warning', duration: 3000 })
                                )}>
                                Bloquer
                              </Button>
                            </Tooltip>
                            <Tooltip label="Bloquer par IP">
                              <Button size="xs" colorScheme="orange" variant="ghost"
                                onClick={() => handleBlockIp(lease.address)}>
                                Block IP
                              </Button>
                            </Tooltip>
                          </HStack>
                        </Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              </Box>
            </TabPanel>

            {/* Active sessions */}
            <TabPanel p={0}>
              <Box overflowX="auto">
                <Table size="sm">
                  <Thead bg={useColorModeValue('gray.50', 'gray.700')}>
                    <Tr>
                      <Th>Utilisateur</Th>
                      <Th>Adresse IP</Th>
                      <Th>MAC</Th>
                      <Th>Type</Th>
                      <Th>Durée</Th>
                      <Th>Actions</Th>
                    </Tr>
                  </Thead>
                  <Tbody>
                    {activeSessions.length === 0 ? (
                      <Tr><Td colSpan={6} textAlign="center" py={8} color="gray.400">Aucune session active</Td></Tr>
                    ) : activeSessions.map((s) => {
                      const duration = s.duration_seconds
                        ? `${Math.floor(s.duration_seconds / 60)} min`
                        : 'en cours';
                      return (
                        <Tr key={s.id} _hover={{ bg: useColorModeValue('gray.50', 'gray.700') }}>
                          <Td fontSize="sm">{s.user_id}</Td>
                          <Td fontFamily="mono" fontSize="sm">{s.ip_address || '—'}</Td>
                          <Td fontFamily="mono" fontSize="sm">{s.mac_address || '—'}</Td>
                          <Td><Badge colorScheme="blue">{s.access_type || 'WIFI'}</Badge></Td>
                          <Td>{duration}</Td>
                          <Td>
                            <Button size="xs" colorScheme="red" variant="ghost"
                              onClick={() => networkService.endSession(s.id).then(() => {
                                toast({ title: 'Session terminée', status: 'info', duration: 2000 });
                                load(true);
                              })}>
                              Terminer
                            </Button>
                          </Td>
                        </Tr>
                      );
                    })}
                  </Tbody>
                </Table>
              </Box>
            </TabPanel>
          </TabPanels>
        </Tabs>
      </Box>
    </Box>
  );
};

export default NetworkDashboard;
