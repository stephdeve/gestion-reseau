import React from 'react';
import {
  Box,
  Heading,
  Text,
  Card,
  CardHeader,
  CardBody,
  Stack,
  HStack,
  VStack,
  Badge,
  Button,
  Divider,
  useColorMode,
  useColorModeValue,
  useToast,
  Code,
} from '@chakra-ui/react';
import env from '../config/env';
import { useAuth } from '../contexts/AuthContext';

const SettingsPage: React.FC = () => {
  const { colorMode, toggleColorMode } = useColorMode();
  const toast = useToast();
  const { user, logout } = useAuth();
  const cardBg = useColorModeValue('white', 'gray.800');

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      // ignore
    }
  };

  const handleClearStorage = () => {
    try {
      localStorage.clear();
      sessionStorage.clear();
      toast({
        title: 'Stockage vidé',
        description: 'Le stockage local et la session ont été vidés.',
        status: 'info',
        duration: 3000,
        isClosable: true,
      });
    } catch {
      toast({
        title: 'Erreur',
        description: 'Impossible de vider le stockage.',
        status: 'error',
        duration: 3000,
        isClosable: true,
      });
    }
  };

  return (
    <Box>
      <Heading size="lg" mb={2}>Paramètres</Heading>
      <Text color={useColorModeValue('gray.600', 'gray.400')} mb={6}>
        Préférences d'interface et informations de configuration.
      </Text>

      <Stack spacing={5}>
        <Card bg={cardBg}>
          <CardHeader>
            <Heading size="sm">Interface</Heading>
          </CardHeader>
          <CardBody>
            <VStack align="stretch" spacing={4}>
              <HStack justify="space-between">
                <Box>
                  <Text fontWeight="medium">Thème</Text>
                  <Text fontSize="sm" color={useColorModeValue('gray.600', 'gray.400')}>
                    Mode actuel : <Badge>{colorMode}</Badge>
                  </Text>
                </Box>
                <Button variant="outline" onClick={toggleColorMode}>
                  Basculer clair/sombre
                </Button>
              </HStack>
              <Divider />
              <Text fontSize="sm" color={useColorModeValue('gray.600', 'gray.400')}>
                Le mode « système » est géré par Chakra via la configuration du thème.
              </Text>
            </VStack>
          </CardBody>
        </Card>

        <Card bg={cardBg}>
          <CardHeader>
            <Heading size="sm">Compte</Heading>
          </CardHeader>
          <CardBody>
            <VStack align="stretch" spacing={3}>
              <HStack justify="space-between">
                <Text color={useColorModeValue('gray.600', 'gray.400')}>Utilisateur</Text>
                <Text fontWeight="medium">{user?.username ?? '—'}</Text>
              </HStack>
              <HStack justify="space-between">
                <Text color={useColorModeValue('gray.600', 'gray.400')}>Email</Text>
                <Text fontWeight="medium">{user?.email ?? '—'}</Text>
              </HStack>
              <HStack justify="space-between">
                <Text color={useColorModeValue('gray.600', 'gray.400')}>User ID</Text>
                <Code>{(user as any)?.id ?? '—'}</Code>
              </HStack>

              <Divider />

              <HStack spacing={3}>
                <Button colorScheme="red" variant="outline" onClick={handleLogout}>
                  Se déconnecter
                </Button>
                <Button variant="ghost" onClick={handleClearStorage}>
                  Vider le stockage
                </Button>
              </HStack>
            </VStack>
          </CardBody>
        </Card>

        <Card bg={cardBg}>
          <CardHeader>
            <Heading size="sm">Configuration API</Heading>
          </CardHeader>
          <CardBody>
            <VStack align="stretch" spacing={3}>
              <HStack justify="space-between">
                <Text color={useColorModeValue('gray.600', 'gray.400')}>API URL</Text>
                <Code>{env.apiUrl}</Code>
              </HStack>
              <HStack justify="space-between">
                <Text color={useColorModeValue('gray.600', 'gray.400')}>WS URL</Text>
                <Code>{env.wsUrl || '(same-origin)'}</Code>
              </HStack>
              <HStack justify="space-between">
                <Text color={useColorModeValue('gray.600', 'gray.400')}>Upload endpoint</Text>
                <Code>{env.uploadEndpoint}</Code>
              </HStack>
              <HStack justify="space-between">
                <Text color={useColorModeValue('gray.600', 'gray.400')}>Max file size</Text>
                <Code>{env.maxFileSize} bytes</Code>
              </HStack>
            </VStack>
          </CardBody>
        </Card>
      </Stack>
    </Box>
  );
};

export default SettingsPage;
