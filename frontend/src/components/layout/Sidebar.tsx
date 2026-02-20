import React, { useState, useEffect, useRef } from 'react';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import {
  Box,
  Flex,
  VStack,
  HStack,
  Text,
  Avatar,
  Badge,
  IconButton,
  Input,
  InputGroup,
  InputLeftElement,
  Divider,
  useDisclosure,
  Drawer,
  DrawerOverlay,
  DrawerContent,
  DrawerHeader,
  DrawerBody,
  Button,
  useColorModeValue,
  Tooltip,
  Icon,
  Menu,
  MenuButton,
  MenuList,
  MenuItem,
  MenuDivider,
} from '@chakra-ui/react';
import {
  FiMessageSquare,
  FiUsers,
  FiSearch,
  FiPlus,
  FiMoreVertical,
  FiChevronDown,
  FiChevronRight,
  FiUserPlus,
  FiArchive,
  FiTrash2,
  FiStar,
} from 'react-icons/fi';
import { useAuth } from '../../contexts/AuthContext';
import { NewConversationModal } from '../conversation/NewConversationModal';
import { NewGroupModal } from '../conversation/NewGroupModal';
import { conversationService } from '../../services/conversation.service';
import { webSocketService } from '../../services/websocket.service';
import type { Conversation as APIConversation } from '../../types';

// Types pour les conversations et les contacts
interface Conversation {
  id: string;
  name: string;
  lastMessage?: string;
  lastMessageTime?: string;
  unreadCount: number;
  isGroup: boolean;
  participants: Array<{
    id: string;
    name: string;
    avatar?: string;
    isOnline: boolean;
  }>;
}

interface Contact {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  isOnline: boolean;
  lastSeen?: string;
}

