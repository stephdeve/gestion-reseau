import React, { useEffect, useState } from 'react';
import {
  Box,
  Heading,
  Text,
  Flex,
  HStack,
  Button,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  Badge,
  useColorModeValue,
  Spinner,
  FormControl,
  FormLabel,
  Input,
  Switch,
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  ModalCloseButton,
  useDisclosure,
  useToast,
} from '@chakra-ui/react';
import { FiPlus, FiTrash2, FiCheckCircle, FiRefreshCw } from 'react-icons/fi';
import { routersService, mikrotikService, type RouterConfigPublic } from '../../services/network.service';

const RoutersPage: React.FC = () => {
  const [items, setItems] = useState<RouterConfigPublic[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const toast = useToast();
  const { isOpen, onOpen, onClose } = useDisclosure();

  const [form, setForm] = useState({
    name: '',
    host: '',
    port: 8728,
    use_ssl: false,
    username: 'admin',
    password: '',
    is_active: true,
  });

  const cardBg = useColorModeValue('white', 'gray.800');
  const border = useColorModeValue('gray.200', 'gray.700');

  const load = async () => {
    setIsLoading(true);
    try {
      const data = await routersService.listRouters();
      setItems(data);
    } catch (e: any) {
      toast({ title: 'Erreur', description: e.response?.data?.detail || e.message, status: 'error', duration: 4000 });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async () => {
    if (!form.name || !form.host || !form.username) {
      toast({ title: 'Champs requis', description: 'Nom, hôte et username sont requis.', status: 'warning', duration: 3000 });
      return;
    }
    setIsSubmitting(true);
    try {
      await routersService.createRouter({
        name: form.name,
        host: form.host,
        port: Number(form.port) || 8728,
        use_ssl: !!form.use_ssl,
        username: form.username,
        password: form.password || null,
        is_active: !!form.is_active,
      });
      onClose();
      setForm({ name: '', host: '', port: 8728, use_ssl: false, username: 'admin', password: '', is_active: true });
      await load();
    } catch (e: any) {
      toast({ title: 'Erreur', description: e.response?.data?.detail || e.message, status: 'error', duration: 4000 });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleActivate = async (routerId: number) => {
    try {
      await routersService.activateRouter(routerId);
      await load();
    } catch (e: any) {
      toast({ title: 'Erreur', description: e.response?.data?.detail || e.message, status: 'error', duration: 4000 });
    }
  };

  const handleDelete = async (routerId: number) => {
    if (!confirm('Supprimer ce routeur ?')) return;
    try {
      await routersService.deleteRouter(routerId);
      await load();
    } catch (e: any) {
      toast({ title: 'Erreur', description: e.response?.data?.detail || e.message, status: 'error', duration: 4000 });
    }
  };

  const handleTest = async (routerId: number) => {
    try {
      const res = await mikrotikService.testConnection(routerId);
      if (res.connected) {
        toast({ title: 'Connexion OK', description: `RouterOS ${res.system?.version || ''} • Uptime ${res.system?.uptime || ''}`, status: 'success', duration: 4000 });
      } else {
        toast({ title: 'Connexion KO', description: res.error || 'Connexion impossible', status: 'error', duration: 4000 });
      }
    } catch (e: any) {
      toast({ title: 'Erreur', description: e.response?.data?.detail || e.message, status: 'error', duration: 4000 });
    }
  };

  return (
    <Box>
      <Flex justify="space-between" align="center" mb={6}>
        <Box>
          <Heading size="lg">Routeurs</Heading>
          <Text color={useColorModeValue('gray.600', 'gray.400')} mt={1}>
            Gestion multi-sites (API MikroTik 8728 / 8729 SSL)
          </Text>
        </Box>
        <HStack>
          <Button leftIcon={<FiRefreshCw />} variant="outline" size="sm" onClick={load}>
            Actualiser
          </Button>
          <Button leftIcon={<FiPlus />} colorScheme="blue" size="sm" onClick={onOpen}>
            Ajouter
          </Button>
        </HStack>
      </Flex>

      <Box bg={cardBg} borderWidth="1px" borderColor={border} borderRadius="xl" overflow="hidden">
        {isLoading ? (
          <Flex h="200px" align="center" justify="center">
            <Spinner />
          </Flex>
        ) : (
          <Box overflowX="auto">
            <Table size="sm">
              <Thead bg={useColorModeValue('gray.50', 'gray.700')}>
                <Tr>
                  <Th>Nom</Th>
                  <Th>Host</Th>
                  <Th>Port</Th>
                  <Th>SSL</Th>
                  <Th>Utilisateur</Th>
                  <Th>Actif</Th>
                  <Th>Actions</Th>
                </Tr>
              </Thead>
              <Tbody>
                {items.length === 0 ? (
                  <Tr><Td colSpan={7} textAlign="center" py={8} color="gray.400">Aucun routeur configuré</Td></Tr>
                ) : items.map((r) => (
                  <Tr key={r.id} _hover={{ bg: useColorModeValue('gray.50', 'gray.700') }}>
                    <Td fontWeight="medium">{r.name}</Td>
                    <Td fontFamily="mono" fontSize="sm">{r.host}</Td>
                    <Td fontFamily="mono" fontSize="sm">{r.port}</Td>
                    <Td>{r.use_ssl ? <Badge colorScheme="green">SSL</Badge> : <Badge>OFF</Badge>}</Td>
                    <Td>{r.username}</Td>
                    <Td>{r.is_active ? <Badge colorScheme="blue">Actif</Badge> : <Badge>—</Badge>}</Td>
                    <Td>
                      <HStack spacing={2}>
                        <Button size="xs" leftIcon={<FiCheckCircle />} variant="ghost" onClick={() => handleActivate(r.id)}>
                          Activer
                        </Button>
                        <Button size="xs" variant="ghost" onClick={() => handleTest(r.id)}>
                          Tester
                        </Button>
                        <Button size="xs" leftIcon={<FiTrash2 />} colorScheme="red" variant="ghost" onClick={() => handleDelete(r.id)}>
                          Supprimer
                        </Button>
                      </HStack>
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </Box>
        )}
      </Box>

      <Modal isOpen={isOpen} onClose={onClose} size="lg">
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>Ajouter un routeur</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            <Flex direction="column" gap={4}>
              <FormControl isRequired>
                <FormLabel>Nom</FormLabel>
                <Input value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
              </FormControl>
              <FormControl isRequired>
                <FormLabel>Host</FormLabel>
                <Input placeholder="192.168.88.1" value={form.host} onChange={(e) => setForm((p) => ({ ...p, host: e.target.value }))} />
              </FormControl>
              <FormControl>
                <FormLabel>Port API</FormLabel>
                <Input value={String(form.port)} onChange={(e) => setForm((p) => ({ ...p, port: Number(e.target.value) }))} />
              </FormControl>
              <FormControl display="flex" alignItems="center" justifyContent="space-between">
                <FormLabel mb={0}>SSL (8729)</FormLabel>
                <Switch isChecked={form.use_ssl} onChange={(e) => setForm((p) => ({ ...p, use_ssl: e.target.checked }))} />
              </FormControl>
              <FormControl isRequired>
                <FormLabel>Username</FormLabel>
                <Input value={form.username} onChange={(e) => setForm((p) => ({ ...p, username: e.target.value }))} />
              </FormControl>
              <FormControl>
                <FormLabel>Password</FormLabel>
                <Input type="password" value={form.password} onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))} />
              </FormControl>
              <FormControl display="flex" alignItems="center" justifyContent="space-between">
                <FormLabel mb={0}>Définir comme actif</FormLabel>
                <Switch isChecked={form.is_active} onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))} />
              </FormControl>
            </Flex>
          </ModalBody>
          <ModalFooter>
            <Button variant="ghost" mr={3} onClick={onClose}>Annuler</Button>
            <Button colorScheme="blue" isLoading={isSubmitting} onClick={handleCreate}>Créer</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </Box>
  );
};

export default RoutersPage;
