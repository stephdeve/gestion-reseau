import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import type { ReactNode } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { toast } from 'react-toastify';
import config from '../config/env';

// Types pour les événements WebSocket
interface WebSocketEvent {
  type: string;
  data: any;
}

type MessageType = 'text' | 'image' | 'file' | 'system';
type MessageStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

// Types pour les événements WebSocket
interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  type: MessageType;
  status: MessageStatus;
  createdAt: string;
  updatedAt: string;
  metadata?: Record<string, any>;
  replyTo?: string;
}

type TypingEvent = {
  conversationId: string;
  userId: string;
  userName: string;
  isTyping: boolean;
};

type MessageStatusUpdate = {
  messageId: string;
  status: 'delivered' | 'read';
  updatedAt: string;
};

type ConversationUpdate = {
  id: string;
  lastMessage?: {
    id: string;
    content: string;
    senderId: string;
    createdAt: string;
  };
  unreadCount: number;
  updatedAt: string;
};

// Types pour les écouteurs d'événements
type EventListener = (data: any) => void;

type WebSocketContextType = {
  socket: Socket | null;
  isConnected: boolean;
  // Envoi de messages
  sendMessage: (
    conversationId: string, 
    content: string, 
    type?: 'text' | 'image' | 'file' | 'system',
    replyTo?: string,
    metadata?: Record<string, any>
  ) => Promise<Message | null>;
  
  // Gestion des conversations
  joinConversation: (conversationId: string) => void;
  leaveConversation: (conversationId: string) => void;
  
  // Typing indicators
  sendTyping: (conversationId: string, isTyping: boolean) => void;
  
  // Statut des messages
  markAsRead: (messageId: string) => void;
  markMessagesAsDelivered: (messageIds: string[]) => void;
  
  // Gestion des événements
  onEvent: (eventType: string, callback: EventListener) => void;
  offEvent: (eventType: string, callback: EventListener) => void;
  
  // État des utilisateurs
  getOnlineStatus: (userId: string) => boolean | null;
  
  // Reconnection
  reconnect: () => void;
};

const WebSocketContext = createContext<WebSocketContextType | undefined>(undefined);

// Délai entre les tentatives de reconnexion (en ms)
const RECONNECT_INTERVAL = 3000;

// Fonction utilitaire pour le logging
const logger = {
  info: (message: string, data?: any) => {
    if (import.meta.env.DEV) {
      console.log(`[WebSocket] ${message}`, data || '');
    }
  },
  error: (message: string, error?: any) => {
    console.error(`[WebSocket Error] ${message}`, error || '');
  },
  warn: (message: string, data?: any) => {
    console.warn(`[WebSocket Warning] ${message}`, data || '');
  }
};
// Nombre maximum de tentatives de reconnexion
const MAX_RECONNECT_ATTEMPTS = 5;

