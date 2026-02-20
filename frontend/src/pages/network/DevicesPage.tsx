import React, { useEffect, useState } from 'react';
import {
  Box, Flex, Heading, Text, Button, Table, Thead, Tbody, Tr, Th, Td,
  Badge, IconButton, Spinner, useColorModeValue, Modal, ModalOverlay,
  ModalContent, ModalHeader, ModalBody, ModalFooter, ModalCloseButton,
  FormControl, FormLabel, Input, Select, useDisclosure, useToast,
  HStack, Switch, Tooltip, Alert, AlertIcon,
} from '@chakra-ui/react';
import { FiPlus, FiEdit2, FiTrash2, FiRefreshCw, FiWifi, FiSlash } from 'react-icons/fi';
import { devicesService, mikrotikService, type Device } from '../../services/network.service';
import { useAuth } from '../../contexts/AuthContext';

const DevicesPage: React.FC = () => {
  const { user } = useAuth();
  const [devices, setDevices] = useState<Device[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [editDevice, setEditDevice] = useState<Device | null>(null);
  const [formData, setFormData] = useState({ name: '', mac_address: '', ip_address: '', type: 'OTHER' });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { isOpen, onOpen, onClose } = useDisclosure();
  const toast = useToast();

  const bg = useColorModeValue('gray.50', 'gray.900');
  const cardBg = useColorModeValue('white', 'gray.800');
  const border = useColorModeValue('gray.200', 'gray.700');
  const isAdmin = (user as any)?.role in ['ROLE_ADMIN', 'ROLE_NETWORK_ADMIN'];

  const load = async () => {
    setIsLoading(true);
    try {
      const data = await devicesService.listDevices({ limit: 100 });
      setDevices(data.items || []);
      setTotal(data.total || 0);
    } catch {
      toast({ title: 'Erreur de chargement', status: 'error', duration: 3000 });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const openCreate = () => {
    setEditDevice(null);
    setFormData({ name: '', mac_address: '', ip_address: '', type: 'OTHER' });
    onOpen();
  };

  const openEdit = (device: Device) => {
    setEditDevice(device);
    setFormData({
      name: device.name,
      mac_address: device.mac_address,
      ip_address: device.ip_address || '',
      type: device.type || 'OTHER',
    });
    onOpen();
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.mac_address) {
      toast({ title: 'Nom et adresse MAC requis', status: 'warning', duration: 3000 });
      return;
    }
    setIsSubmitting(true);
    try {
      if (editDevice) {
        await devicesService.updateDevice(editDevice.id, {
          name: formData.name,
          ip_address: formData.ip_address || undefined,
          type: formData.type as any,
        });
        toast({ title: 'Appareil mis à jour', status: 'success', duration: 2000 });
      } else {
        await devicesService.registerDevice({ ...formData });
        toast({ title: 'Appareil enregistré', status: 'success', duration: 2000 });
      }
      onClose();
      load();
    } catch (e: any) {
      toast({
        title: 'Erreur',
        description: e.response?.data?.detail || e.message,
        status: 'error',
        duration: 4000,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (device: Device) => {
    if (!confirm(`Supprimer l'appareil "${device.name}" ?`)) return;
    try {
      await devicesService.deleteDevice(device.id);
      toast({ title: 'Appareil supprimé', status: 'info', duration: 2000 });
      load();
    } catch {
      toast({ title: 'Erreur suppression', status: 'error', duration: 3000 });
    }
  };

  const handleToggle = async (device: Device) => {
    try {
      await devicesService.toggleDeviceStatus(device.id, !device.is_active);
      toast({
        title: device.is_active ? 'Appareil désactivé' : 'Appareil activé',
        status: 'info',
        duration: 2000,
      });
      load();
    } catch {
      toast({ title: 'Erreur', status: 'error', duration: 3000 });
    }
  };

  const handleBlockMac = async (device: Device) => {
    try {
      await mikrotikService.blockDevice(device.mac_address);
      toast({ title: `Appareil "${device.name}" bloqué sur le routeur`, status: 'warning', duration: 3000 });
    } catch (e: any) {
      toast({ title: 'Erreur de blocage', description: e.message, status: 'error', duration: 4000 });
    }
  };

  const typeColor: Record<string, string> = {
    COMPUTER: 'blue', SMARTPHONE: 'green', TABLET: 'purple', IOT: 'orange', OTHER: 'gray',
  };

  return (
    <Box bg={bg} minH="100vh" p={6}>
      <Flex justify="space-between" align="center" mb={6}>
        <Box>
          <Heading size="lg">Appareils réseau</Heading>
          <Text color="gray.500" mt={1}>{total} appareil{total !== 1 ? 's' : ''} enregistré{total !== 1 ? 's' : ''}</Text>
        </Box>
        <HStack>
          <Button leftIcon={<FiRefreshCw />} variant="outline" size="sm" onClick={load} isLoading={isLoading}>
            Actualiser
          </Button>
          <Button leftIcon={<FiPlus />} colorScheme="blue" size="sm" onClick={openCreate}>
            Nouvel appareil
          </Button>
        </HStack>
      </Flex>

      <Box bg={cardBg} borderRadius="xl" borderWidth="1px" borderColor={border} overflow="hidden">
        {isLoading ? (
          <Flex h="200px" align="center" justify="center"><Spinner /></Flex>
        ) : (
          <Box overflowX="auto">
            <Table>
              <Thead bg={useColorModeValue('gray.50', 'gray.700')}>
                <Tr>
                  <Th>Nom</Th>
                  <Th>Adresse MAC</Th>
                  <Th>Adresse IP</Th>
                  <Th>Type</Th>
                  <Th>Statut</Th>
                  <Th>Dernière vue</Th>
                  <Th>Actions</Th>
                </Tr>
              </Thead>
              <Tbody>
                {devices.length === 0 ? (
                  <Tr>
                    <Td colSpan={7} textAlign="center" py={8} color="gray.400">
                      Aucun appareil enregistré. Cliquez sur "Nouvel appareil" pour commencer.
                    </Td>
                  </Tr>
                ) : devices.map((device) => (
                  <Tr key={device.id} _hover={{ bg: useColorModeValue('gray.50', 'gray.700') }}>
                    <Td fontWeight="medium">{device.name}</Td>
                    <Td fontFamily="mono" fontSize="sm">{device.mac_address}</Td>
                    <Td fontFamily="mono" fontSize="sm">{device.ip_address || '—'}</Td>
                    <Td>
                      <Badge colorScheme={typeColor[device.type || 'OTHER']}>
                        {device.type || 'AUTRE'}
                      </Badge>
                    </Td>
                    <Td>
                      <Badge colorScheme={device.is_active ? 'green' : 'red'}>
                        {device.is_active ? 'Actif' : 'Inactif'}
                      </Badge>
                    </Td>
                    <Td fontSize="sm" color="gray.500">
                      {device.last_seen ? new Date(device.last_seen).toLocaleString('fr-FR') : '—'}
                    </Td>
                    <Td>
                      <HStack spacing={1}>
                        <Tooltip label="Modifier">
                          <IconButton aria-label="edit" icon={<FiEdit2 />} size="xs" variant="ghost"
                            onClick={() => openEdit(device)} />
                        </Tooltip>
                        <Tooltip label={device.is_active ? 'Désactiver' : 'Activer'}>
                          <Switch size="sm" isChecked={device.is_active}
                            onChange={() => handleToggle(device)} colorScheme="green" />
                        </Tooltip>
                        <Tooltip label="Bloquer sur le routeur">
                          <IconButton aria-label="block" icon={<FiSlash />} size="xs" variant="ghost"
                            colorScheme="orange" onClick={() => handleBlockMac(device)} />
                        </Tooltip>
                        <Tooltip label="Supprimer">
                          <IconButton aria-label="delete" icon={<FiTrash2 />} size="xs" variant="ghost"
                            colorScheme="red" onClick={() => handleDelete(device)} />
                        </Tooltip>
                      </HStack>
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </Box>
        )}
      </Box>

      {/* Create / Edit Modal */}
      <Modal isOpen={isOpen} onClose={onClose} size="md">
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>{editDevice ? 'Modifier l\'appareil' : 'Enregistrer un appareil'}</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            <Flex direction="column" gap={4}>
              <FormControl isRequired>
                <FormLabel>Nom de l'appareil</FormLabel>
                <Input placeholder="Ex: PC Bureau, iPhone Jean"
                  value={formData.name} onChange={e => setFormData(p => ({ ...p, name: e.target.value }))} />
              </FormControl>
              <FormControl isRequired isDisabled={!!editDevice}>
                <FormLabel>Adresse MAC</FormLabel>
                <Input fontFamily="mono" placeholder="AA:BB:CC:DD:EE:FF"
                  value={formData.mac_address} onChange={e => setFormData(p => ({ ...p, mac_address: e.target.value }))} />
              </FormControl>
              <FormControl>
                <FormLabel>Adresse IP (optionnel)</FormLabel>
                <Input fontFamily="mono" placeholder="192.168.88.10"
                  value={formData.ip_address} onChange={e => setFormData(p => ({ ...p, ip_address: e.target.value }))} />
              </FormControl>
              <FormControl>
                <FormLabel>Type d'appareil</FormLabel>
                <Select value={formData.type} onChange={e => setFormData(p => ({ ...p, type: e.target.value }))}>
                  <option value="COMPUTER">Ordinateur</option>
                  <option value="SMARTPHONE">Smartphone</option>
                  <option value="TABLET">Tablette</option>
                  <option value="IOT">IoT</option>
                  <option value="OTHER">Autre</option>
                </Select>
              </FormControl>
            </Flex>
          </ModalBody>
          <ModalFooter>
            <Button variant="ghost" mr={3} onClick={onClose}>Annuler</Button>
            <Button colorScheme="blue" isLoading={isSubmitting} onClick={handleSubmit}>
              {editDevice ? 'Sauvegarder' : 'Enregistrer'}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </Box>
  );
};

export default DevicesPage;
