import React from 'react';
import {
  Box,
  Heading,
  Text,
  Card,
  CardHeader,
  CardBody,
  VStack,
  HStack,
  FormControl,
  FormLabel,
  Input,
  Button,
  Divider,
  useColorModeValue,
  useToast,
  Code,
} from '@chakra-ui/react';
import api from '../services/auth.service';
import { useAuth } from '../contexts/AuthContext';
import { useEffect, useMemo, useState } from 'react';

const ProfilePage: React.FC = () => {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const cardBg = useColorModeValue('white', 'gray.800');

  const initial = useMemo(
    () => ({
      username: user?.username ?? '',
      email: user?.email ?? '',
      first_name: (user as any)?.first_name ?? '',
      last_name: (user as any)?.last_name ?? '',
    }),
    [user]
  );

  const [form, setForm] = useState(initial);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setForm(initial);
  }, [initial]);

  const onChange = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((p) => ({ ...p, [key]: e.target.value }));
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const payload: Record<string, any> = {
        username: form.username,
        email: form.email,
        first_name: form.first_name || null,
        last_name: form.last_name || null,
      };
      const res = await api.put('/users/me', payload);
      const updated = res.data?.data?.user;
      if (updated) {
        updateUser(updated);
      }
      toast({
        title: 'Profil mis à jour',
        status: 'success',
        duration: 2500,
        isClosable: true,
      });
    } catch (e: any) {
      const msg = e?.response?.data?.detail?.message || e?.response?.data?.detail || e?.message || 'Erreur lors de la mise à jour.';
      toast({
        title: 'Erreur',
        description: msg,
        status: 'error',
        duration: 4000,
        isClosable: true,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    setForm(initial);
  };

  return (
    <Box>
      <Heading size="lg" mb={2}>Profil</Heading>
      <Text color={useColorModeValue('gray.600', 'gray.400')} mb={6}>
        Informations du compte et préférences utilisateur.
      </Text>

      <VStack align="stretch" spacing={5}>
        <Card bg={cardBg}>
          <CardHeader>
            <Heading size="sm">Informations</Heading>
          </CardHeader>
          <CardBody>
            <VStack align="stretch" spacing={4}>
              <HStack justify="space-between">
                <Text color={useColorModeValue('gray.600', 'gray.400')}>ID</Text>
                <Code>{(user as any)?.id ?? '—'}</Code>
              </HStack>
              <Divider />

              <FormControl>
                <FormLabel>Nom d'utilisateur</FormLabel>
                <Input value={form.username} onChange={onChange('username')} />
              </FormControl>

              <FormControl>
                <FormLabel>Email</FormLabel>
                <Input type="email" value={form.email} onChange={onChange('email')} />
              </FormControl>

              <HStack spacing={4}>
                <FormControl>
                  <FormLabel>Prénom</FormLabel>
                  <Input value={form.first_name} onChange={onChange('first_name')} />
                </FormControl>
                <FormControl>
                  <FormLabel>Nom</FormLabel>
                  <Input value={form.last_name} onChange={onChange('last_name')} />
                </FormControl>
              </HStack>

              <HStack justify="flex-end" spacing={3} pt={2}>
                <Button variant="ghost" onClick={handleReset}>
                  Annuler
                </Button>
                <Button colorScheme="blue" onClick={handleSave} isLoading={isSaving}>
                  Enregistrer
                </Button>
              </HStack>
            </VStack>
          </CardBody>
        </Card>
      </VStack>
    </Box>
  );
};

export default ProfilePage;
