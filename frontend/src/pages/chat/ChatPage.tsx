import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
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
  Menu,
  MenuButton,
  MenuList,
  MenuItem,
  MenuDivider,
  useToast,
  useColorModeValue,
  Tooltip,
  Icon,
  Badge,
  Spinner,
  Textarea,
  Image,
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  ModalCloseButton,
  Progress,
} from '@chakra-ui/react';
import {
  FiSend,
  FiPaperclip,
  FiSmile,
  FiMic,
  FiMoreVertical,
  FiChevronDown,
  FiChevronLeft,
  FiSearch,
  FiUserPlus,
  FiUsers,
  FiTrash2,
  FiVolumeX,
  FiBellOff,
  FiStar,
  FiImage,
  FiFile,
  FiX,
} from 'react-icons/fi';
import { useAuth } from '../../contexts/AuthContext';
import EmojiPicker from 'emoji-picker-react';
import type { EmojiClickData } from 'emoji-picker-react';
import { webSocketService } from '../../services/websocket.service';
import type { Message as WSMessage } from '../../types';
import type { Message as ApiMessage } from '../../types';
import { messagesService } from '../../services/messages.service';
import { conversationService } from '../../services/conversation.service';
import type { Conversation as APIConversation } from '../../types';
import { API_BASE_URL, SUPPORTED_FILE_TYPES, MAX_FILE_SIZE } from '../../config';

// Types pour les messages et les conversations
interface Message {
  id: string;
  content: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  timestamp: string;
  status: 'sending' | 'sent' | 'delivered' | 'read' | 'failed';
  type: 'text' | 'image' | 'file' | 'system';
  metadata?: Record<string, any>;
  replyTo?: {
    id: string;
    content: string;
    senderName: string;
  };
}

interface Conversation {
  id: string;
  name: string;
  isGroup: boolean;
  participants: Array<{
    id: string;
    name: string;
    avatar?: string;
    isOnline: boolean;
  }>;
  lastMessage?: {
    content: string;
    timestamp: string;
  };
  unreadCount: number;
}

// Helpers URL absolue pour pièces jointes (WebSocket)
const API_ORIGIN = API_BASE_URL.replace(/\/?api\/?$/, '');
const absUrl = (url?: string) => {
  if (!url) return url;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  if (url.startsWith('/')) return `${API_ORIGIN}${url}`;
  return `${API_ORIGIN}/${url}`;
};

// Mappe un message WS (côté API) vers le type de message affiché dans ce composant
const mapWSMessageToChat = (
  ws: WSMessage | any,
  currentUserId?: string,
  participants?: Array<{ userId: string; user: { username?: string; avatar?: string } }>
): Message => {
  const sid = ws.senderId || ws.sender?.id || '';
  const p = participants?.find((pp) => pp.userId === sid);
  const resolvedName = sid === currentUserId ? 'Moi' : (p?.user?.username || ws.sender?.username || 'Utilisateur');
  const resolvedAvatar = p?.user?.avatar || ws.sender?.avatar;
  return {
    id: ws.id || ws.tempId || `ws-${Date.now()}`,
    content: ws.content,
    senderId: sid,
    senderName: resolvedName,
    senderAvatar: resolvedAvatar,
    timestamp: ws.createdAt || new Date().toISOString(),
    status: ws.status ?? 'sent',
    type: ws.type,
    metadata: ws.metadata ? { ...ws.metadata, url: absUrl(ws.metadata.url) } : undefined,
    replyTo: ws.replyTo
      ? {
          id: ws.replyTo.id,
          content: ws.replyTo.content,
          senderName: ws.replyTo.sender?.username || 'Utilisateur',
        }
      : undefined,
  };
};

