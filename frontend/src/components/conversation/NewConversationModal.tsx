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
  useToast,
} from '@chakra-ui/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { conversationService } from '../../services/conversation.service';
import { Avatar, HStack, Box, Text, Spinner } from '@chakra-ui/react';
import type { User } from '../../types';
import { useAuth } from '../../contexts/AuthContext';

type NewConversationModalProps = {
  isOpen: boolean;
  onClose: () => void;
};

export function NewConversationModal({ isOpen, onClose }: NewConversationModalProps) {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [results, setResults] = useState<User[]>([]);
  const debounceRef = useRef<number | null>(null);
  const toast = useToast();
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = email.trim();
    if (!value) return;
    
    setIsLoading(true);
    
    try {
      // 1) Trouver l'utilisateur par email
      const user = await conversationService.findUserByEmail(value);

      // 1b) Empêcher une conversation avec soi-même
      if (user.id === currentUser?.id) {
        toast({
          title: 'Action non autorisée',
          description: "Vous ne pouvez pas démarrer une conversation avec vous-même.",
          status: 'warning',
          duration: 3000,
          isClosable: true,
        });
        return;
      }
      // 2) Créer une conversation 1:1
      const conv = await conversationService.createDirectConversation(user.id);

      toast({
        title: 'Conversation démarrée',
        description: `Conversation avec ${user.username || user.email} créée`,
        status: 'success',
        duration: 3000,
        isClosable: true,
      });

      onClose();
      setEmail('');
      // 3) Naviguer vers la nouvelle conversation
      navigate(`/chat/${conv.id}`);
    } catch (error: any) {
      console.error('Failed to start conversation:', error);
      
      toast({
        title: 'Erreur',
        description: error?.response?.data?.detail?.message || error?.message || 'Impossible de démarrer la conversation. Veuillez réessayer.',
        status: 'error',
        duration: 3000,
        isClosable: true,
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Autocomplete: rechercher pendant la saisie
  useEffect(() => {
    const q = email.trim();
    if (!q) {
      setResults([]);
      return;
    }
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(async () => {
      try {
        setIsSearching(true);
        const users = await conversationService.searchUsers(q, 8);
        setResults(users);
      } catch (e) {
        setResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 300);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [email]);

  const startWithUser = async (user: User) => {
    setIsLoading(true);
    try {
      if (user.id === currentUser?.id) {
        toast({
          title: 'Action non autorisée',
          description: "Vous ne pouvez pas démarrer une conversation avec vous-même.",
          status: 'warning',
          duration: 3000,
          isClosable: true,
        });
        return;
      }
      const conv = await conversationService.createDirectConversation(user.id);
      toast({
        title: 'Conversation démarrée',
        description: `Conversation avec ${user.username || user.email} créée`,
        status: 'success',
        duration: 3000,
        isClosable: true,
      });
      onClose();
      setEmail('');
      navigate(`/chat/${conv.id}`);
    } catch (error: any) {
      toast({
        title: 'Erreur',
        description: error?.response?.data?.detail?.message || error?.message || 'Impossible de démarrer la conversation.',
        status: 'error',
        duration: 3000,
        isClosable: true,
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>Nouvelle conversation</ModalHeader>
        <ModalCloseButton />
        <ModalBody pb={6}>
          <form onSubmit={handleSubmit}>
            <VStack spacing={4}>
              <FormControl>
                <FormLabel>Email du destinataire</FormLabel>
                <Input
                  type="email"
                  placeholder="email@exemple.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </FormControl>

              {/* Suggestions d'utilisateurs */}
              {email.trim() && (
                <VStack align="stretch" spacing={1} maxH="240px" overflowY="auto" width="100%">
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
                      onClick={() => startWithUser(u)}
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
                loadingText="Création..."
              >
                Démarrer la conversation
              </Button>
            </VStack>
          </form>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}
