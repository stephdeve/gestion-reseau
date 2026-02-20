/**
 * WebSocket service — Socket.IO implementation
 * Remplace l'ancienne implémentation STOMP/SockJS
 */
import { io, Socket } from 'socket.io-client';
import { WS_BASE_URL, AUTH_TOKEN_KEY } from '../config';
import type { Message } from '../types';

type Callback<T> = (data: T) => void;
type ErrorCallback = (error: { message: string; code: string }) => void;

export class WebSocketService {
  private static instance: WebSocketService;
  private socket: Socket | null = null;
  private eventCallbacks: Map<string, Set<Callback<any>>> = new Map();
  private errorCallbacks: Set<ErrorCallback> = new Set();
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
    if (!token) return;

    this.socket = io(WS_BASE_URL, {
      auth: { token: `Bearer ${token}` },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
    });

    this.socket.on('connect', () => {
      this.triggerEvent('connected', true);
      this.joinedRooms.forEach(id => {
        this.socket?.emit('join', { conversationId: id });
      });
    });

    this.socket.on('disconnect', () => {
      this.triggerEvent('connected', false);
    });

    this.socket.on('connect_error', (err: Error) => {
      console.error('[Socket.IO] connect_error:', err.message);
      this.handleError({ message: err.message, code: 'connect_error' });
    });

    this.socket.on('message', (payload: any) => {
      if (!payload?.type) return;
      switch (payload.type) {
        case 'message':
        case 'message_ack': {
          const d = payload.data;
          const normalized: Message = {
            id: d.id,
            conversationId: d.conversation_id ?? d.conversationId,
            senderId: d.sender_id ?? d.senderId,
            content: d.content,
            type: (d.message_type ?? d.type ?? 'text') as any,
            status: (d.status ?? 'sent') as any,
            metadata: d.metadata,
            replyToId: d.reply_to_id ?? d.replyToId,
            createdAt: d.created_at ?? d.createdAt ?? new Date().toISOString(),
            updatedAt: d.updated_at ?? d.updatedAt ?? new Date().toISOString(),
          };
          this.triggerEvent('message', normalized);
          this.triggerEvent('conversation_updated', {
            conversationId: normalized.conversationId,
            lastMessage: { content: normalized.content, createdAt: normalized.createdAt },
            senderId: normalized.senderId,
          });
          break;
        }
        case 'typing': this.triggerEvent('typing', payload.data); break;
        case 'read_receipt': this.triggerEvent('read_receipt', payload.data); break;
        case 'user_online': this.triggerEvent('user_online', payload.data); break;
        case 'user_online_batch': this.triggerEvent('user_online_batch', payload.data); break;
        default: break;
      }
    });
  }

  public disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.triggerEvent('connected', false);
    }
  }

  public isConnected(): boolean {
    return !!this.socket?.connected;
  }

  public joinConversation(conversationId: string): void {
    this.joinedRooms.add(conversationId);
    if (this.socket?.connected) this.socket.emit('join', { conversationId });
    else this.connect();
  }

  public leaveConversation(conversationId: string): void {
    this.joinedRooms.delete(conversationId);
    this.socket?.emit('leave', { conversationId });
  }

  public sendMessage(message: any): void {
    if (!this.socket?.connected) {
      this.handleError({ message: 'Non connecté', code: 'send_failed' });
      return;
    }
    this.socket.emit('message', {
      data: {
        conversationId: message.conversationId,
        content: message.content,
        type: message.type ?? 'text',
        metadata: message.metadata,
        replyToId: message.replyToId,
        tempId: message.tempId,
      },
    });
    try {
      this.triggerEvent('conversation_updated', {
        conversationId: message.conversationId,
        lastMessage: { content: message.content, createdAt: message.createdAt },
        senderId: message.senderId,
      });
    } catch {}
  }

  public sendTypingIndicator(conversationId: string, isTyping: boolean): void {
    this.socket?.emit('typing', { data: { conversationId, isTyping } });
  }

  public sendReadReceipt(messageId: string, conversationId: string): void {
    this.socket?.emit('read', { data: { messageId, conversationId } });
  }

  public on<T>(event: string, callback: Callback<T>): () => void {
    if (!this.eventCallbacks.has(event)) this.eventCallbacks.set(event, new Set());
    this.eventCallbacks.get(event)!.add(callback);
    return () => { this.eventCallbacks.get(event)?.delete(callback); };
  }

  public onError(callback: ErrorCallback): () => void {
    this.errorCallbacks.add(callback);
    return () => this.errorCallbacks.delete(callback);
  }

  public onMessage(callback: Callback<Message>): () => void { return this.on<Message>('message', callback); }
  public onTyping(callback: Callback<{ userId: string; conversationId: string; isTyping: boolean }>): () => void { return this.on('typing', callback); }
  public onReadReceipt(callback: Callback<{ messageId: string; userId: string; readAt: string }>): () => void { return this.on('read_receipt', callback); }
  public onUserOnline(callback: Callback<{ userId: string; isOnline: boolean; lastSeen?: string }>): () => void { return this.on('user_online', callback); }
  public onUserOnlineBatch(callback: Callback<{ userIds: string[] }>): () => void { return this.on('user_online_batch', callback); }

  private triggerEvent<T>(event: string, data: T): void {
    this.eventCallbacks.get(event)?.forEach(cb => cb(data));
  }
  private handleError(error: { message: string; code: string }): void {
    console.error('[WebSocket]', error);
    this.errorCallbacks.forEach(cb => cb(error));
  }
}

export const webSocketService = WebSocketService.getInstance();