const ChatPage: React.FC = () => {
  const { conversationId } = useParams<{ conversationId?: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isOpen, onOpen, onClose } = useDisclosure();
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [conv, setConv] = useState<APIConversation | null>(null);
  const convRef = useRef<APIConversation | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const toast = useToast();
  const bgColor = useColorModeValue('white', 'gray.800');
  const borderColor = useColorModeValue('gray.200', 'gray.700');
  const inputBg = useColorModeValue('gray.100', 'gray.700');
  const hoverBg = useColorModeValue('gray.50', 'gray.700');
  const activeBg = useColorModeValue('gray.200', 'gray.600');
  const textColor = useColorModeValue('gray.800', 'whiteAlpha.900');
  const textMuted = useColorModeValue('gray.500', 'gray.400');
  const { isOpen: isInfoOpen, onOpen: onInfoOpen, onClose: onInfoClose } = useDisclosure();
  const [isTypingPeer, setIsTypingPeer] = useState(false);
  const typingTimeoutRef = useRef<any>(null);
  const typingSentRef = useRef(false);
  const typingStopTimerRef = useRef<any>(null);

  // Valeurs d'affichage pour l'en-tête (nom/avatar/présence)
  const otherParticipant = conv?.isGroup
    ? undefined
    : conv?.participants.find((p) => p.userId !== (user?.id || ''));
  const headerName = conv?.isGroup
    ? (conv?.name || 'Groupe')
    : (otherParticipant?.user.username || user?.username || 'Utilisateur');
  const headerAvatar = conv?.isGroup ? undefined : otherParticipant?.user.avatar;
  const headerOnline = conv?.isGroup ? undefined : otherParticipant?.user.isOnline;

  // Rejoindre la conversation actuelle via Socket.IO et écouter les nouveaux messages
  useEffect(() => {
    if (!conversationId) return;

    // Joindre la salle côté serveur
    webSocketService.joinConversation(conversationId);

    // Écouter les messages entrants (événement 'message' contenant {type, data})
    const off = webSocketService.onMessage((wsMsg: WSMessage) => {
      if (!wsMsg || wsMsg.conversationId !== conversationId) return;
      setMessages((prev) => [
        ...prev,
        mapWSMessageToChat(wsMsg, user?.id, convRef.current?.participants as any),
      ]);
    });

    return () => {
      off();
      webSocketService.leaveConversation(conversationId);
    };
  }, [conversationId, user?.id]);

  // Écouter les mises à jour de présence (user_online)
  useEffect(() => {
    const off = webSocketService.onUserOnline(({ userId, isOnline, lastSeen }) => {
      setConv((prev) => {
        if (!prev) return prev;
        const has = prev.participants.some((p) => p.userId === userId);
        if (!has) return prev;
        return {
          ...prev,
          participants: prev.participants.map((p) =>
            p.userId === userId ? { ...p, user: { ...p.user, isOnline, lastSeen } } : p
          ),
        } as APIConversation;
      });
    });
    return () => off();
  }, []);

  useEffect(() => {
    const off = webSocketService.onTyping(({ conversationId: cid, userId, isTyping }) => {
      if (!conversationId) return;
      if (cid !== conversationId) return;
      if (userId === (user?.id || '')) return;
      if (isTyping) {
        setIsTypingPeer(true);
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = setTimeout(() => setIsTypingPeer(false), 2000);
      } else {
        setIsTypingPeer(false);
      }
    });
    return () => {
      off();
      if (typingTimeoutRef.current) { clearTimeout(typingTimeoutRef.current); typingTimeoutRef.current = null; }
    };
  }, [conversationId, user?.id]);

  // Ré-appliquer les noms/avatars dès que les participants sont connus
  useEffect(() => {
    if (!convRef.current) return;
    const participants = convRef.current.participants as any[];
    setMessages((prev) =>
      prev.map((m) => {
        const p = participants?.find((pp) => pp.userId === m.senderId);
        const name = m.senderId === (user?.id || '') ? 'Moi' : (p?.user?.username || m.senderName || 'Utilisateur');
        const avatar = m.senderId === (user?.id || '') ? (user as any)?.avatar : (p?.user?.avatar || m.senderAvatar);
        return name === m.senderName && avatar === m.senderAvatar ? m : { ...m, senderName: name, senderAvatar: avatar };
      })
    );
  }, [conv?.participants, user?.id]);

  // Snapshot de présence initiale (user_online_batch)
  useEffect(() => {
    const off = webSocketService.onUserOnlineBatch(({ userIds }) => {
      if (!Array.isArray(userIds)) return;
      setConv((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          participants: prev.participants.map((p) =>
            userIds.includes(p.userId)
              ? { ...p, user: { ...p.user, isOnline: true } }
              : p
          ),
        } as APIConversation;
      });
    });
    return () => off();
  }, []);

  // Charger les informations de la conversation (participants, nom...)
  useEffect(() => {
    if (!conversationId) return;
    let cancelled = false;
    (async () => {
      try {
        const c = await conversationService.getConversation(conversationId);
        if (!cancelled) {
          setConv(c);
          convRef.current = c;
        }
      } catch (e) {
        console.error('Erreur de chargement de la conversation', e);
      }
    })();
    return () => { cancelled = true; };
  }, [conversationId]);

  // Harmoniser l'ID de conversation directe (éviter l'ouverture de doublons côté route)
  useEffect(() => {
    if (!conversationId || !user?.id) return;
    let cancelled = false;
    (async () => {
      try {
        const current = await conversationService.getConversation(conversationId);
        if (cancelled || !current || current.isGroup) return;
        const all = await conversationService.listConversations(0, 200);
        const participantsIds = current.participants.map((p) => p.userId).sort();
        const samePair = all.filter(
          (c) => !c.isGroup && c.participants.map((p) => p.userId).sort().join('|') === participantsIds.join('|')
        );
        if (samePair.length <= 1) return;
        // Choisir un ID canonique déterministe (plus petit id)
        const canonical = samePair.reduce((min, c) => (c.id < min.id ? c : min), samePair[0]);
        if (canonical.id !== conversationId) {
          navigate(`/chat/${canonical.id}`, { replace: true });
        }
      } catch (e) {
        // silencieux
      }
    })();
    return () => { cancelled = true; };
  }, [conversationId, user?.id]);

  // Charger les messages réels depuis l'API
  useEffect(() => {
    if (!conversationId) return;
    let cancelled = false;
    const mapApiToChat = (m: ApiMessage): Message => {
      const p = convRef.current?.participants?.find((pp) => pp.userId === m.senderId);
      const name = m.sender?.username || (m.senderId === user?.id ? 'Moi' : (p?.user?.username || 'Utilisateur'));
      const avatar = m.sender?.avatar || p?.user?.avatar;
      return {
        id: m.id,
        content: m.content,
        senderId: m.senderId,
        senderName: name,
        senderAvatar: avatar,
        timestamp: m.createdAt,
        status: m.status,
        type: m.type,
        metadata: m.metadata,
        replyTo: m.replyTo ? { id: m.replyTo.id, content: m.replyTo.content, senderName: m.replyTo.sender?.username || 'Utilisateur' } : undefined,
      };
    };
    
    (async () => {
      try {
        setIsLoading(true);
        const list = await messagesService.fetchMessages(conversationId);
        if (!cancelled) setMessages(list.reverse().map((m) => mapApiToChat(m)));
      } catch (e) {
        console.error('Erreur de chargement des messages', e);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [conversationId, user?.id]);

  // Faire défiler vers le bas quand de nouveaux messages arrivent
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!message.trim() && !selectedFile) || !conversationId) return;

    setIsSending(true);
    try {
      // 1) Uploader le fichier si présent
      let attachment: { url: string; name: string; size: number; type: string } | null = null;
      let msgType: 'text' | 'image' | 'file' = 'text';
      if (selectedFile) {
        setUploadProgress(0);
        attachment = await messagesService.uploadAttachment(selectedFile, (p) => setUploadProgress(p));
        msgType = selectedFile.type.startsWith('image/') ? 'image' : 'file';
      }

      const tempId = `temp-${Date.now()}`;
      const optimistic: Message = {
        id: tempId,
        content: message || (attachment?.name ?? ''),
        senderId: user?.id || '',
        senderName: user?.username || 'Moi',
        timestamp: new Date().toISOString(),
        status: 'sending',
        type: msgType,
        metadata: attachment ? { ...attachment } : undefined,
        replyTo: replyTo
          ? { id: replyTo.id, content: replyTo.content, senderName: replyTo.senderName }
          : undefined,
      };

      // 2) Ajouter à l'UI puis réinitialiser les champs
      setMessages((prev) => [...prev, optimistic]);
      setMessage('');
      setReplyTo(null);
      setSelectedFile(null);
      setFilePreview(null);

      // 3) Envoyer via Socket.IO avec l'URL d'attachement incluse
      webSocketService.sendMessage({
        conversationId,
        content: optimistic.content,
        type: msgType,
        metadata: attachment
          ? { url: attachment.url, name: attachment.name, size: attachment.size, type: attachment.type }
          : undefined,
        replyToId: replyTo?.id,
        senderId: user?.id,
        createdAt: new Date().toISOString(),
        status: 'sent',
        tempId,
      } as any);

      try { if (conversationId) webSocketService.sendTypingIndicator(conversationId, false); } catch {}
      typingSentRef.current = false;
      if (typingStopTimerRef.current) { clearTimeout(typingStopTimerRef.current); typingStopTimerRef.current = null; }

      // 4) Mise à jour du statut (envoyé)
      await new Promise((r) => setTimeout(r, 300));
      setMessages((prev) => prev.map((m) => (m.id === tempId ? { ...m, status: 'sent' } : m)));
    } catch (error) {
      console.error('Erreur lors de l\'upload/envoi:', error);
      setMessages((prev) => {
        if (!prev.length) return prev;
        const out = [...prev];
        const idx = out.findIndex((m) => m.status === 'sending' && m.senderId === (user?.id || ''));
        if (idx >= 0) out[idx] = { ...out[idx], status: 'failed' };
        return out;
      });
      toast({
        title: 'Erreur',
        description: 'Upload ou envoi échoué. Veuillez réessayer.',
        status: 'error',
        duration: 3000,
        isClosable: true,
      });
    } finally {
      setIsSending(false);
      setUploadProgress(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validation type/poids
    const allowed = new Set<string>(SUPPORTED_FILE_TYPES);
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const allowedExt = new Set(['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt']);
    const typeOk = file.type.startsWith('image/') || allowed.has(file.type) || allowedExt.has(ext);
    if (!typeOk) {
      toast({
        title: 'Type de fichier non supporté',
        description: `Type détecté: ${file.type || ext}.`,
        status: 'warning',
        duration: 4000,
        isClosable: true,
      });
      if (e.target) e.target.value = '';
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      toast({
        title: 'Fichier trop volumineux',
        description: `Taille max: ${(MAX_FILE_SIZE / (1024 * 1024)).toFixed(0)} Mo`,
        status: 'warning',
        duration: 4000,
        isClosable: true,
      });
      if (e.target) e.target.value = '';
      return;
    }

    setSelectedFile(file);

    // Afficher un aperçu si c'est une image
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setFilePreview(event.target?.result as string);
      };
      reader.readAsDataURL(file);
    }

    // Réinitialiser la valeur du champ de fichier pour permettre la sélection du même fichier à nouveau
    if (e.target) {
      e.target.value = '';
    }
  };

  const removeFile = () => {
    setSelectedFile(null);
    setFilePreview(null);
    setUploadProgress(null);
  };

  const handleEmojiClick = (emojiData: EmojiClickData) => {
    setMessage(prev => prev + emojiData.emoji);
  };

  const handleReply = (message: Message) => {
    setReplyTo(message);
    // Faire défiler vers le champ de saisie
    setTimeout(() => {
      document.getElementById('message-input')?.focus();
    }, 100);
  };

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (timestamp: string) => {
    const date = new Date(timestamp);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    
    if (date.toDateString() === today.toDateString()) {
      return 'Aujourd\'hui';
    } else if (date.toDateString() === yesterday.toDateString()) {
      return 'Hier';
    } else {
      return date.toLocaleDateString('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      });
    }
  };

  const renderMessage = (message: Message, index: number) => {
    const isCurrentUser = message.senderId === user?.id;
    const showAvatar = !isCurrentUser && (
      index === messages.length - 1 ||
      messages[index + 1]?.senderId !== message.senderId
    );
    
    const showDate = index === 0 || 
      new Date(message.timestamp).toDateString() !== new Date(messages[index - 1].timestamp).toDateString();
    
    return (
      <React.Fragment key={message.id}>
        {showDate && (
          <Flex justify="center" my={4}>
            <Text
              fontSize="xs"
              color={textMuted}
              bg={bgColor}
              px={3}
              py={1}
              borderRadius="full"
              borderWidth="1px"
              borderColor={borderColor}
            >
              {formatDate(message.timestamp)}
            </Text>
          </Flex>
        )}
        
        <Flex
          direction={isCurrentUser ? 'row-reverse' : 'row'}
          align={message.type === 'text' ? 'flex-end' : 'flex-start'}
          my={1}
          mx={2}
          maxW="80%"
          ml={isCurrentUser ? 'auto' : 0}
        >
          {/* Avatar (seulement pour les messages des autres utilisateurs) */}
          {!isCurrentUser && showAvatar ? (
            <Box mr={2} alignSelf="flex-end" mb={2}>
              <Avatar
                size="sm"
                name={message.senderName}
                src={message.senderAvatar}
                bg="brand.500"
                color="white"
              />
            </Box>
          ) : !isCurrentUser ? (
            <Box w="32px" mr={2} />
          ) : null}
          
          {/* Contenu du message */}
          <Flex
            direction="column"
            align={isCurrentUser ? 'flex-end' : 'flex-start'}
            maxW="100%"
          >
            {!isCurrentUser && showAvatar && (
              <Text fontSize="xs" color={textMuted} mb={1} ml={1}>
                {message.senderName}
              </Text>
            )}
            
            {/* Réponse à un message */}
            {message.replyTo && (
              <Box
                bg={isCurrentUser ? 'brand.50' : 'gray.100'}
                borderRadius="md"
                p={2}
                mb={1}
                borderLeft="3px solid"
                borderColor={isCurrentUser ? 'brand.400' : 'gray.400'}
                fontSize="sm"
                color={textMuted}
                maxW="100%"
                overflow="hidden"
              >
                <Text fontWeight="medium" isTruncated>
                  {message.replyTo.senderName}
                </Text>
                <Text isTruncated>{message.replyTo.content}</Text>
              </Box>
            )}
            
            {/* Contenu du message */}
            <Box
              bg={isCurrentUser ? 'brand.500' : 'gray.100'}
              color={isCurrentUser ? 'white' : textColor}
              px={4}
              py={2}
              borderRadius="lg"
              borderTopLeftRadius={!isCurrentUser && !showAvatar ? 'md' : 'lg'}
              borderTopRightRadius={isCurrentUser ? 'md' : 'lg'}
              position="relative"
              _hover={{ '& .message-actions': { opacity: 1 } }}
            >
              {message.type === 'text' ? (
                <Text whiteSpace="pre-wrap" wordBreak="break-word">
                  {message.content}
                </Text>
              ) : message.type === 'image' ? (
                <Box
                  as="img"
                  src={message.metadata?.url || message.content}
                  alt="Image partagée"
                  maxW="300px"
                  maxH="300px"
                  borderRadius="md"
                  cursor="pointer"
                  onClick={() => {
                    const url = message.metadata?.url || message.content;
                    if (url) window.open(url, '_blank');
                  }}
                />
              ) : message.type === 'file' ? (
                <Flex
                  align="center"
                  bg={isCurrentUser ? 'brand.400' : 'white'}
                  color={isCurrentUser ? 'white' : 'gray.800'}
                  p={2}
                  borderRadius="md"
                  maxW="250px"
                  cursor="pointer"
                  _hover={{ bg: isCurrentUser ? 'brand.600' : 'gray.100' }}
                  onClick={() => {
                    const url = message.metadata?.url || message.content;
                    if (url) window.open(url, '_blank');
                  }}
                >
                  <Icon as={FiFile} boxSize={5} mr={2} />
                  <Box flex="1" minW={0}>
                    <Text isTruncated fontSize="sm" fontWeight="medium">
                      {message.metadata?.name || 'Fichier'}
                    </Text>
                    <Text fontSize="xs">
                      {(message.metadata?.size
                        ? Math.round(message.metadata.size / 1024)
                        : 0
                      )} KB
                    </Text>
                  </Box>
                </Flex>
              ) : null}
              
              {/* Actions du message (affichées au survol) */}
              <HStack
                className="message-actions"
                position="absolute"
                top="-10px"
                left={isCurrentUser ? 'auto' : '-10px'}
                right={isCurrentUser ? '-10px' : 'auto'}
                bg={bgColor}
                borderRadius="full"
                p={1}
                spacing={0}
                boxShadow="md"
                opacity={0}
                transition="opacity 0.2s"
              >
                <Tooltip label="Répondre" placement="top">
                  <IconButton
                    aria-label="Répondre"
                    icon={<FiChevronDown size={16} />}
                    size="xs"
                    variant="ghost"
                    borderRadius="full"
                    onClick={() => handleReply(message)}
                  />
                </Tooltip>
                
                <Tooltip label="Réagir" placement="top">
                  <IconButton
                    aria-label="Réagir"
                    icon={<FiSmile size={16} />}
                    size="xs"
                    variant="ghost"
                    borderRadius="full"
                    onClick={() => {
                      // TODO: Ajouter une réaction
                      console.log('Ajouter une réaction au message:', message.id);
                    }}
                  />
                </Tooltip>
                
                <Menu>
                  <Tooltip label="Plus d'options" placement="top">
                    <MenuButton
                      as={IconButton}
                      aria-label="Plus d'options"
                      icon={<FiMoreVertical size={16} />}
                      size="xs"
                      variant="ghost"
                      borderRadius="full"
                    />
                  </Tooltip>
                  <MenuList minW="200px" zIndex="popover">
                    <MenuItem icon={<FiTrash2 />}>
                      Supprimer pour moi
                    </MenuItem>
                    <MenuItem icon={<FiVolumeX />}>
                      Ne plus suivre
                    </MenuItem>
                    <MenuDivider />
                    <MenuItem icon={<FiBellOff />}>
                      Désactiver les notifications
                    </MenuItem>
                  </MenuList>
                </Menu>
              </HStack>
              
              {/* Heure et statut du message */}
              <HStack
                spacing={1}
                mt={1}
                justify={isCurrentUser ? 'flex-end' : 'flex-start'}
              >
                <Text fontSize="xs" opacity={0.7}>
                  {formatTime(message.timestamp)}
                </Text>
                
                {isCurrentUser && (
                  <Box>
                    {message.status === 'sending' && <Spinner size="xs" />}
                    {message.status === 'sent' && (
                      <Box as="span" color="blue.300">✓</Box>
                    )}
                    {message.status === 'delivered' && (
                      <Box as="span" color="blue.300">✓✓</Box>
                    )}
                    {message.status === 'read' && (
                      <Box as="span" color="blue.500">✓✓</Box>
                    )}
                    {message.status === 'failed' && (
                      <Box as="span" color="red.500" title="Échec de l'envoi">
                        ✕
                      </Box>
                    )}
                  </Box>
                )}
              </HStack>
            </Box>
          </Flex>
        </Flex>
      </React.Fragment>
    );
  };

  return (
    <Flex direction="column" h="100vh" bg={bgColor}>
      {/* En-tête de la conversation */}
      <Flex
        align="center"
        p={3}
        borderBottomWidth="1px"
        borderColor={borderColor}
        bg={bgColor}
        position="sticky"
        top={0}
        zIndex="sticky"
      >
        <IconButton
          display={{ base: 'flex', md: 'none' }}
          icon={<FiChevronLeft />}
          aria-label="Retour"
          variant="ghost"
          mr={2}
          onClick={() => navigate('/')}
        />
        
        <Flex
          align="center"
          flex="1"
          cursor="pointer"
          onClick={onInfoOpen}
          _hover={{ bg: hoverBg, borderRadius: 'md' }}
          p={2}
        >
          <Avatar
            size="sm"
            name={headerName}
            src={headerAvatar}
            mr={3}
            bg="brand.500"
            color="white"
          />
          <Box>
            <Text fontWeight="medium" color={textColor}>
              {headerName}
            </Text>
            <Text fontSize="xs" color={textMuted}>
              {isTypingPeer ? "En train d'écrire..." : (headerOnline ? 'En ligne' : 'Hors ligne')}
            </Text>
          </Box>
        </Flex>
        
        <HStack spacing={1}>
          <IconButton
            icon={<FiSearch />}
            aria-label="Rechercher"
            variant="ghost"
            size="sm"
          />
          <IconButton
            icon={<FiUserPlus />}
            aria-label="Ajouter des participants"
            variant="ghost"
            size="sm"
          />
          <Menu>
            <MenuButton
              as={IconButton}
              icon={<FiMoreVertical />}
              aria-label="Options"
              variant="ghost"
              size="sm"
            />
            <MenuList>
              <MenuItem icon={<FiUsers />}>Détails du groupe</MenuItem>
              <MenuItem icon={<FiVolumeX />}>Éteindre les notifications</MenuItem>
              <MenuDivider />
              <MenuItem icon={<FiTrash2 />} color="red.500">
                Supprimer la conversation
              </MenuItem>
            </MenuList>
          </Menu>
        </HStack>
      </Flex>
      
      {/* Zone des messages */}
      <Flex
        flex="1"
        direction="column"
        p={4}
        overflowY="auto"
        bgImage="url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABQAAAAUCAYAAACNiR0NAAAABmJLR0QA/wD/AP+gvaeTAAAACXBIWXMAAAsTAAALEwEAmpwYAAAAB3RJTUUH4AkEEjIXDxLp7QAAAB1pVFh0Q29tbWVudAAAAAAAQ3JlYXRlZCB3aXRoIEdJTVBkLmUHAAAAMElEQVQ4y2P8//8/AzUBEwMVwaiBgw0YFj5kZGRkZGRkZGRkZGRkZGRkZGRkZGRkZAS8CgY1jBpIRQAAR6QZ3r5Gt7EAAAAASUVORK5CYII=')"
        bgRepeat="repeat"
        bgSize="200px 200px"
      >
        {isLoading ? (
          <Flex flex="1" justify="center" align="center">
            <Spinner size="xl" thickness="3px" />
          </Flex>
        ) : messages.length === 0 ? (
          <Flex flex="1" justify="center" align="center" direction="column">
            <Text fontSize="xl" fontWeight="medium" color={textMuted} mb={4}>
              Aucun message
            </Text>
            <Text color={textMuted} textAlign="center" maxW="400px">
              Envoyez votre premier message pour commencer la conversation avec {headerName}.
            </Text>
          </Flex>
        ) : (
          <Box w="100%" h="100%" position="relative">
            <VStack spacing={1} align="stretch" w="100%" h="100%" overflowY="auto" pb={4}>
              {messages.map((msg, index) => renderMessage(msg, index))}
              <div ref={messagesEndRef} />
            </VStack>
            
            {/* Bouton pour faire défiler vers le bas */}
            {messages.length > 5 && (
              <IconButton
                aria-label="Aller aux messages récents"
                icon={<FiChevronDown />}
                size="sm"
                position="absolute"
                bottom="20px"
                right="20px"
                borderRadius="full"
                boxShadow="md"
                onClick={scrollToBottom}
              />
            )}
          </Box>
        )}
      </Flex>
      
      {/* Zone de saisie */}
      <Box
        p={3}
        borderTopWidth="1px"
        borderColor={borderColor}
        bg={bgColor}
        position="sticky"
        bottom={0}
      >
        {/* Aperçu du fichier sélectionné */}
        {selectedFile && (
          <Box
            position="relative"
            mb={3}
            p={2}
            bg={hoverBg}
            borderRadius="md"
            maxW="300px"
          >
            <IconButton
              icon={<FiX />}
              aria-label="Supprimer le fichier"
              size="xs"
              position="absolute"
              top={1}
              right={1}
              onClick={removeFile}
            />
            
            {filePreview ? (
              <Image
                src={filePreview}
                alt="Aperçu"
                maxH="100px"
                borderRadius="md"
                mb={1}
              />
            ) : (
              <HStack>
                <Icon as={FiFile} boxSize={5} />
                <Text fontSize="sm" isTruncated flex={1}>
                  {selectedFile.name}
                </Text>
              </HStack>
            )}
            
            <Text fontSize="xs" color={textMuted}>
              {(selectedFile.size / 1024).toFixed(1)} KB
            </Text>
          </Box>
        )}
        
        {/* Réponse à un message */}
        {replyTo && (
          <Flex
            bg={hoverBg}
            p={2}
            borderRadius="md"
            mb={2}
            position="relative"
          >
            <Box
              position="absolute"
              left={0}
              top={0}
              bottom={0}
              width="3px"
              bg="brand.500"
              borderTopLeftRadius="md"
              borderBottomLeftRadius="md"
            />
            
            <Box flex="1" ml={2} overflow="hidden">
              <Text fontSize="xs" fontWeight="medium" isTruncated>
                Réponse à {replyTo.senderName}
              </Text>
              <Text fontSize="xs" isTruncated>
                {replyTo.content.substring(0, 50)}
                {replyTo.content.length > 50 ? '...' : ''}
              </Text>
            </Box>
            
            <IconButton
              icon={<FiX />}
              aria-label="Annuler la réponse"
              size="xs"
              variant="ghost"
              onClick={() => setReplyTo(null)}
            />
          </Flex>
        )}
        
        {/* Formulaire d'envoi de message */}
        <form onSubmit={handleSendMessage}>
          <Flex align="center">
            <InputGroup size="lg">
              <InputLeftElement>
                <HStack spacing={1} pl={2}>
                  <Tooltip label="Ajouter un fichier">
                    <IconButton
                      aria-label="Ajouter un fichier"
                      icon={<FiPaperclip />}
                      variant="ghost"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                    />
                  </Tooltip>
                  
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    style={{ display: 'none' }}
                    accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt"
                  />
                </HStack>
              </InputLeftElement>
              
              <Input
                id="message-input"
                placeholder="Écrivez un message..."
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                  if (!conversationId) return;
                  if (!typingSentRef.current) {
                    try { webSocketService.sendTypingIndicator(conversationId, true); } catch {}
                    typingSentRef.current = true;
                  }
                  if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
                  typingStopTimerRef.current = setTimeout(() => {
                    try { webSocketService.sendTypingIndicator(conversationId!, false); } catch {}
                    typingSentRef.current = false;
                  }, 1200);
                }}
                pl="60px"
                pr="80px"
                bg={inputBg}
                border="none"
                _focus={{ bg: 'white', shadow: 'sm' }}
                onKeyPress={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage(e);
                  }
                }}
              />
              
              <Box position="absolute" right="10px" top="50%" transform="translateY(-50%)">
                <HStack spacing={0}>
                  <Tooltip label="Ajouter un emoji">
                    <IconButton
                      aria-label="Ajouter un emoji"
                      icon={<FiSmile />}
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                    />
                  </Tooltip>
                  
                  <Tooltip label="Enregistrer un message vocal">
                    <IconButton
                      aria-label="Enregistrer un message vocal"
                      icon={<FiMic />}
                      variant="ghost"
                      size="sm"
                    />
                  </Tooltip>
                </HStack>
              </Box>
            </InputGroup>
            
            <Button
              type="submit"
              colorScheme="blue"
              ml={2}
              px={4}
              isLoading={isSending}
              isDisabled={!message.trim() && !selectedFile}
            >
              Envoyer
            </Button>
          </Flex>
        </form>
        
        {/* Sélecteur d'émojis */}
        {showEmojiPicker && (
          <Box position="absolute" bottom="80px" right="20px" zIndex="popover">
            <EmojiPicker
              onEmojiClick={handleEmojiClick}
              autoFocusSearch={false}
              width={300}
              height={350}
              previewConfig={{
                showPreview: false,
              }}
              skinTonesDisabled
              searchDisabled={false}
            />
          </Box>
        )}
      </Box>
      
      {/* Modal d'informations sur la conversation */}
      <Modal isOpen={isInfoOpen} onClose={onInfoClose} size="md">
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>Détails de la conversation</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            <VStack spacing={4} align="stretch">
              <Flex direction="column" align="center" py={4}>
                <Avatar
                  size="xl"
                  name={headerName}
                  src={headerAvatar}
                  mb={3}
                />
                <Text fontSize="xl" fontWeight="medium">{headerName}</Text>
                <Text color={textMuted} fontSize="sm">
                  {headerOnline ? 'En ligne' : 'Hors ligne'}
                </Text>
              </Flex>
              
              <Divider />
              
              <Box>
                <Text fontWeight="medium" mb={2}>
                  À propos
                </Text>
                <Text color={textMuted} fontSize="sm">
                  Informations générales sur cette conversation.
                </Text>
              </Box>

              
              <Box>
                <Text fontWeight="medium" mb={2}>
                  Email
                </Text>
                <Text color={textMuted} fontSize="sm">
                  {otherParticipant?.user.email || ''}
                </Text>
              </Box>
              
              <Divider />
              
              <Box>
                <Text fontWeight="medium" mb={2}>
                  Fichiers, liens et documents
                </Text>
                <Text color="blue.500" fontSize="sm" cursor="pointer">
                  Voir les fichiers partagés
                </Text>
              </Box>
              
              <Divider />
              
              <Button leftIcon={<FiVolumeX />} variant="ghost" justifyContent="flex-start">
                Désactiver les notifications
              </Button>
              
              <Button leftIcon={<FiTrash2 />} variant="ghost" colorScheme="red" justifyContent="flex-start">
                Supprimer la conversation
              </Button>
            </VStack>
          </ModalBody>
          <ModalFooter>
            <Button colorScheme="blue" mr={3} onClick={onInfoClose}>
              Fermer
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </Flex>
  );
};

export default ChatPage;
