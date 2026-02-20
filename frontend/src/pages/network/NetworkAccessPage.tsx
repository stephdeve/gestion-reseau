import React, { useEffect, useState } from 'react';
import {
  Box,
  Flex,
  Heading,
  Text,
  Button,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  Spinner,
  Badge,
  HStack,
  useColorModeValue,
  useToast,
} from '@chakra-ui/react';
import { FiRefreshCw } from 'react-icons/fi';
import { networkService, type NetworkSession } from '../../services/network.service';

const NetworkAccessPage: React.FC = () => {
  const [sessions, setSessions] = useState<NetworkSession[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const toast = useToast();

  const bg = useColorModeValue('gray.50', 'gray.900');
  const cardBg = useColorModeValue('white', 'gray.800');
  const border = useColorModeValue('gray.200', 'gray.700');

  const load = async () => {
    setIsLoading(true);
    try {
      const data = await networkService.getSessions({ limit: 50 });
      setSessions(data.items || []);
      setTotal(data.total || 0);
    } catch {
      toast({ title: 'Erreur de chargement', status: 'error', duration: 3000 });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <Box bg={bg} minH="100vh" p={6}>
      <Flex justify="space-between" align="center" mb={6}>
        <Box>
          <Heading size="lg">Network Access</Heading>
          <Text color="gray.500" mt={1}>
            {total} session{total !== 1 ? 's' : ''}
          </Text>
        </Box>
        <HStack>
          <Button leftIcon={<FiRefreshCw />} variant="outline" size="sm" onClick={load} isLoading={isLoading}>
            Actualiser
          </Button>
        </HStack>
      </Flex>

      <Box bg={cardBg} borderRadius="xl" borderWidth="1px" borderColor={border} overflow="hidden">
        {isLoading ? (
          <Flex h="200px" align="center" justify="center">
            <Spinner />
          </Flex>
        ) : (
          <Box overflowX="auto">
            <Table size="sm">
              <Thead bg={useColorModeValue('gray.50', 'gray.700')}>
                <Tr>
                  <Th>ID</Th>
                  <Th>Utilisateur</Th>
                  <Th>IP</Th>
                  <Th>MAC</Th>
                  <Th>Type</Th>
                  <Th>Début</Th>
                  <Th>Fin</Th>
                </Tr>
              </Thead>
              <Tbody>
                {sessions.length === 0 ? (
                  <Tr>
                    <Td colSpan={7} textAlign="center" py={8} color="gray.400">
                      Aucune session trouvée.
                    </Td>
                  </Tr>
                ) : (
                  sessions.map((s) => (
                    <Tr key={s.id} _hover={{ bg: useColorModeValue('gray.50', 'gray.700') }}>
                      <Td fontFamily="mono">{s.id}</Td>
                      <Td fontFamily="mono" fontSize="sm">{String(s.user_id)}</Td>
                      <Td fontFamily="mono" fontSize="sm">{s.ip_address || '—'}</Td>
                      <Td fontFamily="mono" fontSize="sm">{s.mac_address || '—'}</Td>
                      <Td>
                        <Badge colorScheme="blue">{(s.access_type || 'WIFI').toString()}</Badge>
                      </Td>
                      <Td fontSize="sm" color="gray.500">{new Date(s.start_time).toLocaleString('fr-FR')}</Td>
                      <Td fontSize="sm" color="gray.500">
                        {s.end_time ? new Date(s.end_time).toLocaleString('fr-FR') : '—'}
                      </Td>
                    </Tr>
                  ))
                )}
              </Tbody>
            </Table>
          </Box>
        )}
      </Box>
    </Box>
  );
};

export default NetworkAccessPage;
