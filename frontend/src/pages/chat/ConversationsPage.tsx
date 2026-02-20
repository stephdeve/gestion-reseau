import { Box, Text, VStack, Spinner, useDisclosure } from '@chakra-ui/react';
import { useEffect, useState } from 'react';
import { ConversationList } from '../../components/conversation/ConversationList';
import { NewConversationModal } from '../../components/conversation/NewConversationModal';
import { Button } from '@chakra-ui/react';
import { FiPlus } from 'react-icons/fi';
import { conversationService } from '../../services/conversation.service';
import type { Conversation as APIConversation } from '../../types';
import { useAuth } from '../../contexts/AuthContext';

export function ConversationsPage() {
  const { isOpen, onOpen, onClose } = useDisclosure();
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Array<{ id: string; name: string; lastMessage: string; unreadCount: number }> | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Dédupliquer les conversations 1:1 en choisissant la plus récente pour chaque paire d'utilisateurs
  const dedupeConversations = (list: APIConversation[]): APIConversation[] => {
    const byKey = new Map<string, APIConversation>();
    for (const c of list) {
      let key = c.id;
      if (!c.isGroup) {
        const ids = Array.isArray(c.participants) ? c.participants.map((p) => p.userId) : [];
        if (ids.length >= 2) {
          key = `dm:${[...ids].sort().slice(0, 2).join('|')}`;
        }
      }
      const prev = byKey.get(key);
      if (!prev) {
        byKey.set(key, c);
      } else {
        const prevTime = new Date((prev as any).updatedAt || (prev as any).createdAt || 0).getTime();
        const curTime = new Date((c as any).updatedAt || (c as any).createdAt || 0).getTime();
        if (curTime >= prevTime) byKey.set(key, c);
      }
    }
    return Array.from(byKey.values());
  };

  useEffect(() => {
    let cancelled = false;
    const fetchConversations = async () => {
      try {
        const apiConvsRaw = await conversationService.listConversations();
        const apiConvs = dedupeConversations(apiConvsRaw as unknown as APIConversation[]);
        if (cancelled) return;
        const mapped = apiConvs.map((c: APIConversation) => {
          const other = c.isGroup ? undefined : c.participants.find(p => p.userId !== (user?.id || ''));
          return {
            id: c.id,
            name: c.isGroup ? (c.name || 'Groupe') : (other?.user.username || 'Utilisateur'),
            lastMessage: c.lastMessage ? (c.lastMessage.content || '') : '',
            unreadCount: c.unreadCount || 0,
          };
        });
        setConversations(mapped);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    fetchConversations();
    return () => { cancelled = true; };
  }, [user?.id]);

  if (isLoading) {
    return (
      <Box p={4}>
        <Spinner />
      </Box>
    );
  }

  return (
    <Box h="100%" display="flex" flexDirection="column">
      <Box p={4} borderBottom="1px solid" borderColor="gray.200">
        <Text fontSize="xl" fontWeight="bold">Messages{typeof conversations?.length === 'number' ? ` (${conversations.length})` : ''}</Text>
      </Box>
      
      <Box flex="1" overflowY="auto">
        {conversations?.length ? (
          <ConversationList conversations={conversations} />
        ) : (
          <VStack justify="center" h="100%" p={4}>
            <Text color="gray.500">Aucune conversation</Text>
          </VStack>
        )}
      </Box>
      
      <Box p={4} borderTop="1px solid" borderColor="gray.200">
        <Button 
          leftIcon={<FiPlus />} 
          colorScheme="blue" 
          width="100%"
          onClick={onOpen}
        >
          Nouvelle conversation
        </Button>
      </Box>
      
      <NewConversationModal isOpen={isOpen} onClose={onClose} />
    </Box>
  );
}
