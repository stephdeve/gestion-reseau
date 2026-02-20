import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Flex,
  VStack,
  HStack,
  Text,
  Avatar,
  Input,
  InputGroup,
  InputLeftElement,
  IconButton,
  Button,
  Divider,
  useDisclosure,
  useColorModeValue,
  Badge,
  Spinner,
  SimpleGrid,
  Card,
  CardHeader,
  CardBody,
  CardFooter,
  Heading,
  Icon,
  Tooltip,
  Menu,
  MenuButton,
  MenuList,
  MenuItem,
  MenuDivider,
} from '@chakra-ui/react';
import {
  FiSearch,
  FiPlus,
  FiMessageSquare,
  FiUsers,
  FiStar,
  FiArchive,
  FiTrash2,
  FiMoreVertical,
  FiPhone,
  FiVideo,
  FiUserPlus,
  FiMail,
} from 'react-icons/fi';
import { useAuth } from '../contexts/AuthContext';
import { conversationService } from '../services/conversation.service';
import type { Conversation as APIConversation } from '../types';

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

const HomePage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'recent' | 'groups' | 'contacts' | 'favorites'>('recent');
  const [isLoading, setIsLoading] = useState(true);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const { isOpen, onOpen, onClose } = useDisclosure();
  
  const bgColor = useColorModeValue('white', 'gray.800');
  const borderColor = useColorModeValue('gray.200', 'gray.700');
  const hoverBg = useColorModeValue('gray.50', 'gray.700');
  const activeBg = useColorModeValue('gray.100', 'gray.600');
  const textColor = useColorModeValue('gray.800', 'whiteAlpha.900');
  const textMuted = useColorModeValue('gray.500', 'gray.400');
  const cardBg = useColorModeValue('white', 'gray.750');
  const cardBorder = useColorModeValue('gray.200', 'gray.700');

  // Dédupliquer les conversations 1:1 (garder la plus récente par paire)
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

  // Charger les conversations depuis l'API (pas de données statiques)
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const apiConvsRaw = await conversationService.listConversations();
        const apiConvs = dedupeConversations(apiConvsRaw as unknown as APIConversation[]);
        if (cancelled) return;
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
        // Laisser les contacts vides tant qu'on n'a pas d'API dédiée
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

  const filteredConversations = conversations.filter(conv =>
    conv.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    conv.lastMessage?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredContacts = contacts.filter(contact =>
    contact.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    contact.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const renderConversationItem = (conversation: Conversation) => {
    const other = conversation.isGroup
      ? undefined
      : conversation.participants.find(p => p.id !== (user?.id || '')) || conversation.participants[0];
    const displayName = conversation.isGroup ? conversation.name : (other?.name || 'Inconnu');
    const displayAvatar = conversation.isGroup ? null : other?.avatar;

    return (
      <Box
        key={conversation.id}
        p={3}
        borderRadius="md"
        _hover={{ bg: hoverBg, cursor: 'pointer' }}
        onClick={() => navigate(`/chat/${conversation.id}`)}
        position="relative"
      >
        <HStack spacing={3}>
          <Box position="relative">
            {conversation.isGroup ? (
              <Box
                width="48px"
                height="48px"
                borderRadius="full"
                bg="brand.100"
                display="flex"
                alignItems="center"
                justifyContent="center"
                color="brand.600"
              >
                <FiUsers size={24} />
              </Box>
            ) : (
              <Avatar
                size="md"
                name={displayName}
                src={displayAvatar}
                bg="brand.500"
                color="white"
              />
            )}
            {!conversation.isGroup && conversation.participants[0]?.isOnline && (
              <Box
                position="absolute"
                bottom="0"
                right="0"
                width="14px"
                height="14px"
                borderRadius="full"
                bg="green.500"
                border="2px solid"
                borderColor={bgColor}
              />
            )}
          </Box>
          
          <Box flex="1" minW={0}>
            <Flex justify="space-between" align="center" mb={1}>
              <Text fontWeight="medium" color={textColor} isTruncated>
                {displayName}
              </Text>
              {conversation.lastMessageTime && (
                <Text fontSize="xs" color={textMuted}>
                  {conversation.lastMessageTime}
                </Text>
              )}
            </Flex>
            
            <Text fontSize="sm" color={textMuted} isTruncated>
              {conversation.lastMessage || 'Aucun message'}
            </Text>
          </Box>
          
          {conversation.unreadCount > 0 && (
            <Badge
              colorScheme="blue"
              borderRadius="full"
              px={2}
              py={0.5}
              position="absolute"
              top="12px"
              right="12px"
            >
              {conversation.unreadCount}
            </Badge>
          )}
        </HStack>
      </Box>
    );
  };

  const renderContactItem = (contact: Contact) => (
    <Box
      key={contact.id}
      p={3}
      borderRadius="md"
      _hover={{ bg: hoverBg, cursor: 'pointer' }}
      onClick={() => {
        // Créer ou ouvrir une conversation avec ce contact
        const existingConversation = conversations.find(
          conv => !conv.isGroup && conv.participants.some(p => p.id === contact.id)
        );
        
        if (existingConversation) {
          navigate(`/chat/${existingConversation.id}`);
        } else {
          // Créer une nouvelle conversation
          const newConversationId = `new-${contact.id}`;
          navigate(`/chat/${newConversationId}`);
        }
      }}
    >
      <HStack spacing={3}>
        <Box position="relative">
          <Avatar
            size="md"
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
              width="14px"
              height="14px"
              borderRadius="full"
              bg="green.500"
              border="2px solid"
              borderColor={bgColor}
            />
          )}
        </Box>
        
        <Box flex="1" minW={0}>
          <Text fontWeight="medium" color={textColor} isTruncated>
            {contact.name}
          </Text>
          <Text fontSize="sm" color={textMuted} isTruncated>
            {contact.isOnline ? 'En ligne' : contact.lastSeen || 'Hors ligne'}
          </Text>
        </Box>
        
        <HStack spacing={1}>
          <Tooltip label="Appeler">
            <IconButton
              aria-label="Appeler"
              icon={<FiPhone />}
              size="sm"
              variant="ghost"
              colorScheme="blue"
              onClick={(e) => {
                e.stopPropagation();
                // TODO: Démarrer un appel
                console.log('Appeler:', contact.name);
              }}
            />
          </Tooltip>
          
          <Tooltip label="Vidéo">
            <IconButton
              aria-label="Appel vidéo"
              icon={<FiVideo />}
              size="sm"
              variant="ghost"
              colorScheme="blue"
              onClick={(e) => {
                e.stopPropagation();
                // TODO: Démarrer un appel vidéo
                console.log('Appel vidéo avec:', contact.name);
              }}
            />
          </Tooltip>
        </HStack>
      </HStack>
    </Box>
  );

  const renderContent = () => {
    if (isLoading) {
      return (
        <Flex justify="center" align="center" height="300px">
          <Spinner size="xl" thickness="3px" />
        </Flex>
      );
    }

    switch (activeTab) {
      case 'recent':
        return (
          <VStack spacing={0} align="stretch" divider={<Divider />}>
            {filteredConversations.length > 0 ? (
              filteredConversations.map(renderConversationItem)
            ) : (
              <Box p={6} textAlign="center">
                <Text color={textMuted}>Aucune conversation récente</Text>
                <Button
                  leftIcon={<FiMessageSquare />}
                  colorScheme="blue"
                  variant="ghost"
                  mt={4}
                  onClick={() => setActiveTab('contacts')}
                >
                  Commencer une conversation
                </Button>
              </Box>
            )}
          </VStack>
        );
      
      case 'groups':
        const groups = filteredConversations.filter(conv => conv.isGroup);
        return (
          <VStack spacing={0} align="stretch" divider={<Divider />}>
            {groups.length > 0 ? (
              groups.map(renderConversationItem)
            ) : (
              <Box p={6} textAlign="center">
                <Text color={textMuted}>Aucun groupe trouvé</Text>
                <Button
                  leftIcon={<FiUsers />}
                  colorScheme="blue"
                  variant="ghost"
                  mt={4}
                  onClick={onOpen}
                >
                  Créer un groupe
                </Button>
              </Box>
            )}
          </VStack>
        );
      
      case 'contacts':
        return (
          <VStack spacing={0} align="stretch">
            <Box p={3} borderBottomWidth="1px">
              <Button
                leftIcon={<FiUserPlus />}
                colorScheme="blue"
                width="100%"
                onClick={onOpen}
              >
                Ajouter un contact
              </Button>
            </Box>
            
            <VStack spacing={0} align="stretch" divider={<Divider />}>
              {filteredContacts.length > 0 ? (
                filteredContacts.map(renderContactItem)
              ) : (
                <Box p={6} textAlign="center">
                  <Text color={textMuted}>Aucun contact trouvé</Text>
                </Box>
              )}
            </VStack>
          </VStack>
        );
      
      case 'favorites':
        return (
          <Box p={6} textAlign="center">
            <Icon as={FiStar} boxSize={8} color="yellow.400" mb={3} />
            <Text color={textMuted} mb={4}>
              Marquez vos conversations préférées pour les retrouver facilement
            </Text>
            <Text fontSize="sm" color={textMuted}>
              Cliquez sur l'icône d'étoile à côté d'une conversation pour l'ajouter à vos favoris
            </Text>
          </Box>
        );
      
      default:
        return null;
    }
  };

  return (
    <Box flex="1" bg={bgColor} borderRadius="lg" overflow="hidden" borderWidth="1px" borderColor={borderColor}>
      {/* En-tête */}
      <Box p={4} borderBottomWidth="1px" borderColor={borderColor}>
        <Text fontSize="xl" fontWeight="bold" color={textColor} mb={1}>
          {activeTab === 'recent' && `Messages (${filteredConversations.length})`}
          {activeTab === 'groups' && `Groupes (${filteredConversations.filter(c => c.isGroup).length})`}
          {activeTab === 'contacts' && `Contacts (${filteredContacts.length})`}
          {activeTab === 'favorites' && 'Favoris'}
        </Text>
        
        <InputGroup size="md" mt={2}>
          <InputLeftElement pointerEvents="none">
            <FiSearch color="gray.500" />
          </InputLeftElement>
          <Input
            placeholder={`Rechercher ${activeTab === 'contacts' ? 'des contacts' : 'des conversations'}...`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            bg={useColorModeValue('gray.50', 'gray.700')}
            border="none"
            _focus={{ bg: 'white', shadow: 'sm' }}
          />
        </InputGroup>
      </Box>
      
      {/* Onglets */}
      <Flex borderBottomWidth="1px" borderColor={borderColor} overflowX="auto">
        <Button
          variant="ghost"
          borderRadius="none"
          flex="1"
          fontWeight={activeTab === 'recent' ? 'semibold' : 'normal'}
          color={activeTab === 'recent' ? 'brand.500' : textColor}
          borderBottomWidth="2px"
          borderBottomColor={activeTab === 'recent' ? 'brand.500' : 'transparent'}
          onClick={() => setActiveTab('recent')}
          leftIcon={<FiMessageSquare />}
        >
          Récents
        </Button>
        
        <Button
          variant="ghost"
          borderRadius="none"
          flex="1"
          fontWeight={activeTab === 'groups' ? 'semibold' : 'normal'}
          color={activeTab === 'groups' ? 'brand.500' : textColor}
          borderBottomWidth="2px"
          borderBottomColor={activeTab === 'groups' ? 'brand.500' : 'transparent'}
          onClick={() => setActiveTab('groups')}
          leftIcon={<FiUsers />}
        >
          Groupes
        </Button>
        
        <Button
          variant="ghost"
          borderRadius="none"
          flex="1"
          fontWeight={activeTab === 'contacts' ? 'semibold' : 'normal'}
          color={activeTab === 'contacts' ? 'brand.500' : textColor}
          borderBottomWidth="2px"
          borderBottomColor={activeTab === 'contacts' ? 'brand.500' : 'transparent'}
          onClick={() => setActiveTab('contacts')}
          leftIcon={<FiUserPlus />}
        >
          Contacts
        </Button>
        
        <Button
          variant="ghost"
          borderRadius="none"
          flex="1"
          fontWeight={activeTab === 'favorites' ? 'semibold' : 'normal'}
          color={activeTab === 'favorites' ? 'brand.500' : textColor}
          borderBottomWidth="2px"
          borderBottomColor={activeTab === 'favorites' ? 'brand.500' : 'transparent'}
          onClick={() => setActiveTab('favorites')}
          leftIcon={<FiStar />}
        >
          Favoris
        </Button>
      </Flex>
      
      {/* Contenu */}
      <Box height="calc(100vh - 220px)" overflowY="auto">
        {renderContent()}
      </Box>
      
      {/* Bouton flottant pour nouvelle conversation */}
      <Box position="fixed" bottom="24px" right="24px">
        <Menu>
          <MenuButton
            as={Button}
            colorScheme="blue"
            size="lg"
            borderRadius="full"
            width="56px"
            height="56px"
            p={0}
            boxShadow="lg"
          >
            <FiPlus size={24} />
          </MenuButton>
          <MenuList minW="200px">
            <MenuItem icon={<FiMessageSquare />} onClick={() => setActiveTab('contacts')}>
              Nouvelle conversation
            </MenuItem>
            <MenuItem icon={<FiUsers />} onClick={onOpen}>
              Créer un groupe
            </MenuItem>
            <MenuDivider />
            <MenuItem icon={<FiMail />}>
              Nouveau message de diffusion
            </MenuItem>
          </MenuList>
        </Menu>
      </Box>
    </Box>
  );
};

export default HomePage;
