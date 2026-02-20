// Types de base
export interface User {
  id: string;
  username: string;
  email: string;
  firstName?: string;
  lastName?: string;
  avatar?: string;
  isOnline?: boolean;
  lastSeen?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Conversation {
  id: string;
  name?: string;
  isGroup: boolean;
  participants: Participant[];
  lastMessage?: Message;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Participant {
  id: string;
  userId: string;
  conversationId: string;
  user: User;
  lastReadMessageId?: string;
  isAdmin?: boolean;
  joinedAt: string;
  leftAt?: string;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  sender?: User;
  content: string;
  type: 'text' | 'image' | 'file' | 'system';
  status: 'sending' | 'sent' | 'delivered' | 'read' | 'failed';
  metadata?: Record<string, any>;
  replyToId?: string;
  replyTo?: Message;
  createdAt: string;
  updatedAt: string;
}

export interface FileUpload {
  id: string;
  name: string;
  type: string;
  size: number;
  url: string;
  preview?: string;
  uploadProgress?: number;
  status: 'queued' | 'uploading' | 'completed' | 'error';
  error?: string;
}

// Types pour les événements WebSocket
export type WSEvent = 
  | { type: 'message'; data: Message }
  | { type: 'typing'; data: { userId: string; conversationId: string; isTyping: boolean } }
  | { type: 'read_receipt'; data: { messageId: string; userId: string; readAt: string } }
  | { type: 'user_online'; data: { userId: string; isOnline: boolean; lastSeen?: string } }
  | { type: 'error'; data: { message: string; code: string } };

// Types pour les formulaires
export interface LoginFormData {
  email: string;
  password: string;
}

export interface RegisterFormData extends LoginFormData {
  username: string;
  firstName?: string;
  lastName?: string;
  confirmPassword: string;
}

// Types pour les requêtes API
export interface ApiResponse<T = any> {
  data?: T;
  error?: {
    message: string;
    code?: string;
    details?: Record<string, string[]>;
  };
  success: boolean;
}

// Types pour les paramètres de requête
export interface PaginationParams {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface MessageListParams extends PaginationParams {
  conversationId: string;
}

export interface ConversationListParams extends PaginationParams {
  search?: string;
  isGroup?: boolean;
}
