/**
 * websocket.service.ts
 * Service WebSocket utilisant Socket.IO (compatible avec le backend FastAPI).
 * Remplace l'ancienne implémentation STOMP/SockJS.
 */
import { io, Socket } from 'socket.io-client';
import { WS_BASE_URL, AUTH_TOKEN_KEY } from '../config';
import type { Message } from '../types';

type WSEventCallback<T> = (data: T) => void;
type WSErrorCallback = (error: { message: string; code: string }) => void;

export class WebSocketService {
  private static instance: WebSocketService;
  private socket: Socket | null = null;
  private eventCallbacks: Map<string, Set<WSEventCallback<any>>> = new Map();
  private errorCallbacks: Set<WSErrorCallback> = new Set();
  private joinedRooms: Set<string> = new Set();

  private constructor() {}

  public static getInstance(): WebSocketService {
    if (!WebSocketService.instance) {
      WebSocketService.instance = new WebSocketService();
    }
    return WebSocketService.instance;
  }

  public connect(): void {
    if (this.socket?.connected) return;

    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (!token) {
      console.error('[WS] Aucun token JWT trouvé');
      return;
    }

    this.socket = io(WS_BASE_URL, {
      autoConnect: false,
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
      auth: { token: `Bearer ${token}` },
      transports: ['websocket', 'polling'],
    });

    this.socket.on('connect', () => {
      console.log('[WS] Connecté – socketId:', this.socket?.id);
      this.triggerEvent('connected', true);
      // Re-rejoindre les rooms après reconnexion
      this.joinedRooms.forEach((id) => this._joinRoom(id));
    });

    this.socket.on('disconnect', (reason) => {
      console.warn('[WS] Déconnecté:', reason);
      this.triggerEvent('connected', false);
    });

    this.socket.on('connect_error', (err) => {
      console.error('[WS] Erreur de connexion:', err.message);
      this.handleError({ message: err.message, code: 'connection_error' });
      this.triggerEvent('connected', false);
    });

    /**
     * Le serveur FastAPI émet tous ses événements sous "message"
     * avec un payload { type, data }.
     */
    this.socket.on('message', (payload: { type: string; data: any }) => {
      if (!payload?.type) return;

      switch (payload.type) {
        case 'message':
        case 'message_ack':
          this.triggerEvent('message', this._normalizeMessage(payload.data));
          break;
        case 'typing':
          this.triggerEvent('typing', payload.data);
          break;
        case 'read_receipt':
          this.triggerEvent('read_receipt', payload.data);
          break;
        case 'user_online':
          this.triggerEvent('user_online', payload.data);
          break;
        case 'user_online_batch':
          this.triggerEvent('user_online_batch', payload.data);
          break;
        default:
          this.triggerEvent(payload.type, payload.data);
      }
    });

    this.socket.connect();
  }

  private _normalizeMessage(data: any): Message {
    return {
      id: data.id,
      conversationId: data.conversationId ?? data.conversation_id,
      senderId: data.senderId ?? data.sender_id,
      content: data.content,
      type: (data.type || data.message_type || 'text') as any,
      status: (data.status || 'sent') as any,
      replyToId: data.replyToId ?? data.reply_to_id,
      metadata: data.metadata,
      createdAt: data.createdAt ?? data.created_at,
      updatedAt: data.updatedAt ?? data.updated_at,
    };
  }

  private _joinRoom(conversationId: string): void {
    this.socket?.emit('join', { conversationId });
  }

  public isConnected(): boolean {
    return !!this.socket?.connected;
  }

  public disconnect(): void {
    this.socket?.disconnect();
    this.triggerEvent('connected', false);
  }

  public joinConversation(conversationId: string): void {
    this.joinedRooms.add(conversationId);
    if (this.socket?.connected) {
      this._joinRoom(conversationId);
    } else {
      this.connect();
    }
  }

  public leaveConversation(conversationId: string): void {
    this.joinedRooms.delete(conversationId);
    this.socket?.emit('leave', { conversationId });
  }

  /**
   * Envoie un message via Socket.IO.
   * Le serveur le persiste en BDD et le diffuse aux autres participants.
   */
  public sendMessage(message: Omit<Message, 'id' | 'createdAt' | 'updatedAt' | 'status' | 'sender'>): void {
    if (!this.socket?.connected) {
      console.error('[WS] Non connecté, impossible d\'envoyer');
      this.handleError({ message: 'Connexion perdue, réessayez.', code: 'send_message_failed' });
      return;
    }
    const conv = (message as any).conversationId as string;
    const payload = {
      data: {
        conversationId: conv,
        content: (message as any).content,
        type: (message as any).type || 'text',
        replyToId: (message as any).replyToId,
        metadata: (message as any).metadata,
      },
    };
    this.socket.emit('message', payload);
  }

  public sendTypingIndicator(conversationId: string, isTyping: boolean): void {
    if (!this.socket?.connected) return;
    this.socket.emit('typing', { data: { conversationId, isTyping } });
  }

  public sendReadReceipt(messageId: string, conversationId: string): void {
    if (!this.socket?.connected) return;
    this.socket.emit('read', { data: { messageId, conversationId } });
  }

  // ─── Gestion des événements ────────────────────────────────────────────────

  private triggerEvent<T>(event: string, data: T): void {
    this.eventCallbacks.get(event)?.forEach((cb) => cb(data));
  }

  private handleError(error: { message: string; code: string }): void {
    this.errorCallbacks.forEach((cb) => cb(error));
  }

  public on<T>(event: string, callback: WSEventCallback<T>): () => void {
    if (!this.eventCallbacks.has(event)) {
      this.eventCallbacks.set(event, new Set());
    }
    this.eventCallbacks.get(event)!.add(callback);
    return () => {
      this.eventCallbacks.get(event)?.delete(callback);
    };
  }

  public onError(callback: WSErrorCallback): () => void {
    this.errorCallbacks.add(callback);
    return () => { this.errorCallbacks.delete(callback); };
  }

  public onMessage(callback: WSEventCallback<Message>): () => void {
    return this.on<Message>('message', callback);
  }

  public onTyping(callback: WSEventCallback<{ userId: string; conversationId: string; isTyping: boolean }>): () => void {
    return this.on('typing', callback);
  }

  public onReadReceipt(callback: WSEventCallback<{ messageId: string; userId: string; readAt: string }>): () => void {
    return this.on('read_receipt', callback);
  }

  public onUserOnline(callback: WSEventCallback<{ userId: string; isOnline: boolean; lastSeen?: string }>): () => void {
    return this.on('user_online', callback);
  }

  public onUserOnlineBatch(callback: WSEventCallback<{ userIds: string[] }>): () => void {
    return this.on('user_online_batch', callback);
  }
}

export const webSocketService = WebSocketService.getInstance();