export const WebSocketProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [connectionAttempts, setConnectionAttempts] = useState(0);
  const { user, isAuthenticated, getToken, logout: authLogout } = useAuth();
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const reconnectAttempts = useRef(0);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const eventListenersRef = useRef<Record<string, EventListener[]>>({});
  const onlineUsers = useRef<Set<string>>(new Set());
  const joinedConversations = useRef<Set<string>>(new Set());
  const messageQueue = useRef<Array<() => void>>([]);
  const isConnecting = useRef(false);

  // Initialiser la connexion WebSocket
  useEffect(() => {
    if (!isAuthenticated || !user) {
      logger.info('Déconnexion du WebSocket : utilisateur non authentifié');
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
        setIsConnected(false);
      }
      return;
    }
    const connect = async () => {
      try {
        const token = await getToken();
        if (!token) {
          logger.warn('Aucun token JWT, connexion WebSocket ignorée');
          return;
        }
        
        // Désactiver la connexion automatique
            logger.info(`Tentative de connexion WebSocket à ${config.wsUrl}`, { attempt: connectionAttempts + 1 });
            
            const socket = io(config.wsUrl, {
          autoConnect: false,
          reconnection: true,
          reconnectionAttempts: 5,
          reconnectionDelay: 1000,
          reconnectionDelayMax: 5000,
          timeout: 20000,
          auth: {
            token: `Bearer ${token}`,
          },
          transports: ['websocket', 'polling'],
        });

            socket.on('connect', () => {
              logger.info('Connecté au serveur WebSocket', { socketId: socket.id });
              setIsConnected(true);
              setConnectionAttempts(0); // Réinitialiser le comptueur de tentatives

              if (user?.id) {
                logger.info('Envoi de l\'événement user_online', { userId: user.id });
                socket.emit('user_online', { userId: user.id });
              }
            });

            socket.on('disconnect', (reason) => {
              logger.warn('Déconnecté du serveur WebSocket', { reason });
              setIsConnected(false);
              
              // Tentative de reconnexion automatique
              if (reason === 'io server disconnect' || reason === 'io client disconnect') {
                const attempt = connectionAttempts + 1;
                setConnectionAttempts(attempt);
                const delay = Math.min(1000 * attempt, 10000); // Maximum 10 secondes
                
                logger.info(`Tentative de reconnexion dans ${delay}ms...`, { attempt });
                
                setTimeout(() => {
                  if (socketRef.current) {
                    socketRef.current.connect();
                  }
                }, delay);
              }
            });

            socket.on('connect_error', (error) => {
              logger.error('Erreur de connexion WebSocket', { 
                error: error.message,
                stack: error.stack 
              });
              setIsConnected(false);
              
              // Gestion des erreurs spécifiques
              if (error.message.includes('401')) {
                logger.warn('Erreur d\'authentification - Déconnexion...');
                // Déclencher une déconnexion propre
                authLogout();
              }
            });

            socket.on('error', (error) => {
              logger.error('Erreur WebSocket', { 
                error: error.message || 'Erreur inconnue',
                code: error['code']
              });
            });

        // Gérer les événements personnalisés
        const handleEvent = (data: { type: string; data: any }) => {
          const listeners = eventListenersRef.current[data.type] || [];
          listeners.forEach(callback => callback(data.data));
        };

        // Écouter les événements du serveur
        socket.on('event', handleEvent);
        
        // Gérer la mise à jour des utilisateurs en ligne
        socket.on('user_online', (userId: string) => {
          onlineUsers.current.add(userId);
        });
        
        socket.on('user_offline', (userId: string) => {
          onlineUsers.current.delete(userId);
        });
        
        // Gérer la réception des messages
        socket.on('new_message', (message: Message) => {
          handleEvent({ type: 'new_message', data: message });
        });
        
        // Gérer les indicateurs de frappe
        socket.on('typing', (typingEvent: TypingEvent) => {
          handleEvent({ type: 'typing', data: typingEvent });
        });
        
        // Gérer les mises à jour de statut des messages
        socket.on('message_status_update', (update: MessageStatusUpdate) => {
          handleEvent({ type: 'message_status_update', data: update });
        });
        
        // Gérer les mises à jour de conversation
        socket.on('conversation_updated', (update: ConversationUpdate) => {
          handleEvent({ type: 'conversation_updated', data: update });
        });

        // Connecter le socket
        socket.connect();
        
        // Stocker la référence du socket
        socketRef.current = socket;

        return () => {
          // Nettoyer les écouteurs d'événements
          socket.off('connect');
          socket.off('disconnect');
          socket.off('connect_error');
          socket.off('error');
          socket.off('event', handleEvent);
          
          // Déconnecter le socket
          if (socket.connected) {
            socket.disconnect();
          }
          
          socketRef.current = null;
          setIsConnected(false);
        };
      } catch (error) {
        console.error('Failed to initialize WebSocket:', error);
      }
    };

    connect();

    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
        setIsConnected(false);
      }
    };
  }, [isAuthenticated, user, getToken]);

  // Fonction pour envoyer un message
  // Fonction pour marquer les messages comme livrés
  const markMessagesAsDelivered = (messageIds: string[]) => {
    if (!socketRef.current || !isConnected || !user?.id) return;
    
    socketRef.current.emit('mark_delivered', {
      messageIds,
      userId: user.id,
    });
  };

  // Vérifier le statut en ligne d'un utilisateur
  const getOnlineStatus = (userId: string): boolean | null => {
    if (!isConnected) return null;
    return onlineUsers.current.has(userId);
  };

  // Fonction de reconnexion manuelle
  const reconnect = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current.connect();
    }
  }, []);

  const sendMessage = async (
    conversationId: string, 
    content: string, 
    type: MessageType = 'text', 
    replyTo?: string,
    metadata?: Record<string, any>
  ): Promise<Message | null> => {
    if (!socketRef.current || !isConnected || !user?.id) {
      console.error('WebSocket is not connected or user not authenticated');
      return null;
    }

    try {
      const now = new Date().toISOString();
      const tempMessageId = `temp-${Date.now()}`;
      
      const messageData: Message = {
        id: tempMessageId,
        conversationId,
        content,
        type,
        status: 'sending',
        senderId: user.id,
        replyTo,
        metadata,
        createdAt: now,
        updatedAt: now,
      };

      // Créer un message temporaire avec un statut 'sending'
      const tempMessage = { ...messageData };
      
      // Émettre l'événement de message
      socketRef.current.emit('send_message', {
        ...messageData,
        // Ne pas envoyer les champs temporaires au serveur
        id: undefined,
        status: undefined,
        senderId: undefined,
        createdAt: undefined,
        updatedAt: undefined,
      });
      
      // Retourner le message temporaire
      // Le message sera mis à jour par le serveur avec un ID et un statut
      return tempMessage;
    } catch (error) {
      console.error('Failed to send message:', error);
      throw error;
    }
  };

  // Fonction pour envoyer un indicateur de frappe
  const sendTyping = (conversationId: string, isTyping: boolean) => {
    if (!socketRef.current || !isConnected) return;
    
    socketRef.current.emit('typing', {
      conversationId,
      isTyping,
      userId: user?.id,
    });
  };

  // Fonction pour marquer un message comme lu
  const markAsRead = (messageId: string) => {
    if (!socketRef.current || !isConnected) return;
    
    socketRef.current.emit('mark_as_read', {
      messageId,
      userId: user?.id,
    });
  };

  // Fonction pour rejoindre une conversation
  const joinConversation = (conversationId: string) => {
    if (!socketRef.current || !isConnected) return;
    
    socketRef.current.emit('join_conversation', {
      conversationId,
      userId: user?.id,
    });
  };

  // Fonction pour quitter une conversation
  const leaveConversation = (conversationId: string) => {
    if (!socketRef.current || !isConnected) return;
    
    socketRef.current.emit('leave_conversation', {
      conversationId,
      userId: user?.id,
    });
  };

  // Fonction pour s'abonner à un événement
  const onEvent = (eventType: string, callback: EventListener) => {
    if (!eventListenersRef.current[eventType]) {
      eventListenersRef.current[eventType] = [];
    }
    
    eventListenersRef.current[eventType].push(callback);
    
    // Retourner une fonction pour se désabonner
    return () => {
      offEvent(eventType, callback);
    };
  };

  // Fonction pour se désabonner d'un événement
  const offEvent = (eventType: string, callback: EventListener) => {
    if (!eventListenersRef.current[eventType]) return;
    
    eventListenersRef.current[eventType] = eventListenersRef.current[eventType].filter(
      (cb) => cb !== callback
    );
  };

  // Valeur du contexte
  const value = {
    socket: socketRef.current,
    isConnected,
    sendMessage: useCallback(sendMessage, [isConnected, user?.id]),
    sendTyping: useCallback(sendTyping, [isConnected, user?.id]),
    markAsRead: useCallback(markAsRead, [isConnected, user?.id]),
    markMessagesAsDelivered: useCallback(markMessagesAsDelivered, [isConnected, user?.id]),
    joinConversation: useCallback(joinConversation, [isConnected, user?.id]),
    leaveConversation: useCallback(leaveConversation, [isConnected, user?.id]),
    onEvent: useCallback(onEvent, []),
    offEvent: useCallback(offEvent, []),
    getOnlineStatus: useCallback(getOnlineStatus, [isConnected]),
    reconnect: useCallback(reconnect, []),
  };

  return (
    <WebSocketContext.Provider value={value}>
      {children}
    </WebSocketContext.Provider>
  );
};

export const useWebSocket = (): WebSocketContextType => {
  const context = useContext(WebSocketContext);
  if (context === undefined) {
    throw new Error('useWebSocket must be used within a WebSocketProvider');
  }
  return context;
};

export default WebSocketContext;