const Sidebar: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();
  const [activeTab, setActiveTab] = useState<'chats' | 'contacts'>('chats');
  const [searchQuery, setSearchQuery] = useState('');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    recent: true,
    groups: true,
    online: true,
    allContacts: false,
  });

  const { isOpen, onOpen, onClose } = useDisclosure();
  const {
    isOpen: isNewConvOpen,
    onOpen: onOpenNewConv,
    onClose: onCloseNewConv,
  } = useDisclosure();
  const {
    isOpen: isNewGroupOpen,
    onOpen: onOpenNewGroup,
    onClose: onCloseNewGroup,
  } = useDisclosure();
  const bg = useColorModeValue('white', 'gray.800');
  const borderColor = useColorModeValue('gray.200', 'gray.700');
  const hoverBg = useColorModeValue('gray.50', 'gray.700');
  const activeBg = useColorModeValue('gray.100', 'gray.600');
  const inputBg = useColorModeValue('gray.100', 'gray.700');
  const textColor = useColorModeValue('gray.800', 'whiteAlpha.900');
  const textMuted = useColorModeValue('gray.500', 'gray.400');
  // Map d'alias: convId -> canonicalConvId (pour gérer les doublons 1:1)
  const idAliasRef = useRef<Record<string, string>>({});

  // Fonction utilitaire: dédupliquer les conversations 1:1 (garder la plus récente)
  const dedupeConversations = (list: APIConversation[]): APIConversation[] => {
    const byKey = new Map<string, APIConversation>();
    for (const c of list) {
      let key = c.id;
      if (!c.isGroup) {
        const ids = c.participants?.map((p) => p.userId) || [];
        if (ids.length >= 2) {
          const pair = [...ids].sort().slice(0, 2).join('|');
          key = `dm:${pair}`;
        }
      }
      const prev = byKey.get(key);
      if (!prev) {
        byKey.set(key, c);
      } else {
        const prevTime = new Date(prev.updatedAt || prev.createdAt || 0).getTime();
        const curTime = new Date(c.updatedAt || c.createdAt || 0).getTime();
        if (curTime >= prevTime) byKey.set(key, c);
      }
    }
    return Array.from(byKey.values());
  };

  const buildAliasMap = (list: APIConversation[]): Record<string, string> => {
    const groups = new Map<string, APIConversation[]>();
    for (const c of list) {
      let key = c.id;
      if (!c.isGroup) {
        const ids = c.participants?.map((p) => p.userId) || [];
        if (ids.length >= 2) {
          key = `dm:${[...ids].sort().slice(0, 2).join('|')}`;
        }
      } else {
        key = `g:${c.id}`; // chaque groupe est unique
      }
      const arr = groups.get(key) || [];
      arr.push(c);
      groups.set(key, arr);
    }

    const alias: Record<string, string> = {};
    for (const [, arr] of groups) {
      // choisir un canonique (même logique que dedupe: updatedAt le plus récent)
      const canonical = arr.reduce((best, cur) => {
        const tb = new Date(best.updatedAt || best.createdAt || 0).getTime();
        const tc = new Date(cur.updatedAt || cur.createdAt || 0).getTime();
        return tc >= tb ? cur : best;
      }, arr[0]);
      for (const c of arr) alias[c.id] = canonical.id;
    }
    return alias;
  };

  // Charger les conversations depuis l'API
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const apiConvsRaw = await conversationService.listConversations();
        idAliasRef.current = buildAliasMap(apiConvsRaw as unknown as APIConversation[]);
        const apiConvs = dedupeConversations(apiConvsRaw as unknown as APIConversation[]);
        if (cancelled) return;
        // Mapper vers le format d'affichage local
        const mapped: Conversation[] = apiConvs.map((c: APIConversation) => {
          const other = c.isGroup ? undefined : c.participants.find(p => p.userId !== (user?.id || ''));
          return {
            id: c.id,
            name: c.isGroup ? (c.name || 'Groupe') : (other?.user.username || 'Utilisateur'),
            lastMessage: c.lastMessage ? (c.lastMessage.content || '') : '',
            lastMessageTime: c.updatedAt ? new Date(c.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : undefined,
            unreadCount: c.unreadCount || 0,
            isGroup: c.isGroup,
            participants: c.participants.map(p => ({
              id: p.userId,
              name: p.user.username,
              avatar: p.user.avatar,
              isOnline: !!p.user.isOnline,
            })),
          };
        });
        setConversations(mapped);
        // Contacts: pas d'API dédiée ici; on peut les laisser vides pour éviter les données statiques
        setContacts([]);
      } catch (e) {
        console.error('Erreur chargement conversations', e);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [user?.id]);

  // Abonnement présence: user_online
  useEffect(() => {
    const off = webSocketService.onUserOnline(({ userId, isOnline, lastSeen }) => {
      setConversations((prev) => prev.map((conv) => ({
        ...conv,
        participants: conv.participants.map((p) =>
          p.id === userId ? { ...p, isOnline } : p
        ),
      })));
    });
    return () => off();
  }, []);

  // Snapshot présence: user_online_batch
  useEffect(() => {
    const off = webSocketService.onUserOnlineBatch(({ userIds }) => {
      if (!Array.isArray(userIds)) return;
      setConversations((prev) => prev.map((conv) => ({
        ...conv,
        participants: conv.participants.map((p) =>
          userIds.includes(p.id) ? { ...p, isOnline: true } : p
        ),
      })));
    });
    return () => off();
  }, []);

  // Mise à jour locale immédiate après envoi (pour l'expéditeur)
  useEffect(() => {
    const off = webSocketService.on<any>('conversation_updated', ({ conversationId, lastMessage, senderId }) => {
      const canonicalId = idAliasRef.current[conversationId] || conversationId;
      setConversations((prev) => {
        let idx = prev.findIndex((c) => c.id === canonicalId);
        // Fallback: si non trouvé par ID, essayer de retrouver la 1:1 par participants (senderId + user.id)
        if (idx === -1 && senderId && user?.id) {
          idx = prev.findIndex((c) => !c.isGroup && c.participants.some((p) => p.id === senderId) && c.participants.some((p) => p.id === user.id));
        }
        if (idx === -1) return prev;
        const next = [...prev];
        const target = next[idx];
        next[idx] = {
          ...target,
          lastMessage: lastMessage?.content || target.lastMessage,
          lastMessageTime: lastMessage?.createdAt
            ? new Date(lastMessage.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : target.lastMessageTime,
        };
        if (idx > 0) {
          const [item] = next.splice(idx, 1);
          next.unshift(item);
        }
        return next;
      });
    });
    return () => off();
  }, [user?.id]);

  // Mise à jour lors de la réception d'un message (pour le destinataire)
  useEffect(() => {
    const off = webSocketService.onMessage((m: any) => {
      if (!m || !m.conversationId) return;
      const canonicalId = idAliasRef.current[m.conversationId] || m.conversationId;
      setConversations((prev) => {
        let idx = prev.findIndex((c) => c.id === canonicalId);
        // Fallback: si non trouvé par ID, tenter par participants côté 1:1
        if (idx === -1 && m.senderId && user?.id) {
          idx = prev.findIndex((c) => !c.isGroup && c.participants.some((p) => p.id === m.senderId) && c.participants.some((p) => p.id === user.id));
        }
        if (idx === -1) return prev;
        const next = [...prev];
        const target = next[idx];
        next[idx] = {
          ...target,
          lastMessage: m.content || target.lastMessage,
          lastMessageTime: m.createdAt
            ? new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : target.lastMessageTime,
        };
        if (idx > 0) {
          const [item] = next.splice(idx, 1);
          next.unshift(item);
        }
        return next;
      });
    });
    return () => off();
  }, [user?.id]);

  const toggleSection = (section: string) => {
    setExpandedSections(prev => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  const filteredConversations = conversations.filter(conv =>
    conv.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    conv.lastMessage?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredContacts = contacts.filter(contact =>
    contact.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    contact.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const onlineContacts = filteredContacts.filter(contact => contact.isOnline);
  const otherContacts = filteredContacts.filter(contact => !contact.isOnline);

  const renderConversationItem = (conversation: Conversation) => {
    const isActive = location.pathname === `/chat/${conversation.id}`;
    // Toujours utiliser le nom calculé (backend -> mapping) pour éviter les erreurs d'ordre des participants
    const displayName = conversation.name;
    // Pour les 1:1, afficher l'autre participant (pas l'utilisateur courant)
    const other = conversation.isGroup ? undefined : conversation.participants.find(p => p.id !== (user?.id || ''));
    const displayAvatar = conversation.isGroup ? null : other?.avatar;

    return (
      <Box
        as={RouterLink}
        to={`/chat/${conversation.id}`}
        key={conversation.id}
        display="flex"
        alignItems="center"
        p={2}
        borderRadius="md"
        bg={isActive ? activeBg : 'transparent'}
        _hover={{ bg: isActive ? activeBg : hoverBg }}
        transition="background-color 0.2s"
        position="relative"
      >
        <Box position="relative">
          {conversation.isGroup ? (
            <Box
              width="40px"
              height="40px"
              borderRadius="full"
              bg="brand.100"
              display="flex"
              alignItems="center"
              justifyContent="center"
              color="brand.600"
              flexShrink={0}
            >
              <FiUsers size={20} />
            </Box>
          ) : (
            <Avatar
              size="sm"
              name={displayName}
              src={displayAvatar}
              bg="brand.500"
              color="white"
            />
          )}
          {!conversation.isGroup && other?.isOnline && (
            <Box
              position="absolute"
              bottom="0"
              right="0"
              width="12px"
              height="12px"
              borderRadius="full"
              bg="green.500"
              border="2px solid"
              borderColor={bg}
            />
          )}
        </Box>
        
        <Box ml={3} flex="1" minW={0}>
          <Flex justify="space-between" align="center">
            <Text
              fontSize="sm"
              fontWeight="medium"
              color={isActive ? 'white' : textColor}
              isTruncated
            >
              {displayName}
            </Text>
            {conversation.lastMessageTime && (
              <Text fontSize="xs" color={isActive ? 'whiteAlpha.800' : textMuted}>
                {conversation.lastMessageTime}
              </Text>
            )}
          </Flex>
          
          <Flex mt={0.5} align="center">
            <Text
              fontSize="xs"
              color={isActive ? 'whiteAlpha.800' : textMuted}
              isTruncated
              flex="1"
              mr={2}
            >
              {conversation.lastMessage || 'Aucun message'}
            </Text>
            
            {conversation.unreadCount > 0 && (
              <Badge
                colorScheme="blue"
                borderRadius="full"
                px={2}
                py={0.5}
                fontSize="xs"
                fontWeight="bold"
              >
                {conversation.unreadCount}
              </Badge>
            )}
          </Flex>
        </Box>
      </Box>
    );
  };

  const renderContactItem = (contact: Contact) => (
    <Box
      key={contact.id}
      display="flex"
      alignItems="center"
      p={2}
      borderRadius="md"
      _hover={{ bg: hoverBg }}
      transition="background-color 0.2s"
      cursor="pointer"
    >
      <Box position="relative">
        <Avatar
          size="sm"
          name={contact.name}
          src={contact.avatar}
          bg="brand.500"
          color="white"
        />
        {contact.isOnline && (
          <Box
            position="absolute"
            bottom="0"
            right="0"
            width="12px"
            height="12px"
            borderRadius="full"
            bg="green.500"
            border="2px solid"
            borderColor={bg}
          />
        )}
      </Box>
      
      <Box ml={3} flex="1" minW={0}>
        <Text fontSize="sm" fontWeight="medium" color={textColor} isTruncated>
          {contact.name}
        </Text>
        <Text fontSize="xs" color={textMuted} isTruncated>
          {contact.isOnline ? 'En ligne' : contact.lastSeen || 'Hors ligne'}
        </Text>
      </Box>
      
      <IconButton
        aria-label="Envoyer un message"
        icon={<FiMessageSquare />}
        size="xs"
        variant="ghost"
        colorScheme="blue"
        onClick={(e) => {
          e.stopPropagation();
          // TODO: Ouvrir une nouvelle conversation
        }}
      />
    </Box>
  );

  const renderConversationsTab = () => (
    <VStack spacing={1} align="stretch" overflowY="auto" flex="1">
      {/* Barre de recherche */}
      <Box px={3} py={2}>
        <InputGroup size="sm">
          <InputLeftElement pointerEvents="none" color="gray.500">
            <FiSearch />
          </InputLeftElement>
          <Input
            placeholder="Rechercher des conversations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            bg={inputBg}
            border="none"
            _focus={{ bg: 'white', shadow: 'sm' }}
          />
        </InputGroup>
      </Box>
      
      <Divider />
      
      {/* Boutons d'action */}
      <Flex px={3} py={2} gap={2}>
        <Button
          size="sm"
          leftIcon={<FiPlus />}
          colorScheme="blue"
          variant="solid"
          flex="1"
          onClick={onOpenNewConv}
        >
          Nouvelle conversation
        </Button>
        
        <Button
          size="sm"
          leftIcon={<FiUserPlus />}
          variant="outline"
          onClick={onOpenNewGroup}
        >
          Créer un groupe
        </Button>
      </Flex>
      
      {/* Liste des conversations */}
      <VStack spacing={1} px={2} overflowY="auto" flex="1">
        {isLoading ? (
          <Box p={4} textAlign="center">
            <Text color={textMuted}>Chargement des conversations...</Text>
          </Box>
        ) : filteredConversations.length === 0 ? (
          <Box p={4} textAlign="center">
            <Text color={textMuted}>Aucune conversation trouvée</Text>
          </Box>
        ) : (
          filteredConversations.map(renderConversationItem)
        )}
      </VStack>
    </VStack>
  );

  const renderContactsTab = () => (
    <VStack spacing={1} align="stretch" overflowY="auto" flex="1">
      {/* Barre de recherche */}
      <Box px={3} py={2}>
        <InputGroup size="sm">
          <InputLeftElement pointerEvents="none" color="gray.500">
            <FiSearch />
          </InputLeftElement>
          <Input
            placeholder="Rechercher des contacts..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            bg={inputBg}
            border="none"
            _focus={{ bg: 'white', shadow: 'sm' }}
          />
        </InputGroup>
      </Box>
      
      <Divider />
      
      {/* Boutons d'action */}
      <Flex px={3} py={2} gap={2}>
        <Button
          size="sm"
          leftIcon={<FiMessageSquare />}
          variant="outline"
          flex="1"
          onClick={() => setActiveTab('chats')}
        >
          Messages
        </Button>
        
        <Button
          size="sm"
          leftIcon={<FiUserPlus />}
          colorScheme="blue"
          variant="solid"
          onClick={onOpen}
        >
          Ajouter
        </Button>
      </Flex>
      
      {/* Liste des contacts */}
      <VStack spacing={1} px={2} overflowY="auto" flex="1">
        {isLoading ? (
          <Box p={4} textAlign="center">
            <Text color={textMuted}>Chargement des contacts...</Text>
          </Box>
        ) : (
          <>
            {onlineContacts.length > 0 && (
              <>
                <Flex
                  px={2}
                  py={1.5}
                  alignItems="center"
                  cursor="pointer"
                  onClick={() => toggleSection('online')}
                >
                  <Icon
                    as={expandedSections.online ? FiChevronDown : FiChevronRight}
                    mr={2}
                    color={textMuted}
                  />
                  <Text fontSize="xs" fontWeight="medium" color={textMuted}>
                    En ligne ({onlineContacts.length})
                  </Text>
                </Flex>
                
                {expandedSections.online && (
                  <VStack spacing={1} mb={3}>
                    {onlineContacts.map(renderContactItem)}
                  </VStack>
                )}
                
                <Divider my={1} />
              </>
            )}
            
            {otherContacts.length > 0 && (
              <>
                <Flex
                  px={2}
                  py={1.5}
                  alignItems="center"
                  cursor="pointer"
                  onClick={() => toggleSection('allContacts')}
                >
                  <Icon
                    as={expandedSections.allContacts ? FiChevronDown : FiChevronRight}
                    mr={2}
                    color={textMuted}
                  />
                  <Text fontSize="xs" fontWeight="medium" color={textMuted}>
                    Tous les contacts ({otherContacts.length})
                  </Text>
                </Flex>
                
                {expandedSections.allContacts && (
                  <VStack spacing={1}>
                    {otherContacts.map(renderContactItem)}
                  </VStack>
                )}
              </>
            )}
            
            {onlineContacts.length === 0 && otherContacts.length === 0 && (
              <Box p={4} textAlign="center">
                <Text color={textMuted}>Aucun contact trouvé</Text>
              </Box>
            )}
          </>
        )}
      </VStack>
    </VStack>
  );

  return (
    <Box
      as="aside"
      width={{ base: '100%', md: '320px' }}
      height="calc(100vh - 60px)"
      bg={bg}
      borderRightWidth="1px"
      borderColor={borderColor}
      display="flex"
      flexDirection="column"
      position="fixed"
      left={0}
      top="60px"
      bottom={0}
      zIndex="sticky"
      pt={0}
      transform={{ base: 'translateX(-100%)', md: 'translateX(0)' }}
      _expanded={{ transform: 'translateX(0)' }}
      transition="transform 0.3s ease-in-out"
      overflow="hidden"
    >
      {/* En-tête de la barre latérale */}
      <Flex
        px={4}
        py={3}
        borderBottomWidth="1px"
        borderColor={borderColor}
        align="center"
        display={{ base: 'none', md: 'flex' }}
      >
        <Text fontSize="lg" fontWeight="bold" color="brand.500">
          {activeTab === 'chats' ? 'Messages' : 'Contacts'}
        </Text>
        
        <Box ml="auto">
          <Menu>
            <MenuButton
              as={IconButton}
              aria-label="Options"
              icon={<FiMoreVertical />}
              size="sm"
              variant="ghost"
              isRound
            />
            <MenuList minW="200px">
              <MenuItem icon={<FiStar />}>
                Messages importants
              </MenuItem>
              <MenuItem icon={<FiArchive />}>
                Conversations archivées
              </MenuItem>
              <MenuDivider />
              <MenuItem icon={<FiTrash2 />} color="red.500">
                Corbeille
              </MenuItem>
            </MenuList>
          </Menu>
        </Box>
      </Flex>
      
      {/* Contenu de la barre latérale */}
      {activeTab === 'chats' ? renderConversationsTab() : renderContactsTab()}
      
      {/* Menu d'ajout de conversation (mobile) */}
      <Drawer isOpen={isOpen} placement="bottom" onClose={onClose}>
        <DrawerOverlay />
        <DrawerContent>
          <DrawerHeader borderBottomWidth="1px">
            {activeTab === 'chats' ? 'Nouvelle conversation' : 'Ajouter un contact'}
          </DrawerHeader>
          <DrawerBody p={4}>
            <VStack spacing={4}>
              <Button
                leftIcon={<FiUserPlus />}
                colorScheme="blue"
                width="100%"
                onClick={() => {
                  onClose();
                  onOpenNewConv();
                }}
              >
                Nouvelle conversation
              </Button>
              
              <Button
                leftIcon={<FiUsers />}
                variant="outline"
                width="100%"
                onClick={() => {
                  // TODO: Implémenter la création d'un groupe
                  onClose();
                }}
              >
                Créer un groupe
              </Button>
            </VStack>
          </DrawerBody>
        </DrawerContent>
      </Drawer>
      <NewConversationModal isOpen={isNewConvOpen} onClose={onCloseNewConv} />
      <NewGroupModal isOpen={isNewGroupOpen} onClose={onCloseNewGroup} />
    </Box>
  );
};

export default Sidebar;
