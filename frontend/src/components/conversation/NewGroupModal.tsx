import {
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalCloseButton,
  FormControl,
  FormLabel,
  Input,
  Button,
  VStack,
  HStack,
  Avatar,
  Box,
  Text,
  IconButton,
  useToast,
  Spinner,
  Tag,
  TagLabel,
  TagCloseButton,
} from '@chakra-ui/react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { conversationService } from '../../services/conversation.service';
import type { User } from '../../types';
import { FiX } from 'react-icons/fi';

type NewGroupModalProps = {
  isOpen: boolean;
  onClose: () => void;
};

export function NewGroupModal({ isOpen, onClose }: NewGroupModalProps) {
  const [groupName, setGroupName] = useState('');
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [results, setResults] = useState<User[]>([]);
  const [selected, setSelected] = useState<User[]>([]);
  const debounceRef = useRef<number | null>(null);
  const toast = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isOpen) {
      setGroupName('');
      setQuery('');
      setResults([]);
      setSelected([]);
    }
  }, [isOpen]);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      return;
    }
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(async () => {
      try {
        setIsSearching(true);
        const users = await conversationService.searchUsers(q, 10);
        // Exclure déjà sélectionnés
        const filtered = users.filter((u) => !selected.find((s) => s.id === u.id));
        setResults(filtered);
      } catch (e) {
        setResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 300);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [query, selected]);

  const addUser = (u: User) => {
    setSelected((prev) => [...prev, u]);
    setQuery('');
    setResults([]);
  };

  const removeUser = (id: string) => {
    setSelected((prev) => prev.filter((u) => u.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim() || selected.length < 2) return;
    setIsLoading(true);
    try {
      const conv = await conversationService.createGroupConversation(
        groupName.trim(),
        selected.map((u) => u.id)
      );
      toast({
        title: 'Groupe créé',
        description: `"${groupName.trim()}" avec ${selected.length} membres`,
        status: 'success',
        duration: 3000,
        isClosable: true,
      });
      onClose();
      navigate(`/chat/${conv.id}`);
    } catch (error: any) {
      toast({
        title: 'Erreur',
        description: error?.response?.data?.detail?.message || error?.message || 'Échec de création du groupe',
        status: 'error',
        duration: 3000,
        isClosable: true,
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="lg">
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>Nouveau groupe</ModalHeader>
        <ModalCloseButton />
        <ModalBody pb={6}>
          <form onSubmit={handleSubmit}>
            <VStack spacing={4} align="stretch">
              <FormControl>
                <FormLabel>Nom du groupe</FormLabel>
                <Input
                  placeholder="Ex: Équipe Projet X"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  required
                />
              </FormControl>

              <FormControl>
                <FormLabel>Ajouter des membres</FormLabel>
                <Input
                  placeholder="Rechercher des utilisateurs..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {/* Tags des membres sélectionnés */}
                {selected.length > 0 && (
                  <HStack spacing={2} mt={2} wrap="wrap">
                    {selected.map((u) => (
                      <Tag key={u.id} size="md" borderRadius="full" colorScheme="blue">
                        <Avatar size="xs" name={u.username} src={u.avatar} ml={-1} mr={2} />
                        <TagLabel>{u.username}</TagLabel>
                        <TagCloseButton onClick={() => removeUser(u.id)} />
                      </Tag>
                    ))}
                  </HStack>
                )}
              </FormControl>

              {/* Suggestions */}
              {query.trim() && (
                <VStack align="stretch" spacing={1} maxH="240px" overflowY="auto">
                  {isSearching && (
                    <HStack justify="center" py={2}><Spinner size="sm" /></HStack>
                  )}
                  {!isSearching && results.map((u) => (
                    <HStack
                      key={u.id}
                      spacing={3}
                      p={2}
                      borderRadius="md"
                      _hover={{ bg: 'gray.100', cursor: 'pointer' }}
                      onClick={() => addUser(u)}
                    >
                      <Avatar size="sm" name={u.username} src={u.avatar} />
                      <Box flex="1" minW={0}>
                        <Text fontWeight="medium" isTruncated>{u.username}</Text>
                        <Text fontSize="sm" color="gray.500" isTruncated>{u.email}</Text>
                      </Box>
                    </HStack>
                  ))}
                  {!isSearching && results.length === 0 && (
                    <Text fontSize="sm" color="gray.500" textAlign="center" py={2}>
                      Aucun utilisateur trouvé
                    </Text>
                  )}
                </VStack>
              )}

              <Button
                colorScheme="blue"
                type="submit"
                width="100%"
                isLoading={isLoading}
                isDisabled={!groupName.trim() || selected.length < 2}
              >
                Créer le groupe
              </Button>
            </VStack>
          </form>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}
