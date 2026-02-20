import React, { useEffect, useState } from 'react';
import {
  Box, Flex, Grid, Heading, Text, Button, Table, Thead, Tbody, Tr, Th, Td,
  Badge, Spinner, useColorModeValue, HStack, Icon, Alert, AlertIcon,
  Tabs, TabList, TabPanels, Tab, TabPanel, useToast, Stat, StatLabel,
  StatNumber, Card, CardBody, Divider, Input, FormControl, FormLabel, Code,
} from '@chakra-ui/react';
import {
  FiWifi, FiWifiOff, FiRefreshCw, FiShield, FiActivity, FiServer,
  FiAlertTriangle, FiCheckCircle,
} from 'react-icons/fi';
import { mikrotikService, type RouterStatus } from '../../services/network.service';

const MikrotikPage: React.FC = () => {
  const [routerStatus, setRouterStatus] = useState<RouterStatus | null>(null);
  const [interfaces, setInterfaces] = useState<any[]>([]);
  const [dhcpLeases, setDhcpLeases] = useState<any[]>([]);
  const [wifiClients, setWifiClients] = useState<any[]>([]);
  const [connections, setConnections] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [wifiEnabled, setWifiEnabled] = useState(true);
  const [blockMac, setBlockMac] = useState('');
  const [blockIp, setBlockIp] = useState('');

  const toast = useToast();
  const bg = useColorModeValue('gray.50', 'gray.900');
  const cardBg = useColorModeValue('white', 'gray.800');
  const border = useColorModeValue('gray.200', 'gray.700');

  const load = async (silent = false) => {
    if (!silent) setIsLoading(true);
    setIsRefreshing(true);
    try {
      const [status, ifaces, leases, wifi, conns] = await Promise.allSettled([
        mikrotikService.getStatus(),
        mikrotikService.getInterfaces(),
        mikrotikService.getDhcpLeases(),
        mikrotikService.getWirelessClients(),
        mikrotikService.getActiveConnections(),
      ]);
      if (status.status === 'fulfilled') setRouterStatus(status.value);
      if (ifaces.status === 'fulfilled') setInterfaces(ifaces.value);
      if (leases.status === 'fulfilled') setDhcpLeases(leases.value);
      if (wifi.status === 'fulfilled') setWifiClients(wifi.value);
      if (conns.status === 'fulfilled') setConnections(conns.value);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => { load(); }, []);

  const action = async (fn: () => Promise<any>, msg: string) => {
    try {
      await fn();
      toast({ title: msg, status: 'success', duration: 3000 });
      setTimeout(() => load(true), 1000);
    } catch (e: any) {
      toast({ title: 'Erreur', description: e.response?.data?.detail || e.message, status: 'error', duration: 4000 });
    }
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
            <Tab>Baux DHCP ({dhcpLeases.length})</Tab>
            <Tab>Clients Wi-Fi ({wifiClients.length})</Tab>
            <Tab>Connexions actives ({connections.length})</Tab>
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
                    {dhcpLeases.map((l, i) => (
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
